import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "engine" in data

def test_get_customers_endpoint():
    response = client.get("/api/v1/customers")
    assert response.status_code == 200
    customers = response.json()
    assert isinstance(customers, list)
    assert len(customers) == 7043
    first = customers[0]
    assert "risk" in first
    assert "group" in first
    assert "reasons" in first
    assert "recommendedAction" in first
    assert "contract" in first
    assert "monthlyCharges" in first

def test_get_customers_pagination_and_filter():
    response = client.get("/api/v1/customers?page=1&page_size=20&group=Save first")
    assert response.status_code == 200
    data = response.json()
    assert "items" in data
    assert "total" in data
    assert len(data["items"]) == 20
    assert all(item["group"] == "Save first" for item in data["items"])

def test_get_model_metrics_endpoint():
    response = client.get("/api/v1/model/metrics")
    assert response.status_code == 200
    metrics = response.json()
    assert metrics["roc_auc"] >= 0.84
    assert "accuracy" in metrics
    assert "precision" in metrics
    assert "recall" in metrics
    assert "explanations" in metrics
    assert "top_drivers" in metrics

def test_preview_customer_endpoint():
    payload = {
        "tenure": 2,
        "monthly_charges": 85.0,
        "contract": "Month-to-month",
        "internet_service": "Fiber optic",
        "payment_method": "Electronic check",
        "tech_support": "No",
        "online_security": "No",
        "paperless_billing": "Yes",
        "senior_citizen": 0
    }
    response = client.post("/api/v1/customers/preview", json=payload)
    assert response.status_code == 200
    res = response.json()
    assert "data" in res
    assert "model" in res
    assert "risk" in res
    assert "reasons" in res
    assert "offer" in res
    assert "campaign" in res
    assert res["risk"]["risk_pct"] > 35.0
    assert len(res["reasons"]) == 3

def test_create_and_fetch_new_customer():
    payload = {
        "tenure": 36,
        "monthly_charges": 45.0,
        "contract": "Two year",
        "internet_service": "DSL",
        "payment_method": "Bank transfer (automatic)",
        "tech_support": "Yes",
        "online_security": "Yes",
        "paperless_billing": "No",
        "senior_citizen": 0
    }
    create_res = client.post("/api/v1/customers", json=payload)
    assert create_res.status_code == 200
    new_cust = create_res.json()
    assert new_cust["id"].startswith("NEW-")
    assert new_cust["risk"] < 35.0

    # Fetch journey for newly created customer
    journey_res = client.get(f"/api/v1/customers/{new_cust['id']}/journey")
    assert journey_res.status_code == 200
    j_data = journey_res.json()
    assert "scored by the final model" in j_data["model"]["note"]
    assert "offer_status" in j_data["offer"]

def test_update_customer_offer():
    # Pick a customer and apply offer
    cid = "7590-VHVEG"
    patch_res = client.patch(f"/api/v1/customers/{cid}/offer", json={"offer_status": "Applied"})
    assert patch_res.status_code == 200
    assert patch_res.json()["offer_status"] == "Applied"

    # Verify journey reflects Applied
    journey_res = client.get(f"/api/v1/customers/{cid}/journey")
    assert journey_res.status_code == 200
    assert journey_res.json()["offer"]["offer_status"] == "Applied"

def test_update_customer_offer_unknown_customer_returns_404():
    unknown_id = "UNKNOWN-99999"
    patch_res = client.patch(f"/api/v1/customers/{unknown_id}/offer", json={"offer_status": "Applied"})
    assert patch_res.status_code == 404
    assert "not found" in patch_res.json()["detail"].lower()

def test_simulate_campaign_math_exact():
    payload = {
        "budget": 10000.0,
        "cost_per_customer": 10.0,
        "expected_save_rate": 10.0
    }
    response = client.post("/api/v1/simulate-campaign", json=payload)
    assert response.status_code == 200
    res = response.json()
    assert "customers_contacted" in res
    assert "expected_churners" in res
    assert "expected_saves" in res
    assert "estimated_saved" in res
    assert "revenue_protected" in res
    assert "cost_per_save" in res
    assert "spend" in res
    assert "break_even_save_rate" in res
    assert "scenarios" in res
    assert "curve" in res

    # spend = customers_contacted * cost_per_customer
    assert res["spend"] == res["customers_contacted"] * 10.0
    assert res["customers_contacted"] == 1000
    # expected_saves = expected_churners * save_rate
    assert res["expected_saves"] == round(res["expected_churners"] * 0.10, 1)
    assert res["estimated_saved"] == int(round(res["expected_saves"]))
    assert abs(res["cost_per_save"] - (res["spend"] / res["expected_saves"])) < 0.10

    # Scenarios low, base, high
    assert "low" in res["scenarios"]
    assert "base" in res["scenarios"]
    assert "high" in res["scenarios"]
    assert res["scenarios"]["low"]["save_rate"] == 5.0
    assert res["scenarios"]["base"]["save_rate"] == 10.0
    assert res["scenarios"]["high"]["save_rate"] == 15.0

    # Curve points: 21 points
    assert len(res["curve"]) == 21

def test_campaign_targets_and_csv_export():
    targets_res = client.get("/api/v1/campaign/targets?budget=10000&cost_per_customer=10&page=1&page_size=10")
    assert targets_res.status_code == 200
    t_data = targets_res.json()
    assert t_data["total"] == 1000
    assert len(t_data["items"]) == 10
    first = t_data["items"][0]
    assert "annualRevenueAtRisk" in first
    assert "expectedLoss" in first

    export_res = client.get("/api/v1/campaign/targets/export?budget=10000&cost_per_customer=10")
    assert export_res.status_code == 200
    assert "text/csv" in export_res.headers["content-type"]
    csv_text = export_res.text
    assert "Customer ID,Name,Contract" in csv_text
    lines = csv_text.strip().split("\n")
    # Header + 1000 rows
    assert len(lines) == 1001

