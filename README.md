# EasyBillz — Restaurant Management SaaS

Premium, multi-tenant restaurant management platform for Indian restaurants,
cafés and cloud kitchens: POS billing with GST receipts, kitchen display
(KDS), QR table ordering, menu/tables, inventory & recipes, purchases,
expenses & P&L, employees, customers & loyalty, coupons, reports, a
rule-based AI assistant, subscriptions and a super-admin console.

- **Frontend:** Next.js (App Router, TypeScript strict) + Tailwind, light
  premium theme (brand `#6D4AFF`, accent `#F97316`), dark toggle.
- **Backend:** FastAPI + Pydantic v2 + SQLAlchemy 2.x + Alembic, REST +
  WebSocket. FastAPI is the only business layer.
- **Database:** SQLite for dev/test, Supabase Postgres in production
  (`DATABASE_URL`). Row-Level Security policies ship in
  `backend/supabase/rls.sql` as defense in depth.
- **Tenancy:** Organization = tenant, branches under it. JWT bearer auth,
  roles `super_admin, owner, manager, cashier, kitchen, waiter`, server-side
  permission matrix, branch access validated server-side (client org/branch
  ids are never trusted). Super-admin tenant access is via the audit-logged
  `X-View-As-Org` header only.

## Modules

| Area | What it does |
|---|---|
| Dashboard | Sales, orders, AOV, profit, revenue trend, best sellers, low stock, branch performance |
| POS Billing | Dine-in/takeaway/delivery, variants & add-ons, discounts/coupons, split/partial payments (cash/UPI/card), server-computed GST (CGST/SGST split + round-off), printable receipt/invoice, cash drawer sessions |
| Orders | Live order book, status flow, modify/cancel, payments, refunds |
| Kitchen KDS | Station-wise tickets (KOTs) over WebSocket with polling fallback, delayed flags |
| Menu | Categories, products, variants (absolute variant price), add-ons, branch price/availability overrides |
| Tables & QR | Floor status, printable per-table QR tent cards |
| QR ordering | Public menu at `/qr/<branch-code>?table=<code>`, guest ordering + live tracking, pay-at-counter until a gateway is configured |
| Inventory | Ingredients, per-branch stock, batches, wastage, transfers, recipes with automatic deduction on order completion, low-stock alerts |
| Purchases | Suppliers (+ price comparison), purchase orders, GRN (stock-in), purchase invoices, supplier payments, returns |
| Expenses | Categories, approvals, live P&L |
| Employees | Team, attendance, shifts, audit log |
| Customers | CRM, visit/spend history, loyalty ledger, segments, feedback, coupons |
| Reports | Daily/monthly sales, GST, item/category sales, P&L, expenses, inventory, purchases, employees, branches — charted + CSV export |
| AI Assistant | Chat over the tenant's own data — sales/AOV any period, items & categories, profit/P&L, expenses, inventory, purchases, employees, customers, branches, payments, GST, peak hours, kitchen/tables, 'why' explanations, follow-ups and CSV export. Built-in grounded query engine by default (labelled honestly, not a generative LLM); optional LLM via `AI_API_KEY` answering through the same verified data tools. Role-restricted topics, audit-logged. See `docs/ai-assistant.md` |
| Subscription | Starter ₹999/mo, Growth ₹1,999/mo, Pro ₹3,499/mo by default (annual = 10× monthly). **Prices are stored in the DB and owner-adjustable** in Super Admin → Plans |
| Super Admin | Tenants (suspend/activate, plan), plans, subscription payments, analytics/MRR, feature flags, audit log, audit-logged view-as |

## Run locally (Windows PowerShell)

Prerequisites: Python 3.12+, Node.js 20+.

### 1. Backend (terminal 1)

```powershell
cd easybillz\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # then edit JWT_SECRET etc.
python seed.py                # idempotent demo seed (safe to re-run)
uvicorn app.main:app --reload --port 8000
```

API: http://localhost:8000 · Docs: http://localhost:8000/docs ·
Health: http://localhost:8000/health

### 2. Frontend (terminal 2)

```powershell
cd easybillz\frontend
npm install
Copy-Item .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                          # http://localhost:3000
```

