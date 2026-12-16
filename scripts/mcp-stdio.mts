#!/usr/bin/env npx tsx
/**
 * Optional local stdio transport for MCP clients that spawn a process
 * (Claude Desktop / Claude Code). Requires the same env vars as the app,
 * including MCP_API_TOKEN, Supabase, and OpenRouter credentials.
 *
 * Usage: npm run mcp:stdio
 */
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {ownerHashFromToken} from '../lib/auth-token';
import {createInvoiceMcpServer} from '../lib/mcp-server';

async function main(){
 const token=process.env.MCP_API_TOKEN;
 if(!token||token.includes('replace-me')||token.length<16){
  console.error('Set MCP_API_TOKEN to a strong secret (16+ chars) before starting MCP stdio.');
  process.exit(1);
 }
 const server=createInvoiceMcpServer(ownerHashFromToken(token));
 const transport=new StdioServerTransport();
 await server.connect(transport);
}

main().catch((error)=>{
 console.error(error instanceof Error?error.message:'MCP stdio failed');
 process.exit(1);
});
