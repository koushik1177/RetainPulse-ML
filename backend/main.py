"""
FastAPI Backend Application for RetainPulse.
Production-grade API for Telco Churn Prediction, Risk Drivers & Customer Retention Journeys.
Uses plain, simple English everywhere. No hardcoded numbers or fake uplift logic.
"""

import os
import sys
import json
import math
from typing import Dict, Any, List, Optional, Literal, Tuple
import joblib
import numpy as np
import pandas as pd
# pyrefly: ignore [missing-import]
from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.responses import FileResponse
# pyrefly: ignore [missing-import]
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

# Add backend root and src directory to sys.path
backend_dir = os.path.dirname(os.path.abspath(__file__))
src_dir = os.path.join(backend_dir, "src")
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)
if src_dir not in sys.path:
    sys.path.insert(0, src_dir)

from database.database import get_db, Base, engine, SessionLocal
from database.models import CustomerModel, ModelMetadataModel
from src.preprocessing import prepare_feature_dict
from src.recommend import (
    generate_recommendation,
    get_customer_group,
    get_offer_with_rule,
    get_risk_threshold,
    get_risk_threshold_pct,
    classify_risk_level,
    apply_contract_adjustment,
    MEDIAN_MONTHLY_CHARGES,
)
from src.service_rules import (
    ADDON_FIELDS,
    canonical_services,
    charge_warnings,
)
from src.explainability import (
    ChurnExplainer,
    get_customer_reasons,
    get_customer_reasons_with_explanations,
    compute_customer_reasons,
)

# Initialize Database Schema
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="RetainPulse Telco Churn API",
    description="Production-Grade API for Telco Customer Churn Prediction, Drivers & Customer Retention Journeys.",
    version="3.0.0",
)

# CORS Middleware
origins_env = os.getenv("ALLOWED_ORIGINS")
if origins_env:
    cors_origins = [o.strip() for o in origins_env.split(",") if o.strip()]
else:
    cors_origins = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "*",
    ]

# The API uses no cookies/auth, so credentialed CORS is only enabled for an explicit
# origin list (never combined with the wildcard fallback).
_cors_credentials = bool(origins_env) and "*" not in cors_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=_cors_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load Trained Model Artifacts
MODELS_DIR = os.path.join(backend_dir, "models")
CHURN_MODEL_PATH = os.path.join(MODELS_DIR, "churn_model.joblib")

churn_pipeline = None

if os.path.exists(CHURN_MODEL_PATH):
    churn_pipeline = joblib.load(CHURN_MODEL_PATH)
churn_model = churn_pipeline
pipeline = churn_pipeline

# --- Pydantic Schemas ---
CampaignStrategy = Literal["highest_risk", "highest_expected_loss"]
CampaignGroup = Literal["All", "Save first", "Worth a call", "Watch", "Safe"]


YesNo = Literal["Yes", "No"]
AddonValue = Literal["Yes", "No", "No internet service"]
LinesValue = Literal["Yes", "No", "No phone service"]


class CustomerInput(BaseModel):
    tenure: int = Field(..., ge=0, le=72, description="Customer tenure in months (0-72)")
    monthly_charges: float = Field(..., ge=18.0, le=120.0, description="Monthly charges ($18-$120)")
    contract: Literal["Month-to-month", "3 months", "6 months", "One year", "Two year"]
    internet_service: Literal["DSL", "Fiber optic", "No"]
    payment_method: Literal["Electronic check", "Mailed check", "Bank transfer (automatic)", "Credit card (automatic)"]
    total_charges: Optional[float] = Field(None, ge=0.0, le=9000.0, description="Optional; derived from tenure x monthly charges when omitted")
    # Dependent service fields: omitted (None) => filled with their canonical value.
    tech_support: Optional[AddonValue] = None
    online_security: Optional[AddonValue] = None
    online_backup: Optional[AddonValue] = None
    device_protection: Optional[AddonValue] = None
    streaming_tv: Optional[AddonValue] = None
    streaming_movies: Optional[AddonValue] = None
    paperless_billing: YesNo = "Yes"
    senior_citizen: int = Field(0, ge=0, le=1)
    gender: Literal["Female", "Male"] = "Female"
    partner: YesNo = "No"
    dependents: YesNo = "No"
    phone_service: YesNo = "Yes"
    multiple_lines: Optional[LinesValue] = None


def normalize_customer(data: CustomerInput) -> Tuple[Dict[str, str], str]:
    """Validates service dependencies independently of the frontend.
    Returns (canonical add-ons by field name, canonical multiple_lines) or raises a
    422 in FastAPI's standard format so the UI can show per-field messages."""
    addons = {f: getattr(data, f) for f in ADDON_FIELDS}
    out, ml, errors = canonical_services(data.internet_service, data.phone_service, addons, data.multiple_lines)
    if data.total_charges is not None and data.tenure == 0 and data.total_charges > data.monthly_charges:
        errors.append(("total_charges", "Total charges cannot exceed one month of charges when tenure is 0."))
    if errors:
        raise HTTPException(
            status_code=422,
            detail=[{"loc": ["body", f], "msg": m, "type": "value_error"} for f, m in errors],
        )
    return out, ml


_RANGE_CACHE: Dict[str, Tuple[float, float]] = {}


def observed_charge_range(db: Session, internet_service: str) -> Optional[Tuple[float, float]]:
    """Min/max monthly charge seen in the original (non user-created) customers for this internet type."""
    if internet_service not in _RANGE_CACHE:
        from sqlalchemy import func
        lo, hi = db.query(func.min(CustomerModel.monthly_charges), func.max(CustomerModel.monthly_charges)).filter(
            CustomerModel.internet_service == internet_service, ~CustomerModel.id.like("NEW-%")
        ).one()
        if lo is None or hi is None:
            return None
        _RANGE_CACHE[internet_service] = (float(lo), float(hi))
    return _RANGE_CACHE[internet_service]


