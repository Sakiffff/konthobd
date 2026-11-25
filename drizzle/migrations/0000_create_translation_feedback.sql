CREATE TABLE public.translation_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  was_helpful boolean NOT NULL,
  note text,
  dialect text NOT NULL CHECK (dialect IN ('sylheti', 'chittagonian', 'noakhali', 'rangpuri', 'barishal', 'mymensingh')),
  direction text NOT NULL CHECK (direction IN ('regional_to_standard', 'standard_to_regional')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT translation_feedback_note_length CHECK (note IS NULL OR char_length(note) <= 1000)
);
GRANT INSERT ON public.translation_feedback TO anon;
GRANT ALL ON public.translation_feedback TO service_role;
ALTER TABLE public.translation_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public visitors can submit translation feedback"
  ON public.translation_feedback
  FOR INSERT
  TO anon
  WITH CHECK (char_length(coalesce(note, '')) <= 1000);