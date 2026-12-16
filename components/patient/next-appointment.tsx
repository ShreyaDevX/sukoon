import Link from "next/link";
import { formatDateTime, nowIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** Home-screen card: the next appointment, or the way to book one. */
export async function NextAppointment() {
  const supabase = await createClient();
  // RLS shows a patient only their own appointments.
  const { data } = await supabase
    .from("appointments")
    .select("starts_at")
    .eq("status", "booked")
    .gt("starts_at", nowIso())
    .order("starts_at")
    .limit(1)
    .maybeSingle();

  return (
    <Link
      href="/patient/appointments"
      className="flex w-full flex-col gap-1 rounded-3xl bg-primary/10 px-6 py-5 text-left transition-colors hover:bg-primary/15"
    >
      <span className="text-sm text-muted">Next appointment</span>
      <span className="text-lg font-semibold">
        {data ? formatDateTime(data.starts_at) : "None booked"}
      </span>
      <span className="text-sm font-medium text-primary underline">
        {data ? "View or change" : "Book a time"}
      </span>
    </Link>
  );
}
