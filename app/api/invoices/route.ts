import {NextRequest} from 'next/server';
import {z} from 'zod';
import {createInvoiceFromPrompt,listInvoices} from '@/lib/invoice-service';
import {ApiError,applySession,ensureSession,jsonBody,noStore,rateLimit,requireSameOrigin,responseError,readSession} from '@/lib/server';
export const runtime='nodejs';
export const maxDuration=30;
export const dynamic='force-dynamic';
const historySchema=z.array(z.strictObject({role:z.enum(['user','assistant']),text:z.string().trim().min(1).max(500)})).max(10).default([]);
const bodySchema=z.strictObject({prompt:z.string().trim().min(2).max(900),history:historySchema});
export async function POST(req:NextRequest){
 try{
  requireSameOrigin(req);
  const parsed=bodySchema.safeParse(await jsonBody(req));
  if(!parsed.success)throw new ApiError(400,'Describe the invoice in 12–900 characters.');
  const session=ensureSession(req);
  await rateLimit(req,'ai',session.ownerHash);
  const result=await createInvoiceFromPrompt(session.ownerHash,parsed.data.prompt,parsed.data.history);
  if(result.needs_input){
   const response=noStore({needs_input:true,assistant_message:result.assistant_message});
   if(session.newSession)applySession(response,session.token);
   return response;
  }
  const response=noStore({id:result.id,revision:result.revision,invoice:result.invoice,totals:result.totals},201);
  if(session.newSession)applySession(response,session.token);
  return response;
 }catch(error){return responseError(error);}
}
export async function GET(req:NextRequest){
 try{
  const session=readSession(req);
  if(!session)return noStore({invoices:[]});
  await rateLimit(req,'read');
  const invoices=await listInvoices(session.ownerHash);
  return noStore({invoices});
 }catch(error){return responseError(error);}
}
