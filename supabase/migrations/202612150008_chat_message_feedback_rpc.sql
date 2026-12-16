-- Save assistant feedback through a narrowly scoped function.
-- The function verifies the authenticated owner and assistant role, avoiding
-- dependence on a client-side UPDATE RLS policy.
CREATE OR REPLACE FUNCTION public.set_chat_message_feedback(
    p_session_id uuid,
    p_message_id uuid,
    p_feedback text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    updated_message jsonb;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF p_feedback IS NOT NULL AND p_feedback NOT IN ('helpful', 'not_helpful') THEN
        RAISE EXCEPTION 'Invalid feedback value';
    END IF;

    UPDATE public.chat_messages
    SET feedback = p_feedback
    WHERE id = p_message_id
      AND session_id = p_session_id
      AND user_id = auth.uid()
      AND role = 'assistant'
    RETURNING jsonb_build_object('id', id, 'feedback', feedback)
    INTO updated_message;

    IF updated_message IS NULL THEN
        RAISE EXCEPTION 'Assistant message not found for the authenticated user';
    END IF;

    RETURN updated_message;
END;
$$;

REVOKE ALL ON FUNCTION public.set_chat_message_feedback(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_chat_message_feedback(uuid, uuid, text) TO authenticated;
