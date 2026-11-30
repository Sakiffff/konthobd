import { createFileRoute } from "@tanstack/react-router";

import { readBoundedBody, RequestBodyTooLargeError } from "@/lib/bounded-request-body";
import { speechPlaybackRequestSchema } from "@/lib/translation-validation";
import { synthesizeTranslationAudio } from "@/lib/speech.server";

const MAX_SPEECH_REQUEST_BYTES = 32 * 1024;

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
          body = await readBoundedBody(request.body, MAX_SPEECH_REQUEST_BYTES);
        } catch (error) {
          if (error instanceof RequestBodyTooLargeError) {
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

function jsonError(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}