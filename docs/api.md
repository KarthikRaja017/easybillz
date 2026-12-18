# EasyBillz — API Summary

Base URL: `http://localhost:8000` (dev). All business endpoints are under
`/api`; WebSockets are at `/ws/*`. Interactive docs: `/docs` (OpenAPI).
Health: `GET /health`.

Conventions:

- Auth: `Authorization: Bearer <JWT>` on everything except `/health`,
  `/api/auth/*` entry points and `/api/public/*`.
- Super-admin view-as: add `X-View-As-Org: <org_id|slug>` (super_admin
  only, audit-logged).
- Lists: `?page&page_size` (max 200), optional `?branch_id=`; response
  `{items, total, page, page_size}`. Org-wide master data (`branch_id`
  null) is included for any branch filter.
- Errors: `{detail: "…"}` with 400/401/403/404/409/422 as appropriate.
- Money: INR numbers (Decimal server-side), GST computed server-side.
  Timestamps: UTC ISO strings. IDs: UUIDs.

## Auth & onboarding

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/api/auth/register` | `{organization, owner, branch, plan_code}` wizard payload → token + user + branch |
| POST | `/api/auth/login` | `{email, password}` → `{access_token, user, branches}` |
| GET | `/api/auth/me` | `{user, branches, view_as}` |
| POST | `/api/auth/forgot-password` | Always generic response; email hook (see blockers) |
| POST | `/api/auth/reset-password` | `{token, new_password}` |
| POST | `/api/auth/change-password` | `{current_password, new_password}` |

## Organization & branches

| Method | Endpoint | Notes |
|---|---|---|
| GET/PATCH | `/api/org` | Tenant profile (slug/status/plan not client-editable) |
| GET/POST | `/api/branches` | Create requires `name` + unique `code` (QR code). Super admin without view-as gets an empty list |
| PATCH/DELETE | `/api/branches/{id}` | Code immutable; last branch cannot be deleted |
| GET/PATCH | `/api/branches/{id}/settings` | Branch settings JSON merge |

## Dashboard

`GET /api/dashboard/summary?branch_id&range=today|7d|30d|month` →
`{sales, orders, aov, revenue_series[], best_sellers[], low_stock[],
recent_transactions[], pending_orders, expenses, food_cost, profit,
branch_performance[]}`.

## Menu & tables

| Method | Endpoint | Notes |
|---|---|---|
| GET/POST/PATCH/DELETE | `/api/menu/categories[/{id}]` | |
| GET/POST | `/api/menu/products` | `?branch_id` applies branch overrides (`branch_price`, `branch_is_available`); rows include `category_name` |
| GET/PATCH/DELETE | `/api/menu/products/{id}` | Variants `{id,name,price}` — price is absolute; add-ons `{id,name,price}` — price is extra |
| PATCH | `/api/menu/products/{id}/availability` | `{is_available}` |
| GET/POST/PATCH/DELETE | `/api/menu/branch-overrides[/{id}]` | Per-branch price/availability |
| GET/POST/PATCH/DELETE | `/api/tables[/{id}]` | `zone`, `capacity`, `status` |
| GET | `/api/tables/{id}/qr` | `{qr_payload: "/qr/<branch_code>?table=<code>", …}` |

## POS / orders / payments / cash

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/api/orders` | `{branch_id, order_type, table_id, customer_name/phone/id, items[{product_id, quantity, variant_id, addons[{addon_id, quantity}], notes}], discount_percent, discount_amount, coupon_code}` → 201 order with GST split; creates KOTs |
| GET | `/api/orders` | Filters `branch_id, status, order_type` |
| GET | `/api/orders/{id}` | Order + `payments[]` + `balance` |
| PATCH | `/api/orders/{id}/status` | `pending→confirmed→preparing→ready→served→completed`, `cancelled`; completion deducts recipe stock + loyalty |
| POST | `/api/orders/{id}/items` | Append items, totals recomputed |
| POST | `/api/orders/{id}/cancel` | Cancels open KOTs |
| POST | `/api/orders/{id}/payments` | `{amount, method: cash|card|upi, reference}` split/partial |
| POST | `/api/orders/{id}/refund` | `{amount, method, reason}` cannot exceed paid |
| GET | `/api/orders/{id}/invoice` · `/receipt` | Org/branch header, items, CGST/SGST, round-off, total, paid/balance |
| POST | `/api/cash-sessions/open` | `{branch_id, opening_amount}` one open per branch |
| POST | `/api/cash-sessions/{id}/close` | `{closing_amount}` → expected/difference vs cash payments |
| GET | `/api/cash-sessions` | |

