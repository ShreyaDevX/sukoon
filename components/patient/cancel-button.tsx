"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelAppointment } from "@/app/actions/appointments";

/** Cancel, with one step to confirm so it can't happen by accident. */
export function CancelButton({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "confirm" | "saving" | "error">("idle");

  async function cancel() {
    setState("saving");
    try {
      const result = await cancelAppointment(id);
      setState(result === "error" ? "error" : "idle");
    } catch {
      setState("error");
    }
    router.refresh();
  }

  if (state === "confirm" || state === "saving") {
    return (
      <span className="flex items-center gap-3 text-sm">
        <button
          type="button"
          onClick={cancel}
          disabled={state === "saving"}
          className="min-h-11 font-medium text-primary underline disabled:opacity-60"
        >
          {state === "saving" ? "Cancelling…" : "Yes, cancel it"}
        </button>
        <button
          type="button"
          onClick={() => setState("idle")}
          disabled={state === "saving"}
          className="min-h-11 text-muted underline"
        >
          Keep it
        </button>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        onClick={() => setState("confirm")}
        className="min-h-11 text-sm font-medium text-primary underline"
      >
        Cancel
      </button>
      {state === "error" && <span className="text-sm">Couldn&apos;t cancel. Please try again.</span>}
    </span>
  );
}
