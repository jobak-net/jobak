import type { MetadataRoute } from "next";

import { isProductionSite, robotsFor } from "@/frontend/shared/config";

/** `/robots.txt`. The rules, and why production differs, are `robotsFor`. */
export default function robots(): MetadataRoute.Robots {
    return robotsFor(isProductionSite);
}
