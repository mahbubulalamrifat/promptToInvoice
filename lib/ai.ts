import 'server-only';
import {aiInvoice as aiInvoiceCore,type AiInvoiceOptions,type AiInvoiceOutcome,type InvoiceConversationMessage,AiProviderError,DEFAULT_OPENROUTER_MODEL} from '@/lib/ai-core';
import type {Invoice} from '@/lib/invoice';
import {ApiError} from '@/lib/server';

export {DEFAULT_OPENROUTER_MODEL};
export type {AiInvoiceOutcome,InvoiceConversationMessage,AiInvoiceOptions};

export async function aiInvoice(prompt:string,previous?:Invoice,history:readonly InvoiceConversationMessage[]=[],options:AiInvoiceOptions={}):Promise<AiInvoiceOutcome>{
 try{
  return await aiInvoiceCore(prompt,previous,history,options);
 }catch(error){
  if(error instanceof AiProviderError)throw new ApiError(error.status,error.message);
  throw error;
 }
}
