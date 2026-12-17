"""
Network & Services, validation, preview-vs-saved consistency, contract ordering,
risk classification/grouping, reconciliation and Save First ordering tests.
"""

import itertools

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from main import app, churn_pipeline, reconcile_stored_records
from database.database import get_db
from database.models import CustomerModel
from src.preprocessing import engineer_features, prepare_feature_dict
from src.recommend import (
    MEDIAN_MONTHLY_CHARGES,
    apply_contract_adjustment,
    classify_risk_level,
    get_customer_group,
)
from src.service_rules import ADDON_FIELDS, NO_INTERNET, NO_PHONE, canonical_services

client = TestClient(app)

BASE = {
    "tenure": 12,
    "monthly_charges": 65.0,
    "contract": "Month-to-month",
    "internet_service": "Fiber optic",
    "payment_method": "Electronic check",
}
ADDON_API = {  # api field -> journey/customer keys
    "online_security": ("OnlineSecurity", "onlineSecurity"),
    "online_backup": ("OnlineBackup", "onlineBackup"),
    "device_protection": ("DeviceProtection", "deviceProtection"),
    "tech_support": ("TechSupport", "techSupport"),
    "streaming_tv": ("StreamingTV", "streamingTV"),
    "streaming_movies": ("StreamingMovies", "streamingMovies"),
}
INTERNETS = ["DSL", "Fiber optic", "No"]
PHONES = ["Yes", "No"]


def payload(**kw):
    d = dict(BASE)
    d.update(kw)
    return d


def db_session():
    return next(app.dependency_overrides[get_db]())


# ---------------------------------------------------------------------------
# A/B. Dependency rules (unit level)
# ---------------------------------------------------------------------------

def test_no_internet_forces_all_addons_to_no_internet_service():
    out, ml, errors = canonical_services("No", "Yes", {f: None for f in ADDON_FIELDS}, None)
    assert errors == []
    assert set(out.values()) == {NO_INTERNET}
    assert ml == "No"  # phone is independent of internet


def test_internet_present_defaults_addons_to_no():
    for internet in ("DSL", "Fiber optic"):
        out, _, errors = canonical_services(internet, "Yes", {f: None for f in ADDON_FIELDS}, None)
        assert errors == []
        assert set(out.values()) == {"No"}


def test_phone_no_forces_multiple_lines_no_phone_service():
    _, ml, errors = canonical_services("DSL", "No", {f: None for f in ADDON_FIELDS}, None)
    assert errors == [] and ml == NO_PHONE


@pytest.mark.parametrize("field", list(ADDON_FIELDS))
def test_yes_or_plain_no_rejected_without_internet(field):
    for bad in ("Yes", "No"):
        _, _, errors = canonical_services("No", "Yes", {**{f: None for f in ADDON_FIELDS}, field: bad}, None)
        assert [e[0] for e in errors] == [field]


@pytest.mark.parametrize("field", list(ADDON_FIELDS))
def test_no_internet_service_rejected_with_internet(field):
    for internet in ("DSL", "Fiber optic"):
        _, _, errors = canonical_services(internet, "Yes", {**{f: None for f in ADDON_FIELDS}, field: NO_INTERNET}, None)
        assert [e[0] for e in errors] == [field]


def test_multiple_lines_value_mixing_rejected():
    assert canonical_services("DSL", "No", {}, "Yes")[2][0][0] == "multiple_lines"
    assert canonical_services("DSL", "No", {}, "No")[2][0][0] == "multiple_lines"
    assert canonical_services("DSL", "Yes", {}, NO_PHONE)[2][0][0] == "multiple_lines"


