import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfig, sessionCookie } from "./lib/supabase/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = authConfig();

  if (config) {
    const client = createServerClient(config.url, config.key, {
      cookieOptions: sessionCookie,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);

          const refreshed = NextResponse.next({ request });
          for (const cookie of response.cookies.getAll()) refreshed.cookies.set(cookie);
          for (const { name, value, options } of cookiesToSet) {
            refreshed.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            refreshed.headers.set(name, value);
          }
          response = refreshed;
        },
      },
    });

    await client.auth.getClaims();
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/", "/sign-in", "/inbox", "/today", "/tasks", "/projects/:path*", "/notes/:path*", "/search", "/archive", "/portability", "/portability/:path*"],
};
