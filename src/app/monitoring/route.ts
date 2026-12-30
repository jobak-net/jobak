import { relayToSentry } from "@/shared/observability/tunnel";

/**
 * POST /monitoring: the browser's error reports, forwarded to Sentry with
 * none of the visitor's headers. See `relayToSentry`.
 */
export const dynamic = "force-dynamic";

export const POST = relayToSentry;
