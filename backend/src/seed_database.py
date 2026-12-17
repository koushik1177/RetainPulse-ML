"""
Database Seed & Initialization Script for RetainPulse.
Trains models without leakage using 5-fold Stratified CV, evaluates held-out test set,
and seeds SQLite database with all 7,043 Telco customers.
Ensures customer risk scores come strictly from out-of-fold cross-validated predictions.
"""

import os
import sys
import json
import warnings
warnings.filterwarnings("ignore")
import numpy as np
import pandas as pd

# Add backend root to path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from database.database import Base, engine, SessionLocal
from database.models import CustomerModel, ModelMetadataModel
from src.dataset_loader import load_telco_churn_dataset
from src.train_churn import train_churn_model
from src.preprocessing import engineer_features, prepare_feature_dict
from src.explainability import compute_customer_reasons, clean_feature_label
from src.recommend import generate_recommendation, get_customer_group, MEDIAN_MONTHLY_CHARGES, classify_risk_level, apply_contract_adjustment

def seed_database():
    print("=== Initializing RetainPulse Database Schema ===")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    # 1. Train Model without Data Leakage & Obtain Out-of-Fold Predictions
    print("=== Training & Evaluating Models (No Data Leakage) ===")
    final_pipeline, metrics, oof_probs = train_churn_model()
    risk_threshold = float(metrics["risk_threshold"])
    threshold_pct = round(risk_threshold * 100.0, 1)
    print(f"Canonical Risk Threshold: {risk_threshold} ({threshold_pct}%)")

    # 2. Load Telco Dataset (7,043 samples)
    df_telco = load_telco_churn_dataset(add_treatment=False, random_seed=42)
    df_eng = engineer_features(df_telco)
    median_monthly_charges = float(df_telco["MonthlyCharges"].median())
    print(f"Median Monthly Charges across dataset: ${median_monthly_charges:.2f}")

    db = SessionLocal()
    try:
        print(f"=== Seeding All {len(df_telco)} Telco Customer Accounts into Database ===")
        customer_objects = []

        # Batch compute reasons from model contributions for fast, honest seeding
        preprocessor = final_pipeline.named_steps["preprocessor"]
        classifier = final_pipeline.named_steps["classifier"]
        coefs = classifier.coef_[0]
        feature_names = preprocessor.get_feature_names_out()

        X_all = df_eng.drop(columns=["customerID", "Churn"], errors="ignore")
        Z_all = preprocessor.transform(X_all)

        for idx, row in df_eng.iterrows():
            cid = str(row["customerID"])
            gender = str(row["gender"])
            senior_citizen = int(row["SeniorCitizen"])
            partner = str(row["Partner"])
            dependents = str(row["Dependents"])
            tenure = int(row["tenure"])
            phone_service = str(row["PhoneService"])
            multiple_lines = str(row["MultipleLines"])
            internet = str(row["InternetService"])
            online_security = str(row["OnlineSecurity"])
            online_backup = str(row["OnlineBackup"])
            device_protection = str(row["DeviceProtection"])
            tech_support = str(row["TechSupport"])
            streaming_tv = str(row["StreamingTV"])
            streaming_movies = str(row["StreamingMovies"])
            contract = str(row["Contract"])
            paperless_billing = str(row["PaperlessBilling"])
            payment = str(row["PaymentMethod"])
            monthly_charges = float(row["MonthlyCharges"])
            total_charges = float(row["TotalCharges"])
            churn_label = str(row["Churn"])

            # 3 Engineered Features
            addon_count = int(row["addon_services_count"])
            avg_monthly = float(row["avg_monthly_charges"])
            is_new = int(row["is_new_customer"])

            # Cross-validated risk prediction (out-of-fold)
            churn_prob_val = float(oof_probs[idx])
            risk_pct = round(churn_prob_val * 100.0, 1)

            # Apply contract-based deterministic adjustment and classify using centralized function
            # Note: oof_probs[idx] is already in [0,1] probability space
            # For seeded customers, contract is from real data (Month-to-month, One year, Two year)
            # apply_contract_adjustment expects raw probability (0-1)
            raw_prob_val = float(oof_probs[idx])
            risk_pct = apply_contract_adjustment(raw_prob_val, contract)
            risk_level = classify_risk_level(risk_pct)

            # 4 Customer Groups using shared function with canonical threshold
            customer_group = get_customer_group(
                risk_pct, monthly_charges, median_monthly_charges, threshold_pct, contract=contract
            )

            # Honest Model Contribution Reasons (w_j * z_j > 0)
            z_row = Z_all[idx]
            contributions = [(feat, float(coefs[j] * z_row[j])) for j, feat in enumerate(feature_names)]
            positive_contribs = [c for c in contributions if c[1] > 0]
            positive_contribs.sort(key=lambda x: x[1], reverse=True)
            if len(positive_contribs) < 3:
                all_sorted = sorted(contributions, key=lambda x: x[1], reverse=True)
                top_3 = all_sorted[:3]
            else:
                top_3 = positive_contribs[:3]

            top_reasons = [clean_feature_label(f) for f, _ in top_3]

            # Simple rule-based offer
            offer = generate_recommendation(contract, payment, tech_support)

            initials = cid.split("-")[0][:2].upper() if "-" in cid else "TC"

            cust_obj = CustomerModel(
                id=cid,
                initials=initials,
                name=f"Customer {cid}",
                company=f"{internet if internet != 'No' else 'No Internet'} · {payment}",
                plan=internet if internet != "No" else "No Internet",
                contract=contract,
                revenue=f"${monthly_charges:.2f}/mo",
                raw_revenue=monthly_charges,
                gender=gender,
                senior_citizen=senior_citizen,
                partner=partner,
                dependents=dependents,
                tenure=tenure,
                phone_service=phone_service,
                multiple_lines=multiple_lines,
                internet_service=internet,
                online_security=online_security,
                online_backup=online_backup,
                device_protection=device_protection,
                tech_support=tech_support,
                streaming_tv=streaming_tv,
                streaming_movies=streaming_movies,
                paperless_billing=paperless_billing,
                payment_method=payment,
                monthly_charges=monthly_charges,
                total_charges=total_charges,
                churn=churn_label,
                addon_services_count=addon_count,
                avg_monthly_charges=avg_monthly,
                is_new_customer=is_new,
                churn_probability=risk_pct,
                risk_level=risk_level,
                customer_group=customer_group,
                top_reasons=top_reasons,
                recommended_offer=offer,
                offer_status=None,
            )
            customer_objects.append(cust_obj)

        db.bulk_save_objects(customer_objects)

        # Save Model Metadata
        metadata_obj = ModelMetadataModel(
            version=metrics["version"],
            roc_auc=metrics["roc_auc"],
            accuracy=metrics["accuracy"],
            precision=metrics["precision"],
            recall=metrics["recall"],
            f1=metrics.get("f1"),
            risk_threshold=metrics["risk_threshold"],
            sample_count=metrics["sample_count"],
            train_sample_count=metrics.get("train_sample_count"),
            test_sample_count=metrics.get("test_sample_count"),
            winner=metrics.get("winner"),
            winner_reason=metrics.get("winner_reason"),
            confusion_matrix=metrics.get("confusion_matrix"),
            comparison=metrics.get("comparison"),
            explanations=metrics["explanations"],
        )
        db.add(metadata_obj)

        db.commit()
        count = db.query(CustomerModel).count()
        print(f"=== Database Seeded Successfully with EXACTLY {count} Telco Records & Real Evaluated Metrics ===")
    finally:
        db.close()

if __name__ == "__main__":
    seed_database()
