import type { IntakeAnswers } from "./types";

export type SpeakerChange = {
  at: string;
  speaker: "patient" | "helper";
};

export type IntakeSessionState = {
  capturedAt: string;
  sourceLanguageCode: string;
  currentLanguageCode: string;
  answers: IntakeAnswers;
  redFlags: string[];
  redFlaggedAt?: string;
  interpreterNeeded: boolean;
  unsupportedDialectName?: string;
  soundAlikeMedicines: string[];
  demoTitle?: string;
  translatedComplaint?: string;
  speaker: "patient" | "helper";
  speakerChanges: SpeakerChange[];
};

export function createEmptyIntakeSession(): IntakeSessionState {
  return {
    capturedAt: new Date().toISOString(),
    sourceLanguageCode: "en",
    currentLanguageCode: "en",
    answers: {},
    redFlags: [],
    interpreterNeeded: false,
    soundAlikeMedicines: [],
    speaker: "patient",
    speakerChanges: [],
  };
}