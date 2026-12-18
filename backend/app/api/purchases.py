from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Supplier, PurchaseOrder, GRN, PurchaseInvoice, SupplierPayment, PurchaseReturn, Ingredient
from ..models.base import serialize
from ..core.deps import get_ctx, Ctx, get_scoped, list_response, create_scoped, update_scoped, delete_scoped, default_branch
from ..core.errors import ApiError
from ..services.inventory_svc import adjust_stock
from .inventory import crud

router = APIRouter(tags=["purchases"])
D = lambda x: Decimal(str(x or 0))


def totals(items, gst_rate=5):
    subtotal = sum(D(i.get("quantity", 0)) * D(i.get("unit_price", i.get("price", 0))) for i in items or [])
    gst = subtotal * D(gst_rate) / 100
    return subtotal, gst, subtotal + gst


@router.get("/suppliers/price-comparison")
def price_comparison(ingredient_id: str | None = None, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "read")
    rows = []
    for s in db.query(Supplier).filter_by(org_id=ctx.require_tenant()).all():
        for entry in s.price_list or []:
            if ingredient_id and entry.get("ingredient_id") != ingredient_id:
                continue
            ing = db.get(Ingredient, entry.get("ingredient_id"))
            rows.append({"supplier_id": s.id, "supplier_name": s.name,
                         "ingredient_id": entry.get("ingredient_id"),
                         "ingredient_name": ing.name if ing else entry.get("name"),
                         "price": float(D(entry.get("price", 0)))})
    rows.sort(key=lambda r: (str(r["ingredient_name"]), r["price"]))
    # mark cheapest per ingredient
    seen = set()
    for r in rows:
        r["is_cheapest"] = r["ingredient_id"] not in seen
        seen.add(r["ingredient_id"])
    return {"items": rows, "total": len(rows)}


def _supplier_names(db, ctx, rows, branch_id=None):
    names = {s.id: s.name for s in db.query(Supplier).filter_by(org_id=ctx.org_id).all()}
    for r in rows:
        r["supplier_name"] = names.get(r.get("supplier_id"))


def _supplier_balance(db, ctx, rows, branch_id=None):
    for r in rows:
        r["contact_person"] = r.get("contact_name")
        invoices = db.query(PurchaseInvoice).filter_by(org_id=ctx.org_id, supplier_id=r["id"]).all()
        r["balance_due"] = float(sum(D(i.total) - D(i.paid_amount) for i in invoices))


crud(router, "/suppliers", Supplier, "purchases", ("name",), enrich=_supplier_balance)
crud(router, "/supplier-payments", SupplierPayment, "purchases", ("supplier_id", "amount"),
     enrich=_supplier_names)


@router.get("/purchase-orders")
def list_pos(page: int = 1, page_size: int = 100, branch_id: str | None = None, status: str | None = None,
             ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "read")
    result = list_response(db, PurchaseOrder, ctx, page, page_size, branch_id, {"status": status})
    _supplier_names(db, ctx, result["items"])
    return result


@router.post("/purchase-orders", status_code=201)
def create_po(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    if not data.get("supplier_id"):
        raise ApiError(422, "supplier_id required")
    get_scoped(db, Supplier, ctx, data["supplier_id"])
    subtotal, gst, total = totals(data.get("items"), data.get("gst_rate", 5))
    data.update({"subtotal": float(subtotal), "gst_amount": float(gst), "total": float(total)})
    data.pop("gst_rate", None)
    count = db.query(PurchaseOrder).filter_by(org_id=ctx.org_id).count()
    data.setdefault("po_number", f"PO-{count + 1:04d}")
    return create_scoped(db, PurchaseOrder, ctx, data, "purchases")


@router.get("/purchase-orders/{oid}")
def get_po(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "read")
    return serialize(get_scoped(db, PurchaseOrder, ctx, oid))


@router.patch("/purchase-orders/{oid}")
def patch_po(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    if data.get("items") is not None:
        subtotal, gst, total = totals(data["items"], data.pop("gst_rate", 5))
        data.update({"subtotal": float(subtotal), "gst_amount": float(gst), "total": float(total)})
    return update_scoped(db, PurchaseOrder, ctx, oid, data)


@router.delete("/purchase-orders/{oid}")
def delete_po(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    return delete_scoped(db, PurchaseOrder, ctx, oid)


@router.get("/grn")
def list_grn(page: int = 1, page_size: int = 100, branch_id: str | None = None,
             ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "read")
    result = list_response(db, GRN, ctx, page, page_size, branch_id)
    _supplier_names(db, ctx, result["items"])
    return result


@router.post("/grn", status_code=201)
def create_grn(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    branch = default_branch(db, ctx, data.get("branch_id"))
    data["branch_id"] = branch.id
    items = data.get("items") or []
    if data.get("purchase_order_id"):
        po = get_scoped(db, PurchaseOrder, ctx, data["purchase_order_id"])
        if not items:
            items = po.items or []
            data["items"] = items
        data.setdefault("supplier_id", po.supplier_id)
        po.status = "received"
    _, _, total = totals(items, 0)
    if data.get("total") is None:
        data["total"] = float(D(data.get("total_amount", data.get("amount", total))))
    count = db.query(GRN).filter_by(org_id=ctx.org_id).count()
    data.setdefault("grn_number", f"GRN-{count + 1:04d}")
    result = create_scoped(db, GRN, ctx, data, "purchases")
    for item in items:
        if item.get("ingredient_id"):
            get_scoped(db, Ingredient, ctx, item["ingredient_id"])
            adjust_stock(db, ctx.org_id, branch.id, item["ingredient_id"], D(item.get("quantity", 0)))
    db.commit()
    return result


@router.patch("/grn/{oid}")
def patch_grn(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    return update_scoped(db, GRN, ctx, oid, data)


@router.delete("/grn/{oid}")
def delete_grn(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    return delete_scoped(db, GRN, ctx, oid)


crud(router, "/purchase-invoices", PurchaseInvoice, "purchases", ("invoice_number", "supplier_id"),
     enrich=_supplier_names)


@router.get("/purchase-returns")
def list_returns(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                 ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "read")
    result = list_response(db, PurchaseReturn, ctx, page, page_size, branch_id)
    _supplier_names(db, ctx, result["items"])
    return result


@router.post("/purchase-returns", status_code=201)
def create_return(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    if not data.get("supplier_id"):
        raise ApiError(422, "supplier_id required")
    get_scoped(db, Supplier, ctx, data["supplier_id"])
    branch = default_branch(db, ctx, data.get("branch_id"))
    data["branch_id"] = branch.id
    _, _, total = totals(data.get("items"), 0)
    if data.get("total") is None:
        data["total"] = float(D(data.get("total_amount", data.get("amount", total))))
    result = create_scoped(db, PurchaseReturn, ctx, data, "purchases")
    for item in data.get("items") or []:
        if item.get("ingredient_id"):
            adjust_stock(db, ctx.org_id, branch.id, item["ingredient_id"], -D(item.get("quantity", 0)))
    db.commit()
    return result


@router.patch("/purchase-returns/{oid}")
def patch_return(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    return update_scoped(db, PurchaseReturn, ctx, oid, data)


@router.delete("/purchase-returns/{oid}")
def delete_return(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("purchases", "write")
    return delete_scoped(db, PurchaseReturn, ctx, oid)
