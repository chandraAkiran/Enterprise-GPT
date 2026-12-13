-- Enterprise-GPT: department intelligence foundation
-- Safe to run more than once in the Supabase SQL Editor.

ALTER TABLE public.documents
ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'General';

CREATE INDEX IF NOT EXISTS idx_documents_department
ON public.documents (department);

CREATE INDEX IF NOT EXISTS idx_documents_user_department
ON public.documents (user_id, department);

COMMENT ON COLUMN public.documents.department IS
'Business department that owns or categorizes the uploaded knowledge document.';

ALTER TABLE public.chat_sessions
ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'General';

CREATE INDEX IF NOT EXISTS idx_chat_sessions_department
ON public.chat_sessions (department);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_department
ON public.chat_sessions (user_id, department);

COMMENT ON COLUMN public.chat_sessions.department IS
'Department context selected when the chat session was created.';
