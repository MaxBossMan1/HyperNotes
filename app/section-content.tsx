import { requireOwner } from "../lib/supabase/server";
import { getExample } from "./examples";
import { sections, type Section } from "./workspace";

export function SectionContent({ section }: { section: Section }) {
  const example = getExample(section);

  if (!example) {
    return <p className="text-sm text-zinc-400">{sections[section].empty}</p>;
  }

  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-teal-200">Synthetic example</p>
      <p className="font-medium">{example.title}</p>
      <p className="text-sm text-zinc-400">{example.detail}</p>
    </div>
  );
}

export async function SectionPage({ section }: { section: Section }) {
  await requireOwner();

  return (
    <>
      <h1 className="mb-8 text-4xl font-semibold tracking-tight">{sections[section].label}</h1>
      <div className="max-w-xl rounded-2xl border border-zinc-700 bg-[#222326] p-5">
        <SectionContent section={section} />
      </div>
    </>
  );
}
