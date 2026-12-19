# EasyBillz — Free Deployment Guide

Topology (all free tiers):

| Part | Host | Config in repo |
|---|---|---|
| Frontend (Next.js 15) | Vercel Hobby | `frontend/vercel.json`, Root Directory = `frontend` |
| Backend (FastAPI + WebSockets) | Render free web service (Singapore) | `render.yaml` (Blueprint, rootDir `backend`) |
| Database (Postgres) | Supabase free project | `DATABASE_URL` set in Render dashboard only |

Order matters: **Supabase → Render backend → Vercel frontend → update CORS**.
The frontend needs the backend URL at build time, and the backend needs the
frontend origin for CORS, so one small update at the end is expected.

> Prerequisite: this branch (`easybillz-v1`) must be pushed to GitHub first;
> both Vercel and Render deploy from the GitHub repo. If you later merge to
> `main`, change `branch:` in `render.yaml` and the production branch in
> Vercel project settings.

## 1. Supabase (database)

1. Create a free Supabase project (region: Mumbai `ap-south-1` if offered).
   Save the database password in your password manager — not in git/chat.
2. Project Settings → Database → Connection string → **Session pooler**
   (host like `aws-*.pooler.supabase.com`, port `5432`). Use this one:
   - the direct connection is IPv6-only on free projects and Render may not
     reach it;
   - the transaction pooler (port `6543`) can break prepared statements.
   The backend rewrites `postgresql://…` to the psycopg driver automatically.
   URL-encode special characters in the password (`@` → `%40`, etc.).
3. Run migrations **before** the backend first boots against this database
   (the backend also runs `create_all` on startup; if it boots first, run
   `alembic stamp head` instead of `upgrade head` afterwards). From your
   Windows laptop, in PowerShell:

   ```powershell
   cd backend
   $env:DATABASE_URL = "<paste session-pooler connection string>"
   .venv\Scripts\python -m alembic upgrade head
   ```

4. In the Supabase SQL editor, run `backend/supabase/rls.sql` (blocks direct
   anon/authenticated PostgREST access; the backend enforces tenancy).
5. Do **not** run `seed.py` against production — it creates demo tenants with
   known-password accounts. Restaurants self-register from the UI. To create
   your super admin, run this once locally with `DATABASE_URL` set as above
   and a strong password in `SUPERADMIN_PASSWORD`:

   ```powershell
   $env:SUPERADMIN_PASSWORD = "<strong unique password>"
   .venv\Scripts\python -c "import os; from app.db.session import SessionLocal; from app.models import User; from app.core.security import hash_password; db=SessionLocal(); db.add(User(org_id=None, name='EasyBillz Super Admin', email='you@example.com', password_hash=hash_password(os.environ['SUPERADMIN_PASSWORD']), role='super_admin', branch_ids=[])); db.commit()"
   ```

## 2. Render (backend)

1. Render dashboard → New → **Blueprint** → connect the GitHub repo. Render
   reads `render.yaml` and creates one free web service,
   `easybillz-backend`, rootDir `backend`:
   - Build: `pip install -r requirements.txt`
   - Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     (`$PORT` is injected by Render — never hard-code a port)
   - Health check: `GET /health` (already implemented)
2. When prompted for the `sync: false` variables, fill in (names only are in
   git; values live only in the Render dashboard):

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Supabase session-pooler string from §1 |
   | `JWT_SECRET` | Long random secret (e.g. 64 hex chars), unique to production |
   | `CORS_ORIGINS` | Temporarily `http://localhost:3000`; replaced in §4 |
   | `SEED_PASSWORD` | Strong random value (seed is never run in prod) |
   | `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Leave blank until live keys + KYC |
   | `AI_API_KEY` | Optional; blank = built-in AI engine |

   The remaining variables in `render.yaml` are safe non-secret defaults
   (`ENVIRONMENT=production`, `ALLOW_DEMO_SUBSCRIPTION_CHANGE=false`,
   `EXPOSE_RESET_TOKEN=false`, rate limits, AI base URL/model).
3. Deploy, then verify `https://easybillz-backend.onrender.com/health`
   returns `{"status":"ok",...}` (your actual subdomain may differ — copy it
   from the Render dashboard). First boot creates any missing tables and the
   subscription plans.

### WebSockets

`/ws/kitchen` and `/ws/orders` run on the same Render service/port
(`uvicorn[standard]` includes the websockets library; Render supports WS
upgrade on web services). The frontend derives `wss://…` from
`NEXT_PUBLIC_API_URL` automatically — no extra config. Notes: the connection
manager is in-memory, which is correct for the single free instance (scaling
to multiple instances later needs Redis pub/sub); when the free service
sleeps, sockets drop and the kitchen UI falls back to 10s polling and
reconnects every 8s.

## 3. Vercel (frontend)

1. Vercel dashboard → Add New → Project → import the same GitHub repo.
2. **Root Directory: `frontend`** (this is the step people miss — without it
   Vercel builds the repo root and fails). Framework preset: Next.js
   (`frontend/vercel.json` already pins framework, `npm ci`,
   `npm run build`).
3. Environment variable (Production + Preview):

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://easybillz-backend.onrender.com` (your Render URL, no trailing slash, no `/api`) |

   `NEXT_PUBLIC_*` values are baked in at build time — after changing it,
   redeploy the frontend.
4. Deploy. Note your production URL, e.g. `https://easybillz.vercel.app`.

## 4. Connect them (CORS)

1. Render → `easybillz-backend` → Environment → set
   `CORS_ORIGINS=https://easybillz.vercel.app` (exact origin, no trailing
   slash; comma-separate if you add a custom domain, and add Vercel preview
   origins only if you need previews to call the API).
2. Redeploy/restart the Render service (env changes restart it).
3. Smoke test: open the Vercel URL → register a restaurant → login → POS
   order → kitchen page shows **Live** (WebSocket) → QR menu URL loads.

## Free-tier caveats (read before promising this to a client)

- **Render free sleeps** after ~15 minutes without traffic; the next request
  takes ~50 seconds or more to wake. The first login/POS action of the day
  will feel broken. 750 free instance-hours/month, single instance, 512 MB
  RAM, ephemeral filesystem (anything written to disk is lost — that's why
  the DB is Supabase, never SQLite in production).
- **Supabase free** pauses the project after ~1 week of inactivity (manual
  unpause in dashboard, no data loss) and caps DB at 500 MB.
- **Vercel Hobby** is licensed for personal/non-commercial use; a commercial
  SaaS should move to Vercel Pro (or another host) once paying customers
  onboard. Bandwidth/build limits also apply.
- No custom-domain SSL issues (both provide HTTPS), but email/password-reset
  sending, Razorpay live payments, and legal pages remain launch blockers
  from `docs/deployment.md` — free hosting does not change those.
- Upgrade path when revenue starts: Render paid instance (no sleep) first,
  then Supabase Pro, then Vercel Pro. No code changes needed for any of them.

## Local verification commands

```powershell
# Backend (from backend\)
.venv\Scripts\python -m pytest tests -q
$env:PORT = "8000"; .venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port $env:PORT
# then open http://localhost:8000/health

# Frontend (from frontend\)
npm ci
npm run build
```
