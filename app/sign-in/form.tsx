"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

const fieldClass = "w-full rounded-lg border border-zinc-600 bg-[#18191b] px-3 py-2.5 text-zinc-100";

export function SignInForm() {
  const [message, action, pending] = useActionState(signIn, null);

  return (
    <form action={action} className="grid gap-5">
      <label className="grid gap-2 text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="username" className={fieldClass} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Password
        <input name="password" type="password" required autoComplete="current-password" className={fieldClass} />
      </label>
      {message && <p role="alert" className="text-sm text-rose-200">{message}</p>}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-lg bg-teal-200 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-teal-100 disabled:opacity-70"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
