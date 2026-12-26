import assert from 'node:assert/strict';
import { approvedMail, cancelledMail, changesMail, formatDeadline, reminderMail, requestMail, stoppedMail } from './approvalMail';

const post = { authorName: 'A & <B>', text: 'x'.repeat(400), images: 3, pdfTitle: null };
const url = 'https://app.test/review/abc';
const dueAt = new Date('2026-12-30T16:00:00Z');
const input = { requestedBy: 'A & <B>\nBcc: x@y.test', note: '<img src=x>', dueAt, post, url };

const request = requestMail(input);
assert.ok(!request.subject.includes('\n'));
assert.ok(request.html.includes('&lt;img src=x&gt;') && !request.html.includes('<img src=x>'));
assert.ok(request.html.includes('A &amp; &lt;B&gt;'));
assert.match(formatDeadline(dueAt), /30 Dec 2026.*16:00 UTC$/);
assert.ok(request.text.includes(formatDeadline(dueAt)));
assert.ok(request.html.includes('With 3 images'));
assert.ok(request.html.includes(`${'x'.repeat(279)}…`) && !request.html.includes('x'.repeat(280)));
assert.equal(request.html.split(`href="${url}"`).length - 1, 2, 'the button and the address below it');

const plain = requestMail({ ...input, note: null, dueAt: null, post: { ...post, images: 0 } });
assert.ok(!plain.text.includes('answer by') && !plain.text.includes('Note from') && !plain.text.includes('images'));
assert.ok(requestMail({ ...input, post: { ...post, images: 0, pdfTitle: 'Guide' } }).text.includes('PDF: Guide'));

const subjects = (['AGAIN', 'DAY_BEFORE', 'DUE'] as const).map((kind) => reminderMail(input, kind).subject);
assert.equal(new Set(subjects).size, 3);
assert.ok(!cancelledMail({ actorName: 'Ann', post }).html.includes('/review/'));
assert.ok(changesMail({ actorName: 'Ann', comment: '<b>No</b>', post, url }).html.includes('&lt;b&gt;No&lt;/b&gt;'));
assert.match(approvedMail({ actorName: 'Ann', withoutReview: true, post, url }).text, /without a review/);
assert.match(stoppedMail({ stepName: 'Client review', post, url }).text, /Client review/);

console.log('approvalMail.spec: ok');
