"use client";

import { useId } from "react";
import { Loader2, Mic } from "lucide-react";

import { Button, Field, Input, Textarea } from "@/frontend/shared/ui";

import { CompanyResearchPanel } from "../../shared/components/company-research-panel";
import { ReplaceWithJobAd } from "../../shared/components/replace-with-job-ad";
import type { useResearchInput } from "../../shared/hooks/use-research-input";
import { canStart, INTERVIEW_LIMITS, type InterviewDetails } from "../lib/interview-metadata";

/** Role, company and job description: what the interviewer is told about this interview. */
export function InterviewForm({
    details,
    onChange,
    onStart,
    busy,
    research,
}: {
    details: InterviewDetails;
    onChange: (details: InterviewDetails) => void;
    onStart: () => void;
    /** A call is starting or going: the form is locked. */
    busy: boolean;
    /** Company research, with the account's id for the Steel key and how many pages were left out, and whether the notes were dropped or cut to fit. Absent in the blurred preview. */
    research?: { accountId: string; input: ReturnType<typeof useResearchInput>; skipped: number; dropped: boolean; shortened: boolean };
}) {
    const id = useId();
    const set = (key: keyof InterviewDetails) => (value: string) => onChange({ ...details, [key]: value });

    return (
        <div className="space-y-4 rounded-3xl border border-border-subtle p-5 sm:p-7">
            {research && (
                <CompanyResearchPanel
                    accountId={research.accountId}
                    onJobFound={research.input.onJobFound}
                    onCompanyChange={research.input.onCompanyChange}
                />
            )}
            {research && research.skipped > 0 && (
                <p className="text-[13px] text-fg-tertiary">
                    Skipped {research.skipped} company page(s) with instructions aimed at AI.
                </p>
            )}
            {research?.dropped && (
                <p className="text-[13px] text-fg-tertiary">Company notes didn&apos;t fit. Shorten the job description to include them.</p>
            )}
            {research?.shortened && <p className="text-[13px] text-fg-tertiary">Company notes were shortened to fit.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Role" htmlFor={`${id}-role`}>
                    <Input
                        id={`${id}-role`}
                        value={details.role}
                        onChange={(event) => set("role")(event.target.value)}
                        maxLength={INTERVIEW_LIMITS.role}
                        placeholder="Back End Developer"
                        disabled={busy}
                    />
                    {research?.input.offers.title !== undefined && <ReplaceWithJobAd onClick={() => research.input.replace("title")} />}
                </Field>
                <Field label="Company" htmlFor={`${id}-company`}>
                    <Input
                        id={`${id}-company`}
                        value={details.company}
                        onChange={(event) => set("company")(event.target.value)}
                        maxLength={INTERVIEW_LIMITS.company}
                        placeholder="Khazna"
                        disabled={busy}
                    />
                    {research?.input.offers.company !== undefined && <ReplaceWithJobAd onClick={() => research.input.replace("company")} />}
                </Field>
            </div>
            <Field label="Job description" hint="The interviewer draws its questions from this." htmlFor={`${id}-jd`}>
                <Textarea
                    id={`${id}-jd`}
                    rows={7}
                    value={details.jobDescription}
                    onChange={(event) => set("jobDescription")(event.target.value)}
                    maxLength={INTERVIEW_LIMITS.jobDescription}
                    placeholder="Paste the job posting"
                    disabled={busy}
                />
                {research?.input.offers.posting !== undefined && <ReplaceWithJobAd onClick={() => research.input.replace("posting")} />}
            </Field>
            <div className="flex flex-wrap items-center justify-end gap-3">
                <p className="min-w-0 flex-1 text-[13px] text-fg-tertiary">
                    A voice call in this browser, about 15 minutes. You&apos;ll need your microphone.
                </p>
                <Button variant="primary" onClick={onStart} disabled={busy || !canStart(details)}>
                    {busy ? <Loader2 className="animate-spin" /> : <Mic />}
                    Start interview
                </Button>
            </div>
        </div>
    );
}
