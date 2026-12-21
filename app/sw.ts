/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Prescriptions are personal health information: always fetched fresh,
    // never stored in the device cache.
    {
      matcher: ({ url }) => url.pathname.startsWith("/prescriptions/"),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();

// --- Push notifications ---------------------------------------------------
// The server sends JSON: { title, body, url }. iPhone cancels a subscription
// whose pushes show nothing, so a notification is always shown, even if the
// message can't be read.

/** A path on this site, or "/". Mirrors safeAppPath in lib/push-utils.ts. */
function safePath(value: unknown) {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  return value.length <= 500 ? value : "/";
}

self.addEventListener("push", (event) => {
  let message: { title?: unknown; body?: unknown; url?: unknown } = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    // Not JSON: show the default notification below.
  }
  const title = typeof message.title === "string" && message.title ? message.title : "Sukoon";
  const body = typeof message.body === "string" ? message.body : "";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: safePath(message.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = safePath((event.notification.data as { url?: unknown } | null)?.url);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          await client.focus();
          await client.navigate(target);
          return;
        } catch {
          // This window can't be navigated; open a new one instead.
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
