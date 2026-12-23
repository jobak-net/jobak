// A stand-in for app code: imports what plain Node can't load without the test hooks.
import "server-only";
import { revalidatePath } from "next/cache";

export function saveAndRevalidate(): void {
    revalidatePath("/dashboard", "layout");
}
