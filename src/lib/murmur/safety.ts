export const SAFETY_RULES = [
  { concept: "SYMPTOM_CHEST_PRESSURE", label: "Chest pressure" },
  { concept: "SYMPTOM_BREATHLESSNESS", label: "Breathlessness" },
  { concept: "SYMPTOM_FAINTING", label: "Fainting" },
  { concept: "SYMPTOM_FACE_DROOP", label: "Face droop" },
  { concept: "SYMPTOM_SLURRED_SPEECH", label: "Slurred speech" },
  { concept: "SYMPTOM_ONE_SIDED_WEAKNESS", label: "One-sided weakness" },
  { concept: "SYMPTOM_SEVERE_BLEEDING", label: "Severe bleeding" },
  { concept: "SYMPTOM_PREGNANCY_BLEEDING", label: "Bleeding during pregnancy" },
  { concept: "SYMPTOM_HIGH_FEVER_INFANT", label: "High fever in an infant" },
  { concept: "SYMPTOM_SELF_HARM_TALK", label: "Self-harm talk" },
] as const;

export function findRedFlags(concepts: readonly string[]): string[] {
  const reported = new Set(concepts);
  return SAFETY_RULES.filter((rule) => reported.has(rule.concept)).map((rule) => rule.concept);
}