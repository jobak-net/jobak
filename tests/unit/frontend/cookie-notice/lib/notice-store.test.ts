import assert from "node:assert/strict";
import { test } from "node:test";

import { createNoticeStore, NOTICE_KEY, NOTICE_VERSION } from "@/frontend/modules/cookie-notice/lib/notice-store";

/** A Storage stand-in over a Map. */
function memoryStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        data,
    };
}

test("a new visitor hasn't dismissed the notice", () => {
    const store = createNoticeStore(() => memoryStorage());
    assert.equal(store.isDismissed(), false);
});

test("dismissing remembers it in this browser, under the current version", () => {
    const storage = memoryStorage();
    const store = createNoticeStore(() => storage);
    store.dismiss();
    assert.equal(store.isDismissed(), true);
    assert.equal(storage.data.get(NOTICE_KEY), NOTICE_VERSION);
    assert.equal(createNoticeStore(() => storage).isDismissed(), true);
});

test("a dismissal of an older version shows the notice again", () => {
    const store = createNoticeStore(() => memoryStorage({ [NOTICE_KEY]: "0" }));
    assert.equal(store.isDismissed(), false);
});

test("with storage blocked, dismissing still hides it until the page is left", () => {
    const blocked = () => {
        throw new Error("SecurityError");
    };
    const store = createNoticeStore(blocked);
    assert.equal(store.isDismissed(), false);
    store.dismiss();
    assert.equal(store.isDismissed(), true);
});

test("dismissing tells subscribers, and unsubscribing stops it", () => {
    const store = createNoticeStore(() => memoryStorage());
    let calls = 0;
    const unsubscribe = store.subscribe(() => calls++);
    store.dismiss();
    unsubscribe();
    store.dismiss();
    assert.equal(calls, 1);
});
