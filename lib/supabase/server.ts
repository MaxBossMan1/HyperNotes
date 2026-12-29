import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { authConfig, sessionCookie } from "./config";

export async function serverAuth(writable = false) {
  const store = await cookies();
  const config = authConfig();
  if (!config) return null;
  const pendingCookies: Parameters<SetAllCookies>[0] = [];
  const client = createServerClient(config.url, config.key, {
    cookieOptions: sessionCookie,
    cookies: {
      getAll: () => store.getAll(),
      setAll(cookiesToSet) {
        // The proxy persists refreshes when Server Components cannot set cookies.
        if (writable) pendingCookies.push(...cookiesToSet);
      },
    },
  });

  return {
    client,
    ownerId: config.ownerId,
    commitCookies() {
      for (const { name, value, options } of pendingCookies) store.set(name, value, options);
    },
  };
}

export const getOwner = cache(async () => {
  const auth = await serverAuth();
  if (!auth) return null;

  const { data, error } = await auth.client.auth.getUser();
  return !error && data.user?.id === auth.ownerId ? data.user : null;
});

export async function requireOwner() {
  const owner = await getOwner();
  if (!owner) redirect("/sign-in");
  return owner;
}
