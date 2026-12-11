"use client";

import { useMemo } from "react";

import type { AiSettingsResponse } from "@/shared/contracts/ai-settings";
import type { SavedCv } from "@/shared/contracts/applicant";

import { useCvTailor } from "../hooks/use-cv-tailor";
import { CompanyPagesCheck } from "../../shared/components/company-pages-check";
import { PostingCheck } from "../../shared/components/posting-check";
import { ProviderPickerDialog } from "../../shared/components/provider-picker-dialog";
import { companyPlantedWords } from "../../shared/lib/research-input";
import { ResultArea, ResultSection, ResultSheet } from "../../shared/components/tool-parts";
import { CvTailorForm } from "./cv-tailor-form";
import { FitOverview } from "./fit-overview";
import { RequirementsList } from "./requirements-list";
import { TailoredCv } from "./tailored-cv";

/**
 * The CV tailoring tool: the job and the CV on the left, the analysis on the
 * right, the provider popup between pressing Analyse and the analysis
 * arriving, and the tailored CV at the bottom of the analysis, when asked for.
 */
export function CvTailorTool({
    accountId,
    name,
    ai,
    savedCvs,
}: {
    /** The dashboard user's id, which keys the Steel key kept in this browser. */
    accountId: string;
    /** The name on applications, for the tailored CV's file name. */
    name: string;
    /** The user's AI settings, for the popup. Null when they couldn't be read. */
    ai: AiSettingsResponse | null;
    /** Their saved CVs, most recently used first. */
    savedCvs: SavedCv[];
}) {
    const tool = useCvTailor(savedCvs);
    // The posting's words and the analysed company pages' words: flagged if they reach the tailored CV.
    const plantedWords = useMemo(
        () => [...new Set([...tool.scan.plantedWords, ...companyPlantedWords(tool.analysed?.company)])],
        [tool.scan.plantedWords, tool.analysed?.company],
    );
    const status = tool.analyzing ? "running" : tool.fit ? "done" : "idle";

    return (
        <div className="grid gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
            <CvTailorForm tool={tool} accountId={accountId} />

            <ResultArea
                status={status}
                emptyTitle="Nothing tailored yet"
                emptyHint="Paste the job posting, add your CV, and press Analyse to see how you fit, then get your CV written for that role."
            >
                {tool.fit && tool.analysed && (
                    <ResultSheet>
                        <FitOverview fit={tool.fit} job={tool.analysed.job} />
                        {tool.fit.requirements.length > 0 && (
                            <ResultSection title="What the job asks for">
                                <RequirementsList requirements={tool.fit.requirements} />
                            </ResultSection>
                        )}
                        {tool.fit.postingFindings.length > 0 && (
                            <ResultSection>
                                <PostingCheck findings={tool.fit.postingFindings} />
                            </ResultSection>
                        )}
                        {/* Shown once, from the analysis: the tailoring is given the same pages. */}
                        {(tool.fit.companyFindings.length > 0 || tool.companyTrimmed) && (
                            <ResultSection>
                                <CompanyPagesCheck findings={tool.fit.companyFindings} trimmed={tool.companyTrimmed} />
                            </ResultSection>
                        )}
                        <TailoredCv
                            fit={tool.fit}
                            original={tool.analysed.cv.text}
                            job={tool.analysed.job}
                            plantedWords={plantedWords}
                            tailored={tool.tailored}
                            text={tool.tailoredText}
                            onTextChange={tool.setTailoredText}
                            tailoring={tool.tailoring}
                            error={tool.tailorError}
                            onTailor={tool.tailor}
                            name={name}
                        />
                    </ResultSheet>
                )}
            </ResultArea>

            {ai && (
                <ProviderPickerDialog
                    open={tool.pickerOpen}
                    ai={ai}
                    actionLabel="Analyse with"
                    pending={tool.analyzing}
                    onConfirm={tool.analyzeWith}
                    onClose={tool.closePicker}
                />
            )}
        </div>
    );
}
