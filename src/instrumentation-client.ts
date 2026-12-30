import * as Sentry from "@sentry/nextjs";

import { sentryOptions } from "@/shared/observability";

/**
 * Sentry in the browser, before the app becomes interactive. Off without
 * `NEXT_PUBLIC_SENTRY_DSN`, or with `NEXT_PUBLIC_SENTRY_ENABLED=false`. No session replay: it records screens, and
 * screens show CVs.
 *
 * Guide: docs/technical/operations/error-tracking.md
 */
const options = sentryOptions({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SENTRY_ENABLED: process.env.NEXT_PUBLIC_SENTRY_ENABLED,
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
});

if (options) {
  Sentry.init({
    ...options,
    // Reports go to our own /monitoring (src/app/monitoring/route.ts), which forwards
    // only the report itself, so ad blockers don't drop them.
    tunnel: { path: "/monitoring" },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
