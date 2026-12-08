import speechAliases from "./voice-aliases.json";
import { makeAnswer, resolveAmbiguousTerm } from "./flow";
import { COMMON_OPD_MEDICINES, matchMedicineName, normalizeSpokenNumbers } from "./speech";
import type { IntakeAnswers, IntakeField, LanguagePack } from "./types";

type AliasGroups = Partial<Record<"location" | "duration" | "severity" | "medicines" | "conditions" | "allergies" | "urgent", Record<string, string[]>>>;

const aliasesByLanguage = speechAliases as Record<string, AliasGroups>;

function normalizedWords(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function containsPhrase(text: string, phrase: string): boolean {
  const normalizedText = ` ${normalizedWords(text)} `;
  const normalizedPhrase = normalizedWords(phrase);
  return normalizedPhrase.length > 0 && normalizedText.includes(` ${normalizedPhrase} `);
}

function getAliases(pack: LanguagePack, group: keyof AliasGroups): Record<string, string[]> {
  return aliasesByLanguage[pack.code]?.[group] ?? {};
}

function findKey(text: string, options: Record<string, string>, aliases: Record<string, string[]> = {}): string | undefined {
  const entries = Object.entries(options).map(([key, label]) => ({ key, phrases: [label, key, ...(aliases[key] ?? [])] }));
  entries.sort((a, b) => Math.max(...b.phrases.map((phrase) => normalizedWords(phrase).length)) - Math.max(...a.phrases.map((phrase) => normalizedWords(phrase).length)));
  return entries.find(({ phrases }) => phrases.some((phrase) => containsPhrase(text, phrase)))?.key;
}

function durationFromText(text: string, pack: LanguagePack, allPacks: LanguagePack[]) {
  const normalized = normalizedWords(normalizeSpokenNumbers(text, allPacks));
  const units = [...new Set(allPacks.flatMap((language) => language.durationUnits).concat(["day", "days", "दिन", "நாள்", "రోజు", "দিন", "ದಿನ", "ദിവസം"]))];
  const amountMatches = units.flatMap((unit) => {
    const unitWords = normalizedWords(unit)
      .split(" ")
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+");
    const match = new RegExp(`(?:^|\\s)(\\d{1,2})\\s+${unitWords}(?=\\s|$)`, "u").exec(normalized);
    return match ? [{ amount: Number(match[1]), position: match.index }] : [];
  });
  const nearest = amountMatches.sort((a, b) => a.position - b.position)[0];
  if (!nearest) return undefined;
  const amount = nearest.amount;
  const key = amount <= 1 ? "oneDay" : amount <= 6 ? "severalDays" : amount <= 14 ? "week" : amount <= 45 ? "month" : "long";
  const label = pack.options.duration[key];
  return label ? { key, amount, label } : undefined;
}

function severityFromText(text: string, pack: LanguagePack) {
  const normalized = normalizeSpokenNumbers(text, [pack]);
  const scaleMatch = normalized.match(/(?:^|\s)(10|[0-9])\s*(?:\/\s*10|out of 10)(?=\s|$)/i);
  if (scaleMatch) {
    const numericValue = Number(scaleMatch[1]);
    const key = numericValue >= 8 ? "severe" : numericValue >= 5 ? "strong" : numericValue >= 3 ? "moderate" : "mild";
    return pack.options.severity[key] ? { key, numericValue } : undefined;
  }
  const key = findKey(text, pack.options.severity, getAliases(pack, "severity"));
  return key ? { key } : undefined;
}

export function matchMedicineMention(transcript: string) {
  const normalizedTranscript = normalizedWords(transcript);
  const exact = COMMON_OPD_MEDICINES.find((medicine) => containsPhrase(normalizedTranscript, medicine));
  if (exact) return { matchedName: exact, soundAlike: false, confidence: 1 };

  const tokens = normalizedTranscript.split(" ").filter((token) => token.length >= 5);
  let best: ReturnType<typeof matchMedicineName> | undefined;
  for (const token of tokens) {
    const match = matchMedicineName(token);
    if (match.confidence >= 0.72 && (!best || match.confidence > best.confidence)) best = match;
  }
  return best;
}

function answerWithCodes(
  field: IntakeField,
  value: string | string[],
  pack: LanguagePack,
  codes: string[],
  additions: { confidence?: number; needsStaff?: boolean; numericValue?: number; numericScale?: number; numericUnit?: "day"; soundAlike?: boolean } = {},
) {
  const answer = makeAnswer(field, value, pack, additions);
  return { ...answer, codes };
}

export function extractStructuredAnswers(
  transcript: string,
  pack: LanguagePack,
  existingAnswers: IntakeAnswers,
  allPacks: LanguagePack[],
): Partial<IntakeAnswers> {
  const extracted: Partial<IntakeAnswers> = {};
  if (!transcript.trim()) return extracted;
  const write = (field: IntakeField, answer: IntakeAnswers[IntakeField]) => {
    if (!existingAnswers[field] && answer) extracted[field] = answer;
  };

  const location = findKey(transcript, pack.options.location, getAliases(pack, "location"));
  if (location) write("location", makeAnswer("location", location, pack, { confidence: 0.91 }));

  const duration = durationFromText(transcript, pack, allPacks);
  if (duration) {
    write("duration", makeAnswer("duration", duration.key, pack, {
      confidence: 0.92,
      numericValue: duration.amount,
      numericUnit: "day",
    }));
  } else {
    const durationKey = findKey(transcript, pack.options.duration, getAliases(pack, "duration"));
    if (durationKey) write("duration", makeAnswer("duration", durationKey, pack, { confidence: 0.88 }));
  }

  const severity = severityFromText(transcript, pack);
  if (severity) {
    write("severity", makeAnswer("severity", severity.key, pack, {
      confidence: 0.93,
      ...(severity.numericValue === undefined ? {} : { numericValue: severity.numericValue, numericScale: 10 }),
    }));
  }

  const ageValue = typeof existingAnswers.age?.value === "string" ? existingAnswers.age.value : undefined;
  const sexValue = typeof existingAnswers.sex?.value === "string" ? existingAnswers.sex.value : undefined;
  const symptomKeys = pack.options.urgent
    .filter((option) => option.key !== "infantFever" || ageValue === "infant")
    .filter((option) => option.key !== "pregnancyBleeding" || (sexValue === "female" && (ageValue === "teen" || ageValue === "adult")))
    .filter((option) => {
      const aliases = getAliases(pack, "urgent")[option.key] ?? [];
      return containsPhrase(transcript, option.label) || aliases.some((phrase) => containsPhrase(transcript, phrase));
    })
    .map((option) => option.key);
  if (symptomKeys.length > 0) write("symptoms", makeAnswer("symptoms", symptomKeys, pack, { confidence: 0.93 }));

  const medicine = matchMedicineMention(transcript);
  if (medicine) {
    write("medicines", answerWithCodes("medicines", medicine.matchedName, pack, ["MEDICINE_REPORTED"], {
      confidence: medicine.confidence,
      ...(medicine.soundAlike ? { needsStaff: true, soundAlike: true } : {}),
    }));
  } else {
    const unknownMedicine = getAliases(pack, "medicines")["unknown"] ?? [];
    const matchedUnknownMedicine = unknownMedicine.find((phrase) => containsPhrase(transcript, phrase));
    if (matchedUnknownMedicine) {
      const label = /bp|blood pressure|பிபி|बीपी|బీపీ|ಬಿಪಿ|ബിപി|বিপি|બીપી|ਬੀਪੀ|بی پی/iu.test(matchedUnknownMedicine)
        ? "BP tablets (name not confirmed)"
        : "Medicine reported (name not confirmed)";
      write("medicines", answerWithCodes("medicines", label, pack, ["MEDICINE_REPORTED"], {
        confidence: 0.58,
        needsStaff: true,
      }));
    }
  }

  const conditions = getAliases(pack, "conditions");
  const conditionCodes: string[] = [];
  const conditionLabels: string[] = [];
  const medicineTerms = getAliases(pack, "medicines")["unknown"] ?? [];
  const mentionsMedication = medicineTerms.some((phrase) => containsPhrase(transcript, phrase));
  const ambiguousSugar = resolveAmbiguousTerm(transcript, pack) === "sugar";
  const hypertensionTerms = (conditions["hypertension"] ?? []).filter((phrase) =>
    !mentionsMedication || /high|hypertension|उच्च|ഉയർന്ന|உயர்|అధిక|ಅಧಿಕ|উচ্চ|उच्च|ઉચ્ચ|ਉੱਚ|بلند/u.test(phrase),
  );
  if (hypertensionTerms.some((phrase) => containsPhrase(transcript, phrase))) {
    conditionCodes.push("CONDITION_HIGH_BLOOD_PRESSURE");
    conditionLabels.push("High blood pressure (patient-reported)");
  }
  if (!ambiguousSugar && (conditions["diabetes"] ?? []).some((phrase) => containsPhrase(transcript, phrase))) {
    conditionCodes.push("CONDITION_DIABETES");
    conditionLabels.push("Diabetes (patient-reported)");
  }
  if (conditionCodes.length > 0) {
    write("conditions", answerWithCodes("conditions", conditionLabels.join(", "), pack, conditionCodes, { confidence: 0.86 }));
  }

  const allergies = getAliases(pack, "allergies");
  if ((allergies["penicillin"] ?? []).some((phrase) => containsPhrase(transcript, phrase))) {
    write("allergies", answerWithCodes("allergies", "Penicillin allergy reported", pack, ["ALLERGY_REPORTED", "ALLERGY_PENICILLIN"], {
      confidence: 0.9,
      needsStaff: true,
    }));
  } else if (["allergic", "allergy", "allergies"].some((phrase) => containsPhrase(transcript, phrase)) && !["no allergy", "no allergies", "not allergic"].some((phrase) => containsPhrase(transcript, phrase))) {
    write("allergies", answerWithCodes("allergies", "Allergy reported (name not confirmed)", pack, ["ALLERGY_REPORTED"], {
      confidence: 0.6,
      needsStaff: true,
    }));
  }

  return extracted;
}