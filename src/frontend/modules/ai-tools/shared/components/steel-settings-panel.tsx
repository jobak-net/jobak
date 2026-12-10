"use client";

import { useId, type FormEvent } from "react";
import { Check, CircleAlert, ExternalLink, FlaskConical, Loader2, Trash2 } from "lucide-react";

import { Button, Field, Input } from "@/frontend/shared/ui";

import { STEEL_STORAGE_BLOCKED_MESSAGE, useSteelKey } from "../hooks/use-steel-key";

const STEEL_APP_URL = "https://app.steel.dev";

/** Settings › Web research: save, test and remove the Steel key that lets the AI tools read job ads and company sites. */
export function SteelSettingsPanel({ accountId }: { accountId: string }) {
    const id = useId();
    const steel = useSteelKey(accountId);

    function submit(event: FormEvent) {
        event.preventDefault();
        steel.save();
    }

    return (
        <div className="space-y-8">
            <div className="space-y-2 text-[13px] leading-relaxed text-fg-tertiary">
                <p>
                    Web research reads a job ad and a company&apos;s website with your own Steel account, so the cover letter, CV tailor,
                    HR email and interview practice can use what the company really says. A run reads up to 5 pages, about $0.03 of
                    your Steel credit.
                </p>
                <p className="text-fg-secondary">Your Steel key stays in this browser. Jobak&apos;s server never sees it.</p>
            </div>

            {steel.maskedKey && (
                <div className="flex flex-wrap items-center gap-3 rounded-card border border-accent/35 bg-accent/6 p-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                        <Check className="size-4" />
                    </span>
                    <p className="min-w-0 flex-1 text-sm">
                        <span className="block font-medium text-fg-primary">Steel key saved</span>
                        <span className="block text-[13px] text-fg-tertiary">{steel.maskedKey}</span>
                    </p>
                    <Button variant="quiet" size="sm" type="button" onClick={steel.remove}>
                        <Trash2 /> Remove
                    </Button>
                </div>
            )}

            {steel.blocked && (
                <p role="alert" className="flex items-start gap-2 rounded-card border border-status-amber/30 bg-status-amber/6 p-4 text-[13px] text-fg-secondary">
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-status-amber" />
                    {STEEL_STORAGE_BLOCKED_MESSAGE} Allow site data for Jobak, or use a normal (not private) window.
                </p>
            )}

            <form onSubmit={submit} className="space-y-4">
                <p className="text-[13px] leading-relaxed text-fg-tertiary">
                    <a
                        href={STEEL_APP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent-text underline-offset-2 hover:underline"
                    >
                        Create a Steel key <ExternalLink className="size-3" />
                    </a>
                    , then paste it here.
                </p>
                <Field label={steel.maskedKey ? "Replace your key" : "Steel key"} htmlFor={`${id}-key`}>
                    <Input
                        id={`${id}-key`}
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="ste-…"
                        value={steel.value}
                        disabled={steel.blocked}
                        onChange={(event) => steel.changeValue(event.target.value)}
                    />
                </Field>
                <div className="flex flex-wrap items-center gap-3">
                    <Button variant="primary" type="submit" disabled={steel.blocked || !steel.value.trim()}>
                        <Check /> Save
                    </Button>
                    <Button variant="quiet" type="button" onClick={steel.runTest} disabled={steel.testing || (!steel.value.trim() && !steel.maskedKey)}>
                        {steel.testing ? <Loader2 className="animate-spin" /> : <FlaskConical />} Test key
                    </Button>
                </div>
                <p className="text-[13px] text-fg-tertiary">Testing reads one page (about $0.005 of your Steel credit).</p>
                <p aria-live="polite" className="text-[13px]">
                    {steel.message ? (
                        <span role="alert" className="inline-flex items-start gap-1.5 text-status-amber">
                            <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {steel.message}
                        </span>
                    ) : steel.testError ? (
                        <span role="alert" className="inline-flex items-start gap-1.5 text-status-amber">
                            <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {steel.testError}
                        </span>
                    ) : steel.tested ? (
                        <span className="inline-flex items-center gap-1.5 text-accent-text">
                            <Check className="size-3.5" /> Steel accepted the key.
                        </span>
                    ) : null}
                </p>
            </form>
        </div>
    );
}
