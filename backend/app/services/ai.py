"""Grounded rule/query engine over tenant data. Honest labelling: this is NOT an LLM
unless LLM_API_KEY is configured (hook placeholder). Every number is computed from DB rows."""
from collections import Counter
from datetime import datetime, timezone, timedelta
from decimal import Decimal
from ..models import Order, Wastage, Ingredient, Expense
from .analytics import dashboard_summary, since, aware, D
from .inventory_svc import low_stock_rows
from ..core.config import get_settings

LABEL = "Rule-based analytics over your live EasyBillz data (not a generative LLM)."


def _month_orders(db, org_id, branch_id, months_ago):
    now = datetime.now(timezone.utc)
    year, month = now.year, now.month - months_ago
    while month <= 0:
        month += 12; year -= 1
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    q = db.query(Order).filter(Order.org_id == org_id, Order.created_at >= start,
                               Order.created_at < end, Order.status != "cancelled")
    if branch_id:
        q = q.filter(Order.branch_id == branch_id)
    return q.all()


def ask(db, org_id, question, branch_id=None):
    q = question.lower()
    summary30 = dashboard_summary(db, org_id, branch_id, "30d")
    data, chart = {}, None

    if any(k in q for k in ("low stock", "stock", "inventory", "reorder")):
        rows = low_stock_rows(db, org_id, branch_id)
        data = {"low_stock": rows}
        answer = (f"{len(rows)} ingredient(s) are at or below reorder level: " +
                  (", ".join(f"{r['name']} ({r['quantity']} {r['unit']})" for r in rows[:8]) or "none")) + "."
    elif any(k in q for k in ("wastage", "waste")):
        rows = db.query(Wastage).filter(Wastage.org_id == org_id,
                                        Wastage.created_at >= since("30d")).all()
        total = sum(D(r.cost) for r in rows)
        data = {"wastage_entries": len(rows), "wastage_cost_30d": float(total)}
        answer = f"Wastage in the last 30 days: {len(rows)} entries costing ₹{float(total):,.2f}."
    elif any(k in q for k in ("food cost",)):
        rev, fc = summary30["sales"], summary30["food_cost"]
        pct = (fc / rev * 100) if rev else 0
        data = {"revenue_30d": rev, "food_cost_30d": fc, "food_cost_percent": round(pct, 2)}
        answer = f"Food cost is {pct:.1f}% of revenue over the last 30 days (₹{fc:,.2f} of ₹{rev:,.2f})."
    elif any(k in q for k in ("compare", "last month", "month")):
        cur = _month_orders(db, org_id, branch_id, 0)
        prev = _month_orders(db, org_id, branch_id, 1)
        cur_rev, prev_rev = float(sum(D(o.total) for o in cur)), float(sum(D(o.total) for o in prev))
        change = ((cur_rev - prev_rev) / prev_rev * 100) if prev_rev else 0
        data = {"this_month_revenue": cur_rev, "this_month_orders": len(cur),
                "last_month_revenue": prev_rev, "last_month_orders": len(prev),
                "change_percent": round(change, 2)}
        chart = {"type": "bar", "labels": ["Last month", "This month"], "values": [prev_rev, cur_rev]}
        answer = (f"This month so far: ₹{cur_rev:,.2f} from {len(cur)} orders. "
                  f"Last month: ₹{prev_rev:,.2f} from {len(prev)} orders ({change:+.1f}%).")
    elif any(k in q for k in ("profit", "best", "top item", "selling")):
        qty, rev, cost = Counter(), Counter(), Counter()
        for o in _month_orders(db, org_id, branch_id, 0) + _month_orders(db, org_id, branch_id, 1):
            for l in o.items or []:
                qty[l["name"]] += l.get("quantity", 1)
                rev[l["name"]] += float(D(l.get("line_total", 0)))
                cost[l["name"]] += float(D(l.get("cost_price", 0)) * D(l.get("quantity", 1)))
        items = sorted(({"name": n, "quantity": qty[n], "revenue": round(rev[n], 2),
                         "profit": round(rev[n] - cost[n], 2)} for n in qty),
                       key=lambda x: -x["profit"])
        data = {"items_by_profit": items[:10], "net_profit_30d": summary30["profit"]}
        chart = {"type": "bar", "labels": [i["name"] for i in items[:6]],
                 "values": [i["profit"] for i in items[:6]]}
        top = items[0] if items else None
        answer = (f"Net profit (30 days, after food cost & approved expenses): ₹{summary30['profit']:,.2f}. "
                  + (f"Most profitable item: {top['name']} (₹{top['profit']:,.2f} gross profit, {top['quantity']} sold)."
                     if top else "No item sales yet."))
    elif any(k in q for k in ("expense",)):
        data = {"expenses_30d": summary30["expenses"]}
        answer = f"Approved expenses in the last 30 days: ₹{summary30['expenses']:,.2f}."
    elif any(k in q for k in ("revenue", "sales", "earn", "income", "today")):
        today = dashboard_summary(db, org_id, branch_id, "today")
        data = {"today_revenue": today["sales"], "today_orders": today["orders"],
                "revenue_30d": summary30["sales"], "orders_30d": summary30["orders"],
                "aov_30d": round(summary30["aov"], 2)}
        chart = {"type": "line", "labels": [r["date"] for r in summary30["revenue_series"]],
                 "values": [r["revenue"] for r in summary30["revenue_series"]]}
        answer = (f"Today: ₹{today['sales']:,.2f} from {today['orders']} orders. "
                  f"Last 30 days: ₹{summary30['sales']:,.2f} from {summary30['orders']} orders "
                  f"(average order value ₹{summary30['aov']:,.2f}).")
    else:
        data = {"revenue_30d": summary30["sales"], "orders_30d": summary30["orders"],
                "profit_30d": summary30["profit"], "low_stock_count": len(summary30["low_stock"]),
                "best_sellers": summary30["best_sellers"]}
        answer = (f"Last 30 days: ₹{summary30['sales']:,.2f} revenue, {summary30['orders']} orders, "
                  f"₹{summary30['profit']:,.2f} profit, {len(summary30['low_stock'])} low-stock item(s). "
                  "Ask me about revenue, profit items, low stock, food cost %, wastage, or month comparison.")
    return {"answer": answer, "data": data, "chart": chart, "engine": "rule-based",
            "label": LABEL, "llm_configured": bool(get_settings().llm_api_key)}
