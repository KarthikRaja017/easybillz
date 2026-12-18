"""Frontend<->backend contract regressions found during integration."""


def test_org_wide_master_data_visible_with_branch_filter(client, owner, branch_id):
    # ingredients/categories/suppliers are org-wide (branch_id NULL) and must
    # not disappear when the UI sends the active branch_id
    for ep in ("/api/inventory/ingredients", "/api/menu/categories", "/api/suppliers"):
        r = client.get(ep, headers=owner, params={"branch_id": branch_id, "page_size": 50})
        assert r.status_code == 200, r.text
        assert r.json()["items"], ep


def test_ingredients_include_current_stock(client, owner, branch_id):
    items = client.get("/api/inventory/ingredients", headers=owner,
                       params={"branch_id": branch_id}).json()["items"]
    assert all("current_stock" in i for i in items)
    assert any(i["current_stock"] > 0 for i in items)


def test_stock_delta_adjustment(client, owner, branch_id):
    ing = client.get("/api/inventory/ingredients", headers=owner,
                     params={"branch_id": branch_id}).json()["items"][0]
    r = client.post("/api/inventory/stock", headers=owner, json={
        "ingredient_id": ing["id"], "delta": 3, "branch_id": branch_id})
    assert r.status_code == 201, r.text
    after = client.get("/api/inventory/ingredients", headers=owner,
                       params={"branch_id": branch_id}).json()["items"]
    row = next(i for i in after if i["id"] == ing["id"])
    assert row["current_stock"] == ing["current_stock"] + 3


def test_loyalty_ledger_round_trip(client, owner):
    cust = client.get("/api/customers", headers=owner).json()["items"][0]
    r = client.post("/api/loyalty", headers=owner, json={
        "customer_id": cust["id"], "points": 10, "reason": "test"})
    assert r.status_code == 201, r.text
    assert r.json()["customer_name"] == cust["name"]
    rows = client.get("/api/loyalty", headers=owner).json()["items"]
    assert any(t["id"] == r.json()["id"] for t in rows)
    r2 = client.delete(f"/api/loyalty/{r.json()['id']}", headers=owner)
    assert r2.status_code == 200


def test_segments_items_alias(client, owner):
    d = client.get("/api/customers/segments", headers=owner).json()
    assert d["items"] and d["items"][0]["name"] and "description" in d["items"][0]


def test_variant_price_is_absolute(client, owner, branch_id):
    products = client.get("/api/menu/products", headers=owner,
                          params={"page_size": 100}).json()["items"]
    vp = next(p for p in products if p.get("variants"))
    large = next(v for v in vp["variants"] if v["id"] == "large")
    r = client.post("/api/orders", headers=owner, json={
        "branch_id": branch_id, "order_type": "takeaway",
        "items": [{"product_id": vp["id"], "quantity": 1, "variant_id": "large", "addons": []}]})
    assert r.status_code == 201, r.text
    assert r.json()["items"][0]["unit_price"] == large["price"]


def test_public_menu_flat_products(client):
    d = client.get("/api/public/menu/spice-route-anna-nagar").json()
    assert d["products"] and d["categories"] and d["menu"]


def test_superadmin_branches_empty_without_view_as(client, superadmin):
    r = client.get("/api/branches", headers=superadmin)
    assert r.status_code == 200
    assert r.json()["items"] == []


def test_subscription_change_plan_code_and_honest_placeholder(client, owner):
    sub = client.get("/api/subscription", headers=owner).json()
    assert sub["plans"] and sub["plan_name"]
    r = client.post("/api/subscription/change", headers=owner,
                    json={"plan_code": "pro", "billing_cycle": "monthly"})
    assert r.status_code == 200, r.text
    # no gateway configured in tests -> honest payment_required, plan unchanged
    assert r.json()["status"] == "payment_required"
    assert client.get("/api/subscription", headers=owner).json()["plan_code"] == sub["plan_code"]


def test_recipe_single_line_payload(client, owner, product):
    ing = client.get("/api/inventory/ingredients", headers=owner).json()["items"][0]
    r = client.post("/api/recipes", headers=owner, json={
        "product_id": product["id"], "ingredient_id": ing["id"],
        "quantity": 0.25, "unit": "kg"})
    assert r.status_code == 201, r.text
    assert r.json()["lines"][0]["ingredient_id"] == ing["id"]
    assert r.json()["ingredient_name"] == ing["name"]
