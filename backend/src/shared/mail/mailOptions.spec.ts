import assert from 'node:assert/strict';
import { buildMailOptions, escapeHtml } from './mailOptions';

const at = (host: string, port: number, security?: string) => buildMailOptions({ host, port, security });

// Local mail catchers speak plain SMTP
for (const host of ['localhost', '127.0.0.1', 'mailpit']) {
  assert.equal(at(host, 1025).ignoreTLS, true);
  assert.equal(at(host, 1025).secure, false);
}

// Real providers are always encrypted
assert.equal(at('smtp.example.com', 587).requireTLS, true);
assert.equal(at('smtp.example.com', 587).ignoreTLS, false);
assert.equal(at('smtp.example.com', 587).secure, false);
assert.equal(at('smtp.example.com', 2525).requireTLS, true);
assert.equal(at('smtp.example.com', 465).secure, true);

// The setting wins over the guess; empty means not set
assert.equal(at('localhost', 1025, 'starttls').requireTLS, true);
assert.equal(at('smtp.example.com', 2525, 'tls').secure, true);
assert.equal(at('smtp.example.com', 25, 'none').ignoreTLS, true);
assert.equal(at('smtp.example.com', 587, '').requireTLS, true);
assert.throws(() => at('smtp.example.com', 587, 'maybe'), /SMTP_SECURITY/);

// Login only when a user is set
assert.equal(at('localhost', 1025).auth, undefined);
assert.deepEqual(buildMailOptions({ host: 'smtp.example.com', port: 587, user: 'u', pass: 'p' }).auth, {
  user: 'u',
  pass: 'p',
});

assert.equal(escapeHtml(`<b>"Tom" & 'Jo'</b>`), '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;');

console.log('mailOptions.spec: ok');
