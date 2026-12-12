// Turns the spoken translation into a file people can download or share.
// The speech service returns playable audio (usually WAV); we convert it to MP3 in the browser.

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  );
}

export function extensionForAudio(mimeType: string): string {
  const type = mimeType.toLowerCase();
  if (type.includes("mpeg") || type.includes("mp3")) return "mp3";
  if (type.includes("wav") || type.includes("wave")) return "wav";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("mp4") || type.includes("aac")) return "m4a";
  if (type.includes("webm")) return "webm";
  return "audio";
}

export async function encodeMp3(source: Blob): Promise<Blob> {
  const AudioContextCtor = getAudioContextConstructor();
  if (!AudioContextCtor) throw new Error("Audio decoding is not supported here.");

  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const context = new AudioContextCtor();
  try {
    const decoded = await context.decodeAudioData(await source.arrayBuffer());

    // Mix everything down to one channel; speech does not need stereo.
    const length = decoded.length;
    const mono = new Float32Array(length);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
      const data = decoded.getChannelData(channel);
      for (let i = 0; i < length; i += 1) mono[i] = (mono[i] ?? 0) + (data[i] ?? 0) / decoded.numberOfChannels;
    }
    const samples = new Int16Array(length);
    for (let i = 0; i < length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, mono[i] ?? 0));
      samples[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }

    const encoder = new Mp3Encoder(1, decoded.sampleRate, 128);
    const parts: Uint8Array[] = [];
    const blockSize = 1152;
    for (let i = 0; i < samples.length; i += blockSize) {
      const chunk = encoder.encodeBuffer(samples.subarray(i, i + blockSize));
      if (chunk.length > 0) parts.push(new Uint8Array(chunk));
    }
    const tail = encoder.flush();
    if (tail.length > 0) parts.push(new Uint8Array(tail));
    if (parts.length === 0) throw new Error("MP3 conversion produced no audio.");

    return new Blob(parts as BlobPart[], { type: "audio/mpeg" });
  } finally {
    void context.close().catch(() => undefined);
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the file.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type ShareResult = "shared" | "cancelled" | "unsupported";

export async function shareAudioFile(file: File): Promise<ShareResult> {
  if (typeof navigator === "undefined" || !navigator.share || !navigator.canShare?.({ files: [file] })) {
    return "unsupported";
  }
  try {
    await navigator.share({ files: [file], title: "Konthobd" });
    return "shared";
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === "AbortError") return "cancelled";
    return "unsupported";
  }
}
