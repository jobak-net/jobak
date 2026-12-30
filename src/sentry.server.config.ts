import * as Sentry from "@sentry/nextjs";

import { sentryOptions } from "@/shared/observability";

/**
 * Sentry in the Node.js server, loaded by `instrumentation.ts`. Each variable
 * is read by name: Next only fills in `process.env.NEXT_PUBLIC_…` written out
 * in full, so passing `process.env` whole would leave the browser without them.
 */
const options = sentryOptions({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SENTRY_ENABLED: process.env.NEXT_PUBLIC_SENTRY_ENABLED,
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
});

if (options) {
  Sentry.init({
    ...options,
    // Browser reports reach Sentry through our own /monitoring route
    // (`relayToSentry`), not the SDK's serveTunnelIntegration, which would
    // pass the visitor's IP address on to Sentry.
    integrations: [
      // Telegram's API takes the bot token in the URL: never trace those
      // calls (the scrubbers also mask the token wherever a URL is kept).
      Sentry.nativeNodeFetchIntegration({ ignoreOutgoingRequests: (url) => url.startsWith("https://api.telegram.org/") }),
    ],
  });
}
