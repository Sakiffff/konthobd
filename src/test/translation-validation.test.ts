import { describe, expect, it } from "vitest";

import {
  MAX_FEEDBACK_NOTE_CHARACTERS,
  MAX_TRANSLATION_CHARACTERS,
} from "@/lib/translation-config";
import {
  speechPlaybackRequestSchema,
  spokenTranslationResultSchema,
  spokenTranslationRequestSchema,
  translationFeedbackSchema,
} from "@/lib/translation-validation";

describe("translator input limits", () => {
  it("accepts voice input at the 3,000-character limit and rejects one character more", () => {
    const request = { text: "a".repeat(MAX_TRANSLATION_CHARACTERS) };

    expect(spokenTranslationRequestSchema.safeParse(request).success).toBe(true);
    expect(
      spokenTranslationRequestSchema.safeParse({ ...request, text: `${request.text}a` }).success,
    ).toBe(false);
  });

  it("accepts a feedback note at the 1,000-character limit and rejects one character more", () => {
    const feedback = {
      wasHelpful: false,
      dialect: "chittagonian",
      direction: "standard_to_regional",
      note: "n".repeat(MAX_FEEDBACK_NOTE_CHARACTERS),
    };

    expect(translationFeedbackSchema.safeParse(feedback).success).toBe(true);
    expect(
      translationFeedbackSchema.safeParse({ ...feedback, note: `${feedback.note}n` }).success,
    ).toBe(false);
  });

  it("rejects blank phrases and unsupported dialects", () => {
    expect(
      spokenTranslationRequestSchema.safeParse({ text: "   " }).success,
    ).toBe(false);
    expect(
      spokenTranslationRequestSchema.safeParse({ text: "A phrase", targetDialect: "unknown" }).success,
    ).toBe(false);
  });

  it("accepts voice input with or without a supported destination dialect", () => {
    expect(spokenTranslationRequestSchema.safeParse({ text: "একটি কথা" }).success).toBe(true);
    expect(
      spokenTranslationRequestSchema.safeParse({ text: "একটি কথা", targetDialect: "sylheti" })
        .success,
    ).toBe(true);
    expect(
      spokenTranslationRequestSchema.safeParse({ text: "একটি কথা", targetDialect: "unknown" })
        .success,
    ).toBe(false);
  });

  it("accepts Chakma as a Bengali-script translation and playback destination", () => {
    expect(spokenTranslationRequestSchema.safeParse({ text: "একটি কথা", targetDialect: "chakma" }).success).toBe(true);
    expect(speechPlaybackRequestSchema.safeParse({ text: "তুই ভারী দোল", targetDialect: "chakma" }).success).toBe(true);
    expect(
      translationFeedbackSchema.safeParse({
        wasHelpful: true,
        dialect: "chakma",
        direction: "standard_to_regional",
      }).success,
    ).toBe(true);
  });

  it("accepts speech playback text at the translation limit and rejects blank or oversized text", () => {
    const request = { text: "a".repeat(MAX_TRANSLATION_CHARACTERS) };

    expect(speechPlaybackRequestSchema.safeParse(request).success).toBe(true);
    expect(
      speechPlaybackRequestSchema.safeParse({ text: `${request.text}a` }).success,
    ).toBe(false);
    expect(speechPlaybackRequestSchema.safeParse({ text: "   " }).success).toBe(false);
  });

  it("accepts a supported dialect as the speech destination and rejects unknown destinations", () => {
    expect(
      speechPlaybackRequestSchema.safeParse({ text: "ئۇيغۇر؟", targetDialect: "sylheti" }).success,
    ).toBe(true);
    expect(
      speechPlaybackRequestSchema.safeParse({ text: "একটি কথা", targetDialect: "unknown" })
        .success,
    ).toBe(false);
  });

  it("rejects provider translations that cannot be spoken within the phrase limit", () => {
    expect(
      spokenTranslationResultSchema.safeParse({ kind: "translated", text: "x".repeat(MAX_TRANSLATION_CHARACTERS) })
        .success,
    ).toBe(true);
    expect(
      spokenTranslationResultSchema.safeParse({
        kind: "translated",
        text: "x".repeat(MAX_TRANSLATION_CHARACTERS + 1),
      }).success,
    ).toBe(false);
    expect(spokenTranslationResultSchema.safeParse({ kind: "translated", text: "   " }).success).toBe(false);
  });
});