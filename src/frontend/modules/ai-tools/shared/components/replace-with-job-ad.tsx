import { Button } from "@/frontend/shared/ui";

/** Under a field that already had text when the job ad was read: take the ad's value instead. */
export function ReplaceWithJobAd({ onClick }: { onClick: () => void }) {
    return (
        <Button type="button" variant="quiet" size="sm" className="-mt-2 h-auto self-start px-2 py-1 text-[13px]" onClick={onClick}>
            Replace with the job ad
        </Button>
    );
}
