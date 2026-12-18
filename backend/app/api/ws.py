from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from ..db.session import SessionLocal
from ..models import User
from ..core.security import decode_token
from ..ws.manager import manager

router = APIRouter(tags=["websocket"])


async def _handle(ws: WebSocket, channel: str, token: str | None):
    if not token:
        await ws.close(code=4401); return
    try:
        payload = decode_token(token)
    except Exception:
        await ws.close(code=4401); return
    db = SessionLocal()
    try:
        user = db.get(User, payload.get("sub"))
    finally:
        db.close()
    if not user or not user.is_active:
        await ws.close(code=4401); return
    org_id = user.org_id or "platform"
    room = f"{channel}:{org_id}"
    await manager.connect(room, ws)
    try:
        await ws.send_json({"event": "connected", "channel": channel, "org_id": org_id})
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_json({"event": "pong"})
    except WebSocketDisconnect:
        manager.disconnect(room, ws)


@router.websocket("/ws/kitchen")
async def ws_kitchen(ws: WebSocket, token: str | None = Query(default=None)):
    await _handle(ws, "kitchen", token)


@router.websocket("/ws/orders")
async def ws_orders(ws: WebSocket, token: str | None = Query(default=None)):
    await _handle(ws, "orders", token)
