import { createFileRoute } from "@tanstack/react-router";

import { speechPlaybackRequestSchema } from "@/lib/translation-validation";
import { synthesizeTranslationAudio } from "@/lib/speech.server";

const MAX_SPEECH_REQUEST_BYTES = 32 * 1024;

class SpeechRequestTooLargeError extends Error {}

export const Route = createFileRoute("/api/speak")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const contentType = request.headers.get("content-type") ?? "";
        if (!contentType.toLowerCase().startsWith("application/json")) {
          return jsonError("Audio could not be prepared. Try again.", 415);
        }

        const declaredLength = Number(request.headers.get("content-length"));
        if (Number.isFinite(declaredLength) && declaredLength > MAX_SPEECH_REQUEST_BYTES) {
          return jsonError("The translation is too long to play.", 413);
        }

        let body: ArrayBuffer;
        try {
          body = await readBoundedBody(request);
        } catch (error) {
          if (error instanceof SpeechRequestTooLargeError) {
            return jsonError("The translation is too long to play.", 413);
          }
          return jsonError("Audio could not be prepared. Try again.", 400);
        }

        let payload: unknown;
        try {
          payload = JSON.parse(new TextDecoder().decode(body));
        } catch {
          return jsonError("Audio could not be prepared. Try again.", 400);
        }

        const validation = speechPlaybackRequestSchema.safeParse(payload);
        if (!validation.success) {
          return jsonError("Audio could not be prepared. Try again.", 400);
        }

        return synthesizeTranslationAudio(request, validation.data);
      },
    },
  },
});

async function readBoundedBody(request: Request): Promise<ArrayBuffer> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("The request has no body.");

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_SPEECH_REQUEST_BYTES) {
        void reader.cancel();
        throw new SpeechRequestTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = new ArrayBuffer(total);
  const bytes = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer;
}

function jsonError(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}