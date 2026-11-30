import { registerSW } from "virtual:pwa-register";

const WORKER_PATH = "/sw.js";
const DELEGATED_PREVIEW_HOST: string | undefined = undefined;

function belongsToMurmurApp(registration: ServiceWorkerRegistration): boolean {
  const expectedScope = new URL("/", window.location.origin).href;
  if (registration.scope !== expectedScope) return false;
  const workers = [registration.active, registration.waiting, registration.installing];
  return workers.some((worker) => {
    if (!worker) return false;
    try {
      return new URL(worker.scriptURL).pathname === WORKER_PATH;
    } catch {
      return false;
    }
  });
}

async function unregisterMurmurWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.filter(belongsToMurmurApp).map((registration) => registration.unregister()));
}

function shouldRegister(): boolean {
  const hostname = window.location.hostname.toLowerCase();
  const firstLabel = hostname.split(".")[0] ?? "";
  const previewSuffixes = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];
  const isPreviewHost = previewSuffixes.some(
    (suffix) => hostname.endsWith(suffix) && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(firstLabel),
  );
  const isProjectDevHost = /^(?:project--.+-dev)\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(hostname);
  const isLovableProjectHost =
    hostname === "lovableproject.com" ||
    hostname.endsWith(".lovableproject.com") ||
    hostname === "lovableproject-dev.com" ||
    hostname.endsWith(".lovableproject-dev.com") ||
    hostname === "beta.lovable.dev" ||
    hostname.endsWith(".beta.lovable.dev");
  const isEmbedded = window.top !== window;
  const isDisabled = new URLSearchParams(window.location.search).get("sw") === "off";
  const isDelegatedPreview = Boolean(DELEGATED_PREVIEW_HOST && hostname === DELEGATED_PREVIEW_HOST.toLowerCase());

  return import.meta.env.PROD && !isEmbedded && !isPreviewHost && !isProjectDevHost && !isLovableProjectHost && !isDisabled && !isDelegatedPreview;
}

async function cacheCurrentPage(registration: ServiceWorkerRegistration): Promise<void> {
  try {
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    const requestUrl = window.location.pathname;
    if (await cache.match(requestUrl)) return;
    const response = await fetch(requestUrl, { credentials: "same-origin" });
    if (response.ok) await cache.put(requestUrl, response);
  } catch {
    // Offline priming is best-effort; the live page remains usable if caching fails.
  }
}

export async function registerMurmurOfflineSupport(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  if (!shouldRegister()) {
    await unregisterMurmurWorker();
    return;
  }

  registerSW({
    immediate: true,
    onRegisteredSW: (_serviceWorkerUrl, registration) => {
      if (registration) void cacheCurrentPage(registration);
    },
  });
}