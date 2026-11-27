import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRightLeft,
  Check,
  CircleAlert,
  Clipboard,
  Languages,
  LoaderCircle,
  Mic,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DIALECTS, MAX_TRANSLATION_CHARACTERS } from "@/lib/translation-config";
import { recordWav } from "@/lib/audio-recording";
import { submitTranslationFeedback, translateText } from "@/lib/translation.functions";
import { translationFeedbackSchema, translationRequestSchema } from "@/lib/translation-validation";
import type { DialectId, TranslationDirection } from "@/lib/translation-config";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Translate Bangladesh’s Regional Dialects | RuralTranslatorApp" },
      {
        name: "description",
        content:
          "Translate between Bangladesh’s regional dialects and Standard Bangla with text, voice recording, and spoken playback.",
      },
      {
        property: "og:title",
        content: "RuralTranslatorApp — Bangladesh Dialect Translator",
      },
      {
        property: "og:description",
        content:
          "Understand one another with text and voice translation between regional dialects and Standard Bangla.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TranslatorPage,
});

type Recording = Awaited<ReturnType<typeof recordWav>>;

function TranslatorPage() {
  const translate = useServerFn(translateText);
  const sendFeedback = useServerFn(submitTranslationFeedback);
  const [direction, setDirection] = useState<TranslationDirection>("regional_to_standard");
  const [dialect, setDialect] = useState<DialectId>("sylheti");
  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [feedbackHelpful, setFeedbackHelpful] = useState<boolean | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackState, setFeedbackState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const recorderRef = useRef<Recording | null>(null);

  const selectedDialect = DIALECTS.find((item) => item.id === dialect);
  const sourceLabel =
    direction === "regional_to_standard"
      ? `${selectedDialect?.english ?? "Regional"} dialect`
      : "Standard Bangla";
  const targetLabel =
    direction === "regional_to_standard"
      ? "Standard Bangla"
      : `${selectedDialect?.english ?? "Regional"} dialect`;

  async function handleTranslate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionMessage(null);
    const validation = translationRequestSchema.safeParse({ text: sourceText, dialect, direction });
    if (!validation.success) {
      setTranslationError(validation.error.issues[0]?.message ?? "Enter a phrase to translate.");
      setTranslatedText(null);
      return;
    }

    setIsTranslating(true);
    setTranslationError(null);
    setTranslatedText(null);
    setFeedbackHelpful(null);
    setFeedbackNote("");
    setFeedbackState("idle");
    try {
      const result = await translate({ data: validation.data });
      if (result.ok) {
        setTranslatedText(result.text);
      } else {
        setTranslationError(result.message);
      }
    } catch {
      setTranslationError("The translation could not finish. Please try again.");
    } finally {
      setIsTranslating(false);
    }
  }

  async function handleRecording() {
    setActionMessage(null);
    if (recording) {
      const activeRecorder = recorderRef.current;
      if (!activeRecorder) {
        setRecording(false);
        return;
      }
      recorderRef.current = null;
      setRecording(false);
      setIsTranscribing(true);
      setVoiceMessage("Transcribing your recording…");
      try {
        const audio = await activeRecorder.stop();
        const transcript = await transcribeRecording(audio);
        setSourceText((current) => `${current}${current.trim() ? " " : ""}${transcript}`);
        setVoiceMessage("Your words were added to the phrase.");
      } catch (error) {
        setVoiceMessage(
          error instanceof Error ? error.message : "The recording could not be transcribed.",
        );
      } finally {
        setIsTranscribing(false);
      }
      return;
    }

    setVoiceMessage(null);
    try {
      recorderRef.current = await recordWav();
      setRecording(true);
      setVoiceMessage("Recording. Speak clearly, then stop to add your words.");
    } catch (error) {
      setVoiceMessage(
        error instanceof Error ? error.message : "Microphone access is not available right now.",
      );
    }
  }

  async function handleFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (feedbackHelpful === null) return;

    const validation = translationFeedbackSchema.safeParse({
      wasHelpful: feedbackHelpful,
      note: feedbackNote,
      dialect,
      direction,
    });
    if (!validation.success) {
      setFeedbackState("error");
      return;
    }

    setFeedbackState("sending");
    try {
      const result = await sendFeedback({ data: validation.data });
      setFeedbackState(result.ok ? "sent" : "error");
    } catch {
      setFeedbackState("error");
    }
  }

  async function copyTranslation() {
    if (!translatedText || !navigator.clipboard?.writeText) {
      setActionMessage("Copying is not available in this browser.");
      return;
    }
    try {
      await navigator.clipboard.writeText(translatedText);
      setActionMessage("Translation copied.");
    } catch {
      setActionMessage("Could not copy the translation. Try selecting the text instead.");
    }
  }

  function speakTranslation() {
    if (!translatedText || !("speechSynthesis" in window)) {
      setActionMessage("Spoken playback is not available in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(translatedText);
    utterance.lang = "bn-BD";
    utterance.onerror = () => setActionMessage("This device could not play the translation aloud.");
    utterance.onend = () => setActionMessage(null);
    setActionMessage("Playing the translation aloud.");
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Languages aria-hidden="true" className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold sm:text-base">RuralTranslatorApp</p>
              <p className="hidden text-xs text-muted-foreground sm:block">Words that bring us closer</p>
            </div>
          </div>
          <div className="inline-flex shrink-0 items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground sm:text-sm">
            <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
            Bangladesh · 6 dialects
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-10 pt-7 sm:px-6 sm:pt-10">
        <div className="mb-6 max-w-2xl">
          <p className="mb-2 text-sm font-semibold text-primary">Everyday conversations, understood</p>
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">
            Understand one another.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
            Translate between a regional dialect and Standard Bangla with text or your voice.
          </p>
        </div>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-2 gap-1 rounded-lg border bg-card p-1 sm:w-fit">
            <Button
              type="button"
              size="sm"
              variant={direction === "regional_to_standard" ? "default" : "ghost"}
              className="h-10 whitespace-normal px-3 text-xs sm:text-sm"
              aria-pressed={direction === "regional_to_standard"}
              onClick={() => setDirection("regional_to_standard")}
            >
              Regional → Bangla
            </Button>
            <Button
              type="button"
              size="sm"
              variant={direction === "standard_to_regional" ? "default" : "ghost"}
              className="h-10 whitespace-normal px-3 text-xs sm:text-sm"
              aria-pressed={direction === "standard_to_regional"}
              onClick={() => setDirection("standard_to_regional")}
            >
              Bangla → Regional
            </Button>
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground sm:text-sm">
            <ArrowRightLeft aria-hidden="true" className="size-4" />
            Switch direction at any time
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className="min-w-0 rounded-lg border bg-card p-4 shadow-sm sm:p-5"
            onSubmit={(event) => void handleTranslate(event)}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">From</p>
                <h2 className="mt-1 text-lg font-semibold">{sourceLabel}</h2>
              </div>
              <div className="w-44 max-w-[52%]">
                <label htmlFor="dialect-select" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Dialect
                </label>
                <Select
                  value={dialect}
                  onValueChange={(value) => {
                    const match = DIALECTS.find((item) => item.id === value);
                    if (match) setDialect(match.id);
                  }}
                >
                  <SelectTrigger id="dialect-select" aria-label="Regional dialect" className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIALECTS.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.english} · {item.bangla}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Textarea
              value={sourceText}
              onChange={(event) => {
                setSourceText(event.target.value);
                if (translationError) setTranslationError(null);
              }}
              maxLength={MAX_TRANSLATION_CHARACTERS}
              aria-label="Phrase to translate"
              placeholder={
                direction === "regional_to_standard"
                  ? "Write a phrase in your regional dialect…"
                  : "Standard Bangla-এ লিখুন…"
              }
              className="min-h-52 resize-y border-0 bg-background px-4 py-4 text-base leading-7 shadow-none focus-visible:ring-1 sm:min-h-60"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={recording ? "destructive" : "outline"}
                  size="sm"
                  onClick={() => void handleRecording()}
                  disabled={isTranscribing}
                  aria-pressed={recording}
                >
                  {isTranscribing ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : recording ? (
                    <Square aria-hidden="true" className="size-3.5 fill-current" />
                  ) : (
                    <Mic aria-hidden="true" className="size-4" />
                  )}
                  {isTranscribing ? "Transcribing…" : recording ? "Stop & add voice" : "Record voice"}
                </Button>
                {sourceText && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSourceText("");
                      setTranslationError(null);
                    }}
                    aria-label="Clear phrase"
                  >
                    <X aria-hidden="true" />
                    Clear
                  </Button>
                )}
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">
                {sourceText.length.toLocaleString()} / {MAX_TRANSLATION_CHARACTERS.toLocaleString()}
              </span>
            </div>

            {voiceMessage && (
              <p className="mt-3 text-sm text-muted-foreground" role="status" aria-live="polite">
                {voiceMessage}
              </p>
            )}
            {translationError && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{translationError}</span>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <p className="text-xs text-muted-foreground">Your phrase is sent securely for translation.</p>
              <Button type="submit" size="lg" disabled={isTranslating || isTranscribing || !sourceText.trim()}>
                {isTranslating ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Send aria-hidden="true" className="size-4" />
                )}
                {isTranslating ? "Translating…" : "Translate"}
              </Button>
            </div>
          </form>

          <section className="flex min-w-0 flex-col rounded-lg border bg-card p-4 shadow-sm sm:p-5" aria-labelledby="translation-heading">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">To</p>
                <h2 id="translation-heading" className="mt-1 text-lg font-semibold">{targetLabel}</h2>
              </div>
              <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                <Languages aria-hidden="true" className="size-4" />
              </div>
            </div>

            <div className="mt-4 flex min-h-52 flex-1 items-start rounded-md bg-muted/60 p-4 sm:min-h-60 sm:p-5" aria-live="polite">
              {isTranslating ? (
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-primary" />
                  Finding the right words…
                </div>
              ) : translatedText ? (
                <p className="whitespace-pre-wrap text-base leading-8 sm:text-lg" lang="bn" dir="auto">
                  {translatedText}
                </p>
              ) : translationError ? (
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <p>Your translation will appear here when the service is available.</p>
                </div>
              ) : (
                <div className="flex max-w-sm flex-col items-start gap-3 py-2 text-muted-foreground">
                  <div className="flex size-10 items-center justify-center rounded-md border bg-card text-primary">
                    <ArrowRightLeft aria-hidden="true" className="size-5" />
                  </div>
                  <p className="text-sm leading-6">
                    Your translation will appear here. Type a phrase or record your voice to begin.
                  </p>
                </div>
              )}
            </div>

            {translatedText && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void copyTranslation()}>
                  <Clipboard aria-hidden="true" />
                  Copy
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={speakTranslation}>
                  <Volume2 aria-hidden="true" />
                  Listen
                </Button>
                {actionMessage && (
                  <span className="text-xs text-muted-foreground" role="status" aria-live="polite">
                    {actionMessage}
                  </span>
                )}
              </div>
            )}
          </section>
        </div>

        {translatedText && (
          <section className="mt-5 border-t pt-5" aria-labelledby="feedback-heading">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-md">
                <h2 id="feedback-heading" className="font-semibold">Was this translation helpful?</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your phrase and translation are not saved with your feedback.
                </p>
              </div>
              {feedbackState === "sent" ? (
                <p className="flex items-center gap-2 text-sm font-medium text-primary" role="status">
                  <Check aria-hidden="true" className="size-4" />
                  Thanks for helping improve translations.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={feedbackHelpful === true ? "default" : "outline"}
                    aria-pressed={feedbackHelpful === true}
                    onClick={() => {
                      setFeedbackHelpful(true);
                      setFeedbackState("idle");
                    }}
                  >
                    <ThumbsUp aria-hidden="true" />
                    Helpful
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={feedbackHelpful === false ? "default" : "outline"}
                    aria-pressed={feedbackHelpful === false}
                    onClick={() => {
                      setFeedbackHelpful(false);
                      setFeedbackState("idle");
                    }}
                  >
                    <ThumbsDown aria-hidden="true" />
                    Not helpful
                  </Button>
                </div>
              )}
            </div>

            {feedbackHelpful !== null && feedbackState !== "sent" && (
              <form className="mt-4 max-w-2xl" onSubmit={(event) => void handleFeedback(event)}>
                <label htmlFor="feedback-note" className="mb-1.5 block text-sm font-medium">
                  Add a note <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Textarea
                  id="feedback-note"
                  value={feedbackNote}
                  onChange={(event) => setFeedbackNote(event.target.value)}
                  maxLength={1000}
                  placeholder="What should we know about this translation?"
                  className="min-h-20 bg-card"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Button type="submit" size="sm" disabled={feedbackState === "sending"}>
                    {feedbackState === "sending" ? (
                      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                    ) : (
                      <Send aria-hidden="true" className="size-4" />
                    )}
                    {feedbackState === "sending" ? "Sending…" : "Send feedback"}
                  </Button>
                  {feedbackState === "error" && (
                    <p className="text-sm text-destructive" role="alert">
                      Feedback could not be sent. Please try again.
                    </p>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {feedbackNote.length} / 1000
                  </span>
                </div>
              </form>
            )}
          </section>
        )}

        <footer className="mt-10 border-t pt-4 text-xs leading-5 text-muted-foreground">
          Regional language can vary from place to place. Check important messages with a speaker when you can.
        </footer>
      </main>
    </div>
  );
}

