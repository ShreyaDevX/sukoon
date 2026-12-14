import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Log out, then load the welcome page. A route with a plain form post, not a
 * server action, so the browser does a full page load and nothing from the
 * signed-in pages stays in memory.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  // "local": only this browser. The default would also sign out every other
  // device, including other visitors sharing a demo account.
  await supabase.auth.signOut({ scope: "local" });

  // Make sure no session cookie survives, even if Supabase was unreachable.
  const cookieStore = await cookies();
  for (const { name } of cookieStore.getAll()) {
    if (name.startsWith("sb-") && name.includes("-auth-token")) {
      cookieStore.delete(name);
    }
  }

  // 303 turns the POST into a GET of the welcome page.
  return NextResponse.redirect(new URL("/", request.url), 303);
}
