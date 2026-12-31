"use client";

import { useState } from "react";
import { BookmarkPlus, Check, CircleAlert, Copy, PenLine } from "lucide-react";

import { PROVIDER_INFO } from "@/frontend/modules/onboarding";
import { Button, Input, Textarea } from "@/frontend/shared/ui";
import { cn } from "@/frontend/shared/lib";
import { findAiModel } from "@/shared/ai";
import { countWords } from "@/shared/ai-tools";

import type { ApplicationQuestionsState } from "../hooks/use-application-questions";
import type { SavedAnswersState } from "../hooks/use-saved-answers";
import { drawnFrom } from "../lib/basis";
import { PostingCheck } from "../../shared/components/posting-check";
import { ResultSection, ResultSheet } from "../../shared/components/tool-parts";

/**
 * The answers, in the order of the questions sent: each editable in place,
 * with its live word count against the limit, to copy one by one. A question
 * the AI couldn't answer from the member's material asks for the fact, which
 * can be kept for next time. Then the checks, re-run as the answers are edited.
 */
export function AnswersResult({ tool, saved }: { tool: ApplicationQuestionsState; saved: SavedAnswersState }) {
    const [copied, setCopied] = useState<number | null>(null);
    const [kept, setKept] = useState<ReadonlySet<number>>(new Set());
    if (!tool.result) return null;
    const { response, questions } = tool.result;
    const model = findAiModel(response.provider, response.model)?.label ?? response.model;
    const needsYou = response.answers.filter((a) => a.status === "needs-you").length;

    async function copy(index: number) {
        try {
            await navigator.clipboard.writeText(tool.texts[index] ?? "");
            setCopied(index);
            window.setTimeout(() => setCopied(null), 1500);
        } catch {
            /* clipboard blocked — the text is still selectable */
        }
    }

    function keep(index: number) {
        const question = questions[index];
        const answer = tool.texts[index]?.trim();
        if (!question || !answer) return;
        saved.keep(question.text, answer, () => setKept((all) => new Set(all).add(index)));
    }

    return (
        <ResultSheet>
            <ResultSection>
                <h3 className="text-[15px] font-semibold text-fg-primary">Your answers</h3>
                <p className="mt-0.5 text-[13px] text-fg-tertiary">
                    Written by {PROVIDER_INFO[response.provider].name}, {model}.{" "}
                    {needsYou > 0
                        ? `${needsYou} ${needsYou === 1 ? "needs a fact" : "need facts"} only you have.`
                        : "Edit them before you paste them into the form."}
                </p>
            </ResultSection>

            {response.answers.map((answer, index) => {
                const question = questions[index];
                const text = tool.texts[index] ?? "";
                const words = countWords(text);
                const limit = question?.wordLimit;
                const over = limit !== undefined && words > limit;
                return (
                    <ResultSection key={index}>
                        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                            <p className="flex min-w-0 flex-1 gap-3 text-[14px] font-medium leading-snug text-fg-primary">
                                <span className="font-mono text-[13px] tabular-nums text-fg-quaternary">{index + 1}</span>
                                <span className="min-w-0">{question?.text}</span>
                            </p>
                            <div className="flex items-center gap-2">
                                {answer.status === "answered" ? (
                                    <span className={cn("text-xs tabular-nums", over ? "text-status-rose" : "text-fg-tertiary")}>
                                        {limit !== undefined ? `${words} / ${limit} words` : `${words} words`}
                                    </span>
                                ) : (
                                    <span className="text-xs font-medium text-status-amber">Needs your answer</span>
                                )}
                                <Button variant="secondary" size="sm" onClick={() => copy(index)} disabled={!text.trim()}>
                                    {copied === index ? <Check /> : <Copy />}
                                    {copied === index ? "Copied" : "Copy"}
                                </Button>
                            </div>
                        </div>

                        {answer.status === "answered" ? (
                            <>
                                <Textarea
                                    rows={Math.min(12, Math.max(3, Math.ceil(text.length / 70)))}
                                    value={text}
                                    onChange={(event) => tool.setText(index, event.target.value)}
                                    aria-label={`Answer ${index + 1}`}
                                    aria-invalid={over}
                                    className="mt-3 leading-7"
                                />
                                {drawnFrom(answer.basis) && <p className="mt-2 text-xs text-fg-quaternary">{drawnFrom(answer.basis)}</p>}
                            </>
                        ) : (
                            <>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <Input
                                        value={text}
                                        onChange={(event) => tool.setText(index, event.target.value)}
                                        placeholder="Type your answer"
                                        aria-label={`Answer ${index + 1}`}
                                        className="min-w-0 flex-1"
                                    />
                                    <Button
                                        variant="secondary"
                                        onClick={() => keep(index)}
                                        disabled={!text.trim() || saved.saving || kept.has(index)}
                                    >
                                        {kept.has(index) ? <Check /> : <BookmarkPlus />}
                                        {kept.has(index) ? "Saved" : "Save for next time"}
                                    </Button>
                                </div>
                                <p className="mt-2 text-xs text-fg-tertiary">{answer.reason}</p>
                            </>
                        )}
                    </ResultSection>
                );
            })}

            {(response.unsupportedSkills.length > 0 || tool.plantedInAnswers.length > 0 || tool.styleFlags.length > 0 || saved.error) && (
                <ResultSection title="Before you paste them">
                    <div aria-live="polite" className="space-y-2 text-[13px] leading-relaxed">
                        {saved.error && (
                            <p role="alert" className="flex items-start gap-2 text-status-rose">
                                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                                <span>{saved.error}</span>
                            </p>
                        )}
                        {response.unsupportedSkills.length > 0 && (
                            <p role="alert" className="flex items-start gap-2 text-status-rose">
                                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                                <span>
                                    {response.unsupportedSkills.map((s) => `“${s}”`).join(", ")}{" "}
                                    {response.unsupportedSkills.length === 1 ? "isn't" : "aren't"} in your CV or saved answers. Remove{" "}
                                    {response.unsupportedSkills.length === 1 ? "it" : "them"} unless you really have that experience.
                                </span>
                            </p>
                        )}
                        {tool.plantedInAnswers.length > 0 && (
                            <p role="alert" className="flex items-start gap-2 text-status-rose">
                                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                                <span>
                                    {tool.plantedInAnswers.map((w) => `“${w}”`).join(", ")}: planted for AI tools in the posting. Remove{" "}
                                    {tool.plantedInAnswers.length === 1 ? "it" : "them"} unless you&apos;re sure it&apos;s a genuine request.
                                </span>
                            </p>
                        )}
                        {tool.styleFlags.length > 0 && (
                            <div className="rounded-control border border-status-amber/30 bg-status-amber/6 p-3">
                                <p className="flex items-center gap-2 font-medium text-fg-secondary">
                                    <PenLine className="size-3.5 shrink-0 text-status-amber" />
                                    Reword these in your own words
                                </p>
                                <p className="mt-1 text-fg-tertiary">
                                    What often reads as AI-written: {tool.styleFlags.map((f) => (f.startsWith("“") ? f : `“${f}”`)).join(", ")}.
                                </p>
                            </div>
                        )}
                    </div>
                </ResultSection>
            )}

            {response.postingFindings.length > 0 && (
                <ResultSection>
                    <PostingCheck findings={response.postingFindings} />
                </ResultSection>
            )}
        </ResultSheet>
    );
}
