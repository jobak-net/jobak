"use client";

import { useState } from "react";

import { useJobTitleSearch } from "@/frontend/modules/onboarding";
import { errorMessageOf } from "@/frontend/shared/api";
import { useDebouncedValue } from "@/frontend/shared/hooks";
import { MIN_QUERY_LENGTH } from "@/shared/contracts/job-catalogue";

const DEBOUNCE_MS = 160;

/**
 * The search title's picker: type to search the job title catalogue, pick
 * one. Only a picked title counts (typing clears the pick), so a search, and
 * the jobs it adds to the shared pool, always carries a title the catalogue
 * knows. The server checks this again.
 */
export function useTitlePicker({ value, onChange }: { value: string; onChange: (title: string) => void }) {
    const [text, setText] = useState(value);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);

    const query = text.trim();
    const settled = useDebouncedValue(query, DEBOUNCE_MS);
    const search = useJobTitleSearch(settled);
    const longEnough = query.length >= MIN_QUERY_LENGTH && query !== value;
    const results = longEnough ? (search.data ?? []) : [];
    const activeIndex = results.length ? Math.min(active, results.length - 1) : 0;
    const loading = longEnough && (settled !== query || search.isFetching);
    const showList = open && longEnough;

    function type(next: string) {
        setText(next);
        setOpen(true);
        setActive(0);
        if (value) onChange("");
    }

    function pick(title: string) {
        onChange(title);
        setText(title);
        setOpen(false);
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key === "ArrowDown" && results.length) {
            event.preventDefault();
            setOpen(true);
            setActive((i) => (i + 1) % results.length);
        } else if (event.key === "ArrowUp" && results.length) {
            event.preventDefault();
            setActive((i) => (i - 1 + results.length) % results.length);
        } else if (event.key === "Enter" && showList && results[activeIndex]) {
            event.preventDefault();
            pick(results[activeIndex].title);
        } else if (event.key === "Escape") {
            setOpen(false);
        }
    }

    const emptyMessage = search.error
        ? errorMessageOf(search.error)
        : loading
          ? "Searching…"
          : `No title matches “${settled}”. Try a shorter or more common word.`;

    return { text, type, pick, onKeyDown, open: showList, setOpen, results, activeIndex, setActive, loading, emptyMessage };
}
