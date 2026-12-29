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
      <main id="main" className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16">
        {children}
      </main>
    </>
  );
}
