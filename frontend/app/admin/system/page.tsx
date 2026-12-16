"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSystemHealth, testAIProvider, reindexMissingDocuments } from "../../../lib/api";
import type { LLMProvider, ProviderTestResult, SystemHealthCheck, SystemHealthReport } from "../../../lib/api";

const statusStyles: Record<string, string> = {
    healthy: "bg-emerald-100 text-emerald-800",
    configured: "bg-emerald-100 text-emerald-800",
    available: "bg-emerald-100 text-emerald-800",
    warning: "bg-amber-100 text-amber-800",
    error: "bg-red-100 text-red-800",
    missing: "bg-red-100 text-red-800",
};

function Status({ value }: { value: string }) {
    return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[value] || "bg-slate-100 text-slate-700"}`}>{value.replace("_", " ")}</span>;
}

function CheckCard({ check, onTest, testing, testResult }: { check: SystemHealthCheck; onTest: (provider: LLMProvider) => void; testing: string | null; testResult?: ProviderTestResult }) {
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
            {check.name === "Document indexing" && (
                <div className="mt-4 space-y-2 text-xs text-slate-500">
                    <p>Missing indexed documents: {check.missing_index_documents ?? "—"}</p>
                    {check.storage_path && <p className="break-all">ChromaDB path: {check.storage_path}</p>}
                    <p>Storage directory: {check.storage_path_exists ? "exists" : "missing"} · {check.storage_path_writable ? "writable" : "not writable"}</p>
                    <p>{check.storage_backend}</p>
                    {check.missing_document_ids?.length ? <p className="break-all">Missing document IDs: {check.missing_document_ids.join(", ")}</p> : null}
                </div>
            )}
            {(check.name === "Gemini" || check.name === "OpenAI") && (
                <div className="mt-4">
                    <p className="text-xs text-slate-500">{check.name === "Gemini" ? "Used for document embeddings and retrieval, as well as Gemini chat responses." : "Used for AI response generation when OpenAI is selected. Document retrieval currently uses Gemini embeddings."}</p>
                    <button onClick={() => onTest(check.name.toLowerCase() as LLMProvider)} disabled={testing === check.name.toLowerCase() || check.status === "missing"} className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">{testing === check.name.toLowerCase() ? "Testing provider…" : "Run live connection test"}</button>
                    {testResult && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs"><div className="flex items-center gap-2"><Status value={testResult.status} /><span className="font-medium text-slate-700">{testResult.message}</span></div><p className="mt-1 text-slate-500">{testResult.latency_ms} ms{testResult.model ? " · " + testResult.model : ""}</p><p className="mt-1 text-slate-400">Tested {new Date(testResult.tested_at).toLocaleString()}{testResult.error_category ? " · " + testResult.error_category.replaceAll("_", " ") : ""}</p></div>}
                    <p className="mt-2 text-xs text-slate-400">A live test sends a small request to the provider and may use API quota.</p>
                </div>
            )}
        </article>
    );
}

export default function SystemMonitoringPage() {
    const [report, setReport] = useState<SystemHealthReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [testingProvider, setTestingProvider] = useState<string | null>(null);
    const [providerResults, setProviderResults] = useState<Partial<Record<LLMProvider, ProviderTestResult>>>({});
    const [reindexing, setReindexing] = useState(false);
    const [reindexResult, setReindexResult] = useState<{ checked: number; reindexed: number; failed: number; results: Array<{ document_id: string; status: "reindexed" | "error"; chunks?: number; message?: string }> } | null>(null);

    async function runProviderTest(provider: LLMProvider) {
        setTestingProvider(provider);
        try {
            const result = await testAIProvider(provider);
            setProviderResults(previous => ({ ...previous, [provider]: result }));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Provider test failed.");
        } finally {
            setTestingProvider(null);
        }
    }

    async function runReindex() {
        if (reindexing) return;
        const confirmed = window.confirm("Rebuild vectors for ready documents that are missing or incomplete in ChromaDB? Original PDFs in Supabase Storage will be used. This may use Gemini embedding quota.");
        if (!confirmed) return;
        setReindexing(true);
        setError("");
        setReindexResult(null);
        try {
            const result = await reindexMissingDocuments();
            setReindexResult(result);
            await refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Document index rebuild failed.");
        } finally {
            setReindexing(false);
        }
    }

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
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => void refresh()} disabled={loading || reindexing} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{loading ? "Checking…" : "Refresh checks"}</button>
                        <button onClick={() => void runReindex()} disabled={reindexing || loading} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{reindexing ? "Rebuilding index…" : "Rebuild missing index"}</button>
                    </div>
                </div>

                {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
                {reindexResult && <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4 text-sm">
                    <p className="font-semibold text-slate-900">Index rebuild result</p>
                    <p className="mt-1 text-slate-600">Checked {reindexResult.checked} · Reindexed {reindexResult.reindexed} · Failed {reindexResult.failed}</p>
                    {reindexResult.results.filter(item => item.status === "error").map(item => <p key={item.document_id} className="mt-2 break-all text-xs text-red-700">{item.document_id}: {item.message || "Reindex failed"}</p>)}
                </section>}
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
                            {report.checks.map((check) => <CheckCard key={check.name} check={check} onTest={runProviderTest} testing={testingProvider} testResult={providerResults[check.name.toLowerCase() as LLMProvider]} />)}
                        </section>
                    </>
                )}
            </div>
        </main>
    );
}
