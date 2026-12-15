-- Store optional employee feedback on assistant chat messages.
ALTER TABLE public.chat_messages
    ADD COLUMN IF NOT EXISTS feedback text
    CHECK (feedback IN ('helpful', 'not_helpful'));

COMMENT ON COLUMN public.chat_messages.feedback IS
    'Optional feedback from the message owner about an assistant response.';
