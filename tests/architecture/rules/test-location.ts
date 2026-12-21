/**
 * Every test lives in tests/ and is one the runner finds. `pnpm test` runs
 * only tests/<level>/**\/*.test.ts (and Playwright only tests/e2e/*.spec.ts),
 * so a test anywhere else, or with another suffix, would never run while CI
 * stays green.
 */
import type { Violation } from "../lib/source";

const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const FOUND_BY_RUNNER = /^tests\/(unit|integration|architecture)\/.+\.test\.ts$|^tests\/e2e\/.+\.spec\.ts$/;

export function checkTestLocation(paths: string[]): Violation[] {
    const violations: Violation[] = [];
    for (const path of paths) {
        if (!TEST_FILE.test(path) || FOUND_BY_RUNNER.test(path)) continue;
        violations.push({
            file: path,
            line: 1,
            message: path.startsWith("tests/")
                ? "is a test the runner never finds: name it *.test.ts (or tests/e2e/*.spec.ts)"
                : "is a test outside tests/, which never runs: move it to tests/<level>/, mirroring its source path",
        });
    }
    return violations;
}
