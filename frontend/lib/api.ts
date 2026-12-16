import { createClient } from "./supabase/client";


const API_URL =
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8000";


export interface Source {
    source: string;
    page: number;
}

export type LLMProvider = "gemini" | "openai";


// =====================================================
// AUTH HEADERS
// =====================================================

async function getAuthHeaders() {

    const supabase =
        createClient();

    const {
        data: {
            session
        }
    } =
        await supabase.auth.getSession();

    if (!session) {

        throw new Error(
            "You are not logged in."
        );
    }

    return {
        Authorization:
            `Bearer ${session.access_token}`
    };
}


// =====================================================
// NORMAL CHAT
// =====================================================

export async function sendQuestion(
    question: string
) {

    const headers =
        await getAuthHeaders();

    const response =
        await fetch(
            `${API_URL}/chat`,
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json",

                    ...headers
                },

                body: JSON.stringify({
                    question
                })
            }
        );

    if (!response.ok) {

        const error =
            await response
                .json()
                .catch(() => null);

        throw new Error(
            error?.detail ||
            "Failed to get answer"
        );
    }

    return response.json();
}


// =====================================================
// UPLOAD DOCUMENT
// =====================================================

export async function uploadDocument(
    file: File,
    department: string = "General",
    metadata: Record<string, unknown> = {}
) {

    const headers =
        await getAuthHeaders();

    const formData =
        new FormData();

    formData.append(
        "file",
        file
    );

    formData.append("department", department);
    Object.entries(metadata).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== "") formData.append(key, String(value));
    });

    const response =
        await fetch(
            `${API_URL}/upload`,
            {
                method: "POST",

                headers,

                body: formData
            }
        );

    if (!response.ok) {

        const error =
            await response
                .json()
                .catch(() => null);

        throw new Error(
            error?.detail ||
            "Upload failed"
        );
    }

    return response.json();
}


