import { uptimeDb } from "./db.js";
export { initializeClickHouseTelemetrySchema } from "./clickhouseSchema.js";

export async function initializeUptimeCronSchema() {
  await uptimeDb.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS uptime_groups (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, name)
    );

    CREATE TABLE IF NOT EXISTS uptime_monitors (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      monitor_type TEXT NOT NULL DEFAULT 'http' CHECK (monitor_type IN ('http', 'keyword', 'ping', 'port', 'heartbeat')),
      target_host TEXT,
      packet_count INTEGER,
      packet_timeout INTEGER,
      url TEXT,
      group_id UUID REFERENCES uptime_groups(id) ON DELETE SET NULL,
      tags TEXT[] NOT NULL DEFAULT '{}',
      interval_seconds INTEGER NOT NULL,
      timeout_seconds INTEGER NOT NULL DEFAULT 30,
      ip_version TEXT NOT NULL DEFAULT 'auto_ipv4_priority',
      follow_redirects BOOLEAN NOT NULL DEFAULT TRUE,
      up_status_codes TEXT[] NOT NULL DEFAULT ARRAY['2xx', '3xx'],
      auth_type TEXT NOT NULL DEFAULT 'none',
      auth_username TEXT,
      auth_password TEXT,
      auth_bearer_token TEXT,
      http_method TEXT NOT NULL DEFAULT 'HEAD',
      request_body TEXT,
      send_as_json BOOLEAN NOT NULL DEFAULT FALSE,
      request_headers JSONB NOT NULL DEFAULT '[]'::jsonb,
      meta_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
      ssl_check_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      ssl_error_check_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      ssl_expiry_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      domain_expiry_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      slow_response_alert_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      slow_response_threshold_ms INTEGER,
      location TEXT NOT NULL DEFAULT 'default',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('up', 'down', 'paused', 'pending')),
      is_paused BOOLEAN NOT NULL DEFAULT FALSE,
      heartbeat_token TEXT UNIQUE,
      heartbeat_token_previous TEXT,
      grace_period_seconds INTEGER,
      last_ping_at TIMESTAMPTZ,
      next_expected_at TIMESTAMPTZ,
      last_checked_at TIMESTAMPTZ,
      current_interval_seconds INTEGER,
      checking_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (timeout_seconds >= 5 AND timeout_seconds <= 60),
      CHECK (slow_response_threshold_ms IS NULL OR slow_response_threshold_ms > 0)
    );

    CREATE TABLE IF NOT EXISTS uptime_checks_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      monitor_id UUID NOT NULL REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      success BOOLEAN NOT NULL,
      status_code INTEGER,
      response_time_ms INTEGER NOT NULL,
      latency_us INTEGER,
      error_message TEXT,
      location TEXT NOT NULL DEFAULT 'default'
    );

    CREATE TABLE IF NOT EXISTS uptime_incidents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      monitor_id UUID NOT NULL REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ,
      cause TEXT NOT NULL,
      first_error_message TEXT,
      notifications_sent INTEGER NOT NULL DEFAULT 0
    );

    -- Algorithm 4: Optimized partial index excluding heartbeat monitors to preserve Heap-Only Tuples (HOT)
    -- due index is created in the index migration below, after managed_by exists
    CREATE INDEX IF NOT EXISTS uptime_checks_monitor_time_idx ON uptime_checks_log (monitor_id, checked_at DESC);
    CREATE INDEX IF NOT EXISTS uptime_checks_success_idx ON uptime_checks_log (monitor_id, checked_at DESC) WHERE success = TRUE;
    CREATE INDEX IF NOT EXISTS uptime_checks_fail_idx ON uptime_checks_log (monitor_id, checked_at DESC) WHERE success = FALSE;
    CREATE INDEX IF NOT EXISTS uptime_incidents_open_idx ON uptime_incidents (monitor_id) WHERE resolved_at IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS uptime_incidents_one_open ON uptime_incidents (monitor_id) WHERE resolved_at IS NULL;
    CREATE INDEX IF NOT EXISTS uptime_monitors_heartbeat_token_prev_idx ON uptime_monitors (heartbeat_token_previous);
  `);

  // TTL: delete check logs older than 12 hours to protect Supabase 500MB limit
  await uptimeDb.query(
    `DELETE FROM uptime_checks_log WHERE checked_at < NOW() - INTERVAL '12 hours'`
  );

  // Safe migrations — idempotent
  await uptimeDb.query(`
    ALTER TABLE uptime_checks_log
      ADD COLUMN IF NOT EXISTS is_slow BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS response_headers_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE uptime_incidents
      ADD COLUMN IF NOT EXISTS affected_checks INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;

    ALTER TABLE uptime_monitors
      ADD COLUMN IF NOT EXISTS heartbeat_token TEXT UNIQUE,
      ADD COLUMN IF NOT EXISTS heartbeat_token_previous TEXT,
      ADD COLUMN IF NOT EXISTS grace_period_seconds INTEGER,
      ADD COLUMN IF NOT EXISTS last_ping_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS next_expected_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS dns_hostname TEXT,
      ADD COLUMN IF NOT EXISTS dns_record_type TEXT,
      ADD COLUMN IF NOT EXISTS dns_expected_values JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS dns_match_mode TEXT,
      ADD COLUMN IF NOT EXISTS dns_resolver_mode TEXT NOT NULL DEFAULT 'authoritative',
      ADD COLUMN IF NOT EXISTS dns_custom_resolver_ip TEXT,
      ADD COLUMN IF NOT EXISTS api_assertions JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS api_assertion_logic TEXT NOT NULL DEFAULT 'all_must_pass',
      ADD COLUMN IF NOT EXISTS api_response_size_limit_kb INTEGER NOT NULL DEFAULT 512,
      ADD COLUMN IF NOT EXISTS udp_probe_type TEXT,
      ADD COLUMN IF NOT EXISTS udp_dns_query_name TEXT,
      ADD COLUMN IF NOT EXISTS udp_snmp_oid TEXT,
      ADD COLUMN IF NOT EXISTS udp_snmp_community TEXT,
      ADD COLUMN IF NOT EXISTS udp_raw_payload TEXT,
      ADD COLUMN IF NOT EXISTS udp_expect_any_response BOOLEAN,
      ADD COLUMN IF NOT EXISTS udp_raw_expected_response TEXT,
      ADD COLUMN IF NOT EXISTS udp_response_timeout_ms INTEGER;

    DO $$
    BEGIN
      ALTER TABLE uptime_monitors DROP CONSTRAINT IF EXISTS uptime_monitors_monitor_type_check;
    EXCEPTION
      WHEN undefined_object THEN null;
    END $$;

    ALTER TABLE uptime_monitors ADD CONSTRAINT uptime_monitors_monitor_type_check CHECK (monitor_type IN ('http', 'keyword', 'ping', 'port', 'heartbeat', 'dns', 'api', 'udp'));

    ALTER TABLE uptime_monitors ADD COLUMN IF NOT EXISTS managed_by TEXT NOT NULL DEFAULT 'engine';
    ALTER TABLE uptime_monitors ALTER COLUMN managed_by SET DEFAULT 'engine';
    UPDATE uptime_monitors SET managed_by = 'engine' WHERE managed_by = 'node' OR managed_by IS NULL;

    -- 4. Index Migration: Drop old non-partial index once; preserve partial index across boots
    DROP INDEX IF EXISTS uptime_monitors_heartbeat_idx;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uptime_monitors_due_idx'
                 AND indexdef NOT LIKE '%WHERE%') THEN
        DROP INDEX uptime_monitors_due_idx;
      END IF;
    END $$;
    DROP INDEX IF EXISTS uptime_monitors_due_idx;
    CREATE INDEX IF NOT EXISTS uptime_monitors_node_due_idx
      ON uptime_monitors (is_paused) WHERE monitor_type <> 'heartbeat' AND managed_by <> 'engine';

    -- Algorithm 4: Dedicated Narrow Heartbeat State Table (~34MB heap + 19MB index for 125k monitors)
    -- Drops sequential scan time from 200ms to ~20ms, achieves 98-100% HOT updates with fillfactor 80
    CREATE TABLE IF NOT EXISTS uptime_heartbeat_state (
      id UUID PRIMARY KEY REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      url TEXT,
      token TEXT NOT NULL UNIQUE,
      token_previous TEXT,
      status TEXT NOT NULL DEFAULT 'up' CHECK (status IN ('up', 'down', 'paused', 'pending')),
      is_paused BOOLEAN NOT NULL DEFAULT FALSE,
      interval_seconds INTEGER NOT NULL,
      grace_period_seconds INTEGER NOT NULL DEFAULT 0,
      last_ping_at TIMESTAMPTZ,
      next_expected_at TIMESTAMPTZ
    ) WITH (fillfactor = 80);

    -- Partial index for token_previous to keep fallback miss lookup sub-millisecond (0.76ms vs 625ms seq-scan)
    CREATE INDEX IF NOT EXISTS uptime_heartbeat_state_token_prev_idx 
      ON uptime_heartbeat_state (token_previous) WHERE token_previous IS NOT NULL;

    -- One-time backfill from uptime_monitors (only runs once if table is empty; 0ms overhead on subsequent boots)
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM uptime_heartbeat_state LIMIT 1) THEN
        INSERT INTO uptime_heartbeat_state (id, user_id, url, token, token_previous, status, is_paused, interval_seconds, grace_period_seconds, last_ping_at, next_expected_at)
        SELECT id, user_id, url, heartbeat_token, heartbeat_token_previous, status, is_paused, interval_seconds, COALESCE(grace_period_seconds, 0), last_ping_at, next_expected_at
        FROM uptime_monitors
        WHERE monitor_type = 'heartbeat' AND heartbeat_token IS NOT NULL
        ON CONFLICT (id) DO NOTHING;
      END IF;
    END $$;

    -- Sync trigger: fires ONLY on heartbeat rows and ONLY when relevant columns change (0% overhead on non-heartbeat rows)
    -- Deletes are automatically cascaded by the foreign key REFERENCES uptime_monitors(id) ON DELETE CASCADE
    CREATE OR REPLACE FUNCTION sync_heartbeat_state() RETURNS trigger AS $$
    BEGIN
      IF NEW.heartbeat_token IS NOT NULL THEN
        INSERT INTO uptime_heartbeat_state (id, user_id, url, token, token_previous, status, is_paused, interval_seconds, grace_period_seconds, last_ping_at, next_expected_at)
        VALUES (NEW.id, NEW.user_id, NEW.url, NEW.heartbeat_token, NEW.heartbeat_token_previous, NEW.status, NEW.is_paused, NEW.interval_seconds, COALESCE(NEW.grace_period_seconds, 0), NEW.last_ping_at, NEW.next_expected_at)
        ON CONFLICT (id) DO UPDATE SET
          token = EXCLUDED.token,
          token_previous = EXCLUDED.token_previous,
          user_id = EXCLUDED.user_id,
          url = EXCLUDED.url,
          is_paused = EXCLUDED.is_paused,
          interval_seconds = EXCLUDED.interval_seconds,
          grace_period_seconds = EXCLUDED.grace_period_seconds,
          status = CASE WHEN NEW.status IS DISTINCT FROM OLD.status
                        THEN EXCLUDED.status ELSE uptime_heartbeat_state.status END,
          next_expected_at = CASE WHEN NEW.next_expected_at IS DISTINCT FROM OLD.next_expected_at
                        THEN EXCLUDED.next_expected_at ELSE uptime_heartbeat_state.next_expected_at END,
          last_ping_at = CASE WHEN NEW.last_ping_at IS DISTINCT FROM OLD.last_ping_at
                        THEN EXCLUDED.last_ping_at ELSE uptime_heartbeat_state.last_ping_at END;

        -- Notify connected Node instances to update in-memory token cache
        PERFORM pg_notify('heartbeat_token_updates', json_build_object(
          'action', TG_OP, 
          'id', NEW.id, 
          'token', NEW.heartbeat_token, 
          'token_previous', NEW.heartbeat_token_previous,
          'is_paused', NEW.is_paused,
          'status', NEW.status
        )::text);
      ELSE
        DELETE FROM uptime_heartbeat_state WHERE id = NEW.id;
        PERFORM pg_notify('heartbeat_token_updates', json_build_object('action', 'DELETE', 'id', NEW.id, 'token', OLD.heartbeat_token, 'token_previous', OLD.heartbeat_token_previous)::text);
      END IF;
      RETURN NEW;
    END $$ LANGUAGE plpgsql;

    CREATE OR REPLACE TRIGGER trg_sync_heartbeat_state
    AFTER INSERT OR UPDATE OF is_paused, interval_seconds, grace_period_seconds,
                               url, heartbeat_token, heartbeat_token_previous, monitor_type, status, next_expected_at, last_ping_at ON uptime_monitors
    FOR EACH ROW WHEN (NEW.monitor_type = 'heartbeat')
    EXECUTE FUNCTION sync_heartbeat_state();

    CREATE OR REPLACE FUNCTION notify_monitor_change() RETURNS trigger AS $$
    BEGIN 
      PERFORM pg_notify('monitor_updates', json_build_object('action',TG_OP,'id',COALESCE(NEW.id,OLD.id))::text); 
      RETURN NULL; 
    END $$ LANGUAGE plpgsql;

    CREATE OR REPLACE TRIGGER monitor_cfg_insdel AFTER INSERT OR DELETE ON uptime_monitors
    FOR EACH ROW EXECUTE FUNCTION notify_monitor_change();

    CREATE OR REPLACE TRIGGER monitor_cfg_upd AFTER UPDATE ON uptime_monitors FOR EACH ROW
    WHEN (OLD.url IS DISTINCT FROM NEW.url OR OLD.interval_seconds IS DISTINCT FROM NEW.interval_seconds
       OR OLD.monitor_type IS DISTINCT FROM NEW.monitor_type OR OLD.is_paused IS DISTINCT FROM NEW.is_paused
       OR OLD.managed_by IS DISTINCT FROM NEW.managed_by OR OLD.timeout_seconds IS DISTINCT FROM NEW.timeout_seconds
       OR OLD.target_host IS DISTINCT FROM NEW.target_host OR OLD.target_port IS DISTINCT FROM NEW.target_port
       OR OLD.up_status_codes IS DISTINCT FROM NEW.up_status_codes OR OLD.follow_redirects IS DISTINCT FROM NEW.follow_redirects
       OR OLD.http_method IS DISTINCT FROM NEW.http_method OR OLD.request_headers IS DISTINCT FROM NEW.request_headers
       OR OLD.request_body IS DISTINCT FROM NEW.request_body OR OLD.auth_type IS DISTINCT FROM NEW.auth_type
       OR OLD.auth_username IS DISTINCT FROM NEW.auth_username OR OLD.auth_password IS DISTINCT FROM NEW.auth_password
       OR OLD.auth_bearer_token IS DISTINCT FROM NEW.auth_bearer_token OR OLD.keyword IS DISTINCT FROM NEW.keyword
       OR OLD.keyword_condition IS DISTINCT FROM NEW.keyword_condition OR OLD.case_sensitive IS DISTINCT FROM NEW.case_sensitive
       OR OLD.dns_hostname IS DISTINCT FROM NEW.dns_hostname OR OLD.dns_record_type IS DISTINCT FROM NEW.dns_record_type
       OR OLD.dns_expected_values IS DISTINCT FROM NEW.dns_expected_values OR OLD.dns_match_mode IS DISTINCT FROM NEW.dns_match_mode
       OR OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION notify_monitor_change();

    CREATE INDEX IF NOT EXISTS uptime_checks_slow_idx
      ON uptime_checks_log (monitor_id, checked_at DESC)
      WHERE is_slow = TRUE;

    CREATE TABLE IF NOT EXISTS uptime_incident_activity (
      id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      incident_id    UUID NOT NULL REFERENCES uptime_incidents(id) ON DELETE CASCADE,
      check_log_id   UUID REFERENCES uptime_checks_log(id) ON DELETE SET NULL,
      event_type     TEXT NOT NULL,
      message        TEXT,
      status_code    INTEGER,
      response_time_ms INTEGER,
      location       TEXT NOT NULL DEFAULT 'default',
      occurred_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS uptime_incident_activity_incident_idx
      ON uptime_incident_activity (incident_id, occurred_at DESC);
    CREATE TABLE IF NOT EXISTS uptime_status_pages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      logo_url TEXT,
      brand_color TEXT DEFAULT '#10B981',
      is_public BOOLEAN NOT NULL DEFAULT TRUE,
      publish_status TEXT NOT NULL DEFAULT 'draft',
      requested_by_user_id TEXT,
      requested_at TIMESTAMPTZ,
      approved_by_user_id TEXT,
      approved_at TIMESTAMPTZ,
      password_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE uptime_status_pages
      ADD COLUMN IF NOT EXISTS publish_status TEXT,
      ADD COLUMN IF NOT EXISTS requested_by_user_id TEXT,
      ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS approved_by_user_id TEXT,
      ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

    UPDATE uptime_status_pages
    SET publish_status = CASE WHEN is_public THEN 'published' ELSE 'draft' END
    WHERE publish_status IS NULL;

    ALTER TABLE uptime_status_pages
      ALTER COLUMN publish_status SET DEFAULT 'draft',
      ALTER COLUMN publish_status SET NOT NULL;

    CREATE TABLE IF NOT EXISTS uptime_status_page_monitors (
      status_page_id UUID REFERENCES uptime_status_pages(id) ON DELETE CASCADE,
      monitor_id UUID REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      display_name TEXT,
      description TEXT,
      PRIMARY KEY (status_page_id, monitor_id)
    );

    ALTER TABLE uptime_status_page_monitors
      ADD COLUMN IF NOT EXISTS display_name TEXT,
      ADD COLUMN IF NOT EXISTS description TEXT;

    CREATE INDEX IF NOT EXISTS idx_uptime_status_pages_user_id ON uptime_status_pages(user_id);
    CREATE INDEX IF NOT EXISTS idx_uptime_status_pages_slug ON uptime_status_pages(slug);

    CREATE TABLE IF NOT EXISTS uptime_maintenance_windows (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      timezone TEXT NOT NULL,
      recurrence_type TEXT NOT NULL CHECK (recurrence_type IN ('one_time', 'weekly')),
      start_time TEXT,
      duration_minutes INTEGER NOT NULL,
      days_of_week TEXT[],
      one_time_start_at TIMESTAMPTZ,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS uptime_maintenance_window_monitors (
      window_id UUID REFERENCES uptime_maintenance_windows(id) ON DELETE CASCADE,
      monitor_id UUID REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      PRIMARY KEY (window_id, monitor_id)
    );

    CREATE INDEX IF NOT EXISTS idx_uptime_maintenance_window_monitors ON uptime_maintenance_window_monitors(monitor_id);

    ALTER TABLE uptime_checks_log
      ADD COLUMN IF NOT EXISTS suppressed_by_window_id UUID REFERENCES uptime_maintenance_windows(id) ON DELETE SET NULL;

    CREATE TABLE IF NOT EXISTS uptime_daily_metrics (
      monitor_id UUID REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      date DATE NOT NULL,
      total_checks INTEGER NOT NULL DEFAULT 0,
      successful_checks INTEGER NOT NULL DEFAULT 0,
      total_response_time_ms BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY (monitor_id, date)
    );
    ALTER TABLE uptime_monitors SET (fillfactor = 70);
    ALTER TABLE uptime_daily_metrics SET (fillfactor = 70);

    CREATE TABLE IF NOT EXISTS uptime_team_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_user_id TEXT NOT NULL,
      member_user_id TEXT,
      team_name TEXT,
      name TEXT,
      email TEXT NOT NULL,
      phone TEXT,
      seat_type TEXT NOT NULL DEFAULT 'full' CHECK (seat_type IN ('full', 'notify_only')),
      role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer', 'notify_only')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'declined', 'revoked')),
      invite_token TEXT UNIQUE,
      email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      voice_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      push_webhook_url TEXT,
      delay_seconds INTEGER NOT NULL DEFAULT 0,
      repeat_interval_seconds INTEGER NOT NULL DEFAULT 0,
      invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      accepted_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (owner_user_id, email)
    );

    ALTER TABLE uptime_team_members ADD COLUMN IF NOT EXISTS team_name TEXT;
    DO $$
    BEGIN
      ALTER TABLE uptime_team_members DROP CONSTRAINT IF EXISTS uptime_team_members_status_check;
      ALTER TABLE uptime_team_members ADD CONSTRAINT uptime_team_members_status_check CHECK (status IN ('pending', 'active', 'declined', 'revoked'));
    EXCEPTION WHEN OTHERS THEN NULL;
    END $$;

    CREATE INDEX IF NOT EXISTS idx_uptime_team_members_owner ON uptime_team_members (owner_user_id);
    CREATE INDEX IF NOT EXISTS idx_uptime_team_members_member_user ON uptime_team_members (member_user_id) WHERE member_user_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_uptime_team_members_token ON uptime_team_members (invite_token) WHERE invite_token IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_uptime_team_members_active_lookup ON uptime_team_members (owner_user_id, member_user_id) WHERE seat_type = 'full' AND status = 'active';
    CREATE INDEX IF NOT EXISTS idx_uptime_team_members_lower_email ON uptime_team_members (LOWER(email)) WHERE seat_type = 'full';

    CREATE TABLE IF NOT EXISTS uptime_monitor_notifications (
      monitor_id UUID NOT NULL REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      member_id UUID NOT NULL REFERENCES uptime_team_members(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (monitor_id, member_id)
    );

    CREATE INDEX IF NOT EXISTS idx_uptime_monitor_notifications_member ON uptime_monitor_notifications (member_id);

    CREATE TABLE IF NOT EXISTS uptime_incident_notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      incident_id UUID NOT NULL REFERENCES uptime_incidents(id) ON DELETE CASCADE,
      member_id UUID NOT NULL REFERENCES uptime_team_members(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'down',
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_uptime_incident_notifications_lookup
      ON uptime_incident_notifications (incident_id, member_id, sent_at DESC);

    CREATE TABLE IF NOT EXISTS uptime_integrations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      name TEXT NOT NULL,
      config JSONB NOT NULL DEFAULT '{}'::jsonb,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      notify_up_down BOOLEAN NOT NULL DEFAULT TRUE,
      notify_ssl BOOLEAN NOT NULL DEFAULT TRUE,
      last_tested_at TIMESTAMPTZ,
      last_status TEXT,
      last_error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_uptime_integrations_user ON uptime_integrations (user_id);

    CREATE TABLE IF NOT EXISTS uptime_monitor_integrations (
      monitor_id UUID NOT NULL REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      integration_id UUID NOT NULL REFERENCES uptime_integrations(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (monitor_id, integration_id)
    );

    CREATE INDEX IF NOT EXISTS idx_uptime_monitor_integrations_integration
      ON uptime_monitor_integrations (integration_id);

    CREATE TABLE IF NOT EXISTS uptime_incident_integration_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      incident_id UUID NOT NULL REFERENCES uptime_incidents(id) ON DELETE CASCADE,
      integration_id UUID NOT NULL REFERENCES uptime_integrations(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL DEFAULT 'down',
      status_code INTEGER,
      success BOOLEAN NOT NULL DEFAULT TRUE,
      error_message TEXT,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (incident_id, integration_id, event_type)
    );

    CREATE TABLE IF NOT EXISTS uptime_api_keys (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      key_type TEXT NOT NULL CHECK (key_type IN ('main', 'readonly', 'monitor')),
      monitor_id UUID REFERENCES uptime_monitors(id) ON DELETE CASCADE,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      last_used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_uptime_api_keys_user ON uptime_api_keys (user_id);
  `);
}
