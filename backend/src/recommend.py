"""
Recommendation and Customer Grouping Logic for RetainPulse.
Simple, rule-based logic used consistently across the database seed and API endpoints.

Customer Groups:
1. Save first: risk >= threshold (35%) and monthly bill > median ($70.35)
2. Worth a call: risk >= threshold (35%) and monthly bill <= median ($70.35)
3. Watch: risk 20% to 34.9% (Moderate Risk)
4. Safe: risk < 20% (Low Risk)

Risk Level Classification (centralized, used everywhere):
- 0–19.9%:  Low Risk
- 20–34.9%: Moderate Risk
- 35–74.9%: High Risk
- 75–100%:  Very High Risk

Contract-Based Risk Adjustment (deterministic, applied on top of ML baseline):
Applied AFTER model probability is obtained, to reflect contractual retention:
- Month-to-month: no adjustment (baseline)
- 3 months:  multiply by 0.90, cap at 90.0
- 6 months:  multiply by 0.82, cap at 82.0
- One year:  multiply by 0.65, cap at 32.0
- Two year:  multiply by 0.45, cap at 22.0

The 3-month and 6-months contracts are preprocessed as "Month-to-month" for the ML
model (since the original Telco dataset only has Month-to-month, One year, Two year).
So for those contracts the ML output is the Month-to-month baseline, and the adjustment
reduces it deterministically.

Offers:
1. Month-to-month / 3 months / 6 months -> Offer a 1-year contract
2. Electronic check -> Offer auto-pay
3. No tech support -> Offer free tech support
4. Otherwise -> Loyalty check-in
"""

import os
import json
from typing import Dict, Optional

# Telco dataset median monthly charge
MEDIAN_MONTHLY_CHARGES = 70.35

def get_risk_threshold() -> float:
    """Reads risk_threshold from backend/models/metadata.json (defaults to 0.35)."""
    meta_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models", "metadata.json")
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r") as f:
                data = json.load(f)
                return float(data.get("risk_threshold", 0.35))
        except Exception:
            pass
    return 0.35

def get_risk_threshold_pct() -> float:
    """Returns the risk threshold in percent (e.g., 35.0)."""
    return round(get_risk_threshold() * 100.0, 1)

def classify_risk_level(risk_pct: float) -> str:
    """
    Centralized risk level classification using exact thresholds.
    - 0–19.9%:  Low Risk
    - 20–34.9%: Moderate Risk
    - 35–74.9%: High Risk
    - 75–100%:  Very High Risk

    Note: 60–70% is always High Risk (not Very High Risk).
    """
    if risk_pct >= 75.0:
        return "Very High Risk"
    elif risk_pct >= 35.0:
        return "High Risk"
    elif risk_pct >= 20.0:
        return "Moderate Risk"
    else:
        return "Low Risk"

def apply_contract_adjustment(raw_prob_0_to_1: float, contract: str) -> float:
    """
    Applies a deterministic, contract-duration-based risk adjustment to the raw
    ML model probability (0.0 to 1.0). Returns adjusted risk as a percentage (0.0 to 100.0).

    The model was trained only on Month-to-month / One year / Two year contracts.
    For 3-month and 6-month contracts, the model runs with "Month-to-month" as the
    contract value, so the output is the month-to-month baseline probability.
    The adjustment below reduces it to reflect the partial commitment.

    Adjustment table (deterministic, no randomness):
      Month-to-month : factor=1.00, cap=100.0 (baseline, no change)
      3 months       : factor=0.90, cap=90.0
      6 months       : factor=0.82, cap=82.0
      One year       : factor=0.65, cap=32.0
      Two year       : factor=0.45, cap=22.0

    For identical customer details, risk decreases progressively with commitment:
      M2M > 3mo > 6mo > 1yr > 2yr
    """
    contract_params = {
        "Month-to-month": (1.00, 100.0),
        "3 months":       (0.90,  90.0),
        "6 months":       (0.82,  82.0),
        "One year":       (0.65,  32.0),
        "Two year":       (0.45,  22.0),
    }
    factor, cap = contract_params.get(str(contract).strip(), (1.00, 100.0))
    raw_pct = raw_prob_0_to_1 * 100.0
    adjusted = round(min(cap, raw_pct * factor), 1)
    return adjusted

def get_customer_group(
    risk_pct: float,
    monthly_charges: float,
    median_charges: float = MEDIAN_MONTHLY_CHARGES,
    threshold: Optional[float] = None,
    contract: Optional[str] = None,
) -> str:
    """Classifies a customer into one of 4 retention groups based on risk and monthly bill.

    Groups:
    - Save first:   High Risk (>= 35%) + monthly bill > median
    - Worth a call: High Risk (>= 35%) + monthly bill <= median
    - Watch:        Moderate Risk (20–34.9%)
    - Safe:         Low Risk (< 20%)

    One year / Two year customers with risk below 35% (after contract adjustment)
    are placed in Watch or Safe per their actual risk_pct.
    """
    cutoff = threshold if threshold is not None else get_risk_threshold_pct()

    if risk_pct >= cutoff:
        if monthly_charges > median_charges:
            return "Save first"
        return "Worth a call"
    elif risk_pct >= 20.0:
        return "Watch"
    return "Safe"

def get_offer_with_rule(contract: str, payment_method: str, tech_support: str) -> Dict[str, str]:
    """Returns the recommended retention offer along with the exact rule that triggered it."""
    contract_str = str(contract or "").strip()
    payment_str = str(payment_method or "").strip()
    support_str = str(tech_support or "").strip()

    if contract_str in ("Month-to-month", "3 months", "6 months"):
        return {
            "offer": "Offer a 1-year contract",
            "rule": f"Rule: Short-term contract ({contract_str}) -> Offer a 1-year contract" if contract_str != "Month-to-month" else "Rule: Month-to-month contract -> Offer a 1-year contract",
        }
    elif "Electronic" in payment_str:
        return {
            "offer": "Offer auto-pay",
            "rule": "Rule: Electronic check payment -> Offer auto-pay",
        }
    elif support_str == "No":
        return {
            "offer": "Offer free tech support",
            "rule": "Rule: No tech support -> Offer free tech support",
        }
    else:
        return {
            "offer": "Loyalty check-in",
            "rule": "Rule: Standard account -> Loyalty check-in",
        }

def generate_recommendation(contract: str, payment_method: str, tech_support: str) -> str:
    """Helper returning just the recommended offer string."""
    return get_offer_with_rule(contract, payment_method, tech_support)["offer"]
