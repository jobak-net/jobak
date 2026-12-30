import type { McpServer } from "@modelcontextprotocol/server";

import { defaultRunDeps } from "./composition";
import { type RunDeps, runTool } from "./lib/run-tool";
import { JOBAK_TOOLS } from "./tools";
import type { JobakTool } from "./tools/tool";

/**
 * Registers every Jobak tool on an MCP server. Each call runs through
 * `runTool`: the caller comes from the request's auth info (Clerk's verified
 * token, or the local owner), never from the tool's input.
 *
 * `deps` is read per call, so a change of `AUTH_ENABLED` is seen at once.
 */
export function registerJobakTools(server: McpServer, deps: () => RunDeps = defaultRunDeps): void {
  for (const tool of JOBAK_TOOLS as readonly JobakTool[]) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        // MCP's defaults assume a tool that writes may destroy: none of ours does.
        annotations: tool.readOnly
          ? { readOnlyHint: true }
          : { readOnlyHint: false, destructiveHint: false, idempotentHint: tool.idempotent ?? false },
      },
      (args, ctx) => runTool(tool, args, ctx.http?.authInfo, deps()),
    );
  }
}
