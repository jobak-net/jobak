import type { CompanyPage } from "@/shared/contracts/company-research";

/** A page is cut to what is left only when at least this much remains. */
const MIN_CUT = 200;

/**
 * Fits company pages into `maxChars` of text, keeping them in order. A page that
 * doesn't fit whole is cut to the room left when at least 200 characters remain;
 * otherwise it and every page after it are dropped. `trimmed` is true whenever
 * anything was cut or dropped.
 */
export function fitCompanyPages(
  pages: CompanyPage[],
  maxChars: number,
): { pages: CompanyPage[]; trimmed: boolean } {
  const fitted: CompanyPage[] = [];
  let left = Math.max(0, maxChars);
  for (const page of pages) {
    if (page.text.length <= left) {
      fitted.push(page);
      left -= page.text.length;
      continue;
    }
    if (left >= MIN_CUT) fitted.push({ ...page, text: page.text.slice(0, left) });
    return { pages: fitted, trimmed: true };
  }
  return { pages: fitted, trimmed: false };
}
