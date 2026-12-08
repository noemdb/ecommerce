// next.config.ts
import type { NextConfig } from "next";

const cspReportOnlyDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://utfs.io https://*.ufs.sh https://*.uploadthing.com https://images.unsplash.com https://placehold.co",
  "media-src 'self' blob: https://utfs.io https://*.ufs.sh https://*.uploadthing.com",
  "font-src 'self' data:",
  "connect-src 'self' https://uploadthing.com https://*.uploadthing.com https://*.ufs.sh https://utfs.io https://www.google-analytics.com",
  "frame-src 'self' blob: https://utfs.io https://*.ufs.sh",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnlyDirectives },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "utfs.io" },
      { protocol: "https", hostname: "*.ufs.sh" },
      { protocol: "https", hostname: "*.uploadthing.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "placehold.co" },
    ],
  },
  // Manually resolve next-intl config because the official plugin
  // still uses the deprecated 'experimental: { turbo: ... }' key
  // which causes warnings/errors in Next.js 16.2 stable Turbopack.
  turbopack: {
    resolveAlias: {
      "next-intl/config": "./src/i18n/request.ts"
    }
  }
};

export default nextConfig;
