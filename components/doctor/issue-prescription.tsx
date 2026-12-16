"use client";

import { useActionState, useState } from "react";
import { issuePrescription, type PrescriptionState } from "@/app/actions/prescriptions";
import { describeTiming, type Medication } from "@/lib/medications";

const input =
  "h-11 w-full rounded-xl border border-primary/30 bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";
const primary =
  "h-11 rounded-full bg-primary px-5 text-sm font-medium text-on-primary hover:opacity-90 disabled:opacity-60";

/** "Issue prescription": shows what will be copied, then asks for advice and a follow-up. */
export function IssuePrescription({
  patientId,
  active,
  today,
}: {
  patientId: string;
  active: Medication[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [issued, setIssued] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: PrescriptionState, formData: FormData) => {
      const result = await issuePrescription(patientId, prev, formData);
      if (result?.ok) {
        setOpen(false);
        setIssued(true);
      }
      return result;
    },
    null,
  );

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={active.length === 0}
          onClick={() => {
            setIssued(false);
            setOpen(true);
          }}
          className="h-11 rounded-full border border-primary px-5 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
        >
          Issue prescription
        </button>
        {active.length === 0 && (
          <span className="text-sm text-muted">Prescribe a medicine first.</span>
        )}
        {issued && <span className="text-sm">✓ Prescription issued. Download it below.</span>}
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-2xl bg-primary/5 p-4">
      <h3 className="font-semibold">Issue prescription</h3>
      <div>
        <p className="text-xs text-muted">
          These active medicines will be copied as they are now:
        </p>
        <ul className="mt-1 text-sm">
          {active.map((m) => (
            <li key={m.id}>
              <span className="font-semibold">{m.name}</span> {m.dose}
              <span className="text-muted">
                {" "}
                · {[m.frequency, describeTiming(m.timing).toLowerCase(), m.instructions]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <label className="flex flex-col gap-1 text-xs text-muted">
        Advice (optional)
        <textarea
          name="advice"
          rows={3}
          maxLength={2000}
          className="rounded-xl border border-primary/30 bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
      </label>
      <label className="flex max-w-xs flex-col gap-1 text-xs text-muted">
        Follow-up date (optional)
        <input name="followUp" type="date" min={today} className={input} />
      </label>
      <p aria-live="polite" className="text-sm empty:hidden">
        {state && !state.ok ? state.message : ""}
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Saving…" : "Issue prescription"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-11 rounded-full border border-primary px-5 text-sm font-medium text-primary hover:bg-primary/10"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
