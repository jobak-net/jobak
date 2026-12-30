import { aiAssistantsInfo } from "@/backend/modules/mcp";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { AiAssistantsInfo } from "@/shared/contracts/ai-assistants";

/**
 * GET /api/v1/ai-assistants — what the AI assistants page shows about the MCP
 * server: where to connect, whether the assistant signs in, and its tools.
 * Contract: `@/shared/contracts/ai-assistants`. Guide: docs/technical/features/mcp-server.md.
 */
export const dynamic = "force-dynamic";

export const GET = withMiddlewares(
  { label: "ai-assistants.info", auth: "required" },
  async (): Promise<AiAssistantsInfo> => aiAssistantsInfo(),
);
