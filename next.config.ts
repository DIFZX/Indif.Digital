import type { NextConfig } from "next";

const r2Disabled =
  process.env.MEDIA_R2_DISABLED === "true" ||
  process.env.NEXT_PUBLIC_MEDIA_R2_DISABLED === "true";
const configuredMediaBaseUrl = r2Disabled
  ? ""
  : (
      process.env.R2_PUBLIC_BASE_URL ||
      process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL ||
      process.env.NEXT_PUBLIC_MEDIA_BASE_URL ||
      ""
    ).trim();
const mediaBaseUrl = configuredMediaBaseUrl ? new URL(configuredMediaBaseUrl) : null;
const mediaOrigin = mediaBaseUrl?.origin;
const isDevelopment = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob: https://*.r2.cloudflarestorage.com${mediaOrigin ? ` ${mediaOrigin}` : ""}`,
  `media-src 'self' blob: https://*.r2.cloudflarestorage.com${mediaOrigin ? ` ${mediaOrigin}` : ""}`,
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://*.r2.cloudflarestorage.com${mediaOrigin ? ` ${mediaOrigin}` : ""}`,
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
  // Only forward the non-secret public CDN base URL to client bundles.
  // R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY remain strictly server-only.
  env: {
    NEXT_PUBLIC_R2_PUBLIC_BASE_URL: mediaBaseUrl ? mediaBaseUrl.toString().replace(/\/+$/, "") : "",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    remotePatterns: mediaBaseUrl
      ? [
          {
            protocol: mediaBaseUrl.protocol === "http:" ? "http" : "https",
            hostname: mediaBaseUrl.hostname,
            port: mediaBaseUrl.port,
            pathname: "/**",
          },
        ]
      : [],
    // Saat R2 aktif, gambar dikirim langsung dari domain media agar tidak
    // melewati layanan optimasi dan bandwidth hosting frontend.
    unoptimized: Boolean(mediaBaseUrl),
  },
};

export default nextConfig;
