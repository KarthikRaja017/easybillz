import asyncio, logging
from fastapi import WebSocket

log = logging.getLogger("easybillz.ws")


class ConnectionManager:
    def __init__(self):
        self.rooms: dict[str, set[WebSocket]] = {}

    async def connect(self, room: str, ws: WebSocket):
        await ws.accept()
        self.rooms.setdefault(room, set()).add(ws)

    def disconnect(self, room: str, ws: WebSocket):
        self.rooms.get(room, set()).discard(ws)

    async def broadcast(self, room: str, payload: dict):
        dead = []
        for ws in list(self.rooms.get(room, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(room, ws)

    def broadcast_sync(self, org_id: str, event: str, data: dict):
        """Fire-and-forget from sync endpoints when an event loop is running."""
        payload = {"event": event, "data": data}
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return
        for channel in ("kitchen", "orders"):
            loop.create_task(self.broadcast(f"{channel}:{org_id}", payload))


manager = ConnectionManager()
