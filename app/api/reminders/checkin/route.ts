import { fetchAll, runReminder } from "@/lib/reminders";
import { todayInAppTz } from "@/lib/dates";
import { PUSH_LINKS } from "@/lib/push-links";

/** POST: remind patients who haven't done today's check-in (India time). */
export async function POST(request: Request) {
  return runReminder(
    request,
    "checkin",
    { body: "Time for your daily check-in 🌿", url: PUSH_LINKS.checkin },
    async (admin) => {
      const today = todayInAppTz();
      const [patients, done] = await Promise.all([
        fetchAll<{ id: string }>((from, to) =>
          admin.from("profiles").select("id").eq("role", "patient").order("id").range(from, to),
        ),
        fetchAll<{ patient_id: string }>((from, to) =>
          admin
            .from("daily_checkins")
            .select("patient_id")
            .eq("checkin_date", today)
            .order("id")
            .range(from, to),
        ),
      ]);
      const checkedIn = new Set(done.map((r) => r.patient_id));
      return patients.filter((p) => !checkedIn.has(p.id)).map((p) => ({ userId: p.id }));
    },
  );
}
