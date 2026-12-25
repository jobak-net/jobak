"use client";

import { useSyncExternalStore } from "react";

import type { AiAssistantsInfo } from "@/shared/contracts/ai-assistants";

import { mcpAddress } from "../lib/connect";

const subscribe = () => () => {};
const browserOrigin = () => window.location.origin;
const noOrigin = () => null;

/**
 * The address to connect an assistant to (`mcpAddress`). In local mode it
 * comes from the browser's own origin, so it's `null` while rendering on the
 * server and on the first client render, which keeps hydration identical.
 */
export function useMcpAddress(info: Pick<AiAssistantsInfo, "serverUrl" | "signIn">): string | null {
  const origin = useSyncExternalStore(subscribe, browserOrigin, noOrigin);
  return mcpAddress(info, origin);
}
