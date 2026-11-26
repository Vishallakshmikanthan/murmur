import { describe, expect, it } from "vitest";

import { findRedFlags, SAFETY_RULES } from "@/lib/murmur/safety";

describe("Murmur coded safety rules", () => {
  it.each(SAFETY_RULES.map((rule) => [rule.concept]))("flags %s", (concept) => {
    expect(findRedFlags([concept])).toEqual([concept]);
  });

  it("does not alert for a non-red-flag concept", () => {
    expect(findRedFlags(["DURATION_DAYS_3", "SYMPTOM_MILD_HEADACHE"])).toEqual([]);
  });
});