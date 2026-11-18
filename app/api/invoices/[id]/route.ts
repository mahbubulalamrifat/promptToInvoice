import {NextRequest} from 'next/server';
import {z} from 'zod';
import {aiInvoice} from '@/lib/ai';
import {invoiceSchema,type Invoice} from '@/lib/invoice';
import {ApiError,db,idSchema,jsonBody,noStore,rateLimit,readSession,requireSameOrigin,responseError} from '@/lib/server';
export const runtime='nodejs';
export const maxDuration=30;
export const dynamic='force-dynamic';
const bodySchema=z.discriminatedUnion('mode',[
 z.strictObject({mode:z.literal('manual'),revision:z.number().int().min(1),invoice:invoiceSchema}),
 z.strictObject({
  mode:z.literal('ai'),revision:z.number().int().min(1),prompt:z.string().trim().min(3).max(900),
  history:z.array(z.strictObject({role:z.enum(['user','assistant']),text:z.string().trim().min(1).max(500)})).max(10).default([])
 })
]);
async function ownedInvoice(req:NextRequest,id:string){
 const session=readSession(req);
 if(!session)throw new ApiError(404,'Invoice not found in this browser session.');
 const {data,error}=await db().from('invoices').select('id,revision,invoice_data').eq('id',id).eq('owner_hash',session.ownerHash).maybeSingle();
 if(error)throw new ApiError(503,'Supabase is unavailable.');
 if(!data)throw new ApiError(404,'Invoice not found in this browser session.');
 const parsed=invoiceSchema.safeParse(data.invoice_data);
 if(!parsed.success)throw new ApiError(500,'Saved invoice data is invalid.');
 return {revision:data.revision as number,invoice:parsed.data,ownerHash:session.ownerHash};
}
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;if(!idSchema.safeParse(id).success)throw new ApiError(404,'Invoice not found.');
  await rateLimit(req,'read');const row=await ownedInvoice(req,id);
  return noStore({id,revision:row.revision,invoice:row.invoice});
 }catch(error){return responseError(error);}
}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  requireSameOrigin(req);
  const {id}=await params;if(!idSchema.safeParse(id).success)throw new ApiError(404,'Invoice not found.');
  const parsed=bodySchema.safeParse(await jsonBody(req));
  if(!parsed.success)throw new ApiError(400,'Invalid invoice edit request.');
  const request=parsed.data;
  const row=await ownedInvoice(req,id);
  if(row.revision!==request.revision)throw new ApiError(409,'Invoice changed in another tab. Reload before saving.');
  await rateLimit(req,request.mode==='ai'?'ai':'write',row.ownerHash);
  let invoice:Invoice;
  let assistantMessage:string|undefined;
  if(request.mode==='manual')invoice=request.invoice;
  else {
   const outcome=await aiInvoice(request.prompt,row.invoice,request.history);
   if(!outcome.changed)return noStore({id,revision:row.revision,invoice:row.invoice,assistant_message:outcome.reply,changed:false});
   invoice=outcome.invoice;assistantMessage=outcome.reply;
  }
  const {data,error}=await db().from('invoices')
   .update({invoice_data:invoice,revision:row.revision+1,updated_at:new Date().toISOString()})
   .eq('id',id).eq('owner_hash',row.ownerHash).eq('revision',row.revision)
   .select('revision').maybeSingle();
  if(error)throw new ApiError(503,'Unable to save invoice.');
  if(!data)throw new ApiError(409,'Invoice was updated in another tab. Reload before saving.');
  return noStore({id,revision:data.revision,invoice,assistant_message:assistantMessage,changed:true});
 }catch(error){return responseError(error);}
}
