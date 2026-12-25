/**
 * The contract of `/api/v1/ai-assistants`: what the AI assistants page
 * (`/dashboard/ai-assistants`) shows about Jobak's MCP server. Imports only
 * other shared files (see `src/shared/README.md`).
 * Guide: docs/technical/features/mcp-server.md.
 *
 * GET /api/v1/ai-assistants → AiAssistantsInfo
 *   401  { error, code }   nobody is signed in
 */

export const AI_ASSISTANTS_API_PATH = "/api/v1/ai-assistants";

/** Where the page lists a tool: writing with Jobak's methods, the user's CVs and preferences, or jobs. */
export type McpToolGroup = "writing" | "profile" | "jobs";

/** The groups, in the order the page shows them. */
export const MCP_TOOL_GROUPS: readonly McpToolGroup[] = ["writing", "profile", "jobs"];

/** One tool the MCP server offers, as the page lists it. */
export interface AiAssistantTool {
  /** What the assistant calls: `cover_letter_skill`. */
  name: string;
  title: string;
  description: string;
  /** False for a tool that changes the user's data (today only `bookmark_job`). */
  readOnly: boolean;
  group: McpToolGroup;
}

export interface AiAssistantsInfo {
  /**
   * Where to connect. Auth on: `MCP_RESOURCE_URL`, or `null` when it isn't
   * set. Local mode: always `null`; the page builds it from the browser's own
   * address, which the server can't know.
   */
  serverUrl: string | null;
  /** True when auth is on: the assistant signs in with the Jobak account. */
  signIn: boolean;
  /** In the order the server registers them. */
  tools: AiAssistantTool[];
}