# ---------------------------------------------------------------------------
# D. API: every Internet x Phone combination, preview == saved == customers view
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("internet,phone", list(itertools.product(INTERNETS, PHONES)))
def test_all_internet_phone_combinations_round_trip(internet, phone):
    addons = {} if internet == "No" else {f: ("Yes" if i % 2 == 0 else "No") for i, f in enumerate(ADDON_FIELDS)}
    ml = {} if phone == "No" else {"multiple_lines": "Yes"}
    body = payload(internet_service=internet, phone_service=phone, senior_citizen=1, **addons, **ml)

    prev = client.post("/api/v1/customers/preview", json=body)
    assert prev.status_code == 200, prev.text
    pdata = prev.json()["data"]

    res = client.post("/api/v1/customers", json=body)
    assert res.status_code == 200, res.text
    saved = res.json()

    expected_addons = {f: (NO_INTERNET if internet == "No" else addons[f]) for f in ADDON_FIELDS}
    expected_ml = NO_PHONE if phone == "No" else "Yes"

    # saved record + Customers view API show exactly the canonical selections
    fetched = client.get(f"/api/v1/customers/{saved['id']}").json()
    for rec in (saved, fetched):
        assert rec["internetService"] == internet
        assert rec["phoneService"] == phone
        assert rec["multipleLines"] == expected_ml
        assert rec["seniorCitizen"] == 1 and isinstance(rec["seniorCitizen"], int)
        for f, (_, camel) in ADDON_API.items():
            assert rec[camel] == expected_addons[f]
        assert rec["addonServicesCount"] == sum(v == "Yes" for v in expected_addons.values())

    # preview used the identical inputs and produced the identical score
    for f, (_, _) in ADDON_API.items():
        assert pdata[f] == expected_addons[f]
    assert pdata["phone_service"] == phone and pdata["multiple_lines"] == expected_ml
    assert prev.json()["risk"]["risk_pct"] == saved["risk"]
    assert prev.json()["risk"]["risk_level"] == saved["riskLevel"]
    assert prev.json()["risk"]["customer_group"] == saved["group"]

    # saved-customer journey shows the same services as the form submitted
    j = client.get(f"/api/v1/customers/{saved['id']}/journey").json()
    for f in ADDON_API:
        assert j["data"][f] == expected_addons[f]
    assert j["data"]["multiple_lines"] == expected_ml
    assert j["risk"]["risk_pct"] == saved["risk"]
    # reasons for the saved customer equal the preview's reasons (same inputs all the way down)
    assert [r["reason"] for r in j["reasons"]] == [r["reason"] for r in prev.json()["reasons"]]


def test_repeated_transitions_end_in_canonical_state():
    """DSL -> No -> Fiber and Phone Yes -> No -> Yes: a stale 'Yes' must never survive."""
    # DSL with security Yes, then 'No internet', then Fiber: omitted dependents default to "No"
    r1 = client.post("/api/v1/customers/preview", json=payload(internet_service="DSL", online_security="Yes", tech_support="Yes"))
    assert r1.json()["data"]["online_security"] == "Yes"
    r2 = client.post("/api/v1/customers/preview", json=payload(internet_service="No"))
    assert r2.json()["data"]["online_security"] == NO_INTERNET
    r3 = client.post("/api/v1/customers/preview", json=payload(internet_service="Fiber optic"))
    assert r3.json()["data"]["online_security"] == "No"
    assert r3.json()["data"]["tech_support"] == "No"
    p1 = client.post("/api/v1/customers/preview", json=payload(phone_service="Yes", multiple_lines="Yes"))
    p2 = client.post("/api/v1/customers/preview", json=payload(phone_service="No"))
    p3 = client.post("/api/v1/customers/preview", json=payload(phone_service="Yes"))
    assert p1.json()["data"]["multiple_lines"] == "Yes"
    assert p2.json()["data"]["multiple_lines"] == NO_PHONE
    assert p3.json()["data"]["multiple_lines"] == "No"


def test_internet_and_phone_are_independent():
    for internet, phone in itertools.product(INTERNETS, PHONES):
        r = client.post("/api/v1/customers/preview", json=payload(internet_service=internet, phone_service=phone))
        assert r.status_code == 200, (internet, phone, r.text)


@pytest.mark.parametrize(
    "extra,field",
    [
        ({"internet_service": "No", "tech_support": "Yes"}, "tech_support"),
        ({"internet_service": "No", "streaming_tv": "No"}, "streaming_tv"),
        ({"internet_service": "DSL", "online_backup": NO_INTERNET}, "online_backup"),
        ({"phone_service": "No", "multiple_lines": "Yes"}, "multiple_lines"),
        ({"phone_service": "Yes", "multiple_lines": NO_PHONE}, "multiple_lines"),
    ],
)
def test_backend_rejects_invalid_service_combinations_with_field_errors(extra, field):
    for url in ("/api/v1/customers/preview", "/api/v1/customers"):
        r = client.post(url, json=payload(**extra))
        assert r.status_code == 422
        locs = [d["loc"][-1] for d in r.json()["detail"]]
        assert field in locs
        assert all(d["msg"] for d in r.json()["detail"])


