"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, isRole } from "@/lib/roles";

export type FormState = {
  error?: string;
  message?: string;
  email?: string;
  fullName?: string;
} | null;

export async function login(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Please enter your email and password.", email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    return {
      error: "That email and password don't match. Please try again.",
      email,
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!isRole(profile?.role)) {
    await supabase.auth.signOut();
    return {
      error: "We couldn't find your profile. Please contact support.",
      email,
    };
  }

  redirect(homeFor(profile.role));
}

export async function signup(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!fullName || !email) {
    return { error: "Please enter your name and email.", email, fullName };
  }
  if (password.length < 8) {
    return {
      error: "Please choose a password of at least 8 characters.",
      email,
      fullName,
    };
  }

  const supabase = await createClient();
  // No role is sent on purpose: the database trigger defaults it to 'patient'.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) return { error: error.message, email, fullName };

  // With email confirmation on, there's no session until they confirm.
  if (!data.session) {
    return {
      message: "Almost there. Check your email to confirm your account, then log in.",
    };
  }

  redirect("/patient");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
