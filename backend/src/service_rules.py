"""
Network & Services rules for RetainPulse (single source of truth).

Canonical values match the Telco training dataset exactly:
  InternetService : "DSL" | "Fiber optic" | "No"
  Internet add-ons (OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport,
                    StreamingTV, StreamingMovies):
                    "Yes" | "No" when the customer has internet,
                    "No internet service" (and ONLY that) when InternetService == "No"
  PhoneService    : "Yes" | "No"
  MultipleLines   : "Yes" | "No" when PhoneService == "Yes",
                    "No phone service" (and ONLY that) when PhoneService == "No"

"No", "No internet service" and "No phone service" are three different values and
are never mixed. Internet and Phone service are independent of each other.
"""

from typing import Dict, List, Optional, Tuple

INTERNET_VALUES = ("DSL", "Fiber optic", "No")
YES_NO = ("Yes", "No")
NO_INTERNET = "No internet service"
NO_PHONE = "No phone service"

# schema field name -> dataset column name
ADDON_FIELDS: Dict[str, str] = {
    "online_security": "OnlineSecurity",
    "online_backup": "OnlineBackup",
    "device_protection": "DeviceProtection",
    "tech_support": "TechSupport",
    "streaming_tv": "StreamingTV",
    "streaming_movies": "StreamingMovies",
}

DEFAULT_ADDON = "No"
DEFAULT_MULTIPLE_LINES = "No"


def canonical_services(
    internet_service: str,
    phone_service: str,
    addons: Dict[str, Optional[str]],
    multiple_lines: Optional[str],
) -> Tuple[Dict[str, str], str, List[Tuple[str, str]]]:
    """
    Validates the combination and returns (addons, multiple_lines, errors).

    - A missing (None) dependent value is filled with its canonical value.
    - An explicit value that contradicts the parent selection is an ERROR
      (never silently coerced), e.g. TechSupport="Yes" with InternetService="No".
    errors is a list of (field_name, message).
    """
    errors: List[Tuple[str, str]] = []
    out: Dict[str, str] = {}

    for field in ADDON_FIELDS:
        val = addons.get(field)
        label = field.replace("_", " ")
        if internet_service == "No":
            if val is None or val == NO_INTERNET:
                out[field] = NO_INTERNET
            else:
                out[field] = NO_INTERNET
                errors.append((field, f"{label} must be '{NO_INTERNET}' when Internet Service is 'No' (got '{val}')."))
        else:
            if val is None:
                out[field] = DEFAULT_ADDON
            elif val in YES_NO:
                out[field] = val
            elif val == NO_INTERNET:
                out[field] = DEFAULT_ADDON
                errors.append((field, f"'{NO_INTERNET}' is only valid when Internet Service is 'No'. Choose Yes or No."))
            else:
                out[field] = DEFAULT_ADDON
                errors.append((field, f"{label} must be Yes or No (got '{val}')."))

    if phone_service == "No":
        if multiple_lines is None or multiple_lines == NO_PHONE:
            ml = NO_PHONE
        else:
            ml = NO_PHONE
            errors.append(("multiple_lines", f"Multiple lines must be '{NO_PHONE}' when Phone Service is 'No' (got '{multiple_lines}')."))
    else:
        if multiple_lines is None:
            ml = DEFAULT_MULTIPLE_LINES
        elif multiple_lines in YES_NO:
            ml = multiple_lines
        elif multiple_lines == NO_PHONE:
            ml = DEFAULT_MULTIPLE_LINES
            errors.append(("multiple_lines", f"'{NO_PHONE}' is only valid when Phone Service is 'No'. Choose Yes or No."))
        else:
            ml = DEFAULT_MULTIPLE_LINES
            errors.append(("multiple_lines", f"Multiple lines must be Yes or No (got '{multiple_lines}')."))

    return out, ml, errors


def charge_warnings(
    tenure: int,
    monthly_charges: float,
    internet_service: str,
    addon_count: int,
    total_charges: Optional[float],
    observed_range: Optional[Tuple[float, float]] = None,
) -> List[str]:
    """
    Non-blocking, human-readable warnings for suspicious charge combinations.
    Never invents prices: the only reference is the range observed in the existing
    customer data for the same Internet Service type (when supplied).
    """
    warnings: List[str] = []
    if observed_range is not None:
        lo, hi = observed_range
        if monthly_charges < lo or monthly_charges > hi:
            warnings.append(
                f"Monthly charges ${monthly_charges:.2f} are outside the ${lo:.2f}–${hi:.2f} range seen for "
                f"{'customers with no internet' if internet_service == 'No' else internet_service + ' customers'} in the existing data."
            )
    if internet_service == "No" and monthly_charges > 60 and observed_range is None:
        warnings.append("Monthly charges look high for a customer with no internet service.")
    if total_charges is not None and tenure > 0:
        expected = monthly_charges * tenure
        if total_charges > expected * 1.5 + monthly_charges:
            warnings.append("Total charges are much higher than monthly charges × tenure.")
        elif total_charges < expected * 0.3:
            warnings.append("Total charges are much lower than monthly charges × tenure.")
    if tenure == 0 and total_charges not in (None, 0):
        warnings.append("Tenure is 0 months but total charges are above $0.")
    return warnings
