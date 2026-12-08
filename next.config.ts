import type { NextConfig } from "next";

// Public variables are inlined into the browser bundle at build time.
if (process.env.VERCEL_ENV === "production") {
  const value = process.env.NEXT_PUBLIC_API_URL ?? "";
  let api: URL | undefined;
  try { api = new URL(value); } catch { /* Report the configuration error without printing its value. */ }
  if (!api || api.protocol !== "https:" || /^(localhost$|127\.|\[::1\]$)/i.test(api.hostname) || api.username || api.password || api.search || api.hash) {
    throw new Error("Set NEXT_PUBLIC_API_URL to the public HTTPS API address before deploying.");
  }
}

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }];
  },
};

export default nextConfig;
