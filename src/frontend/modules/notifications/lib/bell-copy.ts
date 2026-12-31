import type { NewMatchesNotice, NewMatchJob } from "@/shared/contracts/notifications";

/**
 * The bell's wording. Nothing is scored in the background, so it says the
 * jobs match the member's titles, never that they're strong matches.
 */
export function newMatchesHeadline(count: number): string {
    if (count === 0) return "Nothing new since you last looked";
    return count === 1 ? "1 new job matches your titles" : `${count} new jobs match your titles`;
}

/** Whether the bell has something to show: switched on, and jobs arrived. */
export function hasNews(notice: NewMatchesNotice | undefined): boolean {
    return Boolean(notice?.enabled && notice.count > 0);
}

/** The line under a job's title: its company, and its place when the posting names one. */
export function jobLine(job: NewMatchJob): string {
    return job.location ? `${job.company} · ${job.location}` : job.company;
}
