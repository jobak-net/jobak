"use client";

import { ChevronRight, X } from "lucide-react";

import { nextStage, type Application, type ApplicationStage } from "@/shared/contracts/applications";

import { STAGE_STYLES, stageLabel } from "../config/stages";
import { movedLabel } from "../lib/board";

/**
 * One job on the board: the posting (opens the apply link), when it last
 * moved, a stage picker, "Move on" to the next stage, and remove.
 */
export function ApplicationCard({
    application,
    onMove,
    onRemove,
}: {
    application: Application;
    onMove: (stage: ApplicationStage) => void;
    onRemove: () => void;
}) {
    const { title, company, location, link, stage, stageChangedAt } = application;
    const next = nextStage(stage);
    const moved = movedLabel(stageChangedAt, new Date());

    return (
        <li className="group relative rounded-control border border-border-subtle bg-(image:--surface-2) p-3 transition-colors hover:border-border-strong focus-within:border-border-strong">
            <div className="flex items-start gap-2">
                <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-fg-primary underline-offset-2 hover:underline"
                >
                    {title}
                </a>
                <button
                    type="button"
                    onClick={onRemove}
                    aria-label={`Remove ${title} from the board`}
                    title="Remove from the board"
                    className="-m-1 rounded-chip p-1 text-fg-quaternary opacity-0 transition-opacity hover:bg-white/5 hover:text-fg-primary focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                >
                    <X className="size-3.5" />
                </button>
            </div>
            <p className="mt-0.5 text-xs text-fg-tertiary">
                {company}
                {location ? `, ${location}` : ""}
            </p>
            {moved && (
                <time dateTime={stageChangedAt ?? undefined} suppressHydrationWarning className="mt-1 block font-mono text-[10px] text-fg-quaternary">
                    {moved}
                </time>
            )}

            <div className="mt-3 flex items-center justify-between gap-2">
                <label className="sr-only" htmlFor={`stage-${application.jobId}`}>
                    Stage of {title}
                </label>
                <select
                    id={`stage-${application.jobId}`}
                    value={stage}
                    onChange={(event) => onMove(event.target.value as ApplicationStage)}
                    className="min-w-0 cursor-pointer rounded-chip border border-border-subtle bg-transparent px-1.5 py-0.5 text-[11px] text-fg-secondary transition-colors hover:border-border-strong hover:text-fg-primary focus-visible:border-border-strong"
                >
                    {STAGE_STYLES.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.label}
                        </option>
                    ))}
                </select>
                {next && (
                    <button
                        type="button"
                        onClick={() => onMove(next)}
                        title={`Move to ${stageLabel(next)}`}
                        className="flex shrink-0 items-center gap-0.5 rounded-chip px-1.5 py-0.5 text-[11px] text-fg-tertiary transition-colors hover:bg-white/5 hover:text-fg-primary"
                    >
                        Move on <ChevronRight className="size-3" />
                    </button>
                )}
            </div>
        </li>
    );
}
