import "server-only";

import { redirect } from "next/navigation";

import { requireDashboardUser } from "@/frontend/modules/dashboard/server";
import { ApiError } from "@/frontend/shared/api";
import { serverFetch } from "@/frontend/shared/api/server";
import { AI_ASSISTANTS_API_PATH, type AiAssistantsInfo } from "@/shared/contracts/ai-assistants";
import { SIGN_IN_HREF } from "@/shared/routes";

/**
 * What /dashboard/ai-assistants renders with (`GET /api/v1/ai-assistants`):
 * the MCP server's address (auth on) and its tools. A failed request goes to
 * the dashboard's error boundary.
 */
export async function loadAiAssistantsPage(): Promise<AiAssistantsInfo> {
  await requireDashboardUser();
  const result = await serverFetch<AiAssistantsInfo>(AI_ASSISTANTS_API_PATH);
  if (result.kind === "unauthorized") redirect(SIGN_IN_HREF);
  if (result.kind === "failed") throw ApiError.from(result);
  return result.data;
}
