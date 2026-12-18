from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Organization, Branch, User, Plan, SubscriptionPayment, AuditLog, FeatureFlag, Order
from ..models.base import serialize, paginate
from ..core.deps import get_ctx, Ctx
from ..core.errors import ApiError
from ..services.audit import audit

router = APIRouter(tags=["superadmin"])
D = lambda x: Decimal(str(x or 0))


def require_super(ctx: Ctx):
    if ctx.role != "super_admin":
        raise ApiError(403, "Super admin only")


@router.get("/superadmin/tenants")
def tenants(page: int = 1, page_size: int = 50, status: str | None = None,
            ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    q = db.query(Organization)
    if status:
        q = q.filter_by(status=status)
    rows = []
    for org in q.order_by(Organization.created_at.desc()).all():
        d = serialize(org)
        d["branches"] = db.query(Branch).filter_by(org_id=org.id).count()
        d["branch_count"] = d["branches"]
        d["users"] = db.query(User).filter_by(org_id=org.id).count()
        d["user_count"] = d["users"]
        d["plan"] = org.plan_code
        d["orders"] = db.query(Order).filter_by(org_id=org.id).count()
        rows.append(d)
    return paginate(rows, page, page_size)


@router.patch("/superadmin/tenants/{oid}")
def patch_tenant(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    org = db.get(Organization, oid)
    if not org:
        raise ApiError(404, "Tenant not found")
    if data.get("plan_code") is None and data.get("plan"):
        data["plan_code"] = data["plan"]
    for k in ("status", "plan_code", "name", "email", "phone"):
        if data.get(k) is not None:
            setattr(org, k, data[k])
    audit(db, ctx, "superadmin.tenant_update", "organization", oid, data, org_id=oid)
    db.commit(); db.refresh(org)
    return serialize(org)


@router.get("/superadmin/plans")
def list_plans(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    return {"items": [serialize(p) for p in db.query(Plan).order_by(Plan.monthly_price).all()]}


@router.post("/superadmin/plans", status_code=201)
def create_plan(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    if data.get("monthly_price") is None and data.get("price") is not None:
        data["monthly_price"] = data["price"]
    if not data.get("code") and data.get("name"):
        data["code"] = data["name"].strip().lower().replace(" ", "-")
    if not data.get("code") or not data.get("name"):
        raise ApiError(422, "code and name required")
    if db.query(Plan).filter_by(code=data["code"]).first():
        raise ApiError(409, "Plan code exists")
    data.setdefault("annual_price", float(D(data.get("monthly_price", 0)) * 10))
    plan = Plan(**{k: v for k, v in data.items() if k != "id" and hasattr(Plan, k)})
    db.add(plan); db.commit(); db.refresh(plan)
    return serialize(plan)


@router.patch("/superadmin/plans/{pid}")
def patch_plan(pid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    plan = db.get(Plan, pid) or db.query(Plan).filter_by(code=pid).first()
    if not plan:
        raise ApiError(404, "Plan not found")
    if data.get("monthly_price") is None and data.get("price") is not None:
        data["monthly_price"] = data["price"]
    limits = dict(plan.limits or {})
    if data.get("branch_limit") is not None:
        limits["branches"] = data["branch_limit"]
    if data.get("user_limit") is not None:
        limits["users"] = data["user_limit"]
    if limits != (plan.limits or {}):
        data["limits"] = limits
    for k, v in data.items():
        if k not in ("id", "code") and hasattr(plan, k) and v is not None:
            setattr(plan, k, v)
    if data.get("monthly_price") is not None and data.get("annual_price") is None:
        plan.annual_price = D(data["monthly_price"]) * 10
    audit(db, ctx, "superadmin.plan_update", "plan", plan.id, data)
    db.commit(); db.refresh(plan)
    return serialize(plan)


@router.delete("/superadmin/plans/{pid}")
def delete_plan(pid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    plan = db.get(Plan, pid) or db.query(Plan).filter_by(code=pid).first()
    if not plan:
        raise ApiError(404, "Plan not found")
    plan.is_active = False
    db.commit()
    return {"detail": "Plan deactivated", "id": plan.id}


@router.get("/superadmin/payments")
def payments(page: int = 1, page_size: int = 50, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    rows = []
    for p in db.query(SubscriptionPayment).order_by(SubscriptionPayment.created_at.desc()).all():
        d = serialize(p)
        org = db.get(Organization, p.org_id)
        d["tenant_name"] = org.name if org else None
        d["plan"] = p.plan_code
        rows.append(d)
    return paginate(rows, page, page_size)


@router.get("/superadmin/analytics")
def analytics(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    orgs = db.query(Organization).all()
    plans = {p.code: p for p in db.query(Plan).all()}
    mrr = sum(D(plans[o.plan_code].monthly_price) for o in orgs
              if o.status == "active" and o.plan_code in plans)
    by_plan = {}
    for o in orgs:
        by_plan[o.plan_code] = by_plan.get(o.plan_code, 0) + 1
    return {"tenants": len(orgs),
            "active_tenants": len([o for o in orgs if o.status == "active"]),
            "trial_tenants": len([o for o in orgs if o.status == "trial"]),
            "suspended_tenants": len([o for o in orgs if o.status == "suspended"]),
            "users": db.query(User).count(), "branches": db.query(Branch).count(),
            "orders": db.query(Order).count(), "mrr_inr": float(mrr), "mrr": float(mrr),
            "tenants_by_plan": by_plan,
            "plan_distribution": [{"plan": k, "name": k, "count": v} for k, v in sorted(by_plan.items())],
            "subscription_revenue": float(sum(D(p.amount) for p in
                db.query(SubscriptionPayment).filter_by(status="paid").all())),
            "total_revenue": float(sum(D(p.amount) for p in
                db.query(SubscriptionPayment).filter_by(status="paid").all()))}


@router.get("/superadmin/audit-logs")
def audit_logs(page: int = 1, page_size: int = 100, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    rows = [serialize(r) for r in db.query(AuditLog).order_by(AuditLog.created_at.desc()).all()]
    return paginate(rows, page, page_size)


@router.get("/superadmin/feature-flags")
def list_flags(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    return {"items": [serialize(f) for f in db.query(FeatureFlag).all()]}


@router.patch("/superadmin/feature-flags/{key}")
def patch_flag(key: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    flag = db.query(FeatureFlag).filter_by(key=key).first()
    if not flag:
        flag = FeatureFlag(key=key, description=data.get("description"))
        db.add(flag)
    if data.get("enabled") is not None:
        flag.enabled = bool(data["enabled"])
    audit(db, ctx, "superadmin.feature_flag", "feature_flag", flag.id, data)
    db.commit(); db.refresh(flag)
    return serialize(flag)


# also POST for flags creation convenience
@router.post("/superadmin/feature-flags", status_code=201)
def create_flag(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    require_super(ctx)
    if not data.get("key"):
        raise ApiError(422, "key required")
    return patch_flag(data["key"], data, ctx, db)
