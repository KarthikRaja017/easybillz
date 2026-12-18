from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..core.deps import get_ctx, Ctx, validate_branch
from ..services.analytics import dashboard_summary

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary")
def summary(branch_id: str | None = None, range: str = "30d",
            ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("dashboard", "read")
    if branch_id:
        validate_branch(db, ctx, branch_id)
    return dashboard_summary(db, ctx.require_tenant(), branch_id, range)
