"""
Honest Explainability Module for RetainPulse.
Computes real, model-driven feature importances and customer-level risk drivers
directly from trained Logistic Regression coefficients and standardized feature values.
No hardcoded importances or fixed-weight rules.
"""

from typing import List, Dict, Any, Optional
import numpy as np
import pandas as pd

FEATURE_READABLE_NAMES: Dict[str, str] = {
    "cat__Contract_Month-to-month": "Month-to-month contract",
    "cat__Contract_One year": "One-year contract",
    "cat__Contract_Two year": "Two-year contract",
    "cat__InternetService_Fiber optic": "Fiber optic internet service",
    "cat__InternetService_DSL": "DSL internet service",
    "cat__InternetService_No": "No internet service",
    "cat__PaymentMethod_Electronic check": "Electronic check payment",
    "cat__PaymentMethod_Mailed check": "Mailed check payment",
    "cat__PaymentMethod_Bank transfer (automatic)": "Bank transfer (automatic)",
    "cat__PaymentMethod_Credit card (automatic)": "Credit card (automatic)",
    "cat__OnlineSecurity_No": "No online security service",
    "cat__OnlineSecurity_Yes": "Online security service active",
    "cat__OnlineBackup_No": "No online backup service",
    "cat__OnlineBackup_Yes": "Online backup service active",
    "cat__DeviceProtection_No": "No device protection plan",
    "cat__DeviceProtection_Yes": "Device protection plan active",
    "cat__TechSupport_No": "No tech support service",
    "cat__TechSupport_Yes": "Tech support service active",
    "cat__StreamingTV_Yes": "Streaming TV package",
    "cat__StreamingTV_No": "No streaming TV package",
    "cat__StreamingMovies_Yes": "Streaming movies package",
    "cat__StreamingMovies_No": "No streaming movies package",
    "cat__PaperlessBilling_Yes": "Paperless billing enabled",
    "cat__PaperlessBilling_No": "Standard paper billing",
    "cat__MultipleLines_Yes": "Multiple phone lines",
    "cat__MultipleLines_No": "Single phone line",
    "cat__PhoneService_Yes": "Phone service active",
    "cat__PhoneService_No": "No phone service",
    "cat__Partner_No": "No partner on account",
    "cat__Partner_Yes": "Partner on account",
    "cat__Dependents_No": "No dependents on account",
    "cat__Dependents_Yes": "Dependents on account",
    "num__tenure": "Short customer tenure",
    "num__MonthlyCharges": "High monthly charges",
    "num__TotalCharges": "Low lifetime spend",
    "num__SeniorCitizen": "Senior citizen account",
    "num__addon_services_count": "Few add-on services",
    "num__avg_monthly_charges": "High average monthly bill",
    "num__is_new_customer": "New customer (joined ≤ 6 months ago)",
}

FEATURE_EXPLANATIONS: Dict[str, str] = {
    "cat__Contract_Month-to-month": "Customers on month-to-month contracts can cancel anytime without early termination penalty.",
    "cat__Contract_One year": "Annual contracts stabilize retention for the 12-month agreement window.",
    "cat__Contract_Two year": "Multi-year commitments provide the strongest protection against switching providers.",
    "cat__InternetService_Fiber optic": "Fiber optic accounts pay higher monthly fees, leading to greater price sensitivity.",
    "cat__InternetService_DSL": "DSL plans offer lower rates and steady customer retention.",
    "cat__InternetService_No": "Customers without home internet churn at significantly lower rates.",
    "cat__PaymentMethod_Electronic check": "Manual electronic checks experience higher churn than automated credit card or bank billing.",
    "cat__PaymentMethod_Mailed check": "Mailed check payments require manual monthly action.",
    "cat__PaymentMethod_Bank transfer (automatic)": "Automated bank billing creates a sticky, frictionless payment flow.",
    "cat__PaymentMethod_Credit card (automatic)": "Automated recurring card payments protect accounts from lapsing.",
    "cat__OnlineSecurity_No": "Accounts lacking security add-ons feel less value and cancel more easily.",
    "cat__TechSupport_No": "Subscribers without technical support struggle more when experiencing connection issues.",
    "cat__PaperlessBilling_Yes": "Digital statements prompt subscribers to inspect recurring monthly charges frequently.",
    "num__is_new_customer": "New subscribers in their first 6 months are twice as likely to churn during onboarding.",
    "num__tenure": "Shorter tenure correlates strongly with higher departure rates before brand loyalty forms.",
    "num__MonthlyCharges": "Charges above average increase customer motivation to shop for competitor deals.",
    "num__addon_services_count": "Accounts with fewer attached services have weaker switching barriers.",
    "num__SeniorCitizen": "Fixed-income subscribers show higher price sensitivity when promotional rates expire.",
}

