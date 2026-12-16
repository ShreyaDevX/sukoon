import { dayInAppTz } from "@/lib/dates";
import { buildPrescriptionPdf } from "@/lib/prescription-pdf";
import { readMedicines } from "@/lib/prescriptions";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

/**
 * The prescription as a PDF, built here on the server. The database decides
 * who may read it (RLS: the patient it is for, or their linked psychiatrist),
 * so anyone else gets the same "not found" as for an id that doesn't exist.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/prescriptions/[id]/pdf">,
) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims.sub) {
    return new Response("Please sign in.", {
      status: 401,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!UUID.test(id)) return notFound();

  const { data: rx } = await supabase
    .from("prescriptions")
    .select("id, patient_id, psychiatrist_id, issued_at, medicines, advice, follow_up_date")
    .eq("id", id)
    .maybeSingle();
  if (!rx) return notFound();

  // A patient can read their own profile and their linked psychiatrist's; a
  // psychiatrist can read their own and their linked patients'.
  const { data: people } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", [rx.patient_id, rx.psychiatrist_id]);
  const nameOf = (personId: string, fallback: string) =>
    people?.find((p) => p.id === personId)?.full_name || fallback;

  const bytes = await buildPrescriptionPdf({
    psychiatrist: nameOf(rx.psychiatrist_id, "Your psychiatrist"),
    patient: nameOf(rx.patient_id, "Patient"),
    issuedAt: rx.issued_at,
    medicines: readMedicines(rx.medicines),
    advice: rx.advice,
    followUpDate: rx.follow_up_date,
  });

  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="prescription-${dayInAppTz(rx.issued_at)}.pdf"`,
      // Personal health information: never kept by a shared cache or the browser.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
