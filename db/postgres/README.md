# `db/postgres/` — Jobak on a plain Postgres

Jobak's database history lives in [`db/supabase/`](../supabase/README.md), written for Supabase. A self-hosted copy runs the same files on a plain Postgres (17, the version new Supabase projects run). The one file here, `000_supabase_compat.sql`, creates what Supabase would have provided:

| What | Why the migrations need it |
|---|---|
| roles `anon`, `authenticated`, `service_role` (no login) | `GRANT … TO` and `CREATE POLICY … TO` name them |
| `auth.users (id)` | the early foreign keys, which `014` then drops as it does on Supabase |
| `auth.uid()` | the row-level-security policies; it returns NULL unless `request.jwt.claim.sub` is set |
| schema `extensions` | `022` installs `pg_trgm` there when the schema exists, as on Supabase |

The policies don't restrict anything here: the app connects as the database's owner, which bypasses row-level security, on Supabase too. They're kept only so the migrations apply.

## Running it

```bash
# .env.local (or the environment): your own Postgres
DATABASE_URL=postgres://jobak:secret@localhost:5432/jobak

pnpm db:migrate postgres            # apply what's pending
pnpm db:migrate postgres --dry-run  # list it first
```

The `postgres` target runs `000_supabase_compat.sql`, then `db/supabase/000_*.sql` (the tracking tables), then every pending `db/supabase/NNN_*.sql`, each in its own transaction. Applied files are recorded under the same names as on Supabase, in `_migrations` and `_seed_migrations`.

- **Privileges:** the user in `DATABASE_URL` must be able to create roles and extensions: a superuser, or a user with `CREATEROLE` that owns the database. The official `postgres` Docker image's user is a superuser.
- **TLS:** a database on `localhost` is reached without TLS. For any other host without TLS (a container named `postgres` on a Docker network, say), add `?sslmode=disable` to the URL.
- **Not Supabase:** the compat file stops with an error if it finds Supabase's `supabase_admin` role, so it can never overwrite a real `auth` schema. Use `pnpm db:migrate supabase` there.
- The app reads `DATABASE_URL` too (falling back to `SUPABASE_DB_URL`). If both are set to different databases, it refuses to start.

## Adding a migration

There is no separate history to update. A new migration goes in `db/supabase/` as usual ([its README](../supabase/README.md#adding-a-migration)), and it must apply on plain Postgres with this compat file. `pnpm test:integration` checks it: it builds a fresh database from this file plus every migration. If a migration truly needs a Supabase-only feature, guard it the way `022_job_title_catalogue.sql` guards the `extensions` schema.
