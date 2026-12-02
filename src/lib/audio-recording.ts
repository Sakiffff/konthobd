export function floatToPcm16le(samples: Float32Array): Uint8Array {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);

  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    const sample = Math.max(-1, Math.min(1, value));
    view.setInt16(index * 2, sample * (sample < 0 ? 32768 : 32767), true);
  }
  return bytes;
}

export function encodeWav(chunks: readonly Uint8Array[], sampleRate: number): Blob {
  const dataLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  if (dataLength % 2 !== 0) throw new Error("PCM data must contain complete samples.");

  const buffer = new ArrayBuffer(44 + dataLength);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const tag = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };

  tag(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export async function recordWav(): Promise<{
  stop: () => Promise<File>;
  cancel: () => Promise<void>;
}> {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
    throw new Error("Voice recording is not supported by this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
    await context.resume();
    const audioContext = context;
    const source = audioContext.createMediaStreamSource(stream);
    const node = audioContext.createScriptProcessor(4096, 1, 1);
    const chunks: Uint8Array[] = [];
    node.onaudioprocess = (event) =>
      chunks.push(floatToPcm16le(event.inputBuffer.getChannelData(0)));
    source.connect(node);
    node.connect(audioContext.destination);

    let stopped = false;
    const stopCapture = () => {
      if (stopped) return false;
      stopped = true;
      stream.getTracks().forEach((track) => track.stop());
      node.disconnect();
      source.disconnect();
      node.onaudioprocess = null;
      return true;
    };

    return {
      async stop() {
        if (!stopCapture()) throw new Error("This recording has already ended.");
        const blob = encodeWav(chunks, audioContext.sampleRate);
        await audioContext.close();
        if (blob.size < 2048) throw new Error("That recording was too short. Please try again.");
        return new File([blob], "recording.wav", { type: "audio/wav" });
      },
      async cancel() {
        if (!stopCapture()) return;
        chunks.length = 0;
        await audioContext.close();
      },
    };
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    await context?.close();
    throw error;
  }
}