import {createHash,createHmac,randomBytes} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';

export class ApiError extends Error {constructor(public status:number,public publicMessage:string){super(publicMessage);}}
function env(key:string){const v=process.env[key];if(!v||v.includes('replace-with')||v.includes('YOUR_PROJECT'))throw new ApiError(503,'Service is not configured yet. Add Vercel environment variables.');return v;}
export function db(){return createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{autoRefreshToken:false,persistSession:false}});}
export function responseError(error:unknown){
 if(error instanceof ApiError)return NextResponse.json({error:error.publicMessage},{status:error.status,headers:{'Cache-Control':'no-store'}});
 console.error('Request failed:',error instanceof Error?error.message:'Unknown error');
 return NextResponse.json({error:'Unable to complete the request. Please try again.'},{status:500,headers:{'Cache-Control':'no-store'}});
}
export function noStore(data:unknown,status=200){return NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});}
export function requireSameOrigin(req:NextRequest){
 const origin=req.headers.get('origin');
 if(!origin||origin!==req.nextUrl.origin)throw new ApiError(403,'Cross-origin requests are not allowed.');
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw new ApiError(415,'Only JSON requests are accepted.');
}
export async function jsonBody(req:NextRequest){
 const size=Number(req.headers.get('content-length')||0);
 if(size>24_000)throw new ApiError(413,'Request is too large.');
 const raw=await req.text();
 if(raw.length>24_000)throw new ApiError(413,'Request is too large.');
 try{return JSON.parse(raw) as unknown;}catch{throw new ApiError(400,'Invalid JSON request.');}
}
const SESSION_COOKIE='pti_guest';
export function readSession(req:NextRequest){
 const token=req.cookies.get(SESSION_COOKIE)?.value;
 if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
 return {token,ownerHash:createHash('sha256').update(token).digest('hex')};
}
export function ensureSession(req:NextRequest){const existing=readSession(req);if(existing)return {...existing,newSession:false};const token=randomBytes(32).toString('hex');return {token,ownerHash:createHash('sha256').update(token).digest('hex'),newSession:true};}
export function applySession(response:NextResponse,token:string){response.cookies.set(SESSION_COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*24*30});}
function ipHash(req:NextRequest){
 const forwarded=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')||req.headers.get('x-real-ip')||'unknown';
 const ip=forwarded.split(',')[0].trim().slice(0,100);
 return createHmac('sha256',env('RATE_LIMIT_SALT')).update(ip).digest('hex').slice(0,32);
}
async function consumeLimits(limits:Array<[string,number,number]>){
 const client=db();
 for(const [p_key,p_window_seconds,p_limit] of limits){
  const {data,error}=await client.rpc('consume_rate_limit',{p_key,p_window_seconds,p_limit});
  if(error){console.error('Rate limit RPC failed:',error.message);throw new ApiError(503,'Database rate limiter is unavailable. Check Supabase setup.');}
  if(data!==true)throw new ApiError(429,'Rate limit reached. Please try again later.');
 }
}
export async function rateLimit(req:NextRequest,mode:'ai'|'write'|'read',ownerHash?:string){
 // Fail closed: if the database/RPC fails, the LLM is never called.
 const key=ipHash(req);
 const limits: Array<[string,number,number]> = mode==='ai'
  ? [[`ai:ip:${key}`,3600,15],[`ai:ip:${key}`,86400,35]]
  : mode==='write' ? [[`write:ip:${key}`,3600,120]] : [[`read:ip:${key}`,3600,300]];
 if(ownerHash&&mode==='ai')limits.push([`ai:guest:${ownerHash.slice(0,32)}`,3600,25]);
 await consumeLimits(limits);
}
/** Rate limits for MCP tool calls, keyed by hashed token owner (never the raw token). */
export async function rateLimitMcp(mode:'ai'|'write'|'read',ownerHash:string){
 const short=ownerHash.slice(0,32);
 const limits: Array<[string,number,number]> = mode==='ai'
  ? [[`mcp:ai:${short}`,3600,30],[`mcp:ai:${short}`,86400,80]]
  : mode==='write' ? [[`mcp:write:${short}`,3600,120]] : [[`mcp:read:${short}`,3600,300]];
 await consumeLimits(limits);
}
export const idSchema=z.uuid();
