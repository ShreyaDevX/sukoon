import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets, PWA files, images, and /logout (it handles its own
    // session; a refresh here could re-set the cookies it is deleting).
    "/((?!_next/static|_next/image|serwist|sw\\.js|manifest|favicon\\.ico|logout$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
