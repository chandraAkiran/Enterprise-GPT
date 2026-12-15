import { createClient } from "./supabase/client";


// =====================================================
// CREATE CHAT SESSION
// =====================================================


export function generateConversationTitle(question: string): string {
    const cleaned = question
        .replace(/\\s+/g, " ")
        .replace(/^[\\s"'“”‘’]+|[\\s"'“”‘’]+$/g, "")
        .replace(/[?!.]+$/g, "")
        .trim();

    const concise = cleaned
        .replace(/^(please\\s+)?(can you|could you|would you|please)\\s+/i, "")
        .replace(/^(tell me|explain to me)\\s+/i, "")
        .trim();

    const title = (concise || cleaned || "New conversation")
        .slice(0, 60)
        .replace(/[\\s,;:–—-]+$/g, "")
        .trim();

    return title ? title.charAt(0).toUpperCase() + title.slice(1) : "New conversation";
}

export async function createChatSession(
    title: string
) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_sessions")
        .insert({
            user_id: user.id,
            title: title
        })
        .select()
        .single();

    if (error) {
        throw new Error(error.message);
    }

    return data;
}


export async function updateChatSessionTitle(
    sessionId: string,
    title: string
) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_sessions")
        .update({ title: title.trim() })
        .eq("id", sessionId)
        .eq("user_id", user.id)
        .select()
        .single();

    if (error) {
        throw new Error(error.message);
    }

    return data;
}


// =====================================================
// SAVE CHAT MESSAGE
// =====================================================

export async function saveChatMessage(
    sessionId: string,
    role: "user" | "assistant",
    content: string
) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_messages")
        .insert({
            session_id: sessionId,
            user_id: user.id,
            role: role,
            content: content
        })
        .select()
        .single();

    if (error) {
        throw new Error(error.message);
    }

    return data;
}



export async function updateChatMessage(
    sessionId: string,
    messageId: string,
    content: string
) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_messages")
        .update({ content })
        .eq("id", messageId)
        .eq("session_id", sessionId)
        .eq("user_id", user.id)
        .select()
        .single();

    if (error) {
        throw new Error(error.message);
    }

    return data;
}


export async function updateChatMessageFeedback(
    sessionId: string,
    messageId: string,
    feedback: "helpful" | "not_helpful" | null
) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_messages")
        .update({ feedback })
        .eq("id", messageId)
        .eq("session_id", sessionId)
        .eq("user_id", user.id)
        .select("id, feedback")
        .maybeSingle();

    if (error) {
        throw new Error(error.message);
    }

    if (!data) {
        throw new Error("Feedback was not saved: the assistant message could not be found for your account. Refresh the conversation and try again.");
    }

    return data;
}


export async function deleteChatSession(sessionId: string) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    // Delete only this user's messages for this session, then the session itself.
    const { error: messagesError } = await supabase
        .from("chat_messages")
        .delete()
        .eq("session_id", sessionId)
        .eq("user_id", user.id);

    if (messagesError) {
        throw new Error(messagesError.message);
    }

    const { error: sessionError } = await supabase
        .from("chat_sessions")
        .delete()
        .eq("id", sessionId)
        .eq("user_id", user.id);

    if (sessionError) {
        throw new Error(sessionError.message);
    }

    return { success: true };
}

// =====================================================
// GET CHAT SESSIONS
// =====================================================

export async function getChatSessions() {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_sessions")
        .select("*")
        .eq("user_id", user.id)
        .order(
            "created_at",
            { ascending: false }
        );

    if (error) {
        throw new Error(error.message);
    }

    return data;
}


// =====================================================
// GET MESSAGES FOR ONE CHAT
// =====================================================

export async function getChatMessages(
    sessionId: string
) {
    const supabase = createClient();

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
        throw new Error("You are not logged in.");
    }

    const {
        data,
        error
    } = await supabase
        .from("chat_messages")
        .select("*")
        .eq(
            "session_id",
            sessionId
        )
        .eq(
            "user_id",
            user.id
        )
        .order(
            "created_at",
            { ascending: true }
        );

    if (error) {
        throw new Error(error.message);
    }

    return data;
}
