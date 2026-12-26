import assert from 'node:assert/strict';
import { rateLimit } from './rateLimit';

let now = 0;
const limit = rateLimit({ max: 60, windowMs: 60_000, now: () => now });
/** The status this address gets. */
const ask = (ip: string) => {
  let status = 0;
  const res = {
    setHeader: () => res,
    status: (code: number) => {
      status = code;
      return res;
    },
    json: () => res,
  };
  limit({ ip } as any, res as any, () => (status = 200));
  return status;
};
for (let i = 0; i < 60; i += 1) assert.equal(ask('a'), 200);
assert.equal(ask('a'), 429);
assert.equal(ask('b'), 200);
now = 59_999;
assert.equal(ask('a'), 429);
now = 60_000;
assert.equal(ask('a'), 200);

console.log('rateLimit.spec: ok');
