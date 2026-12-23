/**
 * Prepares test databases before a run:
 *
 *   prepare.ts template   rebuild jobak_template_test (run.mjs, before integration tests)
 *   prepare.ts e2e        the template, then a fresh jobak_e2e_test copy for Playwright's app
 *
 * Run with `node --import tsx --import ./tests/support/hooks.mjs`.
 */
import { buildTemplate, createFromTemplate, dropDatabase } from "./database";

export const E2E_DB = "jobak_e2e_test";

async function main(mode: string | undefined): Promise<void> {
    if (mode !== "template" && mode !== "e2e") {
        throw new Error("Usage: prepare.ts <template|e2e>");
    }
    await buildTemplate();
    if (mode === "e2e") {
        await dropDatabase(E2E_DB);
        await createFromTemplate(E2E_DB);
    }
}

main(process.argv[2]).catch((error) => {
    console.error(`Preparing the test database failed: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
});
