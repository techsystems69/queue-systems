-- ══════════════════════════════════════════════════════════════
-- Distributor-controlled limits, TV board columns, counter history
-- ══════════════════════════════════════════════════════════════
-- 1. Per-customer ceilings for hotel counters, school kiosks and TV screens
--    (school departments/counters already have theirs). Counted per branch.
-- 2. customers.display_columns — the TV board's column layout, edited only from
--    the distributor panel. NULL = the standard board.
-- 3. queue_entries records which counter took, prepared and served each order,
--    plus the values staff type for custom board columns.
-- 4. Counter-wise daily history for both products.
--
-- ⚠ Apply this BEFORE deploying the web build that ships with it.
-- Re-runnable.

BEGIN;

-- ── 1 + 2. Limits and board layout ────────────────────────────

-- NULL = follow plans.max_screens_per_branch, as before.
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS max_screens int
  CHECK (max_screens IS NULL OR max_screens >= 0);

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS display_columns jsonb;

-- The backfills run only when the column is first added, so a re-run never
-- overwrites a number the distributor has since changed. Existing tenants keep
-- exactly what they run today and cannot add more until sold more.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'customers'
       AND column_name = 'max_business_counters'
  ) THEN
    ALTER TABLE public.customers
      ADD COLUMN max_business_counters int NOT NULL DEFAULT 1
      CHECK (max_business_counters >= 0);

    UPDATE public.customers c
       SET max_business_counters = GREATEST(1, COALESCE((
             SELECT max(per_branch.n) FROM (
               SELECT count(*) AS n FROM public.counters
                WHERE customer_id = c.id AND is_active
                GROUP BY branch_id
             ) per_branch
           ), 0));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'customers'
       AND column_name = 'max_school_kiosks'
  ) THEN
    ALTER TABLE public.customers
      ADD COLUMN max_school_kiosks int NOT NULL DEFAULT 0
      CHECK (max_school_kiosks >= 0);

    UPDATE public.customers c
       SET max_school_kiosks = COALESCE((
             SELECT max(per_branch.n) FROM (
               SELECT count(*) AS n FROM public.school_kiosks
                WHERE customer_id = c.id AND is_active
                GROUP BY branch_id
             ) per_branch
           ), 0);
  END IF;
END $$;

-- ── 3. Who handled each hotel order ───────────────────────────
-- No foreign key to counters on purpose: counters are hard-deleted, and a
-- day's history must keep saying who did the work. The name is a snapshot for
-- that case.
ALTER TABLE public.queue_entries
  ADD COLUMN IF NOT EXISTS custom_fields      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS order_counter_id   uuid,
  ADD COLUMN IF NOT EXISTS order_counter_name text,
  ADD COLUMN IF NOT EXISTS prep_counter_id    uuid,
  ADD COLUMN IF NOT EXISTS prep_counter_name  text,
  ADD COLUMN IF NOT EXISTS prepared_at        timestamptz,
  ADD COLUMN IF NOT EXISTS serve_counter_id   uuid,
  ADD COLUMN IF NOT EXISTS serve_counter_name text;

CREATE INDEX IF NOT EXISTS queue_entries_branch_completed_idx
  ON public.queue_entries(branch_id, completed_at);
CREATE INDEX IF NOT EXISTS queue_entries_branch_joined_idx
  ON public.queue_entries(branch_id, joined_at);

-- ── 4. Counter-wise daily history ─────────────────────────────
-- Aggregated in the database: a month of a busy branch is far past the API's
-- 1000-row page, and a silently truncated count is worse than none.

