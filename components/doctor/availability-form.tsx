"use client";

import { useActionState } from "react";
import { addAvailability } from "@/app/actions/availability";
import { SLOT_OPTIONS } from "@/lib/appointments";

const field =
  "h-11 rounded-xl border border-primary/30 bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";

/** Adds one window to one weekday. */
export function AvailabilityForm({ weekday }: { weekday: number }) {
  const [state, formAction, pending] = useActionState(addAvailability, null);

  return (
    <form action={formAction} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="weekday" value={weekday} />
      <label className="flex flex-col gap-1 text-xs text-muted">
        From
        <input name="start" type="time" step={300} required defaultValue="10:00" className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted">
        To
        <input name="end" type="time" step={300} required defaultValue="13:00" className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted">
        Slot
        <select name="slotMinutes" defaultValue={30} className={field}>
          {SLOT_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-full bg-primary px-5 text-sm font-medium text-on-primary hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Adding…" : "Add"}
      </button>
      <p aria-live="polite" className="w-full text-sm text-muted empty:hidden">
        {state?.message}
      </p>
    </form>
  );
}
