import { GatewayError, generateSpeech } from "@lovable.dev/ai-gateway";

import {
  getGoogleProviderDenial,
  handleGoogleGatewayFailure,
} from "./ai/gateway-access.server";
import { DIALECTS } from "./translation-config";
import type { SpeechPlaybackRequest } from "./translation-validation";

function jsonError(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function synthesizeTranslationAudio(
  request: Request,
  input: SpeechPlaybackRequest,
): Promise<Response> {
  const dialect = input.targetDialect
    ? DIALECTS.find((item) => item.id === input.targetDialect)
    : undefined;
  if (input.targetDialect && !dialect) {
    return jsonError("Choose a supported regional language.", 400);
  }

  try {
    const blockedMessage = await getGoogleProviderDenial();
    if (blockedMessage) return jsonError("Audio playback is unavailable right now.", 403);
  } catch {
    return jsonError("Audio playback is temporarily unavailable.", 503);
  }

  const runId = request.headers.get("X-Lovable-AIG-Run-ID")?.trim();
  try {
    const audio = await generateSpeech(
      {
        model: "google/gemini-3.1-flash-tts-preview",
        contents: [{ role: "user", parts: [{ text: input.text }] }],
        systemInstruction: {
          parts: [
            {
              text: dialect
                ? `Speak the provided text naturally in the ${dialect.english} dialect as spoken in Bangladesh. Keep the wording exactly as provided; do not translate it into Standard Bangla, paraphrase, or add words.`
                : "Speak the provided text naturally in Standard Bangla as spoken in Bangladesh. Keep the wording exactly as provided; do not translate, paraphrase, or add words.",
            },
          ],
        },
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            languageCode: "bn-BD",
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
        },
      },
      { signal: request.signal, ...(runId ? { runId } : {}) },
    );

    return new Response(audio.body, {
      headers: {
        "Content-Type": audio.contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const message = await handleGoogleGatewayFailure(error, "Audio could not be prepared. Try again.");
    const status = error instanceof GatewayError ? error.httpStatus ?? 502 : 502;
    return jsonError(message, status);
  }
}