import { ConnectCard } from "@/components/connect-card";
import { createClient } from "@/lib/supabase/server";

/** Who the patient is connected to, or the way to connect. */
export async function CareTeam() {
  const supabase = await createClient();
  // RLS shows a patient only the psychiatrists linked to them.
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "psychiatrist");

  // Don't invite someone to connect just because the lookup failed.
  if (error) return null;
  if (data.length === 0) return <ConnectCard />;

  return (
    <p className="w-full rounded-2xl bg-primary/10 px-4 py-3 text-sm">
      Your psychiatrist:{" "}
      <span className="font-semibold">
        {data.map((d) => d.full_name || "Your psychiatrist").join(", ")}
      </span>
    </p>
  );
}
