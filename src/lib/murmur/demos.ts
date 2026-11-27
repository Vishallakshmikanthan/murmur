import type { IntakeAnswers } from "./types";

export type DemoId = "tamil" | "hindi" | "bengali";

export type DemoScenario = {
  id: DemoId;
  title: string;
  language: string;
  currentLanguage: string;
  complaint: string;
  translation: string;
  answers: IntakeAnswers;
  correctionNote?: string;
  journeyNote: string;
  urgent: boolean;
};

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "tamil",
    title: "Tamil · “gas” clarified as chest pressure",
    language: "ta",
    currentLanguage: "ta",
    complaint: "வயிற்றில் gas மாதிரி இருக்கு, மார்பும் கனமாக அழுத்துகிறது.",
    translation: "The patient says there is gas-like discomfort and heavy pressure in the chest.",
    journeyNote: "The word “gas” was clarified. The patient selected heavy chest pressure.",
    urgent: true,
    answers: {
      role: { value: "helper", codes: ["ROLE_HELPER"] },
      age: { value: "adult", codes: ["AGE_ADULT"] },
      sex: { value: "male", codes: ["SEX_MALE"] },
      complaint: { value: "வயிற்றில் gas மாதிரி இருக்கு, மார்பும் கனமாக அழுத்துகிறது.", codes: [] },
      clarification: { value: "2", context: "gas", codes: ["SYMPTOM_CHEST_PRESSURE"] },
      location: { value: "chest", codes: ["BODY_LOCATION_CHEST"] },
      duration: { value: "severalDays", codes: ["DURATION_DAYS"] },
      severity: { value: "strong", codes: ["SEVERITY_STRONG"] },
      symptoms: { value: ["chestPressure"], codes: ["SYMPTOM_CHEST_PRESSURE"] },
      allergies: { value: "unsure", codes: ["ALLERGY_UNCONFIRMED"] },
      medicines: { value: "BP tablet (name not confirmed)", codes: ["MEDICINE_REPORTED"], needsStaff: true },
      conditions: { value: "Not shared", codes: [], needsStaff: true },
    },
  },
  {
    id: "hindi",
    title: "Hindi · low-confidence retry and correction",
    language: "hi",
    currentLanguage: "hi",
    complaint: "मेरे सिर में दर्द है और चक्कर आते हैं।",
    translation: "The patient reports a headache and dizziness.",
    journeyNote: "A low-confidence duration was asked again. The patient corrected two days to three days.",
    correctionNote: "Duration corrected from 2 days to 3 days during read-back.",
    urgent: false,
    answers: {
      role: { value: "self", codes: ["ROLE_PATIENT"] },
      age: { value: "adult", codes: ["AGE_ADULT"] },
      sex: { value: "female", codes: ["SEX_FEMALE"] },
      complaint: { value: "मेरे सिर में दर्द है और चक्कर आते हैं।", codes: [] },
      location: { value: "head", codes: ["BODY_LOCATION_HEAD"] },
      duration: { value: "severalDays", codes: ["DURATION_DAYS"], confidence: 0.92, corrected: true },
      severity: { value: "moderate", codes: ["SEVERITY_MODERATE"] },
      symptoms: { value: [], codes: [] },
      allergies: { value: "none", codes: ["ALLERGY_NONE_REPORTED"] },
      medicines: { value: "BP की दवा", codes: ["MEDICINE_REPORTED"] },
      conditions: { value: "उच्च रक्तचाप", codes: ["CONDITION_REPORTED"] },
      pregnancy: { value: "unknown", codes: ["PREGNANCY_UNCLEAR"], needsStaff: true },
    },
  },
  {
    id: "bengali",
    title: "Bengali → English · language switch",
    language: "bn",
    currentLanguage: "en",
    complaint: "পেটে গ্যাস আর ফাঁপা লাগছে।",
    translation: "The patient reports gas-like discomfort and bloating in the abdomen.",
    journeyNote: "The patient began in Bengali and switched to English mid-session. Earlier answers were kept.",
    urgent: false,
    answers: {
      role: { value: "helper", codes: ["ROLE_HELPER"] },
      age: { value: "older", codes: ["AGE_OLDER_ADULT"] },
      sex: { value: "male", codes: ["SEX_MALE"] },
      complaint: { value: "পেটে গ্যাস আর ফাঁপা লাগছে।", codes: [] },
      clarification: { value: "1", context: "gas", codes: ["SYMPTOM_BLOATING"] },
      location: { value: "stomach", codes: ["BODY_LOCATION_ABDOMEN"] },
      duration: { value: "oneDay", codes: ["DURATION_TODAY"] },
      severity: { value: "mild", codes: ["SEVERITY_MILD"] },
      symptoms: { value: [], codes: [] },
      allergies: { value: "none", codes: ["ALLERGY_NONE_REPORTED"] },
      medicines: { value: "None reported", codes: [] },
      conditions: { value: "Diabetes", codes: ["CONDITION_REPORTED"] },
    },
  },
];