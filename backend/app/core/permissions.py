"""Server-side permission matrix. super_admin/owner implicitly allowed in tenant scope
(super_admin only via view-as for tenant data)."""
ROLES = ["super_admin", "owner", "manager", "cashier", "kitchen", "waiter"]

# domain -> action -> roles (excluding super_admin/owner, added automatically)
MATRIX = {
    "org":        {"read": {"manager"}, "write": set()},
    "branches":   {"read": {"manager", "cashier", "kitchen", "waiter"}, "write": {"manager"}},
    "dashboard":  {"read": {"manager", "cashier"}},
    "menu":       {"read": {"manager", "cashier", "kitchen", "waiter"}, "write": {"manager"}},
    "tables":     {"read": {"manager", "cashier", "waiter"}, "write": {"manager", "cashier"}},
    "orders":     {"read": {"manager", "cashier", "waiter", "kitchen"}, "write": {"manager", "cashier", "waiter"}},
    "payments":   {"read": {"manager", "cashier"}, "write": {"manager", "cashier"}},
    "cash":       {"read": {"manager", "cashier"}, "write": {"manager", "cashier"}},
    "kitchen":    {"read": {"manager", "kitchen", "waiter"}, "write": {"manager", "kitchen"}},
    "inventory":  {"read": {"manager", "kitchen"}, "write": {"manager"}},
    "purchases":  {"read": {"manager"}, "write": {"manager"}},
    "expenses":   {"read": {"manager"}, "write": {"manager"}, "approve": {"manager"}},
    "employees":  {"read": {"manager"}, "write": {"manager"}},
    "attendance": {"read": {"manager", "cashier", "kitchen", "waiter"}, "write": {"manager", "cashier", "kitchen", "waiter"}},
    "customers":  {"read": {"manager", "cashier", "waiter"}, "write": {"manager", "cashier"}},
    "coupons":    {"read": {"manager", "cashier"}, "write": {"manager"}},
    "feedback":   {"read": {"manager"}, "write": {"manager", "cashier", "waiter"}},
    "reports":    {"read": {"manager"}},
    "ai":         {"read": {"manager", "cashier", "kitchen", "waiter"}},  # intents restricted per role in services/ai.py
    "audit":      {"read": {"manager"}},
    "subscription": {"read": {"manager"}, "write": set()},
}


def allowed(role: str, domain: str, action: str = "read") -> bool:
    if role in ("super_admin", "owner"):
        return True
    return role in MATRIX.get(domain, {}).get(action, set())
