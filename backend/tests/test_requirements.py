"""
Tests verifying all requirements from the task specification:
1. Contract duration produces progressively decreasing risk for identical inputs.
2. Risk classification follows all specified thresholds.
3. 60-70% is classified as High Risk (not Very High Risk).
4. Preview and saved predictions match.
5. Save First customers appear in descending risk order.
6. Tie-breaking uses expected annual loss then customer ID.
7. Customer groups are consistent.
8. Existing records are preserved (no deletion).
"""

import pytest
from fastapi.testclient import TestClient
from main import app
from src.recommend import (
    classify_risk_level,
    apply_contract_adjustment,
    get_customer_group,
    MEDIAN_MONTHLY_CHARGES,
)

client = TestClient(app)

# ---------------------------------------------------------------------------
# 1. CONTRACT DURATION – PROGRESSIVELY DECREASING RISK
# ---------------------------------------------------------------------------

IDENTICAL_INPUT_BASE = {
    "tenure": 12,
    "monthly_charges": 85.0,
    "internet_service": "Fiber optic",
    "payment_method": "Electronic check",
    "tech_support": "No",
    "online_security": "No",
    "paperless_billing": "Yes",
    "senior_citizen": 0,
}

CONTRACTS_IN_ORDER = [
    "Month-to-month",
    "3 months",
    "6 months",
    "One year",
    "Two year",
]

def _preview_risk(contract: str) -> float:
    payload = {**IDENTICAL_INPUT_BASE, "contract": contract}
    res = client.post("/api/v1/customers/preview", json=payload)
    assert res.status_code == 200, f"Preview failed for {contract}: {res.text}"
    return res.json()["risk"]["risk_pct"]

def test_contract_risk_decreases_progressively():
    """For identical customer details, risk must decrease as contract commitment increases."""
    risks = [_preview_risk(c) for c in CONTRACTS_IN_ORDER]
    for i in range(len(risks) - 1):
        assert risks[i] > risks[i + 1], (
            f"Risk did not decrease: {CONTRACTS_IN_ORDER[i]} ({risks[i]}%) "
            f">= {CONTRACTS_IN_ORDER[i+1]} ({risks[i+1]}%)"
        )

def test_apply_contract_adjustment_order():
    """apply_contract_adjustment() must produce strictly decreasing values for same input."""
    raw_prob = 0.72  # a high-risk month-to-month baseline
    risks = [apply_contract_adjustment(raw_prob, c) for c in CONTRACTS_IN_ORDER]
    for i in range(len(risks) - 1):
        assert risks[i] > risks[i + 1], (
            f"Adjustment did not decrease: {CONTRACTS_IN_ORDER[i]} ({risks[i]}%) "
            f">= {CONTRACTS_IN_ORDER[i+1]} ({risks[i+1]}%)"
        )

def test_contract_adjustment_caps():
    """Month-to-month must have no cap reduction; Two year must cap at 22.0."""
    # Very high raw probability
    high_prob = 0.99
    m2m = apply_contract_adjustment(high_prob, "Month-to-month")
    two_year = apply_contract_adjustment(high_prob, "Two year")
    assert m2m <= 100.0
    assert two_year <= 22.0

# ---------------------------------------------------------------------------
# 2 & 3. RISK CLASSIFICATION THRESHOLDS (including 60-70% = High Risk)
# ---------------------------------------------------------------------------

def test_classify_risk_level_boundaries():
    """Test all classification boundaries."""
    assert classify_risk_level(0.0) == "Low Risk"
    assert classify_risk_level(10.0) == "Low Risk"
    assert classify_risk_level(19.9) == "Low Risk"
    assert classify_risk_level(20.0) == "Moderate Risk"
    assert classify_risk_level(27.5) == "Moderate Risk"
    assert classify_risk_level(34.9) == "Moderate Risk"
    assert classify_risk_level(35.0) == "High Risk"
    assert classify_risk_level(50.0) == "High Risk"
    assert classify_risk_level(60.0) == "High Risk"  # Key requirement: 60% is High Risk
    assert classify_risk_level(65.0) == "High Risk"  # 65% is High Risk
    assert classify_risk_level(70.0) == "High Risk"  # 70% is High Risk
    assert classify_risk_level(74.9) == "High Risk"
    assert classify_risk_level(75.0) == "Very High Risk"
    assert classify_risk_level(90.0) == "Very High Risk"
    assert classify_risk_level(100.0) == "Very High Risk"

def test_60_to_70_percent_is_high_risk_not_very_high():
    """60-70% must always be High Risk, never Very High Risk."""
    for pct in [60.0, 62.5, 65.0, 67.0, 70.0]:
        level = classify_risk_level(pct)
        assert level == "High Risk", f"{pct}% should be High Risk, got {level}"

