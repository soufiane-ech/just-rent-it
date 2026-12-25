-- =============================================================================
-- Just Rent It — database-level integrity, concurrency and authorization rules.
-- These rules are the LAST line of defence; the service layer enforces the same
-- rules first and translates errors into user-facing messages.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Inventory: peak allocation & anti-overbooking triggers
-- ---------------------------------------------------------------------------
-- Intervals are half-open [starts_at, ends_at). Returns the MAXIMUM number of units
-- simultaneously allocated (reservations holding stock + active availability blocks)
-- at any instant inside the given interval. Using the peak (not the sum) lets two
-- consecutive rentals share the same unit.
CREATE OR REPLACE FUNCTION jri_product_peak_allocation(
  p_product uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_exclude_item uuid DEFAULT NULL,
  p_exclude_block uuid DEFAULT NULL
) RETURNS integer
LANGUAGE sql STABLE AS $$
  WITH allocs AS (
    SELECT ri.quantity, ri.starts_at, ri.ends_at
      FROM reservation_items ri
     WHERE ri.product_id = p_product
       AND ri.allocates_stock
       AND tstzrange(ri.starts_at, ri.ends_at, '[)') && tstzrange(p_start, p_end, '[)')
       AND (p_exclude_item IS NULL OR ri.id <> p_exclude_item)
    UNION ALL
    SELECT ab.quantity, ab.starts_at, ab.ends_at
      FROM availability_blocks ab
     WHERE ab.product_id = p_product
       AND ab.cancelled_at IS NULL
       AND tstzrange(ab.starts_at, ab.ends_at, '[)') && tstzrange(p_start, p_end, '[)')
       AND (p_exclude_block IS NULL OR ab.id <> p_exclude_block)
  ),
  points AS (
    SELECT p_start AS p
    UNION
    SELECT a.starts_at FROM allocs a WHERE a.starts_at > p_start
  )
  SELECT COALESCE(MAX(load), 0)::integer
    FROM (
      SELECT (SELECT COALESCE(SUM(a.quantity), 0)
                FROM allocs a
               WHERE a.starts_at <= pt.p AND a.ends_at > pt.p) AS load
        FROM points pt
    ) loads;
$$;
--> statement-breakpoint

-- Serialises allocations per product with a row lock on `products`, then re-checks capacity
-- with a fresh snapshot. Concurrent confirmations for the same product therefore queue up and
-- the second one sees the first one's committed allocation.
CREATE OR REPLACE FUNCTION jri_enforce_product_capacity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_capacity integer;
  v_peak integer;
BEGIN
  IF TG_TABLE_NAME = 'reservation_items' THEN
    IF NOT NEW.allocates_stock THEN
      RETURN NEW;
    END IF;
  ELSIF NEW.cancelled_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT total_quantity - unavailable_quantity
    INTO v_capacity
    FROM products
   WHERE id = NEW.product_id
   FOR UPDATE;

  IF TG_TABLE_NAME = 'reservation_items' THEN
    v_peak := jri_product_peak_allocation(NEW.product_id, NEW.starts_at, NEW.ends_at, NEW.id, NULL);
  ELSE
    v_peak := jri_product_peak_allocation(NEW.product_id, NEW.starts_at, NEW.ends_at, NULL, NEW.id);
  END IF;

  IF v_peak + NEW.quantity > v_capacity THEN
    RAISE EXCEPTION 'JRI_INSUFFICIENT_STOCK'
      USING ERRCODE = 'P0001',
            DETAIL = format('capacity=%s allocated=%s requested=%s', v_capacity, v_peak, NEW.quantity);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER reservation_items_enforce_capacity
  BEFORE INSERT OR UPDATE OF quantity, starts_at, ends_at, allocates_stock, product_id
  ON reservation_items
  FOR EACH ROW EXECUTE FUNCTION jri_enforce_product_capacity();
--> statement-breakpoint

CREATE TRIGGER availability_blocks_enforce_capacity
  BEFORE INSERT OR UPDATE OF quantity, starts_at, ends_at, cancelled_at, product_id
  ON availability_blocks
  FOR EACH ROW EXECUTE FUNCTION jri_enforce_product_capacity();
--> statement-breakpoint

