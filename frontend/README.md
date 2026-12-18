# EasyBillz Frontend

Next.js (App Router) + TypeScript strict + Tailwind + shadcn-style primitives,
Framer Motion, Lucide, TanStack Query, Zustand, React Hook Form + Zod.

## Run (Windows PowerShell)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                          # http://localhost:3000
```

Production: `npm run build` then `npm run start`.
Type check: `npm run typecheck`.

The backend must be running at `NEXT_PUBLIC_API_URL` (default
`http://localhost:8000`); all data comes from its `/api` endpoints per
`../docs/CONTRACT.md`. No mock/fake data is used anywhere — empty states are
honest until real data exists.

## Notes
- Light theme primary (#6D4AFF brand, #F97316 accent), dark toggle in header/profile.
- Branch switcher + profile dropdown in header; role-based sidebar nav.
- Super-admin "view as" sends `X-View-As-Org` and shows a banner until exited.
- Kitchen KDS uses WebSocket `/api/ws/kitchen?token=` with 10s polling fallback.
- Payment collection (subscription/QR) is config-gated on the backend; UI copy
  says so honestly (pay at counter / no charge until gateway configured).
