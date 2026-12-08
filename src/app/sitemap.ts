import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { routing } from "@/i18n/routing";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/$/, "");

  const staticPaths = [
    "",
    "/nosotros",
    "/contacto",
    "/faq",
    "/envios",
    "/devoluciones",
    "/terminos",
    "/privacidad",
    "/cookies",
  ];

  const entries: MetadataRoute.Sitemap = [];

  for (const path of staticPaths) {
    for (const locale of routing.locales) {
      entries.push({
        url: `${baseUrl}/${locale}${path}`,
        lastModified: new Date(),
        changeFrequency: path === "" ? "daily" : "monthly",
        priority: path === "" ? 1.0 : 0.6,
        alternates: {
          languages: Object.fromEntries(
            routing.locales.map((l) => [l, `${baseUrl}/${l}${path}`])
          ),
        },
      });
    }
  }

  try {
    const products = await prisma.product.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    });

    for (const product of products) {
      for (const locale of routing.locales) {
        entries.push({
          url: `${baseUrl}/${locale}/producto/${product.slug}`,
          lastModified: product.updatedAt,
          changeFrequency: "weekly",
          priority: 0.8,
          alternates: {
            languages: Object.fromEntries(
              routing.locales.map((l) => [
                l,
                `${baseUrl}/${l}/producto/${product.slug}`,
              ])
            ),
          },
        });
      }
    }
  } catch (error) {
    console.warn(
      "[sitemap] Failed to fetch products:",
      error instanceof Error ? error.message : error
    );
  }

  return entries;
}
