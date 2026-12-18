from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Organization, Plan, SubscriptionPayment
from ..models.base import serialize
from ..core.deps import get_ctx, Ctx
from ..core.errors import ApiError
from ..core.config import get_settings
from ..services.audit import audit

router = APIRouter(tags=["subscription"])
D = lambda x: Decimal(str(x or 0))


@router.get("/subscription/plans")
def plans(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    return {"items": [serialize(p) for p in db.query(Plan).filter_by(is_active=True)
                      .order_by(Plan.monthly_price).all()],
            "note": "Prices are owner-adjustable in the database (super admin plans). Annual = 10x monthly."}


@router.get("/subscription")
def current(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("subscription", "read")
    org = db.get(Organization, ctx.require_tenant())
    plan = db.query(Plan).filter_by(code=org.plan_code).first()
    payments = [serialize(p) for p in db.query(SubscriptionPayment)
                .filter_by(org_id=org.id).order_by(SubscriptionPayment.created_at.desc()).all()]
    return {"organization_status": org.status, "status": org.status,
            "plan": serialize(plan) if plan else None,
            "plan_name": plan.name if plan else org.plan_code,
            "plan_code": org.plan_code, "payments": payments,
            "plans": [serialize(p) for p in db.query(Plan).filter_by(is_active=True)
                      .order_by(Plan.monthly_price).all()],
            "payment_gateway_configured": bool(get_settings().razorpay_key_id)}


@router.post("/subscription/change")
def change(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("subscription", "write")  # owner only
    plan_code = data.get("plan_code") or data.get("plan")
    cycle = data.get("billing_cycle", "monthly")
    plan = db.query(Plan).filter_by(code=plan_code, is_active=True).first() if plan_code else None
    if not plan and data.get("plan_id"):
        plan = db.query(Plan).filter_by(id=data["plan_id"], is_active=True).first()
    if plan:
        plan_code = plan.code
    if not plan:
        raise ApiError(404, "Plan not found")
    org = db.get(Organization, ctx.require_tenant())
    amount = D(plan.annual_price) if cycle == "annual" else D(plan.monthly_price)
    settings = get_settings()
    configured = bool(settings.razorpay_key_id)
    if not configured and not settings.allow_demo_subscription_change:
        payment = SubscriptionPayment(org_id=org.id, plan_code=plan_code, amount=amount,
                                      billing_cycle=cycle, status="placeholder_unpaid",
                                      method=None, reference="payment gateway not configured")
        db.add(payment); db.commit(); db.refresh(payment)
        return {"status": "payment_required", "payment_gateway_configured": False,
                "plan_code": plan_code, "amount": float(amount), "billing_cycle": cycle,
                "payment": serialize(payment),
                "message": "Online payment is not configured yet (set RAZORPAY_KEY_ID/SECRET). "
                           "Your plan has not changed. Contact support to activate manually."}
    payment = SubscriptionPayment(org_id=org.id, plan_code=plan_code, amount=amount,
                                  billing_cycle=cycle,
                                  status="pending" if configured else "placeholder_unpaid",
                                  method="razorpay" if configured else "demo")
    db.add(payment)
    org.plan_code = plan_code
    if org.status == "trial":
        org.status = "active"
    audit(db, ctx, "subscription.change", "organization", org.id, {"plan_code": plan_code})
    db.commit(); db.refresh(payment)
    return {"status": "changed" if not configured else "payment_pending",
            "payment_gateway_configured": configured, "plan_code": plan_code,
            "amount": float(amount), "billing_cycle": cycle, "payment": serialize(payment),
            "message": "Plan updated (demo mode, no payment collected)." if not configured
                       else "Complete gateway payment to finalise."}
