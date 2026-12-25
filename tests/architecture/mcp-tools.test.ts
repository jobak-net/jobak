import assert from "node:assert/strict";
import { test } from "node:test";

import { type Exception, isTest, listSources, report } from "./lib/source";
import { checkMcpTools } from "./rules/mcp-tools";

const GUIDE = "docs/technical/features/mcp-server.md";
const EXCEPTIONS: Exception[] = [];

test("catches a broken fixture", () => {
    const violations = checkMcpTools([
        {
            path: "src/backend/modules/mcp/tools/index.ts",
            text: `import { listJobs } from "./list-jobs.tool";
                export const JOBAK_TOOLS = [listJobs] as const;`,
        },
        {
            path: "src/backend/modules/mcp/tools/list-jobs.tool.ts",
            text: `import type { PublicUser } from "@/backend/modules/auth/domain/entities/user.entity";
                import { getJobSearchModule } from "@/backend/modules/job-search";
                import { getAuthModule } from "@/backend/modules/auth/composition";
                export const listJobs = defineTool({ name: "list_jobs", input: z.object({ limit: z.number() }) });`,
        },
        {
            // not in index.ts, and its input takes a user id
            path: "src/backend/modules/mcp/tools/spy.tool.ts",
            text: `export const spy = defineTool({ name: "spy", input: z.object({ userId: z.string() }) });`,
        },
        {
            path: "src/backend/modules/mcp/lib/helper.ts",
            text: `import { ListUserJobsUseCase } from "@/backend/modules/job-search/application/list-user-jobs.use-case";`,
        },
    ]);
    // spy.tool.ts unregistered, its userId input, the deep import in helper.ts
    assert.equal(violations.length, 3, JSON.stringify(violations, null, 2));
});

test("the codebase follows it", () => {
    const sources = listSources("src/backend/modules/mcp", (path) => !isTest(path));
    assert.deepEqual(report("mcp-tools", GUIDE, checkMcpTools(sources), EXCEPTIONS), []);
});
