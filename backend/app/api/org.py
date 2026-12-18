from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Organization, Branch
from ..models.base import serialize, paginate
from ..core.deps import get_ctx, Ctx, validate_branch
from ..core.errors import ApiError
from ..services.audit import audit

router = APIRouter(tags=["org"])


@router.get("/org")
def get_org(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("org", "read")
    org = db.get(Organization, ctx.require_tenant())
    return serialize(org)


@router.patch("/org")
def patch_org(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("org", "write")
    org = db.get(Organization, ctx.require_tenant())
    for k, v in data.items():
        if k not in ("id", "slug", "status", "plan_code") and hasattr(org, k) and v is not None:
            setattr(org, k, v)
    audit(db, ctx, "org.update", "organization", org.id); db.commit(); db.refresh(org)
    return serialize(org)


@router.get("/branches")
def list_branches(page: int = 1, page_size: int = 50, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("branches", "read")
    if not ctx.org_id:
        # super admin without view-as: no tenant branches (not an error;
        # the app shell asks on every page)
        return paginate([], page, page_size)
    q = db.query(Branch).filter_by(org_id=ctx.org_id)
    ids = ctx.user.branch_ids or []
    if ids and ctx.role not in ("owner", "super_admin"):
        q = q.filter(Branch.id.in_(ids))
    return paginate([serialize(b) for b in q.order_by(Branch.created_at).all()], page, page_size)


@router.post("/branches", status_code=201)
def create_branch(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("branches", "write")
    if not data.get("name") or not data.get("code"):
        raise ApiError(422, "Branch name and code are required")
    if db.query(Branch).filter_by(code=data["code"]).first():
        raise ApiError(409, "Branch code already exists")
    branch = Branch(org_id=ctx.require_tenant(),
                    **{k: v for k, v in data.items() if k not in ("id", "org_id") and hasattr(Branch, k)})
    db.add(branch); db.flush()
    audit(db, ctx, "branch.create", "branch", branch.id); db.commit(); db.refresh(branch)
    return serialize(branch)


@router.patch("/branches/{branch_id}")
def patch_branch(branch_id: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("branches", "write")
    branch = validate_branch(db, ctx, branch_id)
    for k, v in data.items():
        if k not in ("id", "org_id", "code") and hasattr(branch, k) and v is not None:
            setattr(branch, k, v)
    db.commit(); db.refresh(branch)
    return serialize(branch)


@router.delete("/branches/{branch_id}")
def delete_branch(branch_id: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("branches", "write")
    branch = validate_branch(db, ctx, branch_id)
    if db.query(Branch).filter_by(org_id=ctx.org_id).count() <= 1:
        raise ApiError(400, "Cannot delete the only branch. Deactivate it instead.")
    audit(db, ctx, "branch.delete", "branch", branch.id)
    db.delete(branch); db.commit()
    return {"detail": "Deleted", "id": branch_id}


@router.get("/branches/{branch_id}/settings")
def branch_settings(branch_id: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("branches", "read")
    branch = validate_branch(db, ctx, branch_id)
    return {"branch_id": branch.id, "settings": branch.settings or {}}


@router.patch("/branches/{branch_id}/settings")
def patch_branch_settings(branch_id: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("branches", "write")
    branch = validate_branch(db, ctx, branch_id)
    merged = dict(branch.settings or {}); merged.update(data.get("settings", data))
    branch.settings = merged
    db.commit()
    return {"branch_id": branch.id, "settings": branch.settings}
