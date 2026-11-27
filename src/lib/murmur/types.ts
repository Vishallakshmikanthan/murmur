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

export type LanguagePack = {
  code: string;
  speechCode: string;
  name: string;
  native: string;
  direction: string;
  ui: Record<string, string>;
  questions: Record<IntakeField, string>;
  options: {
    role: Record<string, string>;
    age: Record<string, string>;
    sex: Record<string, string>;
    location: Record<string, string>;
    duration: Record<string, string>;
    severity: Record<string, string>;
    allergies: Record<string, string>;
    yesNo: Record<string, string>;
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
};

export type IntakeAnswers = Partial<Record<IntakeField, IntakeAnswer>>;