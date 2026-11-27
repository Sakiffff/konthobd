import { createServerFn } from "@tanstack/react-start";

import { saveTranslationFeedback } from "./translation-feedback.server";
import { translationFeedbackSchema, translationRequestSchema } from "./translation-validation";
import { translateWithAI } from "./translation.server";

export const translateText = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => translationRequestSchema.parse(input))
  .handler(async ({ data }) => translateWithAI(data));

export const submitTranslationFeedback = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => translationFeedbackSchema.parse(input))
  .handler(async ({ data }) => saveTranslationFeedback(data));