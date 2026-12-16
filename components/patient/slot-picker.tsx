"use client";

import { useActionState, useState } from "react";
import { bookAppointment } from "@/app/actions/appointments";

export type SlotGroup = {
  day: string; // "Thu 17 Dec"
  slots: { startsAt: string; label: string }[]; // label "11:00 am"
};

/** Pick one open time, add an optional note, book it. */
export function SlotPicker({ groups }: { groups: SlotGroup[] }) {
  const [state, formAction, pending] = useActionState(bookAppointment, null);
  const [picked, setPicked] = useState("");

  // After a booking the slot list changes, so forget a pick that is gone.
  const stillOpen = groups.some((g) => g.slots.some((s) => s.startsAt === picked));
  const chosen = stillOpen ? picked : "";

  if (groups.length === 0) {
    return (
      <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
        There are no open times in the next two weeks. Please check back soon.
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="startsAt" value={chosen} />
      {groups.map((g) => (
        <fieldset key={g.day}>
          <legend className="mb-2 text-sm font-semibold">{g.day}</legend>
          <div className="flex flex-wrap gap-2">
            {g.slots.map((s) => {
              const on = s.startsAt === chosen;
              return (
                <button
                  key={s.startsAt}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(s.startsAt)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-medium transition-colors ${
                    on
                      ? "border-primary bg-primary text-on-primary"
                      : "border-primary/40 text-primary hover:bg-primary/10"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">Anything you&apos;d like your psychiatrist to know? (optional)</span>
        <textarea
          name="note"
          maxLength={500}
          rows={2}
          className="rounded-xl border border-primary/30 bg-background px-3 py-2 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
      </label>

      <button
        type="submit"
        disabled={pending || !chosen}
        className="h-12 rounded-full bg-primary px-6 font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Booking…" : chosen ? "Book this time" : "Pick a time"}
      </button>
      <p aria-live="polite" className="text-sm empty:hidden">
        {state?.message}
      </p>
    </form>
  );
}
