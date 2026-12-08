import { findRedFlags } from "./safety";
import type { IntakeAnswer, IntakeAnswers, IntakeField, LanguagePack } from "./types";

export const BASE_FLOW_FIELDS: IntakeField[] = [
  "role",
  "age",
  "sex",
  "complaint",
  "location",
  "duration",
  "severity",
  "symptoms",
  "allergies",
  "medicines",
  "conditions",
];

export function getFlowFields(age: string | undefined, sex: string | undefined): IntakeField[] {
  const fields = [...BASE_FLOW_FIELDS];
  if (sex === "female" && (age === "teen" || age === "adult")) fields.push("pregnancy");
  return fields;
}

export function getUrgentOptions(age: string | undefined, pack: LanguagePack, sex?: string) {
  return pack.options.urgent.filter((option) => {
    if (option.key === "infantFever") return age === "infant";
    if (option.key === "pregnancyBleeding") return sex === "female" && (age === "teen" || age === "adult");
    return true;
  });
}

export function resolveAmbiguousTerm(text: string, pack: LanguagePack): string | undefined {
  const normalized = text.toLocaleLowerCase().trim();
  for (const [key, variants] of Object.entries(pack.ambiguousTerms)) {
    if (variants.some((variant) => normalized.includes(variant.toLocaleLowerCase()))) return key;
  }
  return undefined;
}

export function conceptsForAnswer(
  field: IntakeField,
  value: string | string[],
  pack: LanguagePack,
): string[] {
  if (field === "symptoms" && Array.isArray(value)) {
    return pack.options.urgent
      .filter((option) => value.includes(option.key))
      .map((option) => option.concept);
  }
  if (Array.isArray(value)) return [];
  const key = value;
  const conceptByField: Partial<Record<IntakeField, Record<string, string>>> = {
    role: { self: "ROLE_PATIENT", helper: "ROLE_HELPER" },
    age: {
      infant: "AGE_INFANT",
      child: "AGE_CHILD",
      teen: "AGE_TEEN",
      adult: "AGE_ADULT",
      older: "AGE_OLDER_ADULT",
    },
    sex: { female: "SEX_FEMALE", male: "SEX_MALE", prefer: "SEX_UNDISCLOSED" },
    location: {
      chest: "BODY_LOCATION_CHEST",
      stomach: "BODY_LOCATION_ABDOMEN",
      head: "BODY_LOCATION_HEAD",
      back: "BODY_LOCATION_BACK",
      whole: "BODY_LOCATION_GENERAL",
      other: "BODY_LOCATION_OTHER",
    },
    duration: {
      lessHour: "DURATION_UNDER_ONE_HOUR",
      oneDay: "DURATION_TODAY",
      severalDays: "DURATION_DAYS",
      week: "DURATION_WEEKS",
      month: "DURATION_MONTHS",
      long: "DURATION_OVER_ONE_MONTH",
      unknown: "DURATION_UNCLEAR",
    },
    severity: {
      mild: "SEVERITY_MILD",
      moderate: "SEVERITY_MODERATE",
      strong: "SEVERITY_STRONG",
      severe: "SEVERITY_VERY_STRONG",
      unknown: "SEVERITY_UNCLEAR",
    },
    allergies: {
      none: "ALLERGY_NONE_REPORTED",
      known: "ALLERGY_REPORTED",
      unsure: "ALLERGY_UNCONFIRMED",
    },
    pregnancy: {
      yes: "PREGNANCY_POSSIBLE",
      no: "PREGNANCY_NOT_REPORTED",
      unknown: "PREGNANCY_UNCLEAR",
    },
  };
  const mapped = conceptByField[field]?.[key];
  if (mapped) return [mapped];
  if (field === "medicines" && key !== "none" && key !== "unknown") return ["MEDICINE_REPORTED"];
  if (field === "conditions" && key !== "none" && key !== "unknown") return ["CONDITION_REPORTED"];
  return [];
}

export function allConcepts(answers: IntakeAnswers): string[] {
  return Object.values(answers).flatMap((answer) => answer?.codes ?? []);
}

export function getActiveRedFlags(answers: IntakeAnswers): string[] {
  return findRedFlags(allConcepts(answers));
}

export function clarificationConcept(term: string, index: number): string[] {
  const map: Record<string, string[]> = {
    gas: ["SYMPTOM_BURNING", "SYMPTOM_BLOATING", "SYMPTOM_CHEST_PRESSURE"],
    sugar: ["SYMPTOM_BLOOD_SUGAR_CONCERN", "SYMPTOM_SWEET_TASTE", "SYMPTOM_OTHER_CLARIFIED"],
    weakness: ["SYMPTOM_GENERAL_FATIGUE", "SYMPTOM_ONE_SIDED_WEAKNESS", "SYMPTOM_OTHER_CLARIFIED"],
    heat: ["SYMPTOM_FEELING_HOT", "SYMPTOM_MEASURED_FEVER", "SYMPTOM_BURNING"],
  };
  const concept = map[term]?.[index];
  return concept ? [concept] : [];
}

export function makeAnswer(
  field: IntakeField,
  value: string | string[],
  pack: LanguagePack,
  additions: Partial<Pick<IntakeAnswer, "needsStaff" | "confidence" | "corrected" | "numericValue" | "numericScale" | "numericUnit" | "soundAlike">> = {},
): IntakeAnswer {
  return { value, codes: conceptsForAnswer(field, value, pack), ...additions };
}

export function answerLabel(
  field: IntakeField,
  answer: IntakeAnswer | undefined,
  pack: LanguagePack,
): string | undefined {
  if (!answer) return undefined;
  if (answer.needsStaff) {
    if (answer.value === "needs_staff") return pack.ui.callStaff;
    return Array.isArray(answer.value) ? answer.value.join(", ") : answer.value;
  }
  if (Array.isArray(answer.value)) {
    if (field === "symptoms") {
      const labels = answer.value
        .map((key) => pack.options.urgent.find((option) => option.key === key)?.label)
        .filter((label): label is string => Boolean(label));
      return labels.length > 0 ? labels.join(", ") : pack.ui.none;
    }
    return answer.value.join(", ");
  }
  const numericSuffix =
    answer.numericValue === undefined
      ? ""
      : answer.numericScale === 10
        ? ` (${answer.numericValue}/10)`
        : answer.numericUnit === "day"
          ? ` (${answer.numericValue} ${answer.numericValue === 1 ? "day" : "days"})`
          : "";
  const optionList = (
    field === "pregnancy"
      ? pack.options.yesNo
      : pack.options[field as keyof LanguagePack["options"]]
  ) as Record<string, string> | undefined;
  if (optionList && !Array.isArray(optionList) && answer.value in optionList) {
    return `${optionList[answer.value]}${numericSuffix}`;
  }
  if (field === "clarification" && answer.context) {
    const index = Number(answer.value);
    const choices = pack.options.clarity[answer.context];
    if (Number.isInteger(index) && choices?.[index]) return choices[index];
  }
  if (field === "clarification") {
    return answer.value;
  }
  if (answer.value === "none") return pack.ui.none;
  if (answer.value === "unknown") return pack.ui.notSure;
  return answer.value;
}

export function listUnclearFields(answers: IntakeAnswers, fields: IntakeField[]): IntakeField[] {
  return fields.filter((field) => {
    const answer = answers[field];
    return !answer || answer.needsStaff === true || (answer.confidence !== undefined && answer.confidence < 0.72);
  });
}

export function responseWasCorrected(answers: IntakeAnswers): boolean {
  return Object.values(answers).some((answer) => answer?.corrected === true);
}
