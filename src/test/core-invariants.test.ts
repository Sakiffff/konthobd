import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { encodeWav, floatToPcm16le } from "@/lib/audio-recording";
import { readBoundedBody, RequestBodyTooLargeError } from "@/lib/bounded-request-body";
import { getGatewayFailure } from "@/lib/ai/gateway-access.server";
import { DIALECTS, DIALECT_IDS, MAX_TRANSLATION_CHARACTERS } from "@/lib/translation-config";
import { spokenTranslationResultSchema } from "@/lib/translation-validation";

function makeStream(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

function splitBytes(bytes: Uint8Array, cuts: readonly number[]): Uint8Array[] {
  const boundaries = [
    0,
    ...cuts.map((cut) => cut % (bytes.length + 1)),
    bytes.length,
  ].sort((left, right) => left - right);

  return boundaries.slice(1).map((end, index) => bytes.slice(boundaries[index] ?? 0, end));
}

function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("The WAV blob could not be read."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("The WAV blob could not be read."));
    reader.readAsArrayBuffer(blob);
  });
}

describe("core input and output invariants", () => {
  it("keeps exactly one nonblank display label for every supported dialect", () => {
    expect(new Set(DIALECTS.map(({ id }) => id)).size).toBe(DIALECT_IDS.length);
    expect(DIALECTS).toHaveLength(DIALECT_IDS.length);
    fc.assert(
      fc.property(fc.constantFrom(...DIALECT_IDS), (id) => {
        const matches = DIALECTS.filter((dialect) => dialect.id === id);
        return matches.length === 1 && Boolean(matches[0]?.english.trim() && matches[0]?.bangla.trim());
      }),
    );
  });

  it("trims arbitrary nonblank translated output while keeping it within the speech limit", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: MAX_TRANSLATION_CHARACTERS }).filter((text) => text.trim().length > 0),
        (text) => {
          const parsed = spokenTranslationResultSchema.safeParse({ kind: "translated", text });
          return parsed.success && parsed.data.kind === "translated" && parsed.data.text === text.trim();
        },
      ),
    );
  });

  it("rejects every translated result that exceeds the speech limit", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: MAX_TRANSLATION_CHARACTERS }), (text) => {
        const oversized = `${"x".repeat(MAX_TRANSLATION_CHARACTERS + 1)}${text}`;
        return !spokenTranslationResultSchema.safeParse({ kind: "translated", text: oversized }).success;
      }),
    );
  });
});

describe("audio encoding invariants", () => {
  it("converts arbitrary samples to clamped signed 16-bit little-endian PCM", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1_500_000, max: 1_500_000 }), { maxLength: 128 }),
        (values) => {
          const samples = Float32Array.from(values, (value) => value / 1_000_000);
          const bytes = floatToPcm16le(samples);
          const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

          if (bytes.byteLength !== samples.length * 2) return false;
          for (let index = 0; index < samples.length; index += 1) {
            const value = samples[index] ?? 0;
            const clipped = Math.max(-1, Math.min(1, value));
            const expected = Math.trunc(clipped * (clipped < 0 ? 32768 : 32767));
            if (view.getInt16(index * 2, true) !== expected) return false;
          }
          return true;
        },
      ),
    );
  });

  it("writes a valid WAV header independent of how PCM bytes are chunked", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: -32768, max: 32767 }), { maxLength: 128 }),
        fc.array(fc.nat(), { maxLength: 20 }),
        async (samples, cuts) => {
          const pcm = new Uint8Array(samples.length * 2);
          const pcmView = new DataView(pcm.buffer);
          samples.forEach((sample, index) => pcmView.setInt16(index * 2, sample, true));

          const [partitionedBuffer, contiguousBuffer] = await Promise.all([
            readBlob(encodeWav(splitBytes(pcm, cuts), 48000)),
            readBlob(encodeWav([pcm], 48000)),
          ]);
          const partitioned = new Uint8Array(partitionedBuffer);
          const contiguous = new Uint8Array(contiguousBuffer);
          if (partitioned.length !== 44 + pcm.length || partitioned.length !== contiguous.length) return false;
          if (!partitioned.every((byte, index) => byte === contiguous[index])) return false;

          const view = new DataView(partitionedBuffer);
          return (
            String.fromCharCode(...partitioned.slice(0, 4)) === "RIFF" &&
            String.fromCharCode(...partitioned.slice(8, 12)) === "WAVE" &&
            view.getUint32(4, true) === partitioned.length - 8 &&
            view.getUint32(24, true) === 48000 &&
            view.getUint32(28, true) === 96000 &&
            view.getUint16(32, true) === 2 &&
            view.getUint16(34, true) === 16 &&
            view.getUint32(40, true) === pcm.length
          );
        },
      ),
    );
  });
});

describe("bounded request-body invariants", () => {
  it("preserves bytes regardless of stream chunk boundaries", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.uint8Array({ maxLength: 40 }), { maxLength: 10 }),
        async (chunks) => {
          const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
          const expected = new Uint8Array(total);
          let offset = 0;
          for (const chunk of chunks) {
            expected.set(chunk, offset);
            offset += chunk.byteLength;
          }

          const actual = new Uint8Array(await readBoundedBody(makeStream(chunks), total));
          return actual.length === expected.length && actual.every((byte, index) => byte === expected[index]);
        },
      ),
    );
  });

  it("rejects a stream one byte over its configured limit", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 128 }), async (limit) => {
        try {
          await readBoundedBody(makeStream([new Uint8Array(limit + 1)]), limit);
          return false;
        } catch (error) {
          return error instanceof RequestBodyTooLargeError;
        }
      }),
    );
  });
});

describe("provider availability invariants", () => {
  it("does not persist transient authorization, not-found, rate, or server failures", () => {
    fc.assert(
      fc.property(fc.constantFrom(401, 404, 429), (status) =>
        !getGatewayFailure(status, {}).persistProviderDenial,
      ),
    );
    fc.assert(
      fc.property(fc.integer({ min: 500, max: 599 }), (status) =>
        !getGatewayFailure(status, {}).persistProviderDenial,
      ),
    );
  });

  it("does not persist workspace blocks, but persists a provider access denial", () => {
    fc.assert(
      fc.property(fc.constantFrom("credit_limit", "ai_disabled", "workspace_ai_disabled"), (type) =>
        !getGatewayFailure(403, { type }).persistProviderDenial,
      ),
    );
    expect(getGatewayFailure(403, { type: "provider_access_denied" }).persistProviderDenial).toBe(true);
  });
});