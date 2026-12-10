"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useMutation } from "@tanstack/react-query";

import type { CompanyResearch } from "@/shared/contracts/company-research";

import { normaliseSiteUrl } from "../lib/company-research";
import { readCachedResearch, writeCachedResearch } from "../lib/research-cache";
import { researchCacheKey, runResearch, type ResearchResult } from "../lib/run-research";
import { retrySteel } from "../lib/steel-client";
import { readSteelKey, type SteelKeyRead } from "../lib/steel-key-store";

/** Fired on this tab when the Steel key is saved or removed; other tabs hear the browser's own `storage` event. */
export const STEEL_KEY_CHANGED = "jobak:steel-key";

const JOB_URL_MESSAGE = "Enter the job ad's full web address.";
const WEBSITE_MESSAGE = "Enter the company's website, like acme.com, or leave it empty.";

function subscribe(onChange: () => void): () => void {
    window.addEventListener(STEEL_KEY_CHANGED, onChange);
    window.addEventListener("storage", onChange);
    return () => {
        window.removeEventListener(STEEL_KEY_CHANGED, onChange);
        window.removeEventListener("storage", onChange);
    };
}

/** Only the state, never the key itself, so the key is not held in React. */
function keyStateOf(accountId: string): SteelKeyRead["state"] {
    return readSteelKey(accountId).state;
}

/**
 * State and actions for the research panel: the two URLs, the run (a TanStack
 * mutation around `runResearch`, with the session cache in front), and the
 * pages the user has dropped. `company` is what is left after the drops.
 */
export function useCompanyResearch(accountId: string) {
    const keyState = useSyncExternalStore(
        subscribe,
        () => keyStateOf(accountId),
        () => "loading" as const,
    );
    const [jobUrl, setJobUrl] = useState("");
    const [website, setWebsite] = useState("");
    const [result, setResult] = useState<ResearchResult | null>(null);
    const [removed, setRemoved] = useState<string[]>([]);
    const [inputError, setInputError] = useState<string | null>(null);

    const mutation = useMutation({
        mutationFn: async ({ job, site }: { job: string; site: string }) => {
            const cacheName = researchCacheKey(accountId, job, site);
            const cached = readCachedResearch(cacheName);
            if (cached) return cached;
            const read = readSteelKey(accountId);
            if (read.state !== "saved") throw new Error("Add your Steel key in Settings first.");
            const fresh = await runResearch({ key: read.key, jobUrl: job, website: site });
            writeCachedResearch(cacheName, fresh);
            return fresh;
        },
        // A run's errors carry the Steel error as `cause`; only that kind of failure is worth trying again.
        retry: (failureCount, error) => retrySteel(failureCount, error.cause),
        onSuccess: (fresh) => {
            setResult(fresh);
            setRemoved([]);
        },
    });

    function run() {
        const job = jobUrl.trim();
        const jobOk = normaliseSiteUrl(job) !== null && /^https?:\/\//i.test(job);
        if (!jobOk) return setInputError(JOB_URL_MESSAGE);
        const site = website.trim() ? normaliseSiteUrl(website) : "";
        if (site === null) return setInputError(WEBSITE_MESSAGE);
        setInputError(null);
        mutation.mutate({ job, site });
    }

    const company = useMemo<CompanyResearch | undefined>(() => {
        if (!result?.company) return undefined;
        const pages = result.company.pages.filter((page) => !removed.includes(page.url));
        return pages.length > 0 ? { ...result.company, pages } : undefined;
    }, [result, removed]);

    return {
        keyState: (keyState === "loading" ? "none" : keyState) as SteelKeyRead["state"],
        keyLoading: keyState === "loading",
        jobUrl,
        setJobUrl,
        website,
        setWebsite,
        run,
        running: mutation.isPending,
        result,
        error: inputError ?? mutation.error?.message ?? null,
        removePage: (url: string) => setRemoved((current) => [...current, url]),
        company,
    };
}
