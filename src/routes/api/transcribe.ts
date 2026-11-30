import { createFileRoute } from "@tanstack/react-router";

import { readBoundedBody, RequestBodyTooLargeError } from "@/lib/bounded-request-body";
import { MAX_AUDIO_REQUEST_BYTES } from "@/lib/translation-config";
import { transcribeAudio } from "@/lib/transcription.server";

export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const contentType = request.headers.get("content-type") ?? "";
        if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
          return jsonError("Send a voice recording to transcribe.", 415);
        }

        const declaredLength = Number(request.headers.get("content-length"));
        if (Number.isFinite(declaredLength) && declaredLength > MAX_AUDIO_REQUEST_BYTES) {
          return jsonError("Choose a shorter recording and try again.", 413);
        }

        let body: ArrayBuffer;
        try {
          body = await readBoundedBody(request.body, MAX_AUDIO_REQUEST_BYTES);
        } catch (error) {
          if (error instanceof RequestBodyTooLargeError) {
            return jsonError("Choose a shorter recording and try again.", 413);
          }
          return jsonError("The recording could not be read. Please try again.", 400);
        }

        try {
          const headers = new Headers({ "Content-Type": contentType });
          const form = await new Request(request.url, { method: "POST", headers, body }).formData();
          const audioFields = form.getAll("audio");
          const audio = audioFields[0];
          if (audioFields.length !== 1 || typeof File === "undefined" || !(audio instanceof File)) {
            return jsonError("Choose or record one audio clip to transcribe.", 400);
          }
          return await transcribeAudio(request, audio);
        } catch {
          return jsonError("The recording could not be read. Please try again.", 400);
        }
      },
    },
  },
});

function jsonError(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}