from typing import Any, Optional
from pydantic import BaseModel, Field


class RegisterPayload(BaseModel):
    organization: dict[str, Any] = Field(default_factory=dict)
    owner: dict[str, Any] = Field(default_factory=dict)
    branch: dict[str, Any] = Field(default_factory=dict)
    # flat alternatives
    org_name: Optional[str] = None
    name: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    plan_code: Optional[str] = "starter"


class LoginPayload(BaseModel):
    email: str
    password: str


class ForgotPayload(BaseModel):
    email: str


class ResetPayload(BaseModel):
    token: str
    new_password: str


class ChangePasswordPayload(BaseModel):
    current_password: str
    new_password: str


class OrderItemIn(BaseModel):
    product_id: str
    quantity: float = 1
    variant_id: Optional[str] = None
    variant_name: Optional[str] = None
    addons: list[dict[str, Any]] = Field(default_factory=list)
    notes: Optional[str] = None


class OrderCreate(BaseModel):
    branch_id: Optional[str] = None
    order_type: str = "dine_in"
    table_id: Optional[str] = None
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    items: list[OrderItemIn]
    discount_percent: float = 0
    discount_amount: float = 0
    coupon_code: Optional[str] = None
    notes: Optional[str] = None


class PaymentIn(BaseModel):
    amount: float
    method: str = "cash"
    reference: Optional[str] = None
    cash_session_id: Optional[str] = None


class RefundIn(BaseModel):
    amount: float
    method: str = "cash"
    reason: Optional[str] = None


class StatusIn(BaseModel):
    status: str


class AiAsk(BaseModel):
    question: str
    branch_id: Optional[str] = None
    history: Optional[list[dict[str, Any]]] = None
    context: Optional[dict[str, Any]] = None


AiChat = AiAsk
