import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CancelButton } from "@/components/patient/cancel-button";
import { SlotPicker, type SlotGroup } from "@/components/patient/slot-picker";
import { CrisisLine } from "@/components/crisis-line";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { formatDateTime, formatTime, formatWeekday, nowIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Appointments · Sukoon" };

export default function AppointmentsPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <AppointmentsContent />
    </Suspense>
  );
}

async function AppointmentsContent() {
  await requireRole("patient");
  const supabase = await createClient();

  // Open slots come from a database function (other patients' bookings stay
  // private). RLS limits appointments to the patient's own.
  const [slots, mine] = await Promise.all([
    supabase.rpc("open_slots"),
    supabase
      .from("appointments")
      .select("id, starts_at, note")
      .eq("status", "booked")
      .gt("starts_at", nowIso())
      .order("starts_at"),
  ]);

  const groups: SlotGroup[] = [];
  for (const s of slots.data ?? []) {
    const day = formatWeekday(s.starts_at);
    const last = groups.at(-1);
    const slot = { startsAt: s.starts_at, label: formatTime(s.starts_at) };
    if (last && last.day === day) last.slots.push(slot);
    else groups.push({ day, slots: [slot] });
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-6 py-8">
      <div className="space-y-2">
        <Link href="/patient" className="text-sm text-muted underline">
          ← Back
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight text-primary">Appointments</h1>
        <p className="text-muted">All times are India time (IST).</p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Your upcoming appointments</h2>
        {mine.error ? (
          <p className="text-sm">Your appointments couldn&apos;t be loaded.</p>
        ) : (mine.data ?? []).length === 0 ? (
          <p className="text-sm text-muted">Nothing booked yet.</p>
        ) : (
          <ul>
            {(mine.data ?? []).map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 border-t border-primary/10 py-2 first:border-t-0"
              >
                <span>
                  <span className="font-medium">{formatDateTime(a.starts_at)}</span>
                  {a.note && <span className="block text-sm text-muted">&ldquo;{a.note}&rdquo;</span>}
                </span>
                <CancelButton id={a.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Book a time</h2>
        {slots.error ? (
          <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
            Open times couldn&apos;t be loaded. Please try again in a moment.
          </p>
        ) : (
          // The key rebuilds the picker whenever the open times change.
          <SlotPicker key={groups.map((g) => g.slots.length + g.day).join("|")} groups={groups} />
        )}
      </section>

      <CrisisLine />
    </main>
  );
}
