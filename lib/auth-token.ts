import {createHash,timingSafeEqual} from 'node:crypto';

/**
 * Constant-time string comparison. Different lengths still run a full digest
 * compare so length alone is not a cheap oracle.
 */
export function safeEqualString(a:string,b:string):boolean{
 const digestA=createHash('sha256').update(a).digest();
 const digestB=createHash('sha256').update(b).digest();
 const digestsEqual=timingSafeEqual(digestA,digestB);
 return digestsEqual && a.length===b.length;
}

/** Stable owner key derived from a bearer token (never log the raw token). */
export function ownerHashFromToken(token:string):string{
 return createHash('sha256').update(`pti-mcp:${token}`).digest('hex');
}

export function parseBearerToken(authorization:string|null):string|null{
 if(!authorization)return null;
 const match=/^Bearer\s+(.+)$/i.exec(authorization.trim());
 if(!match)return null;
 const token=match[1].trim();
 return token.length>0?token:null;
}
