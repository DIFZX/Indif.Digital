import type { NextConfig } from "next";

const configuredMediaBaseUrl = process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim();
const mediaBaseUrl = configuredMediaBaseUrl ? new URL(configuredMediaBaseUrl) : null;
const mediaPathPrefix = mediaBaseUrl?.pathname.replace(/\/+$/, "") ?? "";
const mediaOrigin = mediaBaseUrl?.origin;
const r2PublicOrigin = "https://assets.indifdigital.my.id";
const isDevelopment = process.env.NODE_ENV === "development";

const extraMediaOrigins = [
  r2PublicOrigin,
  ...(mediaOrigin && mediaOrigin !== r2PublicOrigin ? [mediaOrigin] : []),
  ...(isDevelopment ? ["https://*.r2.cloudflarestorage.com"] : []),
].join(" ");

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob: ${extraMediaOrigins}`,
  `media-src 'self' blob: ${extraMediaOrigins}`,
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com ${extraMediaOrigins}`,
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "assets.indifdigital.my.id",
        pathname: "/clients/**",
      },
      {
        protocol: "https",
        hostname: "assets.indifdigital.my.id",
        pathname: "/templates/**",
      },
      ...(isDevelopment
        ? [
            {
              protocol: "https" as const,
              hostname: "**.r2.cloudflarestorage.com",
              pathname: "/**",
            },
          ]
        : []),
      ...(mediaBaseUrl
        ? [
            {
              protocol: (mediaBaseUrl.protocol === "http:" ? "http" : "https") as "http" | "https",
              hostname: mediaBaseUrl.hostname,
              port: mediaBaseUrl.port,
              pathname: `${mediaPathPrefix}/media/**`,
            },
          ]
        : []),
    ],
    // Saat R2 aktif, gambar dikirim langsung dari domain media agar tidak
    // melewati layanan optimasi dan bandwidth hosting frontend.
    unoptimized: Boolean(mediaBaseUrl),
  },
};

export default nextConfig;
