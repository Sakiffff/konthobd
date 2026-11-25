import { createServerFn } from "@tanstack/react-start";

import { translationRequestSchema } from "./translation-validation";
import { translateWithAI } from "./translation.server";

export const translateText = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => translationRequestSchema.parse(input))
  .handler(async ({ data }) => translateWithAI(data));