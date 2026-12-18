import re
from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Organization, Branch, User, Plan
from ..models.base import serialize
from ..schemas.common import RegisterPayload, LoginPayload, ForgotPayload, ResetPayload, ChangePasswordPayload
from ..core.security import hash_password, verify_password, create_token, decode_token
from ..core.deps import get_ctx, Ctx
from ..core.errors import ApiError
from ..core.config import get_settings
from ..services.audit import audit

router = APIRouter(tags=["auth"])


def slugify(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "org"


def user_out(u, org=None):
    d = serialize(u, exclude=("password_hash",))
    if org:
        d["organization"] = serialize(org)
    return d


@router.post("/auth/register", status_code=201)
def register(payload: RegisterPayload, db: Session = Depends(get_db)):
    org_in = payload.organization or {}
    owner_in = payload.owner or {}
    branch_in = payload.branch or {}
    org_name = org_in.get("name") or payload.org_name
    owner_name = owner_in.get("name") or payload.name
    email = (owner_in.get("email") or payload.email or "").lower()
    password = owner_in.get("password") or payload.password
    if not (org_name and owner_name and email and password):
        raise ApiError(422, "organization.name, owner.name, owner.email and owner.password are required")
    if len(password) < 8:
        raise ApiError(422, "Password must be at least 8 characters")
    if db.query(User).filter_by(email=email).first():
        raise ApiError(409, "Email already registered")
    slug, base, i = slugify(org_name), slugify(org_name), 2
    while db.query(Organization).filter_by(slug=slug).first():
        slug = f"{base}-{i}"; i += 1
    plan_code = payload.plan_code or org_in.get("plan_code") or "starter"
    org = Organization(name=org_name, slug=slug, email=org_in.get("email", email),
                       phone=org_in.get("phone"), gstin=org_in.get("gstin"),
                       address=org_in.get("address"), city=org_in.get("city") or branch_in.get("city"),
                       state=org_in.get("state"), status="trial", plan_code=plan_code,
                       settings=org_in.get("settings") or {})
    db.add(org); db.flush()
    branch = Branch(org_id=org.id, name=branch_in.get("name") or f"{org_name} — Main",
                    code=branch_in.get("code") or f"{slug}-main",
                    address=branch_in.get("address"), city=branch_in.get("city"),
                    phone=branch_in.get("phone"), gstin=branch_in.get("gstin") or org_in.get("gstin"),
                    settings=branch_in.get("settings") or {})
    if db.query(Branch).filter_by(code=branch.code).first():
        branch.code = f"{branch.code}-{org.id[:6]}"
    db.add(branch); db.flush()
    user = User(org_id=org.id, name=owner_name, email=email, password_hash=hash_password(password),
                role="owner", branch_ids=[], phone=owner_in.get("phone"))
    db.add(user); db.flush()
    audit(db, user, "auth.register", "organization", org.id, org_id=org.id)
    db.commit()
    return {"access_token": create_token(user.id, org.id, user.role), "token_type": "bearer",
            "user": user_out(user, org), "branch": serialize(branch)}


@router.post("/auth/login")
def login(payload: LoginPayload, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise ApiError(401, "Invalid email or password")
    if not user.is_active:
        raise ApiError(403, "Account is inactive")
    org = db.get(Organization, user.org_id) if user.org_id else None
    if org and org.status == "suspended" and user.role != "super_admin":
        raise ApiError(403, "Organization is suspended. Contact support.")
    audit(db, user, "auth.login", org_id=user.org_id); db.commit()
    branches = [serialize(b) for b in db.query(Branch).filter_by(org_id=user.org_id).all()] if user.org_id else []
    return {"access_token": create_token(user.id, user.org_id, user.role), "token_type": "bearer",
            "user": user_out(user, org), "branches": branches}


@router.get("/auth/me")
def me(ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    org = db.get(Organization, ctx.org_id) if ctx.org_id else None
    branches = [serialize(b) for b in db.query(Branch).filter_by(org_id=ctx.org_id).all()] if ctx.org_id else []
    return {"user": user_out(ctx.user, org), "branches": branches, "view_as": ctx.view_as}


def _send_reset_email(email: str, token: str):
    # Background hook: wire SMTP/Resend via env. Never log the token in prod.
    import logging; logging.getLogger("easybillz").info("Password reset requested for %s (email provider placeholder)", email)


@router.post("/auth/forgot-password")
def forgot(payload: ForgotPayload, background: BackgroundTasks, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=payload.email.lower()).first()
    result = {"detail": "If that email exists, a reset link has been sent."}
    if user:
        token = create_token(user.id, user.org_id, user.role, minutes=60, purpose="password_reset")
        background.add_task(_send_reset_email, user.email, token)
        if get_settings().expose_reset_token:
            result["reset_token"] = token  # dev/test only, env-gated
    return result


@router.post("/auth/reset-password")
def reset(payload: ResetPayload, db: Session = Depends(get_db)):
    try:
        data = decode_token(payload.token)
    except Exception:
        raise ApiError(400, "Invalid or expired reset token")
    if data.get("purpose") != "password_reset":
        raise ApiError(400, "Invalid reset token")
    if len(payload.new_password) < 8:
        raise ApiError(422, "Password must be at least 8 characters")
    user = db.get(User, data["sub"])
    if not user:
        raise ApiError(404, "User not found")
    user.password_hash = hash_password(payload.new_password)
    audit(db, user, "auth.reset_password", org_id=user.org_id); db.commit()
    return {"detail": "Password updated"}


@router.post("/auth/change-password")
def change(payload: ChangePasswordPayload, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, ctx.user.password_hash):
        raise ApiError(400, "Current password is incorrect")
    if len(payload.new_password) < 8:
        raise ApiError(422, "Password must be at least 8 characters")
    ctx.user.password_hash = hash_password(payload.new_password)
    audit(db, ctx, "auth.change_password"); db.commit()
    return {"detail": "Password updated"}
