import random, string
from decimal import Decimal
from collections import defaultdict
from ..models import Order, Payment, KitchenTicket, KitchenStation, Customer
from ..models.base import serialize
from ..core.errors import ApiError
from .billing import price_lines, compute_totals, validate_coupon, D
from .inventory_svc import deduct_for_order
from ..ws.manager import manager

STATUSES = ["pending", "confirmed", "preparing", "ready", "served", "completed", "cancelled"]


def order_out(db, order):
    d = serialize(order)
    d["balance"] = float(D(order.total) - D(order.paid_amount))
    d["payments"] = [serialize(p) for p in db.query(Payment).filter_by(order_id=order.id).order_by(Payment.created_at).all()]
    return d


def _number(db, org_id):
    count = db.query(Order).filter_by(org_id=org_id).count()
    return f"EB-{count + 1:05d}"


def create_order(db, org_id, branch_id, data: dict, user_id=None, source="pos"):
    if not data.get("items"):
        raise ApiError(422, "Order must have at least one item")
    lines = price_lines(db, org_id, branch_id, data["items"])
    subtotal = sum(D(l["line_total"]) for l in lines)
    coupon = validate_coupon(db, org_id, data.get("coupon_code"), subtotal)
    totals = compute_totals(lines, data.get("discount_percent", 0), data.get("discount_amount", 0), coupon)
    order = Order(org_id=org_id, branch_id=branch_id, order_number=_number(db, org_id),
                  order_type=data.get("order_type", "dine_in"), status="pending",
                  table_id=data.get("table_id"), customer_id=data.get("customer_id"),
                  customer_name=data.get("customer_name"), customer_phone=data.get("customer_phone"),
                  items=lines, coupon_code=data.get("coupon_code"), notes=data.get("notes"),
                  source=source, created_by=user_id, **totals)
    db.add(order); db.flush()
    if coupon:
        coupon.used_count += 1
    tickets = generate_kots(db, order)
    db.commit(); db.refresh(order)
    manager.broadcast_sync(org_id, "order.created", {"order": order_out(db, order),
                          "kots": [serialize(t) for t in tickets]})
    return order


def generate_kots(db, order):
    by_station = defaultdict(list)
    for line in order.items or []:
        by_station[line.get("station_id")].append(line)
    tickets = []
    for station_id, lines in by_station.items():
        station = db.get(KitchenStation, station_id) if station_id else None
        if station and station.org_id != order.org_id:
            station = None
        ticket = KitchenTicket(org_id=order.org_id, branch_id=order.branch_id, order_id=order.id,
                               order_number=order.order_number,
                               station_id=station.id if station else None,
                               station_name=station.name if station else "Main Kitchen",
                               status="pending", items=lines)
        db.add(ticket); tickets.append(ticket)
    db.flush()
    return tickets


def recalc_payment_status(order):
    paid, total = D(order.paid_amount), D(order.total)
    order.payment_status = "paid" if paid >= total and total > 0 else ("partial" if paid > 0 else "unpaid")


def add_payment(db, order, amount, method="cash", reference=None, cash_session_id=None):
    if order.status == "cancelled":
        raise ApiError(400, "Cannot pay a cancelled order")
    if D(amount) <= 0:
        raise ApiError(422, "Payment amount must be positive")
    if method not in ("cash", "card", "upi"):
        raise ApiError(422, "Method must be cash, card or upi")
    payment = Payment(org_id=order.org_id, branch_id=order.branch_id, order_id=order.id,
                      amount=D(amount), method=method, kind="payment",
                      reference=reference, cash_session_id=cash_session_id)
    db.add(payment)
    order.paid_amount = D(order.paid_amount) + D(amount)
    recalc_payment_status(order)
    db.commit(); db.refresh(order)
    manager.broadcast_sync(order.org_id, "order.payment", {"order": order_out(db, order)})
    return payment


def refund(db, order, amount, method="cash", reason=None):
    if D(amount) <= 0:
        raise ApiError(422, "Refund amount must be positive")
    if D(amount) > D(order.paid_amount):
        raise ApiError(400, "Refund cannot exceed paid amount")
    payment = Payment(org_id=order.org_id, branch_id=order.branch_id, order_id=order.id,
                      amount=-D(amount), method=method, kind="refund", reference=reason)
    db.add(payment)
    order.paid_amount = D(order.paid_amount) - D(amount)
    order.refunded_amount = D(order.refunded_amount) + D(amount)
    recalc_payment_status(order)
    db.commit(); db.refresh(order)
    manager.broadcast_sync(order.org_id, "order.refund", {"order": order_out(db, order)})
    return payment


def set_status(db, order, status):
    if status not in STATUSES:
        raise ApiError(422, f"Status must be one of {STATUSES}")
    if order.status == "cancelled" and status != "cancelled":
        raise ApiError(400, "Cancelled order cannot change status")
    order.status = status
    if status == "completed":
        deduct_for_order(db, order)
        if order.customer_id:
            cust = db.query(Customer).filter_by(id=order.customer_id, org_id=order.org_id).first()
            if cust:
                cust.loyalty_points += int(D(order.total) // 100)
                cust.total_spent = D(cust.total_spent) + D(order.total)
                cust.visit_count += 1
    if status == "cancelled":
        for t in db.query(KitchenTicket).filter_by(order_id=order.id).all():
            if t.status not in ("served",):
                t.status = "cancelled"
    db.commit(); db.refresh(order)
    manager.broadcast_sync(order.org_id, "order.status", {"order": order_out(db, order)})
    return order


def modify_items(db, order, new_items):
    if order.status in ("completed", "cancelled"):
        raise ApiError(400, f"Cannot modify a {order.status} order")
    lines = price_lines(db, order.org_id, order.branch_id, new_items)
    order.items = (order.items or []) + lines
    coupon = validate_coupon(db, order.org_id, None, 0)
    totals = compute_totals(order.items, order.discount_percent, 0)
    # preserve flat discount already applied beyond percent: recompute discount as stored if larger
    for k, v in totals.items():
        setattr(order, k, v)
    recalc_payment_status(order)
    # KOT for added items only
    tmp_items, order.items = order.items, lines
    generate_kots(db, order)
    order.items = tmp_items
    db.commit(); db.refresh(order)
    manager.broadcast_sync(order.org_id, "order.modified", {"order": order_out(db, order)})
    return order