@pytest.mark.parametrize(
    "extra",
    [
        {"internet_service": "Satellite"},
        {"internet_service": "No internet service"},
        {"phone_service": "No phone service"},
        {"tech_support": "Maybe"},
        {"senior_citizen": 2},
        {"senior_citizen": -1},
        {"gender": "Other"},
        {"contract": "Weekly"},
        {"payment_method": "Cash"},
        {"paperless_billing": "Maybe"},
    ],
)
def test_unsupported_categories_rejected(extra):
    assert client.post("/api/v1/customers/preview", json=payload(**extra)).status_code == 422


def test_invalid_combination_is_not_saved():
    before = len(client.get("/api/v1/customers").json())
    assert client.post("/api/v1/customers", json=payload(internet_service="No", tech_support="Yes")).status_code == 422
    assert len(client.get("/api/v1/customers").json()) == before


def test_senior_citizen_is_integer_0_or_1_everywhere():
    for val in (0, 1):
        saved = client.post("/api/v1/customers", json=payload(senior_citizen=val)).json()
        assert saved["seniorCitizen"] == val
        row = client.get(f"/api/v1/customers/{saved['id']}").json()
        assert row["seniorCitizen"] == val
        assert client.get(f"/api/v1/customers/{saved['id']}/journey").json()["data"]["senior_citizen"] == val


# ---------------------------------------------------------------------------
# ML preprocessing receives correctly encoded categories
# ---------------------------------------------------------------------------

def test_ml_encoding_of_no_internet_and_no_phone_categories():
    df = prepare_feature_dict(
        internet_service="No",
        online_security=NO_INTERNET, online_backup=NO_INTERNET, device_protection=NO_INTERNET,
        tech_support=NO_INTERNET, streaming_tv=NO_INTERNET, streaming_movies=NO_INTERNET,
        phone_service="No", multiple_lines=NO_PHONE,
    )
    pre = churn_pipeline.named_steps["preprocessor"]
    enc = dict(zip(pre.get_feature_names_out(), pre.transform(df)[0]))
    for col in ("OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies"):
        assert enc[f"cat__{col}_No internet service"] == 1.0
        assert enc[f"cat__{col}_No"] == 0.0 and enc[f"cat__{col}_Yes"] == 0.0
    assert enc["cat__MultipleLines_No phone service"] == 1.0
    assert enc["cat__InternetService_No"] == 1.0
    assert df["addon_services_count"].iloc[0] == 0


def test_every_option_exists_in_training_data_categories():
    pre = churn_pipeline.named_steps["preprocessor"]
    known = {n for n in pre.get_feature_names_out()}
    for internet in INTERNETS:
        assert f"cat__InternetService_{internet}" in known
    for col in ("OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies"):
        for v in ("Yes", "No", NO_INTERNET):
            assert f"cat__{col}_{v}" in known
    for v in ("Yes", "No", NO_PHONE):
        assert f"cat__MultipleLines_{v}" in known


def test_contract_3_and_6_months_use_month_to_month_for_model():
    for contract in ("3 months", "6 months"):
        df = prepare_feature_dict(contract=contract)
        assert df["Contract"].iloc[0] == "Month-to-month"
    assert prepare_feature_dict(contract="Two year")["Contract"].iloc[0] == "Two year"


# ---------------------------------------------------------------------------
# C. Tenure, Monthly Charges, Total Charges
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("bad", [{"tenure": -1}, {"tenure": 73}, {"monthly_charges": 17.99}, {"monthly_charges": 120.01},
                                 {"monthly_charges": -5}, {"monthly_charges": "abc"}, {"tenure": 1.5}, {"total_charges": -1}])
def test_invalid_tenure_and_charges_rejected(bad):
    assert client.post("/api/v1/customers/preview", json=payload(**bad)).status_code == 422


