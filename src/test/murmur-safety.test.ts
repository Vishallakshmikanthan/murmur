import { describe, expect, it } from "vitest";

import { DEMO_SCENARIOS } from "@/lib/murmur/demos";
import {
  answerLabel,
  clarificationConcept,
  getActiveRedFlags,
  resolveAmbiguousTerm,
  responseWasCorrected,
} from "@/lib/murmur/flow";
import { getLanguagePack, LANGUAGE_PACKS } from "@/lib/murmur/languages";
import { findRedFlags, SAFETY_RULES } from "@/lib/murmur/safety";
import {
  matchMedicineName,
  matchSpokenLanguage,
  normalizeSpokenNumbers,
} from "@/lib/murmur/speech";

describe("Murmur coded safety rules", () => {
  it.each(SAFETY_RULES.map((rule) => [rule.concept]))("flags %s", (concept) => {
    expect(findRedFlags([concept])).toEqual([concept]);
  });

  it("does not alert for a non-red-flag concept", () => {
    expect(findRedFlags(["DURATION_DAYS_3", "SYMPTOM_MILD_HEADACHE"])).toEqual([]);
  });

  it("ships all 11 language packs", () => {
    expect(LANGUAGE_PACKS.map((p) => p.code)).toEqual([
      "en",
      "hi",
      "ta",
      "te",
      "kn",
      "ml",
      "bn",
      "mr",
      "gu",
      "pa",
      "ur",
    ]);
  });

  it("normalizes spoken numbers and native numerals across packs", () => {
    expect(normalizeSpokenNumbers("तीन दिन", LANGUAGE_PACKS)).toContain("3");
    expect(normalizeSpokenNumbers("௩ நாட்கள்", LANGUAGE_PACKS)).toContain("3");
  });

  it("resolves ambiguous terms and maps chest-pressure clarification to a red flag", () => {
    const ta = getLanguagePack("ta");
    expect(resolveAmbiguousTerm("வயிற்றில் gas மாதிரி இருக்கு", ta)).toBe("gas");
    expect(clarificationConcept("gas", 2)).toEqual(["SYMPTOM_CHEST_PRESSURE"]);
    expect(findRedFlags(clarificationConcept("gas", 2))).toEqual(["SYMPTOM_CHEST_PRESSURE"]);
  });

  it("matches medicine names fuzzily and flags sound-alikes", () => {
    const match = matchMedicineName("Metformn");
    expect(match.matchedName).toBe("Metformin");
    expect(match.soundAlike).toBe(true);
  });

  it("detects spoken language names", () => {
    expect(matchSpokenLanguage("தமிழ்", LANGUAGE_PACKS)?.code).toBe("ta");
    expect(matchSpokenLanguage("Bengali", LANGUAGE_PACKS)?.code).toBe("bn");
  });

  it("verifies all three scripted demo scenarios", () => {
    const tamil = DEMO_SCENARIOS.find((d) => d.id === "tamil");
    const hindi = DEMO_SCENARIOS.find((d) => d.id === "hindi");
    const bengali = DEMO_SCENARIOS.find((d) => d.id === "bengali");

    expect(tamil).toBeDefined();
    expect(getActiveRedFlags(tamil!.answers)).toEqual(["SYMPTOM_CHEST_PRESSURE"]);
    expect(answerLabel("clarification", tamil!.answers.clarification, getLanguagePack("en"))).toBe(
      "Heavy pressing pain in the chest",
    );

    expect(hindi).toBeDefined();
    expect(getActiveRedFlags(hindi!.answers)).toEqual([]);
    expect(responseWasCorrected(hindi!.answers)).toBe(true);

    expect(bengali).toBeDefined();
    expect(bengali!.language).toBe("bn");
    expect(bengali!.currentLanguage).toBe("en");
  });
});
