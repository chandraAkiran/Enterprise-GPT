-- Add source fingerprinting and actionable document-processing errors.
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS file_hash TEXT,
  ADD COLUMN IF NOT EXISTS processing_error TEXT;

CREATE INDEX IF NOT EXISTS documents_file_hash_idx
  ON public.documents (file_hash)
  WHERE file_hash IS NOT NULL;