Production build: `npm run build` then `npm run start` (port 3000).
Type check: `npm run typecheck`. Backend tests: `python -m pytest tests -q`
(from `backend\`, venv active).

## Seed logins (dev/demo only — change before live)

Password comes from `SEED_PASSWORD` in `backend\.env`; the dev default is
`EasyBillz@123`. **Never ship the default password or seed data to production.**

| Email | Role |
|---|---|
| `superadmin@easybillz.in` | Super admin |
| `owner@demo.easybillz.in` | Owner — Spice Route Restaurants |
| `manager@demo.easybillz.in` | Manager |
| `cashier@demo.easybillz.in` | Cashier (Anna Nagar) |
| `kitchen@demo.easybillz.in` | Kitchen (Anna Nagar) |
| `waiter@demo.easybillz.in` | Waiter (Anna Nagar) |

Demo org **Spice Route Restaurants** has two branches — Anna Nagar
(`spice-route-anna-nagar`, QR menu at
http://localhost:3000/qr/spice-route-anna-nagar) and Velachery
(`spice-route-velachery`) — a 15-item menu, tables, ingredients/recipes,
suppliers, customers, employees and ~45 days of order history, so the
dashboard, reports and AI compute from real rows.

## Environment

Root `.env.example` documents everything. Backend (`backend\.env`):

- `DATABASE_URL` — SQLite dev default; Supabase Postgres in production
- `JWT_SECRET` — long random secret (required in production)
- `SEED_PASSWORD` — seed account password (dev/demo)
- `CORS_ORIGINS` — comma-separated frontend origins
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` — payment gateway (see blockers)
- `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` — optional LLM for the AI assistant (OpenAI-compatible; `LLM_API_KEY`/`LLM_MODEL` still honoured as aliases). Works without a key — see `docs/ai-assistant.md`
- `EXPOSE_RESET_TOKEN` — dev/test only, exposes reset tokens in API responses

Frontend (`frontend\.env.local`): `NEXT_PUBLIC_API_URL` (backend base URL,
no trailing `/api`).

## Supabase setup (production database)

1. Create a Supabase project and copy the Postgres connection string
   (use the pooled/session connection string for the backend).
2. Set `DATABASE_URL=postgresql+psycopg://...` in `backend\.env`.
3. Run migrations: `alembic upgrade head` (from `backend\`, venv active).
4. In the Supabase SQL editor, run `backend/supabase/rls.sql`. The backend
   connects with the service/postgres role and enforces tenancy in code;
   RLS blocks direct anon/authenticated PostgREST access to tenant tables.
5. Do **not** run `seed.py` against production with the default password.

See `docs/deployment.md` for the full go-live checklist.

## Pricing note

Subscription prices (Starter ₹999 / Growth ₹1,999 / Pro ₹3,499 per month,
annual = 10× monthly) are defaults stored in the `plans` table and are
**configurable by the platform owner** in Super Admin → Plans. The landing
page and subscription page read plan data from the API where available.

## Launch blockers (honest placeholders)

These are deliberately config-gated — the UI/API say so instead of faking
success:

1. **Payment gateway not configured** — set `RAZORPAY_KEY_ID/SECRET` and
   complete Razorpay KYC + webhook setup. Until then subscription changes
   return `payment_required` (plan does not change, no charge) and QR orders
   are pay-at-counter. `ALLOW_DEMO_SUBSCRIPTION_CHANGE=true` exists only for
   demos.
2. **Email provider not wired** — password-reset email is a background-task
   hook; connect SMTP/Resend before live so reset links actually send.
3. **Production secrets** — set a strong `JWT_SECRET`, change/remove all seed
   accounts and demo data, set real `CORS_ORIGINS`.
4. **Supabase production project** — provision, migrate, apply RLS (above).
5. **Legal pages** — terms/privacy/refund policies for the SaaS and GST
   invoice compliance should be reviewed by Indian counsel/accountant
   before charging customers.
6. **AI assistant** answers from real tenant data either way: the built-in
   query engine by default (labelled in UI/API, not a generative LLM), or an
   LLM when the owner sets `AI_API_KEY` in `backend/.env` (tool-grounded,
   falls back to the built-in engine on any LLM failure).

## Docs

- `docs/CONTRACT.md` — shared frontend/backend contract
- `docs/architecture.md` — system architecture
- `docs/erd.md` — entity-relationship diagram (Mermaid)
- `docs/api.md` — endpoint summary
- `docs/ai-assistant.md` — AI assistant capabilities, examples, LLM setup
- `docs/deployment.md` — deployment & go-live checklist
- `screenshots-ui/` — UI screenshots at 1440×900 and 390×844

## Project layout

```
backend/    FastAPI app (app/api, app/services, app/models), Alembic, seed, tests
frontend/   Next.js app (src/app routes, src/components, src/lib)
docs/       Contract, architecture, ERD, API, deployment
screenshots-ui/  Verified UI screenshots
```
