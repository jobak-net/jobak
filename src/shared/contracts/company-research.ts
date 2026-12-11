/**
 * What the browser sends with the cover-letter, CV-tailor and HR-email requests
 * when the user researched the company: the company's own pages, scraped in the
 * browser with the user's Steel key and cleaned of markup. Untrusted text; the
 * server scans it again before a model sees it. Imports only other shared files
 * (see `src/shared/README.md`).
 */

import type { PostingFinding } from "@/shared/ai-tools";

export interface CompanyPage {
  url: string;
  title: string;
  text: string;
}

export interface CompanyResearch {
  /** The company's site, as the user gave it or the posting named it. */
  website: string;
  pages: CompanyPage[];
}

/** What a scan found in one company page, tagged with the page it came from. */
export type CompanyPageFinding = PostingFinding & { url: string };

export const COMPANY_RESEARCH_LIMITS = { pages: 4, pageText: 2_500, title: 200, url: 2_000 } as const;

/** Total company text each tool accepts (the Zod cap). */
export const COMPANY_TEXT_MAX = { coverLetter: 6_000, cvTailor: 3_000, hrEmail: 5_000 } as const;
