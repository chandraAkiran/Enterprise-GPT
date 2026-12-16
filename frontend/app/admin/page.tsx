"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";
import {
    adminDeleteDocument,
    getAdminAnalytics,
    getAdminAIUsage,
    getAdminAnswerFeedback,
    getAdminAuditLogs,
    getAdminEmployeeActivity,
    getAdminDocuments,
    getAdminEmployees,
} from "../../lib/api";
import type { AdminAuditLog, AIUsageAnalytics, AnswerFeedbackAnalytics, DepartmentAnalytics, EmployeeActivityAnalytics, EmployeeProfile } from "../../lib/api";

interface AdminDocument {
    id: string;
    user_id: string;
    file_name: string;
    department?: string;
    status?: string;
    page_count?: number;
    chunk_count?: number;
    created_at?: string;
}

const number = (value: number) => new Intl.NumberFormat().format(value);
const date = (value?: string) => value ? new Date(value).toLocaleDateString() : "—";

export default function AdminPage() {
    const router = useRouter();
    const [analytics, setAnalytics] = useState<DepartmentAnalytics | null>(null);
    const [aiUsage, setAiUsage] = useState<AIUsageAnalytics | null>(null);
    const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedbackAnalytics | null>(null);
    const [answerFeedbackError, setAnswerFeedbackError] = useState("");
    const [employeeActivity, setEmployeeActivity] = useState<EmployeeActivityAnalytics | null>(null);
    const [employeeActivityError, setEmployeeActivityError] = useState("");
    const [activitySearch, setActivitySearch] = useState("");
    const [activityDepartment, setActivityDepartment] = useState("");
    const [activityStartDate, setActivityStartDate] = useState("");
    const [activityEndDate, setActivityEndDate] = useState("");
    const [activityLoading, setActivityLoading] = useState(false);
    const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
    const [auditError, setAuditError] = useState("");
    const [auditPage, setAuditPage] = useState(0);
    const [auditHasMore, setAuditHasMore] = useState(false);
    const [auditLoading, setAuditLoading] = useState(false);
    const [auditAction, setAuditAction] = useState("");
    const [auditStartDate, setAuditStartDate] = useState("");
    const [auditEndDate, setAuditEndDate] = useState("");
    const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
    const [documents, setDocuments] = useState<AdminDocument[]>([]);
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [search, setSearch] = useState("");

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                router.push("/login");
                return;
            }
            setEmail(user.email ?? "");

            // All organization-wide data is fetched through admin-protected backend APIs.
            const [metrics, usageMetrics, employeeData, documentData] = await Promise.all([
                getAdminAnalytics(),
                getAdminAIUsage(),
                getAdminEmployees(),
                getAdminDocuments(),
            ]);
            setAnalytics(metrics);
            setAiUsage(usageMetrics);
            try {
                setAnswerFeedback(await getAdminAnswerFeedback());
                setAnswerFeedbackError("");
            } catch (feedbackErr) {
                setAnswerFeedback(null);
                setAnswerFeedbackError(feedbackErr instanceof Error ? feedbackErr.message : "Answer feedback analytics are unavailable.");
            }
            setEmployees(employeeData.employees ?? []);
            setDocuments(documentData.documents ?? []);
            try { setEmployeeActivityError(""); setEmployeeActivity(await getAdminEmployeeActivity()); } catch (activityErr) { setEmployeeActivity(null); setEmployeeActivityError(activityErr instanceof Error ? activityErr.message : "Employee activity is unavailable."); }

            // Audit logging is an optional capability until its database migration is applied.
            // Its failure must not prevent the core administration dashboard from loading.
            setAuditError("");
            try {
                const auditData = await getAdminAuditLogs(0, 25);
                setAuditLogs(auditData.audit_logs ?? []);
                setAuditPage(0);
                setAuditHasMore(auditData.has_more ?? false);
            } catch (auditErr) {
                setAuditLogs([]);
                setAuditHasMore(false);
                setAuditError(auditErr instanceof Error ? auditErr.message : "Audit history is temporarily unavailable.");
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load administration data.");
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => { void loadDashboard(); }, [loadDashboard]);

    async function changeAuditPage(nextPage: number) {
        if (nextPage < 0 || auditLoading) return;
        setAuditLoading(true);
        setAuditError("");
        try {
            const result = await getAdminAuditLogs(nextPage * 25, 25, { action: auditAction, startDate: auditStartDate, endDate: auditEndDate });
            setAuditLogs(result.audit_logs ?? []);
            setAuditPage(nextPage);
            setAuditHasMore(result.has_more ?? false);
        } catch (err) {
            setAuditError(err instanceof Error ? err.message : "Unable to load this audit-log page.");
        } finally {
            setAuditLoading(false);
        }
    }

    async function applyEmployeeActivityDates() {
        if (activityStartDate && activityEndDate && activityStartDate > activityEndDate) {
            setEmployeeActivityError("Start date must be on or before end date.");
            return;
        }
        setActivityLoading(true);
        setEmployeeActivityError("");
        try {
            setEmployeeActivity(await getAdminEmployeeActivity({ startDate: activityStartDate, endDate: activityEndDate }));
        } catch (activityErr) {
            setEmployeeActivityError(activityErr instanceof Error ? activityErr.message : "Unable to load employee activity for this date range.");
        } finally {
            setActivityLoading(false);
        }
    }

    async function resetEmployeeActivityDates() {
        setActivityStartDate("");
        setActivityEndDate("");
        setActivityLoading(true);
        setEmployeeActivityError("");
        try {
            setEmployeeActivity(await getAdminEmployeeActivity());
        } catch (activityErr) {
            setEmployeeActivityError(activityErr instanceof Error ? activityErr.message : "Unable to load the default activity period.");
        } finally {
            setActivityLoading(false);
        }
    }

    const activityDepartments = useMemo(() => Array.from(new Set((employeeActivity?.employees ?? []).map((employee) => employee.department).filter(Boolean))).sort(), [employeeActivity]);
    const filteredEmployeeActivity = useMemo(() => {
        const query = activitySearch.trim().toLowerCase();
        return (employeeActivity?.employees ?? []).filter((employee) => {
            const matchesSearch = !query || [employee.name, employee.email, employee.job_title, employee.department].some((value) => (value ?? "").toLowerCase().includes(query));
            return matchesSearch && (!activityDepartment || employee.department === activityDepartment);
        });
    }, [employeeActivity, activitySearch, activityDepartment]);

    function exportEmployeeActivityCsv() {
        const columns = [
            "Employee name", "Email", "Department", "Job title", "Role",
            "AI requests", "Successful requests", "Failed requests", "Chat sessions",
            "Document uploads", "Tokens recorded", "Last activity",
        ];
        const csvCell = (value: string | number | null | undefined) => {
            let text = value == null ? "" : String(value);
            // Prevent spreadsheet formula injection in employee-controlled text fields.
            if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
            return `"${text.replace(/"/g, '""')}"`;
        };
        const rows = filteredEmployeeActivity.map((employee) => [
            employee.name, employee.email, employee.department, employee.job_title, employee.role,
            employee.ai_requests, employee.successful_requests, employee.failed_requests,
            employee.chat_sessions, employee.document_uploads, employee.tokens_recorded,
            employee.last_activity_at,
        ]);
        const csv = [columns, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
        const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `employee-activity-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    }

    const filteredDocuments = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return documents.slice(0, 8);
        return documents.filter((document) =>
            [document.file_name, document.department, document.status]
                .some((value) => (value ?? "").toLowerCase().includes(query))
        ).slice(0, 8);
    }, [documents, search]);

    async function removeDocument(document: AdminDocument) {
        if (!window.confirm(`Permanently delete "${document.file_name}" and its indexed content?`)) return;
        setDeletingId(document.id);
        setError("");
        try {
            await adminDeleteDocument(document.id);
            setDocuments((current) => current.filter((item) => item.id !== document.id));
            setAnalytics((current) => current ? ({
                ...current,
                totals: { ...current.totals, documents: Math.max(0, current.totals.documents - 1) },
                status_counts: {
                    ...current.status_counts,
                    [document.status || "other"]: Math.max(0, (current.status_counts[document.status || "other"] || 0) - 1),
                },
            }) : current);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Document deletion failed.");
        } finally {
            setDeletingId(null);
        }
    }

    if (loading) return <main className="min-h-full bg-slate-50 p-8 text-sm text-slate-500">Loading organization administration…</main>;

    const totals = analytics?.totals;
    const statuses = analytics?.status_counts ?? {};
    const ready = statuses.ready ?? 0;
    const failed = statuses.failed ?? 0;
    const processing = statuses.processing ?? 0;

    // Charts are calculated from the actual records returned by the admin APIs.
    const now = new Date();
    const monthlyUploads = Array.from({ length: 6 }, (_, index) => {
        const month = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
        const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
        return {
            key,
            label: month.toLocaleDateString(undefined, { month: "short" }),
            value: documents.filter((document) => {
                if (!document.created_at) return false;
                const created = new Date(document.created_at);
                return created.getFullYear() === month.getFullYear() && created.getMonth() === month.getMonth();
            }).length,
        };
    });
    const maxMonthlyUploads = Math.max(1, ...monthlyUploads.map((item) => item.value));
    const departmentRows = (analytics?.departments ?? []).slice(0, 6);
    const maxDepartmentDocuments = Math.max(1, ...departmentRows.map((item) => item.documents));
    const totalStatusDocuments = ready + processing + failed + (statuses.other ?? 0);
    const statusSegments = [
        { label: "Ready", value: ready, color: "#10b981" },
        { label: "Processing", value: processing, color: "#f59e0b" },
        { label: "Failed", value: failed, color: "#ef4444" },
        { label: "Other", value: statuses.other ?? 0, color: "#94a3b8" },
    ];
    let statusOffset = 0;
    const statusGradient = statusSegments.map((segment) => {
        const start = statusOffset;
        statusOffset += totalStatusDocuments ? segment.value / totalStatusDocuments * 100 : 0;
        return `${segment.color} ${start}% ${statusOffset}%`;
    }).join(", ");
    const roleCounts = [
        { label: "Employees", value: employees.filter((employee) => employee.role === "user").length, color: "bg-indigo-500" },
        { label: "Admins", value: employees.filter((employee) => employee.role === "admin").length, color: "bg-violet-500" },
    ];
    const chatActivity = analytics?.usage_by_day ?? [];
    const maxDailySessions = Math.max(1, ...chatActivity.map((item) => item.sessions));
    const aiDailyActivity = aiUsage?.daily_usage ?? [];
    const maxAIRequests = Math.max(1, ...aiDailyActivity.map((item) => item.requests));
    const aiTotals = aiUsage?.totals;
    const feedbackTotals = answerFeedback?.totals;
    const maxFeedbackDaily = Math.max(1, ...(answerFeedback?.daily_feedback ?? []).map((item) => item.helpful + item.not_helpful));
    const maxFeedbackDepartment = Math.max(1, ...(answerFeedback?.departments ?? []).map((item) => item.responses));


    return (
        <main className="min-h-full bg-slate-50 p-5 md:p-8">
            <div className="mx-auto max-w-[1500px]">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Enterprise GPT / Administration</p>
                        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Organization overview</h1>
                        <p className="mt-2 text-sm text-slate-500">Manage people, govern shared knowledge, and monitor organization-wide usage.</p>
                        <p className="mt-2 text-xs text-slate-400">Signed in as {email} · Administrator</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href="/admin/system" className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100">System Monitoring</Link>
                        <button onClick={() => void loadDashboard()} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Refresh data</button>
                    </div>
                </div>

                {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

                <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {[
                        { label: "Registered accounts", value: employees.length, hint: "Employee and administrator profiles" },
                        { label: "Company documents", value: totals?.documents ?? documents.length, hint: "Shared knowledge library" },
                        { label: "Chat sessions", value: totals?.chat_sessions ?? 0, hint: "Persisted conversations" },
                        { label: "Chat messages", value: totals?.chat_messages ?? 0, hint: "Recorded user and assistant messages" },
                        { label: "Active chat users", value: totals?.active_chat_users ?? 0, hint: "Distinct users with saved chat sessions" },
                    ].map((item) => (
                        <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <p className="text-sm text-slate-500">{item.label}</p>
                            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{number(item.value)}</p>
                            <p className="mt-2 text-xs text-slate-400">{item.hint}</p>
                        </div>
                    ))}
                </section>

                <section className="mt-5 grid gap-4 sm:grid-cols-3">
                    {[
                        { label: "Indexed pages", value: totals?.pages ?? 0, icon: "▤" },
                        { label: "Knowledge chunks", value: totals?.chunks ?? 0, icon: "◫" },
                        { label: "Departments with documents", value: totals?.departments ?? 0, icon: "▦" },
                    ].map((item) => (
                        <div key={item.label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
                            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-xl text-indigo-700">{item.icon}</span>
                            <div><p className="text-sm text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-semibold text-slate-950">{number(item.value)}</p></div>
                        </div>
                    ))}
                </section>

                <section className="mt-7 grid gap-5 xl:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                            <div><h2 className="text-lg font-semibold text-slate-950">Document upload trend</h2><p className="mt-1 text-sm text-slate-500">Uploads per month · last six months</p></div>
                            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Live records</span>
                        </div>
                        {documents.length === 0 ? (
                            <div className="mt-6 flex h-44 items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">No document records available to chart yet.</div>
                        ) : (
                            <div className="mt-6">
                                <div className="flex h-44 items-end gap-3 border-b border-slate-100 pb-2">
                                    {monthlyUploads.map((item) => (
                                        <div key={item.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                                            <span className="text-xs font-semibold text-slate-600">{item.value}</span>
                                            <div className="flex w-full items-end" style={{ height: "78%" }}>
                                                <div title={`${item.label}: ${item.value} uploads`} className="w-full rounded-t-md bg-indigo-500 transition-all" style={{ height: `${item.value / maxMonthlyUploads * 100}%`, minHeight: item.value ? "4px" : "0" }} />
                                            </div>
                                            <span className="text-xs text-slate-400">{item.label}</span>
                                        </div>
                                    ))}
                                </div>
                                <p className="mt-3 text-xs text-slate-400">Based on document created_at timestamps returned by the admin documents API.</p>
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-slate-950">Document status distribution</h2>
                        <p className="mt-1 text-sm text-slate-500">Current processing status across company documents.</p>
                        {totalStatusDocuments === 0 ? (
                            <div className="mt-6 flex h-44 items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">No processing status data available yet.</div>
                        ) : (
                            <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row">
                                <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: `conic-gradient(${statusGradient})` }}>
                                    <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-white">
                                        <span className="text-2xl font-bold text-slate-950">{number(totalStatusDocuments)}</span>
                                        <span className="text-xs text-slate-400">Documents</span>
                                    </div>
                                </div>
                                <div className="w-full space-y-3">
                                    {statusSegments.map((segment) => (
                                        <div key={segment.label} className="flex items-center justify-between gap-3 text-sm">
                                            <span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: segment.color }} />{segment.label}</span>
                                            <span className="font-semibold tabular-nums text-slate-900">{number(segment.value)} <span className="font-normal text-slate-400">({Math.round(segment.value / totalStatusDocuments * 100)}%)</span></span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-slate-950">Documents by department</h2>
                        <p className="mt-1 text-sm text-slate-500">Departments with the most documents.</p>
                        {departmentRows.length === 0 ? (
                            <div className="mt-6 flex h-36 items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">Department statistics will appear when documents are available.</div>
                        ) : (
                            <div className="mt-6 space-y-4">
                                {departmentRows.map((item) => (
                                    <div key={item.department}>
                                        <div className="mb-1.5 flex justify-between gap-3 text-sm"><span className="truncate font-medium text-slate-700">{item.department}</span><span className="tabular-nums text-slate-500">{number(item.documents)}</span></div>
                                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${item.documents / maxDepartmentDocuments * 100}%` }} /></div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                            <div><h2 className="text-lg font-semibold text-slate-950">AI chat activity</h2><p className="mt-1 text-sm text-slate-500">Saved chat sessions per day · last 14 days</p></div>
                            <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">Session volume</span>
                        </div>
                        {chatActivity.length === 0 ? (
                            <div className="mt-6 flex h-36 items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">No chat activity history available.</div>
                        ) : (
                            <div className="mt-6">
                                <div className="flex h-36 items-end gap-1.5 border-b border-slate-100 pb-2">
                                    {chatActivity.map((item) => (
                                        <div key={item.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                                            <span className="text-[10px] tabular-nums text-slate-500">{item.sessions || ""}</span>
                                            <div className="flex h-[72%] w-full items-end"><div title={`${item.date}: ${item.sessions} sessions`} className="w-full rounded-t-sm bg-violet-500" style={{ height: `${item.sessions / maxDailySessions * 100}%`, minHeight: item.sessions ? "3px" : "0" }} /></div>
                                            <span className="text-[9px] text-slate-400">{new Date(item.date + "T00:00:00").toLocaleDateString(undefined, { day: "numeric" })}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-3 flex justify-between text-xs text-slate-400"><span>{chatActivity[0]?.date}</span><span>{chatActivity[chatActivity.length - 1]?.date}</span></div>
                                <p className="mt-2 text-xs text-slate-400">Counts persisted chat sessions by created_at. This is not a token or cost estimate.</p>
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                            <div><h2 className="text-lg font-semibold text-slate-950">AI request telemetry</h2><p className="mt-1 text-sm text-slate-500">Recorded streaming and non-streaming chat requests · last 30 days</p></div>
                            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Persisted events</span>
                        </div>
                        <div className="mt-5 grid grid-cols-2 gap-3">
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Requests recorded</p><p className="mt-1 text-xl font-bold text-slate-950">{number(aiTotals?.requests ?? 0)}</p></div>
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Average response time</p><p className="mt-1 text-xl font-bold text-slate-950">{aiTotals?.average_latency_ms == null ? "—" : `${number(Math.round(aiTotals.average_latency_ms))} ms`}</p></div>
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Successful / failed</p><p className="mt-1 text-xl font-bold text-slate-950">{number(aiTotals?.success ?? 0)} / {number(aiTotals?.failure ?? 0)}</p></div>
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Tokens recorded</p><p className="mt-1 text-xl font-bold text-slate-950">{aiTotals?.total_tokens == null ? "Not reported" : number(aiTotals.total_tokens)}</p></div>
                        </div>
                        {aiDailyActivity.length === 0 ? (
                            <p className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-400">No AI request telemetry has been recorded yet. Apply the telemetry database migration and make chat requests to populate this chart.</p>
                        ) : (
                            <div className="mt-5">
                                <div className="flex h-32 items-end gap-1 border-b border-slate-100 pb-2">
                                    {aiDailyActivity.map((item) => (
                                        <div key={item.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                                            <div className="flex h-[82%] w-full items-end"><div title={`${item.date}: ${item.requests} requests`} className="w-full rounded-t-sm bg-indigo-500" style={{ height: `${item.requests / maxAIRequests * 100}%`, minHeight: item.requests ? "3px" : "0" }} /></div>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-2 flex justify-between text-xs text-slate-400"><span>{aiDailyActivity[0]?.date}</span><span>{aiDailyActivity[aiDailyActivity.length - 1]?.date}</span></div>
                            </div>
                        )}
                        {aiUsage?.routes?.length ? (
                            <div className="mt-5 border-t border-slate-100 pt-4">
                                <h3 className="text-sm font-semibold text-slate-800">Requests by endpoint</h3>
                                <div className="mt-3 space-y-2">
                                    {aiUsage.routes.map((item) => (
                                        <div key={item.route} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                            <code className="text-xs text-slate-600">{item.route}</code>
                                            <span className="tabular-nums text-slate-700">{number(item.requests)} <span className="text-xs text-slate-400">({number(item.success)} success · {number(item.failure)} failed)</span></span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                        <p className="mt-3 text-xs text-slate-400">Streaming requests contribute request counts and latency; token totals appear only when reliable provider usage metadata is available. No prompts, answers, or document text are stored in telemetry.</p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-slate-950">Account roles</h2>
                        <p className="mt-1 text-sm text-slate-500">Current employee and administrator distribution.</p>
                        <div className="mt-6 space-y-5">
                            {roleCounts.map((item) => (
                                <div key={item.label}>
                                    <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium text-slate-700">{item.label}</span><span className="tabular-nums text-slate-500">{number(item.value)}</span></div>
                                    <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${item.color}`} style={{ width: `${employees.length ? item.value / employees.length * 100 : 0}%` }} /></div>
                                </div>
                            ))}
                        </div>
                        <p className="mt-4 text-xs text-slate-400">Based on employee profiles returned by the protected employee management API.</p>
                    </div>
                </section>

                <section className="mt-7 grid gap-5 xl:grid-cols-[1.35fr_1fr]">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div><h2 className="text-lg font-semibold text-slate-950">Document processing health</h2><p className="mt-1 text-sm text-slate-500">Current indexing status across the company library.</p></div>
                            <Link href="/documents" className="text-sm font-semibold text-indigo-700 hover:underline">Open upload console →</Link>
                        </div>
                        <div className="mt-6 grid grid-cols-3 gap-3">
                            {[{ label: "Ready", value: ready, style: "text-emerald-700 bg-emerald-50" }, { label: "Processing", value: processing, style: "text-amber-700 bg-amber-50" }, { label: "Failed", value: failed, style: "text-red-700 bg-red-50" }].map((item) => (
                                <div key={item.label} className={`rounded-xl p-4 ${item.style}`}><p className="text-xs font-medium">{item.label}</p><p className="mt-2 text-2xl font-bold">{number(item.value)}</p></div>
                            ))}
                        </div>
                        <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${totals?.documents ? ready / totals.documents * 100 : 0}%` }} />
                        </div>
                        <p className="mt-2 text-xs text-slate-400">{totals?.documents ? Math.round(ready / totals.documents * 100) : 0}% of documents are ready for retrieval.</p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-slate-950">Administration shortcuts</h2>
                        <p className="mt-1 text-sm text-slate-500">Common organization management tasks.</p>
                        <div className="mt-5 space-y-3">
                            <Link href="/admin/employees" className="flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-indigo-300 hover:bg-indigo-50/40"><div><p className="font-semibold text-slate-800">Employee management</p><p className="mt-1 text-xs text-slate-500">Search employees and manage administrator roles.</p></div><span className="text-slate-400">→</span></Link>
                            <Link href="/dashboard" className="flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-indigo-300 hover:bg-indigo-50/40"><div><p className="font-semibold text-slate-800">Usage & knowledge analytics</p><p className="mt-1 text-xs text-slate-500">Explore department coverage and document metrics.</p></div><span className="text-slate-400">→</span></Link>
                            <Link href="/documents" className="flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-indigo-300 hover:bg-indigo-50/40"><div><p className="font-semibold text-slate-800">Knowledge library</p><p className="mt-1 text-xs text-slate-500">Upload and review shared company documents.</p></div><span className="text-slate-400">→</span></Link>
                        </div>
                    </div>
                </section>

                <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 p-6"><h2 className="text-lg font-semibold text-slate-950">AI answer quality</h2><p className="mt-1 text-sm text-slate-500">Employee feedback on assistant answers · last 30 days · saved feedback records.</p></div>
                    {answerFeedbackError ? <p role="status" className="p-6 text-sm text-amber-700">Answer feedback analytics unavailable: {answerFeedbackError}</p> : answerFeedback ? <>
                        <div className="grid gap-3 border-b border-slate-100 p-6 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs font-medium text-emerald-800">👍 Helpful</p><p className="mt-1 text-2xl font-bold text-emerald-900">{number(feedbackTotals?.helpful ?? 0)}</p></div>
                            <div className="rounded-xl bg-rose-50 p-4"><p className="text-xs font-medium text-rose-800">👎 Not helpful</p><p className="mt-1 text-2xl font-bold text-rose-900">{number(feedbackTotals?.not_helpful ?? 0)}</p></div>
                            <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-600">No feedback</p><p className="mt-1 text-2xl font-bold text-slate-900">{number(feedbackTotals?.no_feedback ?? 0)}</p></div>
                            <div className="rounded-xl bg-indigo-50 p-4"><p className="text-xs font-medium text-indigo-800">Positive feedback rate</p><p className="mt-1 text-2xl font-bold text-indigo-900">{feedbackTotals?.positive_rate == null ? "—" : `${feedbackTotals.positive_rate}%`}</p><p className="mt-1 text-xs text-indigo-700">{number(feedbackTotals?.rated_responses ?? 0)} rated responses</p></div>
                        </div>
                        <div className="grid gap-6 border-b border-slate-100 p-6 xl:grid-cols-2">
                            <div><h3 className="text-sm font-semibold text-slate-800">Daily feedback trend</h3><p className="mt-1 text-xs text-slate-500">Helpful and not helpful ratings per day.</p>
                                <div className="mt-5 flex h-40 items-end gap-1 border-b border-slate-100 pb-2">{answerFeedback.daily_feedback.map((item) => <div key={item.date} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-0.5" title={`${item.date}: ${item.helpful} helpful, ${item.not_helpful} not helpful`}><div className="w-full rounded-t-sm bg-emerald-500" style={{ height: `${item.helpful / maxFeedbackDaily * 100}%`, minHeight: item.helpful ? "2px" : "0" }} /><div className="w-full bg-rose-400" style={{ height: `${item.not_helpful / maxFeedbackDaily * 100}%`, minHeight: item.not_helpful ? "2px" : "0" }} /></div>)}</div>
                                <div className="mt-3 flex gap-4 text-xs text-slate-500"><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />Helpful</span><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-400" />Not helpful</span><span className="ml-auto">30 days</span></div>
                            </div>
                            <div><h3 className="text-sm font-semibold text-slate-800">Feedback by department</h3><p className="mt-1 text-xs text-slate-500">Assistant responses by employee department.</p><div className="mt-5 space-y-4">
                                {answerFeedback.departments.slice(0, 7).map((item) => <div key={item.department}><div className="mb-1 flex justify-between gap-3 text-xs"><span className="truncate font-medium text-slate-700">{item.department}</span><span className="text-slate-500">{number(item.helpful)} 👍 · {number(item.not_helpful)} 👎</span></div><div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="bg-emerald-500" style={{ width: `${item.helpful / maxFeedbackDepartment * 100}%` }} /><div className="bg-rose-400" style={{ width: `${item.not_helpful / maxFeedbackDepartment * 100}%` }} /><div className="bg-slate-300" style={{ width: `${item.no_feedback / maxFeedbackDepartment * 100}%` }} /></div></div>)}
                                {answerFeedback.departments.length === 0 && <p className="text-sm text-slate-400">No assistant responses in this period.</p>}
                            </div></div>
                        </div>
                        <p className="px-6 py-3 text-xs text-slate-400">Period: {date(answerFeedback.start_date)} – {date(answerFeedback.end_date)}. Positive rate = helpful ÷ (helpful + not helpful); unrated responses are excluded.</p>
                    </> : <p className="p-6 text-sm text-slate-500">Loading answer feedback…</p>}
                </section>

                <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-6"><div><h2 className="text-lg font-semibold text-slate-950">Employee activity</h2><p className="mt-1 text-sm text-slate-500">Operational activity for the selected date range; not an employee performance score.</p></div><button type="button" onClick={exportEmployeeActivityCsv} disabled={!employeeActivity || filteredEmployeeActivity.length === 0} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Export filtered CSV</button></div>
                    {employeeActivityError ? <p role="status" className="p-6 text-sm text-amber-700">Employee activity unavailable: {employeeActivityError}</p> : employeeActivity ? <>
                        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-6 sm:grid-cols-4">
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Active employees</p><p className="mt-1 text-xl font-bold">{number(employeeActivity.totals.active_employees)}</p></div>
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">AI requests</p><p className="mt-1 text-xl font-bold">{number(employeeActivity.totals.ai_requests)}</p></div>
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Chat sessions</p><p className="mt-1 text-xl font-bold">{number(employeeActivity.totals.chat_sessions)}</p></div>
                            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Document uploads</p><p className="mt-1 text-xl font-bold">{number(employeeActivity.totals.document_uploads)}</p></div>
                        </div>
                        <div className="grid gap-3 border-b border-slate-100 p-6 sm:grid-cols-[1fr_1fr_auto_auto]">
                            <label className="text-xs font-medium text-slate-600">From<input aria-label="Employee activity start date" type="date" value={activityStartDate} max={activityEndDate || undefined} onChange={(event) => setActivityStartDate(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
                            <label className="text-xs font-medium text-slate-600">To<input aria-label="Employee activity end date" type="date" value={activityEndDate} min={activityStartDate || undefined} onChange={(event) => setActivityEndDate(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
                            <button type="button" onClick={() => void applyEmployeeActivityDates()} disabled={activityLoading} className="self-end rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{activityLoading ? "Applying…" : "Apply dates"}</button>
                            <button type="button" onClick={() => void resetEmployeeActivityDates()} disabled={activityLoading} className="self-end rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Reset</button>
                        </div>
                        <div className="grid gap-3 border-b border-slate-100 p-6 sm:grid-cols-[1fr_240px]">
                            <input aria-label="Search employee activity" type="search" value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} placeholder="Search name, email, title…" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            <select aria-label="Filter employee activity by department" value={activityDepartment} onChange={(event) => setActivityDepartment(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">All departments</option>{activityDepartments.map((department) => <option key={department} value={department}>{department}</option>)}</select>
                        </div>
                        <p className="px-6 pt-3 text-xs text-slate-500">Showing {number(filteredEmployeeActivity.length)} of {number(employeeActivity.employees.length)} employees · {date(employeeActivity.start_date)} – {date(employeeActivity.end_date)}</p>
                        <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-6 py-3">Employee</th><th className="px-6 py-3">Department</th><th className="px-6 py-3">AI requests</th><th className="px-6 py-3">Success / failed</th><th className="px-6 py-3">Sessions</th><th className="px-6 py-3">Uploads</th><th className="px-6 py-3">Tokens recorded</th><th className="px-6 py-3">Last activity</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">{filteredEmployeeActivity.map((employee) => <tr key={employee.user_id}><td className="px-6 py-4"><p className="font-medium">{employee.name}</p><p className="text-xs text-slate-500">{employee.email || employee.role}</p></td><td className="px-6 py-4">{employee.department}</td><td className="px-6 py-4">{number(employee.ai_requests)}</td><td className="px-6 py-4">{number(employee.successful_requests)} / {number(employee.failed_requests)}</td><td className="px-6 py-4">{number(employee.chat_sessions)}</td><td className="px-6 py-4">{number(employee.document_uploads)}</td><td className="px-6 py-4">{employee.tokens_recorded ? number(employee.tokens_recorded) : "—"}</td><td className="px-6 py-4">{employee.last_activity_at ? date(employee.last_activity_at) : "No activity"}</td></tr>)}{filteredEmployeeActivity.length === 0 && <tr><td colSpan={8} className="px-6 py-8 text-center text-slate-500">No employees match these filters.</td></tr>}</tbody></table></div>
                        <p className="border-t border-slate-100 px-6 py-3 text-xs text-slate-400">Token totals include only provider-reported usage. Activity counts are not a measure of productivity.</p>
                    </> : <p className="p-6 text-sm text-slate-500">Loading employee activity…</p>}
                </section>
                <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 p-6">
                        <h2 className="text-lg font-semibold text-slate-950">Admin audit trail</h2>
                        <p className="mt-1 text-sm text-slate-500">Recent role changes, document uploads, deletions, and processing events.</p>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]">
                            <select aria-label="Filter audit action" value={auditAction} onChange={(event) => setAuditAction(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">All actions</option><option value="employee_role_changed">Employee role changed</option><option value="document_uploaded">Document uploaded</option><option value="document_version_uploaded">Document version uploaded</option><option value="document_deleted">Document deleted</option><option value="document_processing_retry_succeeded">Processing retry succeeded</option><option value="document_processing_retry_failed">Processing retry failed</option></select>
                            <input aria-label="Audit start date" type="date" value={auditStartDate} onChange={(event) => setAuditStartDate(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            <input aria-label="Audit end date" type="date" value={auditEndDate} onChange={(event) => setAuditEndDate(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            <button type="button" disabled={auditLoading} onClick={() => void changeAuditPage(0)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{auditLoading ? "Applying…" : "Apply filters"}</button>
                        </div>
                    </div>
                    {auditError && <div role="status" className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-sm text-amber-800">Audit history is unavailable. Apply the admin audit-log migration and verify the backend table permissions. Other administration data remains available. <span className="text-xs">{auditError}</span></div>}
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                                <tr><th className="px-6 py-3 font-medium">Action</th><th className="px-6 py-3 font-medium">Target</th><th className="px-6 py-3 font-medium">Details</th><th className="px-6 py-3 font-medium">Actor</th><th className="px-6 py-3 font-medium">Date</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {auditLogs.map((log) => (
                                    <tr key={log.id}>
                                        <td className="px-6 py-4 font-medium text-slate-800">{log.action.replaceAll("_", " ")}</td>
                                        <td className="px-6 py-4 text-slate-600">{log.target_type} · <code className="text-xs">{log.target_id}</code></td>
                                        <td className="px-6 py-4 text-slate-600">
                                            {log.action === "employee_role_changed"
                                                ? `${String(log.details.from_role ?? "—")} → ${String(log.details.to_role ?? "—")}`
                                                : <>
                                                    <span>{String(log.details.document_name ?? log.details.file_name ?? "Document event")}</span>
                                                    {log.details.version_number != null && <span className="ml-2 text-xs text-slate-500">v{String(log.details.version_number)}</span>}
                                                    {(log.details.page_count != null || log.details.chunk_count != null) && <span className="block text-xs text-slate-500">{String(log.details.page_count ?? "—")} pages · {String(log.details.chunk_count ?? "—")} chunks</span>}
                                                    {log.details.error_category != null && <span className="block text-xs text-rose-600">Error: {String(log.details.error_category)}</span>}
                                                </>}
                                        </td>
                                        <td className="px-6 py-4 text-slate-600"><span className="font-medium">{log.actor_name ?? (log.actor_id ? "Profile unavailable" : "System / unavailable")}</span>{log.actor_email && <span className="block text-xs text-slate-500">{log.actor_email}</span>}</td>
                                        <td className="px-6 py-4 text-slate-500">{date(log.created_at)}</td>
                                    </tr>
                                ))}
                                {auditLogs.length === 0 && <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-500">No administrator actions have been recorded yet. Apply the audit-log migration and make an admin change to populate this table.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-3">
                        <p className="text-xs text-slate-400">Page {auditPage + 1} · {auditLogs.length} events shown · Audit details exclude document contents.</p>
                        <div className="flex gap-2">
                            <button type="button" disabled={auditPage === 0 || auditLoading} onClick={() => void changeAuditPage(auditPage - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                            <button type="button" disabled={!auditHasMore || auditLoading} onClick={() => void changeAuditPage(auditPage + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">{auditLoading ? "Loading…" : "Next"}</button>
                        </div>
                    </div>
                </section>

                <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-6 sm:flex-row sm:items-center">
                        <div><h2 className="text-lg font-semibold text-slate-950">Document governance</h2><p className="mt-1 text-sm text-slate-500">Review recent company documents and remove content when necessary.</p></div>
                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search file, department, status…" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm sm:max-w-xs" />
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-6 py-3 font-medium">Document</th><th className="px-6 py-3 font-medium">Department</th><th className="px-6 py-3 font-medium">Status</th><th className="px-6 py-3 font-medium">Pages / Chunks</th><th className="px-6 py-3 font-medium">Uploaded</th><th className="px-6 py-3 font-medium">Action</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredDocuments.map((document) => (
                                    <tr key={document.id}>
                                        <td className="px-6 py-4 font-medium text-slate-900">{document.file_name}</td>
                                        <td className="px-6 py-4 text-slate-600">{document.department || "General"}</td>
                                        <td className="px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${document.status === "ready" ? "bg-emerald-50 text-emerald-700" : document.status === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>{document.status || "Unknown"}</span></td>
                                        <td className="px-6 py-4 text-slate-600">{number(document.page_count ?? 0)} / {number(document.chunk_count ?? 0)}</td>
                                        <td className="px-6 py-4 text-slate-500">{date(document.created_at)}</td>
                                        <td className="px-6 py-4"><button disabled={deletingId === document.id} onClick={() => void removeDocument(document)} className="font-medium text-red-600 hover:underline disabled:opacity-50">{deletingId === document.id ? "Deleting…" : "Delete"}</button></td>
                                    </tr>
                                ))}
                                {filteredDocuments.length === 0 && <tr><td colSpan={6} className="px-6 py-10 text-center text-slate-500">No matching documents found.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <div className="border-t border-slate-100 px-6 py-3 text-xs text-slate-400">Showing {filteredDocuments.length} of {documents.length} documents. Use search to locate other records.</div>
                </section>
            </div>
        </main>
    );
}
