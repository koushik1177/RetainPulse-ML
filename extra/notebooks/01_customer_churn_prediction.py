"""Simple Telco Customer Churn ML demonstration for RetainPulse."""

import os
import sys
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score
from sklearn.ensemble import HistGradientBoostingClassifier

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from backend.src.dataset_loader import load_telco_churn_dataset
from backend.src.preprocessing import PreprocessingPipeline


def run_telco_churn_ml_pipeline():
    print("=== RetainPulse: Telco Customer Churn ML Demo ===")

    # 1. Load the actual 7,043-record Telco dataset bundled with the project.
    df = load_telco_churn_dataset(add_treatment=False)
    print(f"Dataset shape: {df.shape}")
    print(f"Churn rate: {(df['Churn'] == 'Yes').mean():.2%}")

    # 2. Preprocess the same way as the RetainPulse backend.
    y = (df["Churn"] == "Yes").astype(int).values
    train_df, test_df, y_train, y_test = train_test_split(
        df, y, test_size=0.25, random_state=42, stratify=y
    )

    pipeline = PreprocessingPipeline()
    X_train = pipeline.fit_transform(train_df)
    X_test = pipeline.transform(test_df)

    # 3. Train the same classifier family used by the backend.
    model = HistGradientBoostingClassifier(
        max_iter=150, max_depth=5, learning_rate=0.04,
        random_state=42, class_weight="balanced"
    )
    model.fit(X_train, y_train)

    # 4. Evaluate.
    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)
    print("\n--- Evaluation ---")
    print(f"Accuracy : {accuracy_score(y_test, preds):.4f}")
    print(f"Precision: {precision_score(y_test, preds):.4f}")
    print(f"Recall   : {recall_score(y_test, preds):.4f}")
    print(f"F1 Score : {f1_score(y_test, preds):.4f}")
    print(f"ROC-AUC  : {roc_auc_score(y_test, probs):.4f}")


if __name__ == "__main__":
    run_telco_churn_ml_pipeline()
