import { describe, expect, it } from "vitest";
import { getExample } from "../../app/examples";
import { sections, type Section } from "../../app/workspace";

describe.each(Object.keys(sections) as Section[])("%s examples", (section) => {
  it("provides synthetic content in development", () => {
    expect(getExample(section, "development")).toMatchObject({
      title: expect.any(String),
      detail: expect.any(String),
    });
  });

  it.each(["production", "test"] as const)("omits examples in %s", (mode) => {
    expect(getExample(section, mode)).toBeNull();
  });
});
