import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";

import { APIFY_SIGNUP_URL } from "../config/apify-links";

/**
 * Apify's sign-up page, through Jobak's partner link. The title says so,
 * so nobody follows a referral link without knowing.
 */
export function ApifySignupLink({ children }: { children: ReactNode }) {
    return (
        <a
            href={APIFY_SIGNUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Jobak's Apify partner link: it costs you nothing"
            className="inline-flex items-center gap-1 text-accent-text underline-offset-2 hover:underline"
        >
            {children} <ExternalLink className="size-3" />
        </a>
    );
}
