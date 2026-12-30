/**
 * Which Postgres the app (and the migration script) connects to.
 *
 * `DATABASE_URL` is the standard name, and what a self-hosted copy sets.
 * `SUPABASE_DB_URL` is what every existing setup already has, so it still
 * works on its own. If both are set to different databases nothing guesses:
 * a platform that injects its own `DATABASE_URL` must never quietly move the
 * app off the database it was using.
 *
 * No `server-only` import: the migration script, which runs in plain Node,
 * uses it too. It reads only what it's given.
 */
export function resolveDatabaseUrl(env: Record<string, string | undefined>): string {
    const database = env.DATABASE_URL?.trim() || undefined;
    const supabase = env.SUPABASE_DB_URL?.trim() || undefined;

    if (database && supabase && database !== supabase) {
        throw new Error(
            "DATABASE_URL and SUPABASE_DB_URL are both set, to different databases. " +
                "Keep one: DATABASE_URL for your own Postgres, or SUPABASE_DB_URL for Supabase.",
        );
    }

    const url = database ?? supabase;
    const name = database ? "DATABASE_URL" : "SUPABASE_DB_URL";

    if (!url) {
        throw new Error(
            "No database configured. Set DATABASE_URL to your Postgres connection string, " +
                "or SUPABASE_DB_URL to the one from the Supabase dashboard " +
                "(Project Settings → Database → Connection string → URI), not the API URL or anon key.",
        );
    }

    /*
     * A placeholder parses as a valid-but-meaningless connection string: `pg`
     * falls back to libpq defaults and tries to resolve a host literally named
     * "base", producing `getaddrinfo ENOTFOUND base`, which says nothing about
     * the real problem. Fail with something actionable, showing only the start.
     */
    if (!/^postgres(ql)?:\/\//.test(url)) {
        throw new Error(
            `${name} does not look like a connection string (got "${url.slice(0, 12)}…"). ` +
                "It must start with postgresql:// or postgres://.",
        );
    }

    return url;
}
