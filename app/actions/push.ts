"use server";

import { requireRole } from "@/lib/auth";
import { sendPush } from "@/lib/push";
import { PUSH_LINKS } from "@/lib/push-links";
import { isPushEndpoint, isPushKey } from "@/lib/push-utils";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Every action here works on the signed-in patient only: the user id comes
// from the verified session, never from the request.

export type SubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export async function saveSubscription(
  subscription: SubscriptionInput,
  deviceLabel: string,
): Promise<"saved" | "invalid" | "error"> {
  const { userId } = await requireRole("patient");
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!isPushEndpoint(endpoint) || !isPushKey(p256dh) || !isPushKey(auth)) {
    return "invalid";
  }
  const label = String(deviceLabel ?? "").trim().slice(0, 100) || null;

  // Through the user's own client first, so Row Level Security applies.
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").insert({
    user_id: userId,
    endpoint,
    p256dh,
    auth,
    device_label: label,
  });
  if (!error) return "saved";
  if (error.code !== "23505") return "error";

  // This browser is already stored: for the same person (a repair) or for
  // someone who used this phone before. Only this device could send us its
  // endpoint and keys, so the subscription moves to whoever holds it now.
  const { error: moveError } = await createAdminClient()
    .from("push_subscriptions")
    .update({ user_id: userId, p256dh, auth, device_label: label, last_used_at: null })
    .eq("endpoint", endpoint);
  return moveError ? "error" : "saved";
}

export async function removeSubscription(endpoint: string): Promise<"ok" | "error"> {
  await requireRole("patient");
  const supabase = await createClient();
  // Row Level Security lets people delete only their own rows.
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", String(endpoint));
  return error ? "error" : "ok";
}

/** Whether the server still has this device's subscription for this person. */
export async function hasSubscription(endpoint: string): Promise<boolean> {
  await requireRole("patient");
  const supabase = await createClient();
  const { data } = await supabase
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", String(endpoint))
    .maybeSingle();
  return !!data;
}

export type TestResult = "sent" | "none" | "expired" | "wait" | "not_configured" | "failed";

/** Sends a test notification to the signed-in patient's own devices, and no one else's. */
export async function sendTestNotification(): Promise<TestResult> {
  const { userId } = await requireRole("patient");

  // One test every 10 seconds is plenty.
  const { data: recent } = await createAdminClient()
    .from("push_subscriptions")
    .select("last_used_at")
    .eq("user_id", userId)
    .gt("last_used_at", new Date(Date.now() - 10_000).toISOString())
    .limit(1);
  if (recent && recent.length > 0) return "wait";

  const result = await sendPush(userId, {
    title: "Sukoon",
    body: "Reminders are working. You can turn them off in Settings.",
    url: PUSH_LINKS.settings,
  });
  if (!result.configured) return "not_configured";
  if (result.total === 0) return "none";
  if (result.sent > 0) return "sent";
  if (result.removed > 0 && result.failed === 0) return "expired";
  return "failed";
}
