"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";
import {
    adminDeleteDocument,
    getAdminAnalytics,
    getAdminDocuments,
    getAdminEmployees,
} from "../../lib/api";
import type { DepartmentAnalytics, EmployeeProfile } from "../../lib/api";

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
            const [metrics, employeeData, documentData] = await Promise.all([
                getAdminAnalytics(),
                getAdminEmployees(),
                getAdminDocuments(),
            ]);
            setAnalytics(metrics);
            setEmployees(employeeData.employees ?? []);
            setDocuments(documentData.documents ?? []);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load administration data.");
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => { void loadDashboard(); }, [loadDashboard]);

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
                    <button onClick={() => void loadDashboard()} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Refresh data</button>
                </div>

                {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

                <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        { label: "Employees", value: employees.length, hint: "Registered employee profiles" },
                        { label: "Company documents", value: totals?.documents ?? documents.length, hint: "Shared knowledge library" },
                        { label: "Chat sessions", value: totals?.chat_sessions ?? 0, hint: "Persisted conversations" },
                        { label: "Chat messages", value: totals?.chat_messages ?? 0, hint: "Recorded user and assistant messages" },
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
