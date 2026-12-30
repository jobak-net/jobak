/**
 * What the interviewer agent is told about this interview: sent as the
 * agent's dispatch metadata, which Agent Builder reads as JSON and offers to
 * its instructions as {{metadata.<key>}}. The keys must match
 * `METADATA_KEYS` in interviewer-instructions.ts.
 */

import { scanJobPosting } from "@/shared/ai-tools";
import type { CompanyPage } from "@/shared/contracts/company-research";

export interface InterviewDetails {
    role: string;
    company: string;
    jobDescription: string;
}

export const INTERVIEW_LIMITS = { role: 120, company: 120, jobDescription: 4000, name: 80 } as const;

const cap = (value: string, limit: number) => value.trim().slice(0, limit);

/** All three fields have text. */
export function canStart(details: InterviewDetails): boolean {
    return details.role.trim() !== "" && details.company.trim() !== "" && details.jobDescription.trim() !== "";
}

export function buildAgentMetadata(details: InterviewDetails, candidateName: string | null): string {
    return JSON.stringify({
        role: cap(details.role, INTERVIEW_LIMITS.role),
        company: cap(details.company, INTERVIEW_LIMITS.company),
        job_description: cap(details.jobDescription, INTERVIEW_LIMITS.jobDescription),
        candidate_name: cap(candidateName ?? "", INTERVIEW_LIMITS.name) || "the candidate",
    });
}

const NOTES_HEADING = "\n\nAbout the company:\n";

/**
 * The job description with the researched company pages after it, for the
 * agent: the posting is never cut, the notes take what is left under `limit`.
 * Company pages are untrusted, so each is scanned: one with instructions aimed
 * at AI is left out (and counted), the others lose their invisible characters.
 * `dropped` says usable notes existed but none fit; `shortened` that they were cut.
 */
export function withCompanyNotes(
    posting: string,
    pages: CompanyPage[],
    limit: number = INTERVIEW_LIMITS.jobDescription,
): { text: string; skipped: number; dropped: boolean; shortened: boolean } {
    let skipped = 0;
    const texts: string[] = [];
    for (const page of pages) {
        const scan = scanJobPosting(page.text);
        if (scan.findings.some((finding) => finding.kind === "ai-instruction")) {
            skipped += 1;
            continue;
        }
        const cleaned = scan.cleaned.trim();
        if (cleaned) texts.push(cleaned);
    }

    const room = limit - posting.length - NOTES_HEADING.length;
    if (texts.length === 0) return { text: posting, skipped, dropped: false, shortened: false };
    if (room <= 0) return { text: posting, skipped, dropped: true, shortened: false };

    let notes = texts.join("\n\n");
    const shortened = notes.length > room;
    if (shortened) {
        const cut = notes.slice(0, room);
        const lastSpace = cut.lastIndexOf(" ");
        notes = (lastSpace > room / 2 ? cut.slice(0, lastSpace) : cut).trimEnd();
    }
    if (!notes) return { text: posting, skipped, dropped: true, shortened: false };
    return { text: posting + NOTES_HEADING + notes, skipped, dropped: false, shortened };
}
