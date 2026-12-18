import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["JWT_SECRET"] = "test-secret-key-at-least-32-characters-long"
os.environ["EXPOSE_RESET_TOKEN"] = "true"
os.environ["SEED_PASSWORD"] = "EasyBillz@123"
os.environ["RATE_LIMIT_PER_MINUTE"] = "100000"
os.environ["PUBLIC_RATE_LIMIT_PER_MINUTE"] = "100000"

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.seed import seed
from app.db.session import SessionLocal

PW = "EasyBillz@123"


@pytest.fixture(scope="session")
def client():
    seed()
    with TestClient(app) as c:
        yield c


def login(client, email):
    r = client.post("/api/auth/login", json={"email": email, "password": PW})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def owner(client):
    return login(client, "owner@demo.easybillz.in")


@pytest.fixture(scope="session")
def manager(client):
    return login(client, "manager@demo.easybillz.in")


@pytest.fixture(scope="session")
def cashier(client):
    return login(client, "cashier@demo.easybillz.in")


@pytest.fixture(scope="session")
def kitchen(client):
    return login(client, "kitchen@demo.easybillz.in")


@pytest.fixture(scope="session")
def waiter(client):
    return login(client, "waiter@demo.easybillz.in")


@pytest.fixture(scope="session")
def superadmin(client):
    return login(client, "superadmin@easybillz.in")


@pytest.fixture(scope="session")
def branch_id(client, owner):
    return client.get("/api/branches", headers=owner).json()["items"][0]["id"]


@pytest.fixture(scope="session")
def product(client, owner):
    items = client.get("/api/menu/products?page_size=100", headers=owner).json()["items"]
    return next(p for p in items if p["name"] == "Butter Chicken")
