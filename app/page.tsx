import Link from "next/link";
import { SectionContent } from "./section-content";
import { sections, type Section } from "./workspace";

const sectionKeys = Object.keys(sections) as Section[];

export default function Home() {
  return (
    <>
      <h1 className="mb-8 text-4xl font-semibold tracking-tight sm:text-5xl">Home</h1>
      <div className="grid gap-4 md:grid-cols-3">
        {sectionKeys.map((section) => (
          <section key={section} className="min-w-0 rounded-2xl border border-zinc-700 bg-[#222326] p-5">
            <h2 className="mb-5 border-b border-zinc-700 pb-4 text-lg font-semibold">
              <Link className="rounded-sm hover:text-teal-200" href={sections[section].href}>
                {sections[section].label} <span aria-hidden="true" className="text-teal-200">↗</span>
              </Link>
            </h2>
            <SectionContent section={section} />
          </section>
        ))}
      </div>
    </>
  );
}
