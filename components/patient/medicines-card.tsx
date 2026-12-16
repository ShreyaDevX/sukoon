import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

/** Home-screen entry to the patient's medicines. */
export async function MedicinesCard() {
  const supabase = await createClient();
  // RLS limits this to the patient's own medicines.
  const { count, error } = await supabase
    .from("medications")
    .select("id", { count: "exact", head: true })
    .eq("status", "active");

  return (
    <Link
      href="/patient/medicines"
      className="flex w-full flex-col gap-1 rounded-3xl bg-primary/10 px-6 py-5 text-left transition-colors hover:bg-primary/15"
    >
      <span className="text-sm text-muted">My medicines</span>
      <span className="text-lg font-semibold">
        {error || !count
          ? "No medicines yet"
          : `${count} active ${count === 1 ? "medicine" : "medicines"}`}
      </span>
      <span className="text-sm font-medium text-primary underline">View</span>
    </Link>
  );
}
