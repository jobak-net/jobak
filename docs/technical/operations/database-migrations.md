# Database migrations

`scripts/db/migration.ts` applies the numbered SQL files under
[`db/`](../../../db) to a real database, tracking what already ran so
re-runs only apply what's new.

## Usage

```bash
pnpm db:migrate                       # interactive: asks which database
pnpm db:migrate supabase               # skip the prompt, target Supabase directly
pnpm db:migrate supabase --dry-run     # list pending files without applying them
pnpm db:migrate postgres               # a plain, self-hosted Postgres (DATABASE_URL)
pnpm db:migrate postgres --dry-run
```

There are two targets and one history. Both apply the files in
[`db/supabase/`](../../../db/supabase); the `postgres` target first runs
[`db/postgres/000_supabase_compat.sql`](../../../db/postgres/README.md), which
creates the few things Supabase would have provided (its roles, `auth.users`,
`auth.uid()`, the `extensions` schema).

Or via the interactive scripts menu:

```bash
pnpm scripts
# → Database → Run migrations
```

## How it works

1. You pick a target (or pass its name as an argument).
2. The runner maps that choice to its folders — `supabase` → [`db/supabase/`](../../../db/supabase); `postgres` → [`db/postgres/`](../../../db/postgres), then `db/supabase/` — and lists their `.sql` files sorted by filename, so `000_`, `001_`, `002_`, ... run in order.
3. It connects with the `pg` driver using that target's connection-string env var (`SUPABASE_DB_URL` for `supabase`, `DATABASE_URL` for `postgres`).
4. It runs every `000_*.sql` file first, unconditionally, in folder order — the compat file (on `postgres`), then the two tracking tables (`_migrations` and `_seed_migrations`). They are safe to run every time (`CREATE TABLE IF NOT EXISTS`, roles created only when missing).
5. Every other file is classified by filename: anything with `seed` in it (e.g. `002_seed_sources.sql`) is tracked in `_seed_migrations`; everything else is tracked in `_migrations`.
6. Each pending file runs inside its own transaction: on success the filename is recorded in its tracking table; on failure the transaction rolls back and the runner stops with the file's name and the database's reason — nothing after it is applied.

Already-applied files are skipped on the next run, per their own tracking table. There's no "down" migration — this project's SQL files are written to be safe to re-run (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, etc.), and rollback is handled by writing a new forward migration when needed.

## Required environment variables

Set in `.env.local` or `.env` (the runner reads both, `.env.local` first, and a real environment variable wins over either; see [`.env`](../../../.env) for the full list with comments):

| Variable | Target | Where to find it |
| --- | --- | --- |
| `SUPABASE_DB_URL` | `supabase` | Project Settings → Database → Connection string (URI). This is a Postgres connection string — different from `NEXT_PUBLIC_SUPABASE_URL`, which is the REST API URL the app itself uses. |
| `DATABASE_URL` | `postgres` | Your own Postgres, e.g. `postgres://jobak:secret@localhost:5432/jobak`. Add `?sslmode=disable` for a host other than `localhost` that has no TLS. |

**The app** reads the same two variables
([`database-url.ts`](../../../src/backend/shared/database/database-url.ts)):
`DATABASE_URL` if it's set, otherwise `SUPABASE_DB_URL`. If both are set to
*different* values it refuses to start, and the error names both variables
(never their values), so a self-hosted instance can't quietly write to a
Supabase project left in the environment, or the other way round. Set one, or
both to the same URL.

## Adding a new database

1. Create `db/<name>/` with `000_migrations_table.sql` and `000_seed_migrations_table.sql` (copy them from `db/supabase/`, they're generic), plus your numbered `.sql` files. (A target that reuses another's history, as `postgres` does, lists that folder after its own instead.)
2. Add an entry to the `TARGETS` array in `scripts/db/migration.ts`:
   ```ts
   { key: "mydb", label: "My DB", dirs: ["mydb"], envVar: "MYDB_DB_URL" }
   ```
3. Document the new env var in `.env` and add a row to `db/README.md`.

The picker, the folder lookup, and the "already applied" tracking all work off that one array — nothing else needs to change.

## Adding a migration to an existing database

Add the next-numbered file, e.g. `db/supabase/014_something.sql`. Never edit
a file that has already been applied anywhere (locally or in production) —
write a new numbered file instead, exactly like any other migration tool.

Put `seed` in the filename if it's seed data (e.g. `014_seed_something.sql`)
so it's tracked in `_seed_migrations` instead of `_migrations`.

Every migration must also apply on plain Postgres with the compat file.
`pnpm test:integration` checks this on each run: it builds its template
database from `db/postgres/` plus every `db/supabase/` file, and a file that
fails stops the run with its name. See [Testing](testing.md).
