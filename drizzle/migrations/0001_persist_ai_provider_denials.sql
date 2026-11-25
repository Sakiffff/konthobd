CREATE TABLE public.ai_gateway_provider_blocks (
  provider_id text PRIMARY KEY CHECK (provider_id IN ('openai')),
  message text NOT NULL,
  blocked_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ai_gateway_provider_blocks TO service_role;
ALTER TABLE public.ai_gateway_provider_blocks ENABLE ROW LEVEL SECURITY;