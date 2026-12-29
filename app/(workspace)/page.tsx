import Link from "next/link";
import { requireOwner } from "../../lib/supabase/server";
import { SectionContent } from "../section-content";
import { sections, type Section } from "../workspace";

const sectionKeys = Object.keys(sections) as Section[];

export default async function Home() {
  await requireOwner();

  return (
    <>
      <h1 className="mb-8 text-4xl font-semibold tracking-tight sm:text-5xl">Home</h1>
      <div className="grid gap-4 md:grid-cols-3">
        {sectionKeys.map((section) => (
          <section key={section} className="min-w-0 rounded-2xl border border-zinc-700 bg-[#222326] p-5">
            <h2 className="mb-5 border-b border-zinc-700 pb-4 text-lg font-semibold">
              <Link className="rounded-sm hover:text-teal-200" href={sections[section].href}>
                {sections[section].label} <svg
                  aria-hidden="true" viewBox="0 0 16 16"
                  className="inline size-4 text-teal-200"
                  fill="none" stroke="currentColor" strokeWidth="1.6"
                  strokeLinecap="round" strokeLinejoin="round"
                >
                  <path d="M3 13 13 3M4 3h9v9" />
                </svg>
              </Link>
            </h2>
            <SectionContent section={section} />
          </section>
        ))}
      </div>
    </>
  );
}
