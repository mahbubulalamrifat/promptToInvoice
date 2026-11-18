import {formatDate,lineAmount,money,totals,type Invoice} from '@/lib/invoice';
export function InvoicePreview({invoice:inv}:{invoice:Invoice}){
 const t=totals(inv);const fmt=(v:number)=>money(v,inv.currency);
 return <article className="paper mx-auto w-full max-w-3xl overflow-hidden rounded-xl bg-white text-sm text-slate-900 shadow-xl shadow-indigo-900/5 ring-1 ring-slate-900/10 sm:text-[15px]">
  <div className="p-4 sm:p-8">
   <header className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
    <div className="min-w-0"><h2 className="break-words text-lg font-bold">{inv.from.company_name||inv.from.name||'Your business name'}</h2>
     {inv.from.company_name&&inv.from.name&&<p className="break-words text-sm text-slate-500">{inv.from.name}</p>}
     {inv.from.email&&<p className="break-all text-sm text-slate-500">{inv.from.email}</p>}
     {inv.from.address&&<p className="whitespace-pre-wrap text-sm text-slate-500">{inv.from.address}</p>}</div>
    <div className="shrink-0 text-right"><h2 className="font-display text-2xl font-bold tracking-tight text-indigo-600 sm:text-3xl">Invoice</h2><p className="mt-1 text-xs text-slate-500 sm:text-sm">{inv.invoice_number}</p></div>
   </header>
   <div className="grid gap-4 py-4 sm:grid-cols-2 sm:gap-6">
    <div><h3 className="mb-1 text-xs font-semibold text-slate-500">Billed to</h3><p className="font-semibold">{inv.to.company_name||inv.to.name||'Client not set'}</p>
     {inv.to.company_name&&inv.to.name&&<p className="text-sm text-slate-500">{inv.to.name}</p>}
     {inv.to.email&&<p className="break-all text-sm text-slate-500">{inv.to.email}</p>}
     {inv.to.address&&<p className="whitespace-pre-wrap text-sm text-slate-500">{inv.to.address}</p>}</div>
    <dl className="space-y-1.5 text-sm sm:ml-auto sm:w-64">
      <Meta label="Issue date" value={formatDate(inv.issue_date)}/><Meta label="Due date" value={formatDate(inv.due_date)}/>
      <Meta label="Amount due" value={fmt(t.total)} important/>
    </dl>
   </div>
   <div className="min-w-0 overflow-hidden rounded-lg">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 sm:grid-cols-[minmax(0,1fr)_90px_95px_112px]">
      <span>Description</span><span className="hidden text-right sm:block">Qty</span><span className="hidden text-right sm:block">Rate</span><span className="text-right">Amount</span>
    </div>
    {inv.items.map((item,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-slate-200 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_90px_95px_112px]">
      <div className="min-w-0"><p className="break-words font-medium">{item.description}</p>
      <p className="mt-0.5 text-xs text-slate-500 sm:hidden">{item.quantity} {item.unit} × {fmt(item.rate)}</p></div>
      <span className="hidden text-right tabular-nums sm:block">{item.quantity} {item.unit}</span>
      <span className="hidden text-right tabular-nums sm:block">{fmt(item.rate)}</span>
      <span className="text-right font-medium tabular-nums">{fmt(lineAmount(item))}</span>
     </div>)}
   </div>
   <div className="ml-auto mt-5 w-full space-y-2 px-3 text-sm sm:w-72">
    <MoneyRow label="Subtotal" value={fmt(t.subtotal)}/>
    {inv.discount>0&&<MoneyRow label={`Discount (${inv.discount}%)`} value={'−'+fmt(t.discount)}/>}
    {inv.tax_rate>0&&<MoneyRow label={`Tax (${inv.tax_rate}%)`} value={fmt(t.tax)}/>}
    <div className="!mt-3 flex items-baseline justify-between gap-3 border-t-2 border-slate-900 pt-3"><b>Total due</b><strong className="font-display text-xl tabular-nums">{fmt(t.total)}</strong></div>
   </div>
   {inv.notes&&<div className="mt-7 border-t border-slate-200 pt-5 text-sm"><h3 className="mb-1 text-xs font-semibold text-slate-500">Notes</h3><p className="whitespace-pre-wrap break-words text-slate-600">{inv.notes}</p></div>}
   {(!(inv.from.company_name||inv.from.name)||!(inv.to.company_name||inv.to.name)||inv.items.some(i=>i.rate===0))&&<p className="no-print mt-7 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Some invoice fields are missing. Add the missing information before sending this invoice to a client.</p>}
  </div>
 </article>;
}
function Meta({label,value,important=false}:{label:string;value:string;important?:boolean}){return <div className="flex justify-between gap-4"><dt className="text-slate-500">{label}</dt><dd className={important?'font-bold tabular-nums text-indigo-600':'font-medium tabular-nums'}>{value}</dd></div>}
function MoneyRow({label,value}:{label:string;value:string}){return <div className="flex justify-between gap-4"><span className="text-slate-500">{label}</span><span className="tabular-nums">{value}</span></div>}
