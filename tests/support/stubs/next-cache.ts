/**
 * Stands in for `next/cache` in tests (see ../hooks.mjs): Next's real one
 * throws outside a request. Records each call so a test can assert it ran.
 * State lives on `globalThis`, so it's shared even if this file is loaded
 * through both module systems.
 */
export interface Revalidation {
    path?: string;
    tag?: string;
    type?: string;
}

const store = globalThis as unknown as { __jobakRevalidations?: Revalidation[] };
const calls = (store.__jobakRevalidations ??= []);

export function revalidatePath(path: string, type?: string): void {
    calls.push(type === undefined ? { path } : { path, type });
}

export function revalidateTag(tag: string): void {
    calls.push({ tag });
}

export function revalidations(): Revalidation[] {
    return [...calls];
}

export function resetRevalidations(): void {
    calls.length = 0;
}
