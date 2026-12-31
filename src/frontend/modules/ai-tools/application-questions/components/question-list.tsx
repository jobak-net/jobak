"use client";

import { useId } from "react";
import { Plus, X } from "lucide-react";

import { Button, Input, Textarea } from "@/frontend/shared/ui";
import { APPLICATION_QUESTIONS_LIMITS as L } from "@/shared/contracts/application-questions";

import type { ApplicationQuestionsState } from "../hooks/use-application-questions";

/** The form's questions, numbered in order, each with an optional word limit; one row at least, fifteen at most. */
export function QuestionList({ tool }: { tool: ApplicationQuestionsState }) {
    const id = useId();
    const single = tool.questions.length === 1;

    return (
        <div className="space-y-3">
            <ol className="space-y-3">
                {tool.questions.map((question, index) => (
                    <li key={question.id} className="flex gap-3">
                        <span aria-hidden className="mt-2 w-5 shrink-0 text-right font-mono text-[13px] tabular-nums text-fg-quaternary">
                            {index + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-2">
                            <Textarea
                                id={`${id}-q${index}`}
                                rows={2}
                                value={question.text}
                                onChange={(event) => tool.setQuestion(question.id, "text", event.target.value)}
                                maxLength={L.questionMax}
                                placeholder={index === 0 ? "Why do you want to join us?" : "Paste the next question"}
                                aria-label={`Question ${index + 1}`}
                            />
                            <div className="flex items-center gap-2">
                                <label htmlFor={`${id}-limit${index}`} className="text-xs text-fg-tertiary">
                                    Word limit
                                </label>
                                <Input
                                    id={`${id}-limit${index}`}
                                    inputMode="numeric"
                                    value={question.wordLimit}
                                    onChange={(event) => tool.setQuestion(question.id, "wordLimit", event.target.value.replace(/[^\d]/g, ""))}
                                    maxLength={3}
                                    placeholder="None"
                                    className="h-8 w-20"
                                />
                            </div>
                        </div>
                        <Button
                            variant="quiet"
                            size="icon-sm"
                            onClick={() => tool.removeQuestion(question.id)}
                            disabled={single}
                            aria-label={`Remove question ${index + 1}`}
                            className="mt-1"
                        >
                            <X />
                        </Button>
                    </li>
                ))}
            </ol>
            <div className="flex items-center justify-between gap-3 pl-8">
                <Button variant="secondary" size="sm" onClick={tool.addQuestion} disabled={!tool.canAddQuestion}>
                    <Plus /> Add question
                </Button>
                <span className="text-xs tabular-nums text-fg-quaternary">
                    {tool.questions.length} of {L.questions}
                </span>
            </div>
        </div>
    );
}
