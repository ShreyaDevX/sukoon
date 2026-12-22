import { fetchAll, runReminder, type Candidate } from "@/lib/reminders";
import { addDays, formatTime, startOfDay, todayInAppTz } from "@/lib/dates";
import { PUSH_LINKS } from "@/lib/push-links";

/** POST: remind patients who have a booked appointment tomorrow (India time). */
export async function POST(request: Request) {
  return runReminder(
    request,
    "appointments",
    { body: "You have an appointment tomorrow", url: PUSH_LINKS.appointments },
    async (admin) => {
      const tomorrow = addDays(todayInAppTz(), 1);
      const rows = await fetchAll<{ patient_id: string; starts_at: string }>((from, to) =>
        admin
          .from("appointments")
          .select("patient_id, starts_at")
          .eq("status", "booked")
          .gte("starts_at", startOfDay(tomorrow))
          .lt("starts_at", startOfDay(addDays(tomorrow, 1)))
          .order("starts_at")
          .range(from, to),
      );
      // One reminder per patient, naming their earliest appointment's time.
      const earliest = new Map<string, string>();
      for (const r of rows) if (!earliest.has(r.patient_id)) earliest.set(r.patient_id, r.starts_at);
      return [...earliest].map(
        ([userId, startsAt]): Candidate => ({
          userId,
          body: `You have an appointment tomorrow at ${formatTime(startsAt)}`,
        }),
      );
    },
  );
}
