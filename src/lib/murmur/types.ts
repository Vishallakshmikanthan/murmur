export type IntakeField =
  | "role"
  | "age"
  | "sex"
  | "complaint"
  | "location"
  | "duration"
  | "severity"
  | "symptoms"
  | "allergies"
  | "medicines"
  | "conditions"
  | "pregnancy"
  | "clarification";

export type UrgentOption = {
  key: string;
  concept: string;
  label: string;
};

export type LanguagePackUI = {
  chooseLanguage: string;
  sayLanguage: string;
  patient: string;
  doctor: string;
  demo: string;
  tryDemo: string;
  tapOrSpeak: string;
  voiceUnavailable: string;
  heard: string;
  correct: string;
  change: string;
  listen: string;
  notSure: string;
  none: string;
  skip: string;
  callStaff: string;
  continue: string;
  handover: string;
  patientReported: string;
  urgentNotice: string;
  summary: string;
  redFlags: string;
  unclear: string;
  originalWords: string;
  translation: string;
  translationPending: string;
  noAudioSaved: string;
  prototypeNote: string;
  staffHasDetails: string;
  helper: string;
  readBack: string;
  language: string;
  choose: string;
  today: string;
};

export type LanguagePack = {
  code: string;
  speechCode: string;
  name: string;
  native: string;
  direction: string;
  ui: LanguagePackUI;
  questions: Record<IntakeField, string>;
  options: {
    role: Record<string, string>;
    age: Record<string, string>;
    sex: Record<string, string>;
    location: Record<string, string>;
    duration: Record<string, string>;
    severity: Record<string, string>;
    allergies: Record<string, string>;
    yesNo: {
      yes: string;
      no: string;
      unknown: string;
    };
    urgent: UrgentOption[];
    clarity: Record<string, string[]>;
  };
  numberWords: string[];
  durationUnits: string[];
  ambiguousTerms: Record<string, string[]>;
};

export type IntakeAnswer = {
  value: string | string[];
  codes: string[];
  context?: string;
  needsStaff?: boolean;
  confidence?: number;
  corrected?: boolean;
  numericValue?: number;
  numericScale?: number;
  numericUnit?: "day";
  soundAlike?: boolean;
};

export type IntakeAnswers = Partial<Record<IntakeField, IntakeAnswer>>;