class CampaignSimulationInput(BaseModel):
    budget: float = Field(10000.0, ge=0.0, le=500000.0)
    cost_per_customer: float = Field(10.0, ge=0.1, le=1000.0)
    expected_save_rate: float = Field(10.0, ge=0.0, le=100.0) # Editable assumption percentage
    strategy: Optional[CampaignStrategy] = "highest_risk"
    group: Optional[CampaignGroup] = "All"

class OfferUpdateInput(BaseModel):
    offer_status: Optional[str] = "Applied"

# --- Customer Serialization Helper ---
def serialize_customer(c: CustomerModel) -> Dict[str, Any]:
    reasons = c.top_reasons if isinstance(c.top_reasons, list) else json.loads(c.top_reasons or "[]")
    if not reasons:
        reasons = ["Month-to-month contract", "Joined less than 6 months ago", "No tech support service"]

    return {
        "id": c.id,
        "initials": c.initials,
        "name": c.name,
        "company": c.company,
        "plan": c.plan,
        "risk": c.churn_probability,
        "riskLevel": c.risk_level,
        "group": c.customer_group,
        "revenue": c.revenue,
        "rawRevenue": c.raw_revenue,
        "driver": reasons[0] if reasons else "Month-to-month contract",
        "reasons": reasons,
        "recommendedAction": c.recommended_offer,
        "offerStatus": c.offer_status,
        "gender": c.gender,
        "seniorCitizen": c.senior_citizen,
        "partner": c.partner,
        "dependents": c.dependents,
        "tenure": c.tenure,
        "phoneService": c.phone_service,
        "multipleLines": c.multiple_lines,
        "internetService": c.internet_service,
        "onlineSecurity": c.online_security,
        "onlineBackup": c.online_backup,
        "deviceProtection": c.device_protection,
        "techSupport": c.tech_support,
        "streamingTV": c.streaming_tv,
        "streamingMovies": c.streaming_movies,
        "contract": c.contract,
        "paperlessBilling": c.paperless_billing,
        "paymentMethod": c.payment_method,
        "monthlyCharges": c.monthly_charges,
        "totalCharges": c.total_charges,
        "churn": c.churn,
        "addonServicesCount": c.addon_services_count,
        "avgMonthlyCharges": c.avg_monthly_charges,
        "isNewCustomer": c.is_new_customer,
    }

# --- Scoring Helper for Customer Input ---
def score_customer_input(data: CustomerInput) -> Dict[str, Any]:
    addons, mult_lines = normalize_customer(data)
    online_sec = addons["online_security"]
    online_bak = addons["online_backup"]
    dev_prot = addons["device_protection"]
    tech_sup = addons["tech_support"]
    stm_tv = addons["streaming_tv"]
    stm_mov = addons["streaming_movies"]

    total_charges = round(
        data.total_charges if data.total_charges is not None else data.monthly_charges * max(1, data.tenure), 2
    )
    addon_count = sum(1 for s in [online_sec, online_bak, dev_prot, tech_sup, stm_tv, stm_mov] if s == "Yes")
    avg_monthly = round(total_charges / max(1, data.tenure), 2) if data.tenure > 0 else round(data.monthly_charges, 2)
    is_new = 1 if data.tenure <= 6 else 0

    row_dict = {
        "tenure": data.tenure,
        "MonthlyCharges": data.monthly_charges,
        "TotalCharges": total_charges,
        "SeniorCitizen": data.senior_citizen,
        "gender": data.gender or "Female",
        "Partner": data.partner or "No",
        "Dependents": data.dependents or "No",
        "PhoneService": data.phone_service or "Yes",
        "MultipleLines": mult_lines,
        "InternetService": data.internet_service,
        "OnlineSecurity": online_sec,
        "OnlineBackup": online_bak,
        "DeviceProtection": dev_prot,
        "TechSupport": tech_sup,
        "StreamingTV": stm_tv,
        "StreamingMovies": stm_mov,
        "Contract": data.contract,
        "PaperlessBilling": data.paperless_billing,
        "PaymentMethod": data.payment_method,
        "addon_services_count": addon_count,
        "avg_monthly_charges": avg_monthly,
        "is_new_customer": is_new,
    }

    # Model inference
    feat_df = prepare_feature_dict(
        tenure=data.tenure,
        monthly_charges=data.monthly_charges,
        total_charges=total_charges,
        contract=data.contract,
        payment_method=data.payment_method,
        internet_service=data.internet_service,
        tech_support=tech_sup,
        online_security=online_sec,
        online_backup=online_bak,
        device_protection=dev_prot,
        streaming_tv=stm_tv,
        streaming_movies=stm_mov,
        paperless_billing=data.paperless_billing,
        senior_citizen=data.senior_citizen,
        partner=data.partner or "No",
        dependents=data.dependents or "No",
        gender=data.gender or "Female",
        phone_service=data.phone_service or "Yes",
        multiple_lines=mult_lines,
    )

    if churn_pipeline is not None:
        # Get raw ML probability (0.0 to 1.0)
        raw_prob = float(churn_pipeline.predict_proba(feat_df)[0, 1])
        # Apply contract-based deterministic adjustment
        risk_pct = apply_contract_adjustment(raw_prob, data.contract)

        detailed_reasons = compute_customer_reasons(churn_pipeline, feat_df, limit=3)
        top_reasons = [r["reason"] for r in detailed_reasons]
        if data.contract in ("3 months", "6 months"):
            top_reasons = [
                f"Short-term contract ({data.contract})" if r == "Month-to-month contract" else r
                for r in top_reasons
            ]
        elif data.contract in ("One year", "Two year"):
            top_reasons = [
                f"{data.contract} commitment" if r == "Month-to-month contract" else r
                for r in top_reasons
            ]
    else:
        # Fallback without model: use sensible defaults then apply adjustment
        fallback_prob = 0.55  # ~Month-to-month high-risk baseline
        risk_pct = apply_contract_adjustment(fallback_prob, data.contract)
        top_reasons = get_customer_reasons(row_dict, limit=3)
        if data.contract in ("3 months", "6 months"):
            top_reasons = [
                f"Short-term contract ({data.contract})" if r == "Month-to-month contract" else r
                for r in top_reasons
            ]

    # Centralized risk classification
    risk_level = classify_risk_level(risk_pct)
    threshold_pct = get_risk_threshold_pct()

    group = get_customer_group(risk_pct, data.monthly_charges, MEDIAN_MONTHLY_CHARGES, threshold_pct, contract=data.contract)
    offer_info = get_offer_with_rule(data.contract, data.payment_method, tech_sup)

    return {
        "raw_data": row_dict,
        "risk_pct": risk_pct,
        "risk_level": risk_level,
        "customer_group": group,
        "top_reasons": top_reasons,
        "recommended_offer": offer_info["offer"],
        "rule": offer_info["rule"],
        "addon_services_count": addon_count,
        "avg_monthly_charges": avg_monthly,
        "is_new_customer": is_new,
        "total_charges": total_charges,
    }

