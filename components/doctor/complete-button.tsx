"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { completeAppointment } from "@/app/actions/appointments";

export function CompleteButton({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle");

  async function complete() {
    setState("saving");
    try {
      const result = await completeAppointment(id);
      setState(result === "error" ? "error" : "done");
    } catch {
      setState("error");
    }
    router.refresh();
  }

  if (state === "done") return <span className="text-sm font-medium">✓ Completed</span>;
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={complete}
        disabled={state === "saving"}
        className="min-h-11 rounded-full border border-primary px-5 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-60"
      >
        {state === "saving" ? "Saving…" : "Mark completed"}
      </button>
      {state === "error" && <span className="text-sm">Couldn&apos;t save. Please try again.</span>}
    </span>
  );
}
