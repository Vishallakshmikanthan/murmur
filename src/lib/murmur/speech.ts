import type { IntakeField, LanguagePack } from "./types";

const NATIVE_DIGIT_RANGES: Array<[number, number]> = [
  [0x0966, 0x096f], // Devanagari (Hindi, Marathi)
  [0x09e6, 0x09ef], // Bengali
  [0x0a66, 0x0a6f], // Gurmukhi (Punjabi)
  [0x0ae6, 0x0aef], // Gujarati
  [0x0b66, 0x0b6f], // Oriya
  [0x0be6, 0x0bef], // Tamil
  [0x0c66, 0x0c6f], // Telugu
  [0x0ce6, 0x0cef], // Kannada
  [0x0d66, 0x0d6f], // Malayalam
  [0x0660, 0x0669], // Arabic-Indic
  [0x06f0, 0x06f9], // Extended Arabic-Indic (Urdu)
];

export function normalizeSpokenNumbers(text: string, packs: LanguagePack[]): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    let replaced = ch;
    for (const [start, end] of NATIVE_DIGIT_RANGES) {
      if (code >= start && code <= end) {
        replaced = String(code - start);
        break;
      }
    }
    out += replaced;
  }

  let normalized = out.toLocaleLowerCase();
  for (const pack of packs) {
    pack.numberWords.forEach((word, digit) => {
      if (!word) return;
      const escaped = word.toLocaleLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      normalized = normalized.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, "gi"), `$1${digit}`);
    });
  }
  return normalized.trim();
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min((dp[j] ?? 0) + 1, (dp[j - 1] ?? 0) + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n] ?? 0;
}

export function fuzzyScore(query: string, target: string): number {
  const q = query.toLocaleLowerCase().trim();
  const t = target.toLocaleLowerCase().trim();
  if (!q || !t) return 0;
  if (q === t) return 1;
  if (t.includes(q) || q.includes(t)) return 0.9;
  const dist = levenshtein(q, t);
  const maxLen = Math.max(q.length, t.length);
  return Math.max(0, 1 - dist / maxLen);
}

export function matchSpokenLanguage(
  transcript: string,
  packs: LanguagePack[],
): LanguagePack | undefined {
  const normalized = transcript.toLocaleLowerCase().trim();
  if (!normalized) return undefined;

  const aliases: Record<string, string[]> = {
    en: ["english", "inglish", "angrezi", "angreji"],
    hi: ["hindi", "हिन्दी", "हिंदी", "hindee"],
    ta: ["tamil", "தமிழ்", "tamizh"],
    te: ["telugu", "తెలుగు"],
    kn: ["kannada", "ಕನ್ನಡ"],
    ml: ["malayalam", "മലയാളം"],
    bn: ["bengali", "bangla", "বাংলা"],
    mr: ["marathi", "मराठी"],
    gu: ["gujarati", "ગુજરાતી"],
    pa: ["punjabi", "ਪੰਜਾਬੀ"],
    ur: ["urdu", "اردو"],
  };

  let bestPack: LanguagePack | undefined;
  let bestScore = 0.55;

  for (const pack of packs) {
    const candidates = [pack.name, pack.native, ...(aliases[pack.code] ?? [])];
    for (const candidate of candidates) {
      const score = fuzzyScore(normalized, candidate);
      if (score > bestScore) {
        bestScore = score;
        bestPack = pack;
      }
    }
  }
  return bestPack;
}

export const COMMON_OPD_MEDICINES = [
  "Metformin",
  "Amlodipine",
  "Atenolol",
  "Telmisartan",
  "Losartan",
  "Atorvastatin",
  "Aspirin",
  "Paracetamol",
  "Ibuprofen",
  "Omeprazole",
  "Pantoprazole",
  "Glimepiride",
  "Glipizide",
  "Glyburide",
  "Insulin",
  "Salbutamol",
  "Cetirizine",
  "Azithromycin",
  "Amoxicillin",
  "Clopidogrel",
  "Thyroxine",
];

export type MedicineMatch = {
  matchedName: string;
  soundAlike: boolean;
  confidence: number;
};

export function matchMedicineName(transcript: string): MedicineMatch {
  const clean = transcript.trim();
  if (!clean) return { matchedName: transcript, soundAlike: false, confidence: 0 };

  let best = "";
  let bestScore = 0;
  let runnerUpScore = 0;

  for (const med of COMMON_OPD_MEDICINES) {
    const score = fuzzyScore(clean, med);
    if (score > bestScore) {
      runnerUpScore = bestScore;
      bestScore = score;
      best = med;
    } else if (score > runnerUpScore) {
      runnerUpScore = score;
    }
  }

  if (bestScore >= 0.72) {
    const soundAlikePair = ["Glipizide", "Glyburide"].includes(best);
    const soundAlike = soundAlikePair || bestScore < 0.92 || bestScore - runnerUpScore < 0.12;
    return { matchedName: best, soundAlike, confidence: bestScore };
  }

  return { matchedName: clean, soundAlike: true, confidence: bestScore };
}