export async function retryDocumentProcessing(documentId: string) {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/documents/${documentId}/retry`, {
        method: "POST",
        headers,
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Document processing retry failed");
    }
    return response.json();
}


// =====================================================
// GET DOCUMENTS
// =====================================================

export async function getDocuments() {

    const headers =
        await getAuthHeaders();

    const response =
        await fetch(
            `${API_URL}/documents`,
            {
                headers
            }
        );

    if (!response.ok) {

        const error =
            await response
                .json()
                .catch(() => null);

        throw new Error(
            error?.detail ||
            "Failed to load documents"
        );
    }

    return response.json();
}


// =====================================================
// GLOBAL KNOWLEDGE SEARCH
// =====================================================

export interface KnowledgeSearchMatch {
    document_id: string;
    source: string;
    page: number;
    department: string;
    snippet: string;
    distance?: number | null;
}

export async function searchKnowledge(
    query: string,
    department: string = "All Departments"
): Promise<{ matches: KnowledgeSearchMatch[] }> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ query, department, limit: 30 }),
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Knowledge search failed");
    }
    return response.json();
}


// =====================================================
// DELETE DOCUMENT
// =====================================================

export async function deleteDocument(
    documentId: string
) {

    const headers =
        await getAuthHeaders();

    const response =
        await fetch(
            `${API_URL}/documents/${documentId}`,
            {
                method: "DELETE",

                headers
            }
        );

    if (!response.ok) {

        const error =
            await response
                .json()
                .catch(() => null);

        throw new Error(
            error?.detail ||
            "Failed to delete document"
        );
    }

    return response.json();
}


// =====================================================
// DASHBOARD
// =====================================================

export async function getDashboard() {

    const headers =
        await getAuthHeaders();

    const response =
        await fetch(
            `${API_URL}/dashboard`,
            {
                headers
            }
        );

    if (!response.ok) {

        const error =
            await response
                .json()
                .catch(() => null);

        throw new Error(
            error?.detail ||
            "Failed to load dashboard"
        );
    }

    return response.json();
}


// =====================================================
// ADMIN - GET ALL DOCUMENTS
// =====================================================

export async function getAdminDocuments() {

    const headers =
        await getAuthHeaders();

    const response = await fetch(
        `${API_URL}/admin/documents`,
        {
            method: "GET",
            headers
        }
    );

    if (!response.ok) {

        const error = await response
            .json()
            .catch(() => null);

        throw new Error(
            error?.detail ||
            "Failed to load admin documents"
        );
    }

    return response.json();
}


// =====================================================
// ADMIN - DELETE DOCUMENT
// =====================================================

export async function adminDeleteDocument(
    documentId: string
) {

    const headers =
        await getAuthHeaders();

    const response = await fetch(
        `${API_URL}/admin/documents/${documentId}`,
        {
            method: "DELETE",
            headers
        }
    );

    if (!response.ok) {

        const error = await response
            .json()
            .catch(() => null);

        throw new Error(
            error?.detail ||
            "Failed to delete admin document"
        );
    }

    return response.json();
}


// =====================================================
// AGENT CHAT
// =====================================================

export async function agentChat(
    question: string,
    provider: LLMProvider = "gemini"
) {

    const authHeaders =
        await getAuthHeaders();

    const response = await fetch(
        `${API_URL}/agent/chat`,
        {
            method: "POST",

            headers: {
                ...authHeaders,

                "Content-Type":
                    "application/json",
            },

            body: JSON.stringify({
                question,
                provider
            }),
        }
    );

    if (!response.ok) {

        const error = await response
            .json()
            .catch(() => null);

        console.error(
            "Agent API error:",
            error
        );

        let message =
            "Failed to generate agent response";

        if (
            typeof error?.detail ===
            "string"
        ) {

            message =
                error.detail;
        }

        else if (
            error?.detail
        ) {

            message =
                JSON.stringify(
                    error.detail
                );
        }

        throw new Error(
            message
        );
    }

    return response.json();
}


// =====================================================
// AGENT STREAMING CHAT
// =====================================================

export async function streamAgentChat(
    question: string,

    provider: LLMProvider,

    onChunk: (
        chunk: string
    ) => void,

    onSources: (
        sources: Source[]
    ) => void,
    department: string = "All Departments",
    conversationHistory: Array<{ role: "user" | "assistant"; content: string }> = []
) {

    const authHeaders =
        await getAuthHeaders();

    const response = await fetch(
        `${API_URL}/agent/chat/stream`,
        {
            method: "POST",

            headers: {
                ...authHeaders,

                "Content-Type":
                    "application/json",
            },

            body: JSON.stringify({
                question,
                provider,
                department,
                conversation_history: conversationHistory
            }),
        }
    );

    if (!response.ok) {

        const error = await response
            .json()
            .catch(() => null);

        console.error(
            "Agent streaming API error:",
            error
        );

        let message =
            "Failed to stream Agent response";

        if (
            typeof error?.detail ===
            "string"
        ) {

            message =
                error.detail;
        }

        else if (
            error?.detail
        ) {

            message =
                JSON.stringify(
                    error.detail
                );
        }

        throw new Error(
            message
        );
    }

    if (!response.body) {

        throw new Error(
            "Streaming response body is missing"
        );
    }

    const reader =
        response.body.getReader();

    const decoder =
        new TextDecoder();

    let buffer = "";

    let fullAnswer = "";

    while (true) {

        const {
            value,
            done
        } =
            await reader.read();

        if (done) {
            break;
        }

        buffer += decoder.decode(
            value,
            {
                stream: true
            }
        );

        const lines =
            buffer.split("\n");

        buffer =
            lines.pop() || "";

        for (const line of lines) {

            if (!line.trim()) {
                continue;
            }

            const event =
                JSON.parse(line);

            // -----------------------------------------
            // ANSWER CHUNK
            // -----------------------------------------

            if (
                event.type ===
                "chunk"
            ) {

                const chunk =
                    event.content || "";

                fullAnswer +=
                    chunk;

                onChunk(
                    chunk
                );
            }

            // -----------------------------------------
            // SOURCES
            // -----------------------------------------

            else if (
                event.type ===
                "sources"
            ) {

                onSources(
                    event.sources || []
                );
            }

            // -----------------------------------------
            // ERROR
            // -----------------------------------------

            else if (
                event.type ===
                "error"
            ) {

                throw new Error(
                    event.message ||
                    "Agent streaming failed"
                );
            }
        }
    }

    // Handle any final buffered line.
    if (buffer.trim()) {

        const event =
            JSON.parse(buffer);

        if (
            event.type ===
            "chunk"
        ) {

            const chunk =
                event.content || "";

            fullAnswer +=
                chunk;

            onChunk(
                chunk
            );
        }

        else if (
            event.type ===
            "sources"
        ) {

            onSources(
                event.sources || []
            );
        }

        else if (
            event.type ===
            "error"
        ) {

            throw new Error(
                event.message ||
                "Agent streaming failed"
            );
        }
    }

    return fullAnswer;
}


// =====================================================
// ORIGINAL RAG STREAMING CHAT
// =====================================================

export async function streamChat(
    question: string,

    onChunk: (
        chunk: string
    ) => void,

    onSources: (
        sources: Source[]
    ) => void
) {

    const authHeaders =
        await getAuthHeaders();

    const response = await fetch(
        `${API_URL}/chat/stream`,
        {
            method: "POST",

            headers: {
                ...authHeaders,

                "Content-Type":
                    "application/json",
            },

            body: JSON.stringify({
                question
            }),
        }
    );

    if (!response.ok) {

        const error = await response
            .json()
            .catch(() => null);

        console.error(
            "Streaming API error:",
            error
        );

        let message =
            "Failed to stream response";

        if (
            typeof error?.detail ===
            "string"
        ) {

            message =
                error.detail;
        }

        else if (
            error?.detail
        ) {

            message =
                JSON.stringify(
                    error.detail
                );
        }

        throw new Error(
            message
        );
    }

    if (!response.body) {

        throw new Error(
            "Streaming response body is missing"
        );
    }

    const reader =
        response.body.getReader();

    const decoder =
        new TextDecoder();

    let buffer = "";

    let fullAnswer = "";

    while (true) {

        const {
            value,
            done
        } =
            await reader.read();

        if (done) {
            break;
        }

        buffer += decoder.decode(
            value,
            {
                stream: true
            }
        );

        const lines =
            buffer.split("\n");

        buffer =
            lines.pop() || "";

        for (const line of lines) {

            if (!line.trim()) {
                continue;
            }

            const event =
                JSON.parse(line);

            if (
                event.type ===
                "chunk"
            ) {

                const chunk =
                    event.content || "";

                fullAnswer +=
                    chunk;

                onChunk(
                    chunk
                );
            }

            else if (
                event.type ===
                "sources"
            ) {

                onSources(
                    event.sources || []
                );
            }

            else if (
                event.type ===
                "error"
            ) {

                throw new Error(
                    event.message ||
                    "Streaming failed"
                );
            }
        }
    }

    // Process final buffered event if present.
    if (buffer.trim()) {

        const event =
            JSON.parse(buffer);

        if (
            event.type ===
            "chunk"
        ) {

            const chunk =
                event.content || "";

            fullAnswer +=
                chunk;

            onChunk(
                chunk
            );
        }

        else if (
            event.type ===
            "sources"
        ) {

            onSources(
                event.sources || []
            );
        }

        else if (
            event.type ===
            "error"
        ) {

            throw new Error(
                event.message ||
                "Streaming failed"
            );
        }
    }

    return fullAnswer;
}


export interface DepartmentAnalytics {
    totals: {
        documents: number;
        departments: number;
        pages: number;
        chunks: number;
        chat_sessions: number;
        chat_messages: number;
        active_chat_users?: number;
    };
    usage_by_day?: Array<{
        date: string;
        sessions: number;
    }>;
    status_counts: Record<string, number>;
    departments: Array<{
        department: string;
        documents: number;
        pages: number;
        chunks: number;
    }>;
    recent_documents: Array<{
        id: string;
        file_name: string;
        department?: string;
        status?: string;
        created_at?: string;
        page_count?: number;
        chunk_count?: number;
    }>;
}

export async function getAdminAnalytics(): Promise<DepartmentAnalytics> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/analytics`, { headers });

    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load department analytics");
    }

    return response.json();
}


