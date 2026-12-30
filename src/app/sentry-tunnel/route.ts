import { relayToSentry } from "@/shared/observability/tunnel";

/**
 * POST /sentry-tunnel: on Vercel builds, Sentry's build step rewrites
 * report requests here and writes its own route when there is none. This
 * file takes its place, so those requests also go through `relayToSentry`.
 */
export const dynamic = "force-dynamic";

export const POST = relayToSentry;
