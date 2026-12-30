import * as Sentry from "@sentry/nextjs";

import { sentryOptions } from "@/shared/observability";

/**
 * Sentry in the Node.js server, loaded by `instrumentation.ts`. Each variable
 * is read by name: Next only fills in `process.env.NEXT_PUBLIC_…` written out
 * in full, so passing `process.env` whole would leave the browser without them.
 */
const options = sentryOptions({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
});

if (options) {
  Sentry.init({
    ...options,
    // Forwards the browser's reports, which go to /monitoring so ad blockers keep them.
    integrations: [Sentry.serveTunnelIntegration({ path: "/monitoring" })],
  });
}
