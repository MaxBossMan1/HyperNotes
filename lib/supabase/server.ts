import type { SupabaseClient } from "@supabase/supabase-js";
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

export async function isRegisteredOwner(client: SupabaseClient) {
  const { data, error } = await client.rpc("workspace_owner_registered");
  return !error && data === true;
}

export const getWorkspaceAuth = cache(async () => {
  const auth = await serverAuth();
  if (!auth) return null;

  const { data, error } = await auth.client.auth.getUser();
  if (error || data.user?.id !== auth.ownerId || !await isRegisteredOwner(auth.client)) return null;
  return { user: data.user, client: auth.client };
});

export const getOwner = async () => (await getWorkspaceAuth())?.user ?? null;

export async function requireWorkspaceAuth() {
  const auth = await getWorkspaceAuth();
  if (!auth) redirect("/sign-in");
  return auth;
}

export async function requireOwner() {
  return (await requireWorkspaceAuth()).user;
}
