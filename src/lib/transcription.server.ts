import { GatewayError, transcribeAudio as transcribeWithGateway } from "@lovable.dev/ai-gateway";

import { getOpenAiProviderDenial, handleOpenAiGatewayFailure } from "./ai/gateway-access.server";
import { MAX_AUDIO_BYTES } from "./translation-config";

function jsonError(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function transcribeAudio(request: Request, audio: File): Promise<Response> {
  if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES || !audio.type.startsWith("audio/")) {
    return jsonError("Choose or record a non-empty audio clip under 20 MB.", 400);
  }

  try {
    const blockedMessage = await getOpenAiProviderDenial();
    if (blockedMessage) return jsonError("Voice translation is unavailable right now.", 403);
  } catch {
    return jsonError("Try again.", 503);
  }

  try {
    const runId = request.headers.get("X-Lovable-AIG-Run-ID")?.trim();
    const result = await transcribeWithGateway(
      {
        model: "openai/gpt-transcribe",
        file: audio,
        language: "bn",
        response_format: "json",
      },
      runId ? { runId } : undefined,
    );
    const text = typeof result === "string" ? result : result.text;
    return Response.json(
      { text: text.trim() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const message = await handleOpenAiGatewayFailure(error, "Try again.");
    const status = error instanceof GatewayError ? error.httpStatus ?? 502 : 502;
    return jsonError(message, status);
  }
}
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