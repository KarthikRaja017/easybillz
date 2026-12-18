import json

from fastapi import APIRouter, Depends, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..schemas.common import AiAsk
from ..core.deps import get_ctx, Ctx, validate_branch
from ..core.errors import ApiError
from ..services.ai import chat, chat_stream, prepare_chat, status
from ..services.audit import audit

router = APIRouter(tags=["ai"])


def _authorize(payload: AiAsk, ctx: Ctx, db: Session):
    ctx.require("ai", "read")
    org_id = ctx.require_tenant()
    if payload.branch_id:
        validate_branch(db, ctx, payload.branch_id)
    return org_id


def _audit(db, ctx, payload, intent, engine, export=False):
    audit(db, ctx, "ai.query", "ai", None,
          {"question": payload.question, "intent": intent,
           "engine": engine, "export": export})
    db.commit()


def _run(payload: AiAsk, ctx: Ctx, db: Session, force_export=False):
    org_id = _authorize(payload, ctx, db)
    result = chat(db, org_id, payload.question, branch_id=payload.branch_id,
                  history=payload.history, context=payload.context,
                  role=ctx.role, user_branch_ids=ctx.user.branch_ids or [],
                  force_export=force_export)
    _audit(db, ctx, payload, result["intent"], result["engine"], force_export)
    return result


@router.post("/ai/chat")
def ai_chat(payload: AiAsk, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    return _run(payload, ctx, db)


@router.post("/ai/chat/stream")
def ai_chat_stream(payload: AiAsk, ctx: Ctx = Depends(get_ctx),
                   db: Session = Depends(get_db)):
    """Server-Sent Events version of /ai/chat.

    Events: `meta` {engine, label, llm_configured}, `token` {text} chunks
    of the answer, `report` {report, follow_ups, context, intent, csv,
    answer, data, chart}, `done` {}, and `error` {message} on failure.
    Permissions, branch validation and audit logging match /ai/chat;
    validation runs before the stream starts so failures are HTTP errors.
    """
    org_id = _authorize(payload, ctx, db)
    prepared = prepare_chat(db, org_id, payload.question,
                            branch_id=payload.branch_id,
                            history=payload.history, context=payload.context,
                            role=ctx.role,
                            user_branch_ids=ctx.user.branch_ids or [])

    def events():
        meta = report = None
        try:
            for event, data in chat_stream(
                    db, org_id, payload.question,
                    branch_id=payload.branch_id, history=payload.history,
                    context=payload.context, role=ctx.role,
                    user_branch_ids=ctx.user.branch_ids or [],
                    prepared=prepared):
                if event == "meta":
                    meta = data
                elif event == "report":
                    report = data
                yield f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"
        finally:
            # audit exactly once, with the intent/engine that answered
            # (best known values if the stream ended early)
            intent = report["intent"] if report else prepared["intent"]
            engine = meta["engine"] if meta else "rule-based"
            _audit(db, ctx, payload, intent, engine)

    return StreamingResponse(
        events(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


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
    if not csv_file:
        raise ApiError(400, "That answer has no table to export — "
                            "ask for a report first.")
    return Response(content=csv_file["content"], media_type="text/csv",
                    headers={"Content-Disposition":
                             f'attachment; filename="{csv_file["filename"]}"'})


@router.get("/ai/status")
def ai_status(ctx: Ctx = Depends(get_ctx)):
    ctx.require("ai", "read")
    ctx.require_tenant()
    return status(ctx.role)
