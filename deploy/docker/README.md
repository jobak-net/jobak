# Self-hosting Jobak with Docker

One command runs your own Jobak: a Postgres database, its migrations, and the app. Everything stays on your machine. Members' AI keys are encrypted in your database, and AI calls go from your server to the provider each member chose.

## What you need

- Docker with Compose (Docker Desktop, or Docker Engine with the compose plugin).
- `openssl`, or any other way to make random hex strings.

## Start it

```bash
cd deploy/docker
cp .env.example .env
```

Fill in `.env`:

| Setting | Value |
|---|---|
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
| `ENCRYPTION_SECRET` | `openssl rand -hex 32`. Keep it: a new one makes every saved AI key unreadable. |
| `AUTH_ENABLED` | `false` for one person on their own machine (no accounts: whoever opens the app is its owner). `true` for Clerk sign-in, with the Clerk keys filled in. |

Then:

```bash
docker compose up -d --build
```

Open http://localhost:3000. The first build takes a few minutes.

What runs:

1. **`db`**: Postgres 17. Its data lives in the `jobak-db` volume, so it survives restarts and rebuilds. It isn't published on any port.
2. **`migrate`**: applies every pending migration (`db/postgres/000_supabase_compat.sql`, then `db/supabase/`) and exits. It runs on every `up`, and files already applied are skipped.
3. **`app`**: the Next.js server, once the migrations have finished.

## Everyday commands

| To… | Run (in `deploy/docker`) |
|---|---|
| Update to a newer Jobak | `git pull`, then `docker compose up -d --build` |
| See the app's logs | `docker compose logs -f app` |
| Stop it | `docker compose down` (the database volume stays) |
| Back up the database | `docker compose exec db pg_dump -U jobak jobak > jobak.sql` |
| Delete everything, data included | `docker compose down -v` |

## Sign-in on or off

`AUTH_ENABLED` is read when the image is built as well as when it runs: the pages Next prerenders decide at build whether Clerk's sign-in wraps them. After changing it, rebuild with `docker compose up -d --build`. The Dockerfile refuses to build without it.

With `AUTH_ENABLED=true`:

- set `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from your Clerk application;
- for AI assistants (MCP), set `MCP_RESOURCE_URL` to your public address plus `/api/mcp`.

## Reaching it from other machines

The app is published on `127.0.0.1` only. With `AUTH_ENABLED=false` anyone who can reach the port is the owner, so it isn't open to your network by default.

To serve it on a domain, put a reverse proxy (Caddy, nginx, Traefik) on the same machine in front of `127.0.0.1:3000`, with TLS. Use `AUTH_ENABLED=true`, or a proxy that asks for its own sign-in. The proxy should pass `X-Forwarded-For`, which the rate limits count by.

## Job listings

The job board starts empty. To fill it from jobak.net's pool, import [the feed workflow](../n8n/README.md) into your own n8n. It writes into this database as the `jobak_collector` role. Create its login user with `docker compose exec db psql -U jobak jobak`, as that README says.

## Settings

All of them are in `.env.example`, with what each does. The image also sets two of its own:

- `API_BASE_URL=http://127.0.0.1:3000`: pages fetch the app's own API from inside the container, never through your public address.
- `NEXT_TELEMETRY_DISABLED=1`: Next.js sends no telemetry.

## Building the image without Compose

```bash
docker build --build-arg AUTH_ENABLED=false -t jobak .
docker build --build-arg AUTH_ENABLED=false --target migrator -t jobak-migrate .
```

`jobak` serves on port 3000 and needs `DATABASE_URL` and `ENCRYPTION_SECRET`. `jobak-migrate` applies the migrations to `DATABASE_URL` and exits. Add `?sslmode=disable` to `DATABASE_URL` for a Postgres reached without TLS on a host other than `localhost` (see [db/postgres](../../db/postgres/README.md)).
