import {
  JOB_BOARD_DEFAULT_PAGE_SIZE,
  JOB_BOARD_SEARCH_MAX,
  type RegionFilter,
  type WorkplaceFilter,
} from "@/shared/contracts/job-board";
import { JOB_CATEGORIES } from "@/shared/job-categories";
import { SIGN_IN_HREF } from "@/shared/routes";

/*
 * The board's URL: what each filter can be, reading it back from
 * `searchParams`, and building the link for a filter change. Filters are
 * links, not state — every combination is a real, crawlable URL.
 */

/**
 * Divisible by both grid widths (2 and 3 columns), so the last row of a full
 * page is never a lone card hanging off the left.
 */
export const PAGE_SIZE = JOB_BOARD_DEFAULT_PAGE_SIZE;

export const REGIONS: { value: RegionFilter; label: string }[] = [
  { value: "mena", label: "MENA" },
  { value: "remote", label: "Remote" },
  { value: "all", label: "Everywhere" },
];

export const WORKPLACES: { value: WorkplaceFilter; label: string }[] = [
  { value: "all", label: "Any" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

export function readRegion(value: string | undefined): RegionFilter {
  return value === "remote" || value === "all" ? value : "mena";
}

export function readWorkplace(value: string | undefined): WorkplaceFilter {
  return value === "remote" || value === "hybrid" || value === "onsite" ? value : "all";
}

/** Unrecognised values fall back to "all" rather than returning nothing. */
export function readCategory(value: string | undefined): string {
  return value && JOB_CATEGORIES.some((c) => c.value === value) ? value : "all";
}

/** `?page=0`, `?page=-3` and `?page=banana` all mean page one. */
export function readPage(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1;
}

export const CATEGORY_OPTIONS = [
  { value: "all", label: "All" },
  ...JOB_CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
];

/**
 * Only the non-default parts, so the canonical `/jobs` stays clean.
 *
 * `page` is deliberately opt-in: the filter and search links never pass it, so
 * changing any filter drops you back to page one rather than onto page 7 of a
 * result set that may only have two.
 */
export function hrefFor(next: {
  region?: RegionFilter;
  workplace?: WorkplaceFilter;
  q?: string;
  category?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (next.region && next.region !== "mena") params.set("region", next.region);
  if (next.workplace && next.workplace !== "all") params.set("workplace", next.workplace);
  if (next.category && next.category !== "all") params.set("category", next.category);
  if (next.q) params.set("q", next.q);
  if (next.page && next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  return query ? `/jobs?${query}` : "/jobs";
}

/** The board's query string, as Next hands it to the page. */
export interface BoardSearchParams {
  region?: string;
  workplace?: string;
  q?: string;
  category?: string;
  page?: string;
  /** `1` when an old job link sent the visitor here (`CLOSED_JOB_HREF`). */
  closed?: string;
}

/** What a board URL selects, read back and bounded. */
export interface BoardView {
  region: RegionFilter;
  workplace: WorkplaceFilter;
  category: string;
  search: string;
  page: number;
  /** Show the "that job has closed" note. `hrefFor` never carries it on. */
  closed: boolean;
}

export function readBoardView(params: BoardSearchParams): BoardView {
  return {
    region: readRegion(params.region),
    workplace: readWorkplace(params.workplace),
    category: readCategory(params.category),
    search: (params.q ?? "").slice(0, JOB_BOARD_SEARCH_MAX),
    page: readPage(params.page),
    closed: params.closed === "1",
  };
}

/** Where a link to a job that has closed or was taken down sends the visitor. */
export const CLOSED_JOB_HREF = "/jobs?closed=1";

/** Sign in, then come back to `back` (a path on this site, e.g. the same filtered board). */
export function signInHref(back: string): string {
  return `${SIGN_IN_HREF}?redirect_url=${encodeURIComponent(back)}`;
}

/** The signed-out board's line about the jobs members found, or null when there are none. */
export function hiddenJobsNote(count: number): string | null {
  if (count <= 0) return null;
  return `Members have found ${count} more job${count === 1 ? "" : "s"}.`;
}
