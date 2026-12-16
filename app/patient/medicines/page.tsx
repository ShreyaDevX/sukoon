import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CrisisLine } from "@/components/crisis-line";
import { PrescriptionList } from "@/components/prescription-list";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { TIMINGS, type Medication } from "@/lib/medications";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Medicines · Sukoon" };

const WHEN = { morning: "in the morning", afternoon: "in the afternoon", night: "at night" } as const;
const GROUPS = [...TIMINGS, "any"] as const;
const TITLE: Record<(typeof GROUPS)[number], string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  night: "Night",
  any: "Any time",
};

export default function MedicinesPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <MedicinesContent />
    </Suspense>
  );
}

async function MedicinesContent() {
  await requireRole("patient");
  // RLS returns only the signed-in patient's own medicines.
  const supabase = await createClient();
  const [{ data, error }, prescriptions] = await Promise.all([
    supabase
      .from("medications")
      .select("id, name, dose, frequency, timing, instructions, start_date, end_date, status, stop_reason")
      .order("name"),
    supabase
      .from("prescriptions")
      .select("id, issued_at, follow_up_date, medicines")
      .order("issued_at", { ascending: false }),
  ]);

  const rows: Medication[] = data ?? [];
  const active = rows.filter((m) => m.status === "active");
  const past = rows
    .filter((m) => m.status === "stopped")
    .sort((a, b) => (b.end_date ?? "").localeCompare(a.end_date ?? ""));

  // A medicine taken at two times appears under both.
  const groups = GROUPS.map((g) => ({
    key: g,
    items: active.filter((m) =>
      g === "any"
        ? !TIMINGS.some((t) => m.timing.includes(t))
        : m.timing.includes(g),
    ),
  })).filter((g) => g.items.length > 0);

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 px-6 py-8">
      <div className="space-y-2">
        <Link href="/patient" className="text-sm text-muted underline">
          ← Back
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight text-primary">
          Your medicines
        </h1>
        <p className="text-muted">Only your psychiatrist can change your medicines.</p>
      </div>

      {error ? (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Your medicines couldn&apos;t be loaded. Please try again in a moment.
        </p>
      ) : active.length === 0 && past.length === 0 ? (
        <p className="rounded-2xl bg-primary/10 px-4 py-4">
          No medicines yet. Your psychiatrist will add them here.
        </p>
      ) : (
        <>
          {active.length === 0 && (
            <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
              You have no active medicines right now.
            </p>
          )}
          {groups.map((g) => (
            <section key={g.key} className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">{TITLE[g.key]}</h2>
              <ul className="flex flex-col gap-3">
                {g.items.map((m) => {
                  const also = TIMINGS.filter((t) => t !== g.key && m.timing.includes(t));
                  return (
                    <li key={m.id} className="rounded-2xl bg-primary/10 px-4 py-3">
                      <p className="font-semibold">
                        {m.name} <span className="font-normal">{m.dose}</span>
                      </p>
                      <p className="text-sm">
                        {[m.frequency, m.instructions].filter(Boolean).join(" · ")}
                      </p>
                      {also.length > 0 && (
                        <p className="text-sm">Also {also.map((t) => WHEN[t]).join(" and ")}</p>
                      )}
                      <p className="text-sm text-muted">Since {formatDay(m.start_date)}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {past.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary">
                Past medicines ({past.length})
              </summary>
              <ul className="text-sm">
                {past.map((m) => (
                  <li key={m.id} className="border-t border-primary/10 py-2">
                    <p>
                      <span className="font-semibold">{m.name}</span> {m.dose}
                    </p>
                    <p className="text-muted">
                      {formatDay(m.start_date)} to {m.end_date ? formatDay(m.end_date) : "?"}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Prescriptions</h2>
            {prescriptions.error ? (
              <p className="text-sm">Your prescriptions couldn&apos;t be loaded.</p>
            ) : (
              <PrescriptionList
                rows={prescriptions.data ?? []}
                emptyText="No prescriptions yet."
              />
            )}
          </section>
        </>
      )}

      <CrisisLine />
    </main>
  );
}
