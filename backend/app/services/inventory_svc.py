from decimal import Decimal
from ..models import Stock, Recipe, Ingredient

D = lambda x: Decimal(str(x or 0))


def adjust_stock(db, org_id, branch_id, ingredient_id, delta):
    stock = db.query(Stock).filter_by(org_id=org_id, branch_id=branch_id, ingredient_id=ingredient_id).first()
    if not stock:
        stock = Stock(org_id=org_id, branch_id=branch_id, ingredient_id=ingredient_id, quantity=Decimal("0"))
        db.add(stock); db.flush()
    stock.quantity = D(stock.quantity) + D(delta)
    return stock


def deduct_for_order(db, order):
    """Recipe deduction on completion. Idempotent via order.inventory_deducted."""
    if order.inventory_deducted:
        return []
    deductions = []
    for line in order.items or []:
        recipe = db.query(Recipe).filter_by(org_id=order.org_id, product_id=line["product_id"]).first()
        if not recipe:
            continue
        for rl in recipe.lines or []:
            qty = D(rl.get("quantity", 0)) * D(line.get("quantity", 1))
            adjust_stock(db, order.org_id, order.branch_id, rl["ingredient_id"], -qty)
            deductions.append({"ingredient_id": rl["ingredient_id"], "quantity": float(qty)})
    order.inventory_deducted = True
    return deductions


def low_stock_rows(db, org_id, branch_id=None):
    q = db.query(Stock, Ingredient).join(Ingredient, Stock.ingredient_id == Ingredient.id).filter(Stock.org_id == org_id)
    if branch_id:
        q = q.filter(Stock.branch_id == branch_id)
    rows = []
    for stock, ing in q.all():
        if D(stock.quantity) <= D(ing.reorder_level):
            rows.append({"ingredient_id": ing.id, "name": ing.name, "unit": ing.unit,
                         "branch_id": stock.branch_id, "quantity": float(D(stock.quantity)),
                         "reorder_level": float(D(ing.reorder_level)),
                         "cost_per_unit": float(D(ing.cost_per_unit))})
    return rows
