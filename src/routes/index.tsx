import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { DoctorSummary } from "@/components/murmur/DoctorSummary";
import { PatientIntake, type IntakeSessionState } from "@/components/murmur/PatientIntake";
import { DEMO_SCENARIOS, type DemoId } from "@/lib/murmur/demos";
import { getActiveRedFlags, getFlowFields } from "@/lib/murmur/flow";
import { getLanguagePack } from "@/lib/murmur/languages";
import { playUrgentAlertSound } from "@/lib/murmur/speech";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Murmur — Multilingual Voice-First Clinic Intake" },
      {
        name: "description",
        content:
          "Voice-first, multilingual waiting-room intake for Indian clinics with coded safety rules and a one-page doctor handover.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const [view, setView] = useState<"patient" | "doctor">("patient");
  const [doctorLanguageCode, setDoctorLanguageCode] = useState("en");
  const [session, setSession] = useState<IntakeSessionState>({
    sourceLanguageCode: "en",
    currentLanguageCode: "en",
    answers: {},
    redFlags: [],
    interpreterNeeded: false,
    soundAlikeMedicines: [],
  });

  const flowFields = useMemo(() => {
    const base = getFlowFields(
      typeof session.answers.age?.value === "string" ? session.answers.age.value : undefined,
      typeof session.answers.sex?.value === "string" ? session.answers.sex.value : undefined,
    );
    if (session.answers.clarification) {
      const idx = base.indexOf("complaint");
      if (idx >= 0) base.splice(idx + 1, 0, "clarification");
    }
    return base;
  }, [session.answers.age?.value, session.answers.sex?.value, session.answers.clarification]);

  const handleLoadDemo = (demoId: DemoId) => {
    const demo = DEMO_SCENARIOS.find((d) => d.id === demoId);
    if (!demo) return;
    const redFlags = getActiveRedFlags(demo.answers);
    setSession({
      sourceLanguageCode: demo.language,
      currentLanguageCode: demo.currentLanguage,
      answers: demo.answers,
      redFlags,
      interpreterNeeded: false,
      soundAlikeMedicines: [],
      demoTitle: demo.title,
      translatedComplaint: demo.translation,
    });
    if (redFlags.length > 0) {
      playUrgentAlertSound();
    }
    setView("doctor");
  };

  const handleOpenDoctor = () => {
    if (session.redFlags.length > 0) {
      playUrgentAlertSound();
    }
    setView("doctor");
  };

  if (view === "doctor") {
    return (
      <DoctorSummary
        answers={session.answers}
        sourceLanguage={getLanguagePack(session.sourceLanguageCode)}
        displayLanguage={getLanguagePack(doctorLanguageCode)}
        {...(session.translatedComplaint
          ? { translatedComplaint: session.translatedComplaint }
          : {})}
        redFlags={session.redFlags}
        {...(session.demoTitle ? { demoTitle: session.demoTitle } : {})}
        flowFields={flowFields}
        interpreterNeeded={session.interpreterNeeded}
        {...(session.unsupportedDialectName
          ? { unsupportedDialectName: session.unsupportedDialectName }
          : {})}
        soundAlikeMedicines={session.soundAlikeMedicines}
        onPickLanguage={setDoctorLanguageCode}
        onBackToPatient={() => setView("patient")}
        onLoadDemo={handleLoadDemo}
      />
    );
  }

  return (
    <PatientIntake
      session={session}
      onUpdateSession={(next) => {
        if (next.redFlags.length > session.redFlags.length) {
          playUrgentAlertSound();
        }
        setSession(next);
      }}
      onOpenDoctor={handleOpenDoctor}
      onLoadDemo={handleLoadDemo}
    />
  );
}
