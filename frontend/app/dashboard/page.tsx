"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getDashboard } from "@/lib/api";

interface PersonalDashboardMetrics {
    documents: number;
    chat_sessions: number;
    chat_messages: number;
}

const number = (value: number) => new Intl.NumberFormat().format(value);

export default function DashboardPage() {
    const [metrics, setMetrics] = useState<PersonalDashboardMetrics | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const result = await getDashboard();
            setMetrics({
                documents: Number(result.documents ?? 0),
                chat_sessions: Number(result.chat_sessions ?? 0),
                chat_messages: Number(result.chat_messages ?? 0),
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load your dashboard.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void loadDashboard(); }, [loadDashboard]);

    return (
        <main className="min-h-full bg-slate-50 p-5 md:p-8">
            <div className="mx-auto max-w-7xl">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Enterprise GPT / Workspace</p>
                        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Your dashboard</h1>
                        <p className="mt-2 text-sm text-slate-500">A quick view of your documents and AI knowledge activity.</p>
                    </div>
                    <button onClick={() => void loadDashboard()} disabled={loading} className="w-fit rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50">
                        {loading ? "Refreshing…" : "Refresh data"}
                    </button>
                </div>

                {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

                <section className="mt-7 grid gap-4 sm:grid-cols-3">
                    {[
                        { label: "My documents", value: metrics?.documents ?? 0, hint: "Documents uploaded by you", icon: "▤" },
                        { label: "My chat sessions", value: metrics?.chat_sessions ?? 0, hint: "Your saved conversations", icon: "◫" },
                        { label: "My chat messages", value: metrics?.chat_messages ?? 0, hint: "Your recorded chat activity", icon: "✳" },
                    ].map((item) => (
                        <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-medium text-slate-500">{item.label}</p>
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-lg text-indigo-700">{item.icon}</span>
                            </div>
                            <p className="mt-4 text-3xl font-bold tracking-tight text-slate-950">{loading && !metrics ? "—" : number(item.value)}</p>
                            <p className="mt-2 text-xs text-slate-400">{item.hint}</p>
                        </div>
                    ))}
                </section>

                <section className="mt-7 grid gap-5 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-xl text-indigo-700">＋</div>
                        <h2 className="mt-4 text-lg font-semibold text-slate-950">Build your knowledge workspace</h2>
                        <p className="mt-2 text-sm leading-6 text-slate-500">Upload a company PDF to make its content available for grounded AI search, subject to your organization's document policies.</p>
                        <Link href="/documents" className="mt-5 inline-flex rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Go to documents <span className="ml-2">→</span></Link>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-xl text-violet-700">✧</div>
                        <h2 className="mt-4 text-lg font-semibold text-slate-950">Ask Enterprise GPT</h2>
                        <p className="mt-2 text-sm leading-6 text-slate-500">Ask questions about shared company knowledge and review the cited source documents in your answers.</p>
                        <Link href="/chat" className="mt-5 inline-flex rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">Start an AI chat <span className="ml-2">→</span></Link>
                    </div>
                </section>

                <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="text-base font-semibold text-slate-950">About these metrics</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-500">These figures come from your signed-in account's dashboard endpoint and represent your own uploaded documents and saved chat activity. Organization-wide metrics are available separately in the Admin Panel.</p>
                </section>
            </div>
        </main>
    );
}
