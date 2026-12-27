import { MatchesView } from "@/frontend/modules/job-search";
import { loadJobs } from "@/frontend/modules/job-search/server";
import { loadAiSettings } from "@/frontend/modules/settings/server";

export default async function MatchesPage() {
  const [{ jobs, sample }, aiSettings] = await Promise.all([loadJobs(), loadAiSettings()]);
  return <MatchesView jobs={jobs} sample={sample} aiConnected={(aiSettings?.connected.length ?? 0) > 0} />;
}
