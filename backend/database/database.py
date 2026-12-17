import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "retainpulse.db")
SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in SQLALCHEMY_DATABASE_URL else {}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def run_migrations(engine_obj):
    """Safely adds any missing columns to existing SQLite tables using ALTER TABLE."""
    try:
        with engine_obj.connect() as conn:
            # Check customers table
            res = conn.exec_driver_sql("PRAGMA table_info(customers)")
            existing_cols = {row[1] for row in res.fetchall()}
            if existing_cols:
                customer_col_defs = {
                    "addon_services_count": "INTEGER DEFAULT 0",
                    "avg_monthly_charges": "FLOAT DEFAULT 0.0",
                    "is_new_customer": "INTEGER DEFAULT 0",
                    "churn_probability": "FLOAT DEFAULT 0.0",
                    "risk_level": "TEXT DEFAULT 'Low Risk'",
                    "customer_group": "TEXT DEFAULT 'Safe'",
                    "top_reasons": "TEXT DEFAULT '[]'",
                    "recommended_offer": "TEXT DEFAULT 'Loyalty check-in'",
                    "offer_status": "TEXT DEFAULT NULL",
                }
                for col, col_type in customer_col_defs.items():
                    if col not in existing_cols:
                        conn.exec_driver_sql(f"ALTER TABLE customers ADD COLUMN {col} {col_type}")

            # Check model_metadata table
            res_meta = conn.exec_driver_sql("PRAGMA table_info(model_metadata)")
            meta_cols = {row[1] for row in res_meta.fetchall()}
            if meta_cols:
                meta_col_defs = {
                    "f1": "FLOAT DEFAULT NULL",
                    "train_sample_count": "INTEGER DEFAULT NULL",
                    "test_sample_count": "INTEGER DEFAULT NULL",
                    "winner": "TEXT DEFAULT NULL",
                    "winner_reason": "TEXT DEFAULT NULL",
                    "confusion_matrix": "TEXT DEFAULT NULL",
                    "comparison": "TEXT DEFAULT NULL",
                }
                for col, col_type in meta_col_defs.items():
                    if col not in meta_cols:
                        conn.exec_driver_sql(f"ALTER TABLE model_metadata ADD COLUMN {col} {col_type}")
            conn.commit()
    except Exception as e:
        print(f"Schema migration warning: {e}")

run_migrations(engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
