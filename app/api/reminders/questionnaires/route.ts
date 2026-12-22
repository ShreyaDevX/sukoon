import { fetchAll, runReminder } from "@/lib/reminders";
import { PUSH_LINKS } from "@/lib/push-links";

const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

/** POST: remind patients with a questionnaire left waiting for 2 days or more. */
export async function POST(request: Request) {
  return runReminder(
    request,
    "questionnaires",
    {
      body: "Your psychiatrist asked you to fill in a short questionnaire",
      // The waiting questionnaires are listed on the patient home page. A link
      // to one questionnaire could point at one that has since been completed.
      url: PUSH_LINKS.questionnaires,
    },
    async (admin) => {
      const cutoff = new Date(Date.now() - TWO_DAYS).toISOString();
      const rows = await fetchAll<{ id: string; patient_id: string }>((from, to) =>
        admin
          .from("questionnaires")
          .select("id, patient_id")
          .is("completed_at", null)
          .lte("assigned_at", cutoff)
          .order("id")
          .range(from, to),
      );
      // One reminder per patient, however many are waiting.
      return [...new Set(rows.map((r) => r.patient_id))].map((userId) => ({ userId }));
    },
  );
}