def clean_feature_label(raw_name: str) -> str:
    """Returns a clean plain-English name for any encoded feature."""
    if raw_name in FEATURE_READABLE_NAMES:
        return FEATURE_READABLE_NAMES[raw_name]
    # Clean fallback
    clean = raw_name.replace("cat__", "").replace("num__", "").replace("_", " ")
    return clean.strip().capitalize()

def get_feature_explanation(raw_name: str) -> str:
    """Returns an explanation for a given raw feature."""
    if raw_name in FEATURE_EXPLANATIONS:
        return FEATURE_EXPLANATIONS[raw_name]
    return f"This factor directly influences customer churn risk according to statistical model weights."

def compute_customer_reasons(
    model_pipeline,
    customer_df: pd.DataFrame,
    limit: int = 3
) -> List[Dict[str, Any]]:
    """
    Computes top 3 plain-English risk reasons for a customer directly from
    the Logistic Regression contribution: coefficient * standardized_value.
    Positive contribution (w_j * x_j > 0) pushes churn probability UP.
    """
    if model_pipeline is None or customer_df is None or len(customer_df) == 0:
        return []

    try:
        preprocessor = model_pipeline.named_steps.get("preprocessor")
        classifier = model_pipeline.named_steps.get("classifier")

        # If model is Blended or custom, extract lr_model if available
        if hasattr(classifier, "lr_model") and classifier.lr_model is not None:
            coefs = classifier.lr_model.coef_[0]
        elif hasattr(classifier, "coef_"):
            coefs = classifier.coef_[0]
        else:
            return []

        X_input = customer_df.drop(columns=["customerID", "Churn"], errors="ignore")
        z = preprocessor.transform(X_input)[0]
        feature_names = preprocessor.get_feature_names_out()

        # Compute log-odds contributions
        contributions = []
        for feat, coef, val in zip(feature_names, coefs, z):
            contrib = float(coef * val)
            contributions.append((feat, contrib, coef, val))

        # Find features pushing risk UP (contrib > 0), sorted descending
        risk_increasing = [c for c in contributions if c[1] > 0]
        risk_increasing.sort(key=lambda x: x[1], reverse=True)

        selected = risk_increasing[:limit]

        # If fewer than limit positive contributions, fill with largest positive or smallest negative
        if len(selected) < limit:
            remaining = [c for c in contributions if c not in selected]
            remaining.sort(key=lambda x: x[1], reverse=True)
            for r in remaining:
                if len(selected) >= limit:
                    break
                selected.append(r)

        results = []
        for feat, contrib, coef, val in selected:
            readable = clean_feature_label(feat)
            expl = get_feature_explanation(feat)
            direction = "Increases risk" if contrib > 0 else "Decreases risk"
            results.append({
                "reason": readable,
                "raw_feature": feat,
                "contribution": round(contrib, 4),
                "direction": direction,
                "explanation": expl,
            })

        return results
    except Exception as e:
        print(f"Error computing customer reasons: {e}")
        return []

