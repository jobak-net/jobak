# Database

SQL migrations for every database this project uses, one subfolder per
database. Files inside each subfolder are numbered (`001_`, `002_`, ...) and
applied strictly in that order — the number *is* the migration order, so
never renumber an already-applied file. The `000_` files bootstrap the
tracking tables (`_migrations`, `_seed_migrations`); they always run first.

| Folder | Database | Applied by |
| --- | --- | --- |
| [`supabase/`](supabase/) | Supabase (Postgres): the one migration history | `pnpm db:migrate supabase` (`SUPABASE_DB_URL`) |
| [`postgres/`](postgres/README.md) | a plain, self-hosted Postgres: one compat file, then every `supabase/` file | `pnpm db:migrate postgres` (`DATABASE_URL`) |

## Running migrations

```bash
pnpm db:migrate
```

Asks which database to migrate, then applies whatever `.sql` files in that
folder have not run yet (tracked in `_migrations` and, for seed files,
`_seed_migrations`). See
[`docs/technical/operations/database-migrations.md`](../docs/technical/operations/database-migrations.md)
for the full runner docs, required env vars, and how to add a new database.

## Adding a migration

Add the next-numbered `.sql` file to the relevant subfolder — e.g.
`db/supabase/014_something.sql`. Don't edit a file that has already been
applied anywhere; write a new numbered file instead, the same way you would
with any migration tool. It must apply on plain Postgres too:
`pnpm test:integration` checks that ([its README](supabase/README.md#adding-a-migration)).
