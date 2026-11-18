'use client';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { DocumentProps } from '@react-pdf/renderer';
import { useTheme } from 'next-themes';
import { ArrowRight, Check, Download, FilePlus2, Loader2, Moon, Send, Sun, WandSparkles } from 'lucide-react';
import { Orb } from '@/components/orb';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { InvoiceEditor } from '@/components/invoice-editor';
import { InvoicePreview } from '@/components/invoice-preview';
import { examples, formatDate, invoiceSchema, money, totals, type Invoice, type InvoiceRow } from '@/lib/invoice';

type Message = { id: number; role: 'user' | 'assistant'; text: string; json?: Invoice; contextual?: boolean };
type AiInvoiceResponse = InvoiceRow & { assistant_message?: string; changed?: boolean };
type CreateInvoiceResponse = InvoiceRow | { needs_input: true; assistant_message: string };
const PROMPTS = ['Add 10% tax', 'Change the rate to 150', 'Due in 14 days', 'Add a 5% discount', 'Switch to EUR'];
const LAST_ID = 'pti-last-invoice-id';

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, cache: 'no-store', headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(init?.headers || {}) } });
  let body: unknown; try { body = await res.json(); } catch { throw new Error('Server did not return JSON.'); }
  if (!res.ok) throw new Error((body as { error?: string })?.error || `Request failed (${res.status})`);
  return body as T;
}
function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme(); const [mounted, setMounted] = useState(false); useEffect(() => setMounted(true), []);
  return <Button type="button" size="icon" variant="ghost" aria-label="Toggle dark mode" title="Toggle dark mode" onClick={() => setTheme((resolvedTheme || theme) === 'dark' ? 'light' : 'dark')}>
    {mounted && resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</Button>;
}
function Chat({ messages, busy, prompt, setPrompt, submit, disabled }: { messages: Message[]; busy: boolean; prompt: string; setPrompt: (s: string) => void; submit: (text: string) => void; disabled: boolean }) {
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages, busy]);
  return <aside aria-label="Invoice AI assistant" className="flex h-full min-h-0 flex-1 flex-col bg-white dark:bg-slate-900">
    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-sm font-semibold dark:border-slate-800">
      <span className="flex items-center gap-2"><WandSparkles size={16} className="text-indigo-500" /> Invoice assistant</span>
      <span className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Invoice only</span>
    </div>
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3" aria-live="polite">
      {messages.length === 0 && <div className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">Describe changes to the current invoice. I can update items, rates, dates, tax, and other invoice fields. Other topics are not supported.</div>}
      {messages.map(m => <div key={m.id} className={'animate-pop max-w-[96%] break-words rounded-2xl px-3.5 py-3 text-sm ' + (m.role === 'user' ? 'self-end rounded-br-sm bg-indigo-600 text-white dark:bg-indigo-400 dark:text-slate-950' : 'self-start rounded-bl-sm bg-indigo-50 text-slate-800 dark:bg-indigo-950/70 dark:text-slate-100')}>
        <p className="whitespace-pre-wrap">{m.text}</p>
      </div>)}
      {busy && <div className="self-start rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"><Loader2 className="mr-2 inline size-4 animate-spin" /> Processing invoice…</div>}
      <div ref={bottom} />
    </div>
    <div className="no-print flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">{PROMPTS.map(v => <button key={v} type="button" disabled={disabled || busy} onClick={() => submit(v)} className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-500 transition hover:border-indigo-500 hover:text-indigo-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">{v}</button>)}</div>
    <form className="no-print mx-3 mb-3 flex items-end gap-2 rounded-xl border border-input bg-background p-1.5 transition focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50" onSubmit={e => { e.preventDefault(); submit(prompt); }}>
      <Textarea aria-label="Change the invoice" rows={1} maxLength={900} value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(prompt); } }} placeholder="Ask AI to change something…" className="max-h-36 min-h-10 flex-1 resize-none border-0 bg-transparent p-2 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent" disabled={disabled || busy} />
      <Button type="submit" size="icon" disabled={!prompt.trim() || disabled || busy} aria-label="Send edit"><Send size={17} /></Button>
    </form>
  </aside>;
}
export function InvoiceApp() {
  const [invoiceRow, setInvoiceRow] = useState<InvoiceRow | null>(null);
  const [draft, setDraft] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState(false);
  const [hero, setHero] = useState('');
  const [chatText, setChatText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [clarifying, setClarifying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'doc' | 'chat'>('doc');
  const [error, setError] = useState('');
  const counter = useRef(1);
  const addMessage = useCallback((role: 'user' | 'assistant', text: string, json?: Invoice, contextual = true) => setMessages(prev => [...prev, { id: counter.current++, role, text, json, contextual }]), []);
  const load = useCallback(async (id: string) => {
    const row = await api<InvoiceRow>(`/api/invoices/${encodeURIComponent(id)}`);
    setInvoiceRow(row); setDraft(row.invoice); setMessages([{ id: counter.current++, role: 'assistant', text: `Invoice ${row.invoice.invoice_number} loaded. Edit the invoice or ask me to change it.`, json: row.invoice }]); setEditing(false); setError(''); setView('doc'); localStorage.setItem(LAST_ID, row.id);
  }, []);
  useEffect(() => {
    let active = true; const init = async () => {
      try { const id = localStorage.getItem(LAST_ID); if (id && active) { try { await load(id); } catch { localStorage.removeItem(LAST_ID); } } } finally { if (active) setLoading(false); }
    }; void init(); return () => { active = false; };
  }, [load]);
  const create = async (input: string) => {
    const text = input.trim(); if (busy || text.length < 2) { setError('Enter at least 2 characters.'); return; }
    const history = messages.filter(message => message.contextual !== false).slice(-10).map(({ role, text: messageText }) => ({ role, text: messageText.slice(0, 500) }));
    setBusy(true); setClarifying(true); setError(''); setHero(''); addMessage('user', text); setInvoiceRow(null);
    try {
      const result = await api<CreateInvoiceResponse>('/api/invoices', { method: 'POST', body: JSON.stringify({ prompt: text, history }) });
      if ('needs_input' in result) { setClarifying(true); addMessage('assistant', result.assistant_message); return; }
      const row = result;
      setClarifying(false);
      setInvoiceRow(row); setDraft(row.invoice); setEditing(false); setView('doc'); localStorage.setItem(LAST_ID, row.id);
      addMessage('assistant', `Invoice created for ${row.invoice.to.company_name || row.invoice.to.name || 'your client'}. Total: ${money(totals(row.invoice).total, row.invoice.currency)}. Due: ${formatDate(row.invoice.due_date)}. Review any missing fields before downloading.`, row.invoice);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create invoice.'); }
    finally { setBusy(false); }
  };
  const modify = async (input: string) => {
    const text = input.trim(); if (!invoiceRow || busy || editing || !text) return;
    setBusy(true); setError(''); setChatText(''); addMessage('user', text);
    try {
      // Keep user turns and successful invoice-state summaries. Transient provider
      // errors are UI feedback, not conversational facts for the next AI request.
      const history = messages.filter(message => message.contextual !== false).slice(-10).map(({ role, text: messageText }) => ({ role, text: messageText.slice(0, 500) }));
      const row = await api<AiInvoiceResponse>(`/api/invoices/${invoiceRow.id}`, { method: 'PATCH', body: JSON.stringify({ mode: 'ai', prompt: text, history, revision: invoiceRow.revision }) });
      setInvoiceRow(row); setDraft(row.invoice);
      if (row.changed === false) addMessage('assistant', row.assistant_message || 'How can I help with this invoice?');
      else { setView('doc'); addMessage('assistant', row.assistant_message || `Invoice updated. New total: ${money(totals(row.invoice).total, row.invoice.currency)}.`, row.invoice); }
    } catch (e) { const message = e instanceof Error ? e.message : 'AI edit failed.'; setError(message); addMessage('assistant', message, undefined, false); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!invoiceRow || !draft || busy) return;
    const valid = invoiceSchema.safeParse(draft); if (!valid.success) { setError(valid.error.issues[0]?.message || 'Invalid invoice fields.'); return; }
    setBusy(true); setError('');
    try {
      const row = await api<InvoiceRow>(`/api/invoices/${invoiceRow.id}`, { method: 'PATCH', body: JSON.stringify({ mode: 'manual', invoice: valid.data, revision: invoiceRow.revision }) });
      setInvoiceRow(row); setDraft(row.invoice); setEditing(false); addMessage('assistant', 'Invoice details saved.', row.invoice);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save invoice.'); } finally { setBusy(false); }
  };
  const download = async () => {
    if (!invoiceRow || pdfBusy || editing) return;
    setPdfBusy(true); setError('');
    try {
      // Heavy PDF renderer is loaded ONLY on click, keeping the landing page fast.
      const [{ pdf }, { InvoicePdf }] = await Promise.all([import('@react-pdf/renderer'), import('@/components/pdf-document')]);
      const { createElement } = await import('react');
      const pdfDocument = createElement(InvoicePdf, { invoice: invoiceRow.invoice }) as ReactElement<DocumentProps>;
      const blob = await pdf(pdfDocument).toBlob();
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url;
      a.download = `${invoiceRow.invoice.invoice_number.replace(/[^A-Za-z0-9_.-]/g, '_')}.pdf`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { console.error('PDF generation error', e); setError('PDF export failed. Try again after checking the invoice data.'); } finally { setPdfBusy(false); }
  };
  const startNew = () => { setInvoiceRow(null); setDraft(null); setMessages([]); setClarifying(false); setHero(''); setChatText(''); setEditing(false); setError(''); localStorage.removeItem(LAST_ID); };
  const loadingIndicator = <div className="flex min-h-[100dvh] items-center justify-center"><Loader2 size={24} className="animate-spin text-indigo-500" /><span className="ml-3 text-sm text-slate-500">Loading invoices…</span></div>;
  const creationComposer = <form className={(clarifying ? 'rounded-xl shadow-none' : 'rounded-2xl shadow-lg shadow-black/5 dark:shadow-black/30') + ' relative w-full overflow-hidden border border-input bg-background text-left transition focus-within:border-indigo-500 focus-within:ring-3 focus-within:ring-indigo-500/20'} onSubmit={e => { e.preventDefault(); void create(hero); }}>
    <Textarea rows={clarifying ? 2 : 3} maxLength={900} autoFocus value={hero} onChange={e => setHero(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void create(hero); } }} aria-label={clarifying ? 'Reply to the invoice assistant' : 'Describe your invoice'} placeholder={clarifying ? 'Type your answer…' : 'Describe the work, client, rate, and due date…'} className={(clarifying ? 'min-h-24' : 'min-h-32') + ' max-h-52 resize-none border-0 bg-transparent px-4 pb-16 pt-4 text-sm leading-relaxed shadow-none focus-visible:border-transparent focus-visible:ring-0 sm:text-base dark:bg-transparent'} disabled={busy} />
    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-3">
      <span className="hidden text-xs text-muted-foreground sm:block"><kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans">Enter</kbd> to send <span className="mx-1">·</span> <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans">Shift + Enter</kbd> for a new line</span>
      <Button type="submit" size="lg" className="pointer-events-auto ml-auto min-w-28 bg-indigo-600 px-4 text-white shadow-sm hover:bg-indigo-500 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400" disabled={busy || hero.trim().length < 2}>{busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />} {clarifying ? 'Reply' : 'Generate'}</Button>
    </div>
  </form>;
  if (loading) return loadingIndicator;
  if (!invoiceRow) return <main className="grid min-h-[100dvh] place-items-center px-4 py-8" style={{ paddingTop: 'max(2rem,env(safe-area-inset-top))' }}>
    <div className="absolute right-4 top-4"><ThemeToggle /></div>
    <div className="relative grid w-full max-w-2xl justify-items-center gap-5 text-center">
      {!clarifying && <><Orb /><h1 className="font-display mt-2 text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">Describe the work.<br />Get the invoice.</h1><p className="max-w-[46ch] text-slate-500 dark:text-slate-400">Type what you did, for whom, and when it’s due. PromptToInvoice builds the line items, totals and dates for you.</p></>}
      {clarifying && <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.07]" aria-hidden="true"><span className="scale-[3]"><Orb fast /></span></div>}
      {clarifying && <div className="relative z-10 flex w-full flex-col items-center py-2 text-center"><h1 className="font-display text-3xl font-bold leading-none tracking-tight sm:text-4xl">PromptToInvoice</h1><p className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground"><span className="size-2.5 rounded-full bg-emerald-500" />Invoice assistant</p></div>}
      {clarifying && <div className="relative z-10 flex min-h-64 w-full flex-col justify-end gap-3 text-left" aria-live="polite">{messages.slice(-8).map(message => <div key={message.id} className={message.role === 'user' ? 'ml-auto w-fit max-w-[82%] rounded-2xl rounded-br-sm bg-indigo-600 px-3.5 py-2.5 text-sm text-white' : 'mr-auto w-fit max-w-[82%] rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2.5 text-sm text-foreground'}>{message.text}</div>)}{busy && <div className="mr-auto w-fit rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2.5 text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />Thinking…</div>}</div>}
      <div className="relative z-10 w-full">{creationComposer}</div>
      {!clarifying && <div className="flex flex-wrap justify-center gap-2">{examples.map(example => <button key={example} type="button" onClick={() => setHero(example)} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-500 transition hover:border-indigo-500 hover:text-slate-900 dark:border-slate-700 dark:hover:text-white">{example}</button>)}</div>}
      {error && <p role="alert" className="w-full rounded-xl border border-rose-200 bg-rose-50 p-3 text-left text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
      {!clarifying && <p className="max-w-xl text-xs text-slate-400">No account needed. Your invoice is private to this browser&apos;s guest session. AI requests are processed by third-party free models; avoid sensitive personal details.</p>}
    </div>
  </main>;
  return <div className="flex h-[100dvh] flex-col overflow-hidden">
    <header className="no-print flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900 sm:px-4">
      <div className="mr-auto flex min-w-0 items-center gap-2 font-display text-base font-bold tracking-tight sm:text-lg"><Orb small /><span className="truncate">PromptToInvoice</span></div>
      <ThemeToggle />
      <Button type="button" variant="outline" size="sm" onClick={startNew} disabled={busy}><FilePlus2 size={15} /> <span className="hidden sm:inline">New invoice</span><span className="sm:hidden">New</span></Button>
      <Button type="button" size="sm" className="hidden" disabled={busy || pdfBusy || editing} onClick={() => void download()}>{pdfBusy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} <span className="hidden sm:inline">{pdfBusy ? 'Preparing PDF…' : 'Download PDF'}</span><span className="sm:hidden">PDF</span></Button>
    </header>
    {error && <div role="alert" className="no-print shrink-0 border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{error} <button className="ml-2 underline" onClick={() => setError('')}>Dismiss</button></div>}
    <div className="grid min-h-0 flex-1 lg:grid-cols-[340px_1fr]">
      <div className={(view === 'chat' ? 'flex' : 'hidden') + ' min-h-0 flex-col border-slate-200 dark:border-slate-800 lg:flex lg:border-r'}><Chat messages={messages} busy={busy} prompt={chatText} setPrompt={setChatText} submit={text => void modify(text)} disabled={editing} /></div>
      <section aria-label="Invoice document" className={(view === 'doc' ? 'block' : 'hidden') + ' min-h-0 overflow-y-auto px-2.5 pb-8 pt-3 sm:px-5 sm:pt-4 lg:block'}>
        <div className="no-print mx-auto mb-3 flex max-w-3xl items-center gap-2"><span className="mr-auto flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-300"><span className="size-2 rounded-full bg-emerald-500" />{editing ? 'Editing draft' : 'Saved'}</span>
          {editing ? <Button variant="outline" size="sm" onClick={() => { setDraft(invoiceRow.invoice); setEditing(false); setError(''); }} disabled={busy}>Cancel</Button> :
            <Button variant="outline" size="sm" onClick={() => { setDraft(invoiceRow.invoice); setEditing(true); setError(''); }}>Edit details</Button>}
          <Button size="sm" variant="outline" onClick={() => setView('chat')} className="lg:hidden"><WandSparkles size={14} /> Ask AI</Button>
        </div>
        {editing && draft ? <InvoiceEditor invoice={draft} onChange={setDraft} onSave={() => void save()} onCancel={() => { setDraft(invoiceRow.invoice); setEditing(false); }} saving={busy} /> : <InvoicePreview invoice={invoiceRow.invoice} />}
        {!editing && <div className="no-print mx-auto mt-5 flex max-w-3xl items-center text-xs text-slate-500"><span className="inline-flex items-center gap-1"><Check size={13} /> Invoice data saved</span></div>}
      </section>
    </div>
    <nav role="tablist" aria-label="Mobile workspace tabs" className="no-print grid shrink-0 grid-cols-2 gap-1.5 border-t border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900 lg:hidden" style={{ paddingBottom: 'max(.5rem,env(safe-area-inset-bottom))' }}>
      <button role="tab" aria-selected={view === 'chat'} onClick={() => setView('chat')} className={'rounded-lg py-2 text-sm font-semibold ' + (view === 'chat' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'text-slate-500')}>Ask AI</button>
      <button role="tab" aria-selected={view === 'doc'} onClick={() => setView('doc')} className={'rounded-lg py-2 text-sm font-semibold ' + (view === 'doc' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'text-slate-500')}>Invoice</button>
    </nav>
  </div>;
}
