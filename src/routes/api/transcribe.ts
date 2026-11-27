import { createFileRoute } from "@tanstack/react-router";

import { MAX_AUDIO_REQUEST_BYTES } from "@/lib/translation-config";
import { transcribeAudio } from "@/lib/transcription.server";

class AudioRequestTooLargeError extends Error {}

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
          body = await readBoundedBody(request);
        } catch (error) {
          if (error instanceof AudioRequestTooLargeError) {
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
      if (total > MAX_AUDIO_REQUEST_BYTES) {
        void reader.cancel();
        throw new AudioRequestTooLargeError();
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