from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Ingredient, Stock, StockBatch, Wastage, StockTransfer, Recipe
from ..models.base import serialize, paginate
from ..core.deps import get_ctx, Ctx, get_scoped, list_response, create_scoped, update_scoped, delete_scoped, default_branch, validate_branch
from ..core.errors import ApiError
from ..services.inventory_svc import adjust_stock, low_stock_rows

router = APIRouter(tags=["inventory"])
D = lambda x: Decimal(str(x or 0))


def crud(router, path, model, domain, required=(), enrich=None):
    @router.get(path, name=f"list_{path}")
    def _list(page: int = 1, page_size: int = 100, branch_id: str | None = None,
              ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
        ctx.require(domain, "read")
        result = list_response(db, model, ctx, page, page_size, branch_id)
        if enrich:
            enrich(db, ctx, result["items"], branch_id)
        return result

    @router.post(path, status_code=201, name=f"create_{path}")
    def _create(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
        ctx.require(domain, "write")
        for f in required:
            if data.get(f) is None and not (f == "batch_code" and data.get("batch_number")):
                raise ApiError(422, f"{f} required")
        return create_scoped(db, model, ctx, data, domain)

    @router.patch(path + "/{oid}", name=f"patch_{path}")
    def _patch(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
        ctx.require(domain, "write")
        return update_scoped(db, model, ctx, oid, data)

    @router.delete(path + "/{oid}", name=f"delete_{path}")
    def _delete(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
        ctx.require(domain, "write")
        return delete_scoped(db, model, ctx, oid)


def _ingredient_names(db, ctx, rows, branch_id=None):
    names = {i.id: i.name for i in db.query(Ingredient).filter_by(org_id=ctx.org_id).all()}
    for r in rows:
        r["ingredient_name"] = names.get(r.get("ingredient_id"))
        if r.get("batch_code") is not None:
            r["batch_number"] = r["batch_code"]


def _recipe_enrich(db, ctx, rows, branch_id=None):
    from ..models import Product
    products = {p.id: p.name for p in db.query(Product).filter_by(org_id=ctx.org_id).all()}
    names = {i.id: i.name for i in db.query(Ingredient).filter_by(org_id=ctx.org_id).all()}
    for r in rows:
        r["product_name"] = products.get(r.get("product_id"))
        lines = r.get("lines") or []
        if lines:
            r["ingredient_id"] = lines[0].get("ingredient_id")
            r["ingredient_name"] = names.get(lines[0].get("ingredient_id"))
            r["quantity"] = lines[0].get("quantity")
            r["unit"] = lines[0].get("unit")


def _set_ingredient_stock(db, ctx, ingredient_id, branch_id, quantity):
    branch = default_branch(db, ctx, branch_id)
    stock = db.query(Stock).filter_by(org_id=ctx.org_id, branch_id=branch.id,
                                      ingredient_id=ingredient_id).first()
    current = D(stock.quantity) if stock else Decimal(0)
    adjust_stock(db, ctx.org_id, branch.id, ingredient_id, D(quantity) - current)
    db.commit()


@router.get("/inventory/ingredients")
def list_ingredients(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                     ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "read")
    result = list_response(db, Ingredient, ctx, page, page_size, branch_id)
    stocks = {}
    q = db.query(Stock).filter_by(org_id=ctx.org_id)
    if branch_id:
        q = q.filter_by(branch_id=branch_id)
    for s in q.all():
        stocks[s.ingredient_id] = stocks.get(s.ingredient_id, Decimal(0)) + D(s.quantity)
    for r in result["items"]:
        r["current_stock"] = float(stocks.get(r["id"], Decimal(0)))
    return result


@router.post("/inventory/ingredients", status_code=201)
def create_ingredient(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    if not data.get("name"):
        raise ApiError(422, "name required")
    current_stock = data.pop("current_stock", None)
    branch_id = data.get("branch_id")
    result = create_scoped(db, Ingredient, ctx, data, "inventory")
    if current_stock is not None:
        _set_ingredient_stock(db, ctx, result["id"], branch_id, current_stock)
        result["current_stock"] = float(D(current_stock))
    return result


@router.patch("/inventory/ingredients/{oid}")
def patch_ingredient(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    current_stock = data.pop("current_stock", None)
    result = update_scoped(db, Ingredient, ctx, oid, data)
    if current_stock is not None:
        _set_ingredient_stock(db, ctx, oid, data.get("branch_id"), current_stock)
        result["current_stock"] = float(D(current_stock))
    return result


@router.delete("/inventory/ingredients/{oid}")
def delete_ingredient(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    return delete_scoped(db, Ingredient, ctx, oid)


crud(router, "/inventory/batches", StockBatch, "inventory", ("ingredient_id",), enrich=_ingredient_names)


@router.get("/recipes")
def list_recipes(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                 ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "read")
    result = list_response(db, Recipe, ctx, page, page_size, branch_id)
    _recipe_enrich(db, ctx, result["items"])
    return result


def _recipe_payload(data):
    data = dict(data)
    if not data.get("lines") and data.get("ingredient_id"):
        data["lines"] = [{"ingredient_id": data["ingredient_id"],
                          "quantity": data.get("quantity", 1), "unit": data.get("unit")}]
    for k in ("ingredient_id", "quantity", "unit"):
        data.pop(k, None)
    return data


@router.post("/recipes", status_code=201)
def create_recipe(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    if not data.get("product_id"):
        raise ApiError(422, "product_id required")
    result = create_scoped(db, Recipe, ctx, _recipe_payload(data), "inventory")
    _recipe_enrich(db, ctx, [result])
    return result


@router.patch("/recipes/{oid}")
def patch_recipe(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    result = update_scoped(db, Recipe, ctx, oid, _recipe_payload(data))
    _recipe_enrich(db, ctx, [result])
    return result


@router.delete("/recipes/{oid}")
def delete_recipe(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    return delete_scoped(db, Recipe, ctx, oid)


@router.get("/inventory/stock")
def list_stock(page: int = 1, page_size: int = 200, branch_id: str | None = None,
               ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "read")
    q = db.query(Stock, Ingredient).join(Ingredient, Stock.ingredient_id == Ingredient.id).filter(Stock.org_id == ctx.require_tenant())
    if branch_id:
        validate_branch(db, ctx, branch_id); q = q.filter(Stock.branch_id == branch_id)
    rows = []
    for stock, ing in q.all():
        d = serialize(stock)
        d.update({"ingredient_name": ing.name, "unit": ing.unit,
                  "reorder_level": float(D(ing.reorder_level)),
                  "is_low": D(stock.quantity) <= D(ing.reorder_level)})
        rows.append(d)
    return paginate(rows, page, page_size)


@router.post("/inventory/stock/adjust", status_code=201)
def adjust(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    if not data.get("ingredient_id"):
        raise ApiError(422, "ingredient_id required")
    get_scoped(db, Ingredient, ctx, data["ingredient_id"])
    branch = default_branch(db, ctx, data.get("branch_id"))
    if data.get("quantity") is not None and data.get("delta") is None:
        # set absolute quantity
        stock = db.query(Stock).filter_by(org_id=ctx.org_id, branch_id=branch.id,
                                           ingredient_id=data["ingredient_id"]).first()
        current = D(stock.quantity) if stock else Decimal(0)
        delta = D(data["quantity"]) - current
    else:
        delta = D(data.get("delta", 0))
    stock = adjust_stock(db, ctx.org_id, branch.id, data["ingredient_id"], delta)
    db.commit(); db.refresh(stock)
    return serialize(stock)


# POST /inventory/stock also adjusts (contract: /inventory/stock (adjust))
router.post("/inventory/stock", status_code=201)(adjust)


@router.get("/inventory/low-stock")
def low_stock(branch_id: str | None = None, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "read")
    if branch_id:
        validate_branch(db, ctx, branch_id)
    rows = low_stock_rows(db, ctx.require_tenant(), branch_id)
    return {"items": rows, "total": len(rows)}


@router.get("/inventory/wastage")
def list_wastage(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                 ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "read")
    result = list_response(db, Wastage, ctx, page, page_size, branch_id)
    _ingredient_names(db, ctx, result["items"])
    return result


@router.post("/inventory/wastage", status_code=201)
def create_wastage(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    if not data.get("ingredient_id") or data.get("quantity") is None:
        raise ApiError(422, "ingredient_id and quantity required")
    ing = get_scoped(db, Ingredient, ctx, data["ingredient_id"])
    branch = default_branch(db, ctx, data.get("branch_id"))
    data["branch_id"] = branch.id
    data.setdefault("cost", float(D(data["quantity"]) * D(ing.cost_per_unit)))
    result = create_scoped(db, Wastage, ctx, data, "inventory")
    adjust_stock(db, ctx.org_id, branch.id, ing.id, -D(data["quantity"]))
    db.commit()
    return result


@router.patch("/inventory/wastage/{oid}")
def patch_wastage(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    return update_scoped(db, Wastage, ctx, oid, data)


@router.delete("/inventory/wastage/{oid}")
def delete_wastage(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    return delete_scoped(db, Wastage, ctx, oid)


@router.get("/inventory/transfers")
def list_transfers(page: int = 1, page_size: int = 100, branch_id: str | None = None,
                   ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "read")
    result = list_response(db, StockTransfer, ctx, page, page_size, branch_id)
    _ingredient_names(db, ctx, result["items"])
    return result


@router.post("/inventory/transfers", status_code=201)
def create_transfer(data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    for f in ("ingredient_id", "from_branch_id", "to_branch_id", "quantity"):
        if data.get(f) is None:
            raise ApiError(422, f"{f} required")
    get_scoped(db, Ingredient, ctx, data["ingredient_id"])
    validate_branch(db, ctx, data["from_branch_id"])
    validate_branch(db, ctx, data["to_branch_id"])
    data["branch_id"] = data["from_branch_id"]
    result = create_scoped(db, StockTransfer, ctx, data, "inventory")
    adjust_stock(db, ctx.org_id, data["from_branch_id"], data["ingredient_id"], -D(data["quantity"]))
    adjust_stock(db, ctx.org_id, data["to_branch_id"], data["ingredient_id"], D(data["quantity"]))
    db.commit()
    return result


@router.patch("/inventory/transfers/{oid}")
def patch_transfer(oid: str, data: dict, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    return update_scoped(db, StockTransfer, ctx, oid, data)


@router.delete("/inventory/transfers/{oid}")
def delete_transfer(oid: str, ctx: Ctx = Depends(get_ctx), db: Session = Depends(get_db)):
    ctx.require("inventory", "write")
    return delete_scoped(db, StockTransfer, ctx, oid)
