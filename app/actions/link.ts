"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LinkState = { error?: string; code?: string } | null;

const MESSAGES: Record<string, string> = {
  invalid: "We couldn't find that code. Please check it with your psychiatrist.",
  too_many: "That's a few tries. Please wait an hour and try again.",
};

/** The database function does the checking and creates the link. */
export async function connectWithCode(
  _prev: LinkState,
  formData: FormData,
): Promise<LinkState> {
  await requireRole("patient");
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Please enter your code." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("redeem_invite_code", {
    p_code: code,
  });

  if (!error && (data === "linked" || data === "already_linked")) {
    revalidatePath("/patient");
    return null;
  }
  return {
    error: MESSAGES[data] ?? "We couldn't connect you just now. Please try again.",
    code,
  };
}
