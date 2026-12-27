import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { checkFeedImporter, checkN8nWorkflow } from "./rules/n8n-workflows";

const DIR = "deploy/n8n";
const IMPORTER = "import-jobak-feed.json";

test("catches a broken fixture", () => {
    const fixture = JSON.stringify({
        nodes: [
            { name: "Every Hour", type: "n8n-nodes-base.scheduleTrigger" },
            { name: "Insert", type: "n8n-nodes-base.postgres", parameters: { host: "db", query: "SELECT 1" } },
            { name: "Config", type: "n8n-nodes-base.code", parameters: { jsCode: "const key = 'sk-abc123'; const password = 'x';" } },
        ],
    });
    const problems = checkN8nWorkflow("fixture.json", fixture);
    assert.ok(problems.some((p) => p.includes("a password")));
    assert.ok(problems.some((p) => p.includes("an API key")));
    assert.ok(problems.some((p) => p.includes("no named credential")));
    assert.ok(problems.some((p) => p.includes("inlines host")));
    assert.ok(checkFeedImporter("fixture.json", fixture).length === 3);
});

test("every shipped n8n workflow follows the rule", () => {
    const files = readdirSync(DIR).filter((name) => name.endsWith(".json"));
    assert.ok(files.includes(IMPORTER), `${DIR}/${IMPORTER} exists`);
    const problems = files.flatMap((name) => {
        const path = join(DIR, name);
        const text = readFileSync(path, "utf8");
        return [...checkN8nWorkflow(path, text), ...(name === IMPORTER ? checkFeedImporter(path, text) : [])];
    });
    assert.deepEqual(problems, []);
});
