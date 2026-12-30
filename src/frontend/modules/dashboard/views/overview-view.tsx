import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { JobRow, NoMatchesNotice, RefreshMatches } from "@/frontend/modules/job-search";
import { Contribute } from "@/frontend/modules/referrals";
import { countByStage, STAGE_STYLES } from "@/frontend/modules/applications";
import { MATCH_ACTIVITY } from "@/frontend/shared/mocks/dashboard";
import { Button } from "@/frontend/shared/ui";
import type { Application } from "@/shared/contracts/applications";
import type { Job } from "@/shared/contracts/jobs";

import { ActivityChart, StageBars } from "../components/charts";
import { AiTools } from "../components/overview/ai-tools";
import { GettingStarted } from "../components/overview/getting-started";
import { RailHeading } from "../components/overview/rail-heading";
import { StatStrip } from "../components/stat-strip";
import { overviewStats } from "../lib/overview-stats";

/**
 * The page everyone lands on after signing in.
 *
 * Built around the one thing the product is for, the matches: they get the
 * main column and the only raised surface on the page. Everything else (the
 * numbers, activity, applications, tools) sits flat beside it, separated by
 * space and hairlines rather than boxed into cards of equal weight.
 *
 * Real where the data exists — matches, scores, bookmarks and applications
 * come from the user's own data — and sample where the feature behind it does
 * not exist yet (match activity).
 */
export function OverviewView({
  firstName,
  jobs,
  sample,
  applications,
  aiConnected,
  cvSaved,
}: {
  firstName: string | null;
  jobs: Job[];
  sample: boolean;
  /** The member's tracker cards (`loadApplications`). */
  applications: Application[];
  /** At least one AI provider has a stored key: ticks the getting-started step. */
  aiConnected: boolean;
  /** The user has a saved CV (from any AI tool): ticks the "Upload your CV" step. */
  cvSaved: boolean;
}) {
  const { avgScore, strong, saved, topMatches } = overviewStats(jobs);

  const counts = countByStage(applications);
  const stages = STAGE_STYLES.map((stage) => ({ label: stage.label, color: stage.color, count: counts[stage.id] }));
  // Applications: the jobs moved past Saved (saved ones are counted beside it).
  const applied = applications.length - counts.saved;

  return (
    <div className="space-y-10">
      <header className="dash-enter flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.035em] text-fg-primary">
            {sample ? "Welcome to Jobak" : "Welcome back"}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1.5 text-sm text-fg-tertiary">
            {strong > 0
              ? `${strong} strong ${strong === 1 ? "match" : "matches"} waiting for you.`
              : "Your matches will appear here as Jobak finds them."}
          </p>
        </div>
        <Button variant="primary" asChild>
          <Link href="/dashboard/matches">
            Review matches
            <ArrowRight />
          </Link>
        </Button>
      </header>

      {/* Until the first real matches arrive: what to do while Jobak searches. */}
      {sample && <GettingStarted aiConnected={aiConnected} cvSaved={cvSaved} />}

      <div className="space-y-3">
        <StatStrip
          items={[
            { label: "Job matches", value: jobs.length },
            {
              label: "Average match",
              value: avgScore === null ? "–" : `${avgScore}%`,
              note: strong ? `${strong} strong` : undefined,
              positive: strong > 0,
            },
            { label: "Saved jobs", value: saved },
            { label: "Applications", value: applied },
          ]}
        />
        {sample && <NoMatchesNotice />}
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className="dash-enter rounded-card border border-border-subtle bg-(image:--surface-1) p-5 sm:p-6">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg-primary">Top matches</h2>
            <Link href="/dashboard/matches" className="text-[13px] text-fg-tertiary transition-colors hover:text-fg-primary">
              View all
            </Link>
          </div>
          {!sample && (
            <div className="mb-3 flex justify-end">
              <RefreshMatches jobs={jobs} sample={sample} aiConnected={aiConnected} />
            </div>
          )}
          <div className="-mx-3 divide-y divide-border-subtle">
            {topMatches.map((job, i) => (
              <JobRow key={job.id} job={job} index={i} />
            ))}
          </div>
        </section>

        <aside className="space-y-9">
          <section>
            <RailHeading title="Match activity" sample />
            <ActivityChart data={MATCH_ACTIVITY} className="h-36" />
            <p className="mt-3 flex gap-4 text-xs text-fg-tertiary">
              <span className="flex items-center gap-1.5">
                <i className="size-2 rounded-full bg-white/20" /> New matches
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-2 rounded-full bg-score-high" /> Scored 80+
              </span>
            </p>
          </section>

          <section className="border-t border-border-subtle pt-8">
            <RailHeading title="Applications" href="/dashboard/applications" linkLabel="Open tracker" />
            <StageBars stages={stages} />
          </section>

          <section className="border-t border-border-subtle pt-8">
            <RailHeading title="AI tools" />
            <AiTools />
          </section>

          <div className="border-t border-border-subtle pt-8">
            <Contribute />
          </div>
        </aside>
      </div>
    </div>
  );
}
