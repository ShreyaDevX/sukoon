import { fetchAll, runReminder, type Candidate } from "@/lib/reminders";

const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

/** POST: remind patients with a questionnaire left waiting for 2 days or more. */
export async function POST(request: Request) {
  return runReminder(
    request,
    "questionnaires",
    {
      body: "Your psychiatrist asked you to fill in a short questionnaire",
      url: "/patient",
    },
    async (admin) => {
      const cutoff = new Date(Date.now() - TWO_DAYS).toISOString();
      const rows = await fetchAll<{ id: string; patient_id: string; assigned_at: string }>(
        (from, to) =>
          admin
            .from("questionnaires")
            .select("id, patient_id, assigned_at")
            .is("completed_at", null)
            .lte("assigned_at", cutoff)
            .order("assigned_at")
            .order("id")
            .range(from, to),
      );
      // One reminder per patient. With a single waiting questionnaire it opens
      // that one; with several, the home page, which lists them all.
      const waiting = new Map<string, { first: string; count: number }>();
      for (const r of rows) {
        const seen = waiting.get(r.patient_id);
        if (seen) seen.count++;
        else waiting.set(r.patient_id, { first: r.id, count: 1 });
      }
      return [...waiting].map(
        ([userId, { first, count }]): Candidate => ({
          userId,
          url: count === 1 ? `/patient/questionnaires/${first}` : "/patient",
        }),
      );
    },
  );
}
