from datetime import datetime, timedelta, timezone
from decimal import Decimal
from collections import Counter, defaultdict
from ..models import Order, Expense, Branch

D = lambda x: Decimal(str(x or 0))
RANGES = {"today": 1, "7d": 7, "30d": 30, "month": 30, "all": 3650}


def since(range_name):
    days = RANGES.get(range_name or "30d", 30)
    now = datetime.now(timezone.utc)
    if range_name == "today":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    return now - timedelta(days=days)


def orders_q(db, org_id, branch_id=None, range_name=None):
    q = db.query(Order).filter(Order.org_id == org_id)
    if branch_id:
        q = q.filter(Order.branch_id == branch_id)
    if range_name:
        q = q.filter(Order.created_at >= since(range_name))
    return q


def aware(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def dashboard_summary(db, org_id, branch_id=None, range_name="30d"):
    orders = orders_q(db, org_id, branch_id, range_name).all()
    done = [o for o in orders if o.status not in ("cancelled",)]
    sales = sum(D(o.total) for o in done)
    count = len(done)
    series = defaultdict(lambda: {"revenue": Decimal(0), "orders": 0})
    for o in done:
        key = aware(o.created_at).date().isoformat()
        series[key]["revenue"] += D(o.total); series[key]["orders"] += 1
    items = Counter(); item_rev = Counter()
    for o in done:
        for l in o.items or []:
            items[l["name"]] += l.get("quantity", 1)
            item_rev[l["name"]] += float(D(l.get("line_total", 0)))
    best = [{"name": n, "quantity": q, "revenue": round(item_rev[n], 2)} for n, q in items.most_common(8)]
    exp_q = db.query(Expense).filter(Expense.org_id == org_id, Expense.status == "approved")
    if branch_id:
        exp_q = exp_q.filter(Expense.branch_id == branch_id)
    expenses = exp_q.filter(Expense.created_at >= since(range_name)).all()
    exp_total = sum(D(e.amount) for e in expenses)
    food_cost = sum(D(l.get("cost_price", 0)) * D(l.get("quantity", 1)) for o in done for l in (o.items or []))
    branches = []
    for b in db.query(Branch).filter_by(org_id=org_id).all():
        bo = [o for o in done if o.branch_id == b.id]
        branches.append({"branch_id": b.id, "name": b.name, "orders": len(bo),
                         "revenue": float(sum(D(o.total) for o in bo))})
    recent = sorted(done, key=lambda o: aware(o.created_at), reverse=True)[:10]
    from ..services.inventory_svc import low_stock_rows
    return {
        "range": range_name, "sales": float(sales), "orders": count,
        "aov": float(sales / count) if count else 0,
        "revenue_series": [{"date": k, "revenue": float(v["revenue"]), "orders": v["orders"]}
                            for k, v in sorted(series.items())],
        "best_sellers": best, "low_stock": low_stock_rows(db, org_id, branch_id),
        "recent_transactions": [{"id": o.id, "order_number": o.order_number, "total": float(D(o.total)),
                                  "order_type": o.order_type, "customer_name": o.customer_name,
                                  "status": o.status, "payment_status": o.payment_status,
                                  "created_at": aware(o.created_at).isoformat()} for o in recent],
        "pending_orders": len([o for o in orders if o.status in ("pending", "confirmed", "preparing", "ready")]),
        "expenses": float(exp_total), "food_cost": float(food_cost),
        "profit": float(sales - exp_total - food_cost),
        "branch_performance": branches,
    }
