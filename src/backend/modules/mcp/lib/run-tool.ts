import type { CallToolResult } from "@modelcontextprotocol/server";
import type { z } from "zod";

import { BaseError } from "@/backend/shared/exceptions";
import { reportError } from "@/backend/shared/observability";
import { ERROR_MESSAGES } from "@/shared/errors";

import type { JobakTool } from "../tools/tool";
import { type CallerDeps, resolveCaller } from "./caller";

export interface RunDeps {
  caller: CallerDeps;
  /** `enforceRateLimit` from `@/backend/shared/rate-limit`; throws `TooManyRequestsError` when over. */
  enforce(policy: "mcp", key: string): Promise<unknown>;
}

/**
 * Runs one tool call, the MCP counterpart of `withMiddlewares`:
 *
 *     who is calling → rate limit → the tool → result
 *
 * A Jobak exception becomes a tool error with the shared message (and its
 * developer detail, which the API sends too), so the assistant can tell the
 * user what went wrong. Anything else is logged, reported to Sentry (when it's
 * set up) with the tool's name and the caller, and answered with the generic
 * "service unavailable": no message, path or stack reaches the client.
 */
export async function runTool<S extends z.ZodObject>(
  tool: JobakTool<S>,
  args: z.output<S>,
  authInfo: unknown,
  deps: RunDeps,
): Promise<CallToolResult> {
  let userId: string | null = null;
  try {
    const user = await resolveCaller(authInfo, deps.caller);
    userId = user.id;
    await deps.enforce("mcp", user.id);
    const data = await tool.run(user, args);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  } catch (error) {
    if (error instanceof BaseError) {
      const text = error.detail && error.code !== "unauthorized" ? `${error.userMessage}\n${error.detail}` : error.userMessage;
      return { isError: true, content: [{ type: "text", text }] };
    }
    console.error(`[mcp] ${tool.name} failed`, error);
    reportError(error, { label: `mcp.${tool.name}`, userId });
    return { isError: true, content: [{ type: "text", text: ERROR_MESSAGES["service-unavailable"] }] };
  }
}
