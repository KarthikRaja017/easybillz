from sqlalchemy import String, Boolean, JSON, Text
from sqlalchemy.orm import Mapped, mapped_column
from ..db.session import Base
from .base import TenantMixin, money_col


class Supplier(Base, TenantMixin):
    __tablename__ = "suppliers"
    name: Mapped[str] = mapped_column(String(200))
    contact_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(20), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    price_list: Mapped[list] = mapped_column(JSON, default=list)  # [{ingredient_id, price}]


class PurchaseOrder(Base, TenantMixin):
    __tablename__ = "purchase_orders"
    po_number: Mapped[str] = mapped_column(String(40), index=True)
    supplier_id: Mapped[str] = mapped_column(String(36), index=True)
    status: Mapped[str] = mapped_column(String(30), default="draft")  # draft|sent|partially_received|received|cancelled
    items: Mapped[list] = mapped_column(JSON, default=list)  # [{ingredient_id,name,quantity,unit_price}]
    subtotal = money_col(); gst_amount = money_col(); total = money_col()
    expected_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class GRN(Base, TenantMixin):
    __tablename__ = "grns"
    grn_number: Mapped[str] = mapped_column(String(40), index=True)
    purchase_order_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    supplier_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    items: Mapped[list] = mapped_column(JSON, default=list)
    total = money_col()
    status: Mapped[str] = mapped_column(String(30), default="received")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class PurchaseInvoice(Base, TenantMixin):
    __tablename__ = "purchase_invoices"
    invoice_number: Mapped[str] = mapped_column(String(60))
    supplier_id: Mapped[str] = mapped_column(String(36), index=True)
    grn_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    subtotal = money_col(); gst_amount = money_col(); total = money_col(); paid_amount = money_col()
    status: Mapped[str] = mapped_column(String(30), default="unpaid")
    due_date: Mapped[str | None] = mapped_column(String(20), nullable=True)


class SupplierPayment(Base, TenantMixin):
    __tablename__ = "supplier_payments"
    supplier_id: Mapped[str] = mapped_column(String(36), index=True)
    purchase_invoice_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    amount = money_col()
    method: Mapped[str] = mapped_column(String(30), default="bank_transfer")
    reference: Mapped[str | None] = mapped_column(String(200), nullable=True)


class PurchaseReturn(Base, TenantMixin):
    __tablename__ = "purchase_returns"
    supplier_id: Mapped[str] = mapped_column(String(36), index=True)
    grn_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    items: Mapped[list] = mapped_column(JSON, default=list)
    total = money_col()
    reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="completed")
