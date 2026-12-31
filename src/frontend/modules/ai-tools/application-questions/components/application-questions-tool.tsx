"use client";

import type { AiSettingsResponse } from "@/shared/contracts/ai-settings";
import type { SavedAnswer, SavedCv } from "@/shared/contracts/applicant";

import { useApplicationQuestions } from "../hooks/use-application-questions";
import { useSavedAnswers } from "../hooks/use-saved-answers";
import { ProviderPickerDialog } from "../../shared/components/provider-picker-dialog";
import { ResultArea } from "../../shared/components/tool-parts";
import { AnswersResult } from "./answers-result";
import { ApplicationQuestionsForm } from "./application-questions-form";

/**
 * The Application questions tool: the job, the CV, the questions and the
 * saved answers on the left, the answers on the right, the provider popup
 * between pressing Write and the answers arriving.
 */
export function ApplicationQuestionsTool({
    ai,
    savedCvs,
    savedAnswers,
}: {
    /** The user's AI settings, for the popup. Null when they couldn't be read. */
    ai: AiSettingsResponse | null;
    /** Their saved CVs, most recently used first. */
    savedCvs: SavedCv[];
    /** Their saved answers for forms, in their order. */
    savedAnswers: SavedAnswer[];
}) {
    const tool = useApplicationQuestions(savedCvs);
    const saved = useSavedAnswers(savedAnswers);
    const status = tool.writing ? "running" : tool.result ? "done" : "idle";

    return (
        <div className="grid gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
            <ApplicationQuestionsForm tool={tool} saved={saved} />

            <ResultArea
                status={status}
                emptyTitle="No answers yet"
                emptyHint="Paste the job posting, add your CV and the form's questions, then press Write the answers."
            >
                <AnswersResult tool={tool} saved={saved} />
            </ResultArea>

            {ai && (
                <ProviderPickerDialog
                    open={tool.pickerOpen}
                    ai={ai}
                    actionLabel="Write with"
                    pending={tool.writing}
                    onConfirm={tool.writeWith}
                    onClose={tool.closePicker}
                />
            )}
        </div>
    );
}
