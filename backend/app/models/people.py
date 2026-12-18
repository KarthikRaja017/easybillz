from sqlalchemy import String, Boolean, JSON, Text, Integer
from sqlalchemy.orm import Mapped, mapped_column
from ..db.session import Base
from .base import TenantMixin, money_col


class ExpenseCategory(Base, TenantMixin):
    __tablename__ = "expense_categories"
    name: Mapped[str] = mapped_column(String(150))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Expense(Base, TenantMixin):
    __tablename__ = "expenses"
    category_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    category_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    title: Mapped[str] = mapped_column(String(300))
    amount = money_col()
    expense_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    payment_method: Mapped[str] = mapped_column(String(30), default="cash")
    status: Mapped[str] = mapped_column(String(30), default="pending")  # pending|approved|rejected
    approved_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class Employee(Base, TenantMixin):
    __tablename__ = "employees"
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    role: Mapped[str] = mapped_column(String(50), default="waiter")
    salary = money_col()
    joining_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Attendance(Base, TenantMixin):
    __tablename__ = "attendance"
    employee_id: Mapped[str] = mapped_column(String(36), index=True)
    date: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="present")
    check_in: Mapped[str | None] = mapped_column(String(40), nullable=True)
    check_out: Mapped[str | None] = mapped_column(String(40), nullable=True)


class Shift(Base, TenantMixin):
    __tablename__ = "shifts"
    employee_id: Mapped[str] = mapped_column(String(36), index=True)
    date: Mapped[str] = mapped_column(String(20))
    start_time: Mapped[str] = mapped_column(String(10), default="09:00")
    end_time: Mapped[str] = mapped_column(String(10), default="17:00")
    role: Mapped[str | None] = mapped_column(String(50), nullable=True)


class Customer(Base, TenantMixin):
    __tablename__ = "customers"
    name: Mapped[str] = mapped_column(String(200))
    phone: Mapped[str | None] = mapped_column(String(30), index=True, nullable=True)
    email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    loyalty_points: Mapped[int] = mapped_column(Integer, default=0)
    total_spent = money_col()
    visit_count: Mapped[int] = mapped_column(Integer, default=0)
    tags: Mapped[list] = mapped_column(JSON, default=list)


class Coupon(Base, TenantMixin):
    __tablename__ = "coupons"
    code: Mapped[str] = mapped_column(String(50), index=True)
    discount_type: Mapped[str] = mapped_column(String(20), default="percent")  # percent|flat
    discount_value = money_col()
    min_order_amount = money_col()
    max_discount = money_col()
    valid_from: Mapped[str | None] = mapped_column(String(20), nullable=True)
    valid_until: Mapped[str | None] = mapped_column(String(20), nullable=True)
    usage_limit: Mapped[int] = mapped_column(Integer, default=0)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class LoyaltyTransaction(Base, TenantMixin):
    __tablename__ = "loyalty_transactions"
    customer_id: Mapped[str] = mapped_column(String(36), index=True)
    points: Mapped[int] = mapped_column(Integer, default=0)  # + earn / - redeem
    reason: Mapped[str | None] = mapped_column(String(300), nullable=True)


class Feedback(Base, TenantMixin):
    __tablename__ = "feedback"
    customer_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    order_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    rating: Mapped[int] = mapped_column(Integer, default=5)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
