import assert from 'node:assert/strict';
import { renderMail } from './mailTemplate';

const evil = '<img src=x onerror=alert(1)>"&';
const mail = renderMail({
  subject: 'A\r\nBcc: victim@x.test\u2028B',
  preview: evil,
  heading: evil,
  blocks: [
    { kind: 'text', text: [evil, { strong: evil }] },
    { kind: 'quote', label: evil, text: `${evil}\nsecond line` },
    { kind: 'post', author: evil, text: evil, media: evil },
    { kind: 'facts', rows: [[evil, evil]] },
    { kind: 'button', label: evil, url: 'https://app.test/x?a=1&b="2"' },
  ],
  footer: evil,
});
assert.equal(mail.subject, 'A Bcc: victim@x.test B');
assert.ok(!mail.html.includes('<img src=x'), 'nothing a person wrote becomes HTML');
assert.ok(mail.html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&amp;<br>second line'));
assert.ok(mail.html.includes('href="https://app.test/x?a=1&amp;b=&quot;2&quot;"'));
// The plain version says the same
assert.ok(mail.text.includes('> second line'));
assert.ok(mail.text.includes('https://app.test/x?a=1&b="2"'));
// Mail programs load nothing from the net
assert.deepEqual([...mail.html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]), ['cid:naplinc-logo']);

console.log('mailTemplate.spec: ok');
