"use client";

import { useEffect, useState } from "react";
import { getDashboard, getDocuments, getDepartmentAnalytics } from "@/lib/api";

interface Analytics {
    totals: {
        documents: number; pages: number; chunks: number; departments: number;
        ready_documents: number; processing_documents: number; failed_documents: number;
    };
    departments: { department: string; documents: number; pages: number; chunks: number }[];
    statuses: { status: string; documents: number }[];
    monthly_uploads: { month: string; documents: number }[];
    department_chats: { department: string; chat_sessions: number }[];
}

interface Document {
    id: string; file_name: string; file_path?: string; created_at?: string;
    department?: string; status?: string;
}

export default function DashboardPage() {
    const [data, setData] = useState<any>(null);
    const [documents, setDocuments] = useState<Document[]>([]);
    const [analytics, setAnalytics] = useState<Analytics | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadDashboard() {
            try {
                setError("");
                const [dashboardResult, documentsResult, analyticsResult] = await Promise.all([
                    getDashboard(), getDocuments(), getDepartmentAnalytics()
                ]);
                setData(dashboardResult);
                setDocuments(documentsResult?.documents || []);
                setAnalytics(analyticsResult);
            } catch (err: unknown) {
                setError(err instanceof Error ? err.message : "Failed to load dashboard");
            } finally {
                setLoading(false);
            }
        }
        loadDashboard();
    }, []);

    if (loading) return <div className="p-8">Loading dashboard...</div>;

    const maxDepartmentDocs = Math.max(1, ...(analytics?.departments.map(d => d.documents) || [1]));
    const maxMonthlyDocs = Math.max(1, ...(analytics?.monthly_uploads.map(m => m.documents) || [1]));
    const cards = [
        ["Documents", analytics?.totals.documents ?? data?.documents ?? 0],
        ["Departments", analytics?.totals.departments ?? 0],
        ["Pages indexed", analytics?.totals.pages ?? 0],
        ["Knowledge chunks", analytics?.totals.chunks ?? 0],
        ["Chat sessions", data?.chat_sessions ?? 0],
        ["Chat messages", data?.chat_messages ?? 0],
    ];

    return (
        <div className="p-8 max-w-7xl">
            <h1 className="text-3xl font-bold mb-2">Enterprise Intelligence Dashboard</h1>
            <p className="text-gray-500 mb-8">Live document and knowledge-base metrics from your workspace.</p>
            {error && <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-6">{error}</div>}

            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {cards.map(([label, value]) => (
                    <div key={label} className="bg-white p-6 rounded-2xl shadow-sm border">
                        <p className="text-gray-500">{label}</p>
                        <p className="text-4xl font-bold mt-2">{value}</p>
                    </div>
                ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-6 mt-8">
                <section className="bg-white rounded-2xl shadow-sm border p-6">
                    <h2 className="text-xl font-bold mb-1">Knowledge by department</h2>
                    <p className="text-sm text-gray-500 mb-6">Document count grouped by assigned department.</p>
                    {!analytics?.departments.length ? <p className="text-gray-500">No department data yet. Upload a PDF to begin.</p> :
                        <div className="space-y-5">
                            {analytics.departments.map(item => (
                                <div key={item.department}>
                                    <div className="flex justify-between text-sm mb-2"><span className="font-medium">{item.department}</span><span>{item.documents} docs · {item.pages} pages</span></div>
                                    <div className="h-3 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-slate-800 rounded-full" style={{ width: `${(item.documents / maxDepartmentDocs) * 100}%` }} /></div>
                                </div>
                            ))}
                        </div>}
                </section>

                <section className="bg-white rounded-2xl shadow-sm border p-6">
                    <h2 className="text-xl font-bold mb-1">Document processing</h2>
                    <p className="text-sm text-gray-500 mb-6">Current processing state of uploaded PDFs.</p>
                    <div className="grid grid-cols-3 gap-3">
                        {[
                            ["Ready", analytics?.totals.ready_documents ?? 0],
                            ["Processing", analytics?.totals.processing_documents ?? 0],
                            ["Failed", analytics?.totals.failed_documents ?? 0],
                        ].map(([label, value]) => <div key={label} className="rounded-xl bg-gray-50 p-4"><p className="text-sm text-gray-500">{label}</p><p className="text-2xl font-bold mt-2">{value}</p></div>)}
                    </div>
                    <div className="mt-6 space-y-2">
                        {analytics?.statuses.map(item => <div className="flex justify-between text-sm" key={item.status}><span className="capitalize">{item.status}</span><span className="font-semibold">{item.documents}</span></div>)}
                    </div>
                </section>
            </div>

            <section className="bg-white rounded-2xl shadow-sm border p-6 mt-6">
                <h2 className="text-xl font-bold mb-1">Chat sessions by department</h2>
                <p className="text-sm text-gray-500 mb-6">Sessions are attributed to the department selected when each chat was created.</p>
                {!analytics?.department_chats.length ? <p className="text-gray-500">No department-tagged chat sessions yet.</p> :
                    <div className="space-y-4">
                        {analytics.department_chats.map(item => {
                            const max = Math.max(1, ...analytics.department_chats.map(row => row.chat_sessions));
                            return <div key={item.department}>
                                <div className="mb-2 flex justify-between text-sm"><span className="font-medium">{item.department}</span><span>{item.chat_sessions} sessions</span></div>
                                <div className="h-3 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-slate-800" style={{ width: `${item.chat_sessions / max * 100}%` }} /></div>
                            </div>;
                        })}
                    </div>}
            </section>

            <section className="bg-white rounded-2xl shadow-sm border p-6 mt-6">
                <h2 className="text-xl font-bold mb-1">Monthly uploads</h2>
                <p className="text-sm text-gray-500 mb-6">Upload activity based on document creation timestamps.</p>
                {!analytics?.monthly_uploads.length ? <p className="text-gray-500">No upload history available.</p> :
                    <div className="flex items-end gap-3 h-44 overflow-x-auto">
                        {analytics.monthly_uploads.map(item => <div key={item.month} className="min-w-12 flex-1 flex flex-col items-center justify-end h-full">
                            <span className="text-xs font-medium mb-2">{item.documents}</span>
                            <div className="w-full max-w-12 bg-slate-800 rounded-t-md" style={{ height: `${(item.documents / maxMonthlyDocs) * 70}%`, minHeight: "4px" }} />
                            <span className="text-xs text-gray-500 mt-2">{item.month}</span>
                        </div>)}
                    </div>}
            </section>

            <section className="bg-white rounded-2xl shadow-sm border p-6 mt-6">
                <h2 className="text-xl font-bold mb-4">Recent documents</h2>
                {!documents.length ? <p className="text-gray-500">No documents uploaded yet.</p> :
                    <div className="space-y-3">{documents.slice(0, 8).map(document => <div key={document.id} className="border rounded-lg p-4 flex flex-wrap justify-between gap-3 items-center">
                        <div><p className="font-medium">{document.file_name}</p><p className="text-sm text-gray-500 mt-1">{document.department || "General"} · {document.status || "unknown"}</p></div>
                        <span className="text-sm text-gray-500">{document.created_at ? new Date(document.created_at).toLocaleDateString() : ""}</span>
                    </div>)}</div>}
            </section>
        </div>
    );
}