def test_tenure_and_charge_boundaries_accepted():
    for kw in ({"tenure": 0}, {"tenure": 72}, {"monthly_charges": 18.0}, {"monthly_charges": 120.0}):
        assert client.post("/api/v1/customers/preview", json=payload(**kw)).status_code == 200, kw


def test_zero_tenure_total_charges_consistency():
    r = client.post("/api/v1/customers/preview", json=payload(tenure=0, total_charges=500))
    assert r.status_code == 422
    assert r.json()["detail"][0]["loc"][-1] == "total_charges"


def test_total_charges_default_and_explicit_value_stored():
    saved = client.post("/api/v1/customers", json=payload(tenure=10, monthly_charges=50.0)).json()
    assert saved["totalCharges"] == 500.0
    saved2 = client.post("/api/v1/customers", json=payload(tenure=10, monthly_charges=50.0, total_charges=480.0)).json()
    assert saved2["totalCharges"] == 480.0


def test_suspicious_total_charges_returns_warning_not_error():
    r = client.post("/api/v1/customers/preview", json=payload(tenure=10, monthly_charges=50.0, total_charges=3000))
    assert r.status_code == 200
    assert any("Total charges" in w for w in r.json()["warnings"])


def test_monthly_charge_outside_observed_range_for_service_type_warns():
    r = client.post("/api/v1/customers/preview", json=payload(internet_service="No", monthly_charges=110.0,
                                                               tenure=12))
    assert r.status_code == 200
    assert any("outside" in w for w in r.json()["warnings"])
    ok = client.post("/api/v1/customers/preview", json=payload(internet_service="No", monthly_charges=20.0))
    assert ok.json()["warnings"] == []


def test_customer_entered_charges_never_overwritten():
    saved = client.post("/api/v1/customers", json=payload(monthly_charges=33.5, internet_service="No")).json()
    assert saved["monthlyCharges"] == 33.5 and saved["rawRevenue"] == 33.5


# ---------------------------------------------------------------------------
# 3. Contract-based ordering (deterministic, no hardcoded per-customer values)
# ---------------------------------------------------------------------------

CONTRACTS = ["Month-to-month", "3 months", "6 months", "One year", "Two year"]


def _risks(**kw):
    out = []
    for c in CONTRACTS:
        r = client.post("/api/v1/customers/preview", json=payload(contract=c, **kw))
        assert r.status_code == 200
        out.append(r.json()["risk"]["risk_pct"])
    return out


@pytest.mark.parametrize("internet", INTERNETS)
@pytest.mark.parametrize("tenure,charges", [(1, 95.0), (6, 70.0), (24, 55.0), (60, 30.0)])
def test_contract_risk_strictly_decreases_for_identical_customers(internet, tenure, charges):
    r = _risks(internet_service=internet, tenure=tenure, monthly_charges=charges)
    for a, b in zip(r, r[1:]):
        assert a > b or (a == b and a < 1.0), r  # ties only at the 0.x% floor from 1-decimal rounding


def test_contract_adjustment_deterministic_and_monotone_over_full_probability_range():
    for i in range(0, 1001):
        p = i / 1000
        vals = [apply_contract_adjustment(p, c) for c in CONTRACTS]
        assert vals == [apply_contract_adjustment(p, c) for c in CONTRACTS]  # no randomness
        assert vals == sorted(vals, reverse=True)
    assert apply_contract_adjustment(0.5, "Unknown contract") == 50.0  # unsupported => baseline, no crash


def test_preview_saved_journey_use_same_adjusted_score_for_each_contract():
    for c in CONTRACTS:
        body = payload(contract=c)
        prev = client.post("/api/v1/customers/preview", json=body).json()
        saved = client.post("/api/v1/customers", json=body).json()
        journey = client.get(f"/api/v1/customers/{saved['id']}/journey").json()
        assert prev["risk"]["risk_pct"] == saved["risk"] == journey["risk"]["risk_pct"]
        assert prev["risk"]["risk_level"] == saved["riskLevel"] == journey["risk"]["risk_level"]
        assert prev["risk"]["customer_group"] == saved["group"] == journey["risk"]["customer_group"]
        assert saved["contract"] == c  # original contract choice preserved


