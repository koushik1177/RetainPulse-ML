"""
Preprocessing & Feature Engineering Pipeline for Telco Customer Churn.
Engineers 3 new features:
1. addon_services_count: number of add-on services (OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport, StreamingTV, StreamingMovies)
2. avg_monthly_charges: TotalCharges / tenure (or MonthlyCharges if tenure == 0)
3. is_new_customer: 1 if tenure <= 6 else 0

Builds an sklearn ColumnTransformer with StandardScaler for numerical features
and OneHotEncoder(handle_unknown='ignore') for categorical features.
"""

import warnings
warnings.filterwarnings("ignore")
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder

ADDON_COLS = [
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
]

CATEGORICAL_COLS = [
    "gender",
    "Partner",
    "Dependents",
    "PhoneService",
    "MultipleLines",
    "InternetService",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
    "Contract",
    "PaperlessBilling",
    "PaymentMethod",
]

NUMERICAL_COLS = [
    "tenure",
    "MonthlyCharges",
    "TotalCharges",
    "SeniorCitizen",
    "addon_services_count",
    "avg_monthly_charges",
    "is_new_customer",
]

def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Applies feature cleaning and engineers 3 required new features."""
    df_out = df.copy()

    # Rename snake_case input keys if present
    rename_map = {
        "tenure": "tenure",
        "monthly_charges": "MonthlyCharges",
        "total_charges": "TotalCharges",
        "senior_citizen": "SeniorCitizen",
        "gender": "gender",
        "partner": "Partner",
        "dependents": "Dependents",
        "phone_service": "PhoneService",
        "multiple_lines": "MultipleLines",
        "internet_service": "InternetService",
        "online_security": "OnlineSecurity",
        "online_backup": "OnlineBackup",
        "device_protection": "DeviceProtection",
        "tech_support": "TechSupport",
        "streaming_tv": "StreamingTV",
        "streaming_movies": "StreamingMovies",
        "contract": "Contract",
        "paperless_billing": "PaperlessBilling",
        "payment_method": "PaymentMethod",
    }
    for orig, target in rename_map.items():
        if orig in df_out.columns and target not in df_out.columns:
            df_out[target] = df_out[orig]

    # Numeric cleaning
    df_out["tenure"] = pd.to_numeric(df_out.get("tenure", 12), errors="coerce").fillna(12).astype(float)
    df_out["MonthlyCharges"] = pd.to_numeric(df_out.get("MonthlyCharges", 65.0), errors="coerce").fillna(65.0).astype(float)

    if "TotalCharges" in df_out.columns:
        tc = pd.to_numeric(df_out["TotalCharges"].astype(str).str.strip(), errors="coerce")
        df_out["TotalCharges"] = tc.fillna(df_out["MonthlyCharges"] * np.maximum(1.0, df_out["tenure"]))
    else:
        df_out["TotalCharges"] = df_out["MonthlyCharges"] * np.maximum(1.0, df_out["tenure"])

    df_out["SeniorCitizen"] = pd.to_numeric(df_out.get("SeniorCitizen", 0), errors="coerce").fillna(0).astype(float)

    # 1. addon_services_count
    addon_count = 0
    for col in ADDON_COLS:
        val = df_out.get(col, "No").astype(str)
        addon_count += (val == "Yes").astype(int)
    df_out["addon_services_count"] = addon_count.astype(float)

    # 2. avg_monthly_charges
    df_out["avg_monthly_charges"] = np.where(
        df_out["tenure"] > 0,
        df_out["TotalCharges"] / np.maximum(1.0, df_out["tenure"]),
        df_out["MonthlyCharges"]
    ).astype(float)

    # 3. is_new_customer
    df_out["is_new_customer"] = (df_out["tenure"] <= 6).astype(float)

    # Ensure all categorical columns exist with defaults
    for col in CATEGORICAL_COLS:
        if col not in df_out.columns:
            df_out[col] = "No"
        else:
            df_out[col] = df_out[col].fillna("No").astype(str)

    return df_out

def get_column_preprocessor() -> ColumnTransformer:
    """Creates a ColumnTransformer with StandardScaler for numerical features and OneHotEncoder for categoricals."""
    return ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERICAL_COLS),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL_COLS),
        ]
    )

class PreprocessingPipeline:
    """Wrapper around ColumnTransformer for backwards compatibility."""
    def __init__(self):
        self.preprocessor = get_column_preprocessor()
        self.feature_names_ = None
        self.is_fitted = False

    def fit_transform(self, df: pd.DataFrame) -> pd.DataFrame:
        df_eng = engineer_features(df)
        X_raw = df_eng.drop(columns=["customerID", "Churn"], errors="ignore")
        X_proc = self.preprocessor.fit_transform(X_raw)
        self.feature_names_ = list(self.preprocessor.get_feature_names_out())
        self.is_fitted = True
        return pd.DataFrame(X_proc, columns=self.feature_names_, index=df.index)

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        if not self.is_fitted:
            raise ValueError("PreprocessingPipeline is not fitted.")
        df_eng = engineer_features(df)
        X_raw = df_eng.drop(columns=["customerID", "Churn"], errors="ignore")
        X_proc = self.preprocessor.transform(X_raw)
        return pd.DataFrame(X_proc, columns=self.feature_names_, index=df.index)

def prepare_feature_dict(
    tenure: int = 12,
    monthly_charges: float = 65.0,
    total_charges: float = None,
    contract: str = "Month-to-month",
    payment_method: str = "Electronic check",
    internet_service: str = "Fiber optic",
    tech_support: str = "No",
    online_security: str = "No",
    online_backup: str = "No",
    device_protection: str = "No",
    streaming_tv: str = "No",
    streaming_movies: str = "No",
    paperless_billing: str = "Yes",
    senior_citizen: int = 0,
    partner: str = "No",
    dependents: str = "No",
    gender: str = "Female",
    phone_service: str = "Yes",
    multiple_lines: str = "No",
    **kwargs
) -> pd.DataFrame:
    """Constructs a DataFrame for a single customer, ready for feature engineering."""
    if total_charges is None:
        total_charges = round(monthly_charges * max(1, tenure), 2)

    df_single = pd.DataFrame([{
        "tenure": int(tenure),
        "MonthlyCharges": float(monthly_charges),
        "TotalCharges": float(total_charges),
        "SeniorCitizen": int(senior_citizen),
        "gender": str(gender),
        "Partner": str(partner),
        "Dependents": str(dependents),
        "PhoneService": str(phone_service),
        "MultipleLines": str(multiple_lines),
        "InternetService": str(internet_service),
        "OnlineSecurity": str(online_security),
        "OnlineBackup": str(online_backup),
        "DeviceProtection": str(device_protection),
        "TechSupport": str(tech_support),
        "StreamingTV": str(streaming_tv),
        "StreamingMovies": str(streaming_movies),
        "Contract": "Month-to-month" if str(contract) in ("3 months", "6 months") else str(contract),
        "PaperlessBilling": str(paperless_billing),
        "PaymentMethod": str(payment_method),
    }])

    return engineer_features(df_single)
