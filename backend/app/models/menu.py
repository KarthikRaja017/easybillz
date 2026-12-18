from sqlalchemy import String, Boolean, JSON, Text, Integer, Numeric, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from ..db.session import Base
from .base import TenantMixin, money_col


class Category(Base, TenantMixin):
    __tablename__ = "menu_categories"
    name: Mapped[str] = mapped_column(String(150))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    station_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class Product(Base, TenantMixin):
    __tablename__ = "menu_products"
    category_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("menu_categories.id"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    price = money_col()
    cost_price = money_col()
    gst_rate = mapped_column(Numeric(6, 2), default=5)
    is_veg: Mapped[bool] = mapped_column(Boolean, default=True)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    station_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    variants: Mapped[list] = mapped_column(JSON, default=list)  # [{id,name,price}]
    addons: Mapped[list] = mapped_column(JSON, default=list)    # [{id,name,price}]


class BranchOverride(Base, TenantMixin):
    __tablename__ = "menu_branch_overrides"
    product_id: Mapped[str] = mapped_column(String(36), ForeignKey("menu_products.id"), index=True)
    price = mapped_column(Numeric(14, 2), nullable=True)
    is_available: Mapped[bool | None] = mapped_column(Boolean, nullable=True)


class RestaurantTable(Base, TenantMixin):
    __tablename__ = "restaurant_tables"
    name: Mapped[str] = mapped_column(String(100))
    code: Mapped[str] = mapped_column(String(50), index=True)
    capacity: Mapped[int] = mapped_column(Integer, default=4)
    status: Mapped[str] = mapped_column(String(30), default="available")  # available|occupied|reserved|cleaning
    zone: Mapped[str | None] = mapped_column(String(100), nullable=True)