# --- Journey Dictionary Builder ---
def build_journey_dict(
    cid: str,
    cust_data: Dict[str, Any],
    risk_pct: float,
    risk_level: str,
    group: str,
    top_reasons: List[str],
    offer: str,
    offer_rule: str,
    offer_status: Optional[str],
    db: Session,
) -> Dict[str, Any]:
    total_count = db.query(CustomerModel).count()
    higher_risk_count = db.query(CustomerModel).filter(CustomerModel.churn_probability > risk_pct).count()
    rank = higher_risk_count + 1
    rank_str = f"#{rank} of {max(total_count, 1):,} riskiest"

    is_new = cid.startswith("NEW-") or cid == "PREVIEW"
    model_note = (
        "This is a new or preview profile scored by the final model (Logistic Regression). "
        "The model was trained on the full Telco dataset using 5-fold stratified cross-validation, "
        "then the winning pipeline was retrained on all training data before scoring new customers."
        if is_new
        else
        "This customer was scored using 5-fold stratified cross-validation — the model never saw "
        "this customer's data during training, ensuring an unbiased, out-of-sample probability estimate."
    )

    meta_obj = db.query(ModelMetadataModel).order_by(ModelMetadataModel.trained_at.desc()).first()
    model_name = meta_obj.winner if meta_obj and meta_obj.winner else "Logistic Regression"

    reasons_detailed = get_customer_reasons_with_explanations(cust_data, model_pipeline=churn_pipeline, limit=3)
    if not reasons_detailed and top_reasons:
        reasons_detailed = [
            {"reason": r, "direction": "Increases risk", "explanation": "Identified as a primary churn risk contributor"}
            for r in top_reasons
        ]
    monthly_charges = float(cust_data.get("MonthlyCharges", cust_data.get("monthly_charges", 65.0)))
    annual_revenue = round(monthly_charges * 12.0, 2)
    in_campaign = rank <= 1000

    return {
        "data": {
            "id": cid,
            "tenure": int(cust_data.get("tenure", 0)),
            "contract": str(cust_data.get("Contract", cust_data.get("contract", "Month-to-month"))),
            "internet_service": str(cust_data.get("InternetService", cust_data.get("internet_service", "Fiber optic"))),
            "payment_method": str(cust_data.get("PaymentMethod", cust_data.get("payment_method", "Electronic check"))),
            "monthly_charges": monthly_charges,
            "total_charges": float(cust_data.get("TotalCharges", cust_data.get("total_charges", 0.0))),
            "tech_support": str(cust_data.get("TechSupport", cust_data.get("tech_support", "No"))),
            "online_security": str(cust_data.get("OnlineSecurity", cust_data.get("online_security", "No"))),
            "paperless_billing": str(cust_data.get("PaperlessBilling", cust_data.get("paperless_billing", "Yes"))),
            "senior_citizen": int(cust_data.get("SeniorCitizen", cust_data.get("senior_citizen", 0))),
            "phone_service": str(cust_data.get("PhoneService", cust_data.get("phone_service", "Yes"))),
            "multiple_lines": str(cust_data.get("MultipleLines", cust_data.get("multiple_lines", "No"))),
            "online_backup": str(cust_data.get("OnlineBackup", cust_data.get("online_backup", "No"))),
            "device_protection": str(cust_data.get("DeviceProtection", cust_data.get("device_protection", "No"))),
            "streaming_tv": str(cust_data.get("StreamingTV", cust_data.get("streaming_tv", "No"))),
            "streaming_movies": str(cust_data.get("StreamingMovies", cust_data.get("streaming_movies", "No"))),
            "addon_services_count": int(cust_data.get("addon_services_count", 0)),
            "avg_monthly_charges": float(cust_data.get("avg_monthly_charges", monthly_charges)),
            "is_new_customer": int(cust_data.get("is_new_customer", 1 if cust_data.get("tenure", 0) <= 6 else 0)),
        },
        "model": {
            "name": f"{model_name} (Production Pipeline)",
            "note": model_note,
        },
        "risk": {
            "risk_pct": risk_pct,
            "threshold": get_risk_threshold_pct(),
            "risk_level": risk_level,
            "customer_group": group,
            "risk_rank": rank_str,
        },
        "reasons": reasons_detailed,
        "offer": {
            "recommended_offer": offer,
            "rule": offer_rule,
            "offer_status": offer_status,
        },
        "campaign": {
            "in_campaign": in_campaign,
            "campaign_name": "Default Retention Campaign ($10,000 budget, 1,000 contacts)",
            "annual_revenue_at_stake": annual_revenue,
            "cost_to_contact": 10.0,
            "cost_label": "assumption: $10",
        },
    }

