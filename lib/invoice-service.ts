import 'server-only';
import {aiInvoice,type InvoiceConversationMessage} from '@/lib/ai';
import {invoiceSchema,totals,type Invoice,type InvoiceRow} from '@/lib/invoice';
import {ApiError,db} from '@/lib/server';

export type InvoiceWithTotals=InvoiceRow & {totals:ReturnType<typeof totals>};

function withTotals(id:string,revision:number,invoice:Invoice):InvoiceWithTotals{
 return {id,revision,invoice,totals:totals(invoice)};
}

export async function createInvoiceFromPrompt(ownerHash:string,prompt:string,history:InvoiceConversationMessage[]=[]){
 const outcome=await aiInvoice(prompt,undefined,history);
 if(!outcome.changed){
  return {needs_input:true as const,assistant_message:outcome.reply,totals:totals(outcome.invoice)};
 }
 const invoice=outcome.invoice;
 // Server is the source of truth for money math (Decimal.js). Persist fields only;
 // totals are always recomputed on read/write responses.
 const computed=totals(invoice);
 const {data,error}=await db().from('invoices').insert({owner_hash:ownerHash,invoice_data:invoice}).select('id,revision').single();
 if(error||!data)throw new ApiError(503,'Unable to save invoice to Supabase.');
 return {needs_input:false as const,id:data.id as string,revision:data.revision as number,invoice,assistant_message:outcome.reply,totals:computed};
}

export async function listInvoices(ownerHash:string,limit=15){
 const {data,error}=await db().from('invoices').select('id,revision,invoice_data,updated_at').eq('owner_hash',ownerHash).order('updated_at',{ascending:false}).limit(limit);
 if(error)throw new ApiError(503,'Unable to load recent invoices.');
 return (data||[]).map(row=>{
  const parsed=invoiceSchema.safeParse(row.invoice_data);
  const invoice=parsed.success?parsed.data:null;
  return {
   id:row.id as string,
   revision:row.revision as number,
   number:invoice?.invoice_number||'Invoice',
   client:invoice?.to.company_name||invoice?.to.name||'Unnamed client',
   updated_at:row.updated_at as string,
   totals:invoice?totals(invoice):null
  };
 });
}

export async function getOwnedInvoice(ownerHash:string,id:string){
 const {data,error}=await db().from('invoices').select('id,revision,invoice_data').eq('id',id).eq('owner_hash',ownerHash).maybeSingle();
 if(error)throw new ApiError(503,'Supabase is unavailable.');
 if(!data)throw new ApiError(404,'Invoice not found.');
 const parsed=invoiceSchema.safeParse(data.invoice_data);
 if(!parsed.success)throw new ApiError(500,'Saved invoice data is invalid.');
 return withTotals(data.id as string,data.revision as number,parsed.data);
}

export async function updateInvoiceManual(ownerHash:string,id:string,revision:number,invoice:Invoice){
 const valid=invoiceSchema.parse(invoice);
 // Touch totals on write so invalid money shapes fail closed before persist.
 totals(valid);
 const {data,error}=await db().from('invoices')
  .update({invoice_data:valid,revision:revision+1,updated_at:new Date().toISOString()})
  .eq('id',id).eq('owner_hash',ownerHash).eq('revision',revision)
  .select('revision').maybeSingle();
 if(error)throw new ApiError(503,'Unable to save invoice.');
 if(!data)throw new ApiError(409,'Invoice was updated elsewhere. Reload before saving.');
 return withTotals(id,data.revision as number,valid);
}

export async function updateInvoiceWithAi(ownerHash:string,id:string,revision:number,prompt:string,history:InvoiceConversationMessage[]=[]){
 const row=await getOwnedInvoice(ownerHash,id);
 if(row.revision!==revision)throw new ApiError(409,'Invoice changed elsewhere. Reload before saving.');
 const outcome=await aiInvoice(prompt,row.invoice,history);
 if(!outcome.changed)return {...row,assistant_message:outcome.reply,changed:false as const};
 const computed=totals(outcome.invoice);
 const {data,error}=await db().from('invoices')
  .update({invoice_data:outcome.invoice,revision:row.revision+1,updated_at:new Date().toISOString()})
  .eq('id',id).eq('owner_hash',ownerHash).eq('revision',row.revision)
  .select('revision').maybeSingle();
 if(error)throw new ApiError(503,'Unable to save invoice.');
 if(!data)throw new ApiError(409,'Invoice was updated elsewhere. Reload before saving.');
 return {id,revision:data.revision as number,invoice:outcome.invoice,totals:computed,assistant_message:outcome.reply,changed:true as const};
}
