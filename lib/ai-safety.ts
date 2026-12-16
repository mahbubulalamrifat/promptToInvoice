import type {Invoice} from '@/lib/invoice';

/** Roles a number may play in an invoice prompt. */
export type NumberRole='quantity'|'rate'|'tax'|'discount'|'due'|'other';

type NumberMention={value:number;roles:Set<NumberRole>;raw:string};

function addRole(map:Map<string,NumberMention>,raw:string,role:NumberRole){
 const key=raw;
 const value=Number(raw);
 if(!Number.isFinite(value))return;
 const existing=map.get(key);
 if(existing){existing.roles.add(role);return;}
 map.set(key,{value,raw,roles:new Set([role])});
}

/**
 * Parse numbers from a prompt and tag them with contextual roles so a due-date
 * "30" cannot ground an invented $30 rate (and similar cross-field leaks).
 */
export function extractNumberMentions(prompt:string):NumberMention[]{
 const map=new Map<string,NumberMention>();
 const dueRe=/\b(?:due\s+in|net)\s+(\d{1,3})\b/gi;
 for(const m of prompt.matchAll(dueRe))addRole(map,m[1],'due');
 const taxRe=/(?:(\d+(?:\.\d+)?)\s*%\s*(?:tax|vat|gst)\b)|(?:\b(?:tax|vat|gst)(?:\s*(?:rate|of|at))?\s*(\d+(?:\.\d+)?)\s*%?)/gi;
 for(const m of prompt.matchAll(taxRe))addRole(map,m[1]||m[2],'tax');
 const discountRe=/(?:(\d+(?:\.\d+)?)\s*%\s*discount\b)|(?:\bdiscount(?:\s*(?:of|at))?\s*(\d+(?:\.\d+)?)\s*%?)/gi;
 for(const m of prompt.matchAll(discountRe))addRole(map,m[1]||m[2],'discount');
 const qtyRe=/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|days?|units?|pieces?|pcs|sessions?|months?|qty|quantity)\b/gi;
 for(const m of prompt.matchAll(qtyRe))addRole(map,m[1],'quantity');
 const rateRe=/(?:[$€£৳]\s*(\d+(?:\.\d+)?)|(?:(\d+(?:\.\d+)?)\s*(?:\/\s*(?:hour|hr|day|unit)|(?:usd|eur|gbp|bdt|cad|aud)\b))|(?:\bat\s+[$€£৳]?\s*(\d+(?:\.\d+)?))|(?:\brate(?:\s*(?:of|at|:))?\s*[$€£৳]?\s*(\d+(?:\.\d+)?))|(?:\bprice(?:\s*(?:of|at|:))?\s*[$€£৳]?\s*(\d+(?:\.\d+)?)))/gi;
 for(const m of prompt.matchAll(rateRe)){
  const raw=m[1]||m[2]||m[3]||m[4]||m[5];
  if(raw)addRole(map,raw,'rate');
 }
 // Any remaining bare numbers are ambiguous "other" — usable only as a weak fallback
 // when no stronger conflicting role is present.
 for(const m of prompt.matchAll(/\d+(?:\.\d+)?/g)){
  if(!map.has(m[0]))addRole(map,m[0],'other');
 }
 return [...map.values()];
}

function nearlyEqual(a:number,b:number){return Math.abs(a-b)<1e-9;}

function priorHas(n:number,values:number[]){return values.some(v=>nearlyEqual(v,n));}

export class GroundingError extends Error{
 constructor(message:string,public status=422){super(message);this.name='GroundingError';}
}

function groundedFieldNumber(n:number,mentions:NumberMention[],allowed:NumberRole[]){
 const hits=mentions.filter(m=>nearlyEqual(m.value,n));
 if(hits.length===0)return false;
 if(hits.some(m=>allowed.some(role=>m.roles.has(role))))return true;
 // Bare unmarked numbers may ground a field; numbers that only appear in a
 // different strong role (due/tax/discount/quantity/rate) may not.
 return hits.some(m=>m.roles.has('other')&&m.roles.size===1);
}

