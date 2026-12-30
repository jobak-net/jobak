import { clerkInstrumentHandler, clerkInstrumentServer } from "@clerk/mcp-tools/next";
import { createMcpHandler } from "mcp-handler";

import { mcpClerkClient, registerJobakTools } from "@/backend/modules/mcp";
import { isAuthEnabled } from "@/shared/auth";
import { getMcpAuthOptions } from "@/shared/mcp/mcp-auth";

/**
 * /api/mcp — Jobak's MCP server: the tools an AI assistant (Claude, Cursor…)
 * calls for the signed-in user. Guide: docs/technical/features/mcp-server.md.
 *
 * Not wrapped in `withMiddlewares`: the MCP handler parses and validates the
 * JSON-RPC, Clerk's `clerkInstrumentHandler` checks the OAuth token (401 with
 * the metadata pointer when there is none), and every tool call runs through
 * `runTool` (caller, rate limit, errors) in the MCP module.
 *
 * With `AUTH_ENABLED=false` there is no OAuth: every call is the local owner,
 * as in the web app. The mode is read on every request, like the rest of the
 * app, and each mode's handler is built once.
 */
export const dynamic = "force-dynamic";

const SERVER_INFO = { name: "jobak", version: "1.0.0" };

type Handler = (request: Request) => Promise<Response>;
let localHandler: Handler | undefined;
let clerkHandler: Handler | undefined;

function handler(): Handler {
  if (!isAuthEnabled()) {
    localHandler ??= createMcpHandler((server) => registerJobakTools(server), { serverInfo: SERVER_INFO });
    return localHandler;
  }
  clerkHandler ??= clerkInstrumentHandler(
    createMcpHandler(
      (server) => {
        clerkInstrumentServer(server);
        registerJobakTools(server);
      },
      { serverInfo: SERVER_INFO },
    ),
    // Our keys, either name of the publishable key (Clerk alone reads only NEXT_PUBLIC_…).
    { ...getMcpAuthOptions(), clerkClient: mcpClerkClient },
  );
  return clerkHandler;
}

const route = (request: Request) => handler()(request);

export { route as DELETE, route as GET, route as POST };
