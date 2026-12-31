import { readFileSync } from "fs";
import { join } from "path";

// Next's own precedence: .env.local wins over .env, and a real environment
// variable wins over both. Reading only .env — as this did — meant a developer
// who put SUPABASE_DB_URL where Next reads it got "SUPABASE_DB_URL is not set"
// from the migrator while the app connected fine.
const ENV_FILES = [".env.local", ".env"] as const;

/** Loads `.env.local`, then `.env`, into `process.env`, never over a value already set. */
export function loadDotEnv() {
    for (const file of ENV_FILES) {
        let content: string;

        try {
            content = readFileSync(join(process.cwd(), file), "utf-8");
        } catch {
            continue; // Not present — try the next, then fall back to the real environment.
        }

        for (const line of content.split("\n")) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith("#")) continue;

            const [key, ...rest] = trimmed.split("=");
            if (!key || rest.length === 0) continue;

            // First writer wins, which is what gives .env.local its precedence
            // over .env and gives the real environment precedence over both.
            if (!process.env[key.trim()]) {
                process.env[key.trim()] = rest.join("=").trim();
            }
        }
    }
}
