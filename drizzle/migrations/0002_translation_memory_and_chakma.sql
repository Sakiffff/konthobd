CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.translation_examples (
  source_key text PRIMARY KEY,
  dialect_id text NOT NULL CHECK (dialect_id IN ('sylheti', 'chittagonian', 'noakhali', 'rangpuri', 'barishal', 'mymensingh', 'chakma')),
  script text NOT NULL CHECK (script IN ('bengali', 'latin')),
  standard_bangla text,
  regional_text text NOT NULL,
  english_text text,
  source_datasets text[] NOT NULL,
  source_licenses text[] NOT NULL,
  source_urls text[] NOT NULL,
  embedding extensions.halfvec(3072) NOT NULL,
  CONSTRAINT translation_examples_has_anchor CHECK (nullif(btrim(standard_bangla), '') IS NOT NULL OR nullif(btrim(english_text), '') IS NOT NULL),
  CONSTRAINT translation_examples_source_metadata_present CHECK (cardinality(source_datasets) > 0 AND cardinality(source_licenses) > 0 AND cardinality(source_urls) > 0)
);
GRANT SELECT ON public.translation_examples TO anon, authenticated;
GRANT ALL ON public.translation_examples TO service_role;
ALTER TABLE public.translation_examples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read translation source examples"
  ON public.translation_examples
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX translation_examples_dialect_idx ON public.translation_examples (dialect_id);
CREATE INDEX translation_examples_embedding_hnsw_idx
  ON public.translation_examples
  USING hnsw (embedding extensions.halfvec_cosine_ops);

CREATE FUNCTION public.match_translation_examples(
  query_embedding extensions.halfvec(3072),
  requested_dialect text DEFAULT NULL,
  requested_count integer DEFAULT 5
)
RETURNS TABLE (
  source_key text,
  dialect_id text,
  script text,
  standard_bangla text,
  regional_text text,
  english_text text,
  source_datasets text[],
  source_licenses text[],
  source_urls text[],
  similarity double precision
)
LANGUAGE sql
STABLE
SET search_path = public, extensions
AS $$
  SELECT
    example.source_key,
    example.dialect_id,
    example.script,
    example.standard_bangla,
    example.regional_text,
    example.english_text,
    example.source_datasets,
    example.source_licenses,
    example.source_urls,
    1 - (example.embedding <=> query_embedding) AS similarity
  FROM public.translation_examples AS example
  WHERE (requested_dialect IS NULL OR example.dialect_id = requested_dialect)
    AND (requested_dialect = 'chakma' OR example.script = 'bengali')
  ORDER BY example.embedding <=> query_embedding
  LIMIT LEAST(GREATEST(COALESCE(requested_count, 5), 1), 5)
$$;
REVOKE ALL ON FUNCTION public.match_translation_examples(extensions.halfvec, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_translation_examples(extensions.halfvec, text, integer) TO anon, authenticated, service_role;

ALTER TABLE public.translation_feedback
  DROP CONSTRAINT translation_feedback_dialect_check;
ALTER TABLE public.translation_feedback
  ADD CONSTRAINT translation_feedback_dialect_check
  CHECK (dialect IN ('sylheti', 'chittagonian', 'noakhali', 'rangpuri', 'barishal', 'mymensingh', 'chakma'));

ALTER TABLE public.ai_gateway_provider_blocks
  DROP CONSTRAINT ai_gateway_provider_blocks_provider_id_check;
ALTER TABLE public.ai_gateway_provider_blocks
  ADD CONSTRAINT ai_gateway_provider_blocks_provider_id_check
  CHECK (provider_id IN ('openai', 'google'));