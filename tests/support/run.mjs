#!/usr/bin/env node
/**
 * Runs one or more test levels with Node's test runner:
 *
 *   node tests/support/run.mjs unit architecture
 *   node tests/support/run.mjs integration
 *
 * It finds the files itself, so the levels, the suffixes and the order are
 * the same on every Node version and shell (no glob quoting). Each level runs as `node --import tsx --import
 * ./tests/support/hooks.mjs --test <files>`, with an environment that can't
 * reach a real database (`testEnv`). Plain ESM, not TypeScript: it runs before
 * tsx is loaded.
 *
 * Guide: docs/technical/operations/testing.md
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import pg from "pg";

import { withoutRealData } from "./env.mjs";

/** The compose service's database (compose.yaml). Kept equal to `DEFAULT_TEST_DATABASE_URL` in database.ts. */
export const DEFAULT_TEST_DATABASE_URL = "postgres://jobak:jobak@localhost:54329/jobak_test?sslmode=disable";

/** A fixed, obviously fake key for `encryptSecret` in tests. */
export const TEST_ENCRYPTION_SECRET = "a".repeat(64);

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const LEVELS = ["unit", "architecture", "integration"];

/** Every file under `dir` ending in `suffix`, at any depth, sorted. A missing folder has none. */
export function findTestFiles(dir, suffix = ".test.ts") {
    if (!existsSync(dir)) return [];
    const found = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) found.push(...findTestFiles(path, suffix));
        else if (entry.name.endsWith(suffix)) found.push(path);
    }
    return found.sort();
}

/** The environment a level's tests run with: `base` minus anything that reaches real data. */
export function testEnv(level, base) {
    const env = withoutRealData({ ...base });
    env.NODE_ENV = "test";
    if (level === "integration") {
        env.AUTH_ENABLED = "false";
        env.ENCRYPTION_SECRET = TEST_ENCRYPTION_SECRET;
        env.TEST_DATABASE_URL ??= DEFAULT_TEST_DATABASE_URL;
    }
    return env;
}

/** Loads TypeScript (tsx) and the test hooks into a Node process. */
const HOOKS = ["--import", "tsx", "--import", "./tests/support/hooks.mjs"];

/** Node's arguments for running `files` under tsx and the test hooks. */
export function nodeArgs(files) {
    return [...HOOKS, "--test", ...files];
}

/** Fails fast, with one line saying what to do, when the test Postgres isn't up. */
async function checkReachable(url) {
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
    try {
        await client.connect();
        await client.end();
        return true;
    } catch {
        const { hostname, port } = new URL(url);
        console.error(
            `Test database not reachable at ${hostname}:${port || 5432}. Start it with: pnpm db:test:up (needs Docker Desktop).`,
        );
        return false;
    }
}

async function runLevel(level) {
    const files = findTestFiles(join(ROOT, "tests", level)).map((file) => relative(ROOT, file));
    if (files.length === 0) {
        console.log(`[${level}] no test files`);
        return 0;
    }
    const env = testEnv(level, process.env);
    if (level === "integration") {
        if (!(await checkReachable(env.TEST_DATABASE_URL))) return 1;
        console.log("[integration] building the template database (every migration, on plain Postgres)");
        const prepare = spawnSync(process.execPath, [...HOOKS, "tests/support/prepare.ts", "template"], {
            cwd: ROOT,
            env,
            stdio: "inherit",
        });
        if (prepare.status !== 0) return 1;
    }
    console.log(`[${level}] ${files.length} file(s)`);
    const run = spawnSync(process.execPath, nodeArgs(files), { cwd: ROOT, env, stdio: "inherit" });
    return run.status ?? 1;
}

async function main(levels) {
    const unknown = levels.filter((level) => !LEVELS.includes(level));
    if (levels.length === 0 || unknown.length > 0) {
        console.error(`Usage: node tests/support/run.mjs <${LEVELS.join("|")}>...`);
        process.exit(2);
    }
    let failed = false;
    for (const level of levels) {
        if ((await runLevel(level)) !== 0) failed = true;
    }
    process.exit(failed ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2));
}
