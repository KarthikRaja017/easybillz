import uuid
from tests.conftest import login, PW


def test_health_and_login(client, owner):
    assert client.get("/health").json()["status"] == "ok"
    me = client.get("/api/auth/me", headers=owner).json()
    assert me["user"]["role"] == "owner"
    assert me["user"]["organization"]["name"] == "Spice Route Restaurants"
    assert "password_hash" not in me["user"]


def test_bad_login_and_no_token(client):
    assert client.post("/api/auth/login", json={"email": "owner@demo.easybillz.in", "password": "wrong"}).status_code == 401
    assert client.get("/api/orders").status_code == 401
    assert client.get("/api/orders", headers={"Authorization": "Bearer junk"}).status_code == 401


def _register_tenant(client):
    suffix = uuid.uuid4().hex[:8]
    r = client.post("/api/auth/register", json={
        "organization": {"name": f"Cafe {suffix}", "city": "Chennai"},
        "owner": {"name": "Test Owner", "email": f"owner-{suffix}@example.in", "password": "Password@123"},
        "branch": {"name": "Main", "code": f"cafe-{suffix}", "city": "Chennai"}})
    assert r.status_code == 201, r.text
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/org", headers=h).json()["name"] == f"Cafe {suffix}"
    assert client.get("/api/menu/products", headers=h).json()["total"] == 0
    # duplicate email rejected
    assert client.post("/api/auth/register", json={
        "organization": {"name": "Dup"}, "owner": {"name": "X", "email": f"owner-{suffix}@example.in",
        "password": "Password@123"}, "branch": {"name": "M", "code": f"dup-{suffix}"}}).status_code == 409
    return h


def test_register_wizard_creates_tenant(client):
    _register_tenant(client)


def test_cross_tenant_isolation(client, owner, product, branch_id):
    other = _register_tenant(client)
    # other tenant cannot see demo product/order/branch
    assert client.get(f"/api/menu/products/{product['id']}", headers=other).status_code == 404
    demo_order = client.get("/api/orders", headers=owner).json()["items"][0]
    assert client.get(f"/api/orders/{demo_order['id']}", headers=other).status_code == 404
    assert client.get(f"/api/dashboard/summary?branch_id={branch_id}", headers=other).status_code == 404
    # client-supplied org_id is ignored on create
    r = client.post("/api/menu/categories", headers=other,
                    json={"name": "Hijack", "org_id": "whatever"})
    assert r.status_code == 201
    assert client.get("/api/menu/categories", headers=owner).json()["total"] >= 5
    names = [c["name"] for c in client.get("/api/menu/categories?page_size=100", headers=owner).json()["items"]]
    assert "Hijack" not in names


def test_branch_access_validation(client, cashier, owner):
    branches = client.get("/api/branches", headers=owner).json()["items"]
    assert len(branches) == 2
    # cashier only assigned branch 1: list shows 1, other branch denied
    mine = client.get("/api/branches", headers=cashier).json()["items"]
    assert len(mine) == 1
    other_branch = next(b for b in branches if b["id"] != mine[0]["id"])
    assert client.get(f"/api/tables?branch_id={other_branch['id']}", headers=cashier).status_code == 403


def test_permission_matrix(client, waiter, kitchen, cashier, manager):
    # waiter cannot manage menu / expenses / reports / superadmin
    assert client.post("/api/menu/products", headers=waiter, json={"name": "X", "price": 10}).status_code == 403
    assert client.get("/api/expenses", headers=waiter).status_code == 403
    assert client.get("/api/reports/daily-sales", headers=cashier).status_code == 403
    assert client.get("/api/superadmin/tenants", headers=manager).status_code == 403
    # kitchen can read tickets, cannot take payments domain (orders write denied)
    assert client.get("/api/kitchen/tickets", headers=kitchen).status_code == 200
    assert client.post("/api/orders", headers=kitchen, json={"items": []}).status_code == 403
    # cashier can read orders, manager can read reports
    assert client.get("/api/orders", headers=cashier).status_code == 200
    assert client.get("/api/reports/daily-sales", headers=manager).status_code == 200
    # view-as header forbidden for non-superadmin
    h = dict(manager); h["X-View-As-Org"] = "spice-route-restaurants"
    assert client.get("/api/org", headers=h).status_code == 403


def test_password_reset_flow(client):
    r = client.post("/api/auth/forgot-password", json={"email": "waiter@demo.easybillz.in"})
    token = r.json()["reset_token"]  # EXPOSE_RESET_TOKEN=true in tests only
    assert client.post("/api/auth/reset-password",
                       json={"token": token, "new_password": "NewPass@123"}).status_code == 200
    login_resp = client.post("/api/auth/login", json={"email": "waiter@demo.easybillz.in", "password": "NewPass@123"})
    assert login_resp.status_code == 200
    # restore for other tests
    h = {"Authorization": f"Bearer {login_resp.json()['access_token']}"}
    assert client.post("/api/auth/change-password", headers=h,
                       json={"current_password": "NewPass@123", "new_password": PW}).status_code == 200
