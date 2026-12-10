"use client";

import { useCallback, useMemo, useState } from "react";

import type { CompanyResearch } from "@/shared/contracts/company-research";

import { companyForRequest, jobFieldValues, type JobFieldKey, type JobFieldLimits } from "../lib/research-input";
import type { ResearchedJob } from "../lib/run-research";

/**
 * What a tool does with company research, so the three tools share it:
 *
 *  - **Filling**: an empty company, title or posting field takes the job ad's
 *    value. A field that already had text is left alone and offered
 *    "Replace with the job ad" (`offers`) until it is replaced or the user
 *    types the same value.
 *  - **Sending**: `company` is the researched pages cut to the tool's cap
 *    (`maxChars`), absent when there are none. `trimmed` says whether that cut
 *    anything, for the "shortened" line.
 *
 * `read` and `write` reach the tool's own fields.
 */
export function useResearchInput({
    maxChars,
    limits,
    read,
    write,
}: {
    maxChars: number;
    limits: JobFieldLimits;
    read: (key: JobFieldKey) => string;
    write: (key: JobFieldKey, value: string) => void;
}) {
    const [researched, setResearched] = useState<CompanyResearch | undefined>(undefined);
    /** The job ad's values for the fields that already had text when it was found. */
    const [held, setHeld] = useState<Partial<Record<JobFieldKey, string>>>({});

    const onJobFound = (job: ResearchedJob) => {
        const values = jobFieldValues(job, limits);
        const next: Partial<Record<JobFieldKey, string>> = {};
        for (const key of ["company", "title", "posting"] as const) {
            const value = values[key];
            if (!value) continue;
            if (read(key).trim() === "") write(key, value);
            else next[key] = value;
        }
        setHeld(next);
    };

    const offers: Partial<Record<JobFieldKey, string>> = {};
    for (const key of ["company", "title", "posting"] as const) {
        const value = held[key];
        if (value !== undefined && read(key) !== value) offers[key] = value;
    }

    function replace(key: JobFieldKey) {
        const value = held[key];
        if (value === undefined) return;
        write(key, value);
        setHeld((all) => {
            const rest = { ...all };
            delete rest[key];
            return rest;
        });
    }

    const sent = useMemo(() => companyForRequest(researched, maxChars), [researched, maxChars]);
    const onCompanyChange = useCallback((company: CompanyResearch | undefined) => setResearched(company), []);

    return {
        onJobFound,
        onCompanyChange,
        /** Keys whose field has text the job ad would replace, with the value it would put there. */
        offers,
        replace,
        /** The pages to send, cut to the cap; absent when none. */
        company: sent.company,
        /** True when cutting them to the cap removed anything. */
        trimmed: sent.trimmed,
    };
}
