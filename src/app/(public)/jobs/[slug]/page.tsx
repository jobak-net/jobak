import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { CLOSED_JOB_HREF, JobDetailView, jobPageMetadata, signInHref } from "@/frontend/modules/job-board";
import { loadJobBoardJob } from "@/frontend/modules/job-board/server";

/**
 * One job: the page the LinkedIn posts point at. Anyone may read a job Jobak
 * collected; a job a member found is for signed-in members.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Rendered per request, not cached.
 *
 * The job is read per request from the API (`loadJobBoardJob`, deduplicated
 * between this page and its metadata), and the build lists this route as `ƒ`.
 * That is fine at this scale: one indexed query per view. If a LinkedIn post
 * ever makes this the hot path, caching belongs in the loader or the API, not
 * in a `revalidate` here.
 */

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const lookup = await loadJobBoardJob(slug);
  return jobPageMetadata(lookup.kind === "found" ? lookup.job : null);
}

export default async function PublicJobPage({ params }: PageProps) {
  const { slug } = await params;
  const lookup = await loadJobBoardJob(slug);

  // A job that closed or was taken down: old links (search results, LinkedIn
  // posts) land on the board with a note, not on a bare "not found". A
  // temporary redirect, since a re-collected job comes back under its slug.
  if (lookup.kind === "gone") redirect(CLOSED_JOB_HREF);
  // A job a member found, opened signed out: sign in, then back to it.
  if (lookup.kind === "members-only") redirect(signInHref(`/jobs/${slug}`));
  if (lookup.kind === "unavailable") notFound();

  return <JobDetailView job={lookup.job} />;
}
