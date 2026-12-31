"use client";

import { useId } from "react";
import { ListChecks } from "lucide-react";

import { Button, Field, Input, Textarea } from "@/frontend/shared/ui";
import { APPLICATION_QUESTIONS_LIMITS as L } from "@/shared/contracts/application-questions";

import type { ApplicationQuestionsState } from "../hooks/use-application-questions";
import type { SavedAnswersState } from "../hooks/use-saved-answers";
import { CvInput } from "../../shared/components/cv-input";
import { PostingCheck } from "../../shared/components/posting-check";
import { ToolInput } from "../../shared/components/tool-parts";
import { QuestionList } from "./question-list";
import { SavedAnswersPanel } from "./saved-answers-panel";

/** The input column: the job (the posting, checked for planted text), the CV, the form's questions and the saved answers. */
export function ApplicationQuestionsForm({ tool, saved }: { tool: ApplicationQuestionsState; saved: SavedAnswersState }) {
    const id = useId();
    const missing = tool.postingTooShort ? "the job posting" : tool.cv.tooShort ? "your CV" : null;

    return (
        <ToolInput>
            <div>
                <h2 className="text-[15px] font-semibold text-fg-primary">The job</h2>
                <p className="mt-0.5 text-[13px] text-fg-tertiary">The answers are written for this posting.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <Field label="Company (optional)" htmlFor={`${id}-company`}>
                    <Input
                        id={`${id}-company`}
                        value={tool.job.company}
                        onChange={(event) => tool.setJobField("company", event.target.value)}
                        maxLength={L.company}
                        placeholder="Khazna"
                    />
                </Field>
                <Field label="Job title (optional)" htmlFor={`${id}-title`}>
                    <Input
                        id={`${id}-title`}
                        value={tool.job.title}
                        onChange={(event) => tool.setJobField("title", event.target.value)}
                        maxLength={L.jobTitle}
                        placeholder="Back End Developer"
                    />
                </Field>
            </div>

            <Field
                label="Job posting"
                htmlFor={`${id}-posting`}
                hint={
                    tool.postingTooLong
                        ? `Too long: ${tool.postingLength.toLocaleString()} of ${L.postingMax.toLocaleString()} characters. Keep the role, the requirements and what the company does.`
                        : "Paste the whole posting. It's checked for text planted for AI tools."
                }
            >
                <Textarea
                    id={`${id}-posting`}
                    rows={7}
                    value={tool.job.posting}
                    onChange={(event) => tool.setJobField("posting", event.target.value)}
                    placeholder="Paste the job posting here"
                    aria-invalid={tool.postingTooLong}
                />
            </Field>

            <PostingCheck findings={tool.scan.findings} />

            <div className="border-t border-border-subtle pt-5">
                <h2 className="text-[15px] font-semibold text-fg-primary">Your CV</h2>
                <p className="mt-0.5 text-[13px] text-fg-tertiary">Your experience comes only from here.</p>
            </div>

            <CvInput input={tool.cv} action="answer the questions" />

            <div className="border-t border-border-subtle pt-5">
                <h2 className="text-[15px] font-semibold text-fg-primary">Questions</h2>
                <p className="mt-0.5 text-[13px] text-fg-tertiary">Paste each one as the form asks it, with its word limit if it has one.</p>
            </div>

            <QuestionList tool={tool} />

            <SavedAnswersPanel saved={saved} />

            <div>
                <Button variant="primary" className="w-full" onClick={tool.openPicker} disabled={!tool.canWrite}>
                    <ListChecks /> Write the answers
                </Button>
                <p aria-live="polite" className="mt-2 min-h-5 text-[13px]">
                    {tool.error ? (
                        <span role="alert" className="text-status-rose">
                            {tool.error}
                        </span>
                    ) : tool.cv.reading ? null : missing ? (
                        <span className="text-fg-tertiary">Add {missing} to write the answers.</span>
                    ) : tool.problems[0] ? (
                        <span className="text-fg-tertiary">{tool.problems[0]}</span>
                    ) : null}
                </p>
            </div>
        </ToolInput>
    );
}
