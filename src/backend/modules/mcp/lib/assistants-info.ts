import type { AiAssistantsInfo } from "@/shared/contracts/ai-assistants";

import type { JobakTool } from "../tools/tool";

/**
 * What the AI assistants page shows (`GET /api/v1/ai-assistants`): where to
 * connect, whether the assistant signs in, and the tools, from the same list
 * the MCP server registers, so the page can't drift from it.
 *
 * In local mode the address is `null`: the page builds it from the browser's
 * own address, since this server sees only the internal request.
 */
export function buildAssistantsInfo(input: {
  authEnabled: boolean;
  resourceUrl: string | null;
  tools: readonly JobakTool[];
}): AiAssistantsInfo {
  return {
    serverUrl: input.authEnabled ? input.resourceUrl : null,
    signIn: input.authEnabled,
    tools: input.tools.map(({ name, title, description, readOnly, group }) => ({ name, title, description, readOnly, group })),
  };
}
