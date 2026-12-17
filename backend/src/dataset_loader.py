"""
Telco Customer Churn dataset loader for RetainPulse.

The raw 7,043-record Telco Customer Churn dataset is stored under backend/data.
The source dataset contains the observed customer attributes and churn outcome.
Because the public dataset has no intervention/treatment column, RetainPulse adds a
reproducible treatment flag for the uplift-demo component without changing the
original customer fields or Churn labels.
"""

from pathlib import Path
import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = PROJECT_ROOT / "data" / "WA_Fn-UseC_-Telco-Customer-Churn.csv"

REQUIRED_COLUMNS = [
    "customerID", "gender", "SeniorCitizen", "Partner", "Dependents", "tenure",
    "PhoneService", "MultipleLines", "InternetService", "OnlineSecurity",
    "OnlineBackup", "DeviceProtection", "TechSupport", "StreamingTV",
    "StreamingMovies", "Contract", "PaperlessBilling", "PaymentMethod",
    "MonthlyCharges", "TotalCharges", "Churn"
]


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def add_demo_treatment(df: pd.DataFrame, random_seed: int = 42) -> pd.DataFrame:
    """Add a reproducible retention-treatment flag for the uplift demo.

    This flag is NOT part of the original Telco dataset. It represents a
    simulated retention-action assignment used only to demonstrate T-Learner
    uplift modeling on the real Telco customer/churn data.
    """
    out = df.copy()
    contract_num = np.where(
        out["Contract"].astype(str) == "Month-to-month", 0.0,
        np.where(out["Contract"].astype(str) == "One year", 1.0, 2.0),
    )
    payment_num = np.where(
        out["PaymentMethod"].astype(str).str.contains("Electronic", case=False, na=False), 0.0,
        np.where(
            out["PaymentMethod"].astype(str).str.contains("Mailed", case=False, na=False),
            1.0,
            2.0,
        ),
    )
    tenure = pd.to_numeric(out["tenure"], errors="coerce").fillna(12.0).to_numpy()

    propensity_logit = -0.8 + 0.6 * (contract_num == 0) + 0.4 * (payment_num == 0) - 0.02 * tenure
    propensity = np.clip(sigmoid(propensity_logit), 0.10, 0.90)

    rng = np.random.default_rng(random_seed)
    out["treatment"] = rng.binomial(1, propensity, size=len(out)).astype(int)
    return out


def load_telco_churn_dataset(add_treatment: bool = True, random_seed: int = 42) -> pd.DataFrame:
    """Load the actual Telco Customer Churn CSV included with the project."""
    if not DATASET_PATH.exists():
        raise FileNotFoundError(
            f"Telco dataset not found at {DATASET_PATH}. "
            "Keep backend/data/WA_Fn-UseC_-Telco-Customer-Churn.csv in the project."
        )

    df = pd.read_csv(DATASET_PATH, dtype={"TotalCharges": "string"})
    missing_columns = [column for column in REQUIRED_COLUMNS if column not in df.columns]
    if missing_columns:
        raise ValueError(f"Telco dataset is missing required columns: {missing_columns}")
    if len(df) != 7043:
        raise ValueError(f"Expected 7,043 Telco records, found {len(df)}")
    if df["customerID"].nunique() != len(df):
        raise ValueError("customerID values must be unique")

    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"].astype(str).str.strip(), errors="coerce")
    df["TotalCharges"] = df["TotalCharges"].fillna(
        pd.to_numeric(df["MonthlyCharges"], errors="coerce")
        * np.maximum(1.0, pd.to_numeric(df["tenure"], errors="coerce"))
    )
    df["MonthlyCharges"] = pd.to_numeric(df["MonthlyCharges"], errors="coerce")
    df["tenure"] = pd.to_numeric(df["tenure"], errors="coerce")

    if add_treatment:
        df = add_demo_treatment(df, random_seed=random_seed)

    return df


# Backwards-compatible name for existing code. This function now loads the
# bundled real dataset; it no longer generates synthetic customer records.
def generate_telco_churn_dataset(n_samples: int = 7043, random_seed: int = 42) -> pd.DataFrame:
    df = load_telco_churn_dataset(add_treatment=True, random_seed=random_seed)
    if n_samples != len(df):
        if n_samples <= 0 or n_samples > len(df):
            raise ValueError(f"n_samples must be between 1 and {len(df)}")
        return df.head(n_samples).copy()
    return df
