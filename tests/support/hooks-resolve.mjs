/** The ESM half of ./hooks.mjs: runs in Node's loader thread. */
import { pathToFileURL } from "node:url";

let redirects = {};

export function initialize(data) {
    redirects = data;
}

export async function resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(redirects, specifier)) {
        return { url: pathToFileURL(redirects[specifier]).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
}
