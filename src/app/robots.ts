import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/es/", "/en/", "/producto/", "/nosotros/"],
        disallow: [
          "/admin",
          "/es/admin",
          "/en/admin",
          "/cuenta",
          "/es/cuenta",
          "/en/cuenta",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl.replace(/\/$/, "")}/sitemap.xml`,
  };
}
