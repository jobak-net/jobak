/**
 * End-to-end tests: the built app in Chromium. Guide: docs/technical/operations/testing.md
 *
 * `pnpm test:e2e` first prepares `jobak_e2e_test` (a fresh copy of the
 * migrated template), then Playwright builds and starts the app on port 3100
 * with auth off, pointed at that database and nothing else.
 */
import { defineConfig, devices } from "@playwright/test";

import { assertTestDatabaseUrl, serverUrl } from "./tests/support/test-database-url";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const DATABASE_URL = serverUrl("jobak_e2e_test");
assertTestDatabaseUrl(DATABASE_URL, "DATABASE_URL");

/**
 * The app's environment. Next fills a variable from .env / .env.local only when
 * it isn't set at all, so the database variables are set to empty strings here:
 * a developer's own .env.local can never point the e2e app at a real database.
 */
const APP_ENV: Record<string, string> = {
    AUTH_ENABLED: "false",
    DATABASE_URL,
    SUPABASE_DB_URL: "",
    SUPABASE_DB_CA_CERT: "",
    SUPABASE_DB_CA_CERT_PEM: "",
    ENCRYPTION_SECRET: "a".repeat(64),
    BACKEND_BASE_URL: BASE_URL,
    NEXT_PUBLIC_BASE_URL: BASE_URL,
    PORT: String(PORT),
};

export default defineConfig({
    testDir: "tests/e2e",
    outputDir: "test-results",
    // One app, one database: the journey runs in order.
    workers: 1,
    // No retries: a retry reuses jobak_e2e_test, where the first attempt has
    // already onboarded the owner, so it can only fail and hide the real error.
    retries: 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
    // Reduced motion: the app's own "prefers-reduced-motion" path skips its
    // animations (the onboarding setup screen would otherwise take ~10 s).
    use: { baseURL: BASE_URL, trace: "retain-on-failure", reducedMotion: "reduce" },
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
    webServer: {
        command: `pnpm build && pnpm start -p ${PORT}`,
        url: BASE_URL,
        timeout: 300_000,
        reuseExistingServer: !process.env.CI,
        env: APP_ENV,
        stdout: "pipe",
    },
});
