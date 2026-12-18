"""Idempotent demo seed: Spice Route Restaurants, 2 branches, users per contract,
rich menu/tables/ingredients/recipes/suppliers/customers/employees + 45 days order history.
Password from SEED_PASSWORD env (dev default EasyBillz@123 — change before live)."""
import os, random
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from .db.session import Base, engine, SessionLocal
from .core.security import hash_password
from .core.config import get_settings
from .models import *
from .services.plans import ensure_plans
from .services.billing import price_lines, compute_totals
from .services.inventory_svc import adjust_stock

D = lambda x: Decimal(str(x))


def get_or_create(db, model, defaults=None, **keys):
    obj = db.query(model).filter_by(**keys).first()
    if obj:
        return obj, False
    obj = model(**keys, **(defaults or {}))
    db.add(obj); db.flush()
    return obj, True


def seed(db=None):
    own = db is None
    db = db or SessionLocal()
    try:
        Base.metadata.create_all(bind=engine)
        ensure_plans(db)
        password = os.environ.get("SEED_PASSWORD") or get_settings().seed_password
        pw = hash_password(password)
        org, _ = get_or_create(db, Organization, slug="spice-route-restaurants",
                               defaults=dict(name="Spice Route Restaurants", email="owner@demo.easybillz.in",
                                             phone="+91 98765 43210", gstin="33ABCDE1234F1Z5",
                                             address="12, Anna Salai", city="Chennai", state="Tamil Nadu",
                                             status="active", plan_code="growth"))
        b1, _ = get_or_create(db, Branch, code="spice-route-anna-nagar",
                              defaults=dict(org_id=org.id, name="Spice Route — Anna Nagar",
                                            address="12, 2nd Avenue, Anna Nagar", city="Chennai",
                                            phone="+91 98765 43210", gstin="33ABCDE1234F1Z5"))
        b2, _ = get_or_create(db, Branch, code="spice-route-velachery",
                              defaults=dict(org_id=org.id, name="Spice Route — Velachery",
                                            address="45, Velachery Main Road", city="Chennai",
                                            phone="+91 98765 43211", gstin="33ABCDE1234F2Z6"))
        users = {}
        for email, name, role, branches in [
            ("superadmin@easybillz.in", "EasyBillz Super Admin", "super_admin", []),
            ("owner@demo.easybillz.in", "Priya Nair", "owner", []),
            ("manager@demo.easybillz.in", "Arun Kumar", "manager", []),
            ("cashier@demo.easybillz.in", "Divya S", "cashier", [b1.id]),
            ("kitchen@demo.easybillz.in", "Chef Murugan", "kitchen", [b1.id]),
            ("waiter@demo.easybillz.in", "Ravi Teja", "waiter", [b1.id]),
        ]:
            u, created = get_or_create(db, User, email=email,
                                       defaults=dict(name=name, password_hash=pw, role=role,
                                                     org_id=None if role == "super_admin" else org.id,
                                                     branch_ids=branches))
            users[role] = u
        # stations
        stations = {}
        for code, name in [("tandoor", "Tandoor"), ("main", "Main Kitchen"), ("beverage", "Beverages"), ("dessert", "Desserts")]:
            s, _ = get_or_create(db, KitchenStation, org_id=org.id, code=code,
                                 defaults=dict(branch_id=b1.id, name=name))
            stations[code] = s
        # menu
        cats = {}
        for name, station in [("Starters", "tandoor"), ("Main Course", "main"), ("Breads & Rice", "tandoor"),
                              ("Beverages", "beverage"), ("Desserts", "dessert")]:
            c, _ = get_or_create(db, Category, org_id=org.id, name=name,
                                 defaults=dict(station_id=stations[station].id))
            cats[name] = c
        menu_data = [
            ("Paneer Tikka", "Starters", 289, 95, True, "tandoor"),
            ("Chicken 65", "Starters", 319, 110, False, "tandoor"),
            ("Hara Bhara Kebab", "Starters", 249, 80, True, "tandoor"),
            ("Butter Chicken", "Main Course", 379, 140, False, "main"),
            ("Paneer Butter Masala", "Main Course", 329, 115, True, "main"),
            ("Dal Tadka", "Main Course", 249, 70, True, "main"),
            ("Veg Biryani", "Breads & Rice", 269, 85, True, "main"),
            ("Chicken Biryani", "Breads & Rice", 349, 130, False, "main"),
            ("Butter Naan", "Breads & Rice", 59, 18, True, "tandoor"),
            ("Garlic Naan", "Breads & Rice", 79, 22, True, "tandoor"),
            ("Masala Chai", "Beverages", 49, 12, True, "beverage"),
            ("Cold Coffee", "Beverages", 149, 45, True, "beverage"),
            ("Sweet Lassi", "Beverages", 119, 38, True, "beverage"),
            ("Gulab Jamun (2 pc)", "Desserts", 99, 30, True, "dessert"),
            ("Kulfi Falooda", "Desserts", 179, 55, True, "dessert"),
        ]
        products = {}
        for name, cat, price, cost, veg, station in menu_data:
            variants = [{"id": "regular", "name": "Regular", "price": price},
                        {"id": "large", "name": "Large", "price": round(price * 1.5)}] if cat in ("Main Course", "Breads & Rice") and price > 100 else []
            addons = [{"id": "extra-cheese", "name": "Extra Cheese", "price": 49},
                      {"id": "extra-spicy", "name": "Extra Spicy", "price": 0}] if cat in ("Starters", "Main Course") else []
            p, _ = get_or_create(db, Product, org_id=org.id, name=name,
                                 defaults=dict(category_id=cats[cat].id, price=D(price), cost_price=D(cost),
                                               gst_rate=D(5), is_veg=veg, station_id=stations[station].id,
                                               variants=variants, addons=addons,
                                               description=f"Chef's special {name.lower()}"))
            products[name] = p
        # branch override example
        get_or_create(db, BranchOverride, org_id=org.id, branch_id=b2.id,
                      product_id=products["Butter Chicken"].id, defaults=dict(price=D(399)))
        # tables
        tables = []
        for branch, prefix in ((b1, "A"), (b2, "V")):
            for i in range(1, 9):
                t, _ = get_or_create(db, RestaurantTable, org_id=org.id, branch_id=branch.id,
                                     code=f"{prefix}{i}",
                                     defaults=dict(name=f"Table {prefix}{i}", capacity=4 if i % 2 else 6,
                                                   zone="Indoor" if i <= 5 else "Outdoor"))
                tables.append(t)
        # ingredients + stock
        ing_data = [("Paneer", "kg", 380, 5, 18), ("Chicken", "kg", 260, 8, 25), ("Basmati Rice", "kg", 95, 10, 40),
                    ("Tomato", "kg", 40, 6, 20), ("Onion", "kg", 35, 8, 30), ("Butter", "kg", 520, 3, 10),
                    ("Cream", "litre", 240, 3, 8), ("Wheat Flour", "kg", 45, 10, 50), ("Milk", "litre", 60, 10, 4),
                    ("Coffee Powder", "kg", 650, 1, 3), ("Sugar", "kg", 45, 5, 15), ("Mixed Spices", "kg", 400, 2, 6),
                    ("Lentils (Dal)", "kg", 130, 5, 12), ("Cooking Oil", "litre", 140, 5, 16)]
        ingredients = {}
        for name, unit, cost, reorder, qty in ing_data:
            ing, created = get_or_create(db, Ingredient, org_id=org.id, name=name,
                                         defaults=dict(unit=unit, cost_per_unit=D(cost), reorder_level=D(reorder)))
            ingredients[name] = ing
            for branch in (b1, b2):
                if not db.query(Stock).filter_by(org_id=org.id, branch_id=branch.id, ingredient_id=ing.id).first():
                    adjust_stock(db, org.id, branch.id, ing.id, D(qty))
        # recipes
        recipe_map = {
            "Paneer Tikka": [("Paneer", 0.18), ("Mixed Spices", 0.02)],
            "Chicken 65": [("Chicken", 0.22), ("Mixed Spices", 0.03), ("Cooking Oil", 0.05)],
            "Butter Chicken": [("Chicken", 0.25), ("Tomato", 0.15), ("Butter", 0.05), ("Cream", 0.06)],
            "Paneer Butter Masala": [("Paneer", 0.2), ("Tomato", 0.15), ("Butter", 0.04), ("Cream", 0.05)],
            "Dal Tadka": [("Lentils (Dal)", 0.12), ("Butter", 0.03), ("Onion", 0.05)],
            "Chicken Biryani": [("Chicken", 0.2), ("Basmati Rice", 0.18), ("Onion", 0.08), ("Mixed Spices", 0.03)],
            "Veg Biryani": [("Basmati Rice", 0.18), ("Onion", 0.06), ("Mixed Spices", 0.02)],
            "Butter Naan": [("Wheat Flour", 0.09), ("Butter", 0.02)],
            "Garlic Naan": [("Wheat Flour", 0.09), ("Butter", 0.02)],
            "Cold Coffee": [("Milk", 0.2), ("Coffee Powder", 0.02), ("Sugar", 0.03)],
            "Sweet Lassi": [("Milk", 0.25), ("Sugar", 0.04)],
            "Masala Chai": [("Milk", 0.1), ("Sugar", 0.02)],
        }
        for product_name, lines in recipe_map.items():
            get_or_create(db, Recipe, org_id=org.id, product_id=products[product_name].id,
                          defaults=dict(name=f"{product_name} recipe",
                                        lines=[{"ingredient_id": ingredients[n].id, "quantity": q} for n, q in lines]))
        # suppliers
        suppliers = {}
        for name, contact in [("Fresh Farms Wholesale", "Suresh"), ("Dairy Fresh Co", "Meena"), ("Spice Traders India", "Ibrahim")]:
            s, _ = get_or_create(db, Supplier, org_id=org.id, name=name,
                                 defaults=dict(contact_name=contact, phone="+91 90000 00001",
                                               email=f"{name.split()[0].lower()}@supplier.example",
                                               price_list=[{"ingredient_id": ingredients["Paneer"].id, "price": 380},
                                                           {"ingredient_id": ingredients["Chicken"].id, "price": 260}]))
            suppliers[name] = s
        # customers / employees / coupons / expenses
        customers = []
        for name, phone, points in [("Anitha Rao", "9840011111", 240), ("Karthik Raja", "9840022222", 130),
                                    ("Mohammed Faiz", "9840033333", 60), ("Sneha Pillai", "9840044444", 15),
                                    ("Rahul Verma", "9840055555", 0)]:
            c, _ = get_or_create(db, Customer, org_id=org.id, phone=phone,
                                 defaults=dict(name=name, loyalty_points=points, branch_id=b1.id))
            customers.append(c)
        for name, role, salary in [("Priya Nair", "owner", 0), ("Arun Kumar", "manager", 45000),
                                   ("Divya S", "cashier", 22000), ("Chef Murugan", "kitchen", 38000),
                                   ("Ravi Teja", "waiter", 20000), ("Lakshmi Devi", "waiter", 20000)]:
            get_or_create(db, Employee, org_id=org.id, name=name,
                          defaults=dict(role=role, salary=D(salary), branch_id=b1.id))
        get_or_create(db, Coupon, org_id=org.id, code="WELCOME10",
                      defaults=dict(discount_type="percent", discount_value=D(10), min_order_amount=D(299),
                                    max_discount=D(150)))
        get_or_create(db, Coupon, org_id=org.id, code="FLAT100",
                      defaults=dict(discount_type="flat", discount_value=D(100), min_order_amount=D(799)))
        exp_cats = {}
        for name in ("Rent", "Utilities", "Salaries", "Marketing", "Maintenance"):
            c, _ = get_or_create(db, ExpenseCategory, org_id=org.id, name=name)
            exp_cats[name] = c
        db.commit()

        # order history (only once)
        if db.query(Order).filter_by(org_id=org.id).count() == 0:
            rng = random.Random(42)
            product_list = list(products.values())
            now = datetime.now(timezone.utc)
            seq = 0
            for days_ago in range(45, -1, -1):
                for _ in range(rng.randint(4, 9)):
                    seq += 1
                    branch = b1 if rng.random() < 0.65 else b2
                    chosen = rng.sample(product_list, rng.randint(1, 4))
                    items = [{"product_id": p.id, "quantity": rng.randint(1, 3)} for p in chosen]
                    lines = price_lines(db, org.id, branch.id, items)
                    totals = compute_totals(lines, rng.choice([0, 0, 0, 5, 10]), 0)
                    created = now - timedelta(days=days_ago, hours=rng.randint(0, 10), minutes=rng.randint(0, 59))
                    customer = rng.choice(customers) if rng.random() < 0.5 else None
                    order = Order(org_id=org.id, branch_id=branch.id, order_number=f"EB-{seq:05d}",
                                  order_type=rng.choice(["dine_in", "dine_in", "takeaway", "delivery"]),
                                  status="completed" if days_ago > 0 else rng.choice(["completed", "preparing", "pending"]),
                                  table_id=rng.choice(tables).id, customer_id=customer.id if customer else None,
                                  customer_name=customer.name if customer else None,
                                  items=lines, paid_amount=totals["total"], payment_status="paid",
                                  source="pos", created_at=created, updated_at=created,
                                  inventory_deducted=True, **totals)
                    db.add(order); db.flush()
                    db.add(Payment(org_id=org.id, branch_id=branch.id, order_id=order.id,
                                   amount=totals["total"], method=rng.choice(["cash", "card", "upi"]),
                                   kind="payment", created_at=created))
                    if customer:
                        customer.total_spent = D(customer.total_spent) + totals["total"]
                        customer.visit_count += 1
            # expenses history
            for days_ago, cat, title, amount in [
                (28, "Rent", "Monthly rent — Anna Nagar", 85000), (27, "Utilities", "Electricity bill", 12400),
                (15, "Marketing", "Instagram ads", 6000), (10, "Maintenance", "AC service", 4500),
                (5, "Utilities", "Water + gas", 6800), (2, "Salaries", "Staff advance", 20000)]:
                db.add(Expense(org_id=org.id, branch_id=b1.id, category_id=exp_cats[cat].id,
                               category_name=cat, title=title, amount=D(amount), status="approved",
                               created_at=now - timedelta(days=days_ago)))
            # a purchase order + GRN + invoice
            po_items = [{"ingredient_id": ingredients["Paneer"].id, "name": "Paneer", "quantity": 20, "unit_price": 380},
                        {"ingredient_id": ingredients["Chicken"].id, "name": "Chicken", "quantity": 30, "unit_price": 260}]
            db.add(PurchaseOrder(org_id=org.id, branch_id=b1.id, po_number="PO-0001",
                                 supplier_id=suppliers["Fresh Farms Wholesale"].id, status="received",
                                 items=po_items, subtotal=D(15400), gst_amount=D(770), total=D(16170)))
            db.add(GRN(org_id=org.id, branch_id=b1.id, grn_number="GRN-0001",
                       supplier_id=suppliers["Fresh Farms Wholesale"].id, items=po_items, total=D(15400)))
            db.add(PurchaseInvoice(org_id=org.id, branch_id=b1.id, invoice_number="INV-1001",
                                   supplier_id=suppliers["Fresh Farms Wholesale"].id,
                                   subtotal=D(15400), gst_amount=D(770), total=D(16170),
                                   paid_amount=D(16170), status="paid"))
            db.add(Wastage(org_id=org.id, branch_id=b1.id, ingredient_id=ingredients["Tomato"].id,
                           quantity=D(2), reason="Spoiled", cost=D(80)))
            db.commit()
        return {"org_id": org.id, "branches": [b1.code, b2.code],
                "users": [u.email for u in users.values()]}
    finally:
        if own:
            db.close()


if __name__ == "__main__":
    print(seed())
