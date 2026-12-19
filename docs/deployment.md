# EasyBillz — Deployment & Go-Live Checklist

> Free-tier hosting (Vercel + Render + Supabase): see `DEPLOY.md` at the repo root. This document remains the full go-live checklist.

## Topology

- **Frontend:** Next.js production build (`npm run build` + `npm run start`,
  or any Node host / Vercel-style platform). Set
  `NEXT_PUBLIC_API_URL=https://api.your-domain.example` at build time.
- **Backend:** FastAPI via uvicorn behind HTTPS (reverse proxy or PaaS).
  WebSockets (`/ws/*`) must be proxied with upgrade support for the KDS
  live feed; the UI falls back to polling if WS is unavailable.
- **Database:** Supabase Postgres. SQLite is dev/test only.

## 1. Database (Supabase)

1. Create the Supabase project; note the Postgres connection string
   (session/pooled connection suitable for a long-running backend).
2. Set `DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>:5432/postgres`
   in the backend environment (never commit it).
3. Run migrations from `backend/`:
   `alembic upgrade head`
   (0001 initial schema, 0002 loyalty ledger; future revisions are explicit).
4. Run `backend/supabase/rls.sql` in the Supabase SQL editor. The backend
   connects with the service/postgres role and enforces tenancy in code;
   RLS blocks direct anon/authenticated PostgREST access to tenant tables.
5. Do **not** run `python seed.py` in production — it creates demo tenants
   and known-password accounts. Create the first super admin and plans via
   a one-off script/console instead, with a strong unique password.

## 2. Backend environment

| Variable | Production value |
|---|---|
| `DATABASE_URL` | Supabase Postgres (above) |
| `JWT_SECRET` | Long random secret, unique per environment |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | e.g. `1440` (24h) or shorter |
| `CORS_ORIGINS` | Exact frontend origin(s), comma-separated |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Live keys after KYC (see §4) |
| `ALLOW_DEMO_SUBSCRIPTION_CHANGE` | `false` (must stay false live) |
| `EXPOSE_RESET_TOKEN` | `false` (must stay false live) |
| `ENVIRONMENT` | `production` |
| `RATE_LIMIT_PER_MINUTE` / `PUBLIC_RATE_LIMIT_PER_MINUTE` | Tune to traffic; public QR is stricter |

Run: `uvicorn app.main:app --host 0.0.0.0 --port 8000` (behind HTTPS).
Verify `GET /health` and `GET /docs` (consider restricting `/docs` at the
proxy if you do not want public API docs).

## 3. Frontend environment

| Variable | Production value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://api.your-domain.example` (no `/api` suffix) — baked in at build time, rebuild after changing |

Build and run: `npm install && npm run build && npm run start` (port 3000),
or deploy the build to your Node platform. Verify landing, login, and a QR
menu URL (`/qr/<branch-code>`) over HTTPS.

## 4. Payments (launch blocker until done)

1. Complete Razorpay KYC for the business; create live keys.
2. Set `RAZORPAY_KEY_ID/SECRET` in the backend environment.
3. Implement/verify the checkout + webhook flow end-to-end in Razorpay test
   mode first: subscription change must only activate the plan after a
   verified payment webhook; QR online payment must confirm the order only
   after capture. Until this is verified, keep the honest
   `payment_required` / pay-at-counter behaviour.
4. Confirm GST invoicing for subscription fees with your accountant.

## 5. Email (launch blocker until done)

Wire SMTP/Resend into the password-reset background hook
(`backend/app/api/auth.py::_send_reset_email`) and test a full
forgot → reset round trip. Keep `EXPOSE_RESET_TOKEN=false` live.

## 6. Pre-launch verification

- [ ] `python -m pytest tests -q` green (backend)
- [ ] `npm run typecheck` + `npm run build` green (frontend)
- [ ] Register a fresh restaurant end-to-end; POS order + payment; KOT
      advance on KDS; QR menu order + tracking; reports CSV; AI question
- [ ] Super-admin: tenants, plan price change, view-as (audit-logged)
- [ ] Seed/demo accounts and data absent from production DB
- [ ] `JWT_SECRET` rotated from any dev value; `.env` files not in git
- [ ] HTTPS everywhere; CORS limited to the real frontend origin
- [ ] Backups enabled on Supabase; restore tested once
- [ ] Legal: terms, privacy, refund/cancellation, GST invoice format
      reviewed by Indian counsel/accountant
- [ ] Plan prices confirmed (defaults Starter ₹999 / Growth ₹1,999 /
      Pro ₹3,499, annual = 10× — owner-adjustable in Super Admin → Plans)

## Rollback notes

- Frontend: redeploy the previous build (stateless).
- Backend: redeploy previous code; run `alembic downgrade` only for
  migrations whose downgrade is data-safe (0002 drops the loyalty table).
- Database: restore from Supabase backup/PITR if a migration corrupts data;
  take a manual snapshot before each production migration.
