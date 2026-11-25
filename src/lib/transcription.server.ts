import { getGatewayFailureFromResponse, getOpenAiProviderDenial, saveOpenAiProviderDenial } from "./ai/gateway-access.server";
import { createLovableAiGatewayRunIdFetch, getLovableAiGatewayResponseHeaders } from "./ai/run-id";
import { MAX_AUDIO_BYTES } from "./translation-config";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/audio/transcriptions";

function jsonError(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function transcribeAudio(request: Request, audio: File): Promise<Response> {
  if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES || !audio.type.startsWith("audio/")) {
    return jsonError("Choose or record a non-empty audio clip under 20 MB.", 400);
  }

  try {
    const blockedMessage = await getOpenAiProviderDenial();
    if (blockedMessage) return jsonError(blockedMessage, 403);
  } catch {
    return jsonError("Voice transcription is temporarily unavailable. Please try again later.", 503);
  }

  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return jsonError("Voice transcription is not available right now.", 503);

  const form = new FormData();
  form.append("model", "openai/gpt-transcribe");
  form.append("file", audio, "recording.wav");
  form.append("response_format", "json");
  form.append("stream", "true");

  const runIdFetch = createLovableAiGatewayRunIdFetch(request.headers.get("X-Lovable-AIG-Run-ID") ?? undefined);
  try {
    const response = await runIdFetch.fetch(GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: form,
      signal: request.signal,
    });

    if (!response.ok) {
      const failure = await getGatewayFailureFromResponse(response);
      if (failure.persistProviderDenial) {
        try {
          await saveOpenAiProviderDenial(failure.message);
        } catch {
          return jsonError("Voice transcription is unavailable right now. Please try again later.", 503);
        }
      }
    }

    const headers = getLovableAiGatewayResponseHeaders(response.headers, {
      "Content-Type": response.headers.get("Content-Type") ?? "application/json",
      "Cache-Control": response.headers.get("Cache-Control") ?? "no-cache, no-transform",
    });
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return jsonError("Voice transcription could not finish. Please try again.", 502);
  }
}