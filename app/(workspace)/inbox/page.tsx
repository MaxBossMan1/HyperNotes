import { SectionPage } from "../../section-content";
import { sections } from "../../workspace";

export const metadata = { title: sections.inbox.label };

export default function Page() {
  return <SectionPage section="inbox" />;
}
