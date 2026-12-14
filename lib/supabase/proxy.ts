import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { homeFor, isRole } from "@/lib/roles";

const AREAS = { "/patient": "patient", "/doctor": "psychiatrist" } as const;
const AUTH_PAGES = ["/login", "/signup"];

function areaOf(path: string) {
  for (const prefix of Object.keys(AREAS) as (keyof typeof AREAS)[]) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return prefix;
  }
  return null;
}

/**
 * Refreshes the Supabase auth session, then guards the role areas:
 * - not logged in  -> /login
 * - wrong role     -> that user's own area
 * - logged in on /login or /signup -> own area
 * Refreshed cookies are carried onto any redirect.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getClaims() checks the token's signature (locally, with the project's
  // public key) and refreshes an expired session; getSession() alone would
  // trust the cookie. Don't run code between createServerClient and this call.
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;

  const path = request.nextUrl.pathname;
  const area = areaOf(path);
  const isAuthPage = AUTH_PAGES.includes(path);

  function redirectTo(target: string) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (!userId) {
    return area ? redirectTo("/login") : response;
  }

  if (!area && !isAuthPage) return response;

  // RLS lets users read their own profile row, so this returns just their role.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  const role = isRole(profile?.role) ? profile.role : null;

  // Signed in but no usable profile: send protected pages to /login, and let
  // the auth pages render so there's no redirect loop.
  if (!role) return area ? redirectTo("/login") : response;

  if (isAuthPage) return redirectTo(homeFor(role));
  if (AREAS[area!] !== role) return redirectTo(homeFor(role));

  return response;
}