export function isAffirmative(transcript: string, pack: LanguagePack): boolean {
  const norm = transcript.toLocaleLowerCase().trim();
  const positives = [
    "yes",
    "correct",
    "ok",
    "okay",
    "right",
    "haan",
    "ha",
    "ji",
    "sahi",
    "aama",
    "aamam",
    "seri",
    "sari",
    "avunu",
    "houdu",
    "athe",
    "hyan",
    "ho",
    pack.ui.correct.toLocaleLowerCase(),
    pack.options.yesNo.yes?.toLocaleLowerCase() ?? "",
  ].filter(Boolean);
  return positives.some((p) => norm.includes(p));
}

export function isNegative(transcript: string, pack: LanguagePack): boolean {
  const norm = transcript.toLocaleLowerCase().trim();
  const negatives = [
    "no",
    "wrong",
    "change",
    "nahi",
    "na",
    "galat",
    "illa",
    "illai",
    "ledu",
    "kadu",
    "alla",
    pack.ui.change.toLocaleLowerCase(),
    pack.options.yesNo.no?.toLocaleLowerCase() ?? "",
  ].filter(Boolean);
  return negatives.some((n) => norm.includes(n));
}

export function matchSpokenOption(
  field: IntakeField,
  transcript: string,
  pack: LanguagePack,
  allPacks: LanguagePack[],
): { key: string; confidence: number } | undefined {
  const norm = normalizeSpokenNumbers(transcript, allPacks);
  if (!norm) return undefined;

  if (field === "duration") {
    if (
      /\b(0|1|today|aaj|innu|indu|eroju|aajke)\b/i.test(norm) &&
      !/\b(week|month)\b/i.test(norm)
    ) {
      return { key: "oneDay", confidence: 0.85 };
    }
    if (/\b(2|3|4|5|6|days|din|naal|roz)\b/i.test(norm)) {
      return { key: "severalDays", confidence: 0.86 };
    }
    if (/\b(week|hafta|vaaram|7)\b/i.test(norm)) {
      return { key: "week", confidence: 0.85 };
    }
    if (/\b(month|mahina|maasam|30)\b/i.test(norm)) {
      return { key: "month", confidence: 0.85 };
    }
  }

  const optionMap =
    field === "pregnancy"
      ? pack.options.yesNo
      : (pack.options[field as keyof LanguagePack["options"]] as
          Record<string, string> | undefined);

  if (!optionMap || Array.isArray(optionMap)) return undefined;

  let bestKey: string | undefined;
  let bestScore = 0.52;

  for (const [key, label] of Object.entries(optionMap)) {
    const score = Math.max(fuzzyScore(norm, label), fuzzyScore(norm, key));
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }

  return bestKey ? { key: bestKey, confidence: bestScore } : undefined;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w["SpeechRecognition"] || w["webkitSpeechRecognition"]);
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let speakTimeoutId: number | null = null;

export function pickBestVoice(speechCode: string): SpeechSynthesisVoice | undefined {
  if (!isSpeechSynthesisSupported()) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;

  const exact = voices.find((v) => v.lang.toLowerCase() === speechCode.toLowerCase());
  if (exact) return exact;

  const prefix = speechCode.split("-")[0]?.toLowerCase() ?? "";
  const sameLang = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
  if (sameLang) return sameLang;

  const indianEnglish = voices.find((v) => v.lang.toLowerCase() === "en-in");
  if (indianEnglish) return indianEnglish;

  return voices.find((v) => v.default) ?? voices[0];
}

export function speakText(
  text: string,
  speechCode: string,
  slow = false,
  onStateChange?: (speaking: boolean) => void,
): void {
  if (!isSpeechSynthesisSupported() || !text.trim()) return;
  try {
    if (speakTimeoutId !== null) {
      window.clearTimeout(speakTimeoutId);
      speakTimeoutId = null;
    }
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }

    const startUtterance = () => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = speechCode;
      const voice = pickBestVoice(speechCode);
      if (voice) {
        utterance.voice = voice;
      }
      utterance.rate = slow ? 0.76 : 0.94;
      utterance.pitch = 1;
      utterance.volume = 1;
      utterance.onstart = () => onStateChange?.(true);
      utterance.onend = () => onStateChange?.(false);
      utterance.onerror = () => onStateChange?.(false);
      window.speechSynthesis.speak(utterance);
    };

    // Short delay avoids Chrome/Edge bug where cancel() swallows an immediate speak()
    speakTimeoutId = window.setTimeout(startUtterance, 50);
  } catch {
    onStateChange?.(false);
  }
}

export function stopSpeaking(): void {
  if (speakTimeoutId !== null) {
    window.clearTimeout(speakTimeoutId);
    speakTimeoutId = null;
  }
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function playUrgentAlertSound(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (startOffset: number, freq: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + 0.24);
    };
    playTone(0, 880);
    playTone(0.28, 1046.5);
  } catch {
    // AudioContext may be blocked before user gesture
  }
}