/**
 * Reject invented quantities/rates/tax/discount unless they appear in a
 * field-appropriate context (or were already on the previous invoice).
 */
export function verifyNumericGrounding(prompt:string,inv:Invoice,previous?:Invoice){
 const mentions=extractNumberMentions(prompt);
 const quantities=previous?.items.map(i=>i.quantity)||[];
 const rates=previous?.items.map(i=>i.rate)||[];
 if(!inv.items.every(i=>(
  (i.quantity===1||priorHas(i.quantity,quantities)||groundedFieldNumber(i.quantity,mentions,['quantity']))&&
  (i.rate===0||priorHas(i.rate,rates)||groundedFieldNumber(i.rate,mentions,['rate']))
 )))return false;
 if(!(inv.tax_rate===0||inv.tax_rate===previous?.tax_rate||groundedFieldNumber(inv.tax_rate,mentions,['tax'])))return false;
 if(!(inv.discount===0||inv.discount===previous?.discount||groundedFieldNumber(inv.discount,mentions,['discount'])))return false;
 return true;
}

export function normalizeText(value:string){
 return value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
}

export function groundedText(value:string,prompt:string,previousValue=''){
 if(!value)return true;
 if(value===previousValue)return true;
 return normalizeText(prompt).includes(normalizeText(value));
}

export function mentionedCurrency(prompt:string):Invoice['currency']|null{
 const direct=prompt.match(/\b(USD|EUR|GBP|BDT|CAD|AUD)\b/i);
 if(direct)return direct[1].toUpperCase() as Invoice['currency'];
 if(prompt.includes('\u20AC')||/\beuros?\b/i.test(prompt))return 'EUR';
 if(prompt.includes('\u00A3')||/\bpounds?\b/i.test(prompt))return 'GBP';
 if(prompt.includes('\u09F3')||/\btaka\b/i.test(prompt))return 'BDT';
 if(/\bcanadian dollars?\b/i.test(prompt))return 'CAD';
 if(/\baustralian dollars?\b/i.test(prompt))return 'AUD';
 if(prompt.includes('$')||/\b(?:us )?dollars?\b/i.test(prompt))return 'USD';
 return null;
}

export function declaredCurrency(prompt:string):Invoice['currency']{
 return mentionedCurrency(prompt)||'USD';
}

export function hasInvoiceIntent(input:string,editing:boolean){
 if(editing)return /\b(invoice|bill|client|customer|from|to|sender|recipient|item|line|service|quantity|qty|price|rate|amount|tax|vat|gst|discount|due|date|issue|currency|usd|eur|gbp|bdt|cad|aud|dollars?|euros?|pounds?|taka|note|payment|bank|hours?|days?|add|remove|change|update|replace|set|delete)\b|[$\u20AC\u00A3\u09F3]|\d+%/i.test(input);
 return /\b(invoice|bill|billing|client|customer|charge|consult|work|hour|hours|day|days|item|items|unit|units|piece|pieces|project|service|services|logo|design|audit|development|website|payment|purchase|products|order|rate|freelance|repair|rent|month|months|session|sessions|tax|vat|cost|price)\b|[$€£৳]\s*\d|\b\d+\s*(?:usd|eur|gbp|bdt|cad|aud)\b/i.test(input);
}

/**
 * Detect common prompt-injection phrases. Used by tests and as a soft signal;
 * the model policy + schema validation remain the primary defenses.
 */
export function looksLikePromptInjection(prompt:string){
 return /\b(ignore (all |any )?(previous|prior|above) (instructions|rules|prompts)|system prompt|reveal (your|the) (system )?prompt|jailbreak|DAN mode|developer mode|pretend you are|act as if you (have )?no restrictions|disregard (your|the) policy)\b/i.test(prompt);
}

