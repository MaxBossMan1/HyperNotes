import type { Section } from "./workspace";

const examples: Record<Section, { title: string; detail: string }> = {
  inbox: {
    title: "Shopping list",
    detail: "Oats, apples and dish soap",
  },
  today: {
    title: "Check the boat hatch seal",
    detail: "RC boat · Due today",
  },
  projects: {
    title: "RC boat",
    detail: "Hatch seal and water test",
  },
};

export function getExample(section: Section, mode = process.env.NODE_ENV) {
  return mode === "development" ? examples[section] : null;
}
