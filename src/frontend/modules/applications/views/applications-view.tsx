import { Suspense } from "react";

import { PageHeader } from "@/frontend/shared/ui";
import type { Application } from "@/shared/contracts/applications";

import { ApplicationsBoard, BoardSkeleton } from "../components/applications-board";

/** /dashboard/applications — the jobs Jobak found the member, from saved to an answer. */
export function ApplicationsView({ applications }: { applications: Promise<Application[]> }) {
    return (
        <>
            <PageHeader title="Applications" description="Follow every job you bookmark, from saved to an answer." />
            <Suspense fallback={<BoardSkeleton />}>
                <ApplicationsBoard applications={applications} />
            </Suspense>
        </>
    );
}