export interface AnswerFeedbackAnalytics {
    period_days: number;
    start_date: string;
    end_date: string;
    totals: { helpful: number; not_helpful: number; no_feedback: number; responses: number; rated_responses: number; positive_rate: number | null };
    daily_feedback: Array<{ date: string; helpful: number; not_helpful: number }>;
    departments: Array<{ department: string; helpful: number; not_helpful: number; no_feedback: number; responses: number }>;
}

export async function getAdminAnswerFeedback(): Promise<AnswerFeedbackAnalytics> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/answer-feedback`, { headers });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load answer feedback analytics");
    }
    return response.json();
}

export interface AIUsageAnalytics {
    totals: {
        requests: number;
        success: number;
        failure: number;
        average_latency_ms: number | null;
        input_tokens: number | null;
        output_tokens: number | null;
        total_tokens: number | null;
        requests_with_token_usage: number;
    };
    daily_usage: Array<{ date: string; requests: number }>;
    providers: Array<{ provider: string; requests: number; success: number; failure: number }>;
    routes: Array<{ route: string; requests: number; success: number; failure: number }>;
}

export async function getAdminAIUsage(): Promise<AIUsageAnalytics> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/ai-usage`, { headers });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load AI usage analytics");
    }
    return response.json();
}



export interface EmployeeActivityRow {
    user_id: string;
    name: string;
    email: string | null;
    department: string;
    job_title: string | null;
    role: "user" | "admin";
    document_uploads: number;
    chat_sessions: number;
    ai_requests: number;
    successful_requests: number;
    failed_requests: number;
    tokens_recorded: number;
    last_activity_at: string | null;
}