## Kitchen

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/kitchen/tickets` | `?branch_id`, includes `station_name`, items |
| PATCH | `/api/kitchen/tickets/{id}/status` | `pending→preparing→ready→served` (+`cancelled`) |
| GET/POST/PATCH/DELETE | `/api/kitchen/stations[/{id}]` | |
| WS | `/ws/kitchen?token=` · `/ws/orders?token=` | Org-room events: `order.created`, `order.payment`, `order.status` |

## Inventory

| Method | Endpoint | Notes |
|---|---|---|
| GET/POST/PATCH/DELETE | `/api/inventory/ingredients[/{id}]` | Rows include `current_stock` (branch-filtered when `branch_id` sent); create/patch accepts `current_stock` to set opening stock |
| GET | `/api/inventory/stock` | Per-branch stock with `ingredient_name`, `is_low` |
| POST | `/api/inventory/stock` · `/api/inventory/stock/adjust` | `{ingredient_id, branch_id, delta}` adjusts by delta; `{quantity}` sets absolute |
| GET/POST/PATCH/DELETE | `/api/inventory/batches[/{id}]` | `batch_code` (alias `batch_number`), expiry |
| GET/POST/PATCH/DELETE | `/api/inventory/wastage[/{id}]` | Deducts stock, cost computed |
| GET/POST/PATCH/DELETE | `/api/inventory/transfers[/{id}]` | Moves stock between branches |
| GET | `/api/inventory/low-stock` | At/below reorder level |
| GET/POST/PATCH/DELETE | `/api/recipes[/{id}]` | `{product_id, lines[{ingredient_id, quantity, unit}]}` or single-line `{product_id, ingredient_id, quantity, unit}`; rows enriched with names |

## Purchases

CRUD (`GET/POST/PATCH/DELETE`) for `/api/suppliers`,
`/api/purchase-orders` (+`GET /{id}`, totals from items),
`/api/grn` (stock-in; inherits PO items/supplier, marks PO received),
`/api/purchase-invoices`, `/api/supplier-payments`, `/api/purchase-returns`
(stock-out). List rows include `supplier_name`; suppliers include
`balance_due` (invoice totals − paid). `GET /api/suppliers/price-comparison`
returns per-ingredient supplier prices with `is_cheapest` marked.

## Expenses, employees, audit

| Method | Endpoint | Notes |
|---|---|---|
| CRUD | `/api/expenses`, `/api/expense-categories` | `category_name` filled from `category_id` |
| POST | `/api/expenses/{id}/approve` | `{status: approved|rejected}` |
| GET | `/api/expenses/pnl` | Revenue, food cost, expenses by category, net profit |
| CRUD | `/api/employees`, `/api/attendance`, `/api/shifts` | Attendance/shift rows include `employee_name` |
| GET | `/api/audit-logs` | Tenant audit trail |

## Customers, loyalty, coupons, feedback

| Method | Endpoint | Notes |
|---|---|---|
| CRUD | `/api/customers` | `loyalty_points`, `total_spent`, `visit_count` |
| GET | `/api/customers/segments` | `{segments, items}` — vip/regular/new/loyalty_high with counts |
| GET | `/api/customers/{id}/history` | Customer + orders + totals |
| GET/POST | `/api/customers/{id}/loyalty` | Balance; adjust with `{points}`/`{points_delta}` |
| GET/POST/PATCH/DELETE | `/api/loyalty[/{id}]` | Loyalty ledger; rows include `customer_name`; edits/deletes reverse points |
| CRUD | `/api/coupons`, `/api/feedback` | Coupon percent/flat, min order, cap, validity, usage limit |

## Public QR ordering (no auth, rate-limited)

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/public/menu/{branch_code}` | `{branch, menu[{category, products}], categories, products, payment}` — branch overrides applied, unavailable items hidden |
| POST | `/api/public/orders/{branch_code}` | `{table_code?, customer_name, customer_phone, items}` → `{order, payment{status: pay_at_counter|awaiting_online_payment}, track_url}` |
| GET | `/api/public/orders/{id}/track` | Status, payment status, total, item names (no customer data) |

