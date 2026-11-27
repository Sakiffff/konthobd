import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { TranslationFeedback } from "./translation-validation";

export async function saveTranslationFeedback(feedback: TranslationFeedback): Promise<{
  ok: boolean;
  message?: string;
}> {
  const url = process.env["SUPABASE_URL"];
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !publishableKey) {
    return { ok: false, message: "Feedback could not be sent right now." };
  }

  const client = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
        if (headers.get("Authorization") === `Bearer ${publishableKey}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", publishableKey);
        return fetch(input, { ...init, headers });
      },
    },
  });

  const { error } = await client.from("translation_feedback").insert({
    was_helpful: feedback.wasHelpful,
    note: feedback.note?.trim() || null,
    dialect: feedback.dialect,
    direction: feedback.direction,
  });
  if (error) return { ok: false, message: "Feedback could not be sent right now." };
  return { ok: true };
}