import Link from "next/link";
import type { ReactNode } from "react";
import { requireOwner } from "../../lib/supabase/server";
import { Navigation } from "../navigation";
import { SiteHeader } from "../site-header";
import { SignOut } from "./sign-out";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await requireOwner();

  return (
    <>
      <SiteHeader navigation={<Navigation />} actions={<SignOut />} />
      <main id="main" className="mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-9">
        <nav aria-label="Note actions" className="mb-8 flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-5 sm:mb-10">
          <Link href="/notes/new" className="note-button note-primary">New note</Link>
          <Link href="/tasks" className="note-button">Tasks</Link>
          <Link href="/search" className="note-button">Search</Link>
          <Link href="/archive" className="note-button">Archive</Link>
        </nav>
        {children}
      </main>
    </>
  );
}
