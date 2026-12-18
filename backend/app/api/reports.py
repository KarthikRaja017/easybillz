from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..core.deps import get_ctx, Ctx, validate_branch
from ..core.errors import ApiError
from ..services.reports import build_report, to_csv

router = APIRouter(tags=["reports"])
REPORTS = ["daily-sales", "monthly-sales", "gst", "item-sales", "category-sales",
           "pnl", "expenses", "inventory", "purchases", "employees", "branches"]


@router.get("/reports/{name}")
def report(name: str, branch_id: str | None = None, range: str = "30d", format: str = "json",
           date_from: str | None = None, date_to: str | None = None,
           from_date: str | None = None, to_date: str | None = None,
           ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("reports", "read")
    if name not in REPORTS:
        raise ApiError(404, f"Unknown report. Available: {', '.join(REPORTS)}")
    if branch_id:
        validate_branch(db, ctx, branch_id)
    rows = build_report(db, ctx.require_tenant(), name, branch_id, range)
    lo, hi = date_from or from_date, date_to or to_date
    if rows and (lo or hi):
        def _key(r):
            return str(r.get("period") or r.get("date") or "")
        if any(_key(r) for r in rows):
            rows = [r for r in rows if (not lo or _key(r) >= lo) and (not hi or _key(r) <= hi)]
    if format == "csv":
        return PlainTextResponse(to_csv(rows), media_type="text/csv",
                                 headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})
    return {"report": name, "range": range, "rows": rows, "total": len(rows)}
