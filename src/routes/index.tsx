import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

import { DoctorSummary } from "@/components/murmur/DoctorSummary";
import { PatientIntake } from "@/components/murmur/PatientIntake";
import { DEMO_SCENARIOS, type DemoId } from "@/lib/murmur/demos";
import { getActiveRedFlags, getFlowFields } from "@/lib/murmur/flow";
import { getLanguagePack } from "@/lib/murmur/languages";
import { playUrgentAlertSound } from "@/lib/murmur/speech";
import { createEmptyIntakeSession, type IntakeSessionState } from "@/lib/murmur/session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Murmur — Multilingual Voice-First Clinic Intake" },
      { property: "og:title", content: "Murmur — Multilingual Clinic Intake" },
      {
        property: "og:description",
        content: "A private, multilingual clinic intake prototype with coded safety checks and clinician handover.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "description",
        content:
          "Voice-first, multilingual waiting-room intake for Indian clinics with coded safety rules and a one-page doctor handover.",
      },
      {
        name: "twitter:title",
        content: "Murmur — Multilingual Clinic Intake",
      },
      {
        name: "twitter:description",
        content: "A private, multilingual clinic intake prototype with coded safety checks and clinician handover.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const [view, setView] = useState<"patient" | "doctor">("patient");
  const [doctorLanguageCode, setDoctorLanguageCode] = useState("en");
  const [session, setSession] = useState<IntakeSessionState>(() => createEmptyIntakeSession());
  const [liveDoctorView, setLiveDoctorView] = useState(false);
  const liveDoctorRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const sessionRef = useRef(session);

  useEffect(() => {
    const isLiveDoctor = new URLSearchParams(window.location.search).get("live") === "doctor";
    liveDoctorRef.current = isLiveDoctor;
    setLiveDoctorView(isLiveDoctor);
    if (isLiveDoctor) setView("doctor");
    if (typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel("murmur-intake-prototype-v1");
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string; source?: string; session?: IntakeSessionState }>) => {
      if (event.data.type === "request" && !isLiveDoctor) {
        channel.postMessage({ type: "session", source: "patient", session: sessionRef.current });
      }
      if (event.data.type === "session" && isLiveDoctor && event.data.source === "patient" && event.data.session) {
        setSession(event.data.session);
      }
    };
    if (isLiveDoctor) channel.postMessage({ type: "request", source: "doctor" });

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  useEffect(() => {
    sessionRef.current = session;
    if (!liveDoctorRef.current) {
      channelRef.current?.postMessage({ type: "session", source: "patient", session });
    }
  }, [session]);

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
      ...createEmptyIntakeSession(),
      capturedAt: new Date().toISOString(),
      sourceLanguageCode: demo.language,
      currentLanguageCode: demo.currentLanguage,
      answers: demo.answers,
      redFlags,
      ...(redFlags.length > 0 ? { redFlaggedAt: new Date().toISOString() } : {}),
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
        {...(session.redFlaggedAt ? { redFlaggedAt: session.redFlaggedAt } : {})}
        capturedAt={session.capturedAt}
        speakerChanges={session.speakerChanges}
        liveReadOnly={liveDoctorView}
        {...(session.demoTitle ? { demoTitle: session.demoTitle } : {})}
        flowFields={flowFields}
        interpreterNeeded={session.interpreterNeeded}
        {...(session.unsupportedDialectName
          ? { unsupportedDialectName: session.unsupportedDialectName }
          : {})}
        soundAlikeMedicines={session.soundAlikeMedicines}
        onPickLanguage={setDoctorLanguageCode}
        onBackToPatient={() => setView("patient")}
        {...(liveDoctorView ? {} : { onLoadDemo: handleLoadDemo })}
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
      onOpenLiveDoctor={() => {
        const url = new URL(window.location.href);
        url.search = "?live=doctor";
        window.open(url.toString(), "_blank", "noopener,noreferrer");
      }}
      onOpenDoctor={handleOpenDoctor}
      onLoadDemo={handleLoadDemo}
    />
  );
}
