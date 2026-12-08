import { describe, expect, it } from "vitest";

import { extractStructuredAnswers } from "@/lib/murmur/extract";
import { buildFhirBundle } from "@/lib/murmur/export";
import { answerLabel, getActiveRedFlags, getFlowFields, getUrgentOptions } from "@/lib/murmur/flow";
import { getLanguagePack, LANGUAGE_PACKS } from "@/lib/murmur/languages";
import { createEmptyIntakeSession } from "@/lib/murmur/session";

describe("Murmur blueprint behavior", () => {
  it("extracts and confirms structured slots from one mixed natural-language answer", () => {
    const answers = extractStructuredAnswers(
      "I've had heavy chest gas since morning, pain is very high, and I take BP tablets",
      getLanguagePack("en"),
      {},
      LANGUAGE_PACKS,
    );

    expect(answers.location?.value).toBe("chest");
    expect(answers.duration?.value).toBe("oneDay");
    expect(answers.severity?.value).toBe("severe");
    expect(answers.medicines?.needsStaff).toBe(true);
    expect(answers.symptoms?.codes).toContain("SYMPTOM_CHEST_PRESSURE");
  });

  it("keeps numeric duration tied to its unit when another number appears first", () => {
    const answers = extractStructuredAnswers(
      "Pain is 8 out of 10 and has lasted 3 days",
      getLanguagePack("en"),
      {},
      LANGUAGE_PACKS,
    );
    expect(answers.duration?.numericValue).toBe(3);
    expect(answers.severity?.numericValue).toBe(8);
    expect(answers.severity?.numericScale).toBe(10);
  });

  it("flags look-alike Glipizide and Glyburide names for clinician confirmation", async () => {
    const { matchMedicineName } = await import("@/lib/murmur/speech");
    expect(matchMedicineName("Glipizide").soundAlike).toBe(true);
    expect(matchMedicineName("Glyburide").soundAlike).toBe(true);
  });

  it("does not code an ambiguous gas complaint as a red flag without explicit clarification", () => {
    const answers = extractStructuredAnswers("I have gas", getLanguagePack("en"), {}, LANGUAGE_PACKS);
    expect(getActiveRedFlags(answers)).toEqual([]);
  });

  it("keeps the reported medication visible while marking it for staff verification", () => {
    const label = answerLabel(
      "medicines",
      { value: "BP tablets (name not confirmed)", codes: ["MEDICINE_REPORTED"], needsStaff: true },
      getLanguagePack("en"),
    );
    expect(label).toBe("BP tablets (name not confirmed)");
  });

  it("shows infant fever and pregnancy bleeding only in relevant demographic contexts", () => {
    const en = getLanguagePack("en");
    expect(getUrgentOptions(undefined, en).some((option) => option.key === "infantFever")).toBe(false);
    expect(getUrgentOptions("infant", en).some((option) => option.key === "infantFever")).toBe(true);
    expect(getUrgentOptions("adult", en).some((option) => option.key === "pregnancyBleeding")).toBe(false);
    expect(getUrgentOptions("adult", en, "female").some((option) => option.key === "pregnancyBleeding")).toBe(true);
  });

  it("asks pregnancy questions only for teen or adult patients marked female", () => {
    expect(getFlowFields("teen", "female")).toContain("pregnancy");
    expect(getFlowFields("child", "female")).not.toContain("pregnancy");
    expect(getFlowFields("adult", "male")).not.toContain("pregnancy");
  });

  it("exports coded answers as patient-reported FHIR observations", () => {
    const bundle = buildFhirBundle(
      {
        duration: { value: "severalDays", numericValue: 3, numericUnit: "day", codes: ["DURATION_DAYS"] },
        allergies: { value: "Penicillin allergy reported", codes: ["ALLERGY_REPORTED", "ALLERGY_PENICILLIN"], needsStaff: true },
      },
      "2026-11-29T02:00:00.000Z",
    );

    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.type).toBe("collection");
    expect(bundle.entry).toHaveLength(2);
    const durationResource = bundle.entry[0]?.resource;
    expect(durationResource?.status).toBe("preliminary");
    if (!durationResource || !("valueQuantity" in durationResource)) {
      throw new Error("Duration was not exported as a numeric quantity");
    }
    expect(durationResource.valueQuantity.value).toBe(3);
    expect(bundle.entry[1]?.resource.meta.tag[0]?.code).toBe("patient-reported-not-verified");
  });

  it("resets patient state in memory without writing session data to browser storage", () => {
    localStorage.setItem("murmur-test-sentinel", "unchanged");
    const before = localStorage.getItem("murmur-test-sentinel");
    const fresh = createEmptyIntakeSession();

    expect(fresh.answers).toEqual({});
    expect(fresh.redFlags).toEqual([]);
    expect(fresh.speakerChanges).toEqual([]);
    expect(localStorage.getItem("murmur-test-sentinel")).toBe(before);
    localStorage.removeItem("murmur-test-sentinel");
  });

  it("parses a Tamil chest-pressure phrase into the shared coded safety concept", () => {
    const answers = extractStructuredAnswers("மார்பு அழுத்தம்", getLanguagePack("ta"), {}, LANGUAGE_PACKS);
    expect(answers.symptoms?.codes).toEqual(["SYMPTOM_CHEST_PRESSURE"]);
    expect(getActiveRedFlags(answers)).toEqual(["SYMPTOM_CHEST_PRESSURE"]);
  });
});