# ---------------------------------------------------------------------------
# 4. Risk classification and groups
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("pct,level", [(0, "Low Risk"), (19.9, "Low Risk"), (20, "Moderate Risk"), (34.9, "Moderate Risk"),
                                       (35, "High Risk"), (60, "High Risk"), (65.5, "High Risk"), (70, "High Risk"),
                                       (74.9, "High Risk"), (75, "Very High Risk"), (100, "Very High Risk")])
def test_risk_level_thresholds(pct, level):
    assert classify_risk_level(pct) == level


def test_groups_separate_from_severity():
    m = MEDIAN_MONTHLY_CHARGES
    assert get_customer_group(65, m + 0.01, m) == "Save first"
    assert get_customer_group(65, m, m) == "Worth a call"      # at median => Worth a call
    assert get_customer_group(90, m - 10, m) == "Worth a call"  # Very High Risk but low bill
    assert get_customer_group(34.9, 999, m) == "Watch"
    assert get_customer_group(19.9, 999, m) == "Safe"


def test_every_stored_customer_has_consistent_level_and_group():
    rows = client.get("/api/v1/customers").json()
    assert len(rows) >= 7043
    for r in rows:
        assert r["riskLevel"] == classify_risk_level(r["risk"]), r["id"]
        assert r["group"] == get_customer_group(r["risk"], r["rawRevenue"], MEDIAN_MONTHLY_CHARGES), r["id"]


def test_reconcile_repairs_stale_rows_without_deleting_anything():
    db = db_session()
    try:
        before = db.query(CustomerModel).count()
        target = db.query(CustomerModel).filter(CustomerModel.churn_probability >= 75).first()
        mid = db.query(CustomerModel).filter(CustomerModel.churn_probability.between(20, 34.9)).first()
        target.risk_level, mid.risk_level, mid.customer_group = "High Risk", "Low Risk", "Safe"
        db.commit()
        result = reconcile_stored_records(db)
        assert result["risk_levels_fixed"] >= 2 and result["groups_fixed"] >= 1
        db.refresh(target); db.refresh(mid)
        assert target.risk_level == "Very High Risk"
        assert (mid.risk_level, mid.customer_group) == ("Moderate Risk", "Watch")
        assert db.query(CustomerModel).count() == before
        assert reconcile_stored_records(db) == {"risk_levels_fixed": 0, "groups_fixed": 0, "rows_rescored": 0}  # idempotent
    finally:
        db.close()


def test_reconcile_rescoring_new_rows_matches_preview():
    body = payload(contract="6 months", internet_service="DSL", online_security="Yes")
    saved = client.post("/api/v1/customers", json=body).json()
    db = db_session()
    try:
        row = db.query(CustomerModel).filter(CustomerModel.id == saved["id"]).one()
        row.churn_probability, row.risk_level = 12.3, "Low Risk"  # simulate an outdated score
        db.commit()
        assert reconcile_stored_records(db)["rows_rescored"] == 1
        db.refresh(row)
        assert row.churn_probability == client.post("/api/v1/customers/preview", json=body).json()["risk"]["risk_pct"]
        assert row.contract == "6 months" and row.online_security == "Yes"  # inputs untouched
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 5. Campaign Planner: Save First ordering, pagination, CSV
# ---------------------------------------------------------------------------

def _all_save_first_pages(strategy="highest_risk", page_size=200):
    items, page = [], 1
    while True:
        r = client.get("/api/v1/campaign/targets", params={
            "budget": 500000, "cost_per_customer": 1, "strategy": strategy, "group": "Save first",
            "page": page, "page_size": page_size}).json()
        items += r["items"]
        if len(items) >= r["total"]:
            return items, r
        page += 1


def test_save_first_lists_every_eligible_customer_exactly_once_sorted_by_risk():
    items, meta = _all_save_first_pages()
    ids = [i["id"] for i in items]
    assert len(ids) == len(set(ids)), "duplicate customers across pages"
    everyone = client.get("/api/v1/customers").json()
    eligible = {c["id"] for c in everyone if c["riskLevel"] in ("High Risk", "Very High Risk") and c["rawRevenue"] > MEDIAN_MONTHLY_CHARGES}
    assert set(ids) == eligible
    assert meta["total_eligible"] == len(eligible)
    keys = [(-i["risk"], -i["expectedLoss"], i["id"]) for i in items]
    assert keys == sorted(keys), "order must be risk desc, expected loss desc, id asc"


