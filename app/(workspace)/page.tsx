import { getProjects, getWorkspacePreferences, listNotes, listTodayTasks } from "../../lib/workspace-data";
import { getExample } from "../examples";
import { HomeDashboard } from "./home-dashboard";

export default async function Home() {
  const [preferences, todayResult, recentNotes, projects] = await Promise.all([
    getWorkspacePreferences(),
    listTodayTasks(),
    listNotes({ limit: 5 }),
    getProjects(),
  ]);

  return (
    <HomeDashboard
      initialAccent={preferences.accent}
      initialWidgetOrder={preferences.widgetOrder}
      initialHiddenWidgets={preferences.hiddenWidgets}
      todayTasks={todayResult.tasks}
      todayDate={todayResult.today}
      recentNotes={recentNotes}
      projects={projects}
      examples={{
        inbox: getExample("inbox"),
        today: getExample("today"),
        projects: getExample("projects"),
      }}
    />
  );
}