async function transcribeRecording(audio: File): Promise<string> {
  const formData = new FormData();
  formData.append("audio", audio, audio.name);
  const response = await fetch("/api/transcribe", { method: "POST", body: formData });
  const raw = await response.text();

  if (!response.ok) {
    let message = "Voice transcription could not finish. Please try again.";
    try {
      const payload: unknown = JSON.parse(raw);
      if (isRecord(payload) && typeof payload["message"] === "string") message = payload["message"];
    } catch {
      // Keep the user-facing fallback when the service returns a non-JSON error.
    }
    throw new Error(message);
  }

  const transcript = extractTranscript(raw);
  if (!transcript) throw new Error("No speech was detected. Try a slightly longer recording.");
  return transcript;
}

function extractTranscript(raw: string): string {
  try {
    const payload: unknown = JSON.parse(raw);
    if (isRecord(payload)) {
      if (typeof payload["text"] === "string") return payload["text"].trim();
      if (typeof payload["transcript"] === "string") return payload["transcript"].trim();
    }
  } catch {
    // Streaming transcription responses are parsed below.
  }

  const fragments: string[] = [];
  let finalText: string | null = null;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    try {
      const event: unknown = JSON.parse(data);
      if (!isRecord(event)) continue;
      if (typeof event["text"] === "string") finalText = event["text"];
      if (typeof event["delta"] === "string") fragments.push(event["delta"]);
    } catch {
      // Ignore non-JSON SSE lines and keep collecting transcript events.
    }
  }
  return (finalText ?? fragments.join("")).trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}
