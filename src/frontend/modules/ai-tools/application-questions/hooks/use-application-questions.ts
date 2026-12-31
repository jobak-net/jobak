"use client";

import { useMemo, useState } from "react";

import type { AiProvider } from "@/frontend/modules/onboarding";
import { errorMessageOf } from "@/frontend/shared/api";
import { findAiTells, plantedWordsIn, scanJobPosting } from "@/shared/ai-tools";
import type { SavedCv } from "@/shared/contracts/applicant";
import {
  APPLICATION_QUESTIONS_LIMITS as L,
  type ApplicationQuestionsResponse,
  type FormQuestion,
} from "@/shared/contracts/application-questions";

import { useAnswerApplicationQuestions } from "../api/application-questions.mutations";
import { useCvInput } from "../../shared/hooks/use-cv-input";
import { newQuestion, questionProblems, toFormQuestions, type DraftQuestion } from "../lib/questions";

type JobFields = { company: string; title: string; posting: string };

/**
 * The Application questions tool's state.
 *
 *  - **The job**: the posting (required, checked as it's pasted with
 *    `scanJobPosting`, shared with the server) and, optionally, the company
 *    and title.
 *  - **The CV** (`useCvInput`, shared with the CV tools): kept for next time
 *    when the answers are written.
 *  - **The questions**: one empty at the start, up to 15, each with an
 *    optional word limit; never fewer than one row.
 *  - **Write the answers** opens the provider popup. The answers come back
 *    keyed to the questions that were sent, so editing the form afterwards
 *    doesn't relabel them; each answer is editable in place and re-checked
 *    as it's edited.
 */
export function useApplicationQuestions(savedCvs: SavedCv[]) {
  const [error, setError] = useState<string | null>(null);
  const cv = useCvInput(savedCvs, () => setError(null));
  const [job, setJob] = useState<JobFields>({ company: "", title: "", posting: "" });
  const [questions, setQuestions] = useState<DraftQuestion[]>(() => [newQuestion()]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [result, setResult] = useState<{ response: ApplicationQuestionsResponse; questions: FormQuestion[] } | null>(null);
  /** Each answer as the member edits it; a "needs you" one starts empty. */
  const [texts, setTexts] = useState<string[]>([]);
  const answer = useAnswerApplicationQuestions();

  const scan = useMemo(() => scanJobPosting(job.posting), [job.posting]);
  const postingLength = job.posting.trim().length;
  const postingTooShort = postingLength < L.postingMin;
  const postingTooLong = postingLength > L.postingMax;
  const problems = useMemo(() => questionProblems(questions), [questions]);
  const canWrite = cv.ready && !postingTooShort && !postingTooLong && problems.length === 0 && !answer.isPending;

  // Re-checked as the member edits: what reads as generated, and planted words that made it in.
  const written = result
    ? result.response.answers.flatMap((a, i) => (a.status === "answered" ? [texts[i] ?? ""] : [])).join("\n")
    : "";
  const styleFlags = useMemo(() => (written ? findAiTells(written) : []), [written]);
  const plantedInAnswers = useMemo(() => plantedWordsIn(written, scan.plantedWords), [written, scan.plantedWords]);

  function setJobField(key: keyof JobFields, value: string) {
    setJob((all) => ({ ...all, [key]: value }));
    setError(null);
  }

  function setQuestion(id: string, field: "text" | "wordLimit", value: string) {
    setQuestions((all) => all.map((q) => (q.id === id ? { ...q, [field]: value } : q)));
    setError(null);
  }

  function addQuestion() {
    setQuestions((all) => (all.length >= L.questions ? all : [...all, newQuestion()]));
  }

  function removeQuestion(id: string) {
    setQuestions((all) => (all.length <= 1 ? all : all.filter((q) => q.id !== id)));
  }

  function writeWith(provider: AiProvider) {
    setError(null);
    const sent = toFormQuestions(questions);
    const input = {
      job: { company: job.company.trim(), title: job.title.trim(), posting: job.posting },
      cv: cv.current(),
      questions: sent,
    };
    // Kept for next time while the answers are written; doesn't hold them up.
    cv.remember(input.cv);
    answer.mutate(
      { provider, ...input },
      {
        onSuccess: (response) => {
          setResult({ response, questions: sent });
          setTexts(response.answers.map((a) => (a.status === "answered" ? a.text : "")));
          setPickerOpen(false);
        },
        onError: (failure) => {
          setError(errorMessageOf(failure));
          setPickerOpen(false);
        },
      },
    );
  }

  return {
    cv,
    job,
    setJobField,
    scan,
    postingLength,
    postingTooShort,
    postingTooLong,
    questions,
    setQuestion,
    addQuestion,
    removeQuestion,
    canAddQuestion: questions.length < L.questions,
    problems,
    canWrite,
    pickerOpen,
    openPicker: () => canWrite && setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
    writeWith,
    writing: answer.isPending,
    error,
    result,
    texts,
    setText: (index: number, value: string) => setTexts((all) => all.map((t, i) => (i === index ? value : t))),
    styleFlags,
    plantedInAnswers,
  };
}

export type ApplicationQuestionsState = ReturnType<typeof useApplicationQuestions>;
