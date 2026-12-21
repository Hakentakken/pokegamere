import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/hackUpload.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`;
const { saveHackListing } = await import(moduleUrl);

function clientFor(result) {
  return {
    from(table) {
      assert.equal(table, 'hacks');
      return {
        insert(payload) {
          assert.equal(payload.title, 'Upload check');
          return {
            abortSignal(signal) {
              assert(signal instanceof AbortSignal);
              assert.equal(signal.aborted, false);
              return this;
            },
            select(columns) {
              assert.equal(columns, 'id,created_at');
              return { maybeSingle: async () => result };
            },
          };
        },
      };
    },
  };
}

const payload = { title: 'Upload check' };
assert.deepEqual(await saveHackListing(clientFor({ data: { id: 'hack-id', created_at: '2026-01-01T00:00:00Z' }, error: null }), payload), {
  id: 'hack-id',
  created_at: '2026-01-01T00:00:00Z',
});
const denied = Object.assign(new Error('row-level security denied insert'), { code: '42501' });
await assert.rejects(saveHackListing(clientFor({ data: null, error: denied }), payload), error => error === denied);
await assert.rejects(saveHackListing(clientFor({ data: null, error: null }), payload), /did not confirm the created hack record/);
await assert.rejects(saveHackListing(clientFor({ data: { id: '' }, error: null }), payload), /did not confirm the created hack record/);
await assert.rejects(saveHackListing(clientFor({ data: { id: 'hack-id' }, error: null }), payload), /did not confirm the created hack timestamp/);

console.log('PASS: admin save only resolves with a confirmed inserted row ID; backend errors and empty responses stay failures.');
