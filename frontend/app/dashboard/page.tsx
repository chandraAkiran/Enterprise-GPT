"use client";

import { useEffect, useMemo, useState } from "react";
import { getAdminAnalytics, type DepartmentAnalytics } from "@/lib/api";

const number = (value: number) => new Intl.NumberFormat().format(value);

export default function DashboardPage() {
    const [analytics, setAnalytics] = useState<DepartmentAnalytics | null>(null);
    const [departmentFilter, setDepartmentFilter] = useState("All departments");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        async function load() {
            try {
                const result = await getAdminAnalytics();
                if (active) setAnalytics(result);
            } catch (err) {
                if (active) setError(err instanceof Error ? err.message : "Unable to load analytics");
            } finally {
                if (active) setLoading(false);
            }
        }
        load();
        return () => { active = false; };
    }, []);

    const departments = analytics?.departments ?? [];
    const visibleDepartments = useMemo(
        () => departmentFilter === "All departments"
            ? departments
            : departments.filter((item) => item.department === departmentFilter),
        [departments, departmentFilter]
    );

    if (loading) return <main className="p-8 text-gray-500">Loading enterprise analytics…</main>;

    if (error) return (
        <main className="max-w-7xl p-8">
            <h1 className="text-3xl font-bold">Usage & Knowledge Dashboard</h1>
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>
            <p className="mt-3 text-sm text-gray-500">Analytics are available to signed-in employees. If this persists, check the API connection and database migration.</p>
        </main>
    );

    const totals = analytics?.totals;
    const status = analytics?.status_counts ?? {};
    const maxDocuments = Math.max(1, ...departments.map((item) => item.documents));
    const ready = status.ready ?? 0;
    const processing = status.processing ?? 0;
    const failed = status.failed ?? 0;
    const other = status.other ?? 0;

    return (
        <main className="max-w-7xl p-6 md:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">Enterprise GPT / Insights</p>
                    <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-950">Usage &amp; Quality Dashboard</h1>
                    <p className="mt-2 text-gray-500">Monitor document coverage, indexing health, and employee knowledge activity.</p>
                    <p className="mt-2 max-w-3xl text-xs text-amber-700">Response time, no-answer rate, and user feedback are not yet instrumented by the backend; this dashboard shows verified document and chat-volume metrics only.</p>
                </div>
                <span className="w-fit rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600">Live database metrics</span>
            </div>

            <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[
                    ["Total documents", totals?.documents ?? 0, "Across the organization"],
                    ["Departments", totals?.departments ?? 0, "With uploaded knowledge"],
                    ["Indexed pages", totals?.pages ?? 0, "Pages extracted from PDFs"],
                    ["Knowledge chunks", totals?.chunks ?? 0, "Chunks available for retrieval"],
                    ["Chat sessions", totals?.chat_sessions ?? 0, "Persisted conversations"],
                    ["Chat messages", totals?.chat_messages ?? 0, "User and assistant messages"],
                ].map(([label, value, hint]) => (
                    <div key={String(label)} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                        <p className="text-sm text-gray-500">{label}</p>
                        <p className="mt-3 text-3xl font-bold tracking-tight text-gray-950">{number(Number(value))}</p>
                        <p className="mt-2 text-xs text-gray-400">{hint}</p>
                    </div>
                ))}
            </section>

            <section className="mt-8 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
                <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="text-lg font-semibold text-gray-950">Department breakdown</h2>
                            <p className="mt-1 text-sm text-gray-500">Department is a document classification filter, not an employee access restriction.</p>
                        </div>
                        <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                            <option>All departments</option>
                            {departments.map((item) => <option key={item.department}>{item.department}</option>)}
                        </select>
                    </div>
                    <div className="mt-6 space-y-5">
                        {visibleDepartments.length === 0 ? (
                            <p className="rounded-lg bg-gray-50 p-5 text-sm text-gray-500">No department data yet. Upload a PDF and assign it to a department.</p>
                        ) : visibleDepartments.map((item) => (
                            <div key={item.department}>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                    <span className="font-medium text-gray-800">{item.department}</span>
                                    <span className="text-gray-500">{number(item.documents)} docs · {number(item.pages)} pages · {number(item.chunks)} chunks</span>
                                </div>
                                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-100">
                                    <div className="h-full rounded-full bg-indigo-600" style={{ width: `${Math.max(3, item.documents / maxDocuments * 100)}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-950">Document processing</h2>
                    <p className="mt-1 text-sm text-gray-500">Current ingestion status across stored documents.</p>
                    <div className="mt-6">
                        <div className="flex items-end justify-between">
                            <span className="text-4xl font-bold text-gray-950">{number(ready)}</span>
                            <span className="text-sm text-gray-500">Ready documents</span>
                        </div>
                        <div className="mt-3 h-3 overflow-hidden rounded-full bg-gray-100">
                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${totals?.documents ? ready / totals.documents * 100 : 0}%` }} />
                        </div>
                    </div>
                    <div className="mt-6 space-y-3 text-sm">
                        <div className="flex justify-between"><span className="text-gray-600">Ready</span><strong>{number(ready)}</strong></div>
                        <div className="flex justify-between"><span className="text-gray-600">Processing</span><strong>{number(processing)}</strong></div>
                        <div className="flex justify-between"><span className="text-gray-600">Failed</span><strong>{number(failed)}</strong></div>
                        {other > 0 && <div className="flex justify-between"><span className="text-gray-600">Other / unknown</span><strong>{number(other)}</strong></div>}
                    </div>
                    <p className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-400">{totals?.documents ? Math.round(ready / totals.documents * 100) : 0}% of documents are ready for retrieval.</p>
                </div>
            </section>

            <section className="mt-8 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                <div className="border-b border-gray-100 p-6">
                    <h2 className="text-lg font-semibold text-gray-950">Recently uploaded documents</h2>
                    <p className="mt-1 text-sm text-gray-500">Recently added knowledge across departments.</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                            <tr>
                                <th className="px-6 py-3 font-medium">Document</th>
                                <th className="px-6 py-3 font-medium">Department</th>
                                <th className="px-6 py-3 font-medium">Pages</th>
                                <th className="px-6 py-3 font-medium">Chunks</th>
                                <th className="px-6 py-3 font-medium">Status</th>
                                <th className="px-6 py-3 font-medium">Uploaded</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {(analytics?.recent_documents ?? []).map((document) => (
                                <tr key={document.id}>
                                    <td className="px-6 py-4 font-medium text-gray-900">{document.file_name}</td>
                                    <td className="px-6 py-4 text-gray-600">{document.department || "General"}</td>
                                    <td className="px-6 py-4 text-gray-600">{number(document.page_count ?? 0)}</td>
                                    <td className="px-6 py-4 text-gray-600">{number(document.chunk_count ?? 0)}</td>
                                    <td className="px-6 py-4">
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${document.status === "ready" ? "bg-emerald-50 text-emerald-700" : document.status === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
                                            {document.status || "unknown"}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-gray-500">{document.created_at ? new Date(document.created_at).toLocaleDateString() : "—"}</td>
                                </tr>
                            ))}
                            {(analytics?.recent_documents ?? []).length === 0 && (
                                <tr><td colSpan={6} className="px-6 py-10 text-center text-gray-500">No documents have been uploaded yet.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </main>
    );
}
