import { z } from 'zod';
import Decimal from 'decimal.js';
export const CURRENCIES = ['USD','EUR','GBP','BDT','CAD','AUD'] as const;
const safeText=(max:number)=>z.string().trim().max(max);
const moneyAmount=z.number().finite().min(0).max(10_000_000);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v)=>!Number.isNaN(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v,'Invalid date');
export const itemSchema=z.strictObject({description:safeText(200).min(1),quantity:moneyAmount.max(1_000_000),unit:safeText(32),rate:moneyAmount});
export const partySchema=z.strictObject({company_name:safeText(120).default(''),name:safeText(120),email:z.union([z.literal(''),z.email().max(200)]),address:safeText(300)});
export const invoiceSchema=z.strictObject({
 invoice_number:safeText(40).min(1),issue_date:day,due_date:day.nullable(),
 currency:z.enum(CURRENCIES),from:partySchema,to:partySchema,
 items:z.array(itemSchema).min(1).max(12),tax_rate:moneyAmount.max(100),discount:moneyAmount.max(100),notes:safeText(600)
});
export type Invoice=z.infer<typeof invoiceSchema>;
export type InvoiceItem=z.infer<typeof itemSchema>;
export type InvoiceRow={id:string;revision:number;invoice:Invoice};
export const utcToday=()=>new Date().toISOString().slice(0,10);
export function plusDays(date:string,n:number){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function lineAmount(item:InvoiceItem){return new Decimal(item.quantity).times(item.rate).toDecimalPlaces(2).toNumber();}
export function totals(inv:Invoice){
 const subtotal=inv.items.reduce((sum,item)=>sum.plus(lineAmount(item)),new Decimal(0));
 const discount=subtotal.times(inv.discount).dividedBy(100).toDecimalPlaces(2);
 const taxable=subtotal.minus(discount);
 const tax=taxable.times(inv.tax_rate).dividedBy(100).toDecimalPlaces(2);
 return {subtotal:subtotal.toNumber(),discount:discount.toNumber(),tax:tax.toNumber(),total:taxable.plus(tax).toNumber()};
}
export function money(value:number,currency:string){
 return new Intl.NumberFormat('en-US',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
}
export function pdfMoney(value:number,currency:string){return `${currency} ${value.toFixed(2)}`;}
export function formatDate(date:string|null){if(!date)return 'Not set';return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});}
export const examples=[
 '10 hours of consulting for Acme Corp at $120/hour, due in 30 days',
 '3 days of design work for Lumen Studio at €450/day, net 14',
 'Website audit for Bright Labs, 5 hours at £95/hour, due in 7 days'
];
