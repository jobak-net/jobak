import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * The self-hosting image and compose file (deploy/docker/README.md). What is
 * checked is what would leak or open an instance if it drifted; the build
 * itself is checked by building it.
 */
const read = (path: string) => readFileSync(path, "utf8");
const lines = (text: string) =>
    text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"));

test(".dockerignore keeps every env file out of the build context", () => {
    const ignored = lines(read(".dockerignore"));
    for (const pattern of [".env", ".env.*", "**/.env", "**/.env.*"]) {
        assert.ok(ignored.includes(pattern), `.dockerignore must list ${pattern}`);
    }
    // a `!` line would put one back
    assert.deepEqual(ignored.filter((line) => line.startsWith("!") && line.includes(".env")), []);
});

test("the Dockerfile refuses to build without an explicit sign-in mode", () => {
    const dockerfile = read("Dockerfile");
    assert.match(dockerfile, /^ARG AUTH_ENABLED\s*$/m, "AUTH_ENABLED is a build argument with no default");
    assert.match(dockerfile, /AUTH_ENABLED must be/, "the build stops with a message when it is missing");
});

test("the self-hosting compose file publishes the app on localhost only and holds no secrets", () => {
    const compose = read("deploy/docker/compose.yaml");
    assert.match(compose, /- "127\.0\.0\.1:\$\{JOBAK_PORT:-3000\}:3000"/);
    // the database is reached over the compose network, never published
    const db = compose.slice(compose.indexOf("\n  db:"), compose.indexOf("\n  migrate:"));
    assert.doesNotMatch(db, /^\s*ports:/m);
    // secrets come from the environment, required, never written here
    for (const name of ["POSTGRES_PASSWORD", "ENCRYPTION_SECRET", "AUTH_ENABLED"]) {
        assert.match(compose, new RegExp(`\\$\\{${name}:\\?`), `${name} is required from the environment`);
    }
    assert.doesNotMatch(compose, /(PASSWORD|SECRET|KEY)\s*[:=]\s*["']?[A-Za-z0-9+/_-]{8,}["']?\s*$/m);
});

test("the example environment file has no values for secrets", () => {
    const example = lines(read("deploy/docker/.env.example"));
    for (const name of ["POSTGRES_PASSWORD", "ENCRYPTION_SECRET", "CLERK_SECRET_KEY"]) {
        assert.ok(example.includes(`${name}=`), `${name} is listed, empty`);
    }
});
