import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {ownerHashFromToken,parseBearerToken,safeEqualString} from '@/lib/auth-token';
import {createInvoiceMcpServer} from '@/lib/mcp-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;

const CORS_HEADERS:Record<string,string>={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS',
 'Access-Control-Allow-Headers':'Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Session-Id',
 'Access-Control-Expose-Headers':'Mcp-Session-Id'
};

function withCors(response:Response){
 const headers=new Headers(response.headers);
 for(const [key,value] of Object.entries(CORS_HEADERS))headers.set(key,value);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

function unauthorized(message:string){
 return withCors(new Response(JSON.stringify({error:message}),{
  status:401,
  headers:{'Content-Type':'application/json','Cache-Control':'no-store','WWW-Authenticate':'Bearer'}
 }));
}

function serviceUnavailable(message:string){
 return withCors(new Response(JSON.stringify({error:message}),{
  status:503,
  headers:{'Content-Type':'application/json','Cache-Control':'no-store'}
 }));
}

function authenticate(req:Request):{ownerHash:string}|Response{
 const expected=process.env.MCP_API_TOKEN;
 if(!expected||expected.includes('replace-me')||expected.length<16){
  return serviceUnavailable('MCP server is not configured. Set a strong MCP_API_TOKEN.');
 }
 const provided=parseBearerToken(req.headers.get('authorization'));
 if(!provided||!safeEqualString(provided,expected)){
  // Never log Authorization or token material.
  return unauthorized('Invalid or missing bearer token.');
 }
 return {ownerHash:ownerHashFromToken(provided)};
}

async function handleMcp(req:Request){
 const auth=authenticate(req);
 if(auth instanceof Response)return auth;
 const transport=new WebStandardStreamableHTTPServerTransport({
  sessionIdGenerator:undefined,
  enableJsonResponse:true
 });
 const server=createInvoiceMcpServer(auth.ownerHash);
 await server.connect(transport);
 const response=await transport.handleRequest(req);
 return withCors(response);
}

export async function GET(req:Request){return handleMcp(req);}
export async function POST(req:Request){return handleMcp(req);}
export async function DELETE(req:Request){return handleMcp(req);}
export async function OPTIONS(){return new Response(null,{status:204,headers:CORS_HEADERS});}
