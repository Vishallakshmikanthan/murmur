import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileJson,
  Globe,
  Languages,
  Printer,
  UserRound,
  Volume2,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DEMO_SCENARIOS, type DemoId } from "@/lib/murmur/demos";
import { answerLabel, listUnclearFields } from "@/lib/murmur/flow";
import { playUrgentAlertSound } from "@/lib/murmur/speech";
import { buildFhirBundle, buildPatientSummaryText, downloadJsonFile } from "@/lib/murmur/export";
import type { SpeakerChange } from "@/lib/murmur/session";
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
  interpreterNeeded?: boolean;
  unsupportedDialectName?: string;
  soundAlikeMedicines?: string[];
  capturedAt?: string;
  redFlaggedAt?: string;
  speakerChanges?: SpeakerChange[];
  liveReadOnly?: boolean;
  onPickLanguage: (code: string) => void;
  onBackToPatient: () => void;
  onLoadDemo?: (demoId: DemoId) => void;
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
  interpreterNeeded,
  unsupportedDialectName,
  soundAlikeMedicines,
  capturedAt,
  redFlaggedAt,
  speakerChanges = [],
  liveReadOnly = false,
  onPickLanguage,
  onBackToPatient,
  onLoadDemo,
}: DoctorSummaryProps) {
  const [showCodes, setShowCodes] = useState(true);
  const [copyStatus, setCopyStatus] = useState("");
  const unclear = listUnclearFields(answers, flowFields);
  const complaint = answers.complaint;
  const complaintText = typeof complaint?.value === "string" ? complaint.value : undefined;
  const clarification = answers.clarification;
  const clarityText = answerLabel("clarification", clarification, displayLanguage);
  const timestamp = capturedAt ?? new Date().toISOString();
  const formattedTimestamp = new Intl.DateTimeFormat(displayLanguage.code, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
  const bundle = buildFhirBundle(answers, timestamp);

  const copyToClipboard = async (value: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const field = document.createElement("textarea");
        field.value = value;
        field.setAttribute("readonly", "true");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Clipboard unavailable");
      }
      setCopyStatus(`${label} copied`);
    } catch {
      setCopyStatus("Copy unavailable on this device");
    }
  };

  return (
    <main className="murmur-main doctor-main" dir={displayLanguage.direction}>
      <div className="doctor-heading">
        <div>
          <p className="eyebrow">{displayLanguage.ui.patientReported}</p>
          <h1>{displayLanguage.ui.summary}</h1>
          {demoTitle ? <p className="demo-context">{demoTitle}</p> : null}
          {liveReadOnly ? <p className="live-sync-label">Live patient session</p> : null}
          <p className="summary-captured-at">Captured · {formattedTimestamp}</p>
        </div>
        <div className="doctor-actions">
          <Button type="button" variant="outline" size="sm" onClick={() => setShowCodes((v) => !v)}>
            <Code2 aria-hidden="true" />
            <span>{showCodes ? "Hide codes" : "Show codes"}</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            <span>Print</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void copyToClipboard(buildPatientSummaryText(answers, displayLanguage, timestamp), "Summary")}
          >
            <Copy aria-hidden="true" />
            <span>Copy summary</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void copyToClipboard(JSON.stringify(bundle, null, 2), "FHIR JSON")}
          >
            <FileJson aria-hidden="true" />
            <span>Copy FHIR JSON</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadJsonFile("murmur-fhir-bundle.json", bundle)}
          >
            <Download aria-hidden="true" />
            <span>Download FHIR</span>
          </Button>
          {!liveReadOnly ? (
            <Button className="secondary-action" variant="outline" onClick={onBackToPatient}>
              <ArrowLeft aria-hidden="true" /> {displayLanguage.ui.patient}
            </Button>
          ) : null}
          {copyStatus ? <span className="copy-status" role="status">{copyStatus}</span> : null}
          {liveReadOnly ? null : (
            <span className="export-note">Local prototype export · no hospital system connected</span>
          )}
        </div>
      </div>

      <section className="summary-language-band" aria-label={displayLanguage.ui.language}>
        <div className="language-band-label">
          <Languages aria-hidden="true" />
          <span>{displayLanguage.ui.language}</span>
        </div>
        <div className="summary-language-list">
          {["en", "hi", "ta", "te", "kn", "ml", "bn", "mr", "gu", "pa", "ur"].map((code) => {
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

      {onLoadDemo ? (
        <section className="doctor-demo-bar" aria-label={displayLanguage.ui.demo}>
          <span className="doctor-demo-label">{displayLanguage.ui.demo}:</span>
          <div className="summary-language-list">
            {DEMO_SCENARIOS.map((demo) => (
              <Button
                key={demo.id}
                variant={demoTitle === demo.title ? "default" : "outline"}
                size="sm"
                className="language-chip"
                onClick={() => onLoadDemo(demo.id)}
              >
                {demo.title}
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {interpreterNeeded ? (
        <section className="interpreter-alert">
          <Globe aria-hidden="true" />
          <div>
            <strong>Interpreter needed</strong>
            <span>
              {" "}
              — Pictogram mode used
              {unsupportedDialectName ? ` (${unsupportedDialectName})` : ""}
            </span>
          </div>
        </section>
      ) : null}

      {redFlags.length > 0 ? (
        <section className="summary-alert" aria-live="assertive">
          <div className="summary-alert-title">
            <AlertTriangle aria-hidden="true" />
            <h2>{displayLanguage.ui.redFlags}</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="alert-sound-btn"
              onClick={() => playUrgentAlertSound()}
            >
              <Volume2 aria-hidden="true" />
              <span>Alert sound</span>
            </Button>
          </div>
          <ul>
            {redFlags.map((concept) => (
              <li key={concept}>
                {getFlagLabel(concept, displayLanguage)}
                {showCodes ? <code className="concept-code">{concept}</code> : null}
              </li>
            ))}
          </ul>
          <p className="red-flag-time">
            Flagged · {redFlaggedAt ? new Date(redFlaggedAt).toLocaleString() : formattedTimestamp}
          </p>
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
                {field === "medicines" && soundAlikeMedicines && soundAlikeMedicines.length > 0 ? (
                  <small>
                    Sound-alike medicine — confirm with patient ({soundAlikeMedicines.join(", ")})
                  </small>
                ) : null}
                {answer.corrected ? <small>Corrected during read-back</small> : null}
                {showCodes && answer.codes.length > 0 ? (
                  <div className="concept-code-row">
                    {answer.codes.map((code) => (
                      <code key={code} className="concept-code">
                        {code}
                      </code>
                    ))}
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
        {clarityText ? (
          <article className="summary-row">
            <div className="summary-row-label">{displayLanguage.questions.clarification}</div>
            <div className="summary-row-value">
              <span>{clarityText}</span>
            </div>
          </article>
        ) : null}
      </section>

      {speakerChanges.length > 0 ? (
        <section className="speaker-history" aria-label="Speaker handoffs">
          <h2>Speaker handoffs</h2>
          <ul>
            {speakerChanges.map((change, index) => (
              <li key={`${change.at}-${index}`}>
                {change.speaker === "helper" ? "A helper took over" : "The patient resumed speaking"}
                <time dateTime={change.at}> · {new Date(change.at).toLocaleTimeString()}</time>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
