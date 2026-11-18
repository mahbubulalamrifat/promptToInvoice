'use client';
import {Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';
import {CURRENCIES,lineAmount,money,totals,type Invoice,type InvoiceItem} from '@/lib/invoice';

type Props={invoice:Invoice;onChange:(invoice:Invoice)=>void;onSave:()=>void;onCancel:()=>void;saving:boolean};
export function InvoiceEditor({invoice:inv,onChange,onSave,onCancel,saving}:Props){
 const set=<K extends keyof Invoice>(key:K,value:Invoice[K])=>onChange({...inv,[key]:value});
 const setParty=(key:'from'|'to',field:keyof Invoice['from'],value:string)=>set(key,{...inv[key],[field]:value});
 const setItem=(index:number,field:keyof InvoiceItem,value:string|number)=>set('items',inv.items.map((item,i)=>i===index?{...item,[field]:value}:item));
 const addItem=()=>{if(inv.items.length<12)set('items',[...inv.items,{description:'',quantity:1,unit:'item',rate:0}]);};
 const controlClass='h-10 bg-white text-slate-900 dark:bg-white';
 const numeric=(v:string)=>v===''?0:Number(v);
 const total=totals(inv).total;
 return <form onSubmit={e=>{e.preventDefault();onSave();}} className="paper mx-auto w-full max-w-3xl rounded-xl bg-white p-4 text-slate-900 shadow-xl shadow-indigo-900/5 ring-1 ring-slate-900/10 sm:p-7">
   <h2 className="font-display mb-4 text-xl font-bold">Invoice details</h2>
   <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <Field label="Number"><Input className={controlClass} value={inv.invoice_number} maxLength={40} onChange={e=>set('invoice_number',e.target.value)} required/></Field>
    <Field label="Issued"><Input className={controlClass} type="date" value={inv.issue_date} onChange={e=>set('issue_date',e.target.value)} required/></Field>
    <Field label="Due"><Input className={controlClass} type="date" value={inv.due_date||''} onChange={e=>set('due_date',e.target.value||null)}/></Field>
    <Field label="Currency"><Select value={inv.currency} onValueChange={value=>set('currency',value as Invoice['currency'])}><SelectTrigger className="h-10 w-full bg-white text-slate-900 dark:bg-white"><SelectValue/></SelectTrigger><SelectContent>{CURRENCIES.map(currency=><SelectItem key={currency} value={currency}>{currency}</SelectItem>)}</SelectContent></Select></Field>
   </div>
   {(['from','to'] as const).map(key=><section key={key} className="mt-6"><h3 className="font-display mb-3 text-lg font-bold">{key==='from'?'From':'Billed to'}</h3><div className="grid gap-3 sm:grid-cols-2">
    <Field label="Company name"><Input className={controlClass} value={inv[key].company_name} maxLength={120} onChange={e=>setParty(key,'company_name',e.target.value)} placeholder="Optional"/></Field>
    <Field label="Contact name"><Input className={controlClass} value={inv[key].name} maxLength={120} onChange={e=>setParty(key,'name',e.target.value)} placeholder="Optional"/></Field>
    <Field label="Email"><Input className={controlClass} type="email" value={inv[key].email} maxLength={200} onChange={e=>setParty(key,'email',e.target.value)}/></Field>
    <Field label="Address"><Input className={controlClass} value={inv[key].address} maxLength={300} onChange={e=>setParty(key,'address',e.target.value)}/></Field>
   </div></section>)}
   <section className="mt-6"><h3 className="font-display mb-3 text-lg font-bold">Line items</h3><div className="space-y-3">
    {inv.items.map((item,i)=><div key={i} className="rounded-lg border border-slate-200 p-3">
     <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold">Item {i+1}</span><Button type="button" variant="ghost" size="sm" disabled={inv.items.length<=1} onClick={()=>set('items',inv.items.filter((_,idx)=>idx!==i))}><Trash2 size={14}/> Remove</Button></div>
     <Field label="Description"><Input className={controlClass} value={item.description} maxLength={200} onChange={e=>setItem(i,'description',e.target.value)} required/></Field>
     <div className="mt-3 grid grid-cols-3 gap-3">
      <Field label="Qty"><Input className={controlClass} type="number" min="0" max="1000000" step="any" value={item.quantity} onChange={e=>setItem(i,'quantity',numeric(e.target.value))} required/></Field>
      <Field label="Unit"><Input className={controlClass} value={item.unit} maxLength={32} onChange={e=>setItem(i,'unit',e.target.value)}/></Field>
      <Field label="Rate"><Input className={controlClass} type="number" min="0" max="10000000" step="any" value={item.rate} onChange={e=>setItem(i,'rate',numeric(e.target.value))} required/></Field>
     </div><p className="mt-3 text-right text-sm text-slate-500">Amount <b className="ml-1 text-slate-900 tabular-nums">{money(lineAmount(item),inv.currency)}</b></p>
    </div>)}
   </div><button type="button" onClick={addItem} disabled={inv.items.length>=12} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-2.5 text-sm font-semibold text-indigo-600 hover:bg-indigo-50"><Plus size={16}/> Add line item</button></section>
   <section className="mt-6"><h3 className="font-display mb-3 text-lg font-bold">Adjustments</h3><div className="grid grid-cols-2 gap-3">
    <Field label="Discount %"><Input className={controlClass} type="number" min="0" max="100" step="any" value={inv.discount} onChange={e=>set('discount',numeric(e.target.value))}/></Field>
    <Field label="Tax %"><Input className={controlClass} type="number" min="0" max="100" step="any" value={inv.tax_rate} onChange={e=>set('tax_rate',numeric(e.target.value))}/></Field>
   </div></section>
   <section className="mt-6"><Field label="Notes / payment instructions"><Textarea className="min-h-24 resize-y bg-white text-slate-900 dark:bg-white" maxLength={600} value={inv.notes} onChange={e=>set('notes',e.target.value)}/></Field></section>
   <div className="mt-6 flex items-center justify-between rounded-xl bg-indigo-50 p-4 text-indigo-900"><b>Total due</b><b className="font-display text-xl tabular-nums">{money(total,inv.currency)}</b></div>
   <div className="mt-4 flex flex-wrap gap-2"><Button className="flex-1" size="lg" disabled={saving} type="submit">{saving?'Saving…':'Save and preview'}</Button><Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={saving}>Cancel</Button></div>
  </form>;
}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block min-w-0"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>{children}</label>}