export interface EmployeeActivityAnalytics {
    period_days: number;
    start_date: string;
    end_date: string;
    employees: EmployeeActivityRow[];
    totals: {
        employees: number;
        active_employees: number;
        document_uploads: number;
        chat_sessions: number;
        ai_requests: number;
    };
}

export async function getAdminEmployeeActivity(filters: { startDate?: string; endDate?: string } = {}): Promise<EmployeeActivityAnalytics> {
    const headers = await getAuthHeaders();
    const params = new URLSearchParams();
    if (filters.startDate) params.set("start_date", filters.startDate);
    if (filters.endDate) params.set("end_date", filters.endDate);
    const query = params.toString();
    const response = await fetch(`${API_URL}/admin/employee-activity${query ? `?${query}` : ""}`, { headers });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load employee activity");
    }
    return response.json();
}

export interface AdminAuditLog {
    id: number;
    actor_id: string | null;
    actor_name?: string | null;
    actor_email?: string | null;
    action: string;
    target_type: string;
    target_id: string;
    details: Record<string, unknown>;
    created_at: string;
}

export async function getAdminAuditLogs(offset = 0, limit = 25, filters: { action?: string; startDate?: string; endDate?: string } = {}): Promise<{ audit_logs: AdminAuditLog[]; offset: number; limit: number; has_more: boolean }> {
    const headers = await getAuthHeaders();
    const params = new URLSearchParams({ offset: String(offset), limit: String(limit) });
    if (filters.action) params.set("action", filters.action);
    if (filters.startDate) params.set("start_date", filters.startDate);
    if (filters.endDate) params.set("end_date", filters.endDate);
    const response = await fetch(`${API_URL}/admin/audit-logs?${params.toString()}`, { headers });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load audit logs");
    }
    return response.json();
}


export interface EmployeeProfile {
    id: string;
    email: string | null;
    role: "user" | "admin";
    name: string | null;
    department: string | null;
    job_title: string | null;
    created_at: string;
}

export async function getProfile() {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/profile`, { headers });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load profile");
    }
    return response.json();
}

export async function updateProfile(fields: {
    name?: string;
    department?: string;
    job_title?: string;
}) {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/profile`, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(fields),
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to update profile");
    }
    return response.json();
}

export async function getAdminEmployees(): Promise<{ employees: EmployeeProfile[] }> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/employees`, { headers });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load employees");
    }
    return response.json();
}

export async function updateEmployeeRole(employeeId: string, role: "user" | "admin") {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/employees/${employeeId}/role`, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to update employee role");
    }
    return response.json();
}


export interface SystemHealthCheck {
    name: string;
    status: "healthy" | "warning" | "error" | "configured" | "available" | "missing";
    message: string;
    detail?: string;
    live_tested?: boolean;
    indexed_chunks?: number;
    expected_chunks?: number;
    ready_documents?: number;
    processing_documents?: number;
    failed_documents?: number;
    missing_index_documents?: number;
    missing_document_ids?: string[];
    storage_path?: string;
    storage_path_exists?: boolean;
    storage_path_writable?: boolean;
    storage_backend?: string;
}

export interface SystemHealthReport {
    checked_at: string;
    duration_ms: number;
    backend: { status: string; message: string };
    checks: SystemHealthCheck[];
}

export async function getSystemHealth(): Promise<SystemHealthReport> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/system-health`, { headers, cache: "no-store" });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Failed to load system health");
    }
    return response.json();
}

export interface ReindexResult {
    message: string;
    checked: number;
    reindexed: number;
    failed: number;
    results: Array<{ document_id: string; status: "reindexed" | "error"; chunks?: number; message?: string }>;
}

export async function reindexMissingDocuments(): Promise<ReindexResult> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/system-health/reindex`, {
        method: "POST",
        headers,
        cache: "no-store",
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || "Document index rebuild failed");
    }
    return response.json();
}

export interface ProviderTestResult {
    provider: LLMProvider;
    status: "available" | "error";
    message: string;
    model?: string;
    error_category?: string;
    latency_ms: number;
    tested_at: string;
}

export async function testAIProvider(provider: LLMProvider): Promise<ProviderTestResult> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/admin/system-health/providers/${provider}`, {
        method: "POST",
        headers,
        cache: "no-store",
    });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || `Unable to test ${provider}`);
    }
    return response.json();
}