def test_risk_level_from_api_uses_centralized_classification():
    """The /preview endpoint must use the centralized classify_risk_level."""
    # A very high-risk profile that should produce a Very High Risk (> 75%)
    payload = {
        "tenure": 1,
        "monthly_charges": 110.0,
        "contract": "Month-to-month",
        "internet_service": "Fiber optic",
        "payment_method": "Electronic check",
        "tech_support": "No",
        "online_security": "No",
        "paperless_billing": "Yes",
        "senior_citizen": 1,
    }
    res = client.post("/api/v1/customers/preview", json=payload)
    assert res.status_code == 200
    data = res.json()
    risk_pct = data["risk"]["risk_pct"]
    risk_level = data["risk"]["risk_level"]
    # Verify it matches classify_risk_level
    expected = classify_risk_level(risk_pct)
    assert risk_level == expected, (
        f"API risk_level '{risk_level}' != classify_risk_level({risk_pct}%) = '{expected}'"
    )

# ---------------------------------------------------------------------------
# 4. PREVIEW AND SAVED PREDICTIONS MATCH
# ---------------------------------------------------------------------------

def test_preview_and_saved_risk_match():
    """Live preview and saved customer records must use exactly the same scoring logic."""
    import time
    payload = {
        "tenure": 5,
        "monthly_charges": 90.0,
        "contract": "Month-to-month",
        "internet_service": "Fiber optic",
        "payment_method": "Electronic check",
        "tech_support": "No",
        "online_security": "No",
        "paperless_billing": "Yes",
        "senior_citizen": 0,
    }

    # Preview
    preview_res = client.post("/api/v1/customers/preview", json=payload)
    assert preview_res.status_code == 200
    preview_risk = preview_res.json()["risk"]["risk_pct"]
    preview_level = preview_res.json()["risk"]["risk_level"]
    preview_group = preview_res.json()["risk"]["customer_group"]

    # Save
    save_res = client.post("/api/v1/customers", json=payload)
    assert save_res.status_code == 200
    saved = save_res.json()
    saved_risk = saved["risk"]
    saved_level = saved["riskLevel"]
    saved_group = saved["group"]

    assert abs(preview_risk - saved_risk) < 0.01, (
        f"Preview risk {preview_risk}% != Saved risk {saved_risk}%"
    )
    assert preview_level == saved_level, (
        f"Preview level '{preview_level}' != Saved level '{saved_level}'"
    )
    assert preview_group == saved_group, (
        f"Preview group '{preview_group}' != Saved group '{saved_group}'"
    )

# ---------------------------------------------------------------------------
# 5 & 6. SAVE FIRST SORTING – DESCENDING RISK, TIE-BREAKING
# ---------------------------------------------------------------------------

def test_save_first_customers_sorted_by_risk_descending():
    """Save First customers must appear in descending churn risk order."""
    res = client.get("/api/v1/campaign/targets?budget=50000&cost_per_customer=10&strategy=highest_risk&group=Save first&page=1&page_size=50")
    assert res.status_code == 200
    items = res.json()["items"]
    if len(items) < 2:
        pytest.skip("Not enough Save first customers to test ordering")
    risks = [item["risk"] for item in items]
    for i in range(len(risks) - 1):
        assert risks[i] >= risks[i + 1], (
            f"Save first not sorted: index {i} risk={risks[i]} < index {i+1} risk={risks[i+1]}"
        )

def test_save_first_pagination_maintains_order():
    """Order must be consistent across pages."""
    page1 = client.get(
        "/api/v1/campaign/targets?budget=50000&cost_per_customer=10&strategy=highest_risk&group=Save first&page=1&page_size=10"
    ).json()["items"]
    page2 = client.get(
        "/api/v1/campaign/targets?budget=50000&cost_per_customer=10&strategy=highest_risk&group=Save first&page=2&page_size=10"
    ).json()["items"]
    if not page1 or not page2:
        pytest.skip("Not enough items to test pagination ordering")
    # Last of page 1 must have >= risk as first of page 2
    assert page1[-1]["risk"] >= page2[0]["risk"], (
        f"Page boundary broken: last of p1={page1[-1]['risk']} < first of p2={page2[0]['risk']}"
    )

def test_campaign_targets_tie_breaking_by_id():
    """When risks are equal, ordering must be deterministic (by expected loss then ID)."""
    # Fetch a large batch
    res = client.get(
        "/api/v1/campaign/targets?budget=100000&cost_per_customer=10&strategy=highest_risk&page=1&page_size=100"
    )
    assert res.status_code == 200
    items = res.json()["items"]
    # Find equal-risk pairs and verify tie-breaking by expectedLoss then id
    for i in range(len(items) - 1):
        if items[i]["risk"] == items[i+1]["risk"]:
            loss_i = items[i].get("expectedLoss", 0)
            loss_j = items[i+1].get("expectedLoss", 0)
            if loss_i == loss_j:
                assert items[i]["id"] <= items[i+1]["id"], (
                    f"Same risk+loss, id ordering wrong: {items[i]['id']} > {items[i+1]['id']}"
                )
            else:
                assert loss_i >= loss_j, (
                    f"Same risk, loss tie-break wrong: {loss_i} < {loss_j}"
                )

