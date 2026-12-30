"use client";

import Link from "next/link";
import { use } from "react";
import { X } from "lucide-react";

import { Button } from "@/frontend/shared/ui";
import type { Application } from "@/shared/contracts/applications";

import { STAGE_STYLES } from "../config/stages";
import { useApplicationsBoard } from "../hooks/use-applications-board";
import { ApplicationCard } from "./application-card";

/**
 * The tracker as five columns, Saved to Closed. The cards come from the
 * server (`loadApplications`, started by the page); moves are stored as they
 * happen (`useApplicationsBoard`).
 */
export function ApplicationsBoard({ applications }: { applications: Promise<Application[]> }) {
    const { cards, error, dismissError, move, remove } = useApplicationsBoard(use(applications));

    if (cards.length === 0) return <EmptyBoard />;

    return (
        <div className="space-y-3">
            {error && (
                <p role="alert" className="flex items-start justify-between gap-3 rounded-control border border-border-subtle px-3 py-2 text-[13px] text-fg-secondary">
                    {error}
                    <button type="button" onClick={dismissError} aria-label="Dismiss" className="text-fg-quaternary hover:text-fg-primary">
                        <X className="size-3.5" />
                    </button>
                </p>
            )}
            <Columns>
                {(stage) =>
                    cards
                        .filter((card) => card.stage === stage)
                        .map((card) => (
                            <ApplicationCard
                                key={card.jobId}
                                application={card}
                                onMove={(to) => move(card.jobId, to)}
                                onRemove={() => remove(card.jobId)}
                            />
                        ))
                }
            </Columns>
        </div>
    );
}

/** The columns with no cards, while the board loads. */
export function BoardSkeleton() {
    return <Columns>{() => []}</Columns>;
}

function Columns({ children }: { children: (stage: Application["stage"]) => React.ReactNode[] }) {
    return (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            <div className="grid min-w-[960px] grid-cols-5 gap-4">
                {STAGE_STYLES.map((stage, column) => {
                    const cards = children(stage.id);
                    return (
                        <section
                            key={stage.id}
                            aria-label={stage.label}
                            className="dash-enter rounded-card border border-border-subtle bg-white/1.5 p-3"
                            style={{ "--dash-delay": `${column * 60}ms` } as React.CSSProperties}
                        >
                            <header className="mb-3 flex items-center justify-between px-1">
                                <h2 className="flex items-center gap-2 text-[13px] font-medium text-fg-secondary">
                                    <i aria-hidden="true" className="size-2 rounded-full" style={{ background: stage.color }} />
                                    {stage.label}
                                </h2>
                                <span className="font-mono text-[11px] text-fg-quaternary">{cards.length}</span>
                            </header>
                            <ul className="space-y-2">
                                {cards}
                                {cards.length === 0 && (
                                    <li className="rounded-control border border-dashed border-border-standard px-3 py-6 text-center text-xs text-fg-quaternary">
                                        Nothing here
                                    </li>
                                )}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </div>
    );
}

function EmptyBoard() {
    return (
        <div className="dash-enter rounded-card border border-dashed border-border-standard px-6 py-12 text-center">
            <h2 className="text-[15px] font-semibold text-fg-primary">No jobs on your board yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-fg-tertiary">
                Bookmark a job in your matches and it appears here under Saved. Move it along as you apply, interview and hear back.
            </p>
            <Button variant="primary" size="sm" asChild className="mt-5">
                <Link href="/dashboard/matches">Review matches</Link>
            </Button>
        </div>
    );
}
