import {NextRequest} from 'next/server';
import {z} from 'zod';
import {getOwnedInvoice,updateInvoiceManual,updateInvoiceWithAi} from '@/lib/invoice-service';
import {invoiceSchema} from '@/lib/invoice';
import {ApiError,idSchema,jsonBody,noStore,rateLimit,readSession,requireSameOrigin,responseError} from '@/lib/server';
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
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;if(!idSchema.safeParse(id).success)throw new ApiError(404,'Invoice not found.');
  const session=readSession(req);
  if(!session)throw new ApiError(404,'Invoice not found in this browser session.');
  await rateLimit(req,'read');
  const row=await getOwnedInvoice(session.ownerHash,id);
  return noStore(row);
 }catch(error){return responseError(error);}
}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  requireSameOrigin(req);
  const {id}=await params;if(!idSchema.safeParse(id).success)throw new ApiError(404,'Invoice not found.');
  const parsed=bodySchema.safeParse(await jsonBody(req));
  if(!parsed.success)throw new ApiError(400,'Invalid invoice edit request.');
  const session=readSession(req);
  if(!session)throw new ApiError(404,'Invoice not found in this browser session.');
  const request=parsed.data;
  await rateLimit(req,request.mode==='ai'?'ai':'write',session.ownerHash);
  if(request.mode==='manual'){
   const row=await updateInvoiceManual(session.ownerHash,id,request.revision,request.invoice);
   return noStore({...row,changed:true});
  }
  const row=await updateInvoiceWithAi(session.ownerHash,id,request.revision,request.prompt,request.history);
  return noStore(row);
 }catch(error){return responseError(error);}
}
