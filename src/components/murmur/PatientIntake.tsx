import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  Languages,
  Mic,
  MicOff,
  MonitorUp,
  PhoneCall,
  Pill,
  Play,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BodyMap } from "@/components/murmur/BodyMap";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DEMO_SCENARIOS, type DemoId } from "@/lib/murmur/demos";
import {
  answerLabel,
  clarificationConcept,
  getActiveRedFlags,
  getFlowFields,
  getUrgentOptions,
  makeAnswer,
  resolveAmbiguousTerm,
} from "@/lib/murmur/flow";
import { LANGUAGE_PACKS, getLanguagePack } from "@/lib/murmur/languages";
import { extractStructuredAnswers, matchMedicineMention } from "@/lib/murmur/extract";
import { createEmptyIntakeSession, type IntakeSessionState } from "@/lib/murmur/session";
import {
  isAffirmative,
  isNegative,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  matchMedicineName,
  matchSpokenLanguage,
  matchSpokenOption,
  speakText,
  stopSpeaking,
} from "@/lib/murmur/speech";
import type { IntakeAnswer, IntakeAnswers, IntakeField, LanguagePack } from "@/lib/murmur/types";
import { QRCodeSVG } from "qrcode.react";

type PatientIntakeProps = {
  session: IntakeSessionState;
  onUpdateSession: (next: IntakeSessionState) => void;
  onOpenDoctor: () => void;
  onOpenLiveDoctor: () => void;
  onLoadDemo: (demoId: DemoId) => void;
};

type Phase = "language" | "question" | "confirm" | "readback" | "handover" | "urgent";

type PendingConfirm = {
  field: IntakeField;
  answer: IntakeAnswer;
  displayLabel: string;
  extraClarifyTerm?: string;
  soundAlikeMed?: string;
  autoAnswers?: Partial<IntakeAnswers>;
};

type SpeechRecInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal?: boolean }>;
};

type VoiceOrbProps = {
  label: string;
  listening: boolean;
  speaking: boolean;
  amplitude?: number;
  thinking?: boolean;
  onClick: () => void;
};

