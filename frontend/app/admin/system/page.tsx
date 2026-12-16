"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSystemHealth } from "../../../lib/api";
import type { SystemHealthCheck, SystemHealthReport } from "../../../lib/api";

const statusStyles: Record<string, string> = {
    healthy: "bg-emerald-100 text-emerald-800",
    configured: "bg-emerald-100 text-emerald-800",
    warning: "bg-amber-100 text-amber-800",
    error: "bg-red-100 text-red-800",
    missing: "bg-red-100 text-red-800",
};

function Status({ value }: { value: string }) {
    return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[value] || "bg-slate-100 text-slate-700"}`}>{value.replace("_", " ")}</span>;
}

function CheckCard({ check }: { check: SystemHealthCheck }) {
    return (
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold text-slate-900">{check.name}</h2>
                <Status value={check.status} />
            </div>
            <p className="mt-2 text-sm text-slate-600">{check.message}</p>
            {check.detail && <p className="mt-2 break-words text-xs text-red-700">{check.detail}</p>}
            {check.name === "Document indexing" && (
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Indexed chunks</dt><dd className="mt-1 font-semibold text-slate-900">{check.indexed_chunks ?? "—"}</dd></div>
                    <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Expected chunks</dt><dd className="mt-1 font-semibold text-slate-900">{check.expected_chunks ?? "—"}</dd></div>
                    <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Processing</dt><dd className="mt-1 font-semibold text-slate-900">{check.processing_documents ?? "—"}</dd></div>
                    <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Failed</dt><dd className="mt-1 font-semibold text-slate-900">{check.failed_documents ?? "—"}</dd></div>
                </dl>
            )}
            {(check.name === "Gemini" || check.name === "OpenAI") && (
                <p className="mt-3 text-xs text-slate-400">Credential presence only. No billable live request was sent.</p>
            )}
        </article>
    );
}

export default function SystemMonitoringPage() {
    const [report, setReport] = useState<SystemHealthReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const refresh = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            setReport(await getSystemHealth());
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to retrieve system health.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void refresh(); }, [refresh]);

    return (
        <main className="min-h-full bg-slate-50 p-5 md:p-8">
            <div className="mx-auto max-w-6xl">
                <Link href="/admin" className="text-sm font-medium text-indigo-700 hover:text-indigo-900">← Back to Admin Panel</Link>
                <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Enterprise GPT / Administration</p>
                        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">System Monitoring</h1>
                        <p className="mt-2 text-sm text-slate-500">Backend, database, AI provider configuration and document index diagnostics.</p>
                    </div>
                    <button onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{loading ? "Checking…" : "Refresh checks"}</button>
                </div>

                {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
                {loading && !report && <p className="mt-8 text-sm text-slate-500">Running system checks…</p>}

                {report && (
                    <>
                        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div><p className="text-sm font-semibold text-slate-900">Backend API</p><p className="mt-1 text-sm text-slate-500">{report.backend.message}</p></div>
                                <Status value={report.backend.status} />
                            </div>
                            <p className="mt-3 text-xs text-slate-400">Check completed {new Date(report.checked_at).toLocaleString()} · {report.duration_ms} ms</p>
                        </section>
                        <section className="mt-5 grid gap-4 md:grid-cols-2">
                            {report.checks.map((check) => <CheckCard key={check.name} check={check} />)}
                        </section>
                    </>
                )}
            </div>
        </main>
    );
}
