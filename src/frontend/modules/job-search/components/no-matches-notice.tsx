import Link from "next/link";

import { PreviewNotice } from "@/frontend/shared/components";

/**
 * Shown above sample jobs. By the time someone is on the dashboard they have
 * finished onboarding, so sample jobs mean no collected job matches their
 * titles yet. The way forward the owner chose (2026-12-28): collect jobs for
 * those titles now, on the member's own Apify account (`/dashboard/job-collection`).
 */
export function NoMatchesNotice({ className }: { className?: string }) {
  return (
    <PreviewNotice className={className}>
      These are sample jobs: nothing collected so far matches your job titles. Jobak keeps looking, or you can{" "}
      <Link href="/dashboard/job-collection" className="text-fg-secondary underline underline-offset-2 hover:text-fg-primary">
        search more job sites now
      </Link>{" "}
      with your own Apify account.
    </PreviewNotice>
  );
}
