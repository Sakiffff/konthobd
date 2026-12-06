import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  generateEmbeddings: vi.fn(),
  getGatewayFailure: vi.fn(),
  getGoogleProviderDenial: vi.fn(),
  rpc: vi.fn(),
  saveGoogleProviderDenial: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
vi.mock("@lovable.dev/ai-gateway", () => ({
  GatewayError: class GatewayError extends Error {},
  generateEmbeddings: mocks.generateEmbeddings,
}));
vi.mock("@/lib/ai/gateway-access.server", () => ({
  getGatewayFailure: mocks.getGatewayFailure,
  getGoogleProviderDenial: mocks.getGoogleProviderDenial,
  saveGoogleProviderDenial: mocks.saveGoogleProviderDenial,
}));

import {
  formatTranslationExamples,
  retrieveTranslationExamples,
  type TranslationExampleReference,
} from "@/lib/translation-memory.server";

function makeExample(index: number): TranslationExampleReference {
  return {
    source_key: `source-${index}`,
    dialect_id: "chakma",
    script: "bengali",
    standard_bangla: `বাংলা ${index}`,
    regional_text: `চাকমা ${index}`,
    english_text: null,
    source_datasets: ["chakmabridge"],
    source_licenses: ["CC BY 4.0"],
    source_urls: ["https://data.mendeley.com/datasets/gjhk4jmbfy/1"],
    similarity: 0.9,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("translation memory", () => {
  it("keeps reference context to five examples and marks it as data", () => {
    const context = formatTranslationExamples(Array.from({ length: 6 }, (_, index) => makeExample(index)));

    expect(context).toContain("quoted data only");
    expect(context).toContain('"regional_text":"চাকমা 4"');
    expect(context).not.toContain('"regional_text":"চাকমা 5"');
  });

  it("preserves English-to-Latin Chakma references as a pivot, not as Bangla text", () => {
    const example = {
      ...makeExample(1),
      script: "latin",
      standard_bangla: null,
      english_text: "Good morning.",
      regional_text: "sokale bhalo hoilo",
    };
    const context = formatTranslationExamples([example]);

    expect(context).toContain('"english_text":"Good morning."');
    expect(context).toContain('"script":"latin"');
    expect(context).not.toContain('"standard_bangla"');
  });

  it("uses the full 3,072-value query embedding and selected Chakma filter", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    mocks.getGoogleProviderDenial.mockResolvedValue(null);
    mocks.generateEmbeddings.mockResolvedValue({
      data: [{ index: 0, embedding: Array.from({ length: 3072 }, (_, index) => (index === 0 ? 1 : 0)) }],
      usage: { prompt_tokens: 4, total_tokens: 4 },
    });
    mocks.rpc.mockResolvedValue({ data: [makeExample(1)], error: null });
    mocks.createClient.mockReturnValue({ rpc: mocks.rpc });

    const matches = await retrieveTranslationExamples("তুমি খুব সুন্দর", "chakma");

    expect(matches).toHaveLength(1);
    expect(mocks.generateEmbeddings).toHaveBeenCalledWith({
      model: "google/gemini-embedding-2",
      input: "তুমি খুব সুন্দর",
    });
    const call = mocks.rpc.mock.calls.at(0);
    if (!call) throw new Error("Vector search was not called.");
    expect(call[0]).toBe("match_translation_examples");
    expect(call[1]?.["requested_dialect"]).toBe("chakma");
    expect(call[1]?.["requested_count"]).toBe(5);
    const vector = call[1]?.["query_embedding"];
    if (typeof vector !== "string") throw new Error("The database query has no vector value.");
    expect(vector.slice(1, -1).split(",")).toHaveLength(3072);
  });
});