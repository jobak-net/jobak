import { MCP_TOOL_GROUPS, type AiAssistantsInfo, type AiAssistantTool, type McpToolGroup } from "@/shared/contracts/ai-assistants";

/** The path of the MCP endpoint on any Jobak server. */
export const MCP_PATH = "/api/mcp";

/**
 * The address to connect an assistant to. Auth on: the server's
 * `MCP_RESOURCE_URL` (`null` when it isn't set). Local mode: the browser's own
 * origin, which only the browser knows (a LAN address, a proxy, Docker);
 * `null` until it's known, after hydration.
 */
export function mcpAddress(info: Pick<AiAssistantsInfo, "serverUrl" | "signIn">, browserOrigin: string | null): string | null {
  if (info.signIn) return info.serverUrl;
  return browserOrigin ? `${browserOrigin}${MCP_PATH}` : null;
}

/** The line that adds Jobak to Claude Code. */
export function claudeCodeCommand(url: string): string {
  return `claude mcp add --transport http jobak ${url}`;
}

/** Cursor's `~/.cursor/mcp.json` entry for Jobak. */
export function cursorConfig(url: string): string {
  return JSON.stringify({ mcpServers: { jobak: { url } } }, null, 2);
}

/**
 * What the connect steps offer to copy. With no address (auth on without
 * `MCP_RESOURCE_URL`, or local mode before the page knows its origin) there is
 * nothing to copy: a placeholder in a shell line would break when pasted.
 */
export function connectSnippets(address: string | null): { claudeCode: string; cursor: string } | null {
  if (!address) return null;
  return { claudeCode: claudeCodeCommand(address), cursor: cursorConfig(address) };
}

const GROUP_LABELS: Record<McpToolGroup, string> = {
  writing: "Writing with Jobak's methods",
  profile: "Your CVs and preferences",
  jobs: "Jobs",
};

export interface ToolGroup {
  group: McpToolGroup;
  label: string;
  tools: AiAssistantTool[];
}

/** The tools in the page's sections, in `MCP_TOOL_GROUPS` order; a group with no tools is left out. */
export function groupTools(tools: AiAssistantTool[]): ToolGroup[] {
  return MCP_TOOL_GROUPS.map((group) => ({ group, label: GROUP_LABELS[group], tools: tools.filter((t) => t.group === group) })).filter(
    (g) => g.tools.length > 0,
  );
}
