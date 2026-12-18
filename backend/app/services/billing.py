"""Server-side billing: prices from DB, GST CGST/SGST split, discount, round-off."""
from decimal import Decimal, ROUND_HALF_UP
from ..models import Product, BranchOverride, Coupon
from ..core.errors import ApiError

D = lambda x: Decimal(str(x or 0))
Q = lambda x: D(x).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def price_lines(db, org_id, branch_id, items):
    """items: list of dicts {product_id, quantity, variant_id, addons:[{id/addon_id,quantity}]}"""
    lines = []
    for it in items:
        product = db.query(Product).filter_by(id=it["product_id"], org_id=org_id).first()
        if not product:
            raise ApiError(404, f"Product {it['product_id']} not found")
        price = D(product.price)
        override = None
        if branch_id:
            override = db.query(BranchOverride).filter_by(org_id=org_id, branch_id=branch_id, product_id=product.id).first()
        if override:
            if override.is_available is False:
                raise ApiError(400, f"{product.name} is unavailable at this branch")
            if override.price is not None:
                price = D(override.price)
        variant_name = None
        vid = it.get("variant_id")
        if vid:
            variant = next((v for v in (product.variants or []) if str(v.get("id")) == str(vid) or v.get("name") == vid), None)
            if not variant:
                raise ApiError(400, f"Variant not found for {product.name}")
            variant_name = variant.get("name")
            # variant price is the absolute selling price; price_delta
            # (legacy editor payloads) is added to the base price instead
            if variant.get("price_delta") is not None and variant.get("price") is None:
                price = price + D(variant["price_delta"])
            else:
                price = D(variant.get("price", price))
        addons, addon_total = [], Decimal("0")
        for a in it.get("addons") or []:
            aid = a.get("addon_id") or a.get("id") or a.get("name")
            addon = next((x for x in (product.addons or []) if str(x.get("id")) == str(aid) or x.get("name") == aid), None)
            if not addon:
                raise ApiError(400, f"Add-on not found for {product.name}")
            aq = D(a.get("quantity", 1))
            addons.append({"id": addon.get("id"), "name": addon.get("name"), "price": float(D(addon["price"])), "quantity": float(aq)})
            addon_total += D(addon["price"]) * aq
        qty = D(it.get("quantity", 1))
        if qty <= 0:
            raise ApiError(400, "Quantity must be positive")
        unit = price + addon_total
        lines.append({
            "product_id": product.id, "name": product.name, "category_id": product.category_id,
            "station_id": product.station_id, "variant_id": vid, "variant_name": variant_name,
            "addons": addons, "quantity": float(qty), "unit_price": float(Q(unit)),
            "base_price": float(Q(price)), "gst_rate": float(D(product.gst_rate)),
            "cost_price": float(D(product.cost_price)), "line_total": float(Q(unit * qty)),
            "notes": it.get("notes"),
        })
    return lines


def compute_totals(lines, discount_percent=0, discount_amount=0, coupon=None):
    subtotal = sum(D(l["line_total"]) for l in lines)
    discount = Q(subtotal * D(discount_percent) / 100) + Q(discount_amount)
    if coupon:
        if coupon.discount_type == "percent":
            c = Q(subtotal * D(coupon.discount_value) / 100)
            if D(coupon.max_discount) > 0:
                c = min(c, D(coupon.max_discount))
        else:
            c = D(coupon.discount_value)
        discount += c
    discount = min(discount, subtotal)
    taxable = subtotal - discount
    # GST proportionally per line (discount applied pro-rata)
    gst = Decimal("0")
    for l in lines:
        share = (D(l["line_total"]) / subtotal) if subtotal else Decimal("0")
        line_taxable = D(l["line_total"]) - discount * share
        gst += line_taxable * D(l["gst_rate"]) / 100
    gst = Q(gst)
    cgst = Q(gst / 2)
    sgst = gst - cgst
    gross = taxable + gst
    total = gross.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return {
        "subtotal": Q(subtotal), "discount_amount": Q(discount),
        "discount_percent": Q(discount_percent), "taxable_amount": Q(taxable),
        "gst_amount": gst, "cgst_amount": cgst, "sgst_amount": sgst,
        "round_off": Q(total - gross), "total": Q(total),
    }


def validate_coupon(db, org_id, code, subtotal):
    if not code:
        return None
    coupon = db.query(Coupon).filter_by(org_id=org_id, code=code, is_active=True).first()
    if not coupon:
        raise ApiError(400, "Invalid coupon code")
    if D(subtotal) < D(coupon.min_order_amount):
        raise ApiError(400, f"Coupon needs minimum order ₹{coupon.min_order_amount}")
    if coupon.usage_limit and coupon.used_count >= coupon.usage_limit:
        raise ApiError(400, "Coupon usage limit reached")
    return coupon
