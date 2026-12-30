import * as Sentry from "@sentry/nextjs";

/**
 * Runs once when a server starts. Sets up Sentry for that runtime; without
 * `NEXT_PUBLIC_SENTRY_DSN`, or with `NEXT_PUBLIC_SENTRY_ENABLED=false`, the
 * config files do nothing.
 *
 * Guide: docs/technical/operations/error-tracking.md
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

/**
 * Errors Next catches in pages, layouts, server actions and route handlers.
 * API errors that `withErrorHandler` turns into a 503 never get here: it
 * reports them itself, with the route and the user.
 */
export const onRequestError = Sentry.captureRequestError;
