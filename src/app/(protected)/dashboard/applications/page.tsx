import { ApplicationsView } from "@/frontend/modules/applications";
import { loadApplications } from "@/frontend/modules/applications/server";

/** /dashboard/applications — the board starts loading here and streams in. */
export default function ApplicationsPage() {
  return <ApplicationsView applications={loadApplications()} />;
}
