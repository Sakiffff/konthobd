import { createServerFn } from "@tanstack/react-start";

import { spokenTranslationRequestSchema } from "./translation-validation";
import { translateSpokenTextWithAI } from "./translation.server";

export const translateSpokenText = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => spokenTranslationRequestSchema.parse(input))
  .handler(async ({ data }) => translateSpokenTextWithAI(data));