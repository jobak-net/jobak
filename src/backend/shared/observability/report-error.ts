import * as Sentry from "@sentry/nextjs";

/**
 * Sends an unexpected server error to Sentry, tagged with the route's label
 * and the signed-in user's id when there is one.
 *
 * A no-op when Sentry isn't set up (no `NEXT_PUBLIC_SENTRY_DSN`): the SDK
 * drops events when it was never initialised. Expected errors (`BaseError`)
 * are never passed here; the error handler answers those itself.
 */
export function reportError(error: unknown, context: { label: string; userId: string | null }): void {
  Sentry.captureException(error, {
    tags: { route: context.label },
    user: context.userId ? { id: context.userId } : undefined,
  });
}
