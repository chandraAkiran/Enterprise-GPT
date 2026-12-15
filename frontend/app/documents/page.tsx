"use client";
import { useEffect, useMemo, useState } from "react";
import { deleteDocument, getDocuments, uploadDocument } from "@/lib/api";

const departments = ["Engineering", "HR", "Delivery", "Finance", "Sales", "Operations", "IT", "Legal", "General"];
const types = ["SOP", "Policy", "Process", "Guide", "Report", "Manual", "Other"];

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [type, setType] = useState("SOP");
  const [access, setAccess] = useState("Department");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All Departments");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    try { setDocuments((await getDocuments()).documents || []); }
    catch (e: any) { setError(e.message || "Unable to load documents"); }
  }
  useEffect(() => { refresh(); }, []);

  const rows = useMemo(() => documents.filter(d =>
    (d.file_name || "").toLowerCase().includes(search.toLowerCase()) &&
    (filter === "All Departments" || (d.department || "General") === filter)
  ), [documents, search, filter]);

  const stats = [
    ["Total Documents", documents.length],
    ["Indexed Pages", documents.reduce((n, d) => n + Number(d.page_count || 0), 0)],
    ["Knowledge Chunks", documents.reduce((n, d) => n + Number(d.chunk_count || 0), 0)],
    ["Processing", documents.filter(d => d.status === "processing").length],
  ];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !name.trim()) { setError("Choose a PDF and enter a document name."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await uploadDocument(file, department, {
        document_name: name.trim(), document_type: type, access_level: access,
        effective_date: effectiveDate || "", description
      });
      setNotice("Uploaded " + result.file_name + " successfully.");
      setFile(null); setName(""); setDescription(""); setEffectiveDate("");
      await refresh();
    } catch (e: any) { setError(e.message || "Upload failed"); }
    finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this document?")) return;
    try { await deleteDocument(id); await refresh(); }
    catch (e: any) { setError(e.message || "Delete failed"); }
  }

  const field = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500";
  const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
  return <main className="min-h-full bg-slate-50 p-5 md:p-8"><div className="mx-auto max-w-[1500px]">
    <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Workspace / Knowledge</p>
    <h1 className="mt-2 text-3xl font-bold text-slate-950">Upload Console</h1>
    <p className="mt-1 text-slate-500">Upload approved knowledge documents and monitor their indexing status.</p>
    <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([label, value]) => <div className={panel} key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold text-slate-950">{Number(value).toLocaleString()}</p><p className="mt-1 text-xs text-slate-400">Current document library</p></div>)}</section>
    <section className={panel + " mt-5"}><h2 className="text-xl font-semibold text-slate-950">Upload Knowledge Document</h2><p className="mt-1 text-sm text-slate-500">Add an approved document and provide the metadata required for indexing.</p>
      <form onSubmit={submit} className="mt-5">
        <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/40 p-7 text-center"><span className="text-3xl text-blue-600">⇧</span><span className="mt-2 text-sm font-semibold text-slate-800">{file ? file.name : "Drag and drop your PDF here, or click to browse"}</span><span className="mt-1 text-xs text-slate-500">PDF files supported</span><input type="file" accept=".pdf,application/pdf" className="mt-3 text-sm" onChange={e => setFile(e.target.files?.[0] || null)} /></label>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Document name *<input className={field} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Incident Management SOP" /></label>
          <label className="text-sm font-medium text-slate-700">Document type *<select className={field} value={type} onChange={e => setType(e.target.value)}>{types.map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Department *<select className={field} value={department} onChange={e => setDepartment(e.target.value)}>{departments.map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Effective date<input type="date" className={field} value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700">Access level (metadata)<select className={field} value={access} onChange={e => setAccess(e.target.value)}><option>Company</option><option>Department</option><option>Restricted</option></select><span className="mt-1 block text-xs font-normal text-slate-400">Department is classification metadata, not an access boundary.</span></label>
          <label className="text-sm font-medium text-slate-700">Description (optional)<textarea className={field} rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description of this document" /></label>
        </div>
        {notice && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => { setFile(null); setName(""); setDescription(""); setError(""); }} className="rounded-lg border px-4 py-2.5 text-sm">Clear</button><button disabled={busy} className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Uploading…" : "Upload Document"}</button></div>
      </form>
    </section>
    <section className={panel + " mt-5"}><div className="flex flex-col justify-between gap-3 md:flex-row md:items-center"><div><h2 className="text-xl font-semibold text-slate-950">Uploaded Documents</h2><p className="mt-1 text-sm text-slate-500">Search documents and filter by owning department.</p></div><div className="flex gap-2"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search documents…" className="min-w-0 rounded-lg border px-3 py-2 text-sm" /><select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-lg border bg-white px-3 py-2 text-sm"><option>All Departments</option>{departments.map(v => <option key={v}>{v}</option>)}</select></div></div>
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Document Name","Department","Pages","Chunks","Status","Uploaded On","Action"].map(v => <th key={v} className="px-3 py-3">{v}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(d => <tr key={d.id}><td className="px-3 py-3 font-medium">{d.file_name}</td><td className="px-3 py-3">{d.department || "General"}</td><td className="px-3 py-3">{d.page_count ?? "—"}</td><td className="px-3 py-3">{d.chunk_count ?? "—"}</td><td className="px-3 py-3">{d.status || "Unknown"}</td><td className="px-3 py-3 text-slate-500">{d.created_at ? new Date(d.created_at).toLocaleString() : "—"}</td><td className="px-3 py-3"><button onClick={() => remove(d.id)} className="text-red-600 hover:underline">Delete</button></td></tr>)}</tbody></table>{rows.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No matching documents.</p>}</div>
    </section>
  </div></main>;
}
