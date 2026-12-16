"use client";

import { FormEvent, useState } from "react";
import { KnowledgeSearchMatch, searchKnowledge } from "@/lib/api";

const departments = ["All Departments", "Engineering", "HR", "Delivery", "Finance", "Sales", "Operations", "IT", "Legal", "General"];

export default function GlobalSearchPage() {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("All Departments");
  const [matches, setMatches] = useState<KnowledgeSearchMatch[]>([]);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    if (value.length < 2 || loading) return;
    setLoading(true);
    setError("");
    setHasSearched(true);
    setSearchedQuery(value);
    try {
      const result = await searchKnowledge(value, department);
      setMatches(result.matches || []);
    } catch (err) {
      setMatches([]);
      setError(err instanceof Error ? err.message : "Unable to search company knowledge");
    } finally {
      setLoading(false);
    }
  }

  const grouped = matches.reduce<Array<{ key: string; source: string; department: string; pages: number[]; snippets: string[] }>>((groups, match) => {
    const key = match.document_id || match.source;
    let group = groups.find(item => item.key === key);
    if (!group) {
      group = { key, source: match.source, department: match.department, pages: [], snippets: [] };
      groups.push(group);
    }
    if (!group.pages.includes(match.page)) group.pages.push(match.page);
    if (group.snippets.length < 2 && match.snippet.trim()) group.snippets.push(match.snippet.trim());
    return groups;
  }, []);

  return (
    <main className="min-h-full bg-slate-50 p-5 md:p-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Workspace / Knowledge</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-950">Global Search</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Search inside indexed company documents across departments. Results show matching passages with their document and page references. AI Chat remains a separate experience.</p>
        <form onSubmit={handleSearch} className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <label htmlFor="knowledge-query" className="text-sm font-semibold text-slate-700">What are you looking for?</label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input id="knowledge-query" type="search" value={query} onChange={event => setQuery(event.target.value)} maxLength={300} placeholder="Search policies, processes, guidelines, or keywords…" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50" />
            <select value={department} onChange={event => setDepartment(event.target.value)} aria-label="Filter by department" className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-700">{departments.map(value => <option key={value}>{value}</option>)}</select>
            <button type="submit" disabled={loading || query.trim().length < 2} className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Searching…" : "Search"}</button>
          </div>
          <p className="mt-2 text-xs text-slate-400">Searches document content using semantic matching, not only exact filename matches.</p>
        </form>
        <section className="mt-7">
          {loading && <div className="rounded-xl border border-blue-100 bg-blue-50 p-5 text-sm text-blue-700">Searching indexed company knowledge…</div>}
          {!loading && error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {!loading && !error && !hasSearched && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><div className="text-3xl text-slate-300">⌕</div><h2 className="mt-3 text-lg font-semibold text-slate-800">Search company knowledge</h2><p className="mt-1 text-sm text-slate-500">Enter a topic or phrase to find relevant passages in uploaded documents.</p></div>}
          {!loading && !error && hasSearched && <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Search results</h2><p className="mt-1 text-sm text-slate-500">For “{searchedQuery}” · {department}</p></div><span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-600">{matches.length} passages</span></div>}
          {!loading && !error && hasSearched && grouped.length === 0 && <div className="rounded-xl border border-slate-200 bg-white p-8 text-center"><p className="font-semibold text-slate-800">No matching passages found</p><p className="mt-1 text-sm text-slate-500">Try different keywords or search across all departments.</p></div>}
          {!loading && !error && grouped.length > 0 && <div className="space-y-3">{grouped.map(group => <article key={group.key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start"><div className="min-w-0"><h3 className="break-words font-semibold text-blue-700">{group.source}</h3><p className="mt-1 text-xs text-slate-500">{group.department} · {group.pages.length} matching page{group.pages.length === 1 ? "" : "s"} · Page{group.pages.length === 1 ? "" : "s"} {group.pages.sort((a,b) => a-b).join(", ")}</p></div><span className="w-fit rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Document</span></div>
            <div className="mt-3 space-y-2">{group.snippets.map((snippet, index) => <p key={index} className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-700">{snippet}</p>)}</div>
          </article>)}</div>}
        </section>
      </div>
    </main>
  );
}
