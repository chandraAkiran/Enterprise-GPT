"use client";
import { useEffect, useMemo, useState } from "react";
import { adminDeleteDocument, getDocuments, retryDocumentProcessing, uploadDocument } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";

const departments = ["Engineering", "HR", "Delivery", "Finance", "Sales", "Operations", "IT", "Legal", "General"];
const types = ["SOP", "Policy", "Process", "Guide", "Report", "Manual", "Other"];

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("");
  const [retryingId, setRetryingId] = useState("");
  const [selectedDocument, setSelectedDocument] = useState<any | null>(null);
  const [versionParent, setVersionParent] = useState<any | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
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
  useEffect(() => {
    refresh();
    async function loadRole() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      setIsAdmin(profile?.role === "admin");
    }
    void loadRole();
  }, []);

  useEffect(() => {
    if (!documents.some(d => d.status === "processing")) return;
    const timer = window.setInterval(() => { void refresh(); }, 4000);
    return () => window.clearInterval(timer);
  }, [documents]);

  const rows = useMemo(() => documents.filter(d =>
    [d.file_name, d.document_name, d.description, d.document_type, d.department]
      .some(value => String(value || "").toLowerCase().includes(search.toLowerCase())) &&
    (filter === "All Departments" || (d.department || "General") === filter)
  ), [documents, search, filter]);

  const stats = [
    ["Total Documents", documents.length],
    ["Indexed Pages", documents.reduce((n, d) => n + Number(d.page_count || 0), 0)],
    ["Knowledge Chunks", documents.reduce((n, d) => n + Number(d.chunk_count || 0), 0)],
    ["Processing", documents.filter(d => d.status === "processing").length],
  ];

  const MAX_FILE_SIZE = 20 * 1024 * 1024;

  function validateFile(candidate: File): string {
    if (!candidate.name.toLowerCase().endsWith(".pdf") || (candidate.type && candidate.type !== "application/pdf")) {
      return "Please choose a PDF file.";
    }
    if (candidate.size === 0) return "The selected PDF is empty.";
    if (candidate.size > MAX_FILE_SIZE) return "The PDF is larger than 20 MB. Choose a smaller file.";
    return "";
  }

  function chooseFile(candidate?: File) {
    if (!candidate) return;
    const message = validateFile(candidate);
    setError(message);
    setNotice("");
    setFile(message ? null : candidate);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !name.trim()) { setError("Choose a valid PDF and enter a document name."); return; }
    const validationMessage = validateFile(file);
    if (validationMessage) { setError(validationMessage); return; }
    if (name.trim().length > 160) { setError("Document name must be 160 characters or fewer."); return; }
    if (description.length > 1000) { setError("Description must be 1,000 characters or fewer."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await uploadDocument(file, department, {
        document_name: name.trim(), document_type: type, access_level: access,
        effective_date: effectiveDate || "", description,
        ...(versionParent ? { parent_document_id: versionParent.id } : {})
      });
      setNotice((versionParent ? "Uploaded version " + result.version_number + " of " : "Uploaded ") + result.file_name + " and indexed " + result.chunks + " knowledge chunks successfully.");
      setFile(null); setName(""); setDescription(""); setEffectiveDate(""); setVersionParent(null);
      await refresh();
    } catch (e: any) { setError(e.message || "Upload failed"); }
    finally { setBusy(false); }
  }

  async function retry(id: string) {
    setRetryingId(id); setError(""); setNotice("");
    try {
      const result = await retryDocumentProcessing(id);
      setNotice("Document reprocessed successfully: " + result.chunks + " knowledge chunks indexed.");
      await refresh();
    } catch (e: any) {
      setError(e.message || "Retry failed. Check document details and backend logs.");
      await refresh();
    } finally { setRetryingId(""); }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this document?")) return;
    try { await adminDeleteDocument(id); await refresh(); setSelectedDocument(null); }
    catch (e: any) { setError(e.message || "Delete failed"); }
  }

  const field = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500";
  const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
  return <main className="min-h-full bg-slate-50 p-5 md:p-8"><div className="mx-auto max-w-[1500px]">
    <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Workspace / Knowledge</p>
    <h1 className="mt-2 text-3xl font-bold text-slate-950">Upload Console</h1>
    <p className="mt-1 text-slate-500">Upload approved knowledge documents and monitor their indexing status.</p>
    <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([label, value]) => <div className={panel} key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold text-slate-950">{Number(value).toLocaleString()}</p><p className="mt-1 text-xs text-slate-400">Current document library</p></div>)}</section>
    <section className={panel + " mt-5"}><h2 className="text-xl font-semibold text-slate-950">{versionParent ? "Upload New Version" : "Upload Knowledge Document"}</h2><p className="mt-1 text-sm text-slate-500">{versionParent ? "A new version will be linked to the existing document. Older versions remain available in history." : "Add an approved document and provide the metadata required for indexing."}</p>{versionParent && <div className="mt-3 flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800"><span>Creating a revision of <strong>{versionParent.document_name || versionParent.file_name}</strong> (next version {Number(versionParent.version_number || 1) + 1}).</span><button type="button" onClick={() => setVersionParent(null)} className="font-semibold underline">Cancel revision</button></div>}
      <form onSubmit={submit} className="mt-5">
        <label
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); chooseFile(e.dataTransfer.files?.[0]); }}
          className={"flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed p-7 text-center transition " + (dragging ? "border-blue-500 bg-blue-100" : "border-blue-200 bg-blue-50/40")}
        ><span className="text-3xl text-blue-600">⇧</span><span className="mt-2 text-sm font-semibold text-slate-800">{file ? file.name : "Drag and drop your PDF here, or click to browse"}</span><span className="mt-1 text-xs text-slate-500">PDF only · Maximum file size 20 MB</span><input type="file" accept=".pdf,application/pdf" className="mt-3 text-sm" onChange={e => chooseFile(e.target.files?.[0])} /></label>
        {file && <p className="mt-2 text-xs text-slate-500">Selected file: {(file.size / (1024 * 1024)).toFixed(2)} MB</p>}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Document name *<input className={field} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Incident Management SOP" maxLength={160} /></label>
          <label className="text-sm font-medium text-slate-700">Document type *<select className={field} value={type} onChange={e => setType(e.target.value)}>{types.map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Department *<select className={field} value={department} onChange={e => setDepartment(e.target.value)}>{departments.map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Effective date<input type="date" className={field} value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} /></label>
          <label className="text-sm font-medium text-slate-700">Access level (metadata)<select className={field} value={access} onChange={e => setAccess(e.target.value)}><option>Company</option><option>Department</option><option>Restricted</option></select><span className="mt-1 block text-xs font-normal text-slate-400">Department is classification metadata, not an access boundary.</span></label>
          <label className="text-sm font-medium text-slate-700">Description (optional)<textarea className={field} rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description of this document" maxLength={1000} /><span className="mt-1 block text-xs font-normal text-slate-400">{description.length}/1000 characters</span></label>
        </div>
        {busy && <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800"><p className="font-semibold">Uploading and indexing document…</p><p className="mt-1">The server is validating the PDF, extracting text, generating embeddings, and saving searchable chunks. Keep this page open until it finishes.</p></div>}
        {notice && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => { setFile(null); setName(""); setDescription(""); setEffectiveDate(""); setVersionParent(null); setError(""); setNotice(""); }} className="rounded-lg border px-4 py-2.5 text-sm">Clear</button><button disabled={busy} className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Uploading…" : "Upload Document"}</button></div>
      </form>
    </section>
    <section className={panel + " mt-5"}><div className="flex flex-col justify-between gap-3 md:flex-row md:items-center"><div><h2 className="text-xl font-semibold text-slate-950">Uploaded Documents</h2><p className="mt-1 text-sm text-slate-500">Search documents and filter by owning department.</p></div><div className="flex gap-2"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search documents…" className="min-w-0 rounded-lg border px-3 py-2 text-sm" /><select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-lg border bg-white px-3 py-2 text-sm"><option>All Departments</option>{departments.map(v => <option key={v}>{v}</option>)}</select></div></div>
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Document","Type","Department","Effective Date","Pages","Status","Uploaded On",...(isAdmin || documents.some(d => (d.status === "failed" && d.user_id === currentUserId) || (d.is_current !== false && d.user_id === currentUserId)) ? ["Action"] : [])].map(v => <th key={v} className="px-3 py-3">{v}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(d => <tr key={d.id}><td className="px-3 py-3"><button onClick={() => setSelectedDocument(d)} className="text-left font-semibold text-blue-700 hover:underline">{d.document_name || d.file_name}</button><p className="mt-0.5 max-w-xs truncate text-xs text-slate-400">{d.description || d.file_name}</p></td><td className="px-3 py-3">{d.document_type || "Other"}</td><td className="px-3 py-3">{d.department || "General"}</td><td className="px-3 py-3">{d.effective_date || "—"}</td><td className="px-3 py-3">{d.page_count ?? "—"}</td><td className="px-3 py-3"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (d.status === "ready" ? "bg-emerald-50 text-emerald-700" : d.status === "failed" ? "bg-red-50 text-red-700" : d.status === "processing" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600")}>{d.status || "Unknown"}</span>{d.version_number && <p className="mt-1 text-xs text-slate-400">v{d.version_number}{d.is_current === false ? " · Previous version" : " · Current version"}</p>}{d.status === "processing" && <p className="mt-1 text-xs text-amber-700">Extracting and indexing…</p>}{d.status === "failed" && d.processing_error && <p className="mt-1 max-w-xs text-xs text-red-600">{d.processing_error}</p>}</td><td className="px-3 py-3 text-slate-500">{d.created_at ? new Date(d.created_at).toLocaleDateString() : "—"}</td>{(isAdmin || (d.status === "failed" && d.user_id === currentUserId) || (d.is_current !== false && d.user_id === currentUserId)) && <td className="px-3 py-3"><div className="flex flex-col items-start gap-2">{d.is_current !== false && d.user_id === currentUserId && <button onClick={() => { setVersionParent(d); setName(d.document_name || d.file_name); setDepartment(d.department || "General"); setType(d.document_type || "Other"); setAccess(d.access_level || "Company"); setDescription(d.description || ""); setEffectiveDate(d.effective_date || ""); setFile(null); setNotice(""); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="text-blue-700 hover:underline">Upload new version</button>}{d.status === "failed" && d.user_id === currentUserId && <button disabled={retryingId === d.id} onClick={() => retry(d.id)} className="text-blue-700 hover:underline disabled:opacity-50">{retryingId === d.id ? "Retrying…" : "Retry indexing"}</button>}{isAdmin && <button onClick={() => remove(d.id)} className="text-red-600 hover:underline">Delete</button>}</div></td>}</tr>)}</tbody></table>{rows.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No matching documents.</p>}</div>
    </section>
    {selectedDocument && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="document-details-title" onClick={() => setSelectedDocument(null)}>
      <section className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Document details</p><h2 id="document-details-title" className="mt-2 text-xl font-bold text-slate-950">{selectedDocument.document_name || selectedDocument.file_name}</h2></div><button onClick={() => setSelectedDocument(null)} className="rounded-lg border px-3 py-1.5 text-sm">Close</button></div>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
          {[["File name", selectedDocument.file_name],["Version", "v" + (selectedDocument.version_number || 1) + (selectedDocument.is_current === false ? " (historical)" : " (current)")],["Processing error", selectedDocument.processing_error || "—"],["Type", selectedDocument.document_type || "Other"],["Department", selectedDocument.department || "General"],["Access metadata", selectedDocument.access_level || "Company"],["Effective date", selectedDocument.effective_date || "—"],["Status", selectedDocument.status || "Unknown"],["Pages", selectedDocument.page_count ?? "—"],["Knowledge chunks", selectedDocument.chunk_count ?? "—"],["Uploaded", selectedDocument.created_at ? new Date(selectedDocument.created_at).toLocaleString() : "—"]].map(([label,value]) => <div key={String(label)}><dt className="text-xs font-medium uppercase text-slate-400">{label}</dt><dd className="mt-1 break-words font-medium text-slate-800">{String(value)}</dd></div>)}
        </dl>
        <div className="mt-5 border-t pt-4"><p className="text-xs font-semibold uppercase text-slate-400">Version history</p><div className="mt-3 space-y-2">{documents.filter(d => d.document_group_id === selectedDocument.document_group_id).sort((a, b) => Number(b.version_number || 1) - Number(a.version_number || 1)).map(version => <div key={version.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"><div><p className="font-medium text-slate-800">Version {version.version_number || 1}{version.is_current !== false ? " · Current" : ""}</p><p className="text-xs text-slate-500">{version.file_name} · {version.created_at ? new Date(version.created_at).toLocaleDateString() : "Date unavailable"}</p></div><span className={"rounded-full px-2 py-1 text-xs " + (version.status === "ready" ? "bg-emerald-50 text-emerald-700" : version.status === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700")}>{version.status || "Unknown"}</span></div>)}</div></div><div className="mt-5 border-t pt-4"><p className="text-xs font-semibold uppercase text-slate-400">Description</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{selectedDocument.description || "No description provided."}</p></div>
        {!isAdmin && <p className="mt-4 text-xs text-slate-500">Contact an administrator if this document needs to be removed.</p>}
      </section>
    </div>}
  </div></main>;
}
