-- Run as the database owner after database/schema.sql.
-- Provision a password for this role through your database provider, not in this file.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wms_app') THEN
        CREATE ROLE wms_app LOGIN;
    END IF;
END;
$$;

DO $$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO wms_app', current_database());
END;
$$;
GRANT USAGE ON SCHEMA dbo TO wms_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA dbo TO wms_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA dbo TO wms_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA dbo
    GRANT SELECT, INSERT, UPDATE ON TABLES TO wms_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA dbo
    GRANT USAGE, SELECT ON SEQUENCES TO wms_app;
