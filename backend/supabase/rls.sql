-- EasyBillz — Supabase Row Level Security (defense in depth)
-- The FastAPI backend is the ONLY business layer and enforces tenancy in code.
-- It connects with the service/postgres role (bypasses RLS). These policies
-- protect against direct PostgREST/anon-key access: anon/authenticated roles
-- get NO access unless app.org_id is set to the row's organization.
-- Run in Supabase SQL editor AFTER alembic upgrade head.

-- Tenant tables (all carry org_id)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'branches','menu_categories','menu_products','menu_branch_overrides',
    'restaurant_tables','orders','payments','kitchen_stations','kitchen_tickets',
    'cash_sessions','ingredients','stock','stock_batches','wastage',
    'stock_transfers','recipes','suppliers','purchase_orders','grns',
    'purchase_invoices','supplier_payments','purchase_returns',
    'expense_categories','expenses','employees','attendance','shifts',
    'customers','coupons','feedback','loyalty_transactions','subscription_payments','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON public.%I FOR ALL '
      'USING (org_id::text = current_setting(''app.org_id'', true)) '
      'WITH CHECK (org_id::text = current_setting(''app.org_id'', true))', t);
  END LOOP;
END $$;

-- Platform tables: no direct client access at all (backend service role only)
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
-- (no policies => anon/authenticated denied; service role bypasses RLS)

-- Optional: read-only public plans for pricing page via anon key
DROP POLICY IF EXISTS plans_public_read ON public.plans;
CREATE POLICY plans_public_read ON public.plans FOR SELECT USING (is_active = true);
