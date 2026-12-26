import assert from 'node:assert/strict';
import { resolvePostLoginTarget, signInPath } from './postLoginRedirect.ts';

const target = (from: string) => resolvePostLoginTarget(new URLSearchParams({ from }));

assert.equal(target('/posts/1?workspace=2&a=b#c'), '/posts/1?workspace=2&a=b#c');
assert.equal(resolvePostLoginTarget(new URLSearchParams()), '/dashboard');
// Browsers read all of these as another site
for (const from of ['//example.com', '/.//example.com', '/\\example.com', '/\t/example.com', '\\\\example.com', 'https://example.com', 'javascript:alert(1)', 'posts']) {
  assert.equal(target(from), '/dashboard', from);
}

assert.equal(signInPath('/posts/1', '?workspace=2'), '/signin?from=%2Fposts%2F1%3Fworkspace%3D2');
assert.equal(target(new URLSearchParams(signInPath('/posts/1', '?workspace=2').split('?')[1]).get('from')!), '/posts/1?workspace=2');
assert.equal(signInPath('/', ''), '/signin');

console.log('postLoginRedirect.spec: ok');
