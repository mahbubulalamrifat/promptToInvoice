import assert from 'node:assert/strict';
import test from 'node:test';
import {invoiceSchema,itemSchema,lineAmount,partySchema,totals,type Invoice} from '../lib/invoice';

const baseInvoice=():Invoice=>({
 invoice_number:'INV-2026-TEST',
 issue_date:'2026-03-15',
 due_date:'2026-04-14',
 currency:'USD',
 from:{company_name:'Studio',name:'Alex',email:'alex@example.com',address:'1 Main St'},
 to:{company_name:'Acme Corp',name:'',email:'',address:''},
 items:[{description:'Consulting',quantity:10,unit:'hours',rate:120}],
 tax_rate:10,
 discount:5,
 notes:''
});

test('invoiceSchema accepts a well-formed invoice',()=>{
 const parsed=invoiceSchema.parse(baseInvoice());
 assert.equal(parsed.currency,'USD');
 assert.equal(parsed.items.length,1);
});

test('invoiceSchema rejects invalid email and negative money',()=>{
 assert.equal(partySchema.safeParse({company_name:'',name:'A',email:'not-an-email',address:''}).success,false);
 assert.equal(itemSchema.safeParse({description:'Work',quantity:1,unit:'h',rate:-5}).success,false);
 assert.equal(invoiceSchema.safeParse({...baseInvoice(),tax_rate:150}).success,false);
});

test('invoiceSchema rejects unknown keys (strict)',()=>{
 assert.equal(invoiceSchema.safeParse({...baseInvoice(),extra:'nope'}).success,false);
});

test('totals math: subtotal, discount, tax, total',()=>{
 // 10 * 120 = 1200; 5% discount = 60; taxable = 1140; 10% tax = 114; total = 1254
 const t=totals(baseInvoice());
 assert.equal(t.subtotal,1200);
 assert.equal(t.discount,60);
 assert.equal(t.tax,114);
 assert.equal(t.total,1254);
});

test('lineAmount and zero-tax totals',()=>{
 assert.equal(lineAmount({description:'Logo',quantity:2,unit:'pcs',rate:50}),100);
 const t=totals({...baseInvoice(),tax_rate:0,discount:0,items:[{description:'Logo',quantity:2,unit:'pcs',rate:50}]});
 assert.equal(t.subtotal,100);
 assert.equal(t.tax,0);
 assert.equal(t.total,100);
});

test('totals keep two-decimal money precision',()=>{
 const t=totals({
  ...baseInvoice(),
  discount:0,
  tax_rate:7.5,
  items:[{description:'Odd',quantity:3,unit:'h',rate:33.33}]
 });
 assert.equal(t.subtotal,99.99);
 assert.equal(t.tax,7.5);
 assert.equal(t.total,107.49);
});
