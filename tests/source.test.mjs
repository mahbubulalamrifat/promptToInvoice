import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const root=process.cwd();
const src=(f)=>readFileSync(join(root,f),'utf8');
test('model defaults to openrouter/free and structured output',()=>{
 const ai=src('lib/ai.ts');
 assert.match(ai,/\|\|'openrouter\/free'/);
 assert.match(ai,/json_schema/);
 assert.match(ai,/require_parameters:true/);
 assert.match(ai,/verifyNumericGrounding/);
 assert.match(ai,/enforceGrounding/);
});
test('Supabase is server-only and uses RLS + atomic rate limiter',()=>{
 const sql=src('supabase/schema.sql');
 assert.match(sql,/enable row level security/);
 assert.match(sql,/consume_rate_limit/);
 assert.match(sql,/on conflict/);
 assert.match(src('lib/server.ts'),/SUPABASE_SERVICE_ROLE_KEY/);
 for(const f of ['components/invoice-app.tsx','app/page.tsx'])assert.doesNotMatch(src(f),/SUPABASE_SERVICE_ROLE_KEY|OPENROUTER_API_KEY/);
});
test('invoice PDF and editor are present',()=>{
 for(const f of ['components/pdf-document.tsx','components/invoice-preview.tsx','components/invoice-editor.tsx','app/api/invoices/route.ts','app/api/invoices/[id]/route.ts','public/reference-original.html'])assert.ok(existsSync(join(root,f)),f);
 assert.match(src('components/invoice-app.tsx'),/\.toBlob\(\)/);
 assert.match(src('lib/invoice.ts'),/Decimal/);
});
