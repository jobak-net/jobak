/**
 * The rule for the n8n workflows this repo ships (`deploy/n8n/*.json`):
 * they reach the database only through a named credential, never hold a
 * secret, and the feed importer stays bounded.
 *
 * Guide: docs/technical/features/job-pipeline.md
 */

interface N8nNode {
    name: string;
    type: string;
    parameters?: Record<string, unknown>;
    credentials?: Record<string, { name?: string }>;
}

/** Text that must never appear in a shipped workflow. */
const SECRET_PATTERNS: [RegExp, string][] = [
    [/password/i, "a password"],
    [/service_role/i, "the service-role key"],
    [/\bsk-[a-z0-9]/i, "an API key (sk-…)"],
    [/apify_api_/i, "an Apify token"],
    [/postgres(ql)?:\/\/[^"\s]*@/i, "a connection string with credentials"],
];

/** Connection fields that would mean the database login is inlined instead of referenced. */
const INLINE_CONNECTION = ["host", "user", "database", "port", "connectionString"];

export function checkN8nWorkflow(path: string, text: string): string[] {
    const problems: string[] = [];
    let workflow: { nodes?: N8nNode[] };
    try {
        workflow = JSON.parse(text);
    } catch {
        return [`${path}: not valid JSON`];
    }
    const nodes = workflow.nodes ?? [];

    for (const [pattern, what] of SECRET_PATTERNS) {
        if (pattern.test(text)) problems.push(`${path}: holds ${what}`);
    }

    const triggers = nodes.filter((n) => n.type === "n8n-nodes-base.scheduleTrigger");
    if (triggers.length !== 1) problems.push(`${path}: needs exactly one schedule trigger, has ${triggers.length}`);

    for (const node of nodes.filter((n) => n.type === "n8n-nodes-base.postgres")) {
        if (!node.credentials?.postgres?.name) problems.push(`${path}: Postgres node "${node.name}" has no named credential`);
        const inline = INLINE_CONNECTION.filter((key) => node.parameters && key in node.parameters);
        if (inline.length > 0) problems.push(`${path}: Postgres node "${node.name}" inlines ${inline.join(", ")}`);
    }

    return problems;
}

/** The import workflow's own promises: the feed URL comes from its config node, and a run reads at most 10 pages. */
export function checkFeedImporter(path: string, text: string): string[] {
    const problems: string[] = [];
    if (!/JOBAK_FEED_URL/.test(text)) problems.push(`${path}: the feed URL isn't read from JOBAK_FEED_URL`);
    if (!/\/api\/v1\/jobs\/feed/.test(text)) problems.push(`${path}: doesn't call /api/v1/jobs/feed`);
    if (!/MAX_PAGES\s*=\s*10\b/.test(text)) problems.push(`${path}: doesn't stop after 10 pages (MAX_PAGES = 10)`);
    return problems;
}
