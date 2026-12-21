import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { sendPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";

// Shared by the scheduled reminder routes under /api/reminders. They run with
// no signed-in user (a scheduler such as n8n calls them), so they use the
// service role key and are guarded by CRON_SECRET instead.
//
// Notification text must stay generic. Never put scores, medicines,
// diagnoses or questionnaire names in it: it can show on a locked screen.

export type Admin = ReturnType<typeof createAdminClient>;

/** One patient who should get this reminder. */
export type Candidate = {
  userId: string;
  /** What to say, when it depends on the patient (the default is the route's own text). */
  body?: string;
  /** The page it opens. Defaults to the route's own. */
  url?: string;
};

export type ReminderKind = "checkin" | "appointments" | "questionnaires";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Compares secrets without leaking, through timing, how much of one matched. */
function sameSecret(given: string, expected: string) {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Null when the request carries "Authorization: Bearer <CRON_SECRET>". */
export function rejectUnlessAuthorized(request: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    // Never fall open. The caller just sees 401; the log says why.
    console.error("CRON_SECRET is not set, so every reminder request is refused.");
    return json({ error: "Unauthorized" }, 401);
  }
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(header);
  if (!match || !sameSecret(match[1], secret)) {
    return json({ error: "Unauthorized" }, 401);
  }
  return null;
}

/** Reads every row of a query, a page at a time (the API returns at most 1000 per request). */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const size = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error("A reminder query failed.");
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

/** Names for a list of user ids, used only in the dry-run answer. */
async function namesOf(admin: Admin, ids: string[]) {
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin
      .from("profiles")
      .select("id, full_name")
      .in("id", ids.slice(i, i + 200));
    for (const row of data ?? []) names.set(row.id, row.full_name ?? "");
  }
  return names;
}

/**
 * The whole job for one route: check the secret, find who is due a reminder,
 * and notify the ones with a push subscription (or, with ?dryRun=true, only
 * say who would be notified). Replies with how many were sent and skipped.
 */
export async function runReminder(
  request: Request,
  kind: ReminderKind,
  reminder: { body: string; url: string },
  find: (admin: Admin) => Promise<Candidate[]>,
): Promise<Response> {
  const denied = rejectUnlessAuthorized(request);
  if (denied) return denied;

  const dryRun = new URL(request.url).searchParams.get("dryRun") === "true";
  const admin = createAdminClient();

  try {
    const due = await find(admin);

    const withDevice = new Set(
      (
        await fetchAll<{ user_id: string }>((from, to) =>
          admin.from("push_subscriptions").select("user_id").range(from, to),
        )
      ).map((r) => r.user_id),
    );
    const notifiable = due.filter((c) => withDevice.has(c.userId));
    const noSubscription = due.length - notifiable.length;

    if (dryRun) {
      const names = await namesOf(admin, notifiable.map((c) => c.userId));
      return json({
        ok: true,
        reminder: kind,
        dryRun: true,
        wouldSend: notifiable.length,
        skipped: noSubscription,
        skippedReasons: { noSubscription },
        recipients: notifiable.map((c) => ({
          userId: c.userId,
          name: names.get(c.userId) || null,
        })),
      });
    }

    let sent = 0;
    let failed = 0;
    let gone = 0;
    // A few at a time, so a large list doesn't open hundreds of connections at once.
    for (let i = 0; i < notifiable.length; i += 10) {
      const results = await Promise.all(
        notifiable.slice(i, i + 10).map((c) =>
          sendPush(c.userId, {
            title: "Sukoon",
            body: c.body ?? reminder.body,
            url: c.url ?? reminder.url,
          }),
        ),
      );
      for (const result of results) {
        if (!result.configured) {
          return json({ ok: false, reminder: kind, error: "Push isn't configured on the server." }, 500);
        }
        if (result.sent > 0) sent++;
        // No device left: none stored, or the push service said it had expired
        // (sendPush has already deleted those).
        else if (result.total === 0 || (result.removed > 0 && result.failed === 0)) gone++;
        else failed++;
      }
    }

    // Counts only: no names or ids in the log.
    console.log(`Reminder ${kind}: ${sent} sent, ${noSubscription + gone + failed} skipped.`);
    return json({
      ok: true,
      reminder: kind,
      dryRun: false,
      sent,
      skipped: noSubscription + gone + failed,
      skippedReasons: { noSubscription: noSubscription + gone, sendFailed: failed },
    });
  } catch {
    console.error(`Reminder ${kind} failed.`);
    return json({ ok: false, reminder: kind, error: "The reminder job failed." }, 500);
  }
}
