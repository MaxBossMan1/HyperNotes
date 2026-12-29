"use server";

import { revalidatePath } from "next/cache";
import {
  isAccentColor,
  validHiddenWidgets,
  validWidgetOrder,
  type AccentColor,
  type DashboardWidgetId,
} from "../../lib/preferences";
import { getWorkspaceAuth } from "../../lib/supabase/server";

export type DashboardPreferencesState = {
  error?: string;
  status?: string;
  saved?: boolean;
  accent?: AccentColor;
  widgetOrder?: DashboardWidgetId[];
  hiddenWidgets?: DashboardWidgetId[];
};

export async function saveDashboardPreferences(
  _previous: DashboardPreferencesState,
  form: FormData,
): Promise<DashboardPreferencesState> {
  try {
    const auth = await getWorkspaceAuth();
    if (!auth) {
      return { error: "Your session has expired. Sign in in another tab and try again here." };
    }
    const { client, user } = auth;

    const rawAccent = form.get("accent");
    const widgetOrder = validWidgetOrder(form.getAll("widgetOrder"));
    const hiddenWidgets = validHiddenWidgets(form.getAll("hiddenWidgets"));

    if (!isAccentColor(rawAccent) || !widgetOrder || !hiddenWidgets) {
      return { error: "Choose a valid accent color and widget configuration." };
    }

    const { data: existing, error: readError } = await client.from("workspace_preferences")
      .select("revision")
      .maybeSingle();
    if (readError) {
      return { error: "Could not load workspace preferences. Try again." };
    }

    const now = new Date().toISOString();
    const { error } = existing
      ? await client.from("workspace_preferences")
          .update({
            accent_color: rawAccent,
            widget_order: widgetOrder,
            hidden_widgets: hiddenWidgets,
            revision: existing.revision + 1,
            updated_at: now,
          })
          .eq("owner_id", user.id)
      : await client.from("workspace_preferences")
          .insert({
            owner_id: user.id,
            accent_color: rawAccent,
            widget_order: widgetOrder,
            hidden_widgets: hiddenWidgets,
            updated_at: now,
          });

    if (error) {
      return { error: "Could not save dashboard preferences. Try again." };
    }

    revalidatePath("/", "layout");
    return {
      saved: true,
      accent: rawAccent,
      widgetOrder,
      hiddenWidgets,
      status: "Dashboard preferences saved.",
    };
  } catch (error) {
    if (error instanceof TypeError) {
      return { error: "The workspace could not be reached. Try again." };
    }
    throw error;
  }
}
