import type { RateLimitPolicy } from "@/backend/shared/types/rate-limit";

/**
 * Every integration's default rate limit, by name — the one place to look up
 * or change how often something may happen.
 *
 * Two kinds, same shape:
 *  - **Our API**, per route: protects us. A route picks one with
 *    `withMiddlewares({ rateLimit: "<name>" })`; `by` says who is counted.
 *  - **Services we call** (AI providers, outside APIs): keeps us under their
 *    quota. Code that calls one runs `enforceRateLimit("<name>", key)` first.
 *    Name it after the service, set it from the service's documented limit,
 *    and leave headroom.
 *
 * Each default can be changed per environment without a code change:
 * `RATE_LIMIT_<NAME>` (dots and dashes as `_`, upper case) set to `<limit>/<window>`
 * — `30/1m`, `5/10s`, `1000/1h` — or `off`. See `config.ts`.
 */
export const RATE_LIMIT_POLICIES = {
    /* ── Our API ─────────────────────────────────────────────── */

    /** The public feedback form. Backed by the database's own flood guard (011_feedback.sql). */
    feedback: { limit: 3, windowSeconds: 60, by: "user" },

    /** The public job board and its job pages: a page view is one call. */
    "job-board": { limit: 120, windowSeconds: 60, by: "ip" },

    /** Members' Find jobs elsewhere results into the shared pool: one call per site searched (39 sites × a few searches an hour). */
    "job-contributions": { limit: 120, windowSeconds: 3600, by: "user" },

    /** The jobs feed self-hosted installs import (up to 500 jobs a page): enough for an hourly import, too few to scrape the pool through us. */
    "jobs-feed": { limit: 30, windowSeconds: 60, by: "ip" },

    /** The public talent directory: a page view is one call. */
    talent: { limit: 60, windowSeconds: 60, by: "ip" },

    /** Title search as you type (debounced in the browser). */
    "job-titles": { limit: 120, windowSeconds: 60, by: "user" },

    /** Claiming a referral code: a handful per minute is plenty for a person, too few to guess codes. */
    "referrals.claim": { limit: 10, windowSeconds: 60, by: "user" },

    /** Connecting an AI key: each try calls the provider. Plenty for typos, too few to test stolen keys through us. */
    "ai-settings.key": { limit: 10, windowSeconds: 60, by: "user" },

    /** Writing a cover letter: each run is a full AI call on the user's key. A person doesn't need more. */
    "ai-tools.cover-letter": { limit: 6, windowSeconds: 60, by: "user" },

    /** Reviewing a CV and writing its improved version: one budget for both endpoints, each a full AI call on the user's key. */
    "ai-tools.cv-review": { limit: 6, windowSeconds: 60, by: "user" },

    /** Analysing a CV against a job and writing the tailored CV: one budget for both endpoints, each a full AI call. */
    "ai-tools.cv-tailor": { limit: 6, windowSeconds: 60, by: "user" },

    /** Writing an email to HR: a short AI call on the user's key. A few drafts a minute is plenty. */
    "ai-tools.hr-email": { limit: 10, windowSeconds: 60, by: "user" },

    /** Answering a form's questions: one full AI call on the user's key for up to fifteen answers. */
    "ai-tools.application-questions": { limit: 6, windowSeconds: 60, by: "user" },

    /** Saving the name or a CV, deleting a CV: a few per tool run. Bounds a loop, not a person. */
    applicant: { limit: 30, windowSeconds: 60, by: "user" },

    /** An AI assistant's calls to the MCP tools (`/api/mcp`), all tools together. Bounds a runaway agent loop, not a person. */
    mcp: { limit: 120, windowSeconds: 60, by: "user" },

    /** Scoring new matches with the member's own AI key: each call is up to three AI requests (40 candidates, batches of 15). Opening the dashboard runs it once. */
    "matches.refresh": { limit: 4, windowSeconds: 60, by: "user" },

    /* ── Services we call ────────────────────────────────────── */

    // The AI providers, per user: each user brings their own key, so each
    // counts against their own quota. Counted by every AI client before it
    // calls (integrations module, `ai/infrastructure/base-ai-client.ts`),
    // keyed by provider id — so a policy per id in `AI_PROVIDER_IDS` is
    // required, or the build fails.
    // Set under each provider's entry-level limit, so a user hits ours (a
    // clear wait) before theirs.

    /** Groq's free tier allows about 30 requests a minute on most models. */
    groq: { limit: 20, windowSeconds: 60 },
    /** Gemini's free tier allows about 10 a minute on Flash. */
    gemini: { limit: 8, windowSeconds: 60 },
    /** Paid only; the lowest tier allows hundreds a minute. This bounds a runaway loop, not the quota. */
    openai: { limit: 30, windowSeconds: 60 },
    /** Paid only; the lowest tier allows 50 a minute. */
    anthropic: { limit: 30, windowSeconds: 60 },

    /**
     * Reading skills from GitHub (raw.githubusercontent.com), for everyone
     * at once (`"global"`). Results are cached, so this only counts cache
     * misses: a few a minute at most. Bounds a bug that bypasses the cache.
     */
    "skills-github": { limit: 60, windowSeconds: 60 },

    /**
     * The team's Telegram alerts (a feedback submission is one message), for
     * everyone at once (`"global"`). Telegram allows about 20 messages a
     * minute into one group; the feedback route's own limit and the
     * database's flood guard keep us far below it.
     */
    telegram: { limit: 20, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicyName = keyof typeof RATE_LIMIT_POLICIES;
