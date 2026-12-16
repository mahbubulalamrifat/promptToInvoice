import assert from 'node:assert/strict';
import test from 'node:test';
import {ownerHashFromToken,parseBearerToken,safeEqualString} from '../lib/auth-token';

test('safeEqualString accepts equal secrets and rejects mismatches',()=>{
 assert.equal(safeEqualString('super-secret-token','super-secret-token'),true);
 assert.equal(safeEqualString('super-secret-token','super-secret-tokem'),false);
 assert.equal(safeEqualString('short','much-longer-value'),false);
});

test('parseBearerToken reads Authorization headers',()=>{
 assert.equal(parseBearerToken('Bearer abc123'),'abc123');
 assert.equal(parseBearerToken('bearer abc123'),'abc123');
 assert.equal(parseBearerToken('Basic abc123'),null);
 assert.equal(parseBearerToken(null),null);
});

test('ownerHashFromToken is stable and not the raw token',()=>{
 const hash=ownerHashFromToken('mcp-test-token');
 assert.equal(hash,ownerHashFromToken('mcp-test-token'));
 assert.notEqual(hash,'mcp-test-token');
 assert.equal(hash.length,64);
});
