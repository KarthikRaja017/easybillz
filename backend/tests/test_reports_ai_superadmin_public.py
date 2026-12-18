REPORTS = ["daily-sales", "monthly-sales", "gst", "item-sales", "category-sales",
           "pnl", "expenses", "inventory", "purchases", "employees", "branches"]


def test_all_reports_and_csv(client, owner):
    for name in REPORTS:
        r = client.get(f"/api/reports/{name}", headers=owner)
        assert r.status_code == 200, (name, r.text)
        assert r.json()["report"] == name
    csv = client.get("/api/reports/item-sales?format=csv", headers=owner)
    assert csv.status_code == 200 and "text/csv" in csv.headers["content-type"]
    assert "item,quantity,revenue" in csv.text
    assert client.get("/api/reports/nope", headers=owner).status_code == 404
    gst = client.get("/api/reports/gst", headers=owner).json()["rows"][0]
    assert abs(gst["cgst"] + gst["sgst"] - gst["total_gst"]) < 0.02


def test_dashboard_summary(client, owner):
    s = client.get("/api/dashboard/summary?range=30d", headers=owner).json()
    assert s["sales"] > 0 and s["orders"] > 0 and s["aov"] > 0
    assert s["best_sellers"] and s["revenue_series"] and len(s["branch_performance"]) == 2
    assert "low_stock" in s and "profit" in s


def test_ai_grounded_queries(client, owner):
    for q, key in [("What is my revenue?", "revenue_30d"),
                   ("Which items are most profitable?", "items_by_profit"),
                   ("What is low in stock?", "low_stock"),
                   ("What is my food cost percent?", "food_cost_percent"),
                   ("How much wastage this month?", "wastage_cost_30d"),
                   ("Compare this month vs last month", "change_percent")]:
        r = client.post("/api/ai/ask", headers=owner, json={"question": q})
        assert r.status_code == 200, r.text
        body = r.json()
        assert key in body["data"], (q, body)
        assert body["engine"] == "rule-based" and "not a generative LLM" in body["label"]
        assert body["answer"]


def test_superadmin_and_view_as(client, superadmin, owner):
    tenants = client.get("/api/superadmin/tenants", headers=superadmin).json()
    demo = next(t for t in tenants["items"] if t["slug"] == "spice-route-restaurants")
    assert demo["branches"] == 2
    plans = client.get("/api/superadmin/plans", headers=superadmin).json()["items"]
    prices = {p["code"]: p["monthly_price"] for p in plans}
    assert prices == {"starter": 999.0, "growth": 1999.0, "pro": 3499.0}
    assert {p["code"]: p["annual_price"] for p in plans}["pro"] == 34990.0
    analytics = client.get("/api/superadmin/analytics", headers=superadmin).json()
    assert analytics["tenants"] >= 1 and analytics["mrr_inr"] >= 1999
    # view-as: superadmin sees tenant data, audit-logged
    h = dict(superadmin); h["X-View-As-Org"] = demo["id"]
    assert client.get("/api/org", headers=h).json()["slug"] == "spice-route-restaurants"
    assert client.get("/api/orders", headers=h).json()["total"] > 0
    logs = client.get("/api/superadmin/audit-logs?page_size=200", headers=superadmin).json()["items"]
    assert any(l["action"] == "superadmin.view_as" for l in logs)
    # without view-as, tenant endpoints denied for superadmin
    assert client.get("/api/orders", headers=superadmin).status_code == 403
    # feature flags
    flag = client.patch("/api/superadmin/feature-flags/qr_ordering", headers=superadmin,
                        json={"enabled": True})
    assert flag.json()["enabled"] is True
    # tenant status/plan patch round-trip (restore)
    client.patch(f"/api/superadmin/tenants/{demo['id']}", headers=superadmin, json={"plan_code": "pro"})
    assert client.get("/api/subscription", headers=owner).json()["plan_code"] == "pro"
    client.patch(f"/api/superadmin/tenants/{demo['id']}", headers=superadmin, json={"plan_code": "growth"})


def test_subscription_honest_placeholder(client, owner):
    sub = client.get("/api/subscription", headers=owner).json()
    assert sub["plan"]["code"] == "growth"
    assert sub["payment_gateway_configured"] is False
    r = client.post("/api/subscription/change", headers=owner,
                    json={"plan_code": "pro", "billing_cycle": "monthly"})
    assert r.json()["status"] == "payment_required"  # no fake success
    assert client.get("/api/subscription", headers=owner).json()["plan_code"] == "growth"


def test_public_qr_menu_order_track(client, owner):
    menu = client.get("/api/public/menu/spice-route-anna-nagar")
    assert menu.status_code == 200
    cats = menu.json()["menu"]
    product = next(p for c in cats for p in c["products"] if p["name"] == "Masala Chai")
    assert menu.json()["payment"]["online_configured"] is False
    r = client.post("/api/public/orders/spice-route-anna-nagar", json={
        "table_code": "A1", "customer_name": "Guest",
        "items": [{"product_id": product["id"], "quantity": 2}]})
    assert r.status_code == 201, r.text
    assert r.json()["payment"]["status"] == "pay_at_counter"  # honest placeholder
    oid = r.json()["order"]["id"]
    track = client.get(f"/api/public/orders/{oid}/track").json()
    assert track["status"] == "pending" and track["total"] == r.json()["order"]["total"]
    assert client.get("/api/public/menu/unknown-branch").status_code == 404
    assert client.post("/api/public/orders/spice-route-anna-nagar",
                       json={"table_code": "ZZ9", "items": [{"product_id": product["id"], "quantity": 1}]}).status_code == 404


def test_websocket_auth(client, owner):
    token = owner["Authorization"].split()[1]
    with client.websocket_connect(f"/ws/kitchen?token={token}") as ws:
        assert ws.receive_json()["event"] == "connected"
        ws.send_text("ping")
        assert ws.receive_json()["event"] == "pong"
    with client.websocket_connect(f"/ws/orders?token={token}") as ws:
        assert ws.receive_json()["channel"] == "orders"
    import pytest
    with pytest.raises(Exception):
        with client.websocket_connect("/ws/kitchen?token=invalid") as ws:
            ws.receive_json()
