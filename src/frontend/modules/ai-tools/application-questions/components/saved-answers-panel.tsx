"use client";

import { useState } from "react";
import { Check, ChevronDown, Plus, Save, X } from "lucide-react";

import { Button, Input } from "@/frontend/shared/ui";
import { APPLICANT_LIMITS as L } from "@/shared/contracts/applicant";

import type { SavedAnswersState } from "../hooks/use-saved-answers";

/**
 * The facts a CV doesn't hold (salary, notice period…), kept in the profile
 * and used for every form. A suggestion stays until it's answered; an empty
 * answer is never saved.
 */
export function SavedAnswersPanel({ saved }: { saved: SavedAnswersState }) {
    // Open from the start once something is saved: the member sees what the AI will use.
    const [open, setOpen] = useState(saved.answered > 0);

    return (
        <details
            className="group rounded-control border border-border-subtle"
            open={open}
            onToggle={(event) => setOpen(event.currentTarget.open)}
        >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span>
                    <span className="block text-[13px] font-medium text-fg-primary">Saved answers</span>
                    <span className="mt-0.5 block text-xs text-fg-tertiary">
                        {saved.answered > 0
                            ? `${saved.answered} saved, used for every form`
                            : "Facts your CV doesn't hold, like your expected salary"}
                    </span>
                </span>
                <ChevronDown className="size-4 shrink-0 text-fg-tertiary transition-transform group-open:rotate-180" />
            </summary>

            <div className="space-y-3 border-t border-border-subtle px-4 py-4">
                <p className="text-xs leading-relaxed text-fg-quaternary">
                    Kept in your profile and sent only to your own AI, with the questions. Leave one empty and it isn&apos;t saved.
                </p>
                <ul className="space-y-2">
                    {saved.list.map((entry, index) => (
                        <li key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                            <Input
                                value={entry.label}
                                onChange={(event) => saved.edit(index, "label", event.target.value)}
                                maxLength={L.savedAnswerLabel}
                                placeholder="What forms ask"
                                aria-label={`Saved answer ${index + 1}: what it's for`}
                                className="h-8 text-[13px]"
                            />
                            <Input
                                value={entry.answer}
                                onChange={(event) => saved.edit(index, "answer", event.target.value)}
                                maxLength={L.savedAnswerText}
                                placeholder="Your answer"
                                aria-label={`Saved answer ${index + 1}: ${entry.label || "your answer"}`}
                                className="h-8 text-[13px]"
                            />
                            <Button
                                variant="quiet"
                                size="icon-sm"
                                onClick={() => saved.remove(index)}
                                aria-label={`Remove ${entry.label || `saved answer ${index + 1}`}`}
                            >
                                <X />
                            </Button>
                        </li>
                    ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button variant="quiet" size="sm" onClick={saved.add} disabled={!saved.canAdd}>
                        <Plus /> Add a saved answer
                    </Button>
                    <Button variant="secondary" size="sm" onClick={saved.save} disabled={!saved.dirty || saved.saving}>
                        {saved.savedAt && !saved.dirty ? <Check /> : <Save />}
                        {saved.saving ? "Saving…" : saved.savedAt && !saved.dirty ? "Saved" : "Save"}
                    </Button>
                </div>
                {saved.error && (
                    <p role="alert" className="text-[13px] text-status-rose">
                        {saved.error}
                    </p>
                )}
            </div>
        </details>
    );
}
