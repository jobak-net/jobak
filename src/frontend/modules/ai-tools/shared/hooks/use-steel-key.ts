"use client";

import { useState, useSyncExternalStore } from "react";
import { useMutation } from "@tanstack/react-query";

import { scrapePage, STEEL_ERROR_MESSAGES, SteelError } from "../lib/steel-client";
import { readSteelKey, removeSteelKey, saveSteelKey, STEEL_KEY_CHANGED } from "../lib/steel-key-store";

export const STEEL_STORAGE_BLOCKED_MESSAGE = "This browser is blocking site data, so Jobak can't keep your Steel key.";
export const STEEL_BLANK_KEY_MESSAGE = "Paste your Steel key first.";

/** A small public page: the test reads it once. */
const TEST_URL = "https://example.com";
const BLOCKED = "blocked";

/** The last 4 characters only, so the full key never shows on screen. */
const masked = (key: string) => `••••${key.slice(-4)}`;

function subscribe(onChange: () => void): () => void {
    window.addEventListener(STEEL_KEY_CHANGED, onChange);
    window.addEventListener("storage", onChange);
    return () => {
        window.removeEventListener(STEEL_KEY_CHANGED, onChange);
        window.removeEventListener("storage", onChange);
    };
}

/** "" when none, "blocked", or the masked key: the full key is never held in React state. */
function snapshotOf(accountId: string): string {
    const read = readSteelKey(accountId);
    return read.state === "saved" ? masked(read.key) : read.state === "blocked" ? BLOCKED : "";
}

/** State and actions for Settings › Web research: save, remove and test the Steel key. */
export function useSteelKey(accountId: string) {
    const snapshot = useSyncExternalStore(
        subscribe,
        () => snapshotOf(accountId),
        () => "",
    );
    const [value, setValue] = useState("");
    const [message, setMessage] = useState<string | null>(null);

    const test = useMutation({
        mutationFn: (key: string) => scrapePage(key, TEST_URL),
        retry: false,
    });

    const blocked = snapshot === BLOCKED;
    const maskedKey = snapshot && !blocked ? snapshot : null;

    function changeValue(next: string) {
        setValue(next);
        setMessage(null);
        test.reset();
    }

    function save() {
        if (!value.trim()) return setMessage(STEEL_BLANK_KEY_MESSAGE);
        if (!saveSteelKey(accountId, value)) return setMessage(STEEL_STORAGE_BLOCKED_MESSAGE);
        setValue("");
        setMessage(null);
        test.reset();
    }

    function remove() {
        removeSteelKey(accountId);
        setMessage(null);
        test.reset();
    }

    /** Tests the typed key, else the saved one. */
    function runTest() {
        const typed = value.trim();
        const read = readSteelKey(accountId);
        const key = typed || (read.state === "saved" ? read.key : "");
        if (!key) return setMessage(STEEL_BLANK_KEY_MESSAGE);
        setMessage(null);
        test.mutate(key);
    }

    const testError = test.error instanceof SteelError ? STEEL_ERROR_MESSAGES[test.error.kind] : test.error ? STEEL_ERROR_MESSAGES.failed : null;

    return {
        value,
        changeValue,
        blocked,
        maskedKey,
        message,
        save,
        remove,
        runTest,
        testing: test.isPending,
        tested: test.isSuccess,
        testError,
    };
}

