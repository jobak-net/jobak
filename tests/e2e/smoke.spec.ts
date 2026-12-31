// The one journey every change must keep working: a self-hosted owner (auth
// off) answers onboarding, reaches the dashboard, and changes a preference
// that survives a reload. It runs against a fresh `jobak_e2e_test` database
// (see `pnpm test:e2e`), so the owner starts with no preferences.
import { expect, test } from "@playwright/test";

test("the owner gets from home to saved preferences", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Jobak/);

    // A new browser sees the cookie notice. The journey never dismisses it, so
    // it also proves the notice covers none of the buttons clicked below.
    const cookieNotice = page.getByRole("region", { name: "Cookie notice" });
    await expect(cookieNotice).toBeVisible();

    // A new owner is sent from the dashboard to onboarding, where the notice
    // stays out of the way of the bottom bar's buttons.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(cookieNotice).toHaveCount(0);

    // 1. Location
    await page.getByRole("button", { name: "Egypt" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // 2. Work mode
    await expect(page.getByRole("heading", { name: "How do you want to work?" })).toBeVisible();
    await page.getByRole("button", { name: /^Remote/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // 3. Roles: at least one job title, from the seeded catalogue.
    await page.getByRole("combobox", { name: "Job titles" }).fill("Software");
    await page.getByRole("option", { name: /^Software Developer/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // 4. Details are optional.
    await expect(page.getByRole("heading", { name: "Any other preferences?" })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    // 5. Review, then save.
    await expect(page.getByRole("heading", { name: "Check your answers" })).toBeVisible();
    await page.getByRole("button", { name: "Start my search" }).click();

    // The next screen asks for the owner's own AI key. Connecting one needs a
    // real provider account, so the test stops at "Preferences saved" and
    // goes to the dashboard, which a user without an AI key may open.
    await expect(page.getByRole("heading", { name: "Now it's time to connect your AI" })).toBeVisible();
    await expect(page.getByText("Preferences saved")).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Welcome to Jobak", level: 1 })).toBeVisible();

    // Change one preference and save it.
    await page.getByRole("link", { name: "Preferences", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Job preferences", level: 1 })).toBeVisible();
    const jordan = page.getByRole("button", { name: "Jordan" });
    await expect(jordan).toHaveAttribute("aria-pressed", "false");
    await jordan.click();
    await expect(page.getByText("Unsaved changes in Location.")).toBeVisible();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page.getByText("Saved. Your next search uses these.")).toBeVisible();

    // It is still there after a reload, so it came from the database.
    await page.reload();
    await expect(page.getByRole("button", { name: "Jordan" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Egypt" })).toHaveAttribute("aria-pressed", "true");
});
