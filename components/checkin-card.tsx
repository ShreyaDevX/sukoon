import Link from "next/link";
import { todayInAppTz } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** Home-screen entry to the daily check-in, with today's status. */
export async function CheckinCard() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("daily_checkins")
    .select("id")
    .eq("checkin_date", todayInAppTz())
    .maybeSingle();
  const done = !!data;

  return (
    <div className="flex w-full flex-col gap-2">
      <Link
        href="/patient/check-in"
        className="flex h-14 items-center justify-center rounded-full bg-primary font-medium text-on-primary transition-opacity hover:opacity-90"
      >
        {done ? "Update today's check-in" : "Start today's check-in"}
      </Link>
      <p className="text-sm text-muted">
        {done ? "Today's check-in is saved. Thank you." : "It only takes a minute."}
      </p>
    </div>
  );
}
