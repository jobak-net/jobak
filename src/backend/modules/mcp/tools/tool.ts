import type { z } from "zod";

import type { PublicUser } from "@/backend/modules/auth/domain/entities/user.entity";
import type { McpToolGroup } from "@/shared/contracts/ai-assistants";

/**
 * One MCP tool: what the assistant sees (name, title, description, input) and
 * what it does for the user the call runs as.
 *
 * The user is handed in by `runTool`, from the token. The input never carries
 * a user id (the `mcp-tools` architecture rule checks it), and `run` calls a
 * module's use case through that module's entry, like a route handler does.
 */
export interface JobakTool<S extends z.ZodObject = z.ZodObject> {
  /** snake_case, what the assistant calls: `list_job_matches`. */
  name: string;
  title: string;
  /** When to use it: the assistant picks tools by this. */
  description: string;
  input: S;
  /** True when it changes nothing, so clients may call it without asking. */
  readOnly: boolean;
  /** For a tool that changes data: calling it twice with the same input does no more than once. */
  idempotent?: boolean;
  /** Where the AI assistants page lists it (`/dashboard/ai-assistants`). */
  group: McpToolGroup;
  run(user: PublicUser, args: z.output<S>): Promise<unknown>;
}

/** Declares a tool with its input's types inferred. */
export function defineTool<S extends z.ZodObject>(tool: JobakTool<S>): JobakTool<S> {
  return tool;
}
