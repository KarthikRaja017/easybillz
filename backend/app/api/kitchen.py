from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import KitchenTicket, KitchenStation
from ..models.base import serialize, paginate
from ..schemas.common import StatusIn
from ..core.deps import get_ctx, Ctx, get_scoped, list_response, create_scoped, update_scoped, delete_scoped, validate_branch
from ..core.errors import ApiError
from ..ws.manager import manager

router = APIRouter(tags=["kitchen"])


@router.get("/kitchen/tickets")
def list_tickets(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                 status: str | None = None, station_id: str | None = None,
                 ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("kitchen", "read")
    return list_response(db, KitchenTicket, ctx, page, page_size, branch_id,
                         {"status": status, "station_id": station_id})


@router.patch("/kitchen/tickets/{tid}/status")
def patch_ticket(tid: str, payload: StatusIn, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("kitchen", "write")
    if payload.status not in ("pending", "preparing", "ready", "served", "cancelled"):
        raise ApiError(422, "Invalid ticket status")
    ticket = get_scoped(db, KitchenTicket, ctx, tid)
    ticket.status = payload.status
    db.commit(); db.refresh(ticket)
    manager.broadcast_sync(ctx.org_id, "kot.status", {"ticket": serialize(ticket)})
    return serialize(ticket)


@router.get("/kitchen/stations")
def list_stations(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                  ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("kitchen", "read")
    return list_response(db, KitchenStation, ctx, page, page_size, branch_id)


@router.post("/kitchen/stations", status_code=201)
def create_station(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("kitchen", "write")
    if not data.get("name"):
        raise ApiError(422, "Station name required")
    data.setdefault("code", data["name"].replace(" ", "-").lower())
    return create_scoped(db, KitchenStation, ctx, data, "kitchen")


@router.patch("/kitchen/stations/{sid}")
def patch_station(sid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("kitchen", "write")
    return update_scoped(db, KitchenStation, ctx, sid, data)


@router.delete("/kitchen/stations/{sid}")
def delete_station(sid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("kitchen", "write")
    return delete_scoped(db, KitchenStation, ctx, sid)
