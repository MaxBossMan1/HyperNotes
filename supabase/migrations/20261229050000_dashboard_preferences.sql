-- Extend per-owner workspace preferences with dashboard accent, widget order and hidden widgets.
alter table public.workspace_preferences
  add column accent_color text not null default 'teal'
    constraint workspace_preferences_accent_color_check
    check (accent_color in ('teal', 'cyan', 'amber', 'coral', 'violet')),
  add column widget_order text[] not null default array['today', 'recent_notes', 'projects']::text[]
    constraint workspace_preferences_widget_order_check
    check (
      cardinality(widget_order) = 3
      and array_position(widget_order, null) is null
      and widget_order <@ array['today', 'recent_notes', 'projects']::text[]
      and widget_order @> array['today', 'recent_notes', 'projects']::text[]
    ),
  add column hidden_widgets text[] not null default '{}'::text[]
    constraint workspace_preferences_hidden_widgets_check
    check (
      cardinality(hidden_widgets) <= 3
      and array_position(hidden_widgets, null) is null
      and hidden_widgets <@ array['today', 'recent_notes', 'projects']::text[]
      and not (
        cardinality(hidden_widgets) = 2
        and hidden_widgets[1] = hidden_widgets[2]
      )
      and not (
        cardinality(hidden_widgets) = 3
        and (
          hidden_widgets[1] = hidden_widgets[2]
          or hidden_widgets[1] = hidden_widgets[3]
          or hidden_widgets[2] = hidden_widgets[3]
        )
      )
    );
