from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..schemas.common import AiAsk
from ..core.deps import get_ctx, Ctx, validate_branch
from ..services.ai import ask

router = APIRouter(tags=["ai"])


@router.post("/ai/ask")
def ai_ask(payload: AiAsk, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("ai", "read")
    if payload.branch_id:
        validate_branch(db, ctx, payload.branch_id)
    return ask(db, ctx.require_tenant(), payload.question, payload.branch_id)