function VoiceOrb({ label, listening, speaking, amplitude = 0, thinking = false, onClick }: VoiceOrbProps) {
  const activityClass = listening ? "voice-orb-listening" : speaking ? "voice-orb-speaking" : thinking ? "voice-orb-thinking" : "";
  const amplitudeClass = amplitude > 0.62 ? "voice-orb-level-high" : amplitude > 0.24 ? "voice-orb-level-mid" : "";
  return (
    <Button
      type="button"
      variant="ghost"
      className={`mic-hero-btn voice-orb ${activityClass} ${amplitudeClass}`}
      onClick={onClick}
      aria-label={label}
      aria-pressed={listening}
    >
      {listening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
      <span className="sr-only">{label}</span>
    </Button>
  );
}

function hapticTap(): void {
  if (typeof navigator !== "undefined") navigator.vibrate?.(12);
}

const VOICE_SAMPLES_BY_LANG: Record<string, Record<string, string[]>> = {
  en: {
    complaint: ["I have gas and heavy chest pain", "Headache and dizziness for 3 days"],
    duration: ["3 days", "Today", "About a week"],
    medicines: ["Metformn", "Amlodipine", "BP tablet"],
    conditions: ["BP and Sugar", "Asthma"],
  },
  ta: {
    complaint: ["வயிற்றில் gas மாதிரி இருக்கு, மார்பும் கனமாக அழுத்துகிறது."],
    duration: ["௩ நாட்கள்", "இன்று"],
    medicines: ["Metformn", "BP tablet"],
    conditions: ["சர்க்கரை நோய்"],
  },
  hi: {
    complaint: ["मेरे सिर में दर्द है और चक्कर आते हैं।", "पेट में गैस और जलन है"],
    duration: ["तीन दिन", "आज"],
    medicines: ["BP की दवा", "Metformn"],
    conditions: ["उच्च रक्तचाप"],
  },
  bn: {
    complaint: ["পেটে গ্যাস আর ফাঁপা লাগছে।"],
    duration: ["আজ", "৩ দিন"],
    medicines: ["Metformin"],
    conditions: ["Diabetes"],
  },
};

function getFieldIcon(field: IntakeField) {
  switch (field) {
    case "role":
      return <Users className="field-icon" aria-hidden="true" />;
    case "age":
    case "sex":
      return <User className="field-icon" aria-hidden="true" />;
    case "duration":
      return <Clock className="field-icon" aria-hidden="true" />;
    case "severity":
      return <Activity className="field-icon" aria-hidden="true" />;
    case "symptoms":
      return <AlertTriangle className="field-icon" aria-hidden="true" />;
    case "medicines":
      return <Pill className="field-icon" aria-hidden="true" />;
    default:
      return <Sparkles className="field-icon" aria-hidden="true" />;
  }
}

export function PatientIntake({
  session,
  onUpdateSession,
  onOpenDoctor,
  onOpenLiveDoctor,
  onLoadDemo,
}: PatientIntakeProps) {
  const pack = useMemo(
    () => getLanguagePack(session.currentLanguageCode),
    [session.currentLanguageCode],
  );
  const [phase, setPhase] = useState<Phase>("language");
  const [stepIndex, setStepIndex] = useState(0);
  const [clarifyTerm, setClarifyTerm] = useState<string | undefined>(undefined);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | undefined>(undefined);
  const [editingFromReadback, setEditingFromReadback] = useState(false);

  const [listening, setListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micAmplitude, setMicAmplitude] = useState(0);
  const [muted, setMuted] = useState(false);
  const [caption, setCaption] = useState("");
  const [freeText, setFreeText] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [retryCount, setRetryCount] = useState(0);
  const [showTapFallback, setShowTapFallback] = useState(false);
  const [silencePrompted, setSilencePrompted] = useState(false);
  const [silenceLeft, setSilenceLeft] = useState(8);
  const [q1SecondsLeft, setQ1SecondsLeft] = useState(30);
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false);
  const [pictogramMode, setPictogramMode] = useState(false);
  const [dialectInput, setDialectInput] = useState("");
  const [showDialectBox, setShowDialectBox] = useState(false);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [qrValue, setQrValue] = useState("");
  const [activeWalkthrough, setActiveWalkthrough] = useState<{
    demoId: DemoId;
    step: number;
  } | null>(null);

  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const silenceTickRef = useRef<number | null>(null);
  const q1TimerRef = useRef<number | null>(null);

  const [speechAvailable, setSpeechAvailable] = useState(false);

  useEffect(() => {
    setSpeechAvailable(isSpeechRecognitionSupported());
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  useEffect(() => {
    if (!listening || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicAmplitude(0);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | undefined;
    let audioContext: AudioContext | undefined;
    let animationFrame = 0;
    let lastSampleAt = 0;

    const monitorLevel = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (!window.AudioContext) return;
        audioContext = new window.AudioContext();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        audioContext.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);

        const sample = (now: number) => {
          if (now - lastSampleAt >= 100) {
            analyser.getByteTimeDomainData(samples);
            const meanSquare = samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length;
            if (!cancelled) setMicAmplitude(Math.min(1, Math.sqrt(meanSquare) * 3.5));
            lastSampleAt = now;
          }
          animationFrame = window.requestAnimationFrame(sample);
        };

        animationFrame = window.requestAnimationFrame(sample);
      } catch {
        if (!cancelled) setMicAmplitude(0);
      }
    };

    void monitorLevel();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(animationFrame);
      stream?.getTracks().forEach((track) => track.stop());
      if (audioContext) void audioContext.close();
    };
  }, [listening]);

  const say = useCallback(
    (text: string, slow = false, speechCodeOverride?: string) => {
      if (muted) return;
      if (!isSpeechSynthesisSupported()) {
        setCaption(text);
        setIsSpeaking(false);
        return;
      }
      speakText(text, speechCodeOverride ?? pack.speechCode, slow, setIsSpeaking);
    },
    [muted, pack.speechCode],
  );

  const flowFields = useMemo(() => {
    const base = getFlowFields(
      typeof session.answers.age?.value === "string" ? session.answers.age.value : undefined,
      typeof session.answers.sex?.value === "string" ? session.answers.sex.value : undefined,
    );
    if (clarifyTerm || session.answers.clarification) {
      const complaintIdx = base.indexOf("complaint");
      if (complaintIdx >= 0) {
        base.splice(complaintIdx + 1, 0, "clarification");
      }
    }
    return base;
  }, [
    session.answers.age?.value,
    session.answers.sex?.value,
    session.answers.clarification,
    clarifyTerm,
  ]);

  const currentField: IntakeField = flowFields[stepIndex] ?? "role";
  const readbackText = useMemo(
    () =>
      flowFields
        .map((field) => {
          const label = answerLabel(field, session.answers[field], pack);
          return label ? `${pack.questions[field]} ${label}` : "";
        })
        .filter(Boolean)
        .join(". "),
    [flowFields, session.answers, pack],
  );
  const confirmationText = useMemo(() => {
    if (!pendingConfirm) return "";
    const additional = Object.entries(pendingConfirm.autoAnswers ?? {})
      .flatMap(([field, answer]) => {
        if (!answer) return [];
        const intakeField = field as IntakeField;
        const label = answerLabel(intakeField, answer, pack);
        return label ? [`${pack.questions[intakeField]} ${label}`] : [];
      })
      .join(". ");
    return `${pack.ui.heard}: ${pendingConfirm.displayLabel}${additional ? `. ${additional}` : ""}. ${pack.ui.correct}?`;
  }, [pendingConfirm, pack]);

  const getQuestionText = useCallback(
    (field: IntakeField, activePack: LanguagePack): string => {
      if (field === "clarification" && clarifyTerm) {
        const choices = activePack.options.clarity[clarifyTerm];
        if (choices && choices.length > 0) {
          return `${activePack.questions.clarification} (${choices.join(", ")})`;
        }
      }
      return activePack.questions[field];
    },
    [clarifyTerm],
  );

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (silenceTickRef.current !== null) {
      window.clearInterval(silenceTickRef.current);
      silenceTickRef.current = null;
    }
    if (q1TimerRef.current !== null) {
      window.clearInterval(q1TimerRef.current);
      q1TimerRef.current = null;
    }
  }, []);

  const stopMic = useCallback(() => {
    clearTimers();
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    setListening(false);
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      stopMic();
      stopSpeaking();
    };
  }, [stopMic]);

  // Speak prompt automatically on phase/step/language transitions
  useEffect(() => {
    if (muted) return;
    if (phase === "language") {
      say(`${pack.ui.chooseLanguage}. ${pack.ui.sayLanguage}`);
    } else if (phase === "question") {
      const slow = retryCount >= 1;
      say(getQuestionText(currentField, pack), slow);
    } else if (phase === "confirm" && pendingConfirm) {
      say(confirmationText, true);
    } else if (phase === "readback") {
      say(`${pack.ui.readBack}. ${readbackText}`);
    } else if (phase === "urgent") {
      say(pack.ui.urgentNotice);
    } else if (phase === "handover") {
      say(pack.ui.staffHasDetails);
    }
  }, [
    muted,
    phase,
    stepIndex,
    session.currentLanguageCode,
    retryCount,
    pendingConfirm,
    pack,
    currentField,
    getQuestionText,
    flowFields,
    readbackText,
    confirmationText,
    say,
  ]);

  const commitAnswer = useCallback(
    (
      field: IntakeField,
      answer: IntakeAnswer,
      soundAlikeMed?: string,
      extraTerm?: string,
      autoAnswers: Partial<IntakeAnswers> = {},
    ) => {
      const nextAnswers: IntakeAnswers = {
        ...session.answers,
        ...autoAnswers,
        [field]: answer,
      };
      const redFlags = getActiveRedFlags(nextAnswers);
      const autoSoundAlike = autoAnswers.medicines?.soundAlike && typeof autoAnswers.medicines.value === "string"
        ? [autoAnswers.medicines.value]
        : [];
      const nextSoundAlikes = Array.from(
        new Set([...session.soundAlikeMedicines, ...(soundAlikeMed ? [soundAlikeMed] : []), ...autoSoundAlike]),
      );

      onUpdateSession({
        ...session,
        answers: nextAnswers,
        redFlags,
        soundAlikeMedicines: nextSoundAlikes,
        ...(redFlags.length > 0 && !session.redFlaggedAt ? { redFlaggedAt: new Date().toISOString() } : {}),
      });

      setPendingConfirm(undefined);
      setCaption("");
      setFreeText("");
      setRetryCount(0);
      setShowTapFallback(false);
      setSilencePrompted(false);

      if (redFlags.length > 0) {
        setPhase("urgent");
        return;
      }

      if (extraTerm) {
        setClarifyTerm(extraTerm);
      }

      if (editingFromReadback) {
        setEditingFromReadback(false);
        setPhase("readback");
        return;
      }

      const nextFields = getFlowFields(
        typeof nextAnswers.age?.value === "string" ? nextAnswers.age.value : undefined,
        typeof nextAnswers.sex?.value === "string" ? nextAnswers.sex.value : undefined,
      );
      if (extraTerm || clarifyTerm || nextAnswers.clarification) {
        const idx = nextFields.indexOf("complaint");
        if (idx >= 0) nextFields.splice(idx + 1, 0, "clarification");
      }

      const currentPosition = nextFields.indexOf(field);
      const afterPosition = currentPosition >= 0 ? currentPosition : stepIndex;
      const nextIndex = nextFields.findIndex((nextField, index) => index > afterPosition && !nextAnswers[nextField]);
      if (nextIndex >= 0) {
        setStepIndex(nextIndex);
        setPhase("question");
      } else {
        setPhase("readback");
      }
    },
    [session, onUpdateSession, editingFromReadback, clarifyTerm, stepIndex],
  );

  const stageForConfirmation = useCallback(
    (
      field: IntakeField,
      value: string | string[],
      confidence = 1,
      extraCodes?: string[],
      soundAlikeMed?: string,
      transcript?: string,
      answerOverride?: IntakeAnswer,
    ) => {
      const sourceText = transcript ?? (typeof value === "string" ? value : "");
      const autoAnswers = extractStructuredAnswers(sourceText, pack, session.answers, LANGUAGE_PACKS);
      delete autoAnswers[field];
      for (const key of Object.keys(autoAnswers)) {
        if (!flowFields.includes(key as IntakeField)) delete autoAnswers[key as IntakeField];
      }
      const base = answerOverride
        ? { ...answerOverride, confidence, ...(editingFromReadback ? { corrected: true } : {}) }
        : makeAnswer(field, value, pack, {
            confidence,
            ...(editingFromReadback ? { corrected: true } : {}),
          });
      const answer: IntakeAnswer = extraCodes
        ? {
            ...base,
            codes: extraCodes,
            ...(field === "clarification" && clarifyTerm ? { context: clarifyTerm } : {}),
          }
        : base;

      const label =
        answerLabel(field, answer, pack) ?? (Array.isArray(value) ? value.join(", ") : value);
      const extraTerm =
        field === "complaint" && typeof value === "string"
          ? resolveAmbiguousTerm(value, pack)
          : undefined;

      setPendingConfirm({
        field,
        answer,
        displayLabel: label,
        ...(Object.keys(autoAnswers).length > 0 ? { autoAnswers } : {}),
        ...(extraTerm ? { extraClarifyTerm: extraTerm } : {}),
        ...(soundAlikeMed ? { soundAlikeMed } : {}),
      });
      hapticTap();
      setPhase("confirm");
    },
    [pack, editingFromReadback, clarifyTerm, session.answers, flowFields],
  );

  const handleLowConfidence = useCallback(
    (heardText?: string) => {
      const nextRetry = retryCount + 1;
      setRetryCount(nextRetry);
      if (heardText) setCaption(heardText);

      if (nextRetry === 1) {
        say(getQuestionText(currentField, pack), true);
      } else if (nextRetry === 2) {
        setShowTapFallback(true);
        say(`${pack.ui.tapOrSpeak}. ${getQuestionText(currentField, pack)}`, true);
      } else {
        setShowTapFallback(true);
        say(pack.ui.callStaff);
      }
    },
    [retryCount, getQuestionText, currentField, pack, say],
  );

  const handleVoiceTranscript = useCallback(
    (transcript: string, confidence: number) => {
      setCaption(transcript);
      if (confidence > 0 && confidence < 0.55) {
        handleLowConfidence(transcript);
        return;
      }

      if (phase === "language") {
        const matched = matchSpokenLanguage(transcript, LANGUAGE_PACKS);
        if (matched) {
          onUpdateSession({
            ...session,
            sourceLanguageCode: matched.code,
            currentLanguageCode: matched.code,
          });
          if (!muted) speakText(matched.native, matched.speechCode);
          setPhase("question");
          setStepIndex(0);
        } else {
          handleLowConfidence(transcript);
        }
        return;
      }

      if (phase === "confirm" && pendingConfirm) {
        if (isAffirmative(transcript, pack)) {
          commitAnswer(
            pendingConfirm.field,
            pendingConfirm.answer,
            pendingConfirm.soundAlikeMed,
            pendingConfirm.extraClarifyTerm,
            pendingConfirm.autoAnswers,
          );
        } else if (isNegative(transcript, pack)) {
          setPendingConfirm(undefined);
          setPhase("question");
        } else {
          handleLowConfidence(transcript);
        }
        return;
      }

      if (phase === "readback") {
        if (isAffirmative(transcript, pack)) {
          setPhase("handover");
        }
        return;
      }

      if (phase === "question") {
        if (currentField === "complaint") {
          stageForConfirmation("complaint", transcript, confidence || 0.9, undefined, undefined, transcript);
          return;
        }
        if (currentField === "duration" || currentField === "severity" || currentField === "allergies" || currentField === "symptoms") {
          const structured = extractStructuredAnswers(transcript, pack, session.answers, LANGUAGE_PACKS)[currentField];
          if (structured) {
            const structuredValue = typeof structured.value === "string" ? structured.value : structured.value.join(", ");
            stageForConfirmation(currentField, structuredValue, structured.confidence ?? confidence, structured.codes, undefined, transcript, structured);
            return;
          }
          if (currentField === "symptoms" && [pack.ui.none.toLocaleLowerCase(), "none", "no"].some((word) => transcript.toLocaleLowerCase().trim() === word)) {
            stageForConfirmation("symptoms", [], confidence || 0.9, [], undefined, transcript);
            return;
          }
        }
        if (currentField === "medicines") {
          const extracted = extractStructuredAnswers(transcript, pack, session.answers, LANGUAGE_PACKS).medicines;
          const match = matchMedicineMention(transcript);
          const medicine = extracted ?? (match
            ? {
                value: match.matchedName,
                codes: ["MEDICINE_REPORTED"],
                confidence: match.confidence,
                ...(match.soundAlike ? { needsStaff: true, soundAlike: true } : {}),
              }
            : undefined);
          if (medicine) {
            const medicineName = typeof medicine.value === "string" ? medicine.value : medicine.value.join(", ");
            stageForConfirmation(
              "medicines",
              medicineName,
              medicine.confidence ?? confidence,
              medicine.codes,
              medicine.soundAlike ? medicineName : undefined,
              transcript,
              medicine,
            );
          } else {
            stageForConfirmation("medicines", transcript, confidence || 0.7, ["MEDICINE_REPORTED"], undefined, transcript);
          }
          return;
        }
        if (currentField === "conditions") {
          const condition = extractStructuredAnswers(transcript, pack, session.answers, LANGUAGE_PACKS).conditions;
          if (condition) {
            const conditionValue = typeof condition.value === "string" ? condition.value : condition.value.join(", ");
            stageForConfirmation("conditions", conditionValue, condition.confidence ?? confidence, condition.codes, undefined, transcript, condition);
          } else {
            stageForConfirmation("conditions", transcript, confidence || 0.9, ["CONDITION_REPORTED"], undefined, transcript);
          }
          return;
        }
        if (currentField === "clarification" && clarifyTerm) {
          const choices = pack.options.clarity[clarifyTerm] ?? [];
          const idx = choices.findIndex((c) =>
            transcript.toLocaleLowerCase().includes(c.toLocaleLowerCase()),
          );
          if (idx >= 0) {
            stageForConfirmation(
              "clarification",
              String(idx),
              confidence || 0.9,
              clarificationConcept(clarifyTerm, idx),
            );
            return;
          }
        }

        const matched = matchSpokenOption(currentField, transcript, pack, LANGUAGE_PACKS);
        if (matched) {
          stageForConfirmation(currentField, matched.key, matched.confidence, undefined, undefined, transcript);
        } else {
          handleLowConfidence(transcript);
        }
      }
    },
    [
      phase,
      pendingConfirm,
      pack,
      currentField,
      clarifyTerm,
      session,
      muted,
      onUpdateSession,
      handleLowConfidence,
      commitAnswer,
      stageForConfirmation,
    ],
  );

  const startMic = useCallback(() => {
    if (!speechAvailable) {
      setShowTapFallback(true);
      setCaption(pack.ui.voiceUnavailable);
      return;
    }

    stopMic();
    const w = window as unknown as Record<string, new () => SpeechRecInstance>;
    const SpeechRec = w["SpeechRecognition"] || w["webkitSpeechRecognition"];
    if (!SpeechRec) {
      setShowTapFallback(true);
      setCaption(pack.ui.voiceUnavailable);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = pack.speechCode;
    rec.interimResults = true;
    rec.continuous = currentField === "complaint" && phase === "question";
    rec.maxAlternatives = 1;

    let gotResult = false;

    rec.onresult = (event) => {
      gotResult = true;
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (silenceTickRef.current !== null) {
        window.clearInterval(silenceTickRef.current);
        silenceTickRef.current = null;
      }
      const last = event.results[event.results.length - 1];
      const alt = last?.[0];
      if (!alt) return;
      setCaption(alt.transcript);
      if (last.isFinal !== false) {
        stopMic();
        handleVoiceTranscript(alt.transcript, alt.confidence || 0.88);
      }
    };

    rec.onerror = () => {
      stopMic();
      if (!gotResult) {
        handleLowConfidence();
      }
    };

    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    setCaption("");
    setSilenceLeft(8);
    rec.start();

    silenceTickRef.current = window.setInterval(() => {
      setSilenceLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    // 8-second silence detection
    silenceTimerRef.current = window.setTimeout(() => {
      if (!gotResult) {
        if (!silencePrompted) {
          setSilencePrompted(true);
          say(getQuestionText(currentField, pack), true);
          silenceTimerRef.current = window.setTimeout(() => {
            if (!gotResult) setShowTapFallback(true);
          }, 8000);
        } else {
          setShowTapFallback(true);
        }
      }
    }, 8000);

    // 30-second max for Q1 free speech
    if (currentField === "complaint" && phase === "question") {
      setQ1SecondsLeft(30);
      q1TimerRef.current = window.setInterval(() => {
        setQ1SecondsLeft((prev) => {
          if (prev <= 1) {
            stopMic();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  }, [
    speechAvailable,
    stopMic,
    pack,
    currentField,
    phase,
    handleVoiceTranscript,
    handleLowConfidence,
    silencePrompted,
    getQuestionText,
    say,
  ]);

  const handleSelectLanguage = (code: string) => {
    hapticTap();
    const nextPack = getLanguagePack(code);
    stopMic();
    onUpdateSession({
      ...session,
      sourceLanguageCode: phase === "language" ? code : session.sourceLanguageCode,
      currentLanguageCode: code,
    });
    setLanguagePickerOpen(false);
    if (phase === "language") {
      setPhase("question");
      setStepIndex(0);
    } else if (!muted) {
      speakText(nextPack.native, nextPack.speechCode);
    }
  };

  const openWaitingRoomQr = () => {
    setQrValue(window.location.origin);
    setQrDialogOpen(true);
  };

  const handleMarkNeedsStaff = () => {
    hapticTap();
    const nextAnswer: IntakeAnswer = {
      value: "needs_staff",
      codes: [],
      needsStaff: true,
    };
    commitAnswer(currentField, nextAnswer);
  };

  const handleSomeoneElseSpeaking = () => {
    hapticTap();
    const speaker = session.speaker === "helper" ? "patient" : "helper";
    const nextAnswers: IntakeAnswers = {
      ...session.answers,
      role: makeAnswer("role", speaker === "helper" ? "helper" : "self", pack),
    };
    onUpdateSession({
      ...session,
      answers: nextAnswers,
      speaker,
      speakerChanges: [...session.speakerChanges, { at: new Date().toISOString(), speaker }],
    });
    say(speaker === "helper" ? pack.ui.helper : pack.ui.patient);
  };

  const handleReset = () => {
    stopMic();
    stopSpeaking();
    setPhase("language");
    setStepIndex(0);
    setClarifyTerm(undefined);
    setPendingConfirm(undefined);
    setEditingFromReadback(false);
    setRetryCount(0);
    setShowTapFallback(false);
    setPictogramMode(false);
    setSelectedSymptoms([]);
    setActiveWalkthrough(null);
    setQrDialogOpen(false);
    setQrValue("");
    onUpdateSession(createEmptyIntakeSession());
  };

  // Interactive scripted journey player
  const startWalkthrough = (demoId: DemoId) => {
    const demo = DEMO_SCENARIOS.find((d) => d.id === demoId);
    if (!demo) return;
    stopMic();
    setActiveWalkthrough({ demoId, step: 0 });
    setClarifyTerm(undefined);
    setPendingConfirm(undefined);
    setRetryCount(0);
    setShowTapFallback(false);
    onUpdateSession({
      ...createEmptyIntakeSession(),
      sourceLanguageCode: demo.language,
      currentLanguageCode: demo.language,
      demoTitle: demo.title,
      translatedComplaint: demo.translation,
    });
    setPhase("question");
    setStepIndex(3);
  };

  const advanceWalkthrough = () => {
    if (!activeWalkthrough) return;
    const demo = DEMO_SCENARIOS.find((d) => d.id === activeWalkthrough.demoId);
    if (!demo) return;

    const { demoId, step } = activeWalkthrough;

    if (demoId === "tamil") {
      if (step === 0) {
        setActiveWalkthrough({ demoId, step: 1 });
        handleVoiceTranscript(demo.complaint, 0.91);
      } else if (step === 1) {
        setActiveWalkthrough({ demoId, step: 2 });
        if (pendingConfirm) {
          commitAnswer("complaint", pendingConfirm.answer, undefined, "gas", pendingConfirm.autoAnswers);
        }
      } else if (step === 2) {
        setActiveWalkthrough({ demoId, step: 3 });
        const ans = makeAnswer("clarification", "2", getLanguagePack("ta"));
        ans.context = "gas";
        ans.codes = ["SYMPTOM_CHEST_PRESSURE"];
        commitAnswer("clarification", ans);
      } else {
        onLoadDemo("tamil");
      }
      return;
    }

    if (demoId === "hindi") {
      if (step === 0) {
        onUpdateSession({
          ...session,
          answers: {
            ...(demo.answers.role ? { role: demo.answers.role } : {}),
            ...(demo.answers.age ? { age: demo.answers.age } : {}),
            ...(demo.answers.sex ? { sex: demo.answers.sex } : {}),
            ...(demo.answers.complaint ? { complaint: demo.answers.complaint } : {}),
          },
        });
        setPhase("question");
        setStepIndex(5);
        setActiveWalkthrough({ demoId, step: 1 });
        handleLowConfidence("दो...");
      } else if (step === 1) {
        setActiveWalkthrough({ demoId, step: 2 });
        handleLowConfidence("तीन...");
      } else if (step === 2) {
        setActiveWalkthrough({ demoId, step: 3 });
        handleVoiceTranscript("तीन दिन", 0.92);
      } else if (step === 3) {
        onUpdateSession({
          ...session,
          answers: demo.answers,
        });
        setPendingConfirm(undefined);
        setPhase("readback");
        setActiveWalkthrough({ demoId, step: 4 });
      } else {
        onLoadDemo("hindi");
      }
      return;
    }

    if (demoId === "bengali") {
      if (step === 0) {
        setActiveWalkthrough({ demoId, step: 1 });
        handleVoiceTranscript(demo.complaint, 0.93);
      } else if (step === 1) {
        setActiveWalkthrough({ demoId, step: 2 });
        if (pendingConfirm) {
          commitAnswer("complaint", pendingConfirm.answer, undefined, "gas", pendingConfirm.autoAnswers);
        }
      } else if (step === 2) {
        setActiveWalkthrough({ demoId, step: 3 });
        handleSelectLanguage("en");
      } else {
        onLoadDemo("bengali");
      }
    }
  };

  const progressPercent =
    phase === "language"
      ? 5
      : phase === "handover" || phase === "urgent"
        ? 100
        : phase === "readback"
          ? 92
          : Math.round(((stepIndex + 1) / Math.max(flowFields.length, 1)) * 85);

  const sampleChips = useMemo(() => {
    if (phase === "language") return ["தமிழ்", "हिन्दी", "বাংলা", "English"];
    if (phase === "confirm") return [pack.ui.correct, pack.ui.change];
    if (phase === "readback") return [pack.ui.correct];
    const langSamples = VOICE_SAMPLES_BY_LANG[pack.code] ?? VOICE_SAMPLES_BY_LANG["en"];
    return langSamples?.[currentField] ?? [];
  }, [phase, pack, currentField]);

  return (
    <div className="murmur-shell" dir={pack.direction}>
      <header className="murmur-topbar">
        <div className="murmur-brand">
          <span className="murmur-logo-dot" aria-hidden="true" />
          <div className="brand-text-group">
            <strong>Murmur</strong>
            <span className="brand-sub">OPD Voice Intake</span>
          </div>
          {session.speaker === "helper" ? (
            <span className="helper-pill">{pack.ui.helper}</span>
          ) : null}
        </div>

        <div className="murmur-topbar-actions">
          {isSpeaking && !muted ? (
            <span className="speaking-pill" aria-live="polite">
              <Volume2 aria-hidden="true" />
              <span>Speaking...</span>
            </span>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="topbar-btn"
            onClick={() => {
              if (!muted) {
                stopSpeaking();
                setIsSpeaking(false);
              }
              setMuted((m) => !m);
            }}
            aria-label={muted ? "Unmute voice" : "Mute voice"}
          >
            {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </Button>

          {phase !== "language" && phase !== "urgent" && phase !== "handover" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="topbar-btn"
              onClick={handleSomeoneElseSpeaking}
            >
              <Users aria-hidden="true" />
              <span>{session.speaker === "helper" ? pack.ui.patient : pack.ui.helper}</span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="topbar-btn"
            onClick={() => setLanguagePickerOpen((prev) => !prev)}
            aria-label={pack.ui.language}
          >
            <Languages aria-hidden="true" />
            <span>{pack.native}</span>
          </Button>

          <Button type="button" variant="outline" size="sm" className="topbar-btn" onClick={openWaitingRoomQr} aria-label="Waiting-room QR" title="Waiting-room QR">
            <QrCode aria-hidden="true" />
            <span>QR</span>
          </Button>

          <Button type="button" variant="outline" size="sm" className="topbar-btn" onClick={onOpenLiveDoctor} aria-label="Open live doctor view" title="Open live doctor view">
            <MonitorUp aria-hidden="true" />
            <span>Live view</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="topbar-btn doctor-switch-btn"
            onClick={onOpenDoctor}
          >
            <Stethoscope aria-hidden="true" />
            <span>{pack.ui.doctor}</span>
            {session.redFlags.length > 0 ? (
              <span className="red-badge" aria-label="Urgent alert">
                {session.redFlags.length}
              </span>
            ) : null}
          </Button>
        </div>
      </header>

      <Dialog open={qrDialogOpen} onOpenChange={setQrDialogOpen}>
        <DialogContent className="murmur-qr-dialog">
          <DialogHeader>
            <DialogTitle>Waiting-room access</DialogTitle>
            <DialogDescription>
              Scan to open Murmur on another device. This prototype does not connect to ABHA or import verified demographics.
            </DialogDescription>
          </DialogHeader>
          <div className="qr-code-frame">
            <QRCodeSVG value={qrValue || "murmur-clinic-demo"} size={224} level="M" title="Murmur waiting-room link" />
          </div>
          <p className="qr-privacy-note">The code contains only this app’s address, never patient details.</p>
        </DialogContent>
      </Dialog>

      {activeWalkthrough ? (
        <div className="walkthrough-bar">
          <div className="walkthrough-info">
            <Sparkles aria-hidden="true" />
            <span>
              <strong>Interactive Demo:</strong>{" "}
              {DEMO_SCENARIOS.find((d) => d.id === activeWalkthrough.demoId)?.title}
            </span>
          </div>
          <div className="walkthrough-actions">
            <Button
              type="button"
              size="sm"
              className="walkthrough-next-btn"
              onClick={advanceWalkthrough}
            >
              <Play aria-hidden="true" />
              <span>Next demo step</span>
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={handleReset}>
              Exit
            </Button>
          </div>
        </div>
      ) : null}

      {languagePickerOpen ? (
        <section className="language-drawer" aria-label={pack.ui.chooseLanguage}>
          <div className="language-drawer-head">
            <h2>{pack.ui.chooseLanguage}</h2>
            <Button variant="ghost" size="sm" onClick={() => setLanguagePickerOpen(false)}>
              ✕
            </Button>
          </div>
          <div className="language-grid">
            {LANGUAGE_PACKS.map((lang) => (
              <Button
                key={lang.code}
                type="button"
                variant={lang.code === pack.code ? "default" : "outline"}
                className="language-tile"
                onClick={() => handleSelectLanguage(lang.code)}
              >
                <span className="lang-native">{lang.native}</span>
                <span className="lang-english">{lang.name}</span>
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      <main className="murmur-main">
        <div className="progress-track" aria-hidden="true">
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>

        {phase === "language" ? (
          <div className="intake-card">
            <div className="step-meta">
              <div className="qr-entry-pill">
                <span>QR Waiting Room Check-in · 11 Languages</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => say(`${pack.ui.chooseLanguage}. ${pack.ui.sayLanguage}`)}
              >
                <Volume2 aria-hidden="true" />
                <span>{pack.ui.listen}</span>
              </Button>
            </div>
            <p className="eyebrow">{pack.ui.chooseLanguage}</p>
            <h1 className="patient-prompt">{pack.ui.sayLanguage}</h1>

            <div className="mic-stage">
              <VoiceOrb
                label={pack.ui.sayLanguage}
                listening={listening}
                speaking={isSpeaking}
                amplitude={micAmplitude}
                onClick={listening ? stopMic : startMic}
              />
              {listening ? (
                <div className="waveform" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              ) : null}
              <p className="mic-hint">
                {speechAvailable ? pack.ui.tapOrSpeak : pack.ui.voiceUnavailable}
              </p>
              {caption ? (
                <div className="live-caption" aria-live="polite">
                  <span>{pack.ui.heard}:</span> <strong>{caption}</strong>
                </div>
              ) : null}
              <div className="voice-sample-row">
                <span className="sample-label">Try voice sample:</span>
                {sampleChips.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    className="sample-chip"
                    onClick={() => handleVoiceTranscript(sample, 0.94)}
                  >
                    “{sample}”
                  </button>
                ))}
              </div>
            </div>

            <div className="language-grid">
              {LANGUAGE_PACKS.map((lang) => (
                <Button
                  key={lang.code}
                  type="button"
                  variant="outline"
                  className="language-tile"
                  onClick={() => handleSelectLanguage(lang.code)}
                >
                  <span className="lang-native">{lang.native}</span>
                  <span className="lang-english">{lang.name}</span>
                </Button>
              ))}
            </div>

            <div className="dialect-box">
              <Button
                type="button"
                variant="outline"
                className="murmur-option-btn"
                onClick={() => setShowDialectBox((v) => !v)}
              >
                <Globe aria-hidden="true" />
                <span>Other language / Dialect (Pictogram mode)</span>
              </Button>

              {showDialectBox ? (
                <div className="dialect-form">
                  <Input
                    value={dialectInput}
                    onChange={(e) => setDialectInput(e.target.value)}
                    placeholder="Type language or dialect name (e.g. Bhojpuri, Tulu)"
                    className="murmur-text-input"
                  />
                  <Button
                    type="button"
                    className="murmur-primary-btn"
                    onClick={() => {
                      setPictogramMode(true);
                      onUpdateSession({
                        ...session,
                        interpreterNeeded: true,
                        unsupportedDialectName: dialectInput.trim() || "Unspecified dialect",
                      });
                      setPhase("question");
                      setStepIndex(0);
                    }}
                  >
                    Continue in Pictogram Mode
                  </Button>
                </div>
              ) : null}
            </div>

            <section className="demo-strip" aria-label={pack.ui.demo}>
              <h2>{pack.ui.demo}</h2>
              <div className="demo-cards">
                {DEMO_SCENARIOS.map((demo) => (
                  <div
                    key={demo.id}
                    className={`demo-card ${demo.urgent ? "demo-card-urgent" : ""}`}
                  >
                    <div className="demo-card-title">{demo.title}</div>
                    <div className="demo-card-note">{demo.journeyNote}</div>
                    <div className="demo-card-actions">
                      <Button
                        type="button"
                        size="sm"
                        className="demo-play-btn"
                        onClick={() => startWalkthrough(demo.id)}
                      >
                        <Play aria-hidden="true" />
                        <span>Play journey</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onLoadDemo(demo.id)}
                      >
                        <span>Doctor view</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {phase === "question" ? (
          <div className="intake-card">
            <div className="step-meta">
              <span className="step-pill">
                {getFieldIcon(currentField)}
                <span>
                  {stepIndex + 1} / {flowFields.length}
                </span>
              </span>
              {pictogramMode ? <span className="interpreter-pill">Interpreter needed</span> : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => say(getQuestionText(currentField, pack), retryCount >= 1)}
              >
                <Volume2 aria-hidden="true" />
                <span>{pack.ui.listen}</span>
              </Button>
            </div>

            <h1 className="patient-prompt">{getQuestionText(currentField, pack)}</h1>

            {retryCount === 1 ? (
              <div className="retry-banner">Repeating slowly — please speak clearly.</div>
            ) : null}
            {retryCount === 2 ? (
              <div className="retry-banner">
                Having trouble hearing. You can tap an option below.
              </div>
            ) : null}
            {retryCount >= 3 ? (
              <div className="retry-banner retry-banner-staff">
                <span>Still unclear.</span>
                <Button type="button" variant="destructive" onClick={handleMarkNeedsStaff}>
                  <PhoneCall aria-hidden="true" />
                  <span>{pack.ui.callStaff}</span>
                </Button>
              </div>
            ) : null}

            {!pictogramMode ? (
              <div className="mic-stage">
                <VoiceOrb
                  label={getQuestionText(currentField, pack)}
                  listening={listening}
                  speaking={isSpeaking}
                  amplitude={micAmplitude}
                  onClick={listening ? stopMic : startMic}
                />
                {listening ? (
                  <>
                    <div className="waveform" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                    <div className="listening-timers">
                      <span>Listening ({silenceLeft}s silence check)</span>
                      {currentField === "complaint" ? (
                        <span className="q1-timer">{q1SecondsLeft}s max</span>
                      ) : null}
                    </div>
                  </>
                ) : null}
                <p className="mic-hint">
                  {speechAvailable ? pack.ui.tapOrSpeak : pack.ui.voiceUnavailable}
                </p>
                {caption ? (
                  <div className="live-caption" aria-live="polite">
                    <span>{pack.ui.heard}:</span> <strong>{caption}</strong>
                  </div>
                ) : null}
                {sampleChips.length > 0 ? (
                  <div className="voice-sample-row">
                    <span className="sample-label">Try voice sample:</span>
                    {sampleChips.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        className="sample-chip"
                        onClick={() => handleVoiceTranscript(sample, 0.92)}
                      >
                        “{sample}”
                      </button>
                    ))}
                  </div>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="noise-sim-btn"
                  onClick={() => handleLowConfidence()}
                >
                  Simulate noisy room (retry {retryCount}/3)
                </Button>
              </div>
            ) : null}

            {/* Question-specific inputs */}
            {currentField === "complaint" ? (
              <div className="free-speech-fallback">
                <Input
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  placeholder={pack.ui.tapOrSpeak}
                  className="murmur-text-input"
                />
                <Button
                  type="button"
                  className="murmur-primary-btn"
                  disabled={!freeText.trim()}
                  onClick={() => stageForConfirmation("complaint", freeText.trim(), 0.95)}
                >
                  {pack.ui.continue}
                </Button>
              </div>
            ) : null}

            {currentField === "location" ? (
              <BodyMap
                pack={pack}
                selected={
                  typeof session.answers.location?.value === "string"
                    ? session.answers.location.value
                    : undefined
                }
                onSelect={(key) => stageForConfirmation("location", key, 1)}
              />
            ) : null}

            {currentField === "clarification" && clarifyTerm ? (
              <div className="option-grid">
                {(pack.options.clarity[clarifyTerm] ?? []).map((choice, idx) => (
                  <Button
                    key={choice}
                    type="button"
                    variant="outline"
                    className="murmur-option-btn"
                    onClick={() =>
                      stageForConfirmation(
                        "clarification",
                        String(idx),
                        1,
                        clarificationConcept(clarifyTerm, idx),
                      )
                    }
                  >
                    {choice}
                  </Button>
                ))}
              </div>
            ) : null}

            {currentField === "symptoms" ? (
              <div className="symptoms-step">
                <div className="option-grid">
                  {getUrgentOptions(
                    typeof session.answers.age?.value === "string" ? session.answers.age.value : undefined,
                    pack,
                    typeof session.answers.sex?.value === "string" ? session.answers.sex.value : undefined,
                  ).map((opt) => {
                    const active = selectedSymptoms.includes(opt.key);
                    return (
                      <Button
                        key={opt.key}
                        type="button"
                        variant={active ? "destructive" : "outline"}
                        className="murmur-option-btn"
                        aria-pressed={active}
                        onClick={() =>
                          setSelectedSymptoms((prev) =>
                            prev.includes(opt.key)
                              ? prev.filter((k) => k !== opt.key)
                              : [...prev, opt.key],
                          )
                        }
                      >
                        {opt.label}
                      </Button>
                    );
                  })}
                </div>
                <div className="action-row">
                  <Button
                    type="button"
                    variant="outline"
                    className="murmur-option-btn"
                    onClick={() => stageForConfirmation("symptoms", [], 1)}
                  >
                    {pack.ui.none}
                  </Button>
                  <Button
                    type="button"
                    className="murmur-primary-btn"
                    onClick={() => stageForConfirmation("symptoms", selectedSymptoms, 1)}
                  >
                    {pack.ui.continue}
                  </Button>
                </div>
              </div>
            ) : null}

            {currentField === "medicines" || currentField === "conditions" ? (
              <div className="free-speech-fallback">
                <Input
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  placeholder={pack.ui.tapOrSpeak}
                  className="murmur-text-input"
                />
                <div className="option-grid">
                  <Button
                    type="button"
                    variant="outline"
                    className="murmur-option-btn"
                    onClick={() => stageForConfirmation(currentField, "none", 1)}
                  >
                    {pack.ui.none}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="murmur-option-btn"
                    onClick={() => stageForConfirmation(currentField, "unknown", 0.5)}
                  >
                    {pack.ui.notSure}
                  </Button>
                </div>
                <Button
                  type="button"
                  className="murmur-primary-btn"
                  disabled={!freeText.trim()}
                  onClick={() => {
                    if (currentField === "medicines") {
                      const extracted = extractStructuredAnswers(freeText.trim(), pack, session.answers, LANGUAGE_PACKS).medicines;
                      if (extracted) {
                        const name = typeof extracted.value === "string" ? extracted.value : extracted.value.join(", ");
                        stageForConfirmation(
                          "medicines",
                          name,
                          extracted.confidence ?? 0.6,
                          extracted.codes,
                          extracted.soundAlike ? name : undefined,
                          freeText.trim(),
                          extracted,
                        );
                      } else {
                        const med = matchMedicineMention(freeText.trim()) ?? matchMedicineName(freeText.trim());
                        stageForConfirmation(
                          "medicines",
                          med.matchedName,
                          med.confidence,
                          ["MEDICINE_REPORTED"],
                          med.soundAlike ? med.matchedName : undefined,
                          freeText.trim(),
                        );
                      }
                    } else {
                      stageForConfirmation("conditions", freeText.trim(), 0.95, [
                        "CONDITION_REPORTED",
                      ]);
                    }
                  }}
                >
                  {pack.ui.continue}
                </Button>
              </div>
            ) : null}

            {(currentField === "role" ||
              currentField === "age" ||
              currentField === "sex" ||
              currentField === "duration" ||
              currentField === "severity" ||
              currentField === "allergies" ||
              currentField === "pregnancy") &&
            (!showTapFallback || showTapFallback) ? (
              <div className="option-grid">
                {Object.entries(
                  currentField === "pregnancy"
                    ? pack.options.yesNo
                    : (pack.options[currentField] as Record<string, string>),
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    variant="outline"
                    className="murmur-option-btn"
                    onClick={() => stageForConfirmation(currentField, key, 1)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            ) : null}

            <div className="skip-row">
              <Button type="button" variant="ghost" onClick={handleMarkNeedsStaff}>
                {pack.ui.skip}
              </Button>
            </div>
          </div>
        ) : null}

        {phase === "confirm" && pendingConfirm ? (
          <div className="intake-card confirm-card">
            <p className="eyebrow">{pack.ui.heard}</p>
            <h1 className="patient-prompt">{pendingConfirm.displayLabel}</h1>
            {pendingConfirm.autoAnswers && Object.keys(pendingConfirm.autoAnswers).length > 0 ? (
              <div className="auto-capture-list">
                <strong>Also heard</strong>
                <ul>
                  {Object.entries(pendingConfirm.autoAnswers).map(([field, answer]) => {
                    if (!answer) return null;
                    const intakeField = field as IntakeField;
                    return <li key={field}>{pack.questions[intakeField]} — {answerLabel(intakeField, answer, pack)}</li>;
                  })}
                </ul>
              </div>
            ) : null}
            {pendingConfirm.soundAlikeMed ? (
              <p className="retry-banner">
                Sound-alike medicine flagged for staff review: {pendingConfirm.soundAlikeMed}
              </p>
            ) : null}
            <p className="confirm-sub">{pack.ui.correct}?</p>

            <div className="mic-stage confirm-voice-stage">
              <VoiceOrb
                label={pack.ui.correct}
                listening={listening}
                speaking={isSpeaking}
                amplitude={micAmplitude}
                thinking={!listening}
                onClick={listening ? stopMic : startMic}
              />
              <p className="mic-hint">{speechAvailable ? pack.ui.tapOrSpeak : pack.ui.voiceUnavailable}</p>
              {caption ? <div className="live-caption" aria-live="polite"><span>{pack.ui.heard}:</span> <strong>{caption}</strong></div> : null}
            </div>

            <div className="voice-sample-row">
              <span className="sample-label">Say or tap:</span>
              {sampleChips.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="sample-chip"
                  onClick={() => handleVoiceTranscript(sample, 0.95)}
                >
                  “{sample}”
                </button>
              ))}
            </div>

            <div className="action-row">
              <Button
                type="button"
                className="murmur-primary-btn"
                onClick={() =>
                  commitAnswer(
                    pendingConfirm.field,
                    pendingConfirm.answer,
                    pendingConfirm.soundAlikeMed,
                    pendingConfirm.extraClarifyTerm,
                    pendingConfirm.autoAnswers,
                  )
                }
              >
                <Check aria-hidden="true" />
                <span>{pack.ui.correct}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                className="murmur-option-btn"
                onClick={() => {
                  setPendingConfirm(undefined);
                  setPhase("question");
                }}
              >
                <RotateCcw aria-hidden="true" />
                <span>{pack.ui.change}</span>
              </Button>
            </div>
          </div>
        ) : null}

        {phase === "readback" ? (
          <div className="intake-card">
            <div className="step-meta">
              <span className="eyebrow">{pack.ui.readBack}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => say(`${pack.ui.readBack}. ${readbackText}`)}>
                <Volume2 aria-hidden="true" />
                <span>{pack.ui.listen}</span>
              </Button>
            </div>

            <div className="mic-stage readback-voice-stage">
              <VoiceOrb
                label={pack.ui.readBack}
                listening={listening}
                speaking={isSpeaking}
                amplitude={micAmplitude}
                onClick={listening ? stopMic : startMic}
              />
              <p className="mic-hint">{speechAvailable ? pack.ui.tapOrSpeak : pack.ui.voiceUnavailable}</p>
              {caption ? <div className="live-caption" aria-live="polite"><span>{pack.ui.heard}:</span> <strong>{caption}</strong></div> : null}
            </div>

            <h1 className="patient-prompt">{pack.ui.summary}</h1>

            <div className="readback-list">
              {flowFields.map((field, idx) => {
                const label = answerLabel(field, session.answers[field], pack);
                return (
                  <button
                    key={field}
                    type="button"
                    className="readback-row"
                    onClick={() => {
                      setEditingFromReadback(true);
                      setStepIndex(idx);
                      setPhase("question");
                    }}
                  >
                    <span className="readback-q">{pack.questions[field]}</span>
                    <span className="readback-a">
                      {label || pack.ui.unclear} · <em>{pack.ui.change}</em>
                    </span>
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              className="murmur-primary-btn"
              onClick={() => setPhase("handover")}
            >
              <Check aria-hidden="true" />
              <span>
                {pack.ui.correct} · {pack.ui.handover}
              </span>
            </Button>
          </div>
        ) : null}

        {phase === "handover" ? (
          <div className="intake-card handover-card">
            <CheckCircle2 className="handover-icon" aria-hidden="true" />
            <h1 className="patient-prompt">{pack.ui.staffHasDetails}</h1>
            <div className="action-row">
              <Button type="button" className="murmur-primary-btn" onClick={onOpenDoctor}>
                <Stethoscope aria-hidden="true" />
                <span>{pack.ui.doctor}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="murmur-option-btn"
                onClick={handleReset}
              >
                <RotateCcw aria-hidden="true" />
                <span>New patient</span>
              </Button>
            </div>
          </div>
        ) : null}

        {phase === "urgent" ? (
          <div className="intake-card urgent-card" role="alert">
            <AlertTriangle className="urgent-icon" aria-hidden="true" />
            <h1 className="patient-prompt">{pack.ui.urgentNotice}</h1>
            <div className="action-row">
              <Button
                type="button"
                variant="destructive"
                className="murmur-primary-btn"
                onClick={onOpenDoctor}
              >
                <Stethoscope aria-hidden="true" />
                <span>{pack.ui.doctor}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="murmur-option-btn"
                onClick={handleReset}
              >
                <RotateCcw aria-hidden="true" />
                <span>New patient</span>
              </Button>
            </div>
          </div>
        ) : null}
      </main>

      <footer className="murmur-footer">
        <ShieldCheck aria-hidden="true" />
        <span>{pack.ui.noAudioSaved}</span>
        <span aria-hidden="true">·</span>
        <span>{pack.ui.prototypeNote}</span>
      </footer>
    </div>
  );
}