def test_pagination_does_not_change_order():
    big, _ = _all_save_first_pages(page_size=500)
    small, _ = _all_save_first_pages(page_size=37)
    assert [i["id"] for i in big] == [i["id"] for i in small]


def test_csv_export_matches_targets_order_exactly():
    items, _ = _all_save_first_pages()
    csv_text = client.get("/api/v1/campaign/targets/export", params={
        "budget": 500000, "cost_per_customer": 1, "strategy": "highest_risk", "group": "Save first"}).text
    lines = csv_text.strip().splitlines()[1:]
    assert [l.split(",")[0] for l in lines] == [i["id"] for i in items]


def test_expected_loss_strategy_ordering_and_budget_limit():
    r = client.get("/api/v1/campaign/targets", params={"budget": 1000, "cost_per_customer": 10,
                                                        "strategy": "highest_expected_loss", "page_size": 200}).json()
    assert r["total"] == 100 and len(r["items"]) == 100
    keys = [(-i["expectedLoss"], -i["risk"], i["id"]) for i in r["items"]]
    assert keys == sorted(keys)


def test_campaign_simulation_and_targets_agree_on_contacted_count():
    sim = client.post("/api/v1/simulate-campaign", json={"budget": 5000, "cost_per_customer": 10, "expected_save_rate": 10,
                                                          "strategy": "highest_risk", "group": "Save first"}).json()
    tgt = client.get("/api/v1/campaign/targets", params={"budget": 5000, "cost_per_customer": 10, "group": "Save first"}).json()
    assert sim["customers_contacted"] == tgt["total"] == 500


@pytest.mark.parametrize("params", [{"strategy": "nonsense"}, {"group": "Everyone"}, {"page": 0}, {"page_size": 0},
                                    {"page_size": 100000}, {"budget": -1}, {"cost_per_customer": 0}])
def test_campaign_targets_reject_invalid_params(params):
    assert client.get("/api/v1/campaign/targets", params=params).status_code == 422


# ---------------------------------------------------------------------------
# 6/8. Database + misc API consistency
# ---------------------------------------------------------------------------

def test_customers_pagination_is_stable_with_no_duplicates():
    seen, page = [], 1
    while True:
        r = client.get("/api/v1/customers", params={"page": page, "page_size": 500}).json()
        seen += [c["id"] for c in r["items"]]
        if len(seen) >= r["total"]:
            break
        page += 1
    assert len(seen) == len(set(seen)) == r["total"]


def test_new_customer_ids_unique_and_sequential():
    ids = [client.post("/api/v1/customers", json=payload()).json()["id"] for _ in range(3)]
    assert ids == ["NEW-0001", "NEW-0002", "NEW-0003"]


def test_clearing_offer_stores_null_not_string_none():
    cid = "7590-VHVEG"
    assert client.patch(f"/api/v1/customers/{cid}/offer", json={"offer_status": "Applied"}).json()["offer_status"] == "Applied"
    cleared = client.patch(f"/api/v1/customers/{cid}/offer", json={"offer_status": "None"}).json()
    assert cleared["offer_status"] is None and cleared["customer"]["offerStatus"] is None


def test_dashboard_group_counts_match_customer_rows():
    summary = client.get("/api/v1/dashboard/summary").json()
    rows = client.get("/api/v1/customers").json()
    assert summary["total_customers"] == len(rows)
    for g, n in summary["group_counts"].items():
        assert n == sum(r["group"] == g for r in rows)
    assert summary["median_monthly_charges"] == MEDIAN_MONTHLY_CHARGES


def test_counterfactual_uses_same_contract_adjustment():
    base = {"customer_id": "7590-VHVEG", "tenure": 12, "monthly_charges": 65.0, "payment_method": "Electronic check",
            "internet_service": "Fiber optic"}
    m2m = client.post("/api/v1/simulate", json={**base, "contract": "Month-to-month"}).json()["counterfactual_churn"]
    two = client.post("/api/v1/simulate", json={**base, "contract": "Two year"}).json()["counterfactual_churn"]
    assert two < m2m


def test_cors_wildcard_is_never_combined_with_credentials():
    r = client.options("/api/v1/customers", headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"})
    assert r.headers.get("access-control-allow-credentials") != "true"
