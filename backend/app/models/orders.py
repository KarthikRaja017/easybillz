from sqlalchemy import String, Boolean, JSON, Text, Integer, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from ..db.session import Base
from .base import TenantMixin, money_col


class Order(Base, TenantMixin):
    __tablename__ = "orders"
    order_number: Mapped[str] = mapped_column(String(40), index=True)
    order_type: Mapped[str] = mapped_column(String(20), default="dine_in")  # dine_in|takeaway|delivery|qr
    status: Mapped[str] = mapped_column(String(30), default="pending", index=True)
    table_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    customer_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    customer_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    customer_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    items: Mapped[list] = mapped_column(JSON, default=list)  # priced line snapshots
    subtotal = money_col()
    discount_amount = money_col()
    discount_percent = money_col()
    coupon_code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    taxable_amount = money_col()
    gst_amount = money_col()
    cgst_amount = money_col()
    sgst_amount = money_col()
    round_off = money_col()
    total = money_col()
    paid_amount = money_col()
    refunded_amount = money_col()
    payment_status: Mapped[str] = mapped_column(String(30), default="unpaid")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="pos")
    inventory_deducted: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)


class Payment(Base, TenantMixin):
    __tablename__ = "payments"
    order_id: Mapped[str] = mapped_column(String(36), ForeignKey("orders.id"), index=True)
    amount = money_col()  # negative for refunds
    method: Mapped[str] = mapped_column(String(20), default="cash")  # cash|card|upi
    kind: Mapped[str] = mapped_column(String(20), default="payment")  # payment|refund
    reference: Mapped[str | None] = mapped_column(String(200), nullable=True)
    cash_session_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class KitchenStation(Base, TenantMixin):
    __tablename__ = "kitchen_stations"
    name: Mapped[str] = mapped_column(String(150))
    code: Mapped[str] = mapped_column(String(50))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class KitchenTicket(Base, TenantMixin):
    __tablename__ = "kitchen_tickets"
    order_id: Mapped[str] = mapped_column(String(36), ForeignKey("orders.id"), index=True)
    order_number: Mapped[str] = mapped_column(String(40))
    station_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    station_name: Mapped[str] = mapped_column(String(150), default="Main Kitchen")
    status: Mapped[str] = mapped_column(String(30), default="pending", index=True)  # pending|preparing|ready|served|cancelled
    items: Mapped[list] = mapped_column(JSON, default=list)
    priority: Mapped[str] = mapped_column(String(20), default="normal")


class CashSession(Base, TenantMixin):
    __tablename__ = "cash_sessions"
    opened_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    opening_amount = money_col()
    closing_amount = money_col()
    expected_amount = money_col()
    difference = money_col()
    status: Mapped[str] = mapped_column(String(20), default="open")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    closed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
