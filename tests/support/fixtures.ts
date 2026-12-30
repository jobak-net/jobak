/** Request bodies several integration tests share, built from the contracts' types. */
import type { JobPreferences } from "@/shared/contracts/preferences";

/** Complete preferences: every onboarding step answered, a title from the seeded catalogue (023). */
export const VALID_PREFERENCES: JobPreferences = {
    location: { worldwide: true, countries: [] },
    workModes: ["remote"],
    jobTitles: ["Software Developer"],
    keywords: ["typescript"],
    jobTypes: ["full-time"],
    seniorities: ["entry", "mid"],
    field: "software-engineering",
};

/** A CV long enough for the 200-character minimum. */
export const CV_TEXT = "Experienced software developer. ".repeat(10).trim();
