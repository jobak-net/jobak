import type { ContributedJob } from "@/shared/contracts/job-contributions";

import { sharesTitleWord } from "./relevance";

/** A job posted longer ago than this is left out: the pool is for open jobs. */
export const MAX_AGE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const UNIT_MS: Record<string, number> = {
    minute: 60 * 1000,
    hour: 60 * 60 * 1000,
    day: DAY_MS,
    week: 7 * DAY_MS,
    month: 30 * DAY_MS,
    year: 365 * DAY_MS,
};

/** Time zones put a fresh posting up to a day "ahead"; anything later is not a real date. */
const MAX_AHEAD_MS = DAY_MS;

/**
 * When the job was posted, from an ISO date or the relative text some sites
 * give ("4 days ago", "30+ days ago"). Null when it can't be read, or when it
 * claims to be more than a day in the future (a typo, or a listing trying to
 * stay "new"): the job is then undated, which is kept.
 */
export function postedDate(text: string | null, now: Date): Date | null {
    if (!text?.trim()) return null;
    const relative = /^(\d+)\+?\s*(minute|hour|day|week|month|year)s?\s+ago$/i.exec(text.trim());
    const date = relative
        ? new Date(now.getTime() - Number(relative[1]) * UNIT_MS[relative[2]!.toLowerCase()]!)
        : /^\d{4}-\d{2}-\d{2}/.test(text.trim())
          ? new Date(text)
          : null;
    if (!date || Number.isNaN(date.getTime())) return null;
    return date.getTime() - now.getTime() > MAX_AHEAD_MS ? null : date;
}

/**
 * Whether a job may go into the pool: it names its company, wasn't posted
 * more than 30 days ago, and is about what the member searched for.
 */
export function keepable(job: ContributedJob, searchTitle: string, now: Date): boolean {
    if (!job.company?.trim()) return false;
    const posted = postedDate(job.postedAt, now);
    if (posted && now.getTime() - posted.getTime() > MAX_AGE_DAYS * DAY_MS) return false;
    return sharesTitleWord(searchTitle, job.title);
}

/** Boards that list remote jobs only, by their id in Find jobs elsewhere's catalogue. */
const REMOTE_ONLY_SITES = new Set(["himalayas", "remote-ok", "we-work-remotely"]);

/**
 * `remote` when the job is: the title or location says so ("Remote",
 * "Worldwide", "Anywhere"), the site lists remote jobs only, or it's a
 * Wellfound job with no place (Wellfound is searched for remote jobs unless
 * the member gave a city). Otherwise unknown, which the board and the
 * dashboard show as on-site.
 */
export function workplaceOf(job: Pick<ContributedJob, "title" | "location">, site: string): "remote" | null {
    if (/\b(remote|worldwide|anywhere)\b/i.test(`${job.title} ${job.location ?? ""}`)) return "remote";
    if (REMOTE_ONLY_SITES.has(site)) return "remote";
    if (site === "wellfound" && !job.location?.trim()) return "remote";
    return null;
}
