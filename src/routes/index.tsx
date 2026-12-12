import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Coffee, Copy, ExternalLink, LoaderCircle, Mic, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { recordWav } from "@/lib/audio-recording";
import { TRANSLATION_DATA_SOURCES } from "@/lib/translation-dataset-sources";
import type { DialectId } from "@/lib/translation-config";
import { DIALECTS } from "@/lib/translation-config";
import { translateSpokenText } from "@/lib/translation.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RuralTranslatorApp — Speak Across Bangladesh" },
      {
        name: "description",
        content: "Speak a Bangladeshi regional language or Chakma and hear its translation in Standard Bangla.",
      },
      { property: "og:title", content: "RuralTranslatorApp — Speak Across Bangladesh" },
      {
        property: "og:description",
        content: "A voice-first translator for Bangladesh’s regional dialects, Bengali-script Chakma, and Standard Bangla.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TranslatorPage,
});

type Recording = Awaited<ReturnType<typeof recordWav>>;
type Phase = "idle" | "starting" | "recording" | "working";
type CopyStatus = "idle" | "copied" | "failed";

const EXAMPLE_BKASH_NUMBER = "01819103212";
const DEFAULT_INTRO_PHRASE = "বাংলায় কিছু বলে দেখেন";
const INTRO_PHRASES = [
  DEFAULT_INTRO_PHRASE,
  "চাটগাঁইয়া ভাষাত কিচ্ছু কইন",
  "সিলেটি ভাষাত কিছু কইরা দেখেন",
  "নোয়াখাইল্যা ভাষাত কিচ্ছু কইন",
  "রংপুরী ভাষাত কিছু কন",
  "বরিশাইল্লা ভাষাত কিছু কন",
  "ময়মনসিংহের ভাষাত কিছু কন",
  "চাকমা ভাষায় কিছু বলুন",
] as const;

function splitIntoGraphemes(text: string): string[] {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("bn", { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), ({ segment }) => segment);
  }
  return Array.from(text);
}

