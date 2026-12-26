import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import app from './app';

async function main() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    assert.equal((await fetch(`${base}/api/users`)).status, 404);
    assert.equal((await fetch(`${base}/api/users`, { method: 'POST' })).status, 404);
    assert.equal((await fetch(`${base}/api/workspaces`)).status, 401);
    assert.equal((await fetch(`${base}/health`)).status, 200);
  } finally {
    server.close();
  }
}

main()
  .then(() => {
    console.log('app.security.spec: ok');
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
