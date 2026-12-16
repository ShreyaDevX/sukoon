import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { removeAvailability } from "@/app/actions/availability";
import { AvailabilityForm } from "@/components/doctor/availability-form";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { WEEK_ORDER, WEEKDAYS } from "@/lib/appointments";
import { formatClock } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Availability · Sukoon" };

export default function AvailabilityPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <AvailabilityContent />
    </Suspense>
  );
}

async function AvailabilityContent() {
  await requireRole("psychiatrist");
  const supabase = await createClient();
  // RLS returns only this psychiatrist's own windows.
  const { data, error } = await supabase
    .from("availability")
    .select("id, weekday, start_time, end_time, slot_minutes")
    .order("start_time");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-8">
      <div>
        <Link href="/doctor" className="text-sm text-muted underline">
          ← Dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-primary">
          Weekly availability
        </h1>
        <p className="text-muted">
          Patients can book slots in these windows for the next two weeks. All
          times are India time (IST).
        </p>
      </div>

      {error && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Your availability couldn&apos;t be loaded.
        </p>
      )}

      {WEEK_ORDER.map((weekday) => {
        const windows = (data ?? []).filter((w) => w.weekday === weekday);
        return (
          <section
            key={weekday}
            className="rounded-3xl border border-primary/20 p-5"
          >
            <h2 className="font-semibold">{WEEKDAYS[weekday]}</h2>
            {windows.length === 0 ? (
              <p className="text-sm text-muted">Not available.</p>
            ) : (
              <ul className="mt-1 text-sm">
                {windows.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-3 border-t border-primary/10 py-2"
                  >
                    <span>
                      {formatClock(w.start_time)} to {formatClock(w.end_time)}
                      <span className="text-muted">
                        {" "}
                        · {w.slot_minutes} min slots
                      </span>
                    </span>
                    <form action={removeAvailability.bind(null, w.id)}>
                      <button
                        type="submit"
                        className="min-h-11 font-medium text-primary underline"
                      >
                        Remove
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <AvailabilityForm weekday={weekday} />
          </section>
        );
      })}
    </main>
  );
}
