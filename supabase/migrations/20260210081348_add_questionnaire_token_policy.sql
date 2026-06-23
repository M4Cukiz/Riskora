-- Allow public access to questionnaire_responses via token for suppliers
CREATE POLICY "Suppliers can view their questionnaire via token"
ON public.questionnaire_responses
FOR SELECT
USING (
  token IS NOT NULL
  AND token != ''
  AND (expires_at IS NULL OR expires_at > now())
);

CREATE POLICY "Suppliers can update their questionnaire via token"
ON public.questionnaire_responses
FOR UPDATE
USING (
  token IS NOT NULL
  AND token != ''
  AND (expires_at IS NULL OR expires_at > now())
  AND status != 'completed'
);