// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  vite: {
    plugins: [
      VitePWA({
        outDir: "dist/client",
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        includeAssets: ["favicon.ico", "murmur-icon.svg"],
        manifest: {
          id: "/",
          name: "Murmur Clinic Intake",
          short_name: "Murmur",
          description: "Multilingual patient-reported clinic intake and clinician handover.",
          start_url: "/",
          scope: "/",
          display: "standalone",
          background_color: "#f7faf6",
          theme_color: "#087f68",
          icons: [
            { src: "/murmur-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
          ],
        },
        workbox: {
          navigateFallback: null,
          navigateFallbackDenylist: [/^\/~oauth/],
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) => request.mode === "navigate" && url.origin === self.location.origin && !url.pathname.startsWith("/~oauth"),
              handler: "NetworkFirst",
              options: { networkTimeoutSeconds: 4 },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/assets\/.+-[a-zA-Z0-9_-]{8,}\.(?:js|css|woff2?|svg|png|jpe?g|webp)$/.test(url.pathname),
              handler: "CacheFirst",
              options: {
                cacheName: "murmur-hashed-assets",
                expiration: { maxEntries: 100, maxAgeSeconds: 31_536_000 },
              },
            },
          ],
        },
      }),
    ],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
