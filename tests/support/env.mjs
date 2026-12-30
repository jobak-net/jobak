/**
 * The variables that could point a test at a real database or change its
 * limits. The runner leaves them out of every test process it starts, and the
 * hooks delete them from any process they load into (a single file run from
 * the debugger, say), so a test can only reach the database it sets itself.
 */
const REAL_DATA_VARIABLES = ["DATABASE_URL", "SUPABASE_DB_URL", "SUPABASE_DB_CA_CERT", "SUPABASE_DB_CA_CERT_PEM"];

export function reachesRealData(key) {
    return REAL_DATA_VARIABLES.includes(key) || key.startsWith("RATE_LIMIT_");
}

/** Deletes those variables from `env`, in place, and returns it. */
export function withoutRealData(env) {
    for (const key of Object.keys(env)) {
        if (reachesRealData(key)) delete env[key];
    }
    return env;
}
