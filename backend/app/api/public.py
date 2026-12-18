from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..db.session import get_db
from ..models import Branch, Category, Product, BranchOverride, Order, RestaurantTable
from ..models.base import serialize
from ..core.errors import ApiError
from ..core.config import get_settings
from ..services import orders_svc

router = APIRouter(tags=["public-qr"])


def _branch(db, branch_code):
    branch = db.query(Branch).filter_by(code=branch_code, is_active=True).first()
    if not branch:
        raise ApiError(404, "Restaurant branch not found")
    return branch


@router.get("/public/menu/{branch_code}")
def public_menu(branch_code: str, db: Session = Depends(get_db)):
    branch = _branch(db, branch_code)
    categories = db.query(Category).filter_by(org_id=branch.org_id, is_active=True).order_by(Category.sort_order).all()
    products = db.query(Product).filter_by(org_id=branch.org_id, is_available=True).all()
    overrides = {o.product_id: o for o in db.query(BranchOverride).filter_by(org_id=branch.org_id, branch_id=branch.id).all()}
    menu = []
    for cat in categories:
        items = []
        for p in products:
            if p.category_id != cat.id:
                continue
            o = overrides.get(p.id)
            if o and o.is_available is False:
                continue
            d = serialize(p)
            if o and o.price is not None:
                d["price"] = float(o.price)
            items.append(d)
        menu.append({"category": serialize(cat), "products": items})
    return {"branch": {"name": branch.name, "code": branch.code, "city": branch.city,
                       "address": branch.address},
            "menu": menu,
            "categories": [m["category"] for m in menu],
            "products": [p for m in menu for p in m["products"]],
            "payment": {"online_configured": bool(get_settings().razorpay_key_id),
                        "message": "Pay at counter" if not get_settings().razorpay_key_id else "Online payment available"}}


@router.post("/public/orders/{branch_code}", status_code=201)
def public_order(branch_code: str, data: dict, db: Session = Depends(get_db)):
    branch = _branch(db, branch_code)
    table_id = None
    if data.get("table_code"):
        table = db.query(RestaurantTable).filter_by(org_id=branch.org_id, branch_id=branch.id,
                                                    code=data["table_code"]).first()
        if not table:
            raise ApiError(404, "Table not found")
        table_id = table.id
    payload = {"order_type": "dine_in" if table_id else "takeaway", "table_id": table_id,
               "customer_name": data.get("customer_name"), "customer_phone": data.get("customer_phone"),
               "items": data.get("items") or [], "notes": data.get("notes"),
               "coupon_code": data.get("coupon_code")}
    order = orders_svc.create_order(db, branch.org_id, branch.id, payload, source="qr")
    configured = bool(get_settings().razorpay_key_id)
    return {"order": orders_svc.order_out(db, order),
            "payment": {"online_configured": configured,
                        "status": "pay_at_counter" if not configured else "awaiting_online_payment",
                        "message": "Please pay at the counter (online payment not configured yet)." if not configured
                                   else "Complete online payment to confirm."},
            "track_url": f"/api/public/orders/{order.id}/track"}


@router.get("/public/orders/{oid}/track")
def track_order(oid: str, db: Session = Depends(get_db)):
    order = db.get(Order, oid)
    if not order or order.source != "qr":
        # still allow tracking any order by unguessable UUID, but don't leak customer data
        if not order:
            raise ApiError(404, "Order not found")
    return {"order_id": order.id, "order_number": order.order_number, "status": order.status,
            "payment_status": order.payment_status, "total": float(order.total),
            "items": [{"name": l["name"], "quantity": l["quantity"]} for l in order.items or []]}