CREATE OR REPLACE FUNCTION public.get_counter_history(
  p_branch_id uuid,
  p_from      date,
  p_to        date,
  p_timezone  text
)
RETURNS TABLE (
  service_date date,
  counter_id   uuid,
  counter_name text,
  orders       int,
  prepared     int,
  served       int
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH events AS (
    SELECT (e.joined_at AT TIME ZONE p_timezone)::date AS d,
           e.order_counter_id AS cid, e.order_counter_name AS cname,
           1 AS orders, 0 AS prepared, 0 AS served
      FROM public.queue_entries e
     WHERE e.branch_id = p_branch_id AND e.order_counter_id IS NOT NULL
       AND e.joined_at >= (p_from::timestamp AT TIME ZONE p_timezone)
       AND e.joined_at <  ((p_to + 1)::timestamp AT TIME ZONE p_timezone)
    UNION ALL
    SELECT (e.prepared_at AT TIME ZONE p_timezone)::date,
           e.prep_counter_id, e.prep_counter_name, 0, 1, 0
      FROM public.queue_entries e
     WHERE e.branch_id = p_branch_id AND e.prep_counter_id IS NOT NULL
       AND e.prepared_at >= (p_from::timestamp AT TIME ZONE p_timezone)
       AND e.prepared_at <  ((p_to + 1)::timestamp AT TIME ZONE p_timezone)
    UNION ALL
    -- Includes completions with no counter (done from the dashboard, or from
    -- before this migration) so the day's total still adds up.
    SELECT (e.completed_at AT TIME ZONE p_timezone)::date,
           e.serve_counter_id, e.serve_counter_name, 0, 0, 1
      FROM public.queue_entries e
     WHERE e.branch_id = p_branch_id AND e.status = 'completed'
       AND e.completed_at >= (p_from::timestamp AT TIME ZONE p_timezone)
       AND e.completed_at <  ((p_to + 1)::timestamp AT TIME ZONE p_timezone)
  )
  SELECT ev.d, ev.cid,
         COALESCE(max(c.name), max(ev.cname)),
         sum(ev.orders)::int, sum(ev.prepared)::int, sum(ev.served)::int
    FROM events ev
    LEFT JOIN public.counters c ON c.id = ev.cid
   GROUP BY ev.d, ev.cid
   ORDER BY ev.d DESC, 3;
$$;

CREATE OR REPLACE FUNCTION public.get_school_counter_history(
  p_branch_id uuid,
  p_from      date,
  p_to        date
)
RETURNS TABLE (
  service_date date,
  counter_id   uuid,
  served       int,
  no_show      int,
  transferred  int
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  -- served/no-show come from the token itself, not the activity log: calling
  -- the next token closes the previous one inside call_next_school_token
  -- without writing a 'served' log line.
  WITH events AS (
    SELECT t.service_date AS d, t.counter_id AS cid,
           (t.status = 'served')::int  AS served,
           (t.status = 'no-show')::int AS no_show,
           0 AS transferred
      FROM public.school_tokens t
     WHERE t.branch_id = p_branch_id AND t.counter_id IS NOT NULL
       AND t.status IN ('served', 'no-show')
       AND t.service_date BETWEEN p_from AND p_to
    UNION ALL
    SELECT t.service_date, l.counter_id, 0, 0, 1
      FROM public.school_activity_logs l
      JOIN public.school_tokens t ON t.id = l.token_id
     WHERE l.branch_id = p_branch_id AND l.type = 'transferred'
       AND l.counter_id IS NOT NULL
       AND t.service_date BETWEEN p_from AND p_to
  )
  SELECT d, cid, sum(served)::int, sum(no_show)::int, sum(transferred)::int
    FROM events
   GROUP BY d, cid
   ORDER BY d DESC;
$$;

REVOKE ALL ON FUNCTION public.get_counter_history(uuid, date, date, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_school_counter_history(uuid, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_counter_history(uuid, date, date, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_school_counter_history(uuid, date, date) TO service_role;

-- ── Make the limits actually ours ─────────────────────────────
-- Every write to these tables goes through the app's service-role client. A
-- tenant's own session has no reason to write them directly, and if it could,
-- it could raise its own ceiling or insert past it.
REVOKE INSERT, UPDATE, DELETE ON public.customers     FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.screens       FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.counters      FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.school_kiosks FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