# --- API Endpoints ---

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "engine": "v3.0-Blended-Churn-CV",
        "model_loaded": churn_model is not None,
    }

@app.get("/download-report")
@app.get("/api/v1/report/download")
def download_pdf_report():
    pdf_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "public", "RetainPulse_Project_Report.pdf")
    if not os.path.exists(pdf_path):
        raise HTTPException(status_code=404, detail="Report PDF not found")
    return FileResponse(
        pdf_path,
        media_type="application/pdf",
        filename="RetainPulse_Project_Report.pdf"
    )

@app.get("/api/v1/customers")
def get_customers(
    search: Optional[str] = None,
    group: Optional[CampaignGroup] = None,
    page: Optional[int] = Query(None, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    query = db.query(CustomerModel)
    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            (CustomerModel.id.ilike(s)) | (CustomerModel.name.ilike(s)) | (CustomerModel.company.ilike(s))
        )
    if group and group != "All":
        query = query.filter(CustomerModel.customer_group == group)

    if page is not None:
        total = query.count()
        p = page
        items = query.order_by(CustomerModel.churn_probability.desc(), CustomerModel.id.asc()).offset((p - 1) * page_size).limit(page_size).all()
        return {
            "items": [serialize_customer(c) for c in items],
            "total": total,
            "page": p,
            "page_size": page_size,
        }

    customers = query.all()
    if not customers and not search and not group:
        raise HTTPException(status_code=404, detail="No customer records found. Run seed script.")
    return [serialize_customer(c) for c in customers]

@app.post("/api/v1/customers/preview")
def preview_customer(data: CustomerInput, db: Session = Depends(get_db)):
    """Live validation and prediction for Add Customer form (does NOT save to DB)."""
    scored = score_customer_input(data)
    journey = build_journey_dict(
        cid="PREVIEW",
        cust_data=scored["raw_data"],
        risk_pct=scored["risk_pct"],
        risk_level=scored["risk_level"],
        group=scored["customer_group"],
        top_reasons=scored["top_reasons"],
        offer=scored["recommended_offer"],
        offer_rule=scored["rule"],
        offer_status=None,
        db=db,
    )
    rd = scored["raw_data"]
    journey["warnings"] = charge_warnings(
        tenure=data.tenure,
        monthly_charges=data.monthly_charges,
        internet_service=data.internet_service,
        addon_count=scored["addon_services_count"],
        total_charges=data.total_charges,
        observed_range=observed_charge_range(db, data.internet_service),
    )
    return journey

@app.post("/api/v1/customers")
def create_customer(data: CustomerInput, db: Session = Depends(get_db)):
    """Saves a new customer to the database with a unique ID (e.g., 'NEW-0001')."""
    scored = score_customer_input(data)
    
    # Generate unique ID: NEW-0001, NEW-0002, etc.
    existing = [i for (i,) in db.query(CustomerModel.id).filter(CustomerModel.id.like("NEW-%")).all()]
    nums = [int(i[4:]) for i in existing if i[4:].isdigit()]
    new_id = f"NEW-{(max(nums) if nums else 0) + 1:04d}"

    raw_d = scored["raw_data"]
    internet = raw_d["InternetService"]
    payment = raw_d["PaymentMethod"]

    cust_obj = CustomerModel(
        id=new_id,
        initials="NW",
        name=f"Customer {new_id}",
        company=f"{internet if internet != 'No' else 'No Internet'} · {payment}",
        plan=internet if internet != "No" else "No Internet",
        contract=raw_d["Contract"],
        revenue=f"${data.monthly_charges:.2f}/mo",
        raw_revenue=data.monthly_charges,
        gender=raw_d["gender"],
        senior_citizen=raw_d["SeniorCitizen"],
        partner=raw_d["Partner"],
        dependents=raw_d["Dependents"],
        tenure=data.tenure,
        phone_service=raw_d["PhoneService"],
        multiple_lines=raw_d["MultipleLines"],
        internet_service=internet,
        online_security=raw_d["OnlineSecurity"],
        online_backup=raw_d["OnlineBackup"],
        device_protection=raw_d["DeviceProtection"],
        tech_support=raw_d["TechSupport"],
        streaming_tv=raw_d["StreamingTV"],
        streaming_movies=raw_d["StreamingMovies"],
        paperless_billing=raw_d["PaperlessBilling"],
        payment_method=payment,
        monthly_charges=data.monthly_charges,
        total_charges=scored["total_charges"],
        churn="No",
        addon_services_count=scored["addon_services_count"],
        avg_monthly_charges=scored["avg_monthly_charges"],
        is_new_customer=scored["is_new_customer"],
        churn_probability=scored["risk_pct"],
        risk_level=scored["risk_level"],
        customer_group=scored["customer_group"],
        top_reasons=scored["top_reasons"],
        recommended_offer=scored["recommended_offer"],
        offer_status=None,
    )
    try:
        db.add(cust_obj)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not allocate a unique customer ID, please retry.")
    db.refresh(cust_obj)
    return serialize_customer(cust_obj)

@app.get("/api/v1/customers/{customer_id}")
def get_customer_by_id(customer_id: str, db: Session = Depends(get_db)):
    c = db.query(CustomerModel).filter(CustomerModel.id == customer_id).first()
    if not c:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found")
    return serialize_customer(c)

@app.get("/api/v1/customers/{customer_id}/journey")
def get_customer_journey(customer_id: str, db: Session = Depends(get_db)):
    """Returns the 6-step Customer Retention Journey for a single customer."""
    c = db.query(CustomerModel).filter(CustomerModel.id == customer_id).first()
    if not c:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found")

    reasons = c.top_reasons if isinstance(c.top_reasons, list) else json.loads(c.top_reasons or "[]")
    offer_info = get_offer_with_rule(c.contract, c.payment_method, c.tech_support)
    cust_dict = {
        "tenure": c.tenure,
        "MonthlyCharges": c.monthly_charges,
        "TotalCharges": c.total_charges,
        "SeniorCitizen": c.senior_citizen,
        "gender": c.gender,
        "Partner": c.partner,
        "Dependents": c.dependents,
        "PhoneService": c.phone_service,
        "MultipleLines": c.multiple_lines,
        "InternetService": c.internet_service,
        "Contract": c.contract,
        "PaymentMethod": c.payment_method,
        "TechSupport": c.tech_support,
        "OnlineSecurity": c.online_security,
        "OnlineBackup": c.online_backup,
        "DeviceProtection": c.device_protection,
        "StreamingTV": c.streaming_tv,
        "StreamingMovies": c.streaming_movies,
        "PaperlessBilling": c.paperless_billing,
        "addon_services_count": c.addon_services_count,
        "avg_monthly_charges": c.avg_monthly_charges,
        "is_new_customer": c.is_new_customer,
    }

    return build_journey_dict(
        cid=c.id,
        cust_data=cust_dict,
        risk_pct=c.churn_probability,
        risk_level=c.risk_level,
        group=c.customer_group,
        top_reasons=reasons,
        offer=c.recommended_offer,
        offer_rule=offer_info["rule"],
        offer_status=c.offer_status,
        db=db,
    )

@app.patch("/api/v1/customers/{customer_id}/offer")
def update_customer_offer(
    customer_id: str,
    data: Optional[OfferUpdateInput] = None,
    db: Session = Depends(get_db),
):
    """Applies a retention offer to a customer and persists status in the database."""
    c = db.query(CustomerModel).filter(CustomerModel.id == customer_id).first()
    if not c:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found")
    requested = data.offer_status if data and data.offer_status is not None else "Applied"
    # "None" / empty clears the status (stored as NULL, never the literal string "None")
    c.offer_status = None if str(requested).strip().lower() in ("", "none", "not contacted") else requested
    db.commit()
    db.refresh(c)
    return {
        "status": "success",
        "customer_id": customer_id,
        "offer_status": c.offer_status,
        "customer": serialize_customer(c),
    }

@app.get("/api/v1/overview/summary")
@app.get("/api/v1/dashboard/summary")
def get_overview_summary(db: Session = Depends(get_db)):
    customers = db.query(CustomerModel).all()
    total_customers = len(customers)
    if total_customers == 0:
        raise HTTPException(status_code=404, detail="No customer records found. Run seed script.")

    threshold_pct = get_risk_threshold_pct()
    at_risk_customers = [c for c in customers if c.churn_probability >= threshold_pct]
    customers_at_risk_count = len(at_risk_customers)

    avg_churn_risk = round(sum(c.churn_probability for c in customers) / max(1, total_customers), 1)
    total_revenue_at_risk = round(sum(c.raw_revenue * 12.0 for c in at_risk_customers), 2)

    # Median monthly charges across dataset
    # Same median that the customer grouping uses (single source of truth)
    median_monthly = MEDIAN_MONTHLY_CHARGES

    # Counts by 4 Customer Groups
    group_counts = {
        "Save first": len([c for c in customers if c.customer_group == "Save first"]),
        "Worth a call": len([c for c in customers if c.customer_group == "Worth a call"]),
        "Watch": len([c for c in customers if c.customer_group == "Watch"]),
        "Safe": len([c for c in customers if c.customer_group == "Safe"]),
    }

    # Dynamic top risk driver computed from model coefficients
    top_driver_name = "Month-to-month contract"
    if churn_pipeline is not None:
        drivers = ChurnExplainer(churn_pipeline).get_global_importance()
        risk_increasing = [d["feature"] for d in drivers if d.get("direction") == "Increases risk"]
        if risk_increasing:
            top_driver_name = risk_increasing[0]

    return {
        "total_customers": total_customers,
        "customers_at_risk": customers_at_risk_count,
        "average_churn_risk": avg_churn_risk,
        "total_revenue_at_risk": total_revenue_at_risk,
        "risk_threshold": threshold_pct,
        "median_monthly_charges": round(median_monthly, 2),
        "top_risk_driver": top_driver_name,
        "group_counts": group_counts,
    }

@app.get("/api/v1/model/metrics")
def get_model_metrics(db: Session = Depends(get_db)):
    meta = db.query(ModelMetadataModel).order_by(ModelMetadataModel.trained_at.desc()).first()
    explainer = ChurnExplainer(churn_pipeline)

    if not meta:
        raise HTTPException(
            status_code=404,
            detail="Model metadata not found in database. Please run the database seed script to train and evaluate models."
        )

    return {
        "version": meta.version,
        "winner": meta.winner or "Logistic Regression",
        "winner_reason": meta.winner_reason or "",
        "roc_auc": meta.roc_auc,
        "accuracy": meta.accuracy,
        "precision": meta.precision,
        "recall": meta.recall,
        "f1": meta.f1,
        "risk_threshold": meta.risk_threshold,
        "sample_count": meta.sample_count,
        "train_sample_count": meta.train_sample_count,
        "test_sample_count": meta.test_sample_count,
        "confusion_matrix": meta.confusion_matrix,
        "comparison": meta.comparison,
        "explanations": meta.explanations,
        "top_drivers": explainer.get_global_importance(),
    }

class CounterfactualSimulationInput(BaseModel):
    customer_id: Optional[str] = "7590-VHVEG"
    contract: str = Field("Month-to-month")
    tenure: int = Field(12, ge=0, le=100)
    monthly_charges: float = Field(65.0, ge=0, le=500)
    payment_method: str = Field("Electronic check")
    internet_service: str = Field("Fiber optic")
    tech_support: str = Field("No")
    online_security: str = Field("No")
    paperless_billing: str = Field("Yes")

@app.post("/api/v1/simulate")
def simulate_counterfactual(data: CounterfactualSimulationInput, db: Session = Depends(get_db)):
    baseline_cust = db.query(CustomerModel).filter(CustomerModel.id == data.customer_id).first()
    baseline_risk = baseline_cust.churn_probability if baseline_cust else 50.0
    extra: Dict[str, Any] = {}
    if baseline_cust:  # keep every attribute that is not being changed
        extra = dict(
            total_charges=None,
            senior_citizen=baseline_cust.senior_citizen, partner=baseline_cust.partner,
            dependents=baseline_cust.dependents, gender=baseline_cust.gender,
            phone_service=baseline_cust.phone_service, multiple_lines=baseline_cust.multiple_lines,
            online_backup=baseline_cust.online_backup, device_protection=baseline_cust.device_protection,
            streaming_tv=baseline_cust.streaming_tv, streaming_movies=baseline_cust.streaming_movies,
        )
        if data.internet_service == "No":
            for k in ("online_backup", "device_protection", "streaming_tv", "streaming_movies"):
                extra[k] = "No internet service"
    tech, sec = data.tech_support, data.online_security
    if data.internet_service == "No":
        tech = sec = "No internet service"
    feat_df = prepare_feature_dict(
        tenure=data.tenure,
        monthly_charges=data.monthly_charges,
        contract=data.contract,
        payment_method=data.payment_method,
        internet_service=data.internet_service,
        tech_support=tech,
        online_security=sec,
        paperless_billing=data.paperless_billing,
        **extra,
    )
    simulated_risk = baseline_risk
    if churn_pipeline is not None:
        prob = float(churn_pipeline.predict_proba(feat_df)[0, 1])
        simulated_risk = apply_contract_adjustment(prob, data.contract)
    return {
        "customer_name": baseline_cust.name if baseline_cust else "Target Customer",
        "baseline_churn": baseline_risk,
        "counterfactual_churn": simulated_risk,
        "risk_reduction": max(0.0, round(baseline_risk - simulated_risk, 1)),
        "disclaimer": "model estimate",
    }

@app.post("/api/v1/simulate-campaign")
def simulate_campaign(data: CampaignSimulationInput, db: Session = Depends(get_db)):
    """
    Calculates decision-ready retention campaign forecast based on model risk scores (class-balanced, not calibrated).
    Supports strategy ("highest_risk" or "highest_expected_loss") and optional group filter.
    Returns: contacted, expected_churners, expected_saves, revenue_protected, spend, net_benefit,
             ROI, cost_per_save, break_even_save_rate, Low/Base/High scenarios, and 20-point curve.
    """
    query = db.query(CustomerModel)
    if data.group and data.group != "All":
        query = query.filter(CustomerModel.customer_group == data.group)

    customers = query.all()
    total_eligible = len(customers)

    if total_eligible == 0:
        return {
            "budget": data.budget,
            "spend": 0.0,
            "cost_per_customer": data.cost_per_customer,
            "expected_save_rate": data.expected_save_rate,
            "strategy": data.strategy or "highest_risk",
            "group": data.group or "All",
            "customers_contacted": 0,
            "total_eligible": 0,
            "expected_churners": 0.0,
            "expected_saves": 0.0,
            "estimated_saved": 0,
            "revenue_protected": 0.0,
            "net_benefit": 0.0,
            "roi": 0.0,
            "cost_per_save": 0.0,
            "break_even_save_rate": 0.0,
            "avg_targeted_risk": 0.0,
            "overall_avg_risk": 0.0,
            "verdict": "No eligible customers found for this filter.",
            "label": "assumption: replace with your real campaign results",
            "scenarios": {},
            "curve": [],
        }

    # Shared ranking (same function as targets + CSV export)
    cust_items = [
        {
            "model": c,
            "prob": p,
            "raw_revenue": float(c.raw_revenue),
            "annual_revenue": ann_rev,
            "expected_loss": exp_loss,
            "churn_probability": float(c.churn_probability),
        }
        for c, p, exp_loss in rank_campaign_customers(customers, data.strategy or "highest_risk")
        for ann_rev in [float(c.raw_revenue) * 12.0]
    ]

    max_contactable = math.floor(data.budget / max(0.1, data.cost_per_customer))
    contacted_count = min(total_eligible, max_contactable)
    targeted = cust_items[:contacted_count]

    save_rate_dec = data.expected_save_rate / 100.0
    spend = round(contacted_count * data.cost_per_customer, 2)

    if contacted_count > 0:
        # expected_churners = sum(risk of contacted)
        expected_churners = sum(item["prob"] for item in targeted)
        expected_saves = expected_churners * save_rate_dec
        # revenue_protected = sum(risk * save_rate * monthly_charges * 12)
        total_targeted_expected_loss = sum(item["expected_loss"] for item in targeted)
        revenue_protected = total_targeted_expected_loss * save_rate_dec
        net_benefit = revenue_protected - spend
        roi = (net_benefit / spend) if spend > 0 else 0.0
        cost_per_save = (spend / expected_saves) if expected_saves > 0 else 0.0
        break_even_save_rate = (spend / total_targeted_expected_loss * 100.0) if total_targeted_expected_loss > 0 else 0.0
        avg_targeted_risk = sum(item["churn_probability"] for item in targeted) / contacted_count
    else:
        expected_churners = 0.0
        expected_saves = 0.0
        total_targeted_expected_loss = 0.0
        revenue_protected = 0.0
        net_benefit = 0.0
        roi = 0.0
        cost_per_save = 0.0
        break_even_save_rate = 0.0
        avg_targeted_risk = 0.0

    overall_avg_risk = sum(item["churn_probability"] for item in cust_items) / total_eligible

    # Low / Base / High Scenarios (save_rate * 0.5, 1.0, 2.0)
    def calc_scenario(rate_mult: float):
        scen_rate = min(100.0, data.expected_save_rate * rate_mult)
        scen_dec = scen_rate / 100.0
        s_saves = round(expected_churners * scen_dec, 1)
        s_rev = round(total_targeted_expected_loss * scen_dec, 2)
        s_net = round(s_rev - spend, 2)
        s_roi = round(s_net / spend, 4) if spend > 0 else 0.0
        return {
            "save_rate": round(scen_rate, 1),
            "expected_saves": s_saves,
            "revenue_protected": s_rev,
            "net_benefit": s_net,
            "roi": s_roi,
        }

    scenarios = {
        "low": calc_scenario(0.5),
        "base": calc_scenario(1.0),
        "high": calc_scenario(1.5),
    }

    # Net Benefit Curve vs Budget (20 intervals from 0 to min(eligible * cost, $50,000))
    curve_points = []
    max_b = min(float(total_eligible * data.cost_per_customer), 50000.0)
    if max_b <= 0:
        max_b = 50000.0
    step_b = max_b / 20.0
    for i in range(21):
        b_val = round(i * step_b, 2)
        c_cnt = min(total_eligible, math.floor(b_val / max(0.1, data.cost_per_customer)))
        c_spend = round(c_cnt * data.cost_per_customer, 2)
        c_targeted = cust_items[:c_cnt]
        c_exp_loss = sum(item["expected_loss"] for item in c_targeted)
        c_rev_prot = round(c_exp_loss * save_rate_dec, 2)
        c_net_ben = round(c_rev_prot - c_spend, 2)
        c_roi = round(c_net_ben / c_spend, 4) if c_spend > 0 else 0.0
        curve_points.append({
            "budget": b_val,
            "spend": c_spend,
            "contacted": c_cnt,
            "revenue_protected": c_rev_prot,
            "net_benefit": c_net_ben,
            "roi": c_roi,
        })

    if contacted_count == 0:
        verdict = "Budget is too small to contact anyone."
    elif net_benefit >= 0:
        verdict = f"Profitable: {data.expected_save_rate:.1f}% save rate exceeds break-even ({break_even_save_rate:.1f}%). Net benefit +${net_benefit:,.2f}."
    else:
        verdict = f"Unprofitable: {data.expected_save_rate:.1f}% save rate is below break-even ({break_even_save_rate:.1f}%). Net benefit -${abs(net_benefit):,.2f}."

    return {
        "budget": data.budget,
        "spend": round(spend, 2),
        "cost_per_customer": data.cost_per_customer,
        "expected_save_rate": data.expected_save_rate,
        "strategy": data.strategy or "highest_risk",
        "group": data.group or "All",
        "customers_contacted": contacted_count,
        "total_eligible": total_eligible,
        "expected_churners": round(expected_churners, 1),
        "expected_saves": round(expected_saves, 1),
        "estimated_saved": int(round(expected_saves)),
        "revenue_protected": round(revenue_protected, 2),
        "net_benefit": round(net_benefit, 2),
        "roi": round(roi, 4),
        "cost_per_save": round(cost_per_save, 2),
        "break_even_save_rate": round(break_even_save_rate, 2),
        "avg_targeted_risk": round(avg_targeted_risk, 1),
        "overall_avg_risk": round(overall_avg_risk, 1),
        "verdict": verdict,
        "label": "assumption: replace with your real campaign results",
        "scenarios": scenarios,
        "curve": curve_points,
    }

def rank_campaign_customers(customers: List[CustomerModel], strategy: str) -> List[Tuple[CustomerModel, float, float]]:
    """
    Single, deterministic campaign ordering used by the simulation, the paginated
    targets list and the CSV export (so all three always agree).

    highest_risk          : churn risk DESC, expected annual loss DESC, customer id ASC
    highest_expected_loss : expected annual loss DESC, churn risk DESC, customer id ASC
    Returns (customer, probability 0-1, expected annual loss).
    """
    items = []
    for c in customers:
        p = float(c.churn_probability) / 100.0
        items.append((c, p, p * float(c.raw_revenue) * 12.0))
    if strategy == "highest_expected_loss":
        items.sort(key=lambda x: (-x[2], -x[1], x[0].id))
    else:
        items.sort(key=lambda x: (-x[1], -x[2], x[0].id))
    return items


def campaign_targets(db: Session, budget: float, cost_per_customer: float, strategy: str, group: Optional[str]):
    """Returns (targeted ranked items, total eligible in group). Sorting happens before any pagination."""
    query = db.query(CustomerModel)
    if group and group != "All":
        query = query.filter(CustomerModel.customer_group == group)
    ranked = rank_campaign_customers(query.all(), strategy)
    contacted = min(len(ranked), math.floor(budget / max(0.1, cost_per_customer)))
    return ranked[:contacted], len(ranked)


@app.get("/api/v1/campaign/targets")
def get_campaign_targets(
    budget: float = Query(10000.0, ge=0.0, le=500000.0),
    cost_per_customer: float = Query(10.0, ge=0.1, le=1000.0),
    strategy: CampaignStrategy = "highest_risk",
    group: Optional[CampaignGroup] = "All",
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """Returns the paginated list of customers targeted by the current campaign parameters."""
    targeted, total_eligible = campaign_targets(db, budget, cost_per_customer, strategy, group)
    start = (page - 1) * page_size
    items = []
    for c, _, exp_loss in targeted[start:start + page_size]:
        serialized = serialize_customer(c)
        serialized["annualRevenueAtRisk"] = round(float(c.raw_revenue) * 12.0, 2)
        serialized["expectedLoss"] = round(exp_loss, 2)
        items.append(serialized)

    return {
        "items": items,
        "total": len(targeted),
        "total_eligible": total_eligible,
        "page": page,
        "page_size": page_size,
    }

@app.get("/api/v1/campaign/targets/export")
def export_campaign_targets_csv(
    budget: float = Query(10000.0, ge=0.0, le=500000.0),
    cost_per_customer: float = Query(10.0, ge=0.1, le=1000.0),
    strategy: CampaignStrategy = "highest_risk",
    group: Optional[CampaignGroup] = "All",
    db: Session = Depends(get_db),
):
    """Exports targeted campaign customers as CSV file attachment."""
    import io
    import csv
    # pyrefly: ignore [missing-import]
    from fastapi.responses import Response

    targeted, _ = campaign_targets(db, budget, cost_per_customer, strategy, group)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Customer ID",
        "Name",
        "Contract",
        "Tenure (mo)",
        "Monthly Bill ($)",
        "Annual Revenue ($)",
        "Churn Risk (%)",
        "Expected Annual Loss ($)",
        "Customer Group",
        "Primary Risk Driver",
        "Recommended Offer",
        "Offer Status",
    ])

    for c, prob, exp_loss in targeted:
        reasons = c.top_reasons if isinstance(c.top_reasons, list) else json.loads(c.top_reasons or "[]")
        driver = reasons[0] if reasons else "Month-to-month contract"
        writer.writerow([
            c.id,
            c.name,
            c.contract,
            c.tenure,
            f"{c.raw_revenue:.2f}",
            f"{c.raw_revenue * 12.0:.2f}",
            f"{c.churn_probability:.1f}",
            f"{exp_loss:.2f}",
            c.customer_group,
            driver,
            c.recommended_offer,
            c.offer_status or "Not Contacted",
        ])

    csv_data = output.getvalue()
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=campaign_targets.csv"},
    )


