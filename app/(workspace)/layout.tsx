import type { ReactNode } from "react";
import { requireOwner } from "../../lib/supabase/server";
import { getWorkspacePreferences } from "../../lib/workspace-data";
import { WorkspaceShell } from "./workspace-shell";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await requireOwner();
  const preferences = await getWorkspacePreferences();

  return (
    <WorkspaceShell initialAccent={preferences.accent}>
      {children}
    </WorkspaceShell>
  );
}
