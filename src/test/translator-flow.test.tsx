import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  translateSpokenText: vi.fn(),
  recordWav: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  useServerFn: () => mocks.translateSpokenText,
}));
vi.mock("@/lib/audio-recording", () => ({
  recordWav: mocks.recordWav,
}));
vi.mock("@/lib/translation.functions", () => ({
  translateSpokenText: {},
}));

import { Route } from "@/routes/index";

const TranslatorPage = Route.options.component;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mocks.translateSpokenText.mockReset();
  mocks.recordWav.mockReset();
});

describe("voice-first translation flow", () => {
  it("waits for a dialect choice before generating audio for Standard Bangla", async () => {
    if (!TranslatorPage) throw new Error("The translator page is missing.");

    mocks.recordWav.mockResolvedValue({
      stop: async () => new File(["wav"], "recording.wav", { type: "audio/wav" }),
      cancel: vi.fn().mockResolvedValue(undefined),
    });
    mocks.translateSpokenText
      .mockResolvedValueOnce({ kind: "standard_bangla" })
      .mockResolvedValueOnce({ kind: "translated", text: "আঁই সিলেটি ভাষায় কইরাম" });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === "/api/transcribe") {
        return {
          ok: true,
          text: async () => JSON.stringify({ text: "আমি সিলেট যাব" }),
        } as Response;
      }
      return {
        ok: true,
        blob: async () => new Blob(["audio"], { type: "audio/mpeg" }),
      } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal(
      "Audio",
      class {
        preload = "auto";
        currentTime = 0;
        play = vi.fn().mockResolvedValue(undefined);
        pause = vi.fn();
        constructor(_source: string) {}
      },
    );

    render(<TranslatorPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop recording" }));

    expect(await screen.findByText("this was bangla, select rural language u want it to translate to")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input) === "/api/speak")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "সিলেটি" }));
    expect(await screen.findByText("আঁই সিলেটি ভাষায় কইরাম")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input) === "/api/speak")).toBe(true));

    const speakCall = fetchMock.mock.calls.find(([input]) => String(input) === "/api/speak");
    if (!speakCall) throw new Error("No speech request was made for the selected dialect.");
    const body = speakCall[1]?.body;
    if (typeof body !== "string") throw new Error("The speech request has no JSON body.");
    expect(JSON.parse(body)).toEqual({ text: "আঁই সিলেটি ভাষায় কইরাম", targetDialect: "sylheti" });
  });

  it("translates Standard Bangla to Bengali-script Chakma before requesting speech", async () => {
    if (!TranslatorPage) throw new Error("The translator page is missing.");

    mocks.recordWav.mockResolvedValue({
      stop: async () => new File(["wav"], "recording.wav", { type: "audio/wav" }),
      cancel: vi.fn().mockResolvedValue(undefined),
    });
    mocks.translateSpokenText
      .mockResolvedValueOnce({ kind: "standard_bangla" })
      .mockResolvedValueOnce({ kind: "translated", text: "তুই ভারী দোল" });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === "/api/transcribe") {
        return {
          ok: true,
          text: async () => JSON.stringify({ text: "তুমি খুব সুন্দর" }),
        } as Response;
      }
      return {
        ok: true,
        blob: async () => new Blob(["audio"], { type: "audio/mpeg" }),
      } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal(
      "Audio",
      class {
        preload = "auto";
        currentTime = 0;
        play = vi.fn().mockResolvedValue(undefined);
        pause = vi.fn();
        constructor(_source: string) {}
      },
    );

    render(<TranslatorPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop recording" }));
    await screen.findByText("this was bangla, select rural language u want it to translate to");
    fireEvent.click(screen.getByRole("button", { name: "চাকমা" }));

    expect(await screen.findByText("তুই ভারী দোল")).toBeInTheDocument();
    // Audio tools sit under the speaker icon and unlock once the file is ready.
    await waitFor(() => expect(screen.getByRole("button", { name: "Download audio" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Share audio" })).toBeEnabled();
    await waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input) === "/api/speak")).toBe(true));
    const speakCall = fetchMock.mock.calls.find(([input]) => String(input) === "/api/speak");
    if (!speakCall) throw new Error("No speech request was made for Chakma.");
    const body = speakCall[1]?.body;
    if (typeof body !== "string") throw new Error("The Chakma speech request has no JSON body.");
    expect(JSON.parse(body)).toEqual({ text: "তুই ভারী দোল", targetDialect: "chakma" });
  });

  it("stops an active microphone session when the translator unmounts", async () => {
    if (!TranslatorPage) throw new Error("The translator page is missing.");
    const cancel = vi.fn().mockResolvedValue(undefined);
    mocks.recordWav.mockResolvedValue({
      stop: async () => new File(["wav"], "recording.wav", { type: "audio/wav" }),
      cancel,
    });

    const { unmount } = render(<TranslatorPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    await screen.findByRole("button", { name: "Stop recording" });
    unmount();

    expect(cancel).toHaveBeenCalledOnce();
  });

  it("cancels microphone access that resolves after the translator has unmounted", async () => {
    if (!TranslatorPage) throw new Error("The translator page is missing.");
    type TestRecorder = { stop: () => Promise<File>; cancel: () => Promise<void> };
    let resolveRecorder: ((recorder: TestRecorder) => void) | undefined;
    const pendingRecorder = new Promise<TestRecorder>((resolve) => {
      resolveRecorder = resolve;
    });
    mocks.recordWav.mockReturnValue(pendingRecorder);

    const { unmount } = render(<TranslatorPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    await waitFor(() => expect(mocks.recordWav).toHaveBeenCalledOnce());
    unmount();

    const cancel = vi.fn().mockResolvedValue(undefined);
    if (!resolveRecorder) throw new Error("The recording request did not start.");
    resolveRecorder({
      stop: async () => new File(["wav"], "recording.wav", { type: "audio/wav" }),
      cancel,
    });
    await waitFor(() => expect(cancel).toHaveBeenCalledOnce());
  });
});