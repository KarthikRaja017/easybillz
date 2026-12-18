import csv, io
from collections import Counter, defaultdict
from decimal import Decimal
from ..models import Order, Expense, Ingredient, Stock, PurchaseOrder, Employee, Attendance, Branch
from .analytics import since, aware, D


def _orders(db, org_id, branch_id, range_name):
    q = db.query(Order).filter(Order.org_id == org_id, Order.created_at >= since(range_name),
                               Order.status != "cancelled")
    if branch_id:
        q = q.filter(Order.branch_id == branch_id)
    return q.all()


def build_report(db, org_id, name, branch_id=None, range_name="30d"):
    orders = _orders(db, org_id, branch_id, range_name)
    if name in ("daily-sales", "monthly-sales"):
        fmt = "%Y-%m-%d" if name == "daily-sales" else "%Y-%m"
        buckets = defaultdict(lambda: {"orders": 0, "revenue": Decimal(0), "gst": Decimal(0)})
        for o in orders:
            b = buckets[aware(o.created_at).strftime(fmt)]
            b["orders"] += 1; b["revenue"] += D(o.total); b["gst"] += D(o.gst_amount)
        rows = [{"period": k, "orders": v["orders"], "revenue": float(v["revenue"]), "gst": float(v["gst"])}
                for k, v in sorted(buckets.items())]
    elif name == "gst":
        rows = [{"cgst": float(sum(D(o.cgst_amount) for o in orders)),
                 "sgst": float(sum(D(o.sgst_amount) for o in orders)),
                 "total_gst": float(sum(D(o.gst_amount) for o in orders)),
                 "taxable_amount": float(sum(D(o.taxable_amount) for o in orders)),
                 "orders": len(orders)}]
    elif name == "item-sales":
        qty, rev, cost = Counter(), Counter(), Counter()
        for o in orders:
            for l in o.items or []:
                qty[l["name"]] += l.get("quantity", 1)
                rev[l["name"]] += float(D(l.get("line_total", 0)))
                cost[l["name"]] += float(D(l.get("cost_price", 0)) * D(l.get("quantity", 1)))
        rows = [{"item": n, "quantity": qty[n], "revenue": round(rev[n], 2),
                 "cost": round(cost[n], 2), "profit": round(rev[n] - cost[n], 2)}
                for n in qty]
        rows.sort(key=lambda r: -r["revenue"])
    elif name == "category-sales":
        from ..models import Category
        cats = {c.id: c.name for c in db.query(Category).filter_by(org_id=org_id).all()}
        qty, rev = Counter(), Counter()
        for o in orders:
            for l in o.items or []:
                name_c = cats.get(l.get("category_id"), "Uncategorised")
                qty[name_c] += l.get("quantity", 1); rev[name_c] += float(D(l.get("line_total", 0)))
        rows = [{"category": n, "quantity": qty[n], "revenue": round(rev[n], 2)} for n in qty]
    elif name == "pnl":
        from .analytics import dashboard_summary
        s = dashboard_summary(db, org_id, branch_id, range_name)
        rows = [{"revenue": s["sales"], "food_cost": s["food_cost"], "expenses": s["expenses"],
                 "profit": s["profit"], "orders": s["orders"]}]
    elif name == "expenses":
        q = db.query(Expense).filter(Expense.org_id == org_id, Expense.created_at >= since(range_name))
        if branch_id:
            q = q.filter(Expense.branch_id == branch_id)
        rows = [{"title": e.title, "category": e.category_name, "amount": float(D(e.amount)),
                 "status": e.status, "date": aware(e.created_at).date().isoformat()} for e in q.all()]
    elif name == "inventory":
        rows = []
        for stock, ing in db.query(Stock, Ingredient).join(Ingredient, Stock.ingredient_id == Ingredient.id).filter(Stock.org_id == org_id).all():
            if branch_id and stock.branch_id != branch_id:
                continue
            rows.append({"ingredient": ing.name, "unit": ing.unit, "quantity": float(D(stock.quantity)),
                         "reorder_level": float(D(ing.reorder_level)),
                         "value": float(D(stock.quantity) * D(ing.cost_per_unit))})
    elif name == "purchases":
        q = db.query(PurchaseOrder).filter(PurchaseOrder.org_id == org_id)
        if branch_id:
            q = q.filter(PurchaseOrder.branch_id == branch_id)
        rows = [{"po_number": p.po_number, "supplier_id": p.supplier_id, "status": p.status,
                 "total": float(D(p.total))} for p in q.all()]
    elif name == "employees":
        rows = []
        for e in db.query(Employee).filter_by(org_id=org_id).all():
            present = db.query(Attendance).filter_by(org_id=org_id, employee_id=e.id, status="present").count()
            rows.append({"name": e.name, "role": e.role, "salary": float(D(e.salary)),
                         "present_days": present, "is_active": e.is_active})
    elif name == "branches":
        rows = []
        for b in db.query(Branch).filter_by(org_id=org_id).all():
            bo = [o for o in orders if o.branch_id == b.id]
            rows.append({"branch": b.name, "code": b.code, "orders": len(bo),
                         "revenue": float(sum(D(o.total) for o in bo))})
    else:
        return None
    return rows


def to_csv(rows):
    if not rows:
        return ""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader(); writer.writerows(rows)
    return buf.getvalue()
