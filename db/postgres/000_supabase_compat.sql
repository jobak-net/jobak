-- ============================================================================
-- 000_supabase_compat.sql — what Supabase provides, for a plain Postgres
-- ============================================================================
--
-- The migrations in db/supabase/ were written for Supabase, which comes with
-- some roles, an `auth` schema and an `extensions` schema already in place.
-- This file creates just enough of them on a plain Postgres that every
-- migration applies unchanged:
--
--   * roles anon / authenticated / service_role, for GRANT … TO and
--     CREATE POLICY … TO (the app connects as the database owner, which
--     bypasses RLS, so the policies don't decide anything here);
--   * auth.users (id only), for the early foreign keys that 014 later drops;
--   * auth.uid(), for the policies: the `request.jwt.claim.sub` setting when
--     one is set (as PostgREST does), otherwise NULL;
--   * schema `extensions`, so 022 takes the same path as on Supabase.
--
-- Run by `pnpm db:migrate postgres` before the db/supabase files, every time:
-- it is idempotent. The `supabase` target never runs it, and it refuses to run
-- on a Supabase database, whose real `auth` schema it must never touch.
--
-- Needs a user that can create roles and extensions (a superuser, or
-- CREATEROLE plus the database's owner). See db/postgres/README.md.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    RAISE EXCEPTION '000_supabase_compat.sql is for plain Postgres; this looks like Supabase (role supabase_admin exists)';
  END IF;
END
$$;

-- Roles belong to the whole server, so another database may have made them
-- already (or a parallel run may be making them right now).
DO $$
BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE ROLE service_role NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END
$$;

CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id UUID PRIMARY KEY
);

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE SCHEMA IF NOT EXISTS extensions;
