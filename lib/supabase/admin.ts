import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * A client that bypasses Row Level Security, for trusted server code only
 * (sending pushes, cleaning up expired subscriptions). Never import it from a
 * client component, and never let it act on a user id that came from the
 * browser: take the id from the verified session.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
