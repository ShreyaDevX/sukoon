"use client";

import { useEffect, useRef, useState } from "react";
import {
  hasSubscription,
  removeSubscription,
  saveSubscription,
  sendTestNotification,
  type TestResult,
} from "@/app/actions/push";

type Status =
  | "checking"
  | "on"
  | "off"
  | "blocked"
  | "needs-home-screen"
  | "unsupported"
  | "unconfigured";

const IPHONE_MESSAGE =
  "To get reminders on iPhone, add Sukoon to your Home Screen and open it from there.";

const TEST_MESSAGE: Record<TestResult, string> = {
  sent: "Sent. It should appear in a few seconds.",
  none: "No device is signed up yet. Turn on reminders first.",
  expired: "This device's reminders had expired. Please turn them off and on again.",
  wait: "Please wait a few seconds before sending another.",
  not_configured: "Reminders aren't set up on the server yet.",
  failed: "We couldn't send it just now. Please try again.",
};

const button =
  "min-h-12 rounded-full px-6 text-sm font-medium transition-opacity disabled:opacity-60";
const primary = `${button} bg-primary text-on-primary hover:opacity-90`;
const secondary = `${button} border border-primary text-primary hover:bg-primary/10`;

/** The key is sent as URL-safe base64; the browser wants raw bytes. */
function keyToBytes(base64Url: string) {
  const padded = base64Url.padEnd(base64Url.length + ((4 - (base64Url.length % 4)) % 4), "=");
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Gives up waiting on the browser's push service after a while (a first-ever subscription can take 30 seconds or more). */
function withTimeout<T>(promise: Promise<T>, ms: number) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms),
    ),
  ]);
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone and iPad (iPadOS reports itself as a Mac, but has a touch screen). */
function isIosDevice() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac/.test(ua)
            ? "Mac"
            : "device";
  if (isIosDevice() && isStandalone()) return `Home Screen app on ${os}`;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${browser} on ${os}`;
}

/** Turns reminders on and off for this device. Subscribing happens on a tap only. */
export function ReminderSettings({ publicKey }: { publicKey: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const registration = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    let cancelled = false;
    const set = (next: Status) => {
      if (!cancelled) setStatus(next);
    };

    async function check() {
      // Let the first render finish before reading browser details.
      await Promise.resolve();
      if (!publicKey) return set("unconfigured");
      // Safari on iPhone only offers push to an installed Home Screen app.
      if (isIosDevice() && !isStandalone()) return set("needs-home-screen");
      if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
        return set("unsupported");
      }
      // The service worker isn't running in the development build.
      const ready = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);
      if (!ready) return set("unsupported");
      registration.current = ready;
      if (Notification.permission === "denied") return set("blocked");

      const existing = await ready.pushManager.getSubscription();
      if (!existing) return set("off");
      // On only if the server also has it; if not, quietly save it again.
      if (await hasSubscription(existing.endpoint)) return set("on");
      const json = existing.toJSON();
      const saved =
        json.endpoint && json.keys?.p256dh && json.keys.auth
          ? await saveSubscription(
              { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } },
              deviceLabel(),
            )
          : "invalid";
      set(saved === "saved" ? "on" : "off");
    }

    check().catch(() => set("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  async function enable() {
    setBusy(true);
    setMessage("");
    try {
      // First thing on the tap: iPhone only allows the permission prompt here.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = registration.current ?? (await navigator.serviceWorker.ready);
      const subscription =
        (await reg.pushManager.getSubscription()) ??
        (await withTimeout(
          reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyToBytes(publicKey),
          }),
          45_000,
        ));
      const json = subscription.toJSON();
      const saved =
        json.endpoint && json.keys?.p256dh && json.keys.auth
          ? await saveSubscription(
              { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } },
              deviceLabel(),
            )
          : "invalid";
      if (saved !== "saved") {
        // Keep the browser and the server in step: no half-on state.
        await subscription.unsubscribe().catch(() => {});
        setMessage("We couldn't turn reminders on. Please try again.");
        setStatus("off");
        return;
      }
      setStatus("on");
    } catch (e) {
      setMessage(
        e instanceof Error && e.message === "timeout"
          ? "This is taking longer than expected. Please check your connection and try again in a moment."
          : "We couldn't turn reminders on. Please try again.",
      );
      setStatus("off");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMessage("");
    try {
      const reg = registration.current ?? (await navigator.serviceWorker.ready);
      const subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        const removed = await removeSubscription(subscription.endpoint);
        if (removed !== "ok") {
          setMessage("We couldn't turn reminders off. Please try again.");
          return;
        }
        await subscription.unsubscribe();
      }
      setStatus("off");
    } catch {
      setMessage("We couldn't turn reminders off. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMessage("");
    try {
      setMessage(TEST_MESSAGE[await sendTestNotification()]);
    } catch {
      setMessage(TEST_MESSAGE.failed);
    } finally {
      setBusy(false);
    }
  }

  const note = (text: string) => <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">{text}</p>;

  return (
    <div className="flex flex-col gap-3">
      {status === "checking" && <p className="text-sm text-muted">Checking…</p>}
      {status === "unconfigured" && note("Reminders aren't set up yet.")}
      {status === "needs-home-screen" && note(IPHONE_MESSAGE)}
      {status === "unsupported" && note("Reminders aren't available in this browser or version of the app.")}
      {status === "blocked" &&
        note("Notifications are blocked for Sukoon. You can allow them in your browser or phone settings, then come back here.")}

      {(status === "on" || status === "off") && (
        <>
          <p className="rounded-2xl bg-primary/10 px-4 py-3">
            Reminders are <strong>{status === "on" ? "on" : "off"}</strong> for this device.
          </p>
          {status === "off" ? (
            <button type="button" onClick={enable} disabled={busy} className={primary}>
              {busy ? "Turning on…" : "Enable reminders"}
            </button>
          ) : (
            <>
              <button type="button" onClick={test} disabled={busy} className={primary}>
                Send me a test notification
              </button>
              <button type="button" onClick={disable} disabled={busy} className={secondary}>
                Turn off reminders
              </button>
            </>
          )}
        </>
      )}

      <p aria-live="polite" className="text-sm empty:hidden">
        {message}
      </p>
    </div>
  );
}
