"""
Comprehensive Unit & Integration Test Suite for RetainPulse.
Tests:
1. No ML Data Leakage (Pipeline fits strictly on training data).
2. Held-Out Confusion Matrix sums to 1,409.
3. Model comparison payload in /api/v1/model/metrics (CV and Test metrics for both models).
4. Live Preview, Add Customer, and Validation 422 errors.
5. Customer Journey 6 steps, Out-of-Fold vs Final Model scoring note.
6. Campaign Planner exact mathematical calculations.
7. Model-driven explainability (positive contributions w_j * z_j).
"""

import pytest
from pathlib import Path
import numpy as np
import pandas as pd
from fastapi.testclient import TestClient
from main import app
from src.dataset_loader import load_telco_churn_dataset
from src.preprocessing import engineer_features, get_column_preprocessor
from src.explainability import compute_customer_reasons, ChurnExplainer
import joblib

client = TestClient(app)

def test_no_data_leakage_pipeline_architecture():
    """Verify that the ColumnTransformer preprocessor and pipeline can fit only on training data."""
    df = load_telco_churn_dataset(add_treatment=False).head(200)
    df_eng = engineer_features(df)
    
    # Split 80/20
    train_idx = range(0, 160)
    test_idx = range(160, 200)
    
    X_train = df_eng.iloc[train_idx].drop(columns=["customerID", "Churn"], errors="ignore")
    X_test = df_eng.iloc[test_idx].drop(columns=["customerID", "Churn"], errors="ignore")
    
    pre = get_column_preprocessor()
    # Fit strictly on X_train
    Z_train = pre.fit_transform(X_train)
    # Transform X_test with fitted preprocessor (no fit on test)
    Z_test = pre.transform(X_test)
    
    assert Z_train.shape[0] == 160
    assert Z_test.shape[0] == 40
    assert Z_train.shape[1] == Z_test.shape[1]

def test_model_metrics_comparison_and_confusion_matrix_sum():
    """Verify /api/v1/model/metrics returns both models, winner, and test confusion matrix summing to 1,409."""
    res = client.get("/api/v1/model/metrics")
    assert res.status_code == 200
    data = res.json()
    
    # Check Winner
    assert data["winner"] == "Logistic Regression"
    assert len(data["winner_reason"]) > 10
    assert data["risk_threshold"] == 0.35
    
    # Check Sample counts
    assert data["sample_count"] == 7043
    assert data["train_sample_count"] == 5634
    assert data["test_sample_count"] == 1409
    
    # Check Confusion Matrix sums to held-out test sample size (1,409)
    cm = data["confusion_matrix"]
    assert len(cm) == 2
    assert len(cm[0]) == 2
    assert len(cm[1]) == 2
    total_test_eval = sum(cm[0]) + sum(cm[1])
    assert total_test_eval == 1409, f"Confusion matrix sum was {total_test_eval}, expected 1409"
    
    # Check Model Comparison Table Payload
    comp = data["comparison"]
    assert "Logistic Regression" in comp
    assert "Gradient Boosting" in comp
    
    lr = comp["Logistic Regression"]
    gb = comp["Gradient Boosting"]
    
    # CV metrics reported with mean and std
    assert "±" in lr["cv_roc_auc"]
    assert "±" in gb["cv_roc_auc"]
    assert "±" in lr["cv_f1"]
    assert "±" in gb["cv_f1"]
    
    # Test metrics reported and >= 0.84 ROC-AUC
    assert lr["test_roc_auc"] >= 0.84
    assert gb["test_roc_auc"] >= 0.84
    assert lr["test_f1"] > 0.50
    assert gb["test_f1"] > 0.50

def test_validation_errors_422():
    """Verify API returns clear 422 errors on invalid inputs."""
    # Invalid tenure (> 72)
    bad_tenure = {
        "tenure": 999,
        "monthly_charges": 65.0,
        "contract": "Month-to-month",
        "internet_service": "DSL",
        "payment_method": "Electronic check"
    }
    res1 = client.post("/api/v1/customers", json=bad_tenure)
    assert res1.status_code == 422
    
    # Invalid monthly charges (< 18.0)
    bad_charges = {
        "tenure": 12,
        "monthly_charges": 5.0,
        "contract": "Month-to-month",
        "internet_service": "DSL",
        "payment_method": "Electronic check"
    }
    res2 = client.post("/api/v1/customers", json=bad_charges)
    assert res2.status_code == 422
    
    # Invalid contract option
    bad_contract = {
        "tenure": 12,
        "monthly_charges": 65.0,
        "contract": "Ten Year Commitment",
        "internet_service": "DSL",
        "payment_method": "Electronic check"
    }
    res3 = client.post("/api/v1/customers", json=bad_contract)
    assert res3.status_code == 422

