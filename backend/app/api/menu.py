import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Category, Product, BranchOverride, RestaurantTable, Branch
from ..models.base import serialize
from ..core.deps import get_ctx, Ctx, list_response, create_scoped, update_scoped, delete_scoped, get_scoped, validate_branch
from ..core.errors import ApiError

router = APIRouter(tags=["menu"])


def _ensure_ids(data):
    for key in ("variants", "addons"):
        for entry in data.get(key) or []:
            entry.setdefault("id", str(uuid.uuid4())[:8])
    return data


@router.get("/menu/categories")
def list_categories(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                    ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "read")
    return list_response(db, Category, ctx, page, page_size, branch_id)


@router.post("/menu/categories", status_code=201)
def create_category(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    if not data.get("name"):
        raise ApiError(422, "Category name required")
    return create_scoped(db, Category, ctx, data, "menu")


@router.patch("/menu/categories/{cid}")
def patch_category(cid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    return update_scoped(db, Category, ctx, cid, data)


@router.delete("/menu/categories/{cid}")
def delete_category(cid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    return delete_scoped(db, Category, ctx, cid)


@router.get("/menu/products")
def list_products(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                  category_id: str | None = None, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "read")
    result = list_response(db, Product, ctx, page, page_size, None, {"category_id": category_id})
    cats = {c.id: c.name for c in db.query(Category).filter_by(org_id=ctx.org_id).all()}
    for item in result["items"]:
        item["category_name"] = cats.get(item.get("category_id"))
    if branch_id:
        validate_branch(db, ctx, branch_id)
        overrides = {o.product_id: o for o in db.query(BranchOverride).filter_by(org_id=ctx.org_id, branch_id=branch_id).all()}
        for item in result["items"]:
            o = overrides.get(item["id"])
            if o:
                if o.price is not None:
                    item["branch_price"] = float(o.price)
                if o.is_available is not None:
                    item["branch_is_available"] = o.is_available
    return result


@router.post("/menu/products", status_code=201)
def create_product(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    if not data.get("name") or data.get("price") is None:
        raise ApiError(422, "Product name and price required")
    return create_scoped(db, Product, ctx, _ensure_ids(data), "menu")


@router.get("/menu/products/{pid}")
def get_product(pid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "read")
    return serialize(get_scoped(db, Product, ctx, pid))


@router.patch("/menu/products/{pid}")
def patch_product(pid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    return update_scoped(db, Product, ctx, pid, _ensure_ids(data))


@router.delete("/menu/products/{pid}")
def delete_product(pid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    return delete_scoped(db, Product, ctx, pid)


@router.patch("/menu/products/{pid}/availability")
def toggle_availability(pid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    product = get_scoped(db, Product, ctx, pid)
    product.is_available = data.get("is_available", not product.is_available)
    db.commit(); db.refresh(product)
    return serialize(product)


@router.get("/menu/branch-overrides")
def list_overrides(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                   ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "read")
    return list_response(db, BranchOverride, ctx, page, page_size, branch_id)


@router.post("/menu/branch-overrides", status_code=201)
def create_override(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    if not data.get("branch_id") or not data.get("product_id"):
        raise ApiError(422, "branch_id and product_id required")
    validate_branch(db, ctx, data["branch_id"])
    get_scoped(db, Product, ctx, data["product_id"])
    existing = db.query(BranchOverride).filter_by(org_id=ctx.org_id, branch_id=data["branch_id"],
                                                   product_id=data["product_id"]).first()
    if existing:
        return update_scoped(db, BranchOverride, ctx, existing.id, data)
    return create_scoped(db, BranchOverride, ctx, data, "menu")


@router.patch("/menu/branch-overrides/{oid}")
def patch_override(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    return update_scoped(db, BranchOverride, ctx, oid, data)


@router.delete("/menu/branch-overrides/{oid}")
def delete_override(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("menu", "write")
    return delete_scoped(db, BranchOverride, ctx, oid)


# ---- tables ----
@router.get("/tables")
def list_tables(page: int = 1, page_size: int = 100, branch_id: str | None = None, status: str | None = None,
                ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("tables", "read")
    return list_response(db, RestaurantTable, ctx, page, page_size, branch_id, {"status": status})


@router.post("/tables", status_code=201)
def create_table(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("tables", "write")
    if not data.get("name"):
        raise ApiError(422, "Table name required")
    data.setdefault("code", data["name"].replace(" ", "-").upper())
    return create_scoped(db, RestaurantTable, ctx, data, "tables")


@router.get("/tables/{tid}")
def get_table(tid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("tables", "read")
    return serialize(get_scoped(db, RestaurantTable, ctx, tid))


@router.patch("/tables/{tid}")
def patch_table(tid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("tables", "write")
    return update_scoped(db, RestaurantTable, ctx, tid, data)


@router.delete("/tables/{tid}")
def delete_table(tid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("tables", "write")
    return delete_scoped(db, RestaurantTable, ctx, tid)


@router.get("/tables/{tid}/qr")
def table_qr(tid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("tables", "read")
    table = get_scoped(db, RestaurantTable, ctx, tid)
    branch = db.get(Branch, table.branch_id) if table.branch_id else None
    branch_code = branch.code if branch else ""
    payload = f"/qr/{branch_code}?table={table.code}"
    return {"table_id": table.id, "table_code": table.code, "branch_code": branch_code,
            "qr_payload": payload, "url_path": payload}
