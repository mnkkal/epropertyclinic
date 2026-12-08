-- Migration 000001: Create schemas, security controls and permissions
-- Plan 2 Architecture Specification

CREATE SCHEMA IF NOT EXISTS app;
CREATE SCHEMA IF NOT EXISTS ops;

-- Ensure service_role exists (created automatically by Supabase, created conditionally for local standalone postgres)
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role;
  END IF;
END
$$;

-- Ensure public cannot execute or inspect app / ops schemas directly
REVOKE ALL ON SCHEMA app FROM PUBLIC;
REVOKE ALL ON SCHEMA ops FROM PUBLIC;

GRANT USAGE ON SCHEMA app TO postgres, service_role;
GRANT USAGE ON SCHEMA ops TO postgres, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA app TO postgres, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA ops TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA app TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA ops TO postgres, service_role;

-- Ensure future tables default to secure grants
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT ALL ON TABLES TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops GRANT ALL ON TABLES TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT ALL ON SEQUENCES TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops GRANT ALL ON SEQUENCES TO postgres, service_role;
