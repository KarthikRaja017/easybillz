"use client";
import Shell from "@/components/shell";
import { ArrowLeftRight, Boxes, ChefHat, Package, Recycle, TriangleAlert, Truck } from "lucide-react";
import { CrudPage, TONES, type Resource } from "@/components/crud";
import { Badge } from "@/components/ui";
import { num, str } from "@/lib/utils";
const UNITS = ["kg", "g", "litre", "ml", "piece", "packet", "box", "dozen"];
const resources: Resource[] = [
  { key: "ingredients", label: "Ingredients", endpoint: "/inventory/ingredients", icon: Boxes, tone: TONES.amber, description: "Raw materials with units, stock levels and reorder alerts.", branchScoped: true,
    emptyHint: "Add raw materials with units and reorder levels — recipes deduct them automatically.",
    fields: [
      { name: "name", label: "Ingredient name", required: true, placeholder: "e.g. Paneer" },
      { name: "unit", label: "Unit", type: "select", options: UNITS, required: true },
      { name: "current_stock", label: "Current stock", type: "number", step: "0.01", aliases: ["stock", "quantity"] },
      { name: "reorder_level", label: "Reorder level", type: "number", step: "0.01", aliases: ["min_stock", "low_stock_threshold"], hint: "Alert when stock falls to this level." },
      { name: "cost_per_unit", label: "Cost per unit (₹)", type: "number", step: "0.01", aliases: ["unit_cost", "purchase_price"] },
      { name: "category", label: "Category", placeholder: "Dairy / Vegetables / Dry goods" },
    ],
    columns: [
      { label: "Ingredient", keys: ["name"] },
      { label: "Stock", render: (r) => { const s = num(r, ["current_stock", "stock", "quantity"]); const low = s <= num(r, ["reorder_level", "min_stock"]);
        return <Badge tone={low ? "amber" : "green"}>{s} {str(r, ["unit"], "")}{low ? " · low" : ""}</Badge>; } },
      { label: "Reorder at", keys: ["reorder_level", "min_stock"], format: "number" },
      { label: "Cost/unit", keys: ["cost_per_unit", "unit_cost"], format: "money" },
      { label: "Category", keys: ["category"] },
    ] },
  { key: "low-stock", label: "Low Stock", endpoint: "/inventory/low-stock", icon: TriangleAlert, tone: TONES.rose, description: "Everything at or below its reorder level — order these first.", readOnly: true, branchScoped: true,
    emptyHint: "Nothing is below its reorder level right now.",
    fields: [], columns: [
      { label: "Ingredient", keys: ["name", "ingredient_name"] },
      { label: "Stock left", render: (r) => <Badge tone="amber">{num(r, ["current_stock", "stock", "quantity"])} {str(r, ["unit"], "")}</Badge> },
      { label: "Reorder at", keys: ["reorder_level", "min_stock"], format: "number" },
    ] },
  { key: "stock", label: "Stock Adjustments", endpoint: "/inventory/stock", icon: ArrowLeftRight, tone: TONES.sky, description: "Manual corrections: opening stock, damage and recounts.", branchScoped: true,
    transform: (p) => ({ ...p, delta: p.quantity, quantity: undefined }),
    fields: [
      { name: "ingredient_id", label: "Ingredient", required: true, optionsFrom: "/inventory/ingredients" },
      { name: "quantity", label: "Quantity (+ add / − remove)", type: "number", step: "0.01", required: true },
      { name: "reason", label: "Reason", placeholder: "Opening stock / correction / damage" },
    ],
    columns: [{ label: "Ingredient", keys: ["ingredient_name", "ingredient_id"] }, { label: "Quantity", keys: ["quantity"], format: "number" },
      { label: "Reason", keys: ["reason"] }, { label: "When", keys: ["created_at"], format: "date" }] },
  { key: "batches", label: "Batches", endpoint: "/inventory/batches", icon: Package, tone: TONES.teal, description: "Batch numbers with expiry dates for traceability.", branchScoped: true,
    fields: [
      { name: "ingredient_id", label: "Ingredient", required: true, optionsFrom: "/inventory/ingredients" },
      { name: "batch_code", label: "Batch number", required: true, aliases: ["batch_number"] },
      { name: "quantity", label: "Quantity", type: "number", step: "0.01", required: true },
      { name: "expiry_date", label: "Expiry date", type: "date" },
      { name: "cost_per_unit", label: "Cost per unit (₹)", type: "number", step: "0.01" },
    ],
    columns: [{ label: "Batch", keys: ["batch_code", "batch_number"] }, { label: "Ingredient", keys: ["ingredient_name", "ingredient_id"] },
      { label: "Quantity", keys: ["quantity"], format: "number" }, { label: "Expiry", keys: ["expiry_date"], format: "date" }] },
  { key: "wastage", label: "Wastage", endpoint: "/inventory/wastage", icon: Recycle, tone: TONES.orange, description: "Expired, spoiled and over-prepared stock, valued at cost.", branchScoped: true,
    fields: [
      { name: "ingredient_id", label: "Ingredient", required: true, optionsFrom: "/inventory/ingredients" },
      { name: "quantity", label: "Quantity wasted", type: "number", step: "0.01", required: true },
      { name: "reason", label: "Reason", type: "select", options: ["expired", "spoiled", "spilled", "over_prepared", "other"] },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    columns: [{ label: "Ingredient", keys: ["ingredient_name", "ingredient_id"] }, { label: "Quantity", keys: ["quantity"], format: "number" },
      { label: "Reason", keys: ["reason"], format: "badge" }, { label: "Value lost", keys: ["value", "cost", "amount"], format: "money" },
      { label: "When", keys: ["created_at"], format: "date" }] },
  { key: "transfers", label: "Transfers", endpoint: "/inventory/transfers", icon: Truck, tone: TONES.indigo, description: "Move ingredients between branches and track receipt.",
    fields: [
      { name: "ingredient_id", label: "Ingredient", required: true, optionsFrom: "/inventory/ingredients" },
      { name: "from_branch_id", label: "From branch", required: true, optionsFrom: "/branches" },
      { name: "to_branch_id", label: "To branch", required: true, optionsFrom: "/branches" },
      { name: "quantity", label: "Quantity", type: "number", step: "0.01", required: true },
      { name: "status", label: "Status", type: "select", options: ["pending", "in_transit", "received", "cancelled"] },
    ],
    columns: [{ label: "Ingredient", keys: ["ingredient_name", "ingredient_id"] }, { label: "Quantity", keys: ["quantity"], format: "number" },
      { label: "Status", keys: ["status"], format: "badge" }, { label: "When", keys: ["created_at"], format: "date" }] },
  { key: "recipes", label: "Recipes", endpoint: "/recipes", icon: ChefHat, tone: TONES.pink, description: "Dish-to-ingredient links so stock deducts on every order.",
    emptyHint: "Link a dish to its ingredients so stock deducts on every order.",
    fields: [
      { name: "product_id", label: "Dish", required: true, optionsFrom: "/menu/products" },
      { name: "ingredient_id", label: "Ingredient", required: true, optionsFrom: "/inventory/ingredients" },
      { name: "quantity", label: "Quantity per serving", type: "number", step: "0.001", required: true },
      { name: "unit", label: "Unit", type: "select", options: UNITS },
    ],
    columns: [{ label: "Dish", keys: ["product_name", "product_id"] }, { label: "Ingredient", keys: ["ingredient_name", "ingredient_id"] },
      { label: "Qty / serving", keys: ["quantity"], format: "number" }, { label: "Unit", keys: ["unit"] }] },
];
export default function InventoryPage() {
  return <Shell><CrudPage title="Inventory" sub="Ingredients, batches, wastage, transfers and recipes — stock deducts itself as you bill." resources={resources} /></Shell>;
}
