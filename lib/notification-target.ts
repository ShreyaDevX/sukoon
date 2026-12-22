// What happens when a push notification is tapped. Kept free of imports so the
// service worker (app/sw.ts) can bundle it and tests can run it on its own.

const FALLBACK = "/patient";

/**
 * The full address to open, always on this site. A missing, malformed or
 * off-site link (another website, javascript:, //host) becomes the patient home.
 */
export function notificationTarget(url: unknown, origin: string): string {
  const fallback = new URL(FALLBACK, origin).href;
  if (typeof url !== "string" || url.trim() === "") return fallback;
  try {
    const target = new URL(url, origin);
    return target.origin === origin ? target.href : fallback;
  } catch {
    return fallback;
  }
}

type WindowLike = {
  url: string;
  focus(): Promise<unknown>;
  navigate?(url: string): Promise<unknown>;
};

type ClientsLike = {
  matchAll(options: { type: "window"; includeUncontrolled: boolean }): Promise<readonly WindowLike[]>;
  openWindow(url: string): Promise<unknown>;
};

/**
 * Brings a Sukoon window to the front on the right page: one already showing
 * it, else any other open Sukoon window, else a new window.
 */
export async function openNotificationTarget(
  clients: ClientsLike,
  origin: string,
  url: unknown,
) {
  const target = notificationTarget(url, origin);
  const windows = (await clients.matchAll({ type: "window", includeUncontrolled: true })).filter(
    (w) => {
      try {
        return new URL(w.url).origin === origin;
      } catch {
        return false;
      }
    },
  );
  const ordered = [...windows.filter((w) => w.url === target), ...windows.filter((w) => w.url !== target)];

  for (const w of ordered) {
    try {
      await w.focus();
      if (w.url !== target) {
        if (typeof w.navigate !== "function") continue;
        await w.navigate(target);
      }
      return target;
    } catch {
      // This window can't be focused or moved; try the next, then a new one.
    }
  }
  await clients.openWindow(target);
  return target;
}
