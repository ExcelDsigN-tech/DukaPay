import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import withSerwistInit from "@serwist/next";

// Messages are precompiled at build time, so the browser doesn't parse ICU strings or resolve
// the locale for each one while hydrating (about 290 ms of the home page's main thread under
// Lighthouse's 4x CPU throttle; issues #965 and #966).
const withNextIntl = createNextIntlPlugin({
  requestConfig: "./i18n.config.ts",
  experimental: {
    messages: { path: "./messages", format: "json", locales: "infer", precompile: true },
  },
});

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
});

// The documented local/dev default (http://localhost:3001, see .env.example)
// is neither 'self' (different port) nor https:, so connect-src must name it
// explicitly or every browser fetch to the API is silently CSP-blocked.
// (Now handled in proxy.ts for nonce-based CSP)

// Next.js dev mode (webpack and Turbopack alike) executes hot-reloaded
// module chunks via eval(); without 'unsafe-eval' the dev bundle can't run
// at all, so nothing hydrates. Production builds don't need it.
// (Now handled in proxy.ts)

// The App Router streams its RSC/hydration payload through inline
// <script> tags (self.__next_f.push(...), self.__next_r, etc.) on every
// render, dev and prod alike. We now use a nonce-based CSP via proxy.ts
// to secure these hydration scripts without relying on 'unsafe-inline'.

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Issue #407: Security headers for XSS prevention
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        {
          key: "X-Content-Type-Options",
          value: "nosniff",
        },
        {
          key: "X-Frame-Options",
          value: "DENY",
        },
        {
          key: "Referrer-Policy",
          value: "strict-origin-when-cross-origin",
        },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
        // HSTS: instruct browsers to only use HTTPS for 2 years, including
        // subdomains, and opt into the preload list. Downgrade attacks become
        // impossible once the browser has seen this header. See issue #535.
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
        // COOP: prevents other browsing contexts (e.g. pop-ups opened by
        // this page) from sharing the same agent cluster, strengthening
        // cross-origin isolation. See issue #535.
        {
          key: "Cross-Origin-Opener-Policy",
          value: "same-origin",
        },
        // CORP: prevents other origins from loading our resources in their
        // own documents, reducing Spectre-style side-channel risk. See issue #535.
        {
          key: "Cross-Origin-Resource-Policy",
          value: "same-origin",
        },
      ],
    },
  ],
};

const config = withSerwist(nextConfig);

export default withNextIntl(
  withSentryConfig(config, {
    silent: !process.env.CI,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    sourcemaps: {
      disable: !process.env.SENTRY_AUTH_TOKEN,
    },
    webpack: {
      autoInstrumentServerFunctions: true,
    },
  }),
);
