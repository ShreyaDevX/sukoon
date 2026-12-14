import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, isRole, type Role } from "@/lib/roles";

/**
 * Page-level guard (the proxy is the first line, this is the second).
 * Returns the signed-in user's profile, or redirects away.
 */
export async function requireRole(expected: Role) {
  const supabase = await createClient();
  // Verified locally, so no trip to the auth server on every page.
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", userId)
    .maybeSingle();
  if (!profile || !isRole(profile.role)) redirect("/login");
  if (profile.role !== expected) redirect(homeFor(profile.role));

  return {
    userId,
    fullName: profile.full_name as string | null,
    role: profile.role,
  };
}
