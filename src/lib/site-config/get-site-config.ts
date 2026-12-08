// src/lib/site-config/get-site-config.ts
// Reusable server-side helper to read the SiteConfig singleton safely.
// Uses unstable_cache with "site-config" tag for cross-request caching + React cache() per request.

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { DEFAULT_SITE_CONFIG, type SiteConfigData } from "./default-site-config";

const fetchSiteConfigCached = unstable_cache(
  async (): Promise<SiteConfigData> => {
    try {
      const config = await prisma.siteConfig.findUnique({ where: { id: 1 } });
      if (!config) return DEFAULT_SITE_CONFIG;

      // Destructure to strip id, createdAt, updatedAt
      const { id: _id, createdAt: _c, updatedAt: _u, ...data } = config;
      void _id;
      void _c;
      void _u;
      return data;
    } catch (error) {
      // During build or before migrations are applied, the table might not exist.
      // We return defaults instead of crashing the build.
      console.warn(
        "⚠️ [getSiteConfig] Failed to fetch config from DB, using defaults:",
        error instanceof Error ? error.message : error
      );
      return DEFAULT_SITE_CONFIG;
    }
  },
  ["site-config-singleton"],
  { tags: [CACHE_TAGS.SITE_CONFIG], revalidate: 3600 }
);

/**
 * Returns the SiteConfig singleton (id=1) from the database.
 * Cached across requests (tag: "site-config", TTL: 1h) and deduplicated per request.
 */
export const getSiteConfig = cache(async (): Promise<SiteConfigData> => {
  return fetchSiteConfigCached();
});