function TranslatorPage() {
  const translateSpoken = useServerFn(translateSpokenText);
  const recorderRef = useRef<Recording | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  const operationRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [standardBangla, setStandardBangla] = useState(false);
  const [spokenText, setSpokenText] = useState("");
  const [translation, setTranslation] = useState("");
  const [audioState, setAudioState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [error, setError] = useState("");
  const [supportOpen, setSupportOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const [introIndex, setIntroIndex] = useState(0);
  const [introCharCount, setIntroCharCount] = useState(
    () => splitIntoGraphemes(DEFAULT_INTRO_PHRASE).length,
  );
  const [introMotionEnabled, setIntroMotionEnabled] = useState(false);
  const [introFading, setIntroFading] = useState(false);
  const introPhrase = INTRO_PHRASES[introIndex] ?? DEFAULT_INTRO_PHRASE;
  const introGraphemes = splitIntoGraphemes(introPhrase);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setIntroMotionEnabled(!motionPreference.matches);
    updateMotionPreference();
    motionPreference.addEventListener("change", updateMotionPreference);
    return () => motionPreference.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (!introMotionEnabled) {
      setIntroCharCount(introGraphemes.length);
      setIntroFading(false);
      return;
    }

    let timer: number | undefined;
    let typedCount = 0;
    setIntroCharCount(0);
    setIntroFading(false);

    const typeNextGrapheme = () => {
      typedCount += 1;
      setIntroCharCount(typedCount);

      if (typedCount < introGraphemes.length) {
        timer = window.setTimeout(typeNextGrapheme, 52);
        return;
      }

      timer = window.setTimeout(() => {
        setIntroFading(true);
        timer = window.setTimeout(() => {
          setIntroIndex((current) => (current + 1) % INTRO_PHRASES.length);
          setIntroCharCount(0);
          setIntroFading(false);
        }, 420);
      }, 1350);
    };

    timer = window.setTimeout(typeNextGrapheme, 120);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [introGraphemes.length, introMotionEnabled, introPhrase]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) void recorder.cancel();
      audioPlayerRef.current?.pause();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioPlayerRef.current = null;
      audioUrlRef.current = null;
    };
  }, []);

  function isCurrentOperation(operationId: number) {
    return mountedRef.current && operationRef.current === operationId;
  }

  async function startRecording() {
    const operationId = operationRef.current + 1;
    operationRef.current = operationId;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    setError("");
    setStandardBangla(false);
    setSpokenText("");
    setTranslation("");
    clearAudio();
    setPhase("starting");

    try {
      const recorder = await recordWav();
      if (!isCurrentOperation(operationId)) {
        await recorder.cancel();
        return;
      }
      recorderRef.current = recorder;
      setPhase("recording");
    } catch (reason) {
      if (!isCurrentOperation(operationId)) return;
      setError(reason instanceof Error ? reason.message : "Try again.");
      setPhase("idle");
    }
  }

  async function stopRecording() {
    const operationId = operationRef.current;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) {
      setPhase("idle");
      return;
    }

    setPhase("working");
    setError("");
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    try {
      const audio = await recorder.stop();
      if (!isCurrentOperation(operationId)) return;
      const text = await transcribeRecording(audio, controller.signal);
      if (!isCurrentOperation(operationId)) return;
      const result = await translateSpoken({ data: { text } });
      if (!isCurrentOperation(operationId)) return;

      if (result.kind === "standard_bangla") {
        setSpokenText(text);
        setStandardBangla(true);
        return;
      }
      if (result.kind === "error") {
        setError(result.message);
        return;
      }

      await completeTranslation(result.text, undefined, operationId, controller.signal);
    } catch (reason) {
      if (!isCurrentOperation(operationId)) return;
      setError(reason instanceof Error ? reason.message : "Try again.");
    } finally {
      if (isCurrentOperation(operationId)) setPhase("idle");
      if (requestControllerRef.current === controller) requestControllerRef.current = null;
    }
  }

  async function translateToDialect(dialect: DialectId) {
    const operationId = operationRef.current + 1;
    operationRef.current = operationId;
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setPhase("working");
    setError("");
    try {
      const result = await translateSpoken({ data: { text: spokenText, targetDialect: dialect } });
      if (!isCurrentOperation(operationId)) return;
      if (result.kind === "translated") {
        setStandardBangla(false);
        await completeTranslation(result.text, dialect, operationId, controller.signal);
      } else if (result.kind === "error") {
        setError(result.message);
      } else {
        setError("Try again.");
      }
    } catch (reason) {
      if (!isCurrentOperation(operationId)) return;
      setError(reason instanceof Error ? reason.message : "Try again.");
    } finally {
      if (isCurrentOperation(operationId)) setPhase("idle");
      if (requestControllerRef.current === controller) requestControllerRef.current = null;
    }
  }

  function handleSpeakButton() {
    if (phase === "recording") {
      void stopRecording();
    } else if (phase === "idle") {
      void startRecording();
    }
  }

  function clearAudio() {
    audioPlayerRef.current?.pause();
    const currentUrl = audioUrlRef.current;
    audioPlayerRef.current = null;
    audioUrlRef.current = null;
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    setAudioState("idle");
  }

  async function completeTranslation(
    text: string,
    targetDialect: DialectId | undefined,
    operationId: number,
    signal: AbortSignal,
  ) {
    if (!isCurrentOperation(operationId)) return;
    setTranslation(text);
    setError("");
    clearAudio();
    setAudioState("loading");
    try {
      const response = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetDialect ? { text, targetDialect } : { text }),
        signal,
      });
      if (!isCurrentOperation(operationId)) return;
      if (!response.ok) {
        let message = "Audio could not be prepared. Try again.";
        try {
          const payload: unknown = await response.json();
          if (!isCurrentOperation(operationId)) return;
          if (isRecord(payload) && typeof payload["message"] === "string") {
            message = payload["message"];
          }
        } catch {
          // Keep the user-facing fallback for non-JSON responses.
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      if (!isCurrentOperation(operationId)) return;
      if (!blob.size) throw new Error("Audio could not be prepared. Try again.");
      const audioUrl = URL.createObjectURL(blob);
      audioUrlRef.current = audioUrl;
      const audioPlayer = new Audio(audioUrl);
      audioPlayer.preload = "auto";
      audioPlayerRef.current = audioPlayer;
      setAudioState("ready");

      try {
        await audioPlayer.play();
      } catch {
        if (!isCurrentOperation(operationId)) return;
        setError("Tap the speaker to play the audio.");
      }
    } catch (reason) {
      if (!isCurrentOperation(operationId)) return;
      setAudioState("failed");
      setError(reason instanceof Error ? reason.message : "Audio could not be prepared. Try again.");
    }
  }

  function replayTranslation() {
    const audioPlayer = audioPlayerRef.current;
    if (!translation || !audioPlayer) return;
    setError("");
    audioPlayer.currentTime = 0;
    void audioPlayer.play().catch(() => setError("Tap the speaker to play the audio."));
  }

  async function copySupportNumber() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(EXAMPLE_BKASH_NUMBER);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <main className="relative flex min-h-[100svh] flex-col items-center px-5 pt-6 pb-5 text-center">
      <div className="kb-ambient" aria-hidden="true" />
      <header className="kb-rise flex w-full max-w-md items-center gap-2.5 self-center">
        <img src="/logo.png" alt="" className="size-10 object-contain" />
        <span className="text-xl font-semibold tracking-tight">Konthobd</span>
      </header>
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-9">
        <div className="kb-rise flex flex-col items-center gap-2" style={{ animationDelay: "120ms" }}>
          <p
            className="min-h-8 max-w-full text-lg leading-8 text-foreground sm:text-xl"
            lang="bn"
            dir="auto"
            aria-live="off"
          >
            <span className={introFading ? "speech-intro-text is-fading" : "speech-intro-text"}>
              {introGraphemes.slice(0, introCharCount).join("")}
            </span>
            {introMotionEnabled && <span className="speech-intro-caret" aria-hidden="true" />}
          </p>
        </div>

        <button
          type="button"
          data-phase={phase}
          disabled={phase === "starting" || phase === "working"}
          onClick={handleSpeakButton}
          aria-label={phase === "recording" ? "Stop recording" : "Tap to speak"}
          className="kb-orb kb-rise shrink-0"
          style={{ animationDelay: "240ms" }}
        >
          <span className="flex flex-col items-center justify-center gap-2">
            {phase === "starting" || phase === "working" ? (
              <LoaderCircle aria-hidden="true" className="size-8 animate-spin" />
            ) : phase === "recording" ? (
              <Square aria-hidden="true" className="size-7 fill-current" />
            ) : (
              <Mic aria-hidden="true" className="size-9" />
            )}
            <span className="text-sm font-medium tracking-wide">
              {phase === "recording" ? "stop" : phase === "idle" ? "tap to speak" : <span className="sr-only">Please wait</span>}
            </span>
          </span>
        </button>

        {standardBangla && (
          <section className="kb-pop flex w-full max-w-md flex-col items-center gap-5" aria-live="polite">
            <p className="text-base leading-7 text-muted-foreground">
              this was bangla, select rural language u want it to translate to
            </p>
            <div className="grid w-full grid-cols-2 gap-3">
              {DIALECTS.map((dialect, index) => (
                <Button
                  key={dialect.id}
                  type="button"
                  variant="outline"
                  disabled={phase !== "idle"}
                  onClick={() => void translateToDialect(dialect.id)}
                  className="kb-pop h-14 rounded-2xl border-white/10 bg-white/5 text-lg text-foreground transition-colors hover:border-primary/60 hover:bg-primary/25"
                  style={{ animationDelay: `${index * 45}ms` }}
                  lang="bn"
                >
                  {dialect.bangla}
                </Button>
              ))}
            </div>
          </section>
        )}

        {translation && (
          <div className="kb-glass kb-pop flex w-full max-w-md items-start justify-center gap-2 rounded-3xl p-5 sm:p-6">
            <p className="min-w-0 flex-1 whitespace-pre-wrap text-center text-2xl font-medium leading-relaxed sm:text-3xl" lang="bn" dir="auto" aria-live="polite">
              {translation}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={audioState !== "ready"}
              onClick={replayTranslation}
              aria-label={audioState === "ready" ? "Replay translation audio" : "Preparing translation audio"}
              title={audioState === "ready" ? "Replay audio" : "Preparing audio"}
              className="mt-1 shrink-0 rounded-full text-foreground hover:bg-white/10"
            >
              {audioState === "loading" ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <Volume2 aria-hidden="true" />
              )}
            </Button>
          </div>
        )}
        {translation && spokenText && !standardBangla && (
          <Button
            type="button"
            variant="outline"
            disabled={phase !== "idle"}
            onClick={() => setStandardBangla(true)}
            className="kb-pop rounded-full border-white/15 bg-white/5 px-5 hover:bg-white/10"
          >
            Choose another language
          </Button>
        )}
        {error && (
          <p className="kb-pop max-w-md rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive" role="alert" aria-live="assertive">
            {error}
          </p>
        )}
      </div>

      <footer className="mt-4 flex w-full flex-wrap justify-center gap-1">
        <Dialog
          open={supportOpen}
          onOpenChange={(open) => {
            setSupportOpen(open);
            if (!open) setCopyStatus("idle");
          }}
        >
          <DialogTrigger asChild>
            <Button type="button" variant="link" size="sm" className="text-muted-foreground">
              ☕ Support this project
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-sm gap-5 overflow-y-auto rounded-lg p-5 sm:p-6">
            <DialogHeader className="items-center gap-2 text-center sm:text-center">
              <DialogTitle className="flex items-center justify-center gap-2">
                <Coffee aria-hidden="true" className="size-5" />
                Buy me a coffee
              </DialogTitle>
              <DialogDescription className="max-w-xs leading-6">
                Thanks for supporting this free passion project. Your support helps us keep improving it.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 rounded-lg border border-border bg-muted/50 p-4 text-left">
              <p className="text-sm text-muted-foreground">Our Bkash number</p>
              <p className="break-all text-center font-mono text-xl font-semibold text-foreground">
                {EXAMPLE_BKASH_NUMBER}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void copySupportNumber()}
                className="w-full border-accent-foreground/40 text-accent-foreground hover:bg-accent"
                aria-live="polite"
              >
                {copyStatus === "copied" ? (
                  <>
                    <Check aria-hidden="true" /> Copied
                  </>
                ) : copyStatus === "failed" ? (
                  <>
                    <Copy aria-hidden="true" /> Copy unavailable
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" /> Copy number
                  </>
                )}
              </Button>
            </div>

            <div className="space-y-1 text-center">
              <p className="text-sm font-medium text-foreground">Use "Send Money" option, Thank you ♥</p>
              <p className="text-xs text-muted-foreground"></p>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={sourcesOpen} onOpenChange={setSourcesOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="link" size="sm" className="text-muted-foreground">
              Data sources
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto p-5 sm:p-6">
            <DialogHeader>
              <DialogTitle>Translation data sources</DialogTitle>
              <DialogDescription>
                Published examples are cleaned and used as optional translation references.
              </DialogDescription>
            </DialogHeader>
            <ul className="divide-y divide-border">
              {TRANSLATION_DATA_SOURCES.map((source) => (
                <li key={source.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-foreground">{source.name}</p>
                  <p className="text-xs leading-5 text-muted-foreground">{source.authors}</p>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {source.citation} · {source.license}
                  </p>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                  >
                    Open dataset
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-xs leading-5 text-muted-foreground">
              SAPTAK is shared under a non-commercial, share-alike license. Commercial use requires separate permission.
            </p>
          </DialogContent>
        </Dialog>
      </footer>
    </main>
  );
}

async function transcribeRecording(audio: File, signal: AbortSignal): Promise<string> {
  const formData = new FormData();
  formData.append("audio", audio, audio.name);
  const response = await fetch("/api/transcribe", { method: "POST", body: formData, signal });
  const raw = await response.text();
  let payload: unknown;

  try {
    payload = JSON.parse(raw);
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (isRecord(payload) && typeof payload["message"] === "string") {
      throw new Error(payload["message"]);
    }
    throw new Error("Try again.");
  }

  if (isRecord(payload) && typeof payload["text"] === "string" && payload["text"].trim()) {
    return payload["text"].trim();
  }
  throw new Error("No speech was detected.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}