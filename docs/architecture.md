# EasyBillz — Architecture

## Overview

```
┌────────────────────────────┐        REST /api/*  +  WebSocket /ws/*
│  Next.js frontend (:3000)  │ ─────────────────────────────────────┐
│  App Router, TS strict     │                                      ▼
│  Tailwind, TanStack Query, │                        ┌────────────────────────────┐
│  Zustand, RHF + Zod        │                        │  FastAPI backend (:8000)   │
└────────────────────────────┘                        │  ONLY business layer       │
┌────────────────────────────┐                        │  auth · permissions ·      │
│  Guest phone (QR menu)     │ ── public /api/public ─▶│  tenancy · billing/GST ·   │
└────────────────────────────┘                        │  KOT · inventory · reports │
                                                      │  AI query engine/LLM tools · audit   │
                                                      └─────────────┬──────────────┘
                                                                    │ SQLAlchemy 2.x
                                                      ┌─────────────▼──────────────┐
                                                      │  SQLite (dev/test)         │
                                                      │  Supabase Postgres (prod)  │
                                                      │  + RLS defense in depth    │
                                                      └────────────────────────────┘
```

## Frontend (`frontend/`)

- Next.js App Router, TypeScript strict, Tailwind CSS. Light premium theme
  (brand `#6D4AFF`, secondary `#9878FF`, accent `#F97316`, bg `#F8F9FC`),
  Plus Jakarta Sans + Inter, dark-mode toggle. Supplied logo
  (`public/logo.png`, wide wordmark) is used untouched at its natural aspect.
- Routes: landing `/`, `/login`, `/register` (wizard), `/forgot-password`,
  app shell pages (`/dashboard`, `/pos`, `/orders`, `/orders/[id]`,
  `/tables`, `/kitchen`, `/menu`, `/menu/products/new|[id]`, `/inventory`,
  `/purchases`, `/expenses`, `/employees`, `/customers`, `/coupons`,
  `/reports`, `/ai-assistant`, `/branches`, `/settings`, `/subscription`),
  public QR `/qr/[branchCode]`, super-admin `/superadmin/*`.
- Data: TanStack Query against `NEXT_PUBLIC_API_URL` + `/api`. JWT and
  super-admin view-as org are kept in `localStorage` and sent as
  `Authorization: Bearer …` / `X-View-As-Org`. Branch switcher and profile
  dropdown live in the header; nav is role-based. No mock data anywhere —
  empty states are honest.
- Kitchen KDS subscribes to `ws://…/ws/kitchen?token=…` (no `/api` prefix)
  and falls back to 10s polling.
- Add/edit flows for data-heavy modules are full pages (shared `CrudPage`
  resource definitions per module), not modals.

## Backend (`backend/`)

- FastAPI + Pydantic v2. Routers per domain in `app/api/` (auth, org,
  dashboard, menu, orders, kitchen, inventory, purchases, finance,
  customers, public, reports, ai, superadmin, subscription, ws), business
  logic in `app/services/` (billing/GST, orders+KOT, inventory deduction,
  analytics, reports, AI, plans, audit), SQLAlchemy models in `app/models/`.
- Money is INR `Decimal`; GST is computed server-side with CGST/SGST split
  and a round-off line. Prices always come from the DB (branch overrides
  applied), never from the client. Variant `price` is the absolute selling
  price for that variant; add-on `price` is added per unit.
- Pagination `?page&page_size`, errors as `{detail}`, UUID ids, UTC ISO
  timestamps.
- Rate limiting middleware (tighter on public QR endpoints), CORS from env.

## Auth, tenancy, permissions

- JWT bearer tokens (HS256, `JWT_SECRET`). Roles: `super_admin`, `owner`,
  `manager`, `cashier`, `kitchen`, `waiter` with a server-side permission
  matrix (`app/core/permissions.py`) checked on every endpoint.
- Organization = tenant; branches belong to an org. The effective tenant is
  derived from the token — client-supplied `org_id` is ignored and branch
  ids are validated against the tenant and the user's assigned branches
  (`branch_ids`, empty = all org branches for owner/super-admin flows).
  Cross-tenant access returns 403/404 and is covered by tests.
- Master data with `branch_id = NULL` (menu categories/products,
  ingredients, suppliers, expense categories, recipes…) is org-wide and
  visible in every branch; rows pinned to another branch stay hidden.
- Super admin has no tenant of its own: tenant data is only reachable with
  the `X-View-As-Org: <org_id|slug>` header, and every such request is
  audit-logged. Without view-as, tenant list endpoints that the app shell
  polls (e.g. `/branches`) return empty rather than erroring.
- Sensitive actions (login, refunds, cancellations, view-as, plan/tenant
  changes, CRUD writes) write `audit_logs` rows.

## Real-time

WebSocket rooms are per-organization (`app/ws/manager.py`). Order creation
broadcasts `order.created` with the order + generated KOTs; payments and
status changes broadcast `order.payment` / `order.status`. Endpoints:
`/ws/kitchen?token=<JWT>` and `/ws/orders?token=<JWT>`.

## Database

- SQLAlchemy 2.x models, Alembic migrations (`0001_initial`,
  `0002_loyalty`). Dev/test: SQLite file. Production: Supabase Postgres via
  `DATABASE_URL=postgresql+psycopg://…`.
- The backend connects with the service/postgres role (bypasses RLS) and
  enforces tenancy in code. `backend/supabase/rls.sql` enables RLS on all
  tenant tables so direct anon/authenticated PostgREST access is blocked
  unless `app.org_id` matches the row's organization; platform tables
  (users, plans, feature flags) get no direct client access.
- Order line items, variants/add-ons, recipe lines and supplier price lists
  are JSON columns (snapshotted at order time for billing integrity).

## Honest placeholders (config-gated)

- **Payments:** Razorpay keys unset ⇒ subscription change returns
  `payment_required` without changing the plan; QR orders are
  pay-at-counter. No fake payment success anywhere.
- **AI:** grounded rule/query engine over tenant data, labelled
  `engine: "rule-based"` in every response; `LLM_API_KEY` is the future hook.
- **Email:** password-reset sending is a background-task hook awaiting
  SMTP/Resend wiring; reset tokens are only exposed with
  `EXPOSE_RESET_TOKEN=true` (dev/test).

## AI assistant

`app/services/ai.py` is a grounded query engine over tenant rows: it parses
intent, period (today/yesterday/week/month/last-N-days/custom ranges),
branch and named entities (items, categories, employees, customers,
suppliers), then runs authorized handlers that return a narrative plus a
report card (KPIs/table/chart/insights), follow-up suggestions and a
conversation `context` the client passes back. Role restrictions are
enforced per intent before any data is read; every query is audit-logged
(`ai.query`). When `AI_API_KEY` is configured, an OpenAI-compatible LLM
answers through tool/function calls mapped to the same handlers — it never
touches the database — and any LLM failure falls back to the built-in
engine with an honest `engine` field. Details: `docs/ai-assistant.md`.
