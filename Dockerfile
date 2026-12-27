# syntax=docker/dockerfile:1
#
# Jobak's image, for self-hosting. Guide: deploy/docker/README.md.
#
#   docker build --build-arg AUTH_ENABLED=false -t jobak .
#
# Stages: `deps` installs, `builder` runs `next build` as a standalone server,
# `migrator` applies the database migrations (`pnpm db:migrate postgres`) and
# `runner` (the default) serves the app. deploy/docker/compose.yaml runs
# `migrator` once, then `runner`.

ARG NODE_IMAGE=node:22-alpine

# ── deps: node_modules, from the lockfile ────────────────────
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
# pnpm at the version package.json names (corepack reads `packageManager`).
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# HUSKY=0: no git hooks to install in an image.
RUN HUSKY=0 pnpm install --frozen-lockfile

# ── builder: next build ──────────────────────────────────────
FROM deps AS builder
COPY . .

# Sign-in on or off, decided here as well as at run time: the pages Next
# prerenders at build decide then whether Clerk wraps them
# (src/shared/auth/auth-mode.ts). No default on purpose: "off" opens the
# instance to anyone who can reach it, so it is always an explicit choice.
ARG AUTH_ENABLED
# Needed at build only when sign-in is on: prerendered pages embed it.
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
# "production" only for the real jobak.net build; unset keeps search engines out.
ARG NEXT_PUBLIC_APP_ENV=

ENV AUTH_ENABLED=${AUTH_ENABLED} \
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_APP_ENV=${NEXT_PUBLIC_APP_ENV} \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1

RUN case "$AUTH_ENABLED" in \
      true|false) ;; \
      *) echo "AUTH_ENABLED must be true or false: docker build --build-arg AUTH_ENABLED=false ..." >&2; exit 1 ;; \
    esac
RUN pnpm build

# ── migrator: applies db/postgres + db/supabase to DATABASE_URL ──
FROM deps AS migrator
COPY tsconfig.json ./
COPY scripts ./scripts
COPY db ./db
COPY src/backend/shared/database ./src/backend/shared/database
USER node
CMD ["pnpm", "db:migrate", "postgres"]

# ── runner: the app ──────────────────────────────────────────
FROM ${NODE_IMAGE} AS runner
WORKDIR /app

ARG AUTH_ENABLED
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    # The mode the image was built with; the container may only repeat it.
    AUTH_ENABLED=${AUTH_ENABLED} \
    # Pages fetch the app's own API (serverFetch). Inside the container that is
    # this process; without it they'd guess https://<the visitor's host>.
    API_BASE_URL=http://127.0.0.1:3000

# The standalone server and the files it doesn't copy itself (Next's docs:
# output: "standalone"): static assets and public/.
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 3000
# /robots.txt needs neither the database nor a session.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/robots.txt').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
