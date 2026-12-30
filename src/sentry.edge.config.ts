import * as Sentry from "@sentry/nextjs";

import { sentryOptions } from "@/shared/observability";

/** Sentry in the edge runtime, loaded by `instrumentation.ts`. See sentry.server.config.ts. */
const options = sentryOptions({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SENTRY_ENABLED: process.env.NEXT_PUBLIC_SENTRY_ENABLED,
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
});

if (options) Sentry.init(options);
