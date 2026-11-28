import { z } from "zod";

import {
  DIALECT_IDS,
  MAX_FEEDBACK_NOTE_CHARACTERS,
  MAX_TRANSLATION_CHARACTERS,
  TRANSLATION_DIRECTIONS,
} from "./translation-config";

export const translationRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Enter a phrase to translate.")
    .max(MAX_TRANSLATION_CHARACTERS, `Keep each translation under ${MAX_TRANSLATION_CHARACTERS} characters.`),
  dialect: z.enum(DIALECT_IDS),
  direction: z.enum(TRANSLATION_DIRECTIONS),
});

export const spokenTranslationRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Speak a phrase to translate.")
    .max(MAX_TRANSLATION_CHARACTERS, `Keep each translation under ${MAX_TRANSLATION_CHARACTERS} characters.`),
  targetDialect: z.enum(DIALECT_IDS).optional(),
});

export const speechPlaybackRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "No translated text is available to speak.")
    .max(MAX_TRANSLATION_CHARACTERS, `Keep each translation under ${MAX_TRANSLATION_CHARACTERS} characters.`),
  targetDialect: z.enum(DIALECT_IDS).optional(),
});

export const translationFeedbackSchema = z.object({
  wasHelpful: z.boolean(),
  note: z.string().trim().max(MAX_FEEDBACK_NOTE_CHARACTERS).optional(),
  dialect: z.enum(DIALECT_IDS),
  direction: z.enum(TRANSLATION_DIRECTIONS),
});

export type TranslationRequest = z.infer<typeof translationRequestSchema>;
export type SpokenTranslationRequest = z.infer<typeof spokenTranslationRequestSchema>;
export type SpeechPlaybackRequest = z.infer<typeof speechPlaybackRequestSchema>;
export type TranslationFeedback = z.infer<typeof translationFeedbackSchema>;