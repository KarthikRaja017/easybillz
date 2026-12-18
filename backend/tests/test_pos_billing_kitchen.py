def _order(client, headers, product, branch_id, **kw):
    payload = {"branch_id": branch_id, "order_type": "dine_in",
               "items": [{"product_id": product["id"], "quantity": 2}]}
    payload.update(kw)
    r = client.post("/api/orders", headers=headers, json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def test_gst_cgst_sgst_and_round_off(client, owner, product, branch_id):
    # Butter Chicken ₹379 x2 = 758, GST 5% = 37.90, total 795.90 -> round 796, round_off +0.10
    o = _order(client, owner, product, branch_id)
    assert o["subtotal"] == 758.0
    assert o["gst_amount"] == 37.9
    assert o["cgst_amount"] == 18.95 and o["sgst_amount"] == 18.95
    assert o["total"] == 796.0 and abs(o["round_off"] - 0.1) < 1e-9
    assert o["payment_status"] == "unpaid" and o["balance"] == 796.0


def test_discount_and_coupon(client, owner, product, branch_id):
    o = _order(client, owner, product, branch_id, discount_percent=10)
    # 758 - 75.80 = 682.20 taxable, GST 34.11, total 716.31 -> 716
    assert o["discount_amount"] == 75.8
    assert o["taxable_amount"] == 682.2 and o["gst_amount"] == 34.11 and o["total"] == 716.0
    o2 = _order(client, owner, product, branch_id, coupon_code="WELCOME10")
    assert o2["discount_amount"] == 75.8  # 10% capped at 150, here under cap
    bad = client.post("/api/orders", headers=owner, json={
        "branch_id": branch_id, "coupon_code": "NOPE",
        "items": [{"product_id": product["id"], "quantity": 1}]})
    assert bad.status_code == 400


def test_variant_and_addon_pricing(client, owner, branch_id):
    items = client.get("/api/menu/products?page_size=100", headers=owner).json()["items"]
    paneer = next(p for p in items if p["name"] == "Paneer Tikka")  # 289 + extra cheese 49
    r = client.post("/api/orders", headers=owner, json={
        "branch_id": branch_id,
        "items": [{"product_id": paneer["id"], "quantity": 1,
                   "addons": [{"addon_id": "extra-cheese", "quantity": 1}]}]})
    assert r.status_code == 201, r.text
    assert r.json()["subtotal"] == 338.0


def test_split_partial_payment_and_refund(client, cashier, product, branch_id):
    branches = client.get("/api/branches", headers=cashier).json()["items"]
    o = _order(client, cashier, product, branches[0]["id"])
    total = o["total"]
    r = client.post(f"/api/orders/{o['id']}/payments", headers=cashier,
                    json={"amount": 300, "method": "upi"})
    assert r.json()["order"]["payment_status"] == "partial"
    assert r.json()["order"]["balance"] == total - 300
    r = client.post(f"/api/orders/{o['id']}/payments", headers=cashier,
                    json={"amount": total - 300, "method": "cash"})
    assert r.json()["order"]["payment_status"] == "paid"
    assert len(r.json()["order"]["payments"]) == 2  # split payment recorded
    # refund
    r = client.post(f"/api/orders/{o['id']}/refund", headers=cashier,
                    json={"amount": 100, "method": "cash", "reason": "item returned"})
    assert r.json()["order"]["refunded_amount"] == 100.0
    assert r.json()["order"]["payment_status"] == "partial"
    # over-refund denied
    assert client.post(f"/api/orders/{o['id']}/refund", headers=cashier,
                       json={"amount": 99999}).status_code == 400
    # invoice/receipt
    inv = client.get(f"/api/orders/{o['id']}/invoice", headers=cashier).json()
    assert inv["kind"] == "tax_invoice" and inv["cgst_amount"] == inv["sgst_amount"]
    assert client.get(f"/api/orders/{o['id']}/receipt", headers=cashier).json()["kind"] == "receipt"


def test_modify_cancel_and_kot_flow(client, owner, kitchen, product, branch_id):
    o = _order(client, owner, product, branch_id)
    tickets = client.get(f"/api/kitchen/tickets?status=pending&page_size=200", headers=kitchen).json()["items"]
    mine = [t for t in tickets if t["order_id"] == o["id"]]
    assert len(mine) == 1 and mine[0]["station_name"] == "Main Kitchen"  # KOT auto-generated
    r = client.patch(f"/api/kitchen/tickets/{mine[0]['id']}/status", headers=kitchen,
                     json={"status": "preparing"})
    assert r.json()["status"] == "preparing"
    # modify: add an item, totals recompute, new KOT
    items = client.get("/api/menu/products?page_size=100", headers=owner).json()["items"]
    naan = next(p for p in items if p["name"] == "Butter Naan")
    r = client.post(f"/api/orders/{o['id']}/items", headers=owner,
                    json={"items": [{"product_id": naan["id"], "quantity": 2}]})
    assert r.json()["subtotal"] == 758.0 + 118.0
    # status flow + cancel a fresh order
    assert client.patch(f"/api/orders/{o['id']}/status", headers=owner,
                        json={"status": "confirmed"}).json()["status"] == "confirmed"
    o2 = _order(client, owner, product, branch_id)
    assert client.post(f"/api/orders/{o2['id']}/cancel", headers=owner, json={}).json()["status"] == "cancelled"
    assert client.post(f"/api/orders/{o2['id']}/payments", headers=owner,
                       json={"amount": 10}).status_code == 400


def test_cash_session(client, owner, product, branch_id):
    r = client.post("/api/cash-sessions/open", headers=owner,
                    json={"branch_id": branch_id, "opening_amount": 1000})
    if r.status_code == 409:  # already open from earlier run in session
        sessions = client.get("/api/cash-sessions", headers=owner).json()["items"]
        sid = next(s["id"] for s in sessions if s["status"] == "open")
    else:
        sid = r.json()["id"]
    o = _order(client, owner, product, branch_id)
    client.post(f"/api/orders/{o['id']}/payments", headers=owner,
                json={"amount": o["total"], "method": "cash", "cash_session_id": sid})
    closed = client.post(f"/api/cash-sessions/{sid}/close", headers=owner,
                         json={"closing_amount": 1000 + o["total"]}).json()
    assert closed["status"] == "closed"
    assert closed["expected_amount"] >= 1000 + o["total"]


def test_tables_qr(client, owner, branch_id):
    tables = client.get(f"/api/tables?branch_id={branch_id}", headers=owner).json()["items"]
    assert tables
    qr = client.get(f"/api/tables/{tables[0]['id']}/qr", headers=owner).json()
    assert qr["qr_payload"].startswith("/qr/spice-route-anna-nagar?table=")
