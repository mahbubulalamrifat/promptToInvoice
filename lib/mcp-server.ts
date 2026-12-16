import 'server-only';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';
import {createInvoiceFromPrompt,getOwnedInvoice,listInvoices,updateInvoiceManual,updateInvoiceWithAi} from '@/lib/invoice-service';
import {invoiceSchema} from '@/lib/invoice';
import {ApiError,rateLimitMcp} from '@/lib/server';

function textResult(data:unknown,isError=false){
 return {content:[{type:'text' as const,text:JSON.stringify(data,null,2)}],isError};
}

function mapError(error:unknown){
 if(error instanceof ApiError)return textResult({error:error.publicMessage,status:error.status},true);
 console.error('MCP tool failed:',error instanceof Error?error.message:'unknown');
 return textResult({error:'Unable to complete the MCP tool request.'},true);
}

/**
 * Build a fresh MCP server for one request (stateless Streamable HTTP) or one
 * stdio session. Tools operate on invoices owned by the hashed bearer token.
 */
export function createInvoiceMcpServer(ownerHash:string){
 const server=new McpServer({name:'prompt-to-invoice',version:'1.0.0'});

 server.registerTool('create_invoice_from_prompt',{
  title:'Create invoice from prompt',
  description:'Create a structured invoice from a plain-English prompt. Returns the saved invoice plus server-computed totals, or a clarifying needs_input message.',
  inputSchema:{
   prompt:z.string().trim().min(2).max(900).describe('Natural-language invoice description'),
   history:z.array(z.object({role:z.enum(['user','assistant']),text:z.string().trim().min(1).max(500)})).max(10).optional().describe('Optional prior conversation turns')
  }
 },async ({prompt,history})=>{
  try{
   await rateLimitMcp('ai',ownerHash);
   const result=await createInvoiceFromPrompt(ownerHash,prompt,history||[]);
   return textResult(result);
  }catch(error){return mapError(error);}
 });

 server.registerTool('list_invoices',{
  title:'List invoices',
  description:'List recent invoices for the authenticated MCP token workspace.',
  inputSchema:{
   limit:z.number().int().min(1).max(15).optional().describe('Max invoices to return (default 15)')
  }
 },async ({limit})=>{
  try{
   await rateLimitMcp('read',ownerHash);
   const invoices=await listInvoices(ownerHash,limit??15);
   return textResult({invoices});
  }catch(error){return mapError(error);}
 });

 server.registerTool('get_invoice',{
  title:'Get invoice',
  description:'Fetch one invoice by id, including server-computed totals.',
  inputSchema:{
   id:z.string().uuid().describe('Invoice UUID')
  }
 },async ({id})=>{
  try{
   await rateLimitMcp('read',ownerHash);
   const row=await getOwnedInvoice(ownerHash,id);
   return textResult(row);
  }catch(error){return mapError(error);}
 });

 server.registerTool('update_invoice',{
  title:'Update invoice',
  description:'Update an invoice with an AI prompt edit or a full manual invoice payload. Requires the current revision for optimistic concurrency.',
  inputSchema:{
   id:z.string().uuid().describe('Invoice UUID'),
   revision:z.number().int().min(1).describe('Current revision from get_invoice / create'),
   mode:z.enum(['ai','manual']).describe('ai = natural-language edit; manual = full invoice replace'),
   prompt:z.string().trim().min(3).max(900).optional().describe('Required when mode=ai'),
   invoice:invoiceSchema.optional().describe('Required when mode=manual'),
   history:z.array(z.object({role:z.enum(['user','assistant']),text:z.string().trim().min(1).max(500)})).max(10).optional()
  }
 },async (args)=>{
  try{
   if(args.mode==='ai'){
    if(!args.prompt)return textResult({error:'prompt is required when mode=ai'},true);
    await rateLimitMcp('ai',ownerHash);
    const row=await updateInvoiceWithAi(ownerHash,args.id,args.revision,args.prompt,args.history||[]);
    return textResult(row);
   }
   if(!args.invoice)return textResult({error:'invoice is required when mode=manual'},true);
   await rateLimitMcp('write',ownerHash);
   const row=await updateInvoiceManual(ownerHash,args.id,args.revision,args.invoice);
   return textResult({...row,changed:true});
  }catch(error){return mapError(error);}
 });

 return server;
}
