from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, JSON
from .database import Base

class CustomerModel(Base):
    __tablename__ = "customers"

    id = Column(String, primary_key=True, index=True) # customerID e.g. "7590-VHVEG"
    initials = Column(String, nullable=False)
    name = Column(String, nullable=False)
    company = Column(String, nullable=False)
    plan = Column(String, nullable=False) # DSL, Fiber optic, No Internet
    contract = Column(String, nullable=False) # Month-to-month, One year, Two year
    revenue = Column(String, nullable=False) # e.g. "$29.85/mo"
    raw_revenue = Column(Float, nullable=False) # MonthlyCharges
    
    # Real Telco Customer Attributes
    gender = Column(String, nullable=False) # Female, Male
    senior_citizen = Column(Integer, nullable=False) # 0, 1
    partner = Column(String, nullable=False) # Yes, No
    dependents = Column(String, nullable=False) # Yes, No
    tenure = Column(Integer, nullable=False) # 1-72 months
    phone_service = Column(String, nullable=False) # Yes, No
    multiple_lines = Column(String, nullable=False) # Yes, No, No phone service
    internet_service = Column(String, nullable=False) # DSL, Fiber optic, No
    online_security = Column(String, nullable=False) # Yes, No, No internet service
    online_backup = Column(String, nullable=False) # Yes, No, No internet service
    device_protection = Column(String, nullable=False) # Yes, No, No internet service
    tech_support = Column(String, nullable=False) # Yes, No, No internet service
    streaming_tv = Column(String, nullable=False) # Yes, No, No internet service
    streaming_movies = Column(String, nullable=False) # Yes, No, No internet service
    paperless_billing = Column(String, nullable=False) # Yes, No
    payment_method = Column(String, nullable=False) # Electronic check, Mailed check, Bank transfer, Credit card
    monthly_charges = Column(Float, nullable=False)
    total_charges = Column(Float, nullable=False)
    churn = Column(String, nullable=False) # Yes, No

    # 3 Engineered Features
    addon_services_count = Column(Integer, nullable=False)
    avg_monthly_charges = Column(Float, nullable=False)
    is_new_customer = Column(Integer, nullable=False)

    # Model Outputs & Groupings
    churn_probability = Column(Float, nullable=False) # 0-100 out-of-fold score
    risk_level = Column(String, nullable=False) # Very High Risk (>=75%), High Risk (35-74.9%), Moderate Risk (20-34.9%), Low Risk (<20%)
    customer_group = Column(String, nullable=False) # Save first, Worth a call, Watch, Safe
    top_reasons = Column(JSON, nullable=False) # List of top 3 plain English risk reasons
    recommended_offer = Column(String, nullable=False) # Simple rule-based offer
    offer_status = Column(String, nullable=True, default=None) # Applied, or None

class ModelMetadataModel(Base):
    __tablename__ = "model_metadata"

    version = Column(String, primary_key=True)
    trained_at = Column(DateTime, default=datetime.utcnow)
    roc_auc = Column(Float, nullable=False)
    accuracy = Column(Float, nullable=False)
    precision = Column(Float, nullable=False)
    recall = Column(Float, nullable=False)
    f1 = Column(Float, nullable=True)
    risk_threshold = Column(Float, nullable=False) # 0.35 - 0.56
    sample_count = Column(Integer, nullable=False) # 7043
    train_sample_count = Column(Integer, nullable=True) # 5634
    test_sample_count = Column(Integer, nullable=True) # 1409
    winner = Column(String, nullable=True)
    winner_reason = Column(String, nullable=True)
    confusion_matrix = Column(JSON, nullable=True)
    comparison = Column(JSON, nullable=True)
    explanations = Column(JSON, nullable=False)
