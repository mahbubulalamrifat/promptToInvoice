import {NextRequest} from 'next/server';
import {z} from 'zod';
import {aiInvoice} from '@/lib/ai';
import {ApiError,applySession,db,ensureSession,jsonBody,noStore,rateLimit,requireSameOrigin,responseError,readSession} from '@/lib/server';
export const runtime='nodejs';
export const maxDuration=30;
export const dynamic='force-dynamic';
const bodySchema=z.strictObject({prompt:z.string().trim().min(12).max(900)});
export async function POST(req:NextRequest){
 try{
  requireSameOrigin(req);
  const parsed=bodySchema.safeParse(await jsonBody(req));
  if(!parsed.success)throw new ApiError(400,'Describe the invoice in 12–900 characters.');
  const session=ensureSession(req);
  await rateLimit(req,'ai',session.ownerHash);
  const invoice=await aiInvoice(parsed.data.prompt);
  const {data,error}=await db().from('invoices').insert({owner_hash:session.ownerHash,invoice_data:invoice}).select('id,revision').single();
  if(error||!data)throw new ApiError(503,'Unable to save invoice to Supabase.');
  const response=noStore({id:data.id,revision:data.revision,invoice},201);
  if(session.newSession)applySession(response,session.token);
  return response;
 }catch(error){return responseError(error);}
}
export async function GET(req:NextRequest){
 try{
  const session=readSession(req);
  if(!session)return noStore({invoices:[]});
  await rateLimit(req,'read');
  const {data,error}=await db().from('invoices').select('id,revision,invoice_data,updated_at').eq('owner_hash',session.ownerHash).order('updated_at',{ascending:false}).limit(15);
  if(error)throw new ApiError(503,'Unable to load recent invoices.');
  return noStore({invoices:(data||[]).map(row=>({id:row.id,revision:row.revision,number:row.invoice_data?.invoice_number||'Invoice',client:row.invoice_data?.to?.company_name||row.invoice_data?.to?.name||'Unnamed client',updated_at:row.updated_at}))});
 }catch(error){return responseError(error);}
}
