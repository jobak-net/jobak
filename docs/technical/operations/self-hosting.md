# Self-hosting

Jobak runs anywhere Docker does: [`Dockerfile`](../../../Dockerfile) builds the image, and [`deploy/docker/compose.yaml`](../../../deploy/docker/compose.yaml) runs Postgres, the migrations and the app together. The step-by-step guide sits beside those files: [deploy/docker/README.md](../../../deploy/docker/README.md).

<!-- diagram: self-hosting-stack -->
```mermaid
flowchart LR
  browser["Browser"] -->|"127.0.0.1:3000"| app["app: Next.js standalone server"]
  migrate["migrate: pnpm db:migrate postgres"] -->|"once, then exits"| db[("db: Postgres 17, volume jobak-db")]
  app --> db
  app -->|"AI calls with the member's key"| ai["AI provider"]
  n8n["your n8n, optional"] -->|"feed import as jobak_collector"| db
```

## The image

| Stage | What it is |
|---|---|
| `deps` | `pnpm install --frozen-lockfile` on `node:22-alpine` |
| `builder` | `next build` with `NEXT_OUTPUT=standalone`, which [`next.config.ts`](../../../next.config.ts) turns into `output: "standalone"` (only in the image: Vercel and local builds keep the default) |
| `migrator` | the migration runner with `db/`, run as `pnpm db:migrate postgres` ([database migrations](database-migrations.md)) |
| `runner` (default) | `.next/standalone` plus `.next/static` and `public/`, as the `node` user, `node server.js` on port 3000 |

Build arguments:

- **`AUTH_ENABLED`**: required, `true` or `false`. Prerendered pages decide at build whether `ClerkProvider` wraps them (`src/shared/auth/auth-mode.ts`), so the image is built in the mode it runs in, and the runner defaults to it.
- **`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`**: when sign-in is on.
- **`NEXT_PUBLIC_APP_ENV`**: `production` only for a site that search engines should index.

Error tracking is off in the image: Sentry starts only when `NEXT_PUBLIC_SENTRY_DSN` is set at build time, and the Dockerfile doesn't pass it. To send your own install's errors to your own Sentry project, add it as a build argument ([error tracking](error-tracking.md)). If your build environment already carries a DSN (shared settings with a hosted copy), set `NEXT_PUBLIC_SENTRY_ENABLED=false` for the build and the container to keep Sentry off.

The runner also sets `API_BASE_URL=http://127.0.0.1:3000`. Without it, [`serverFetch`](../frontend/data-fetching.md) would build its address from the visitor's host and guess `https`, which fails on a LAN address or behind a proxy.

## What keeps it safe

- [`.dockerignore`](../../../.dockerignore) is an allowlist (`*`, then the folders the build needs) and lists every `.env` pattern, so no env file or stray local file enters the image.
- The compose file publishes the app on `127.0.0.1` only, never the database. With `AUTH_ENABLED=false`, whoever reaches the port is the owner.
- Secrets (`POSTGRES_PASSWORD`, `ENCRYPTION_SECRET`) come from `deploy/docker/.env`, which is git-ignored, and compose stops if they're missing.
- `tests/architecture/docker.test.ts` checks all of the above.

## Job listings

A self-hosted board starts empty. The [job pipeline](../features/job-pipeline.md) describes the feed import, an n8n workflow that pulls jobak.net's pool into this database as `jobak_collector`.
