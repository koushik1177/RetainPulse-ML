import os
import sys
import shutil
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

src_dir = os.path.join(backend_dir, "src")
if src_dir not in sys.path:
    sys.path.insert(0, src_dir)

@pytest.fixture(scope="session", autouse=True)
def setup_isolated_test_database(tmp_path_factory):
    """
    Points all tests at a temporary copy of retainpulse.db so tests NEVER mutate the real database.
    Deletes any NEW-xxxx rows so the test database starts clean with exactly 7,043 customers.
    """
    real_db_path = os.path.join(backend_dir, "retainpulse.db")
    tmp_dir = tmp_path_factory.mktemp("db_test")
    test_db_path = os.path.join(tmp_dir, "retainpulse_test.db")

    if os.path.exists(real_db_path):
        shutil.copy2(real_db_path, test_db_path)

    test_engine = create_engine(
        f"sqlite:///{test_db_path}",
        connect_args={"check_same_thread": False}
    )
    TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    # Clean any NEW-xxxx rows from previous testing
    with test_engine.begin() as conn:
        conn.exec_driver_sql("DELETE FROM customers WHERE id LIKE 'NEW-%'")

    # Patch database module objects
    import database.database as db_mod
    orig_engine = db_mod.engine
    orig_session_local = db_mod.SessionLocal
    db_mod.engine = test_engine
    db_mod.SessionLocal = TestSessionLocal

    # Patch FastAPI dependency
    from main import app
    from database.database import get_db

    def override_get_db():
        session = TestSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db

    yield test_engine

    # Cleanup
    app.dependency_overrides.clear()
    db_mod.engine = orig_engine
    db_mod.SessionLocal = orig_session_local

@pytest.fixture(autouse=True)
def clean_new_customers(setup_isolated_test_database):
    """
    Ensures that any test that creates a new customer (e.g. NEW-0001) or modifies offer_status cleans it up
    so subsequent tests always observe the exact 7,043 customers without leftover Applied offers.
    """
    yield
    with setup_isolated_test_database.begin() as conn:
        conn.exec_driver_sql("DELETE FROM customers WHERE id LIKE 'NEW-%'")
        conn.exec_driver_sql("UPDATE customers SET offer_status = NULL WHERE offer_status IS NOT NULL")
