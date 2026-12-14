"use client";

import { useActionState } from "react";
import { assignQuestionnaire } from "@/app/actions/assign";
import { QUESTIONNAIRES } from "@/lib/questionnaires";

export function AssignQuestionnaires({ patientId }: { patientId: string }) {
  const [state, formAction, pending] = useActionState(
    assignQuestionnaire.bind(null, patientId),
    null,
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {Object.entries(QUESTIONNAIRES).map(([type, q]) => (
          <button
            key={type}
            type="submit"
            name="type"
            value={type}
            disabled={pending}
            className="h-11 rounded-full bg-primary px-6 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            Assign {q.name}
          </button>
        ))}
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" name="repeat" className="size-4 accent-primary" />
          Repeat every 2 weeks
        </label>
      </div>
      <p aria-live="polite" className="text-sm text-muted empty:hidden">
        {pending ? "Assigning…" : state?.message}
      </p>
    </form>
  );
}
