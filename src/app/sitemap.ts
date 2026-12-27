import type { MetadataRoute } from "next";

import { isProductionSite, sitemapFor } from "@/frontend/shared/config";

/** `/sitemap.xml`. Which pages it lists, and why, is `sitemapFor`. */
export default function sitemap(): MetadataRoute.Sitemap {
    return sitemapFor(isProductionSite);
}
