# EasyBillz — Shared Contract (backend + frontend must both follow)

## Product
EasyBillz premium Restaurant Management SaaS. Logo: `frontend/public/logo.png` (supplied, untouched; navy/violet/orange chef-hat+bill+cloche).
Brand: primary #6D4AFF, secondary #9878FF, bg #F8F9FC, text #171923, secondary text #747B8C, success #16A36A, warning #E9A23B, danger #E05252, orange accent #F97316 (logo). LIGHT theme primary, many colours, dark toggle. Fonts: Plus Jakarta Sans primary, Inter dense data. Header profile dropdown, no sidebar scrollbar/profile, login one viewport, add/edit full pages for data-heavy flows, original SVG illustrations (professional).

## Stack
Frontend Next.js App Router TS strict, Tailwind, shadcn-style primitives, Framer Motion, Lucide, TanStack Query, Zustand, RHF+Zod. Backend FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, REST + WebSocket. DB: DATABASE_URL (Supabase Postgres prod, SQLite dev/test). FastAPI only business layer.

## Auth & tenancy
JWT bearer. Roles: super_admin, owner, manager, cashier, kitchen, waiter. Permission matrix enforced server-side. Organization = tenant; branches under org. Never trust client org/branch ids — derive from token + validate branch access. Cross-tenant access = 403/404 (tested).
Seed (dev/demo, documented): superadmin@easybillz.in / owner@demo.easybillz.in / manager@, cashier@, kitchen@, waiter@demo.easybillz.in — password from SEED_PASSWORD env, default documented dev-only `EasyBillz@123` in README (change before live). Demo org "Spice Route Restaurants" 2 branches, menu, tables, ingredients, suppliers, customers, employees, orders history.

## API (prefix /api, JSON, pagination ?page&page_size, errors {detail})
- Auth: POST /auth/register (org+owner+branch wizard payload), POST /auth/login, GET /auth/me, POST /auth/forgot-password, POST /auth/reset-password, POST /auth/change-password
- Onboarding/org: GET/PATCH /org, GET/POST /branches, PATCH /branches/{id}, GET /branches/{id}/settings PATCH
- Dashboard: GET /dashboard/summary?branch_id&range (sales, orders, AOV, revenue series, best sellers, low stock, recent txns, pending, expenses, profit, branch performance)
- Menu: CRUD /menu/categories, /menu/products (+variants, add-ons), branch overrides /menu/branch-overrides, availability toggle
- Tables: CRUD /tables, GET /tables/{id}/qr (QR payload), status
- POS/Orders: POST /orders (dine_in/takeaway/delivery, items+variants+addons, discounts, GST calc server-side), GET /orders (filters), GET /orders/{id}, PATCH /orders/{id}/status, POST /orders/{id}/items (modify), POST /orders/{id}/cancel, POST /orders/{id}/payments (split/partial, methods cash/card/upi), POST /orders/{id}/refund, GET /orders/{id}/invoice, GET /orders/{id}/receipt
- Cash drawer: POST /cash-sessions/open, POST /cash-sessions/{id}/close, GET /cash-sessions
- Kitchen: GET /kitchen/tickets, PATCH /kitchen/tickets/{id}/status, stations CRUD /kitchen/stations, WS /ws/kitchen?token= (order/kot events), WS /ws/orders?token=
- Inventory: CRUD /inventory/ingredients, /inventory/stock (adjust), /inventory/batches, /inventory/wastage, /inventory/transfers, GET /inventory/low-stock, recipes CRUD /recipes (product→ingredients), deduction on order completion
- Purchases: CRUD /suppliers, /purchase-orders (+items, status), /grn, /purchase-invoices, /supplier-payments, /purchase-returns, GET /suppliers/price-comparison
- Expenses: CRUD /expenses, /expense-categories, POST /expenses/{id}/approve, GET /expenses/pnl
- Employees: CRUD /employees, /attendance, /shifts, GET /audit-logs
- Customers: CRUD /customers, GET /customers/{id}/history, /loyalty, CRUD /coupons, /feedback, segments GET /customers/segments
- QR public: GET /public/menu/{branch_code}, POST /public/orders/{branch_code} (table_code), GET /public/orders/{id}/track — no auth, rate-limited, honest payment placeholder (pay at counter / UPI config-gated)
- Reports: GET /reports/{daily-sales,monthly-sales,gst,item-sales,category-sales,pnl,expenses,inventory,purchases,employees,branches} + ?format=csv
- AI: POST /ai/ask {question} → {answer, data, chart?} grounded tenant queries (revenue, profit items, low stock, food cost %, wastage, month compare); honest rule-based labelling, LLM hook env-gated
- Super admin: GET /superadmin/tenants, PATCH tenant status/plan, CRUD /superadmin/plans, GET /superadmin/payments, /superadmin/analytics, /superadmin/audit-logs, feature flags PATCH, view-as: header X-View-As-Org (super_admin only, audit-logged)
- Subscriptions: plans Starter ₹999/mo, Growth ₹1,999/mo, Pro ₹3,499/mo (configurable in DB, marked owner-adjustable; annual = 10× monthly), GET /subscription, POST /subscription/change (payment config-gated honest)

Money: INR, Decimal, GST server-computed (CGST/SGST split), round-off line. Timestamps UTC ISO. UUID ids.

## Frontend routes
/ landing (premium, features, pricing, FAQ, Login CTA), /login, /register (wizard), /forgot-password,
/dashboard, /pos, /orders, /orders/[id], /tables, /kitchen (KDS), /menu, /menu/products/new|[id], /inventory, /purchases, /expenses, /employees, /customers, /coupons, /reports, /ai-assistant, /branches, /settings, /subscription,
/qr/[branchCode] public menu+order+track, /superadmin (+tenants, plans, payments, analytics, audit)
Branch switcher in header; role-based nav; view-as banner for superadmin.

## Verification
Backend pytest all pass; frontend tsc strict + production build; screenshots 1440+390 key screens in screenshots-ui/; README PowerShell steps; docs architecture/ERD/API/Supabase+RLS/deployment; zip ~/workspace/your_files/easybillz.zip.
