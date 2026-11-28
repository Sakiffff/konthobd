import { GatewayError } from "@lovable.dev/ai-gateway";

type GatewayPayload = {
  message?: unknown;
  error?: { message?: unknown; type?: unknown } | unknown;
  type?: unknown;
};

export type GatewayFailure = {
  status: number;
  message: string;
  persistProviderDenial: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

export function getGatewayFailure(status: number, payload: unknown): GatewayFailure {
  const root = isRecord(payload) ? (payload as GatewayPayload) : undefined;
  const nested = isRecord(root?.error) ? root.error : undefined;
  const suppliedMessage = root?.message ?? nested?.["message"];
  const suppliedType = root?.type ?? nested?.["type"];
  const type = typeof suppliedType === "string" ? suppliedType.toLowerCase() : "";
  const message = typeof suppliedMessage === "string" ? suppliedMessage.trim().slice(0, 500) : "";
  const workspaceBlock =
    type.includes("credit") || type.includes("ai_disabled") || type.includes("workspace_ai");

  if (status === 401) {
    return {
      status,
      message: "Translation is not available right now. Please try again later.",
      persistProviderDenial: false,
    };
  }
  if (status === 404) {
    return { status, message: "The translation service is unavailable right now.", persistProviderDenial: false };
  }
  if (status === 429) {
    return {
      status,
      message: "Lots of people are translating right now. Please try again in a moment.",
      persistProviderDenial: false,
    };
  }
  if (status >= 500) {
    return {
      status,
      message: "The translation service is temporarily unavailable. Please try again in a moment.",
      persistProviderDenial: false,
    };
  }

  return {
    status,
    message: message || "The translation could not be completed. Please check your phrase and try again.",
    persistProviderDenial: status === 403 && !workspaceBlock,
  };
}

export async function getGatewayFailureFromResponse(response: Response): Promise<GatewayFailure> {
  let payload: unknown;
  try {
    const raw = await response.clone().text();
    payload = raw ? JSON.parse(raw) : undefined;
  } catch {
    payload = undefined;
  }
  return getGatewayFailure(response.status, payload);
}

export async function getOpenAiProviderDenial(): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("ai_gateway_provider_blocks")
    .select("message")
    .eq("provider_id", "openai")
    .maybeSingle();

  if (error) throw new Error("AI availability could not be checked.");
  return data?.message ?? null;
}

export async function saveOpenAiProviderDenial(message: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("ai_gateway_provider_blocks").upsert({
    provider_id: "openai",
    message: message.slice(0, 500),
    blocked_at: new Date().toISOString(),
  });

  if (error) throw new Error("AI availability could not be saved.");
}

export async function getGoogleProviderDenial(): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("ai_gateway_provider_blocks")
    .select("message")
    .eq("provider_id", "google")
    .maybeSingle();

  if (error) throw new Error("AI availability could not be checked.");
  return data?.message ?? null;
}

export async function saveGoogleProviderDenial(message: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("ai_gateway_provider_blocks").upsert({
    provider_id: "google",
    message: message.slice(0, 500),
    blocked_at: new Date().toISOString(),
  });

  if (error) throw new Error("AI availability could not be saved.");
}

export async function handleOpenAiGatewayFailure(error: unknown, fallback: string): Promise<string> {
  if (!(error instanceof GatewayError)) return fallback;

  console.error("Lovable AI request failed", {
    code: error.code,
    status: error.httpStatus,
    requestId: error.ids?.requestId,
    provider: error.remote?.provider,
  });

  if (error.httpStatus === 403) {
    const failure = getGatewayFailure(error.httpStatus, {
      message: error.message,
      type: error.remote?.type ?? error.code,
    });
    if (failure.persistProviderDenial) {
      try {
        await saveOpenAiProviderDenial(error.message);
      } catch {
        return "Translation is unavailable right now.";
      }
      return "Translation is unavailable right now.";
    }
  }

  if (error.code === "rate_limited") return "Try again in a moment.";
  if (error.code === "permission_denied" || error.code === "payment_required") {
    return "Translation is unavailable right now.";
  }
  return fallback;
}

export async function handleGoogleGatewayFailure(error: unknown, fallback: string): Promise<string> {
  if (!(error instanceof GatewayError)) return fallback;

  console.error("Lovable AI speech request failed", {
    code: error.code,
    status: error.httpStatus,
    requestId: error.ids?.requestId,
    provider: error.remote?.provider,
  });

  if (error.httpStatus === 403) {
    const failure = getGatewayFailure(error.httpStatus, {
      message: error.message,
      type: error.remote?.type ?? error.code,
    });
    if (failure.persistProviderDenial) {
      try {
        await saveGoogleProviderDenial(error.message);
      } catch {
        return "Audio playback is unavailable right now.";
      }
      return "Audio playback is unavailable right now.";
    }
  }

  if (error.code === "rate_limited") return "Try again in a moment.";
  if (error.code === "permission_denied" || error.code === "payment_required") {
    return "Audio playback is unavailable right now.";
  }
  return fallback;
}