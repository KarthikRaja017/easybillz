"""Expenses + P&L, employees/attendance/shifts/audit."""
from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Expense, ExpenseCategory, Employee, Attendance, Shift, AuditLog, Order
from ..models.base import serialize
from ..core.deps import get_ctx, Ctx, get_scoped, list_response, update_scoped
from ..core.errors import ApiError
from ..services.analytics import since, D
from ..services.audit import audit
from .inventory import crud

router = APIRouter(tags=["finance-hr"])
crud(router, "/expense-categories", ExpenseCategory, "expenses", ("name",))
crud(router, "/employees", Employee, "employees", ("name",))
def _employee_names(db, ctx, rows, branch_id=None):
    names = {e.id: e.name for e in db.query(Employee).filter_by(org_id=ctx.org_id).all()}
    for r in rows:
        r["employee_name"] = names.get(r.get("employee_id"))


crud(router, "/attendance", Attendance, "attendance", ("employee_id", "date"), enrich=_employee_names)
crud(router, "/shifts", Shift, "employees", ("employee_id", "date"), enrich=_employee_names)


@router.get("/expenses/pnl")
def pnl(branch_id: str | None = None, range: str = "30d",
        ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("expenses", "read")
    start = since(range)
    oq = db.query(Order).filter(Order.org_id == ctx.require_tenant(), Order.created_at >= start,
                                Order.status != "cancelled")
    eq = db.query(Expense).filter(Expense.org_id == ctx.org_id, Expense.created_at >= start,
                                  Expense.status == "approved")
    if branch_id:
        oq = oq.filter(Order.branch_id == branch_id); eq = eq.filter(Expense.branch_id == branch_id)
    orders, expenses = oq.all(), eq.all()
    revenue = sum(D(o.total) for o in orders)
    food_cost = sum(D(l.get("cost_price", 0)) * D(l.get("quantity", 1)) for o in orders for l in (o.items or []))
    by_cat = {}
    for e in expenses:
        key = e.category_name or "Uncategorised"
        by_cat[key] = by_cat.get(key, Decimal(0)) + D(e.amount)
    exp_total = sum(by_cat.values())
    return {"range": range, "revenue": float(revenue), "food_cost": float(food_cost),
            "gross_profit": float(revenue - food_cost), "expenses": float(exp_total),
            "expenses_by_category": {k: float(v) for k, v in by_cat.items()},
            "net_profit": float(revenue - food_cost - exp_total),
            "orders": len(orders)}


@router.get("/expenses")
def list_expenses(page: int = 1, page_size: int = 100, branch_id: str | None = None, status: str | None = None,
                  ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("expenses", "read")
    return list_response(db, Expense, ctx, page, page_size, branch_id, {"status": status})


@router.post("/expenses", status_code=201)
def create_expense(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("expenses", "write")
    if not data.get("title") or data.get("amount") is None:
        raise ApiError(422, "title and amount required")
    if data.get("category_id") and not data.get("category_name"):
        cat = get_scoped(db, ExpenseCategory, ctx, data["category_id"])
        data["category_name"] = cat.name
    from ..core.deps import create_scoped
    return create_scoped(db, Expense, ctx, data, "expenses")


@router.patch("/expenses/{oid}")
def patch_expense(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("expenses", "write")
    return update_scoped(db, Expense, ctx, oid, data)


@router.delete("/expenses/{oid}")
def delete_expense(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("expenses", "write")
    from ..core.deps import delete_scoped
    return delete_scoped(db, Expense, ctx, oid)


@router.post("/expenses/{oid}/approve")
def approve_expense(oid: str, data: dict | None = None, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("expenses", "approve")
    expense = get_scoped(db, Expense, ctx, oid)
    expense.status = (data or {}).get("status", "approved")
    if expense.status not in ("approved", "rejected"):
        raise ApiError(422, "status must be approved or rejected")
    expense.approved_by = ctx.id
    audit(db, ctx, "expense.approve", "expense", oid, {"status": expense.status})
    db.commit(); db.refresh(expense)
    return serialize(expense)


@router.get("/audit-logs")
def audit_logs(page: int = 1, page_size: int = 100, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("audit", "read")
    from ..models.base import paginate
    rows = db.query(AuditLog).filter_by(org_id=ctx.require_tenant()).order_by(AuditLog.created_at.desc()).all()
    return paginate([serialize(r) for r in rows], page, page_size)
