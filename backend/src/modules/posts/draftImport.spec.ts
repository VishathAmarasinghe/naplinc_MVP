import assert from 'node:assert/strict';
import { parseDraftFiles } from './draftImport';

const csv = (content: string) => parseDraftFiles([{ name: 'a.csv', content }]).map((d) => d.text);
assert.deepEqual(csv('text\nOne\nTwo\n'), ['One', 'Two']);
assert.deepEqual(csv('\uFEFFTitle;Text\r\nx;"One; two\nline ""2"""\r\n'), ['One; two\nline "2"']);
assert.deepEqual(csv('text\n"a"\n\n  \n'), ['a']);
assert.throws(() => csv('title\nOne'), /text/);
assert.throws(() => csv('text\n"open'), /a\.csv/);
assert.throws(() => csv('text\nGr\uFFFDn'), /UTF-8/);
assert.throws(() => csv('text\n' + 'x\n'.repeat(101)), /100/);
assert.deepEqual(parseDraftFiles([{ name: 'n.TXT', content: ' Hi\n' }]), [{ source: 'n.TXT', text: 'Hi' }]);
assert.throws(() => parseDraftFiles([{ name: 'a.docx', content: 'x' }]), /CSV or text/);

// The text may contain the other separator, and a row may be shorter than the first one
assert.deepEqual(csv('id,text\n1,"a; b; c; d"\n2\n3,e'), ['a; b; c; d', 'e']);
// A quote inside a plain cell is only a letter
assert.deepEqual(csv('text\nHe said "yes"\n'), ['He said "yes"']);
// UTF-16 read as UTF-8 is full of NUL characters
assert.throws(() => csv('t\u0000e\u0000x\u0000t\u0000'), /UTF-8/);
assert.throws(() => csv(`text\n${'x'.repeat(10_001)}`), /row 2.*10,000/);
assert.throws(() => csv('text\n'), /No drafts/);
assert.deepEqual(
  parseDraftFiles([
    { name: 'a.csv', content: 'text\nOne' },
    { name: 'b.md', content: '# Two' },
    { name: 'c.txt', content: ' ' },
  ]),
  [
    { source: 'a.csv, row 2', text: 'One' },
    { source: 'b.md', text: '# Two' },
  ]
);

// One column: nothing separates cells, and Excel leaves texts with commas unquoted
assert.deepEqual(csv('Text\r\nHello, my friends, hello; all.\r\n"a, ""b"""\r\n'), ['Hello, my friends, hello; all.', 'a, "b"']);
// More cells than the first row: part of a text would be lost
assert.throws(() => csv('text,title\nOne,T\nHello, my friends,T'), /a\.csv, row 3.*quotation marks/);
assert.deepEqual(csv('text,title\nOne,T,,\n'), ['One']);
// Windows line breaks count twice and shift the formatting buttons
assert.equal(parseDraftFiles([{ name: 'w.txt', content: 'a\r\nb\rc' }])[0].text, 'a\nb\nc');
assert.deepEqual(csv('text\r\n"a\r\nb"\r\n'), ['a\nb']);

console.log('draftImport.spec: ok');
