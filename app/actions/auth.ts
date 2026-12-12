"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, isRole } from "@/lib/roles";
import { DEMO_LOGIN_EMAIL } from "@/lib/demo";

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

/**
 * One-click login for the fake demo accounts (created by `npm run seed`).
 * The client only picks a role; the email and password stay on the server.
 */
export async function demoLogin(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const role = formData.get("role");
  const password = process.env.DEMO_PASSWORD;
  if (!isRole(role) || !password) {
    return { error: "The demo isn't set up yet. Please log in instead." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: DEMO_LOGIN_EMAIL[role],
    password,
  });
  if (error) {
    return { error: "The demo isn't available right now. Please log in instead." };
  }

  redirect(homeFor(role));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