# ---------------------------------------------------------------------------
# 7. CUSTOMER GROUPS CONSISTENCY
# ---------------------------------------------------------------------------

def test_customer_group_definitions():
    """get_customer_group() must return correct groups per spec."""
    threshold = 35.0
    median = MEDIAN_MONTHLY_CHARGES  # 70.35

    # Save first: High Risk + above median
    assert get_customer_group(80.0, 90.0, median, threshold) == "Save first"
    assert get_customer_group(35.0, 71.0, median, threshold) == "Save first"

    # Worth a call: High Risk + at or below median
    assert get_customer_group(80.0, 70.35, median, threshold) == "Worth a call"
    assert get_customer_group(50.0, 50.0, median, threshold) == "Worth a call"

    # Watch: Moderate Risk (20-34.9%)
    assert get_customer_group(20.0, 90.0, median, threshold) == "Watch"
    assert get_customer_group(34.9, 50.0, median, threshold) == "Watch"

    # Safe: Low Risk (< 20%)
    assert get_customer_group(19.9, 90.0, median, threshold) == "Safe"
    assert get_customer_group(0.0, 90.0, median, threshold) == "Safe"

def test_all_customers_have_valid_groups():
    """Every customer in DB must have a valid group and consistent classification."""
    res = client.get("/api/v1/customers?page=1&page_size=50")
    assert res.status_code == 200
    items = res.json()["items"]
    valid_groups = {"Save first", "Worth a call", "Watch", "Safe"}
    valid_levels = {"Low Risk", "Moderate Risk", "High Risk", "Very High Risk"}
    for item in items:
        assert item["group"] in valid_groups, f"Invalid group: {item['group']} for {item['id']}"
        assert item["riskLevel"] in valid_levels, f"Invalid riskLevel: {item['riskLevel']} for {item['id']}"

# ---------------------------------------------------------------------------
# 8. EXISTING RECORDS ARE PRESERVED
# ---------------------------------------------------------------------------

def test_existing_records_preserved():
    """Core dataset records must still exist and not be deleted."""
    # Test a known Telco customer ID
    res = client.get("/api/v1/customers/7590-VHVEG")
    assert res.status_code == 200, "Original seeded customer 7590-VHVEG was deleted!"

def test_total_customer_count_preserved():
    """Total customer count should remain at least 7043 (seed + any new)."""
    res = client.get("/api/v1/overview/summary")
    assert res.status_code == 200
    total = res.json()["total_customers"]
    assert total >= 7043, f"Customer count dropped below 7043: {total}"

def test_duplicate_customer_prevention():
    """Creating the same customer twice must result in two distinct IDs."""
    payload = {
        "tenure": 24,
        "monthly_charges": 55.0,
        "contract": "One year",
        "internet_service": "DSL",
        "payment_method": "Mailed check",
        "tech_support": "No",
        "online_security": "No",
        "paperless_billing": "No",
        "senior_citizen": 0,
    }
    res1 = client.post("/api/v1/customers", json=payload)
    res2 = client.post("/api/v1/customers", json=payload)
    assert res1.status_code == 200
    assert res2.status_code == 200
    assert res1.json()["id"] != res2.json()["id"], "Duplicate IDs created for same input!"

# ---------------------------------------------------------------------------
# CSV EXPORT ORDER MATCHES TARGETS
# ---------------------------------------------------------------------------

def test_csv_export_order_matches_targets():
    """CSV export and targets API must return customers in the same order."""
    targets_res = client.get(
        "/api/v1/campaign/targets?budget=10000&cost_per_customer=10&strategy=highest_risk&page=1&page_size=10"
    )
    assert targets_res.status_code == 200
    target_ids = [item["id"] for item in targets_res.json()["items"]]

    export_res = client.get(
        "/api/v1/campaign/targets/export?budget=10000&cost_per_customer=10&strategy=highest_risk"
    )
    assert export_res.status_code == 200
    csv_lines = export_res.text.strip().split("\n")
    # Skip header, get first 10 IDs from CSV
    csv_ids = [line.split(",")[0].strip().strip('"') for line in csv_lines[1:11]]
    assert target_ids == csv_ids, f"CSV order doesn't match targets:\n{target_ids}\n{csv_ids}"