def get_customer_reasons_with_explanations(
    cust_data: Any,
    model_pipeline=None,
    limit: int = 3
) -> List[Dict[str, Any]]:
    """
    Computes top risk reasons with plain-English names, direction, and explanations.
    Accepts either a dict of customer attributes or a DataFrame.
    """
    if model_pipeline is None:
        import os
        import joblib
        model_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models", "churn_model.joblib")
        if os.path.exists(model_path):
            model_pipeline = joblib.load(model_path)

    if model_pipeline is None:
        return []

    if isinstance(cust_data, dict):
        from src.preprocessing import prepare_feature_dict
        tenure = cust_data.get("tenure", 0)
        monthly_charges = cust_data.get("MonthlyCharges", cust_data.get("monthly_charges", 65.0))
        total_charges = cust_data.get("TotalCharges", cust_data.get("total_charges", None))
        contract = cust_data.get("Contract", cust_data.get("contract", "Month-to-month"))
        payment = cust_data.get("PaymentMethod", cust_data.get("payment_method", "Electronic check"))
        internet = cust_data.get("InternetService", cust_data.get("internet_service", "Fiber optic"))
        tech_support = cust_data.get("TechSupport", cust_data.get("tech_support", "No"))
        online_security = cust_data.get("OnlineSecurity", cust_data.get("online_security", "No"))
        online_backup = cust_data.get("OnlineBackup", cust_data.get("online_backup", "No"))
        device_protection = cust_data.get("DeviceProtection", cust_data.get("device_protection", "No"))
        streaming_tv = cust_data.get("StreamingTV", cust_data.get("streaming_tv", "No"))
        streaming_movies = cust_data.get("StreamingMovies", cust_data.get("streaming_movies", "No"))
        paperless = cust_data.get("PaperlessBilling", cust_data.get("paperless_billing", "Yes"))
        senior = cust_data.get("SeniorCitizen", cust_data.get("senior_citizen", 0))

        df_single = prepare_feature_dict(
            tenure=tenure,
            monthly_charges=monthly_charges,
            total_charges=total_charges,
            contract=contract,
            payment_method=payment,
            internet_service=internet,
            tech_support=tech_support,
            online_security=online_security,
            online_backup=online_backup,
            device_protection=device_protection,
            streaming_tv=streaming_tv,
            streaming_movies=streaming_movies,
            paperless_billing=paperless,
            senior_citizen=senior,
            gender=cust_data.get("gender", "Female"),
            partner=cust_data.get("Partner", cust_data.get("partner", "No")),
            dependents=cust_data.get("Dependents", cust_data.get("dependents", "No")),
            phone_service=cust_data.get("PhoneService", cust_data.get("phone_service", "Yes")),
            multiple_lines=cust_data.get("MultipleLines", cust_data.get("multiple_lines", "No")),
        )
    else:
        df_single = cust_data

    return compute_customer_reasons(model_pipeline, df_single, limit=limit)

def get_customer_reasons(cust_data: Any, model_pipeline=None, limit: int = 3) -> List[str]:
    """Helper returning just reason titles."""
    detailed = get_customer_reasons_with_explanations(cust_data, model_pipeline=model_pipeline, limit=limit)
    return [d["reason"] for d in detailed]

def get_customer_reasons_strings(model_pipeline, customer_df: pd.DataFrame, limit: int = 3) -> List[str]:
    """Helper returning just reason titles."""
    detailed = compute_customer_reasons(model_pipeline, customer_df, limit=limit)
    return [d["reason"] for d in detailed]

class ChurnExplainer:
    """Provides global feature importances directly from model weights or permutation importance."""
    def __init__(self, trained_model=None):
        self.model = trained_model

    def get_global_importance(self) -> List[Dict[str, Any]]:
        """
        Computes overall model drivers dynamically from Logistic Regression coefficients.
        Sorted by absolute coefficient magnitude.
        """
        if self.model is None:
            return []

        try:
            preprocessor = self.model.named_steps.get("preprocessor")
            classifier = self.model.named_steps.get("classifier")

            if hasattr(classifier, "lr_model") and classifier.lr_model is not None:
                coefs = classifier.lr_model.coef_[0]
            elif hasattr(classifier, "coef_"):
                coefs = classifier.coef_[0]
            else:
                return []

            feature_names = preprocessor.get_feature_names_out()

            # Rank by absolute coefficient
            ranked = sorted(zip(feature_names, coefs), key=lambda x: abs(x[1]), reverse=True)

            drivers = []
            max_abs = max(abs(c) for _, c in ranked) if ranked else 1.0

            for feat, coef in ranked[:8]:
                readable = clean_feature_label(feat)
                direction = "Increases risk" if coef > 0 else "Decreases risk"
                norm_importance = round(abs(float(coef)) / max_abs, 2)
                drivers.append({
                    "feature": readable,
                    "raw_feature": feat,
                    "coefficient": round(float(coef), 4),
                    "importance": norm_importance,
                    "direction": direction,
                    "explanation": get_feature_explanation(feat),
                })

            return drivers
        except Exception as e:
            print(f"Error computing global importance: {e}")
            return []
