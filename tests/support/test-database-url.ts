/**
 * The test database's URL rules, with no other imports, so Playwright's config
 * can use them as well as database.ts. Guide: docs/technical/operations/testing.md
 */

/** The compose service's database (compose.yaml). Kept equal to the one in run.mjs. */
export const DEFAULT_TEST_DATABASE_URL = "postgres://jobak:jobak@localhost:54329/jobak_test?sslmode=disable";

const SAFE_NAME = /^[a-z0-9_]+_test$/;

function databaseName(url: string): string {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}

/** Throws unless `url` is set and names a database ending in `_test`. Says which variable it came from. */
export function assertTestDatabaseUrl(url: string | undefined, variable: string): asserts url is string {
    if (!url) throw new Error(`${variable} is not set: tests only run against a database named …_test.`);
    const name = databaseName(url);
    if (!name.endsWith("_test")) {
        throw new Error(`${variable} names the database "${name}": tests only run against a database named …_test.`);
    }
}

/** `TEST_DATABASE_URL`, or the default, after the `_test` check. */
export function testServerUrl(): string {
    const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
    assertTestDatabaseUrl(url, "TEST_DATABASE_URL");
    return url;
}

/** `TEST_DATABASE_URL` with its database replaced by `dbName`. */
export function serverUrl(dbName: string): string {
    if (!SAFE_NAME.test(dbName)) throw new Error(`Refusing to use database "${dbName}": not a …_test name.`);
    const url = new URL(testServerUrl());
    url.pathname = `/${dbName}`;
    return url.href;
}
