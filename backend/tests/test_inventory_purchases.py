def _stock_qty(client, owner, branch_id, ingredient_name):
    rows = client.get(f"/api/inventory/stock?branch_id={branch_id}&page_size=200",
                      headers=owner).json()["items"]
    return next(r["quantity"] for r in rows if r["ingredient_name"] == ingredient_name)


def _ingredient(client, owner, name):
    rows = client.get("/api/inventory/ingredients?page_size=100", headers=owner).json()["items"]
    return next(i for i in rows if i["name"] == name)


def test_inventory_deduction_on_completion(client, owner, product, branch_id):
    before = _stock_qty(client, owner, branch_id, "Chicken")  # recipe: 0.25kg per Butter Chicken
    r = client.post("/api/orders", headers=owner, json={
        "branch_id": branch_id, "items": [{"product_id": product["id"], "quantity": 2}]})
    oid = r.json()["id"]
    client.patch(f"/api/orders/{oid}/status", headers=owner, json={"status": "completed"})
    after = _stock_qty(client, owner, branch_id, "Chicken")
    assert abs((before - after) - 0.5) < 1e-9
    # idempotent: completing again does not double-deduct
    client.patch(f"/api/orders/{oid}/status", headers=owner, json={"status": "completed"})
    assert _stock_qty(client, owner, branch_id, "Chicken") == after


def test_wastage_transfer_low_stock(client, owner, branch_id):
    milk = _ingredient(client, owner, "Milk")  # seeded 4 litre, reorder 10 -> low
    low = client.get(f"/api/inventory/low-stock?branch_id={branch_id}", headers=owner).json()["items"]
    assert any(r["name"] == "Milk" for r in low)
    before = _stock_qty(client, owner, branch_id, "Tomato")
    tomato = _ingredient(client, owner, "Tomato")
    r = client.post("/api/inventory/wastage", headers=owner, json={
        "branch_id": branch_id, "ingredient_id": tomato["id"], "quantity": 1, "reason": "spoiled"})
    assert r.status_code == 201 and r.json()["cost"] == 40.0
    assert _stock_qty(client, owner, branch_id, "Tomato") == before - 1
    branches = client.get("/api/branches", headers=owner).json()["items"]
    r = client.post("/api/inventory/transfers", headers=owner, json={
        "ingredient_id": tomato["id"], "from_branch_id": branches[0]["id"],
        "to_branch_id": branches[1]["id"], "quantity": 2})
    assert r.status_code == 201
    assert _stock_qty(client, owner, branch_id, "Tomato") == before - 3


def test_purchase_po_grn_stock_in_and_payments(client, owner, branch_id):
    paneer = _ingredient(client, owner, "Paneer")
    suppliers = client.get("/api/suppliers", headers=owner).json()["items"]
    before = _stock_qty(client, owner, branch_id, "Paneer")
    po = client.post("/api/purchase-orders", headers=owner, json={
        "branch_id": branch_id, "supplier_id": suppliers[0]["id"],
        "items": [{"ingredient_id": paneer["id"], "name": "Paneer", "quantity": 10, "unit_price": 380}]}).json()
    assert po["subtotal"] == 3800.0 and po["total"] == 3990.0  # +5% GST
    grn = client.post("/api/grn", headers=owner, json={
        "branch_id": branch_id, "purchase_order_id": po["id"]})
    assert grn.status_code == 201, grn.text
    assert _stock_qty(client, owner, branch_id, "Paneer") == before + 10
    assert client.get(f"/api/purchase-orders/{po['id']}", headers=owner).json()["status"] == "received"
    inv = client.post("/api/purchase-invoices", headers=owner, json={
        "branch_id": branch_id, "invoice_number": "INV-TEST-1", "supplier_id": suppliers[0]["id"],
        "subtotal": 3800, "gst_amount": 190, "total": 3990, "status": "unpaid"})
    assert inv.status_code == 201
    pay = client.post("/api/supplier-payments", headers=owner, json={
        "branch_id": branch_id, "supplier_id": suppliers[0]["id"],
        "purchase_invoice_id": inv.json()["id"], "amount": 3990, "method": "bank_transfer"})
    assert pay.status_code == 201
    ret = client.post("/api/purchase-returns", headers=owner, json={
        "branch_id": branch_id, "supplier_id": suppliers[0]["id"],
        "items": [{"ingredient_id": paneer["id"], "quantity": 1, "unit_price": 380}], "reason": "quality"})
    assert ret.status_code == 201
    assert _stock_qty(client, owner, branch_id, "Paneer") == before + 9
    comp = client.get("/api/suppliers/price-comparison", headers=owner).json()
    assert comp["total"] > 0 and any(r["is_cheapest"] for r in comp["items"])


def test_expenses_approve_pnl_employees_customers(client, owner, manager, branch_id):
    cats = client.get("/api/expense-categories", headers=owner).json()["items"]
    exp = client.post("/api/expenses", headers=manager, json={
        "branch_id": branch_id, "category_id": cats[0]["id"], "title": "Test expense", "amount": 500})
    assert exp.status_code == 201 and exp.json()["status"] == "pending"
    approved = client.post(f"/api/expenses/{exp.json()['id']}/approve", headers=manager, json={})
    assert approved.json()["status"] == "approved"
    pnl = client.get("/api/expenses/pnl", headers=owner).json()
    assert pnl["revenue"] > 0 and "net_profit" in pnl
    assert client.get("/api/employees", headers=owner).json()["total"] >= 6
    assert client.get("/api/audit-logs", headers=owner).json()["total"] > 0
    customers = client.get("/api/customers", headers=owner).json()["items"]
    hist = client.get(f"/api/customers/{customers[0]['id']}/history", headers=owner).json()
    assert "orders" in hist
    loyalty = client.get(f"/api/customers/{customers[0]['id']}/loyalty", headers=owner).json()
    assert loyalty["loyalty_points"] >= 0
    segments = client.get("/api/customers/segments", headers=owner).json()["segments"]
    assert {s["segment"] for s in segments} == {"vip", "regular", "new", "loyalty_high"}
    fb = client.post("/api/feedback", headers=owner, json={"rating": 5, "comment": "Great"})
    assert fb.status_code == 201
