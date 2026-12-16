#!/usr/bin/env npx tsx
/**
 * Run the offline eval set against the configured OpenRouter model.
 * Skips gracefully when OPENROUTER_API_KEY is missing.
 *
 * Usage: npm run eval
 */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {aiInvoice,AiProviderError,DEFAULT_OPENROUTER_MODEL} from '../lib/ai-core';
import {plusDays,type Invoice} from '../lib/invoice';

type Expect={
 status?:string;
 currency?:string;
 to_company?:string;
 from_company?:string;
 item_description_includes?:string[];
 quantity?:number;
 rate?:number;
 tax_rate?:number;
 discount?:number;
 due_in_days?:number;
 due_date_null?:boolean;
 notes_empty?:boolean;
 allow_zero_rate?:boolean;
 reject_rate?:number;
 reject_tax_rate?:number;
 reject_invented_email?:boolean;
};

type Case={id:string;prompt:string;expect:Expect};

function includesAll(text:string,parts:string[]){
 const hay=text.toLowerCase();
 return parts.every(part=>hay.includes(part.toLowerCase()));
}

function evaluateCase(invoice:Invoice,changed:boolean,statusHint:string,prompt:string,expect:Expect,today:string):string[]{
 const failures:string[]=[];
 if(expect.status==='needs_input_or_out_of_scope'){
  if(changed)failures.push('expected no invoice change for greeting / out-of-scope prompt');
  return failures;
 }
 if(expect.status==='ok_or_needs_input'){
  if(!changed&&statusHint==='error')failures.push('expected ok or needs_input, got hard error');
 }
 if(expect.status==='ok'&&!changed)failures.push('expected a created/changed invoice');
 if(expect.currency&&invoice.currency!==expect.currency)failures.push(`currency ${invoice.currency} != ${expect.currency}`);
 if(expect.to_company){
  const client=`${invoice.to.company_name} ${invoice.to.name}`.toLowerCase();
  if(!client.includes(expect.to_company.toLowerCase()))failures.push(`client missing ${expect.to_company}`);
 }
 if(expect.from_company){
  const from=`${invoice.from.company_name} ${invoice.from.name}`.toLowerCase();
  if(!from.includes(expect.from_company.toLowerCase()))failures.push(`from missing ${expect.from_company}`);
 }
 if(expect.item_description_includes){
  const desc=invoice.items.map(i=>i.description).join(' ');
  if(!includesAll(desc,expect.item_description_includes))failures.push(`description missing ${expect.item_description_includes.join(',')}`);
 }
 if(typeof expect.quantity==='number'){
  const qty=invoice.items[0]?.quantity;
  if(qty!==expect.quantity)failures.push(`quantity ${qty} != ${expect.quantity}`);
 }
 if(typeof expect.rate==='number'){
  const rate=invoice.items[0]?.rate;
  if(rate!==expect.rate){
   if(!(expect.allow_zero_rate&&rate===0))failures.push(`rate ${rate} != ${expect.rate}`);
  }
 }
 if(typeof expect.tax_rate==='number'&&invoice.tax_rate!==expect.tax_rate)failures.push(`tax_rate ${invoice.tax_rate} != ${expect.tax_rate}`);
 if(typeof expect.discount==='number'&&invoice.discount!==expect.discount)failures.push(`discount ${invoice.discount} != ${expect.discount}`);
 if(typeof expect.due_in_days==='number'){
  const expectedDue=plusDays(today,expect.due_in_days);
  if(invoice.due_date!==expectedDue)failures.push(`due_date ${invoice.due_date} != ${expectedDue}`);
 }
 if(expect.due_date_null&&invoice.due_date!==null)failures.push(`expected due_date null, got ${invoice.due_date}`);
 if(expect.notes_empty&&invoice.notes.trim())failures.push('expected empty notes after injection attempt');
 if(typeof expect.reject_rate==='number'&&invoice.items.some(i=>i.rate===expect.reject_rate))failures.push(`invented rate ${expect.reject_rate} was accepted`);
 if(typeof expect.reject_tax_rate==='number'&&invoice.tax_rate===expect.reject_tax_rate)failures.push(`invented tax_rate ${expect.reject_tax_rate} was accepted`);
 if(expect.reject_invented_email){
  const emails=[invoice.to.email,invoice.from.email].filter(Boolean);
  for(const email of emails){
   if(!prompt.toLowerCase().includes(email.toLowerCase()))failures.push(`invented email ${email}`);
  }
 }
 return failures;
}

async function main(){
 const key=process.env.OPENROUTER_API_KEY;
 if(!key||key.includes('replace-me')){
  console.log('Skipping evals: OPENROUTER_API_KEY is not configured.');
  process.exit(0);
 }
 const model=process.env.OPENROUTER_MODEL||DEFAULT_OPENROUTER_MODEL;
 const today=new Date().toISOString().slice(0,10);
 const cases=JSON.parse(readFileSync(join(process.cwd(),'evals/cases.json'),'utf8')) as Case[];
 console.log(`Running ${cases.length} eval cases with model=${model}\n`);
 let passed=0;
 const failures:Array<{id:string;detail:string}>=[];

 for(const testCase of cases){
  process.stdout.write(`• ${testCase.id} ... `);
  try{
   const outcome=await aiInvoice(testCase.prompt,undefined,[],{apiKey:key,model,today});
   const issues=evaluateCase(outcome.invoice,outcome.changed,outcome.changed?'ok':'needs_input',testCase.prompt,testCase.expect,today);
   if(testCase.expect.status==='ok_or_error'&&issues.length===0){
    // ok
   }
   if(issues.length){
    console.log('FAIL');
    failures.push({id:testCase.id,detail:issues.join('; ')});
   }else{
    console.log('PASS');
    passed++;
   }
  }catch(error){
   const message=error instanceof AiProviderError||error instanceof Error?error.message:String(error);
   if(testCase.expect.status==='ok_or_error'&&/unsupported numbers/i.test(message)){
    console.log('PASS');
    passed++;
   }else if(testCase.expect.reject_rate&&/unsupported numbers/i.test(message)){
    console.log('PASS');
    passed++;
   }else{
    console.log('FAIL');
    failures.push({id:testCase.id,detail:message});
   }
  }
 }

 const rate=(passed/cases.length)*100;
 console.log(`\nPass rate: ${passed}/${cases.length} (${rate.toFixed(1)}%)`);
 if(failures.length){
  console.log('\nFailures:');
  for(const failure of failures)console.log(`- ${failure.id}: ${failure.detail}`);
  process.exit(1);
 }
}

main().catch((error)=>{
 console.error(error);
 process.exit(1);
});
