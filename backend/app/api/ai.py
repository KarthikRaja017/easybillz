from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..schemas.common import AiAsk
from ..core.deps import get_ctx, Ctx, validate_branch
from ..services.ai import chat, status
from ..services.audit import audit

router = APIRouter(tags=["ai"])


def _run(payload: AiAsk, ctx: Ctx, db: Session, force_export=False):
    ctx.require("ai", "read")
    org_id = ctx.require_tenant()
    if payload.branch_id:
        validate_branch(db, ctx, payload.branch_id)
    result = chat(db, org_id, payload.question, branch_id=payload.branch_id,
                  history=payload.history, context=payload.context,
                  role=ctx.role, user_branch_ids=ctx.user.branch_ids or [],
                  force_export=force_export)
    audit(db, ctx, "ai.query", "ai", None,
          {"question": payload.question, "intent": result["intent"],
           "engine": result["engine"], "export": force_export})
    db.commit()
    return result


@router.post("/ai/chat")
def ai_chat(payload: AiAsk, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    return _run(payload, ctx, db)


@router.post("/ai/ask")
def ai_ask(payload: AiAsk, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    """Back-compat alias of /ai/chat (same body and response)."""
    return _run(payload, ctx, db)


@router.post("/ai/export")
def ai_export(payload: AiAsk, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    """Re-runs the query server-side and returns its table as CSV.
    Client-supplied numbers are never trusted."""
    result = _run(payload, ctx, db, force_export=True)
    csv_file = result["csv"]
    return Response(content=csv_file["content"], media_type="text/csv",
                    headers={"Content-Disposition":
                             f'attachment; filename="{csv_file["filename"]}"'})


@router.get("/ai/status")
def ai_status(ctx: Ctx = Depends(get_ctx)):
    ctx.require("ai", "read")
    ctx.require_tenant()
    return status(ctx.role)