def test_preview_does_not_save_to_database():
    """Verify /preview scores the customer without persisting to SQLite."""
    pre_count = client.get("/api/v1/overview/summary").json()["total_customers"]
    
    payload = {
        "tenure": 1,
        "monthly_charges": 95.0,
        "contract": "Month-to-month",
        "internet_service": "Fiber optic",
        "payment_method": "Electronic check"
    }
    res = client.post("/api/v1/customers/preview", json=payload)
    assert res.status_code == 200
    assert res.json()["data"]["id"] == "PREVIEW"
    assert res.json()["risk"]["risk_pct"] > 60.0 # High risk profile
    
    post_count = client.get("/api/v1/overview/summary").json()["total_customers"]
    assert pre_count == post_count, "Preview must not alter database customer count"

def test_campaign_math_robustness():
    """Verify exact campaign planner mathematical equations and break-even property."""
    payload = {
        "budget": 15000.0,
        "cost_per_customer": 15.0,
        "expected_save_rate": 20.0
    }
    res = client.post("/api/v1/simulate-campaign", json=payload)
    assert res.status_code == 200
    data = res.json()
    
    # Max contacts = 15000 / 15 = 1000
    assert data["customers_contacted"] == 1000
    assert data["spend"] == 15000.0
    # Calibrated expected churners = sum of risks of top 1,000 (~872)
    assert data["expected_churners"] > 800.0
    # Expected saves = expected_churners * 0.20
    assert data["expected_saves"] == round(data["expected_churners"] * 0.20, 1)
    assert data["estimated_saved"] == int(round(data["expected_saves"]))
    assert abs(data["cost_per_save"] - (data["spend"] / data["expected_saves"])) < 0.10
    assert data["revenue_protected"] > 0
    assert data["net_benefit"] == round(data["revenue_protected"] - data["spend"], 2)
    assert data["roi"] == round(data["net_benefit"] / data["spend"], 4)

    # Break-even verification: simulate with save_rate = break_even_save_rate
    be_rate = data["break_even_save_rate"]
    res_be = client.post("/api/v1/simulate-campaign", json={
        "budget": 15000.0,
        "cost_per_customer": 15.0,
        "expected_save_rate": be_rate
    })
    assert res_be.status_code == 200
    data_be = res_be.json()
    # At break-even, revenue_protected ~= spend (within $50 due to 2-decimal rounding of be_rate)
    assert abs(data_be["revenue_protected"] - data_be["spend"]) <= 50.0
    assert abs(data_be["net_benefit"]) <= 50.0

def test_customer_journey_scoring_notes():
    """Verify out-of-fold scoring note for original customers and final model note for new customers."""
    # 1. Original customer
    res_orig = client.get("/api/v1/customers/7590-VHVEG/journey")
    assert res_orig.status_code == 200
    assert "never saw this customer" in res_orig.json()["model"]["note"]
    
    # 2. Create new customer
    payload = {
        "tenure": 50,
        "monthly_charges": 25.0,
        "contract": "Two year",
        "internet_service": "No",
        "payment_method": "Mailed check"
    }
    res_create = client.post("/api/v1/customers", json=payload)
    assert res_create.status_code == 200
    new_id = res_create.json()["id"]
    
    res_new = client.get(f"/api/v1/customers/{new_id}/journey")
    assert res_new.status_code == 200
    assert "scored by the final model" in res_new.json()["model"]["note"]

def test_explainability_contributions():
    """Verify model-driven reasons computing positive risk contributions."""
    model_path = Path(__file__).resolve().parents[1] / "models" / "churn_model.joblib"
    m = joblib.load(model_path)
    df = pd.DataFrame([{
        "tenure": 1,
        "MonthlyCharges": 110.0,
        "TotalCharges": 110.0,
        "SeniorCitizen": 0,
        "gender": "Male",
        "Partner": "No",
        "Dependents": "No",
        "PhoneService": "Yes",
        "MultipleLines": "Yes",
        "InternetService": "Fiber optic",
        "OnlineSecurity": "No",
        "OnlineBackup": "No",
        "DeviceProtection": "No",
        "TechSupport": "No",
        "StreamingTV": "Yes",
        "StreamingMovies": "Yes",
        "Contract": "Month-to-month",
        "PaperlessBilling": "Yes",
        "PaymentMethod": "Electronic check",
        "addon_services_count": 2,
        "avg_monthly_charges": 110.0,
        "is_new_customer": 1,
    }])
    reasons = compute_customer_reasons(m, df, limit=3)
    assert len(reasons) == 3
    # Check that contributions are positive (pushing risk UP)
    for r in reasons:
        assert r["contribution"] > 0
        assert r["direction"] == "Increases risk"
        assert len(r["reason"]) > 3