-- Prevent lowering a product's rentable capacity below already-committed future allocations.
CREATE OR REPLACE FUNCTION jri_guard_product_capacity_change() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_peak integer;
BEGIN
  IF (NEW.total_quantity - NEW.unavailable_quantity) < (OLD.total_quantity - OLD.unavailable_quantity) THEN
    v_peak := jri_product_peak_allocation(NEW.id, now(), 'infinity'::timestamptz, NULL, NULL);
    IF v_peak > (NEW.total_quantity - NEW.unavailable_quantity) THEN
      RAISE EXCEPTION 'JRI_CAPACITY_BELOW_ALLOCATIONS'
        USING ERRCODE = 'P0001',
              DETAIL = format('new_capacity=%s allocated=%s', NEW.total_quantity - NEW.unavailable_quantity, v_peak);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER products_guard_capacity_change
  BEFORE UPDATE OF total_quantity, unavailable_quantity ON products
  FOR EACH ROW EXECUTE FUNCTION jri_guard_product_capacity_change();
--> statement-breakpoint

-- Reservation items must belong to the same business as their product (cross-tenant guard).
CREATE OR REPLACE FUNCTION jri_check_item_business() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM products p WHERE p.id = NEW.product_id AND p.business_id = NEW.business_id) THEN
    RAISE EXCEPTION 'JRI_CROSS_BUSINESS_ITEM' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER reservation_items_check_business
  BEFORE INSERT OR UPDATE OF product_id, business_id ON reservation_items
  FOR EACH ROW EXECUTE FUNCTION jri_check_item_business();
--> statement-breakpoint

CREATE TRIGGER availability_blocks_check_business
  BEFORE INSERT OR UPDATE OF product_id, business_id ON availability_blocks
  FOR EACH ROW EXECUTE FUNCTION jri_check_item_business();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 2. Append-only history tables
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION jri_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'JRI_APPEND_ONLY: % is append-only', TG_TABLE_NAME USING ERRCODE = 'P0001';
END;
$$;
--> statement-breakpoint

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION jri_reject_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_truncate
  BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION jri_reject_mutation();
--> statement-breakpoint
CREATE TRIGGER business_status_events_append_only
  BEFORE UPDATE ON business_status_events
  FOR EACH ROW EXECUTE FUNCTION jri_reject_mutation();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 3. Analytics de-duplication (one view per visitor per target per day)
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX analytics_events_daily_dedupe_uq
  ON analytics_events (type, product_id, business_id, visitor_hash) NULLS NOT DISTINCT
  WHERE visitor_hash IS NOT NULL;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 4. Row-level security (defence in depth for private data)
-- The application sets, per transaction:
--   app.user_id  — the authenticated user id (from the server-side session)
--   app.context  — 'user' | 'system' | 'moderation'
-- Without these settings, private rows are invisible (deny by default).
-- Helper functions are SECURITY DEFINER (owned by the schema owner) so that policies
-- can consult authoritative tables without recursive RLS evaluation.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION jri_current_user_id() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.user_id', true), '') $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION jri_current_context() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT COALESCE(NULLIF(current_setting('app.context', true), ''), 'none') $$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION jri_is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = jri_current_user_id()
       AND u.role = 'admin'
       AND COALESCE(u.banned, false) = false
       AND u.deleted_at IS NULL
  )
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION jri_is_business_member(p_business uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM business_members m
     WHERE m.business_id = p_business AND m.user_id = jri_current_user_id()
  )
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION jri_can_access_conversation(p_conversation uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM conversations c
     WHERE c.id = p_conversation
       AND (
         c.customer_id = jri_current_user_id()
         OR EXISTS (SELECT 1 FROM business_members m
                     WHERE m.business_id = c.business_id AND m.user_id = jri_current_user_id())
       )
  )
$$;
--> statement-breakpoint

