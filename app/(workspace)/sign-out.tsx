"use client";

import { useActionState } from "react";
import { signOut } from "../sign-in/actions";

export function SignOut({ compact = false }: { compact?: boolean }) {
  const [message, action, pending] = useActionState(signOut, null);

  return (
    <form action={action} className="min-w-0">
      <button
        type="submit"
        disabled={pending}
        aria-label="Sign out"
        title={compact ? "Sign out" : undefined}
        className={`inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-xl border border-zinc-800 bg-[#1b1c1f] text-sm font-medium text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-70 ${
          compact ? "w-11 px-0" : "w-full px-3 py-1.5"
        }`}
      >
        {compact ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 17l5-5-5-5" />
            <path d="M15 12H4" />
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
          </svg>
        ) : (
          pending ? "Signing out…" : "Sign out"
        )}
      </button>
      {message && <p role="alert" className="mt-2 text-xs text-rose-200">{message}</p>}
    </form>
  );
}
