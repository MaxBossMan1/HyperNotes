export const sections = {
  inbox: {
    label: "Inbox",
    href: "/inbox",
    empty: "No notes in your inbox.",
  },
  today: {
    label: "Today",
    href: "/today",
    empty: "No tasks due today.",
  },
  projects: {
    label: "Projects",
    href: "/projects",
    empty: "No projects yet.",
  },
} as const;

export type Section = keyof typeof sections;
