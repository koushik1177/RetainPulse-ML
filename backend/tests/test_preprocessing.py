import pytest
import pandas as pd
import numpy as np
from src.preprocessing import PreprocessingPipeline, engineer_features, prepare_feature_dict
from src.dataset_loader import load_telco_churn_dataset

def test_real_telco_dataset_loading():
    df = load_telco_churn_dataset()
    assert len(df) == 7043
    assert "Churn" in df.columns

def test_engineered_features():
    df = load_telco_churn_dataset().head(20).copy()
    df_eng = engineer_features(df)
    
    assert "addon_services_count" in df_eng.columns
    assert "avg_monthly_charges" in df_eng.columns
    assert "is_new_customer" in df_eng.columns

def test_preprocessing_pipeline():
    df = load_telco_churn_dataset().head(50).copy()
    pipeline = PreprocessingPipeline()
    X_encoded = pipeline.fit_transform(df)

    assert X_encoded.shape[0] == 50
    assert X_encoded.shape[1] > 20

def test_prepare_feature_dict():
    df = prepare_feature_dict(
        tenure=24, monthly_charges=65.0, total_charges=1560.0, contract="Two year"
    )
    assert df["Contract"].iloc[0] == "Two year"
    assert df["tenure"].iloc[0] == 24
