import type {
    JobPreferences,
    JobType,
    LocationPreference,
    Seniority,
    WorkMode,
} from "@/shared/contracts/preferences";
import { applySearchRules, SENIORITIES } from "@/shared/preferences/search-rules";

/*
 * The shapes are the API contract (`@/shared/contracts/preferences`) and the
 * search rules are shared with the frontend (`@/shared/preferences/search-rules`),
 * so both apply the same ones. Re-exported for the rest of the backend. What
 * is the server's alone lives here: reading untrusted input, and the stored row.
 */
export type { JobPreferences, JobType, LocationPreference, Seniority, WorkMode };
export {
    applySearchRules,
    EMPTY_PREFERENCES,
    JOB_TYPES,
    MENA_COUNTRY_CODES,
    SENIORITIES,
    WORK_MODES,
} from "@/shared/preferences/search-rules";

export interface StoredPreferences extends JobPreferences {
    onboardingCompleted: boolean;
}

const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * Untrusted input (a request body) → preferences of the right shape.
 *
 * Anything missing or of the wrong type becomes empty rather than an error;
 * `applySearchRules` then normalises values and the onboarding steps decide
 * whether what is left is complete. So a malformed request fails as
 * "incomplete", with a message, instead of as a crash.
 */
export function parsePreferences(raw: unknown): JobPreferences {
    const input = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const location = (typeof input.location === "object" && input.location !== null
        ? input.location
        : {}) as Record<string, unknown>;

    return applySearchRules({
        location: { worldwide: location.worldwide === true, countries: strings(location.countries) },
        workModes: strings(input.workModes) as WorkMode[],
        jobTitles: strings(input.jobTitles),
        keywords: strings(input.keywords),
        jobTypes: strings(input.jobTypes) as JobType[],
        seniorities: strings(input.seniorities) as Seniority[],
        field: typeof input.field === "string" ? input.field : null,
    });
}

const isSeniority = (value: unknown): value is Seniority =>
    typeof value === "string" && (SENIORITIES as readonly string[]).includes(value);

/**
 * The levels stored for a member, from the `seniorities` list and the old
 * single `seniority` column (migration 033).
 *
 * Staging and production share one database, and the code from before the
 * list reads and writes only the old column. This code writes both, the old
 * column holding the list's first level (`legacySeniority`). So when the old
 * column holds a level the list doesn't, or is empty while the list isn't,
 * the old code changed it since, and it wins.
 */
export function storedSeniorities(legacy: string | null, list: readonly string[] | null): Seniority[] {
    const levels = (list ?? []).filter(isSeniority);
    if (legacy === null) return [];
    if (!isSeniority(legacy)) return [];
    return levels.includes(legacy) ? levels : [legacy];
}

/** What the old single `seniority` column gets: the list's first level, or null for any level. */
export function legacySeniority(levels: readonly Seniority[]): Seniority | null {
    return levels[0] ?? null;
}