-- Exceptional moderation access: only an admin, only in the explicit 'moderation' context,
-- and only for a conversation that is the target of an open report. Audited by the service.
CREATE OR REPLACE FUNCTION jri_can_moderate_conversation(p_conversation uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jri_current_context() = 'moderation'
     AND jri_is_admin()
     AND EXISTS (
       SELECT 1 FROM reports r
        WHERE r.target_type = 'conversation'
          AND r.target_id = p_conversation::text
          AND r.status IN ('open', 'in_review')
     )
$$;
--> statement-breakpoint

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE conversation_participants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE verification_documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- conversations
CREATE POLICY conversations_select ON conversations FOR SELECT
  USING (
    jri_current_context() = 'system'
    OR customer_id = jri_current_user_id()
    OR jri_is_business_member(business_id)
    OR jri_can_moderate_conversation(id)
  );
--> statement-breakpoint
CREATE POLICY conversations_insert ON conversations FOR INSERT
  WITH CHECK (
    jri_current_context() = 'system'
    OR customer_id = jri_current_user_id()
    OR jri_is_business_member(business_id)
  );
--> statement-breakpoint
CREATE POLICY conversations_update ON conversations FOR UPDATE
  USING (jri_current_context() = 'system' OR customer_id = jri_current_user_id() OR jri_is_business_member(business_id))
  WITH CHECK (jri_current_context() = 'system' OR customer_id = jri_current_user_id() OR jri_is_business_member(business_id));
--> statement-breakpoint
CREATE POLICY conversations_delete ON conversations FOR DELETE
  USING (jri_current_context() = 'system');
--> statement-breakpoint

-- conversation_participants (read state)
CREATE POLICY conversation_participants_select ON conversation_participants FOR SELECT
  USING (jri_current_context() = 'system' OR jri_can_access_conversation(conversation_id) OR jri_can_moderate_conversation(conversation_id));
--> statement-breakpoint
CREATE POLICY conversation_participants_insert ON conversation_participants FOR INSERT
  WITH CHECK (jri_current_context() = 'system' OR jri_can_access_conversation(conversation_id));
--> statement-breakpoint
CREATE POLICY conversation_participants_update ON conversation_participants FOR UPDATE
  USING (jri_current_context() = 'system' OR user_id = jri_current_user_id())
  WITH CHECK (jri_current_context() = 'system' OR user_id = jri_current_user_id());
--> statement-breakpoint
CREATE POLICY conversation_participants_delete ON conversation_participants FOR DELETE
  USING (jri_current_context() = 'system');
--> statement-breakpoint

-- messages
CREATE POLICY messages_select ON messages FOR SELECT
  USING (jri_current_context() = 'system' OR jri_can_access_conversation(conversation_id) OR jri_can_moderate_conversation(conversation_id));
--> statement-breakpoint
CREATE POLICY messages_insert ON messages FOR INSERT
  WITH CHECK (
    jri_current_context() = 'system'
    OR (jri_can_access_conversation(conversation_id) AND sender_id = jri_current_user_id())
  );
--> statement-breakpoint
CREATE POLICY messages_update ON messages FOR UPDATE
  USING (jri_current_context() = 'system' OR jri_can_moderate_conversation(conversation_id))
  WITH CHECK (jri_current_context() = 'system' OR jri_can_moderate_conversation(conversation_id));
--> statement-breakpoint
CREATE POLICY messages_delete ON messages FOR DELETE
  USING (jri_current_context() = 'system');
--> statement-breakpoint

-- notifications: anyone may CREATE a notification for a recipient (side effect of a legitimate
-- action), but only the recipient can read or update it.
CREATE POLICY notifications_select ON notifications FOR SELECT
  USING (jri_current_context() = 'system' OR user_id = jri_current_user_id());
--> statement-breakpoint
CREATE POLICY notifications_insert ON notifications FOR INSERT
  WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY notifications_update ON notifications FOR UPDATE
  USING (jri_current_context() = 'system' OR user_id = jri_current_user_id())
  WITH CHECK (jri_current_context() = 'system' OR user_id = jri_current_user_id());
--> statement-breakpoint
CREATE POLICY notifications_delete ON notifications FOR DELETE
  USING (jri_current_context() = 'system' OR user_id = jri_current_user_id());
--> statement-breakpoint

-- verification documents: owning business members and administrators only.
CREATE POLICY verification_documents_select ON verification_documents FOR SELECT
  USING (jri_current_context() = 'system' OR jri_is_admin() OR jri_is_business_member(business_id));
--> statement-breakpoint
CREATE POLICY verification_documents_insert ON verification_documents FOR INSERT
  WITH CHECK (jri_current_context() = 'system' OR jri_is_business_member(business_id));
--> statement-breakpoint
CREATE POLICY verification_documents_delete ON verification_documents FOR DELETE
  USING (jri_current_context() = 'system' OR jri_is_business_member(business_id));
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 5. Least-privilege grants for the runtime application role
-- The runtime login (e.g. `jri_app`) must be a member of `jri_app_role`, must NOT own
-- the tables (owners bypass RLS) and must not be a superuser / BYPASSRLS role.
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jri_app_role') THEN
    CREATE ROLE jri_app_role NOLOGIN;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO jri_app_role;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO jri_app_role;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO jri_app_role;
--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO jri_app_role;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM jri_app_role;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON business_status_events FROM jri_app_role;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO jri_app_role;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO jri_app_role;
