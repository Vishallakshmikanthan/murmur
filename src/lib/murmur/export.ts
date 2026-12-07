import { answerLabel } from "./flow";
import type { IntakeAnswers, IntakeField, LanguagePack } from "./types";

export const EXPORT_FIELDS: IntakeField[] = [
  "role", "age", "sex", "complaint", "clarification", "location", "duration", "severity",
  "symptoms", "allergies", "medicines", "conditions", "pregnancy",
];

export function buildPatientSummaryText(answers: IntakeAnswers, pack: LanguagePack, capturedAt: string): string {
  const lines = ["Murmur · Patient-reported, not verified", `Captured: ${new Date(capturedAt).toLocaleString()}`];
  for (const field of EXPORT_FIELDS) {
    const answer = answers[field];
    if (!answer) continue;
    const label = answerLabel(field, answer, pack);
    if (label) lines.push(`${pack.questions[field]} ${label}`);
  }
  lines.push("No audio saved. Prototype export; clinician verification required.");
  return lines.join("\n");
}

export function buildFhirBundle(answers: IntakeAnswers, capturedAt: string) {
  const entries = EXPORT_FIELDS.flatMap((field) => {
    const answer = answers[field];
    if (!answer) return [];
    const value = Array.isArray(answer.value) ? answer.value.join(", ") : answer.value;
    const code = field.toUpperCase();
    const resource = {
      resourceType: "Observation" as const,
      status: "preliminary" as const,
      meta: {
        tag: [{ system: "urn:murmur:provenance", code: "patient-reported-not-verified", display: "Patient-reported, not verified" }],
      },
      category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "survey", display: "Survey" }] }],
      code: { coding: [{ system: "urn:murmur:intake-field", code, display: field }] },
      effectiveDateTime: capturedAt,
      ...(answer.numericValue === undefined
        ? { valueString: value }
        : { valueQuantity: {
            value: answer.numericValue,
            ...(answer.numericScale === undefined ? {} : { comparator: "=" }),
            unit: answer.numericScale === 10 ? "score / 10" : answer.numericUnit === "day" ? "days" : "",
            system: answer.numericScale === 10 ? "urn:murmur:severity-scale" : "http://unitsofmeasure.org",
            code: answer.numericScale === 10 ? "score" : answer.numericUnit === "day" ? "d" : "1",
          } }),
      component: answer.codes.map((concept) => ({
        code: { coding: [{ system: "urn:murmur:clinical-concept", code: concept }] },
        valueBoolean: true,
      })),
      ...(answer.needsStaff ? { note: [{ text: "Needs staff verification." }] } : {}),
    };
    return [{ resource }];
  });

  return {
    resourceType: "Bundle" as const,
    type: "collection" as const,
    timestamp: capturedAt,
    entry: entries,
  };
}

export function downloadJsonFile(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/fhir+json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}