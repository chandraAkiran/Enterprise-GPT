-- Document version history. Existing documents become version 1 of their own series.
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS document_group_id UUID,
  ADD COLUMN IF NOT EXISTS version_number INTEGER,
  ADD COLUMN IF NOT EXISTS is_current BOOLEAN;

UPDATE public.documents
SET document_group_id = id,
    version_number = 1,
    is_current = TRUE
WHERE document_group_id IS NULL
   OR version_number IS NULL
   OR is_current IS NULL;

ALTER TABLE public.documents
  ALTER COLUMN document_group_id SET NOT NULL,
  ALTER COLUMN version_number SET DEFAULT 1,
  ALTER COLUMN version_number SET NOT NULL,
  ALTER COLUMN is_current SET DEFAULT TRUE,
  ALTER COLUMN is_current SET NOT NULL;

CREATE INDEX IF NOT EXISTS documents_group_version_idx
  ON public.documents (document_group_id, version_number DESC);

CREATE INDEX IF NOT EXISTS documents_current_idx
  ON public.documents (is_current, status);
