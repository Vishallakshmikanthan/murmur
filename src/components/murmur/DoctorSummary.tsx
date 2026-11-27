import { AlertTriangle, ArrowLeft, CheckCircle2, Languages, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { answerLabel, listUnclearFields } from "@/lib/murmur/flow";
import type { LanguagePack } from "@/lib/murmur/types";
import type { IntakeAnswers, IntakeField } from "@/lib/murmur/types";

type DoctorSummaryProps = {
  answers: IntakeAnswers;
  sourceLanguage: LanguagePack;
  displayLanguage: LanguagePack;
  translatedComplaint?: string;
  redFlags: string[];
  demoTitle?: string;
  flowFields: IntakeField[];
  onPickLanguage: (code: string) => void;
  onBackToPatient: () => void;
};

const SUMMARY_FIELDS: IntakeField[] = [
  "role",
  "age",
  "sex",
  "location",
  "duration",
  "severity",
  "symptoms",
  "allergies",
  "medicines",
  "conditions",
  "pregnancy",
];

export function DoctorSummary({
  answers,
  sourceLanguage,
  displayLanguage,
  translatedComplaint,
  redFlags,
  demoTitle,
  flowFields,
  onPickLanguage,
  onBackToPatient,
}: DoctorSummaryProps) {
  const unclear = listUnclearFields(answers, flowFields);
  const complaint = answers.complaint;
  const complaintText = typeof complaint?.value === "string" ? complaint.value : undefined;
  const clarification = answers.clarification;
  const clarityText = answerLabel("clarification", clarification, displayLanguage);

  return (
    <main className="murmur-main doctor-main" dir={displayLanguage.direction}>
      <div className="doctor-heading">
        <div>
          <p className="eyebrow">{displayLanguage.ui.patientReported}</p>
          <h1>{displayLanguage.ui.summary}</h1>
          {demoTitle ? <p className="demo-context">{demoTitle}</p> : null}
        </div>
        <Button className="secondary-action" variant="outline" onClick={onBackToPatient}>
          <ArrowLeft aria-hidden="true" /> {displayLanguage.ui.patient}
        </Button>
      </div>

      <section className="summary-language-band" aria-label={displayLanguage.ui.language}>
        <div className="language-band-label">
          <Languages aria-hidden="true" />
          <span>{displayLanguage.ui.language}</span>
        </div>
        <div className="summary-language-list">
          {[
            "en",
            "hi",
            "ta",
            "te",
            "kn",
            "ml",
            "bn",
            "mr",
            "gu",
            "pa",
            "ur",
          ].map((code) => {
            const option = getLanguageOption(code);
            if (!option) return null;
            return (
              <Button
                key={code}
                variant={displayLanguage.code === code ? "default" : "outline"}
                className="language-chip"
                aria-pressed={displayLanguage.code === code}
                onClick={() => onPickLanguage(code)}
              >
                {option.native}
              </Button>
            );
          })}
        </div>
      </section>

      {redFlags.length > 0 ? (
        <section className="summary-alert" aria-live="assertive">
          <div className="summary-alert-title">
            <AlertTriangle aria-hidden="true" />
            <h2>{displayLanguage.ui.redFlags}</h2>
          </div>
          <ul>
            {redFlags.map((concept) => (
              <li key={concept}>{getFlagLabel(concept, displayLanguage)}</li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="summary-status">
          <CheckCircle2 aria-hidden="true" />
          <span>{displayLanguage.ui.patientReported}</span>
        </section>
      )}

      <section className="complaint-section">
        <div className="section-label-row">
          <h2>{displayLanguage.ui.originalWords}</h2>
          <span className="language-source">{sourceLanguage.native}</span>
        </div>
        <blockquote>{complaintText || displayLanguage.ui.unclear}</blockquote>
        <div className="translation-row">
          <span className="translation-label">{displayLanguage.ui.translation}</span>
          <p>{translatedComplaint || displayLanguage.ui.translationPending}</p>
        </div>
      </section>

      <section className="summary-details" aria-label={displayLanguage.ui.summary}>
        {SUMMARY_FIELDS.map((field) => {
          const answer = answers[field];
          if (!answer) return null;
          const label = answerLabel(field, answer, displayLanguage);
          return (
            <article className="summary-row" key={field}>
              <div className="summary-row-label">{displayLanguage.questions[field]}</div>
              <div className="summary-row-value">
                <span>{label || displayLanguage.ui.unclear}</span>
                {answer.needsStaff ? <small>{displayLanguage.ui.unclear}</small> : null}
              </div>
            </article>
          );
        })}
        {clarityText ? (
          <article className="summary-row">
            <div className="summary-row-label">{displayLanguage.questions.clarification}</div>
            <div className="summary-row-value"><span>{clarityText}</span></div>
          </article>
        ) : null}
      </section>

      <section className="unclear-section">
        <h2>{displayLanguage.ui.unclear}</h2>
        {unclear.length > 0 ? (
          <ul className="unclear-list">
            {unclear.map((field) => (
              <li key={field}>{displayLanguage.questions[field]}</li>
            ))}
          </ul>
        ) : (
          <p>{displayLanguage.ui.none}</p>
        )}
      </section>

      <footer className="summary-footer">
        <UserRound aria-hidden="true" />
        <span>{displayLanguage.ui.patientReported}</span>
      </footer>
    </main>
  );
}

function getLanguageOption(code: string): { native: string } | undefined {
  const names: Record<string, string> = {
    en: "English",
    hi: "हिन्दी",
    ta: "தமிழ்",
    te: "తెలుగు",
    kn: "ಕನ್ನಡ",
    ml: "മലയാളം",
    bn: "বাংলা",
    mr: "मराठी",
    gu: "ગુજરાતી",
    pa: "ਪੰਜਾਬੀ",
    ur: "اردو",
  };
  const native = names[code];
  return native ? { native } : undefined;
}

function getFlagLabel(concept: string, pack: LanguagePack): string {
  return pack.options.urgent.find((item) => item.concept === concept)?.label ?? concept;
}