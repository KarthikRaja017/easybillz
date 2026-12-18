# EasyBillz Backend

FastAPI + Pydantic v2 + SQLAlchemy 2.x + Alembic. SQLite dev/test by default,
Supabase Postgres in production via `DATABASE_URL`. Contract: `../docs/CONTRACT.md`.

## Run (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # edit JWT_SECRET etc.
python seed.py                # idempotent demo seed
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs · Health: http://localhost:8000/health
WebSockets: `ws://localhost:8000/ws/kitchen?token=<JWT>` and `/ws/orders?token=<JWT>`

## Tests

```powershell
python -m pytest tests -q
```

## Seed accounts (dev/demo only — change before live)

Password from `SEED_PASSWORD` env, dev default `EasyBillz@123`:

| Email | Role |
|---|---|
| superadmin@easybillz.in | super_admin |
| owner@demo.easybillz.in | owner (Spice Route Restaurants) |
| manager@demo.easybillz.in | manager |
| cashier@demo.easybillz.in | cashier (Anna Nagar) |
| kitchen@demo.easybillz.in | kitchen (Anna Nagar) |
| waiter@demo.easybillz.in | waiter (Anna Nagar) |

Demo org: **Spice Route Restaurants** — Anna Nagar (`spice-route-anna-nagar`) +
Velachery (`spice-route-velachery`), 15-item menu, tables, ingredients/recipes,
suppliers, customers, employees, ~45 days of order history (dashboard/reports/AI
compute from real rows).

## Structure

```
app/core/      config, security (JWT+PBKDF2), permission matrix, deps (tenancy), errors, rate limit
app/models/    org/users/plans, menu/tables, orders/kitchen/cash, inventory, purchases, people
app/schemas/   Pydantic v2 payloads (auth, orders, payments, AI)
app/services/  billing (GST CGST/SGST), orders+KOT, inventory deduction, analytics, reports, AI, plans, audit
app/api/       routers per domain + public QR + superadmin + subscription + websockets
app/ws/        connection manager (org rooms, order/KOT broadcasts)
app/seed.py    idempotent seed (also: python seed.py)
alembic/       migrations (0001_initial)
supabase/rls.sql  RLS defense-in-depth policies
tests/         pytest suite
```

## Tenancy & permissions

- JWT bearer; roles `super_admin, owner, manager, cashier, kitchen, waiter`
  with a server-side permission matrix (`app/core/permissions.py`).
- Organization = tenant. Client-supplied `org_id` is always ignored; branch ids
  are validated against the tenant + the user's assigned branches.
- Super admin tenant access only via `X-View-As-Org: <org_id|slug>` header,
  every such request audit-logged.

## Production / Supabase

```powershell
$env:DATABASE_URL = "postgresql+psycopg://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres"
alembic upgrade head
```

Then run `supabase/rls.sql` in the Supabase SQL editor. The backend connects
with the service role (bypasses RLS) and enforces tenancy in code; RLS blocks
direct anon/authenticated PostgREST access.

## Honest placeholders (config-gated, no fake success)

- **Payments/subscription:** set `RAZORPAY_KEY_ID/SECRET` to enable gateway
  flow. Until then subscription change returns `payment_required` and QR
  orders say "pay at counter". `ALLOW_DEMO_SUBSCRIPTION_CHANGE=true` only for demos.
- **AI:** grounded rule/query engine over tenant data, labelled as such in
  every response. `LLM_API_KEY` is the future LLM hook.
- **Email:** password-reset email is a background-task hook (wire SMTP/Resend);
  `EXPOSE_RESET_TOKEN=true` is dev/test only.
- **Plans:** Starter ₹999 / Growth ₹1,999 / Pro ₹3,499 per month (annual = 10×),
  stored in DB and owner-adjustable via super-admin plans API.

Money is INR `Decimal`; GST is server-computed with CGST/SGST split and a
round-off line. Timestamps UTC ISO, UUID ids, pagination `?page&page_size`,
errors as `{detail}`.
