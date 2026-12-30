import assert from 'node:assert/strict';
import { describeCliError } from './lib/cli-error.mjs';

const failure = {
  stdout: JSON.stringify({ _tag: 'Error', error: { code: 'Forbidden', message: 'Token has expired', hint: 'Replace the CI token' } }),
  stderr: 'Target: project example\n',
  code: 1,
};
assert.match(describeCliError(failure), /Forbidden\nToken has expired\nReplace the CI token/);
assert.match(describeCliError(failure), /Exit code: 1/);
assert.match(describeCliError({ ...failure, stdout: `progress\n${failure.stdout}` }), /Token has expired/);
assert.match(describeCliError(new Error('Invalid catalogue shape')), /Invalid catalogue shape/);
assert.match(describeCliError({ killed: true, stderr: '' }), /timed out/);
assert.doesNotMatch(describeCliError({ stdout: '{"rows":[{"private":"query-result"}]}', code: 1 }), /query-result/);
process.env.TEST_CLI_SECRET = 'test-sensitive-value';
try {
  const text = describeCliError({ stdout: JSON.stringify({ error: { message: 'test-sensitive-value sbp_exampleToken' } }) });
  assert.doesNotMatch(text, /test-sensitive-value|sbp_exampleToken/);
} finally { delete process.env.TEST_CLI_SECRET; }
console.log('PASS: CLI JSON errors are visible, query results are omitted, and credentials are redacted.');
