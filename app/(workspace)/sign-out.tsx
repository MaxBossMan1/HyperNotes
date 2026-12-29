"use client";

import { useActionState } from "react";
import { signOut } from "../sign-in/actions";

export function SignOut() {
  const [message, action, pending] = useActionState(signOut, null);

  return (
    <form action={action} className="min-w-0">
      <button
        type="submit"
        disabled={pending}
        className="min-h-9 whitespace-nowrap rounded-lg border border-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-70"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {message && <p role="alert" className="mt-2 text-sm text-rose-200">{message}</p>}
    </form>
  );
}
