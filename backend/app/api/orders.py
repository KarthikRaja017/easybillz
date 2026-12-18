from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Order, Payment, CashSession, Organization, Branch, RestaurantTable
from ..models.base import serialize, paginate
from ..schemas.common import OrderCreate, PaymentIn, RefundIn, StatusIn
from ..core.deps import get_ctx, Ctx, get_scoped, default_branch, validate_branch
from ..core.errors import ApiError
from ..services import orders_svc
from ..services.audit import audit

router = APIRouter(tags=["orders"])
D = lambda x: Decimal(str(x or 0))


@router.post("/orders", status_code=201)
def create_order(payload: OrderCreate, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "write")
    branch = default_branch(db, ctx, payload.branch_id)
    if payload.table_id:
        get_scoped(db, RestaurantTable, ctx, payload.table_id)
    order = orders_svc.create_order(db, ctx.org_id, branch.id, payload.model_dump(), user_id=ctx.id)
    audit(db, ctx, "order.create", "order", order.id); db.commit()
    return orders_svc.order_out(db, order)


@router.get("/orders")
def list_orders(page: int = 1, page_size: int = 50, branch_id: str | None = None,
                status: str | None = None, order_type: str | None = None,
                payment_status: str | None = None,
                ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "read")
    q = db.query(Order).filter(Order.org_id == ctx.require_tenant())
    if branch_id:
        validate_branch(db, ctx, branch_id); q = q.filter(Order.branch_id == branch_id)
    for field, val in (("status", status), ("order_type", order_type), ("payment_status", payment_status)):
        if val:
            q = q.filter(getattr(Order, field) == val)
    rows = [orders_svc.order_out(db, o) for o in q.order_by(Order.created_at.desc()).all()]
    return paginate(rows, page, page_size)


@router.get("/orders/{oid}")
def get_order(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "read")
    return orders_svc.order_out(db, get_scoped(db, Order, ctx, oid))


@router.patch("/orders/{oid}/status")
def patch_status(oid: str, payload: StatusIn, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "write")
    order = get_scoped(db, Order, ctx, oid)
    orders_svc.set_status(db, order, payload.status)
    audit(db, ctx, "order.status", "order", oid, {"status": payload.status}); db.commit()
    return orders_svc.order_out(db, order)


@router.post("/orders/{oid}/items")
def add_items(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "write")
    order = get_scoped(db, Order, ctx, oid)
    items = data.get("items") or []
    if not items:
        raise ApiError(422, "items required")
    orders_svc.modify_items(db, order, items)
    return orders_svc.order_out(db, order)


@router.post("/orders/{oid}/cancel")
def cancel_order(oid: str, data: dict | None = None, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "write")
    order = get_scoped(db, Order, ctx, oid)
    if order.status == "completed":
        raise ApiError(400, "Completed order cannot be cancelled; refund instead")
    orders_svc.set_status(db, order, "cancelled")
    audit(db, ctx, "order.cancel", "order", oid, data or {}); db.commit()
    return orders_svc.order_out(db, order)


@router.post("/orders/{oid}/payments", status_code=201)
def add_payment(oid: str, payload: PaymentIn, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("payments", "write")
    order = get_scoped(db, Order, ctx, oid)
    payment = orders_svc.add_payment(db, order, payload.amount, payload.method,
                                     payload.reference, payload.cash_session_id)
    audit(db, ctx, "order.payment", "order", oid, {"amount": payload.amount, "method": payload.method}); db.commit()
    return {"payment": serialize(payment), "order": orders_svc.order_out(db, order)}


@router.post("/orders/{oid}/refund", status_code=201)
def refund_order(oid: str, payload: RefundIn, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("payments", "write")
    order = get_scoped(db, Order, ctx, oid)
    payment = orders_svc.refund(db, order, payload.amount, payload.method, payload.reason)
    audit(db, ctx, "order.refund", "order", oid, {"amount": payload.amount}); db.commit()
    return {"payment": serialize(payment), "order": orders_svc.order_out(db, order)}


def _invoice(db, order, kind):
    org = db.get(Organization, order.org_id)
    branch = db.get(Branch, order.branch_id) if order.branch_id else None
    return {
        "kind": kind, "order_id": order.id, "order_number": order.order_number,
        "organization": {"name": org.name if org else None, "gstin": org.gstin if org else None,
                         "address": org.address if org else None},
        "branch": {"name": branch.name if branch else None, "gstin": branch.gstin if branch else None,
                   "address": branch.address if branch else None, "phone": branch.phone if branch else None},
        "customer_name": order.customer_name, "customer_phone": order.customer_phone,
        "order_type": order.order_type, "status": order.status,
        "items": order.items, "subtotal": float(D(order.subtotal)),
        "discount_amount": float(D(order.discount_amount)),
        "taxable_amount": float(D(order.taxable_amount)),
        "cgst_amount": float(D(order.cgst_amount)), "sgst_amount": float(D(order.sgst_amount)),
        "gst_amount": float(D(order.gst_amount)), "round_off": float(D(order.round_off)),
        "total": float(D(order.total)), "paid_amount": float(D(order.paid_amount)),
        "balance": float(D(order.total) - D(order.paid_amount)),
        "payment_status": order.payment_status,
        "payments": [serialize(p) for p in db.query(Payment).filter_by(order_id=order.id).all()],
        "issued_at": datetime.now(timezone.utc).isoformat(), "currency": "INR",
    }


@router.get("/orders/{oid}/invoice")
def invoice(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "read")
    return _invoice(db, get_scoped(db, Order, ctx, oid), "tax_invoice")


@router.get("/orders/{oid}/receipt")
def receipt(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("orders", "read")
    return _invoice(db, get_scoped(db, Order, ctx, oid), "receipt")


# ---- cash sessions ----
@router.post("/cash-sessions/open", status_code=201)
def open_cash(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("cash", "write")
    branch = default_branch(db, ctx, data.get("branch_id"))
    existing = db.query(CashSession).filter_by(org_id=ctx.org_id, branch_id=branch.id, status="open").first()
    if existing:
        raise ApiError(409, "A cash session is already open for this branch")
    session = CashSession(org_id=ctx.org_id, branch_id=branch.id, opened_by=ctx.id,
                          opening_amount=D(data.get("opening_amount", 0)), status="open",
                          notes=data.get("notes"))
    db.add(session); db.commit(); db.refresh(session)
    return serialize(session)


@router.post("/cash-sessions/{sid}/close")
def close_cash(sid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("cash", "write")
    session = get_scoped(db, CashSession, ctx, sid)
    if session.status != "open":
        raise ApiError(400, "Cash session already closed")
    cash_payments = db.query(Payment).filter(Payment.org_id == ctx.org_id,
                        Payment.branch_id == session.branch_id, Payment.method == "cash",
                        Payment.created_at >= session.created_at).all()
    expected = D(session.opening_amount) + sum(D(p.amount) for p in cash_payments)
    closing = D(data.get("closing_amount", 0))
    session.closing_amount, session.expected_amount = closing, expected
    session.difference = closing - expected
    session.status = "closed"
    session.closed_at = datetime.now(timezone.utc).isoformat()
    if data.get("notes"):
        session.notes = data["notes"]
    db.commit(); db.refresh(session)
    return serialize(session)


@router.get("/cash-sessions")
def list_cash(page: int = 1, page_size: int = 50, branch_id: str | None = None,
              ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("cash", "read")
    from ..core.deps import list_response
    return list_response(db, CashSession, ctx, page, page_size, branch_id)