## Reports

`GET /api/reports/{name}?branch_id&range&date_from&date_to&format=json|csv`
where name ∈ `daily-sales, monthly-sales, gst, item-sales, category-sales,
pnl, expenses, inventory, purchases, employees, branches`.
JSON: `{report, range, rows, total}`. `format=csv` returns a CSV download.

## AI assistant

All roles may use it; topics are restricted per role server-side (cashier:
sales/payments/customers/menu/tables; kitchen: inventory/kitchen/menu/
wastage; waiter: orders/tables/customers/feedback/menu; owner/manager/
super-admin view-as: everything). Every query is audit-logged (`ai.query`)
and org/branch scoped. See `docs/ai-assistant.md`.

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/api/ai/chat` | `{question, branch_id?, history?: [{role, text}], context?}` → chat response below |
| POST | `/api/ai/chat/stream` | Same body → `text/event-stream` (SSE events below); same permissions/branch validation/audit as `/ai/chat` |
| POST | `/api/ai/ask` | Back-compat alias of `/ai/chat` (same body/response) |
| POST | `/api/ai/export` | Same body → `text/csv` attachment; re-runs the query server-side, never trusts client numbers; 400 if the answer has no table |
| GET | `/api/ai/status` | `{llm_configured, engine, label, suggestions[]}` (role-aware suggestions) |

Chat response: `{answer, engine: "rule-based"|"llm", label, llm_configured,
intent, follow_ups[], context{intent, period_label, start, end, branch_id,
branch_name, entity, metric, chart_type}, report{title, subtitle,
kpis[{label, value, format, delta_percent}], table{columns, rows},
chart{type, labels, values, money}|null, insights[]}|null, data{…legacy keys…},
chart{type, labels, values}|null, csv{filename, content}|null}`.
Greetings/thanks/small talk (intents `greeting`/`thanks`/`smalltalk`, all
roles) and ambiguous asks (intent `clarify`, quick-reply `follow_ups`)
return `report: null`. Answers are markdown-friendly (bold headline figure,
short lists).

SSE events from `/ai/chat/stream`, in order: `meta`
`{engine, label, llm_configured}` → `token` `{text}` chunks (concatenation
= full answer) → `report` `{report, follow_ups, context, intent, csv,
answer, data, chart}` → `done` `{}`. On failure an `error` `{message}`
event is sent; an LLM failure before any token falls back to the built-in
engine (honest `meta.engine`), while a mid-stream failure sends `error`
after the partial answer, then `report`/`done`. With an LLM configured the
final completion is truly streamed after the tool-call rounds.
Pass `context` back for follow-ups ("and last month?", "only for Anna Nagar",
"show as chart", "export this", "top 10 instead", "compare with previous").
Without `AI_API_KEY` the built-in grounded query engine answers and
`engine` is `"rule-based"`; with a key an OpenAI-compatible LLM answers via
the same authorized data tools, falling back to the built-in engine (with
honest `engine`) on any failure.

## Subscription & super admin

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/subscription` | Current plan, all plans, payments, `payment_gateway_configured` |
| GET | `/api/subscription/plans` | Active plans (prices owner-adjustable) |
| POST | `/api/subscription/change` | `{plan_code, billing_cycle}` → `payment_required` until Razorpay configured (plan unchanged), else `payment_pending`/`changed` |
| GET | `/api/superadmin/tenants` | With `branch_count`, `user_count`, `plan` |
| PATCH | `/api/superadmin/tenants/{id}` | `{status, plan_code, name, email, phone}` |
| GET/POST/PATCH/DELETE | `/api/superadmin/plans[/{id}]` | `monthly_price` (annual auto = 10×), `limits`; delete deactivates |
| GET | `/api/superadmin/payments` | With `tenant_name`, `plan` |
| GET | `/api/superadmin/analytics` | Tenants, users, branches, orders, `mrr`, `tenants_by_plan`, `plan_distribution`, `subscription_revenue` |
| GET | `/api/superadmin/audit-logs` | Platform audit incl. view-as |
| GET/POST/PATCH | `/api/superadmin/feature-flags[/{key}]` | |