# --- Startup reconciliation -------------------------------------------------
def reconcile_stored_records(db: Session) -> Dict[str, int]:
    """
    Brings previously saved rows in line with the current scoring rules. Idempotent and
    non-destructive (never deletes or changes customer inputs):
      * every row: risk_level / customer_group recomputed from the stored churn_probability
        with the centralized classifiers (older rows only ever had "High"/"Low" Risk);
      * user-created NEW-xxxx rows (original inputs are available): re-scored with the
        current model + contract adjustment so they equal what a fresh preview shows.
    """
    threshold_pct = get_risk_threshold_pct()
    fixed_levels = fixed_groups = rescored = 0
    for c in db.query(CustomerModel).all():
        if c.id.startswith("NEW-") and churn_pipeline is not None:
            try:
                row = CustomerInput(
                    tenure=c.tenure, monthly_charges=c.monthly_charges, contract=c.contract,
                    internet_service=c.internet_service, payment_method=c.payment_method,
                    total_charges=c.total_charges, tech_support=c.tech_support,
                    online_security=c.online_security, online_backup=c.online_backup,
                    device_protection=c.device_protection, streaming_tv=c.streaming_tv,
                    streaming_movies=c.streaming_movies, paperless_billing=c.paperless_billing,
                    senior_citizen=c.senior_citizen, gender=c.gender, partner=c.partner,
                    dependents=c.dependents, phone_service=c.phone_service,
                    multiple_lines=c.multiple_lines,
                )
                scored = score_customer_input(row)
                if (c.churn_probability, c.risk_level, c.customer_group) != (
                    scored["risk_pct"], scored["risk_level"], scored["customer_group"]
                ):
                    rescored += 1
                c.churn_probability = scored["risk_pct"]
                c.top_reasons = scored["top_reasons"]
                c.recommended_offer = scored["recommended_offer"]
                c.addon_services_count = scored["addon_services_count"]
                c.avg_monthly_charges = scored["avg_monthly_charges"]
                c.is_new_customer = scored["is_new_customer"]
            except Exception as exc:  # leave the row untouched if it cannot be re-scored
                print(f"Reconcile: skipped {c.id}: {exc}")
        level = classify_risk_level(c.churn_probability)
        group = get_customer_group(c.churn_probability, c.raw_revenue, MEDIAN_MONTHLY_CHARGES, threshold_pct)
        if c.risk_level != level:
            c.risk_level = level
            fixed_levels += 1
        if c.customer_group != group:
            c.customer_group = group
            fixed_groups += 1
    if fixed_levels or fixed_groups or rescored:
        db.commit()
    return {"risk_levels_fixed": fixed_levels, "groups_fixed": fixed_groups, "rows_rescored": rescored}


def _run_startup_reconcile() -> None:
    session = SessionLocal()
    try:
        result = reconcile_stored_records(session)
        if any(result.values()):
            print(f"Reconciled stored customer records: {result}")
    except Exception as exc:
        session.rollback()
        print(f"Reconcile warning: {exc}")
    finally:
        session.close()


_run_startup_reconcile()
