"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";

import { ApiError } from "@/frontend/shared/api";
import { Button } from "@/frontend/shared/ui";
import type { Job } from "@/shared/contracts/jobs";

import { useRefreshMatches } from "../api/job-search.mutations";
import { scoresOnOpen } from "../lib/unscored";

/**
 * Scores the member's new jobs with their own AI key.
 *
 * On open, when the list has unscored jobs and the member has an AI key, it
 * asks once (a save started through TanStack Query, not a data load: the lists
 * themselves come from the server). The button asks again on demand. When something was scored, the
 * route refreshes so the server-loaded lists show the new scores.
 */
export function RefreshMatches({ jobs, sample, aiConnected }: { jobs: Job[]; sample: boolean; aiConnected: boolean }) {
  const router = useRouter();
  const refresh = useRefreshMatches();
  const started = useRef(false);

  const run = () =>
    refresh.mutate(undefined, {
      onSuccess: (result) => {
        if (result.scored > 0) router.refresh();
      },
    });

  useEffect(() => {
    if (started.current || !scoresOnOpen(jobs, sample, aiConnected)) return;
    started.current = true;
    run();
    // Once per visit: later changes to `jobs` come from our own refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (sample) return null;

  const error = refresh.error instanceof ApiError ? refresh.error : null;
  const label = refresh.isPending ? "Scoring…" : refresh.data?.remaining ? "Score more" : "Refresh matches";

  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button variant="secondary" size="sm" onClick={run} disabled={refresh.isPending} aria-live="polite">
        <RefreshCw className={refresh.isPending ? "animate-spin motion-reduce:animate-none" : undefined} aria-hidden />
        {label}
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-right text-[12px] leading-snug text-fg-tertiary">
          {error.message}
          {error.code === "ai-not-connected" && (
            <>
              {" "}
              <Link href="/dashboard/settings" className="text-fg-secondary underline underline-offset-2 hover:text-fg-primary">
                Open settings
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
