import { redirect } from "next/navigation";
import { authConfig } from "../../lib/supabase/config";
import { getOwner } from "../../lib/supabase/server";
import { SiteHeader } from "../site-header";
import { SignInForm } from "./form";

export const metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getOwner()) redirect("/");

  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-md px-5 py-10 sm:py-20">
        <section className="rounded-2xl border border-zinc-700 bg-[#222326] p-6 sm:p-8">
          <h1 className="mb-2 text-3xl font-semibold tracking-tight">Sign in</h1>
          <p className="mb-6 text-sm text-zinc-400">Use your owner account to open the private workspace.</p>
          {authConfig() ? <SignInForm /> : (
            <p role="status" className="rounded-lg border border-zinc-700 p-3 text-sm text-zinc-300">
              Workspace sign-in is unavailable until Supabase and the owner account are configured.
            </p>
          )}
        </section>
      </main>
    </>
  );
}
