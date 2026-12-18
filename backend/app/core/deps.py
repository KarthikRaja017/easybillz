from fastapi import Depends, Header, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
import jwt as pyjwt
from ..db.session import get_db
from ..models import User, Organization, Branch
from ..models.base import serialize, paginate
from .security import decode_token
from .permissions import allowed
from .errors import ApiError
from ..services.audit import audit

bearer = HTTPBearer(auto_error=False)


class Ctx:
    """Authenticated context: user + effective tenant (view-as aware)."""
    def __init__(self, user: User, org_id, view_as=False):
        self.user, self.org_id, self.view_as = user, org_id, view_as
        self.id, self.email, self.role = user.id, user.email, user.role
        self.effective_org_id = org_id

    def require(self, domain, action="read"):
        if not allowed(self.role, domain, action):
            raise ApiError(403, f"Role '{self.role}' cannot {action} {domain}")
        return self

    def require_tenant(self):
        if not self.org_id:
            raise ApiError(403, "No organization context. Super admin must use X-View-As-Org header.")
        return self.org_id


def get_ctx(request: Request, db: Session = Depends(get_db),
            creds: HTTPAuthorizationCredentials = Depends(bearer),
            x_view_as_org: str | None = Header(default=None, alias="X-View-As-Org")) -> Ctx:
    if not creds:
        raise ApiError(401, "Authentication required")
    try:
        payload = decode_token(creds.credentials)
    except pyjwt.PyJWTError:
        raise ApiError(401, "Invalid or expired token")
    if payload.get("purpose") not in (None, "access"):
        raise ApiError(401, "Invalid token purpose")
    user = db.get(User, payload.get("sub"))
    if not user or not user.is_active:
        raise ApiError(401, "User not found or inactive")
    org_id, view_as = user.org_id, False
    if x_view_as_org:
        if user.role != "super_admin":
            raise ApiError(403, "X-View-As-Org is super_admin only")
        org = db.get(Organization, x_view_as_org)
        if not org:
            # allow slug lookup
            org = db.query(Organization).filter_by(slug=x_view_as_org).first()
        if not org:
            raise ApiError(404, "View-as organization not found")
        org_id, view_as = org.id, True
        audit(db, user, "superadmin.view_as", "organization", org.id,
              {"path": request.url.path, "method": request.method}, org_id=org.id)
        db.commit()
    return Ctx(user, org_id, view_as)


def validate_branch(db: Session, ctx: Ctx, branch_id):
    """Never trust client branch id: must belong to tenant + user must have access."""
    if not branch_id:
        return None
    branch = db.query(Branch).filter_by(id=branch_id, org_id=ctx.require_tenant()).first()
    if not branch:
        raise ApiError(404, "Branch not found in your organization")
    allowed_ids = ctx.user.branch_ids or []
    if allowed_ids and branch_id not in allowed_ids and ctx.role not in ("owner", "super_admin"):
        raise ApiError(403, "No access to this branch")
    return branch


def default_branch(db: Session, ctx: Ctx, branch_id=None):
    if branch_id:
        return validate_branch(db, ctx, branch_id)
    q = db.query(Branch).filter_by(org_id=ctx.require_tenant(), is_active=True)
    allowed_ids = ctx.user.branch_ids or []
    if allowed_ids and ctx.role not in ("owner", "super_admin"):
        q = q.filter(Branch.id.in_(allowed_ids))
    branch = q.order_by(Branch.created_at).first()
    if not branch:
        raise ApiError(400, "Organization has no active branch")
    return branch


# ---------- generic tenant-scoped CRUD helpers ----------
def scoped_query(db, model, ctx: Ctx, branch_id=None):
    q = db.query(model).filter(model.org_id == ctx.require_tenant())
    if branch_id and hasattr(model, "branch_id"):
        validate_branch(db, ctx, branch_id)
        # branch_id NULL = org-wide master data (menu categories, ingredients,
        # suppliers...): visible in every branch. Rows pinned to another
        # branch stay hidden.
        q = q.filter((model.branch_id == branch_id) | (model.branch_id.is_(None)))
    return q


def get_scoped(db, model, ctx: Ctx, obj_id):
    obj = db.query(model).filter(model.id == obj_id, model.org_id == ctx.require_tenant()).first()
    if not obj:
        raise ApiError(404, f"{model.__name__} not found")
    if getattr(obj, "branch_id", None):
        allowed_ids = ctx.user.branch_ids or []
        if allowed_ids and obj.branch_id not in allowed_ids and ctx.role not in ("owner", "super_admin"):
            raise ApiError(403, "No access to this branch's data")
    return obj


def list_response(db, model, ctx, page=1, page_size=50, branch_id=None, filters=None, order=None):
    q = scoped_query(db, model, ctx, branch_id)
    for k, v in (filters or {}).items():
        if v is not None and hasattr(model, k):
            q = q.filter(getattr(model, k) == v)
    q = q.order_by(order or model.created_at.desc())
    rows = [serialize(r) for r in q.all()]
    return paginate(rows, page, page_size)


ALIASES = {"contact_person": "contact_name", "total_amount": "total",
           "batch_number": "batch_code", "section": "zone"}


def _apply_aliases(model, data):
    data = dict(data)
    for src, dst in ALIASES.items():
        if data.get(src) is not None and data.get(dst) is None and hasattr(model, dst):
            data[dst] = data[src]
    # amount -> total for purchase docs that store totals, not amounts
    if data.get("amount") is not None and not hasattr(model, "amount") and hasattr(model, "total"):
        data.setdefault("total", data["amount"])
        if hasattr(model, "subtotal"):
            data.setdefault("subtotal", data["amount"])
    return data


def create_scoped(db, model, ctx, data: dict, domain=None):
    data = _apply_aliases(model, data)
    data = {k: v for k, v in data.items() if v is not None and hasattr(model, k)}
    data.pop("org_id", None)  # never trust client
    if data.get("branch_id"):
        validate_branch(db, ctx, data["branch_id"])
    obj = model(org_id=ctx.require_tenant(), **data)
    db.add(obj); db.commit(); db.refresh(obj)
    if domain:
        audit(db, ctx, f"{domain}.create", model.__tablename__, obj.id); db.commit()
    return serialize(obj)


def update_scoped(db, model, ctx, obj_id, data: dict):
    data = _apply_aliases(model, data)
    obj = get_scoped(db, model, ctx, obj_id)
    for k, v in data.items():
        if v is not None and k not in ("id", "org_id") and hasattr(model, k):
            if k == "branch_id":
                validate_branch(db, ctx, v)
            setattr(obj, k, v)
    db.commit(); db.refresh(obj)
    return serialize(obj)


def delete_scoped(db, model, ctx, obj_id):
    obj = get_scoped(db, model, ctx, obj_id)
    db.delete(obj); db.commit()
    return {"detail": "Deleted", "id": obj_id}
