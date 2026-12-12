import { afterEach, describe, expect, it, vi } from "vitest";

import { encodeMp3, extensionForAudio, shareAudioFile } from "@/lib/audio-export";

describe("audio export", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("names files by their real audio type", () => {
    expect(extensionForAudio("audio/wav")).toBe("wav");
    expect(extensionForAudio("audio/x-wav")).toBe("wav");
    expect(extensionForAudio("audio/mpeg")).toBe("mp3");
    expect(extensionForAudio("something/else")).toBe("audio");
  });

  it("encodes decoded audio into a real MP3 file", async () => {
    const sampleRate = 24000;
    const samples = new Float32Array(sampleRate); // one second of a 440 Hz tone
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
    class FakeAudioContext {
      decodeAudioData() {
        return Promise.resolve({
          length: samples.length,
          numberOfChannels: 1,
          sampleRate,
          getChannelData: () => samples,
        });
      }
      close() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);
    Object.defineProperty(window, "AudioContext", { value: FakeAudioContext, configurable: true });

    // jsdom's Blob has no arrayBuffer(); real browsers do, so give the encoder a stand-in.
    const source = { arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) } as Blob;
    const mp3 = await encodeMp3(source);
    expect(mp3.type).toBe("audio/mpeg");
    expect(mp3.size).toBeGreaterThan(1000);
    const header = new Uint8Array(
      await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(mp3.slice(0, 2));
      }),
    );
    expect(header[0]).toBe(0xff); // MP3 frame sync
    expect((header[1] ?? 0) & 0xe0).toBe(0xe0);
  });

  it("reports sharing as unsupported when the browser cannot share files", async () => {
    vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined });
    const file = new File([new Uint8Array(4)], "a.mp3", { type: "audio/mpeg" });
    expect(await shareAudioFile(file)).toBe("unsupported");
  });

  it("treats cancelling the share sheet as cancelled, not an error", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("cancelled", "AbortError"));
    vi.stubGlobal("navigator", { ...navigator, share, canShare: () => true });
    const file = new File([new Uint8Array(4)], "a.mp3", { type: "audio/mpeg" });
    expect(await shareAudioFile(file)).toBe("cancelled");
    expect(share).toHaveBeenCalledWith({ files: [file], title: "Konthobd" });
  });
});
