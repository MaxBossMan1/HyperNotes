import { SectionPage } from "../../section-content";
import { sections } from "../../workspace";

export const metadata = { title: sections.projects.label };

export default function Page() {
  return <SectionPage section="projects" />;
}
