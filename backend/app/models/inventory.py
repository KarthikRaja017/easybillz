from sqlalchemy import String, Boolean, JSON, Text, Numeric, ForeignKey, Date
from sqlalchemy.orm import Mapped, mapped_column
from ..db.session import Base
from .base import TenantMixin, money_col


class Ingredient(Base, TenantMixin):
    __tablename__ = "ingredients"
    name: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(20), default="kg")
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    cost_per_unit = money_col()
    reorder_level = mapped_column(Numeric(14, 3), default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Stock(Base, TenantMixin):
    __tablename__ = "stock"
    ingredient_id: Mapped[str] = mapped_column(String(36), ForeignKey("ingredients.id"), index=True)
    quantity = mapped_column(Numeric(14, 3), default=0)


class StockBatch(Base, TenantMixin):
    __tablename__ = "stock_batches"
    ingredient_id: Mapped[str] = mapped_column(String(36), ForeignKey("ingredients.id"), index=True)
    batch_code: Mapped[str] = mapped_column(String(100))
    quantity = mapped_column(Numeric(14, 3), default=0)
    cost_per_unit = money_col()
    expiry_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    supplier_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class Wastage(Base, TenantMixin):
    __tablename__ = "wastage"
    ingredient_id: Mapped[str] = mapped_column(String(36), ForeignKey("ingredients.id"), index=True)
    quantity = mapped_column(Numeric(14, 3), default=0)
    reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    cost = money_col()


class StockTransfer(Base, TenantMixin):
    __tablename__ = "stock_transfers"
    ingredient_id: Mapped[str] = mapped_column(String(36), ForeignKey("ingredients.id"), index=True)
    from_branch_id: Mapped[str] = mapped_column(String(36))
    to_branch_id: Mapped[str] = mapped_column(String(36))
    quantity = mapped_column(Numeric(14, 3), default=0)
    status: Mapped[str] = mapped_column(String(30), default="completed")


class Recipe(Base, TenantMixin):
    __tablename__ = "recipes"
    product_id: Mapped[str] = mapped_column(String(36), ForeignKey("menu_products.id"), index=True)
    name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    lines: Mapped[list] = mapped_column(JSON, default=list)  # [{ingredient_id, quantity, unit}]
    yield_quantity = mapped_column(Numeric(14, 3), default=1)
