import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { isPushEndpoint, safeAppPath } from "@/lib/push-utils";
import { createAdminClient } from "@/lib/supabase/admin";

export type PushPayload = { title: string; body: string; url: string };

export type PushResult = {
  /** False when the VAPID settings are missing, so nothing could be sent. */
  configured: boolean;
  /** Subscriptions the user had. */
  total: number;
  sent: number;
  /** Expired (the push service said 404 or 410) and deleted. */
  removed: number;
  failed: number;
};

let configured: boolean | null = null;

function configure() {
  if (configured !== null) return configured;
  const subject = process.env.VAPID_SUBJECT;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!subject || !publicKey || !privateKey) return (configured = false);
  try {
    setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  } catch {
    // A malformed key or subject. Never print the values.
    configured = false;
  }
  return configured;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * Sends a notification to every device a user has turned reminders on for.
 * Server only. The id must come from a verified session or trusted server
 * code, never from a request. Keep the text generic: it can show on a locked
 * screen.
 */
export async function sendPush(userId: string, payload: PushPayload): Promise<PushResult> {
  const result: PushResult = { configured: true, total: 0, sent: 0, removed: 0, failed: 0 };
  if (!configure()) return { ...result, configured: false };

  const admin = createAdminClient();
  const { data: subscriptions, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) return { ...result, failed: 1 };
  result.total = subscriptions.length;

  const message = JSON.stringify({
    title: clip(payload.title, 100),
    body: clip(payload.body, 300),
    url: safeAppPath(payload.url),
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      if (!isPushEndpoint(sub.endpoint)) {
        result.failed++;
        return;
      }
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          message,
          { TTL: 60 * 60, timeout: 10_000 },
        );
        result.sent++;
        await admin
          .from("push_subscriptions")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", sub.id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // The browser has unsubscribed or the subscription expired.
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
          result.removed++;
        } else {
          result.failed++;
          console.error(`Push to one device failed (status ${status ?? "none"}).`);
        }
      }
    }),
  );
  return result;
}
