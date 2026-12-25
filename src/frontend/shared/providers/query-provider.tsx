"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { queryClientConfig } from "@/frontend/shared/api";

/**
 * TanStack Query for the whole app: what the hooks in `modules/<name>/api/`
 * run on. See `docs/technical/frontend/data-fetching.md`.
 *
 * One client per browser tab, made once (`useState`), so it survives
 * re-renders but is never shared between requests on the server.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
    // One client per browser tab, with the app's defaults (`shared/api/query-config.ts`).
    const [client] = useState(() => new QueryClient({ defaultOptions: queryClientConfig }));

    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
