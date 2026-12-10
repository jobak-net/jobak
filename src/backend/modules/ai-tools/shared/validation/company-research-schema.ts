import { z } from "zod";

import { COMPANY_RESEARCH_LIMITS as L, type CompanyResearch } from "@/shared/contracts/company-research";

/**
 * The optional `company` of the cover-letter, CV-tailor and HR-email requests.
 * `totalMax` is the tool's cap on all page text together (`COMPANY_TEXT_MAX`).
 */
export function companyResearchSchema(totalMax: number): z.ZodType<CompanyResearch> {
  return z
    .object({
      website: z.string().url().max(L.url),
      pages: z
        .array(
          z.object({
            url: z.string().max(L.url),
            title: z.string().max(L.title),
            text: z.string().trim().min(1).max(L.pageText),
          }),
        )
        .max(L.pages),
    })
    .refine((company) => company.pages.reduce((sum, page) => sum + page.text.length, 0) <= totalMax, {
      message: "Company pages are too long",
      path: ["pages"],
    });
}
