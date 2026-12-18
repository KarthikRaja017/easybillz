from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Customer, Coupon, Feedback, Order, LoyaltyTransaction
from ..models.base import serialize
from ..core.deps import get_ctx, Ctx, get_scoped, list_response
from ..core.errors import ApiError
from ..services.orders_svc import order_out
from .inventory import crud

router = APIRouter(tags=["customers"])
D = lambda x: Decimal(str(x or 0))
crud(router, "/customers", Customer, "customers", ("name",))
crud(router, "/coupons", Coupon, "coupons", ("code",))
crud(router, "/feedback", Feedback, "feedback", ())


@router.get("/customers/segments")
def segments(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "read")
    customers = db.query(Customer).filter_by(org_id=ctx.require_tenant()).all()
    def seg(name, rows, description=""):
        return {"id": name, "segment": name, "name": name.replace("_", " ").title(),
                "description": description, "count": len(rows),
                "customers": [{"id": c.id, "name": c.name, "total_spent": float(D(c.total_spent)),
                               "visit_count": c.visit_count, "loyalty_points": c.loyalty_points} for c in rows]}
    rows = [
        seg("vip", [c for c in customers if D(c.total_spent) >= 10000], "Lifetime spend ₹10,000+"),
        seg("regular", [c for c in customers if c.visit_count >= 5 and D(c.total_spent) < 10000], "5+ visits"),
        seg("new", [c for c in customers if c.visit_count <= 1], "First visit or not yet visited"),
        seg("loyalty_high", [c for c in customers if c.loyalty_points >= 100], "100+ loyalty points"),
    ]
    return {"segments": rows, "items": rows, "total": len(rows)}


@router.get("/customers/{cid}/history")
def history(cid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "read")
    customer = get_scoped(db, Customer, ctx, cid)
    orders = db.query(Order).filter_by(org_id=ctx.org_id, customer_id=cid).order_by(Order.created_at.desc()).all()
    return {"customer": serialize(customer), "orders": [order_out(db, o) for o in orders],
            "total_orders": len(orders),
            "total_spent": float(sum(D(o.total) for o in orders if o.status != "cancelled"))}


@router.get("/customers/{cid}/loyalty")
def loyalty(cid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "read")
    customer = get_scoped(db, Customer, ctx, cid)
    return {"customer_id": cid, "loyalty_points": customer.loyalty_points,
            "points_value_inr": customer.loyalty_points,  # 1 point = ₹1, owner-configurable policy
            "earn_rule": "1 point per ₹100 spent on completed orders"}


@router.post("/customers/{cid}/loyalty")
def adjust_loyalty(cid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "write")
    customer = get_scoped(db, Customer, ctx, cid)
    delta = int(data.get("points_delta", data.get("points", 0)) or 0)
    customer.loyalty_points = max(0, customer.loyalty_points + delta)
    db.add(LoyaltyTransaction(org_id=ctx.org_id, branch_id=customer.branch_id,
                              customer_id=cid, points=delta, reason=data.get("reason")))
    db.commit(); db.refresh(customer)
    return {"customer_id": cid, "loyalty_points": customer.loyalty_points}


# ---- loyalty ledger (contract: /loyalty) ----
def _loyalty_out(db, txn):
    d = serialize(txn)
    cust = db.get(Customer, txn.customer_id)
    d["customer_name"] = cust.name if cust else None
    return d


@router.get("/loyalty")
def list_loyalty(page: int = 1, page_size: int = 100,
                 ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "read")
    from ..models.base import paginate
    rows = (db.query(LoyaltyTransaction).filter_by(org_id=ctx.require_tenant())
            .order_by(LoyaltyTransaction.created_at.desc()).all())
    return paginate([_loyalty_out(db, t) for t in rows], page, page_size)


@router.post("/loyalty", status_code=201)
def create_loyalty(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "write")
    if not data.get("customer_id") or data.get("points") is None:
        raise ApiError(422, "customer_id and points required")
    customer = get_scoped(db, Customer, ctx, data["customer_id"])
    delta = int(data["points"])
    customer.loyalty_points = max(0, customer.loyalty_points + delta)
    txn = LoyaltyTransaction(org_id=ctx.org_id, branch_id=customer.branch_id,
                             customer_id=customer.id, points=delta, reason=data.get("reason"))
    db.add(txn); db.commit(); db.refresh(txn)
    return _loyalty_out(db, txn)


@router.patch("/loyalty/{oid}")
def patch_loyalty(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "write")
    txn = get_scoped(db, LoyaltyTransaction, ctx, oid)
    if data.get("points") is not None:
        customer = get_scoped(db, Customer, ctx, txn.customer_id)
        customer.loyalty_points = max(0, customer.loyalty_points - txn.points + int(data["points"]))
        txn.points = int(data["points"])
    if data.get("reason") is not None:
        txn.reason = data["reason"]
    db.commit(); db.refresh(txn)
    return _loyalty_out(db, txn)


@router.delete("/loyalty/{oid}")
def delete_loyalty(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("customers", "write")
    txn = get_scoped(db, LoyaltyTransaction, ctx, oid)
    customer = db.get(Customer, txn.customer_id)
    if customer:
        customer.loyalty_points = max(0, customer.loyalty_points - txn.points)
    db.delete(txn); db.commit()
    return {"detail": "Deleted", "id": oid}
