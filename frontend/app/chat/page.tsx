"use client";

import { useEffect, useState } from "react";
import { streamAgentChat, Source, LLMProvider } from "@/lib/api";
import { createChatSession, generateConversationTitle, saveChatMessage, updateChatMessage, updateChatMessageFeedback, updateChatSessionTitle, deleteChatSession, getChatSessions, getChatMessages } from "@/lib/chat";

interface Message { id?: string; role: "user" | "assistant"; content: string; sources?: Source[]; feedback?: "helpful" | "not_helpful" | null; }
interface ChatSession { id: string; title: string; created_at?: string; }

const departments = ["All Departments", "Engineering", "HR", "Delivery", "Finance", "Sales", "Operations", "IT", "Legal", "General"];
const suggestions = [
  "What are the key company policies?",
  "Summarize the latest operating procedures.",
  "What is the process for reporting an incident?",
  "Find the onboarding guidelines.",
];

function renderInlineMarkdown(text: string, isUser = false) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index} style={isUser ? { color: "#ffffff" } : undefined} className={`font-semibold ${isUser ? "!text-white" : "text-slate-900"}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index} style={isUser ? { color: "#ffffff" } : undefined}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function MarkdownMessage({ content, variant = "assistant" }: { content: string; variant?: "assistant" | "user" }) {
  const lines = content.replace(/\r/g, "").split("\n");
  const isUser = variant === "user";
  return (
    <div style={isUser ? { color: "#ffffff" } : { color: "#334155" }} className={`space-y-2 text-sm leading-7 ${isUser ? "!text-white" : "text-slate-700"}`}>
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) return <div key={index} className="h-1" />;
        if (/^#{1,6}\s+/.test(line)) {
          const heading = line.replace(/^#{1,6}\s+/, "").replace(/\s+#+$/, "");
          return <h3 key={index} style={isUser ? { color: "#ffffff" } : undefined} className={`pt-2 text-base font-semibold ${isUser ? "!text-white" : "text-slate-900"}`}>{renderInlineMarkdown(heading, isUser)}</h3>;
        }
        if (/^[-*+]\s+/.test(line)) {
          return <div key={index} className="flex gap-2 pl-1"><span className={isUser ? "text-white/70" : "text-slate-400"}>•</span><span>{renderInlineMarkdown(line.replace(/^[-*+]\s+/, ""), isUser)}</span></div>;
        }
        if (/^\d+[.)]\s+/.test(line)) {
          const match = line.match(/^(\d+[.)])\s+(.*)$/);
          return <div key={index} className="flex gap-2 pl-1"><span className={`font-medium ${isUser ? "text-white/80" : "text-slate-500"}`}>{match?.[1]}</span><span>{renderInlineMarkdown(match?.[2] ?? line, isUser)}</span></div>;
        }
        if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
          return <hr key={index} className={`my-3 ${isUser ? "border-white/20" : "border-slate-200"}`} />;
        }
        return <p key={index} style={isUser ? { color: "#ffffff" } : undefined}>{renderInlineMarkdown(line, isUser)}</p>;
      })}
    </div>
  );
}

export default function ChatPage() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [provider, setProvider] = useState<LLMProvider>("gemini");
  const [department, setDepartment] = useState("All Departments");
  const [error, setError] = useState("");
  const [copiedMessage, setCopiedMessage] = useState<number | null>(null);
  const [sessionSearch, setSessionSearch] = useState("");
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [savingRename, setSavingRename] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportedAt, setExportedAt] = useState("");

  async function loadSessions() {
    try { setSessions((await getChatSessions()) ?? []); }
    catch (err) { console.error("Failed to load chat sessions:", err); }
    finally { setHistoryLoading(false); }
  }
  useEffect(() => { loadSessions(); }, []);

  useEffect(() => {
    setExportedAt(new Date().toLocaleString());
  }, []);

  useEffect(() => {
    if (!exportingPdf) return;
    const handleAfterPrint = () => setExportingPdf(false);
    window.addEventListener("afterprint", handleAfterPrint);
    window.print();
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, [exportingPdf]);


  async function saveSessionRename(id: string) {
    const title = renameTitle.trim();
    if (!title || savingRename) return;
    setSavingRename(true);
    setError("");
    try {
      await updateChatSessionTitle(id, title);
      setSessions(previous => previous.map(session =>
        session.id === id ? { ...session, title } : session
      ));
      setRenamingSessionId(null);
      setRenameTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to rename conversation");
    } finally {
      setSavingRename(false);
    }
  }

  async function handleDeleteSession(session: ChatSession) {
    if (loading || deletingSessionId) return;
    const confirmed = window.confirm(`Delete "${session.title || "Untitled conversation"}" and all its messages? This cannot be undone.`);
    if (!confirmed) return;

    setDeletingSessionId(session.id);
    setError("");
    try {
      await deleteChatSession(session.id);
      setSessions(previous => previous.filter(item => item.id !== session.id));
      if (sessionId === session.id) {
        setSessionId(null);
        setMessages([]);
        setQuestion("");
      }
      if (renamingSessionId === session.id) {
        setRenamingSessionId(null);
        setRenameTitle("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete conversation");
    } finally {
      setDeletingSessionId(null);
    }
  }

  async function openSession(id: string) {
    if (loading) return;
    try {
      setHistoryLoading(true);
      const data = await getChatMessages(id);
      setSessionId(id);
      setMessages((data ?? []).map((m: { id: string; role: "user" | "assistant"; content: string; feedback?: "helpful" | "not_helpful" | null }) => ({ id: m.id, role: m.role, content: m.content, feedback: m.feedback ?? null })));
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load conversation"); }
    finally { setHistoryLoading(false); }
  }

  async function copyAnswer(content: string, index: number) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessage(index);
      window.setTimeout(() => setCopiedMessage(current => current === index ? null : current), 1800);
    } catch {
      setError("Unable to copy the answer. Check your browser clipboard permissions.");
    }
  }

  async function submitAnswerFeedback(index: number, feedback: "helpful" | "not_helpful") {
    const message = messages[index];
    if (!message?.id || message.role !== "assistant" || !sessionId || loading) return;

    const nextFeedback = message.feedback === feedback ? null : feedback;
    setError("");
    setMessages(previous => previous.map((item, itemIndex) =>
      itemIndex === index ? { ...item, feedback: nextFeedback } : item
    ));

    try {
      await updateChatMessageFeedback(sessionId, message.id, nextFeedback);
    } catch (err) {
      setMessages(previous => previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, feedback: message.feedback ?? null } : item
      ));
      setError(err instanceof Error ? err.message : "Unable to save answer feedback");
    }
  }

  async function regenerateAnswer(index: number) {
    if (loading || !sessionId) return;
    const assistantMessage = messages[index];
    const previousUserMessage = messages[index - 1];
    if (assistantMessage?.role !== "assistant" || previousUserMessage?.role !== "user") return;

    const originalQuestion = previousUserMessage.content;
    const conversationHistory = messages
      .slice(0, index - 1)
      .filter(message => message.content.trim())
      .slice(-10)
      .map(message => ({ role: message.role, content: message.content }));

    setError("");
    setLoading(true);
    setMessages(previous => previous.map((message, messageIndex) =>
      messageIndex === index ? { ...message, content: "", sources: [] } : message
    ));

    try {
      const fullAnswer = await streamAgentChat(
        originalQuestion,
        provider,
        chunk => setMessages(previous => previous.map((message, messageIndex) =>
          messageIndex === index && message.role === "assistant"
            ? { ...message, content: message.content + chunk }
            : message
        )),
        sources => setMessages(previous => previous.map((message, messageIndex) =>
          messageIndex === index && message.role === "assistant"
            ? { ...message, sources }
            : message
        )),
        department,
        conversationHistory
      );

      if (assistantMessage.id) {
        await updateChatMessage(sessionId, assistantMessage.id, fullAnswer);
      } else {
        const saved = await saveChatMessage(sessionId, "assistant", fullAnswer);
        setMessages(previous => previous.map((message, messageIndex) =>
          messageIndex === index ? { ...message, id: saved.id } : message
        ));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to regenerate answer";
      setError(message);
      setMessages(previous => previous.map((item, messageIndex) =>
        messageIndex === index && item.role === "assistant"
          ? { ...item, content: "I couldn't regenerate that answer. Please try again." }
          : item
      ));
    } finally {
      setLoading(false);
    }
  }

  function startNewChat() {
    if (loading) return;
    setSessionId(null); setMessages([]); setQuestion(""); setError("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const currentQuestion = question.trim();
    if (!currentQuestion || loading) return;
    setError("");
    setMessages(previous => [...previous, { role: "user", content: currentQuestion }, { role: "assistant", content: "", sources: [] }]);
    setQuestion(""); setLoading(true);
    try {
      let currentSessionId = sessionId;
      if (!currentSessionId) {
        const created = await createChatSession(generateConversationTitle(currentQuestion));
        currentSessionId = created.id;
        setSessionId(currentSessionId);
        setSessions(previous => [created, ...previous]);
      }
      await saveChatMessage(currentSessionId!, "user", currentQuestion);
      const conversationHistory = messages
        .filter(message => message.content.trim())
        .slice(-10)
        .map(message => ({ role: message.role, content: message.content }));
      const fullAnswer = await streamAgentChat(
        currentQuestion, provider,
        chunk => setMessages(previous => previous.map((m, i) => i === previous.length - 1 && m.role === "assistant" ? { ...m, content: m.content + chunk } : m)),
        sources => setMessages(previous => previous.map((m, i) => i === previous.length - 1 && m.role === "assistant" ? { ...m, sources } : m)),
        department,
        conversationHistory
      );
      const savedAssistant = await saveChatMessage(currentSessionId!, "assistant", fullAnswer);
      setMessages(previous => previous.map((message, index) => index === previous.length - 1 ? { ...message, id: savedAssistant.id } : message));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      setMessages(previous => previous.map((m, i) => i === previous.length - 1 && m.role === "assistant" ? { ...m, content: m.content || "I couldn't complete that request." } : m));
    } finally { setLoading(false); }
  }

  return (
    <>
    <div id="chat-export-print" aria-hidden="true">
      <h1>{sessions.find(session => session.id === sessionId)?.title || "Enterprise GPT Conversation"}</h1>
      <p className="print-meta">Exported from Enterprise GPT{exportedAt ? ` · ${exportedAt}` : ""}</p>
      {messages.map((message, index) => (
        <section className="print-message" key={message.id || index}>
          <h2>{message.role === "user" ? "You" : "AI Assistant"}</h2>
          <div className="print-content">{message.content}</div>
          {!!message.sources?.length && (
            <div className="print-sources">
              <strong>Sources</strong>
              {message.sources.map((source, sourceIndex) => (
                <p key={sourceIndex}>{source.source} · Page {source.page}</p>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
    <style jsx global>{`
      #chat-export-print { display: none; }
      @media print {
        body * { visibility: hidden !important; }
        #chat-export-print, #chat-export-print * { visibility: visible !important; }
        #chat-export-print {
          display: block !important;
          position: absolute;
          inset: 0;
          width: 100%;
          padding: 32px;
          color: #111827;
          background: #fff;
          font-family: Arial, sans-serif;
        }
        #chat-export-print h1 { font-size: 22px; font-weight: 700; margin-bottom: 6px; }
        #chat-export-print .print-meta { color: #6b7280; font-size: 11px; margin-bottom: 24px; }
        #chat-export-print .print-message { margin: 0 0 22px; page-break-inside: avoid; }
        #chat-export-print .print-message h2 { font-size: 13px; font-weight: 700; margin-bottom: 7px; }
        #chat-export-print .print-content { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; line-height: 1.6; }
        #chat-export-print .print-sources { margin-top: 10px; font-size: 10px; color: #4b5563; }
        #chat-export-print .print-sources p { margin: 3px 0; }
        @page { margin: 14mm; }
      }
    `}</style>
    <main className="flex min-h-[calc(100vh-0px)] bg-slate-50 text-slate-900">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-100 p-5">
          <button onClick={startNewChat} disabled={loading} className="w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50">＋ New conversation</button>
        </div>
        <div className="px-5 pb-2 pt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">Recent conversations</div>
        <div className="px-3 pb-3">
          <input
            type="search"
            value={sessionSearch}
            onChange={event => setSessionSearch(event.target.value)}
            placeholder="Search conversations…"
            aria-label="Search conversation history"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none transition focus:border-blue-400 focus:bg-white"
          />
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto px-3 pb-5">
          {historyLoading && <p className="px-3 py-2 text-sm text-slate-400">Loading history…</p>}
          {!historyLoading && sessions.length === 0 && <p className="px-3 py-2 text-sm text-slate-400">Your conversations will appear here.</p>}
          {!historyLoading && sessions.length > 0 && sessions.filter(session => (session.title || "").toLowerCase().includes(sessionSearch.trim().toLowerCase())).length === 0 && <p className="px-3 py-2 text-sm text-slate-400">No matching conversations.</p>}
          {sessions.filter(session => (session.title || "").toLowerCase().includes(sessionSearch.trim().toLowerCase())).map(s => (
            <div key={s.id} className={`rounded-lg px-2 py-2 ${sessionId === s.id ? "bg-blue-50" : "hover:bg-slate-50"}`}>
              {renamingSessionId === s.id ? (
                <form onSubmit={event => { event.preventDefault(); saveSessionRename(s.id); }} className="space-y-2">
                  <input
                    autoFocus
                    value={renameTitle}
                    onChange={event => setRenameTitle(event.target.value)}
                    maxLength={100}
                    aria-label="New conversation title"
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-blue-400"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => { setRenamingSessionId(null); setRenameTitle(""); }} className="px-2 py-1 text-xs text-slate-500">Cancel</button>
                    <button type="submit" disabled={!renameTitle.trim() || savingRename} className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50">{savingRename ? "Saving…" : "Save"}</button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center gap-1">
                  <button onClick={() => openSession(s.id)} disabled={loading} title={s.title} className="min-w-0 flex-1 truncate rounded-md px-1 py-1.5 text-left text-sm text-slate-700">
                    {s.title || "Untitled conversation"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRenamingSessionId(s.id); setRenameTitle(s.title || ""); }}
                    disabled={loading || savingRename}
                    aria-label={`Rename ${s.title || "conversation"}`}
                    title="Rename conversation"
                    className="rounded-md px-2 py-1.5 text-xs text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-50"
                  >✎</button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s)}
                    disabled={loading || savingRename || !!deletingSessionId}
                    aria-label={`Delete ${s.title || "conversation"}`}
                    title="Delete conversation"
                    className="rounded-md px-2 py-1.5 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >{deletingSessionId === s.id ? "…" : "×"}</button>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="border-t border-slate-100 p-4 text-xs text-slate-400">Enterprise knowledge workspace</div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-col gap-5 border-b border-slate-200 bg-white px-5 py-5 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-base text-blue-600">✦</span>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Enterprise GPT <span className="mx-1 text-slate-300">/</span> Assistant</p>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 md:text-[28px]">AI Knowledge Assistant</h1>
            <p className="mt-1 text-sm text-slate-500">Ask questions and get answers grounded in company documents.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
              Search library
              <select value={department} onChange={e => setDepartment(e.target.value)} disabled={loading} className="min-w-40 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition hover:border-slate-300 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 disabled:opacity-60">
                <option value="All Departments">All Departments</option>{departments.slice(1).map(d => <option key={d}>{d}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
              AI model
              <select value={provider} onChange={e => setProvider(e.target.value as LLMProvider)} disabled={loading} className="min-w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition hover:border-slate-300 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 disabled:opacity-60">
                <option value="gemini">Gemini</option><option value="openai">OpenAI</option>
              </select>
            </label>
            <button type="button" onClick={() => setExportingPdf(true)} disabled={!messages.length || loading || exportingPdf} className="mb-0.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">↓ Export PDF</button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-7 md:px-8">
          <div className="mx-auto max-w-4xl space-y-6">
            {messages.length === 0 ? <div className="pt-10 md:pt-20">
              <div className="mx-auto max-w-2xl text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-2xl text-white shadow-lg shadow-blue-200">✦</div><h2 className="mt-5 text-3xl font-bold tracking-tight">What would you like to know?</h2><p className="mt-2 text-slate-500">Search company knowledge across departments. Choose a department only when you want to narrow your search.</p></div>
              <div className="mt-9 grid gap-3 sm:grid-cols-2">{suggestions.map(s => <button key={s} onClick={() => setQuestion(s)} className="rounded-xl border border-slate-200 bg-white p-4 text-left text-sm text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50/40">{s}<span className="mt-2 block text-xs text-slate-400">Suggested question ↗</span></button>)}</div>
            </div> : messages.map((m, i) => <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}><article className={m.role === "user" ? "max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-5 py-4 text-white shadow-sm" : "max-w-[90%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-5 py-4 shadow-sm"}><div>{m.content ? <MarkdownMessage content={m.content} variant={m.role} /> : (loading && i === messages.length - 1 ? <p className="text-sm text-slate-500">Searching company knowledge…</p> : null)}</div>{m.role === "assistant" && !!m.content && <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2"><button type="button" onClick={() => copyAnswer(m.content, i)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800">{copiedMessage === i ? "✓ Copied" : "Copy answer"}</button>{m.role === "assistant" && i > 0 && messages[i - 1]?.role === "user" && <button type="button" onClick={() => regenerateAnswer(i)} disabled={loading} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50">↻ Regenerate</button>}{m.role === "assistant" && m.id && <><button type="button" aria-label="Mark answer helpful" aria-pressed={m.feedback === "helpful"} onClick={() => submitAnswerFeedback(i, "helpful")} disabled={loading} className={`rounded-lg px-2.5 py-1.5 text-xs transition disabled:opacity-50 ${m.feedback === "helpful" ? "bg-emerald-50 font-semibold text-emerald-700" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"}`}>👍 Helpful</button><button type="button" aria-label="Mark answer not helpful" aria-pressed={m.feedback === "not_helpful"} onClick={() => submitAnswerFeedback(i, "not_helpful")} disabled={loading} className={`rounded-lg px-2.5 py-1.5 text-xs transition disabled:opacity-50 ${m.feedback === "not_helpful" ? "bg-rose-50 font-semibold text-rose-700" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"}`}>👎 Not helpful</button></>}</div>}{!!m.sources?.length && <div className="mt-4 border-t border-slate-100 pt-3"><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Sources used</p><div className="grid gap-2 sm:grid-cols-2">{m.sources.map((source, j) => <div key={`${source.source}-${source.page}-${j}`} className="flex min-w-0 items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"><span className="mt-0.5 text-blue-600">↗</span><span className="min-w-0 text-xs text-slate-700"><span className="block truncate font-medium" title={source.source}>{source.source}</span><span className="mt-0.5 block text-slate-500">Page {source.page}</span></span></div>)}</div></div>}</article></div>)}
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          </div>
        </div>
        <footer className="border-t border-slate-200 bg-white px-4 py-5 md:px-8">
          <form onSubmit={handleSubmit} className="mx-auto flex max-w-4xl items-end gap-3 rounded-2xl border border-slate-300 bg-white p-2 shadow-sm focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-50">
            <textarea value={question} onChange={e => setQuestion(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (question.trim() && !loading) handleSubmit(e as unknown as React.FormEvent); } }} rows={2} disabled={loading} placeholder="Ask a question about company knowledge…" className="max-h-36 min-h-12 flex-1 resize-y bg-transparent px-3 py-2 text-sm outline-none disabled:opacity-60" />
            <button type="submit" disabled={loading || !question.trim()} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">{loading ? "Thinking…" : "Send ↑"}</button>
          </form>
          <p className="mx-auto mt-2 max-w-4xl text-center text-xs text-slate-400">AI responses are based on available indexed documents. Verify important information against the cited source.</p>
        </footer>
      </section>
    </main>
    </>
  );
}