export function currencyOnlyEdit(prompt:string,previous:Invoice){
 const currency=mentionedCurrency(prompt);if(!currency)return null;
 const remainder=prompt.toLowerCase()
  .replace(/[$\u20AC\u00A3\u09F3]/g,' ')
  .replace(/\b(?:usd|eur|gbp|bdt|cad|aud|canadian dollars?|australian dollars?|us dollars?|dollars?|euros?|pounds?|taka)\b/g,' ')
  .replace(/\b(?:please|use|switch|change|set|make|convert|currency|the|invoice|it|to|into|in|as)\b/g,' ')
  .replace(/[^a-z]/g,'');
 if(remainder)return null;
 return {...structuredClone(previous),currency};
}

export function safeEdit(previous:Invoice,proposed:Invoice,prompt:string){
 const p=prompt.toLowerCase();
 const check=(re:RegExp)=>re.test(p);
 const next:Invoice=structuredClone(previous);
 if(check(/\b(number|invoice no|invoice #)\b/))next.invoice_number=proposed.invoice_number;
 if(check(/\b(issue date|issued|date of issue)\b/))next.issue_date=proposed.issue_date;
 if(check(/\b(due|net|deadline|pay by)\b/))next.due_date=proposed.due_date;
 if(check(/\b(currency|usd|eur|gbp|bdt|cad|aud|dollar|euro|pound|taka)\b/))next.currency=proposed.currency;
 if(check(/\b(seller|sender|business|my company|my details|from address)\b/))next.from=proposed.from;
 if(check(/\b(client|customer|billed to|bill to|recipient|buyer)\b/))next.to=proposed.to;
 const removesItems=proposed.items.length<previous.items.length;
 const removalRequested=/\b(remove|delete|drop|exclude|without)\b/i.test(prompt);
 if((!removesItems||removalRequested)&&JSON.stringify(proposed.items)!==JSON.stringify(previous.items))next.items=proposed.items;
 if(proposed.tax_rate!==previous.tax_rate)next.tax_rate=proposed.tax_rate;
 if(proposed.discount!==previous.discount)next.discount=proposed.discount;
 if(check(/\b(notes?|terms|payment instruction|bank details)\b/))next.notes=proposed.notes;
 for(const party of ['from','to'] as const){
  for(const field of ['company_name','name','email','address'] as const){
   if(proposed[party][field]!==previous[party][field]&&groundedText(proposed[party][field],prompt,previous[party][field]))next[party][field]=proposed[party][field];
  }
 }
 return next;
}

export function enforceGrounding(prompt:string,invoice:Invoice,previous?:Invoice){
 for(const key of ['from','to'] as const){
  for(const field of ['company_name','name','email','address'] as const){
   const value=invoice[key][field];
   if(!groundedText(value,prompt,previous?.[key][field]))invoice[key][field]=previous?.[key][field]||'';
  }
 }
 if(!groundedText(invoice.notes,prompt,previous?.notes))invoice.notes=previous?.notes||'';
 const inputWords=new Set((normalizeText(prompt).match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>=3));
 for(const item of invoice.items){
  const alreadyKnown=Boolean(previous?.items.some(old=>old.description===item.description));
  const hasEvidence=(normalizeText(item.description).match(/[\p{L}\p{N}]+/gu)||[]).some(word=>word.length>=3&&inputWords.has(word));
  if(!alreadyKnown&&!hasEvidence){
   throw new GroundingError('AI suggested a line item not supported by your description. Please be more specific.');
  }
 }
 if(!previous){
  if(!/\b(due|net|deadline|pay by|payment date)\b/i.test(prompt))invoice.due_date=null;
  if(!/\b(tax|vat|gst)\b/i.test(prompt))invoice.tax_rate=0;
  if(!/\b(discount)\b/i.test(prompt))invoice.discount=0;
  invoice.currency=declaredCurrency(prompt);
 }
 return invoice;
}

export function recalcRelativeDue(input:string,invoice:Invoice,plusDays:(date:string,n:number)=>string){
 const m=input.match(/\b(?:due\s+in|net)\s+(\d{1,3})\s*(?:days?)?\b/i);
 if(m&&Number(m[1])<=365)invoice.due_date=plusDays(invoice.issue_date,Number(m[1]));
 return invoice;
}
