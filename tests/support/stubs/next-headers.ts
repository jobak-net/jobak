/**
 * Stands in for `next/headers` in tests (see ../hooks.mjs): one in-memory
 * cookie jar a test can set, and empty request headers. State lives on
 * `globalThis`, so it's shared even if this file is loaded through both
 * module systems.
 */
interface Cookie {
    name: string;
    value: string;
}

const store = globalThis as unknown as { __jobakCookies?: Map<string, string> };
const jar = (store.__jobakCookies ??= new Map());

const cookieStore = {
    get(name: string): Cookie | undefined {
        const value = jar.get(name);
        return value === undefined ? undefined : { name, value };
    },
    set(name: string, value: string): void {
        jar.set(name, value);
    },
    delete(name: string): void {
        jar.delete(name);
    },
};

export async function cookies(): Promise<typeof cookieStore> {
    return cookieStore;
}

export async function headers(): Promise<Headers> {
    return new Headers();
}

export function setCookie(name: string, value: string): void {
    jar.set(name, value);
}

export function clearCookies(): void {
    jar.clear();
}
