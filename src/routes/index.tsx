import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Mic, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { recordWav } from "@/lib/audio-recording";
import type { DialectId } from "@/lib/translation-config";
import { DIALECTS } from "@/lib/translation-config";
import { translateSpokenText } from "@/lib/translation.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RuralTranslatorApp — Speak Across Bangladesh" },
      {
        name: "description",
        content: "Speak a regional Bangladeshi dialect and hear its translation in Standard Bangla.",
      },
      { property: "og:title", content: "RuralTranslatorApp — Speak Across Bangladesh" },
      {
        property: "og:description",
        content: "A voice-first translator for Bangladesh’s regional dialects and Standard Bangla.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TranslatorPage,
});

type Recording = Awaited<ReturnType<typeof recordWav>>;
type Phase = "idle" | "starting" | "recording" | "working";

function TranslatorPage() {
  const translateSpoken = useServerFn(translateSpokenText);
  const recorderRef = useRef<Recording | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [standardBangla, setStandardBangla] = useState(false);
  const [spokenText, setSpokenText] = useState("");
  const [translation, setTranslation] = useState("");
  const [audioState, setAudioState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  async function startRecording() {
    setError("");
    setStandardBangla(false);
    setSpokenText("");
    setTranslation("");
    clearAudio();
    setPhase("starting");

    try {
      recorderRef.current = await recordWav();
      setPhase("recording");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Try again.");
      setPhase("idle");
    }
  }

  async function stopRecording() {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) {
      setPhase("idle");
      return;
    }

    setPhase("working");
    setError("");
    try {
      const audio = await recorder.stop();
      const text = await transcribeRecording(audio);
      const result = await translateSpoken({ data: { text } });

      if (result.kind === "standard_bangla") {
        setSpokenText(text);
        setStandardBangla(true);
        return;
      }
      if (result.kind === "error") {
        setError(result.message);
        return;
      }

      await completeTranslation(result.text);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Try again.");
    } finally {
      setPhase("idle");
    }
  }

  async function translateToDialect(dialect: DialectId) {
    setPhase("working");
    setError("");
    try {
      const result = await translateSpoken({ data: { text: spokenText, targetDialect: dialect } });
      if (result.kind === "translated") {
        setStandardBangla(false);
        await completeTranslation(result.text, dialect);
      } else if (result.kind === "error") {
        setError(result.message);
      } else {
        setError("Try again.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Try again.");
    } finally {
      setPhase("idle");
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

  async function completeTranslation(text: string, targetDialect?: DialectId) {
    setTranslation(text);
    setError("");
    clearAudio();
    setAudioState("loading");
    try {
      const response = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetDialect ? { text, targetDialect } : { text }),
      });
      if (!response.ok) {
        let message = "Audio could not be prepared. Try again.";
        try {
          const payload: unknown = await response.json();
          if (isRecord(payload) && typeof payload["message"] === "string") {
            message = payload["message"];
          }
        } catch {
          // Keep the user-facing fallback for non-JSON responses.
        }
        throw new Error(message);
      }

      const blob = await response.blob();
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
        setError("Tap the speaker to play the audio.");
      }
    } catch (reason) {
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

  return (
    <main className="flex min-h-[100svh] flex-col items-center justify-center gap-8 px-5 py-8 text-center">
      <Button
        type="button"
        disabled={phase === "starting" || phase === "working"}
        onClick={handleSpeakButton}
        aria-label={phase === "recording" ? "Stop recording" : "Tap to speak"}
        className="flex size-44 shrink-0 flex-col items-center justify-center gap-3 rounded-full shadow-none"
      >
        {phase === "starting" || phase === "working" ? (
          <LoaderCircle aria-hidden="true" className="size-7 animate-spin" />
        ) : phase === "recording" ? (
          <Square aria-hidden="true" className="size-6 fill-current" />
        ) : (
          <Mic aria-hidden="true" className="size-7" />
        )}
        <span className="text-sm font-medium">
          {phase === "recording" ? "stop" : phase === "idle" ? "tap to speak" : <span className="sr-only">Please wait</span>}
        </span>
      </Button>

      {standardBangla && (
        <section className="flex w-full max-w-md flex-col items-center gap-5" aria-live="polite">
          <p className="text-base leading-7 text-foreground">
            this was bangla, select rural language u want it to translate to
          </p>
          <div className="grid w-full grid-cols-2 gap-2">
            {DIALECTS.map((dialect) => (
              <Button
                key={dialect.id}
                type="button"
                variant="outline"
                disabled={phase !== "idle"}
                onClick={() => void translateToDialect(dialect.id)}
                className="h-12 text-base"
                lang="bn"
              >
                {dialect.bangla}
              </Button>
            ))}
          </div>
        </section>
      )}

      {translation && (
        <div className="flex w-full max-w-3xl items-start justify-center gap-2">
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
            className="mt-1 shrink-0"
          >
            {audioState === "loading" ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <Volume2 aria-hidden="true" />
            )}
          </Button>
        </div>
      )}

      {error && (
        <p className="max-w-md text-sm text-destructive" role="alert" aria-live="assertive">
          {error}
        </p>
      )}
    </main>
  );
}

async function transcribeRecording(audio: File): Promise<string> {
  const formData = new FormData();
  formData.append("audio", audio, audio.name);
  const response = await fetch("/api/transcribe", { method: "POST", body: formData });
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