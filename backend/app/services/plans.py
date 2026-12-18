from decimal import Decimal
from ..models import Plan, FeatureFlag

DEFAULT_PLANS = [
    {"code": "starter", "name": "Starter", "monthly_price": Decimal("999"),
     "features": ["1 branch", "POS billing", "Menu & tables", "Basic reports"],
     "limits": {"branches": 1, "users": 5}},
    {"code": "growth", "name": "Growth", "monthly_price": Decimal("1999"),
     "features": ["3 branches", "Kitchen KDS", "Inventory & purchases", "QR ordering", "AI assistant"],
     "limits": {"branches": 3, "users": 20}},
    {"code": "pro", "name": "Pro", "monthly_price": Decimal("3499"),
     "features": ["Unlimited branches", "All modules", "Advanced reports", "Priority support"],
     "limits": {"branches": -1, "users": -1}},
]
DEFAULT_FLAGS = [
    ("qr_ordering", True, "Public QR menu & ordering"),
    ("ai_assistant", True, "Rule-based AI assistant"),
    ("online_payments", False, "Online payment gateway (config-gated)"),
]


def ensure_plans(db):
    for p in DEFAULT_PLANS:
        if not db.query(Plan).filter_by(code=p["code"]).first():
            db.add(Plan(**p, annual_price=p["monthly_price"] * 10))
    for key, enabled, desc in DEFAULT_FLAGS:
        if not db.query(FeatureFlag).filter_by(key=key).first():
            db.add(FeatureFlag(key=key, enabled=enabled, description=desc))
    db.commit()
