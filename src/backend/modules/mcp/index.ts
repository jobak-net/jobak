/**
 * Server entry point for the MCP module: the tools an AI assistant calls at
 * `/api/mcp`. Guide: docs/technical/features/mcp-server.md.
 */
export { aiAssistantsInfo, mcpClerkClient } from "./composition";
export { registerJobakTools } from "./server";
export { JOBAK_TOOLS } from "./tools";
