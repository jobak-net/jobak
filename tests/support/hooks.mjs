/**
 * Lets plain Node load app code written for Next:
 *
 *  - `server-only` resolves to its empty build (in Node it would throw);
 *  - `next/cache` and `next/headers` resolve to small stand-ins
 *    (`./stubs/`), since outside a Next request they throw;
 *  - the variables that could reach a real database (`./env.mjs`) are
 *    deleted, so even a file run alone, without run.mjs, can't touch one.
 *
 * Loaded with `--import ./tests/support/hooks.mjs`, after `--import tsx`.
 * Both module systems are covered: `register()` for ESM `import`, and a wrap
 * of `Module._resolveFilename` for CommonJS `require` — tsx loads this
 * package's `.ts` files as CommonJS (no `"type": "module"`), and `register()`
 * hooks don't see every `require` on every Node version we support.
 */
import Module, { register } from "node:module";
import { fileURLToPath } from "node:url";

import { withoutRealData } from "./env.mjs";

withoutRealData(process.env);

const root = new URL("../../", import.meta.url);

/** Specifier → absolute file path. */
export const REDIRECTS = {
    "server-only": fileURLToPath(new URL("node_modules/server-only/empty.js", root)),
    "next/cache": fileURLToPath(new URL("tests/support/stubs/next-cache.ts", root)),
    "next/headers": fileURLToPath(new URL("tests/support/stubs/next-headers.ts", root)),
};

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
    return Object.hasOwn(REDIRECTS, request) ? REDIRECTS[request] : resolveFilename.call(this, request, ...rest);
};

register("./hooks-resolve.mjs", import.meta.url, { data: REDIRECTS });
