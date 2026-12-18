def test_menu_crud_branch_override_availability(client, owner, branch_id):
    cat = client.post("/api/menu/categories", headers=owner, json={"name": "Specials"}).json()
    prod = client.post("/api/menu/products", headers=owner, json={
        "name": "Chef Special Thali", "category_id": cat["id"], "price": 499, "cost_price": 180,
        "variants": [{"name": "Regular", "price": 499}], "addons": [{"name": "Sweet", "price": 60}]})
    assert prod.status_code == 201
    pid = prod.json()["id"]
    assert prod.json()["variants"][0]["id"]  # ids auto-assigned
    patched = client.patch(f"/api/menu/products/{pid}", headers=owner, json={"price": 529})
    assert patched.json()["price"] == 529.0
    override = client.post("/api/menu/branch-overrides", headers=owner, json={
        "branch_id": branch_id, "product_id": pid, "price": 479})
    assert override.status_code == 201
    listed = client.get(f"/api/menu/products?branch_id={branch_id}&page_size=200", headers=owner).json()["items"]
    assert next(p for p in listed if p["id"] == pid)["branch_price"] == 479.0
    toggled = client.patch(f"/api/menu/products/{pid}/availability", headers=owner,
                           json={"is_available": False})
    assert toggled.json()["is_available"] is False
    assert client.delete(f"/api/menu/products/{pid}", headers=owner).status_code == 200
    assert client.delete(f"/api/menu/categories/{cat['id']}", headers=owner).status_code == 200


def test_org_branch_settings_attendance_shifts(client, owner, branch_id):
    assert client.patch("/api/org", headers=owner, json={"city": "Chennai"}).json()["city"] == "Chennai"
    settings = client.patch(f"/api/branches/{branch_id}/settings", headers=owner,
                            json={"settings": {"gst_inclusive": False, "kot_auto_print": True}})
    assert settings.json()["settings"]["kot_auto_print"] is True
    assert client.get(f"/api/branches/{branch_id}/settings", headers=owner).json()["settings"]["gst_inclusive"] is False
    emp = client.get("/api/employees", headers=owner).json()["items"][0]
    att = client.post("/api/attendance", headers=owner, json={
        "branch_id": branch_id, "employee_id": emp["id"], "date": "2026-12-18", "status": "present"})
    assert att.status_code == 201
    shift = client.post("/api/shifts", headers=owner, json={
        "branch_id": branch_id, "employee_id": emp["id"], "date": "2026-12-19",
        "start_time": "10:00", "end_time": "18:00"})
    assert shift.status_code == 201
    recipe = client.get("/api/recipes?page_size=100", headers=owner).json()
    assert recipe["total"] >= 10
    batches = client.post("/api/inventory/batches", headers=owner, json={
        "branch_id": branch_id, "ingredient_id": client.get(
            "/api/inventory/ingredients", headers=owner).json()["items"][0]["id"],
        "batch_code": "B-001", "quantity": 5})
    assert batches.status_code == 201
    stations = client.get("/api/kitchen/stations", headers=owner).json()
    assert stations["total"] == 4


def test_seed_idempotent(client, owner):
    from app.seed import seed
    before = client.get("/api/orders?page_size=1", headers=owner).json()["total"]
    seed()
    after = client.get("/api/orders?page_size=1", headers=owner).json()["total"]
    assert before == after
    assert client.get("/api/branches", headers=owner).json()["total"] == 2