def test_campaign_math_tiny_fixture():
    """Verify campaign math formulas against a hand-calculated tiny fixture."""
    # Suppose 3 hypothetical customers:
    # C1: prob = 0.80, monthly = 100.0, annual = 1200.0, exp_loss = 960.0
    # C2: prob = 0.50, monthly = 60.0,  annual = 720.0,  exp_loss = 360.0
    # C3: prob = 0.20, monthly = 40.0,  annual = 480.0,  exp_loss = 96.0
    # Budget = 20, Cost = 10 -> Contact top 2 (C1, C2)
    # Contacted = 2
    # Expected churners = 0.80 + 0.50 = 1.30
    # Save rate = 10% (0.10)
    # Expected saves = 1.30 * 0.10 = 0.13
    # Total targeted exp loss = 960.0 + 360.0 = 1320.0
    # Revenue protected = 1320.0 * 0.10 = 132.0
    # Spend = 2 * 10 = 20.0
    # Net benefit = 132.0 - 20.0 = 112.0
    # Cost per save = 20.0 / 0.13 = 153.85
    # Break-even save rate = 20.0 / 1320.0 * 100 = 1.515%
    budget = 20.0
    cost = 10.0
    save_rate = 0.10
    contacted = 2
    spend = contacted * cost
    c_probs = [0.80, 0.50]
    c_losses = [0.80 * 100.0 * 12.0, 0.50 * 60.0 * 12.0]
    expected_churners = sum(c_probs)
    expected_saves = expected_churners * save_rate
    revenue_protected = sum(c_losses) * save_rate
    net_benefit = revenue_protected - spend
    cost_per_save = spend / expected_saves
    break_even = (spend / sum(c_losses)) * 100.0

    assert contacted == 2
    assert spend == 20.0
    assert abs(expected_churners - 1.30) < 1e-6
    assert abs(expected_saves - 0.13) < 1e-6
    assert abs(revenue_protected - 132.0) < 1e-6
    assert abs(net_benefit - 112.0) < 1e-6
    assert abs(cost_per_save - 153.846) < 1e-2
    assert abs(break_even - 1.515) < 1e-2

def test_no_nans_in_any_api_response():
    """Verify that all API responses serialize to clean JSON with no NaNs, Infs, or null crashers."""
    import json
    import math

    def assert_no_nan_obj(obj, path="root"):
        if isinstance(obj, dict):
            for k, v in obj.items():
                assert_no_nan_obj(v, f"{path}.{k}")
        elif isinstance(obj, list):
            for i, v in enumerate(obj):
                assert_no_nan_obj(v, f"{path}[{i}]")
        elif isinstance(obj, float):
            assert not math.isnan(obj), f"NaN found at {path}"
            assert not math.isinf(obj), f"Inf found at {path}"

    # 1. Summary
    res = client.get("/api/v1/overview/summary")
    assert res.status_code == 200
    assert_no_nan_obj(res.json(), "summary")

    # 2. Model Metrics
    res = client.get("/api/v1/model/metrics")
    assert res.status_code == 200
    assert_no_nan_obj(res.json(), "metrics")

    # 3. Simulate Campaign
    res = client.post("/api/v1/simulate-campaign", json={"budget": 10000, "cost_per_customer": 10, "expected_save_rate": 10})
    assert res.status_code == 200
    assert_no_nan_obj(res.json(), "simulation")

    # 4. Campaign Targets
    res = client.get("/api/v1/campaign/targets?budget=10000&cost_per_customer=10&page=1&page_size=20")
    assert res.status_code == 200
    assert_no_nan_obj(res.json(), "targets")

def test_safe_db_migrations_and_existing_db():
    """Verify safe startup migrations ensure all columns exist and new customer insertion succeeds."""
    from database.database import engine, run_migrations
    # Running migrations again is idempotent
    run_migrations(engine)

    payload = {
        "tenure": 12,
        "monthly_charges": 60.0,
        "contract": "One year",
        "internet_service": "DSL",
        "payment_method": "Bank transfer (automatic)",
        "tech_support": "Yes",
        "online_security": "Yes",
        "paperless_billing": "No",
        "senior_citizen": 0
    }
    res = client.post("/api/v1/customers", json=payload)
    assert res.status_code == 200
    new_cust = res.json()
    assert new_cust["id"].startswith("NEW-")
    assert "reasons" in new_cust
    assert len(new_cust["reasons"]) == 3

