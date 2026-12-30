import { fitCompanyPages, type PostingScan } from "@/shared/ai-tools";
import type { CompanyPage } from "@/shared/contracts/company-research";

import { COMPANY_PAGES_RULE, companyPagesBlock, type ScannedCompany } from "../domain/company-pages";
import { inputCharsLeft } from "./token-budget";

/** The posting's scan with the company pages' planted words added: forbidden and checked like the posting's own. */
export function withCompanyPlantedWords(scan: PostingScan, company: ScannedCompany): PostingScan {
  return { ...scan, plantedWords: [...new Set([...scan.plantedWords, ...company.plantedWords])] };
}

/**
 * The company pages that fit a prompt: company text gives way first. Room is
 * what `inputCharsLeft` allows for the bare prompt (without pages) and
 * `replyMin`, which callers set to the bare prompt's own reply ceiling so
 * pages never lower it, minus what adding pages costs besides their text (the rule,
 * the `<company_pages>` wrapper, each page's tags), capped at `textMax`.
 */
export function fitCompanyToPrompt(
  company: ScannedCompany,
  barePrompt: { system: string; user: string },
  replyMin: number,
  textMax: number,
): { pages: CompanyPage[]; trimmed: boolean } {
  if (company.pages.length === 0) return { pages: [], trimmed: false };
  const emptied = company.pages.map((page) => ({ ...page, text: "" }));
  // Counted for every page offered, so a prompt with fewer pages stays inside it. The +4 covers the joining newlines.
  const overhead = COMPANY_PAGES_RULE.length + companyPagesBlock(emptied).length + 4;
  const room = Math.max(0, inputCharsLeft(barePrompt, replyMin) - overhead);
  const fitted = fitCompanyPages(company.pages, Math.min(textMax, room));
  return { pages: fitted.pages, trimmed: fitted.trimmed || company.pages.length > fitted.pages.length };
}
