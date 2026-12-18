import uuid
from datetime import datetime, timezone
from decimal import Decimal
from sqlalchemy import String, DateTime, Numeric, JSON, Boolean, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from ..db.session import Base


def uid():
    return str(uuid.uuid4())


def now():
    return datetime.now(timezone.utc)


class IdMixin:
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class TenantMixin(IdMixin):
    org_id: Mapped[str] = mapped_column(String(36), ForeignKey("organizations.id"), index=True)
    branch_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)


def money_col(default="0"):
    return mapped_column(Numeric(14, 2), default=Decimal(default))


def serialize(obj, exclude=()):
    if obj is None:
        return None
    out = {}
    for c in obj.__table__.columns:
        if c.name in exclude:
            continue
        v = getattr(obj, c.name)
        if isinstance(v, Decimal):
            v = float(v)
        elif isinstance(v, datetime):
            v = v.isoformat()
        out[c.name] = v
    return out


def paginate(items, page=1, page_size=50):
    page, page_size = max(1, page), min(200, max(1, page_size))
    total = len(items)
    return {"items": items[(page - 1) * page_size: page * page_size],
            "total": total, "page": page, "page_size": page_size}
