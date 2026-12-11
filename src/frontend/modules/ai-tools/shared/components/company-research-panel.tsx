"use client";

import { useEffect, useRef } from "react";

import { Button, Field, Input } from "@/frontend/shared/ui";
import type { CompanyResearch } from "@/shared/contracts/company-research";

import { useCompanyResearch } from "../hooks/use-company-research";
import type { ResearchedJob } from "../lib/run-research";
import { ResearchKeyCard } from "./research-key-card";
import { ResearchResults } from "./research-results";

/**
 * Reads the job ad and the company's site with the user's own Steel account.
 * `onJobFound` fires once for each new result; `onCompanyChange` fires whenever
 * the pages to send change (a new run, or a page removed).
 */
export function CompanyResearchPanel({
    accountId,
    onJobFound,
    onCompanyChange,
}: {
    accountId: string;
    onJobFound: (job: ResearchedJob) => void;
    onCompanyChange: (company: CompanyResearch | undefined) => void;
}) {
    const research = useCompanyResearch(accountId);
    const { result, company } = research;

    // Parents usually pass fresh closures each render; read the latest without re-firing.
    const latest = useRef({ onJobFound, onCompanyChange });
    useEffect(() => {
        latest.current = { onJobFound, onCompanyChange };
    });
    useEffect(() => {
        if (result) latest.current.onJobFound(result.job);
    }, [result]);
    useEffect(() => {
        latest.current.onCompanyChange(company);
    }, [company]);

    if (research.keyLoading) return null;
    if (research.keyState !== "saved") return <ResearchKeyCard blocked={research.keyState === "blocked"} />;

    return (
        <section aria-label="Research the company" className="space-y-3 rounded-card border border-border-subtle bg-white/2 p-4">
            <p className="text-[13px] font-medium text-fg-primary">Research the company</p>
            <div className="space-y-3">
                <Field label="Job ad URL" htmlFor="research-job-url">
                    <Input
                        id="research-job-url"
                        type="url"
                        inputMode="url"
                        placeholder="https://careers.acme.com/jobs/123"
                        value={research.jobUrl}
                        onChange={(event) => research.setJobUrl(event.target.value)}
                    />
                </Field>
                <Field label="Company website (optional)" htmlFor="research-website">
                    <Input
                        id="research-website"
                        inputMode="url"
                        placeholder="acme.com"
                        value={research.website}
                        onChange={(event) => research.setWebsite(event.target.value)}
                    />
                </Field>
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" onClick={research.run} disabled={research.running || !research.jobUrl.trim()}>
                    {research.running ? "Reading…" : "Research"}
                </Button>
                <span className="text-[12px] text-fg-tertiary">up to 5 pages · about $0.03 on your Steel account</span>
            </div>
            {research.error && (
                <p role="alert" className="text-[13px] text-status-amber">
                    {research.error}
                </p>
            )}
            {result && <ResearchResults result={result} company={company} fromCache={research.fromCache} onRemove={research.removePage} />}
        </section>
    );
}
