"use server";

import { redirect } from "next/navigation";
import { isRegisteredOwner, serverAuth } from "../../lib/supabase/server";

export async function signIn(_message: string | null, form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    return "Enter your email and password.";
  }

  const auth = await serverAuth(true);
  if (!auth) return "The workspace sign-in service is unavailable.";

  const { data, error } = await auth.client.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) return "Unable to sign in. Check your email and password and try again.";

  if (data.user.id !== auth.ownerId || !await isRegisteredOwner(auth.client)) {
    await auth.client.auth.signOut({ scope: "local" });
    return "Unable to sign in. Check your email and password and try again.";
  }

  auth.commitCookies();
  redirect("/");
}

export async function signOut() {
  const auth = await serverAuth(true);
  if (auth) {
    const { error } = await auth.client.auth.signOut({ scope: "local" });
    if (error) return "Unable to sign out. Try again.";
    auth.commitCookies();
  }

  redirect("/sign-in");
}
