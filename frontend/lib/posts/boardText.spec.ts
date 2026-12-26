import assert from 'node:assert/strict';
import type { BoardCard, DropCode } from '../../services/postsService';
import { dropText, editQuestion, isAction } from './boardText.ts';

const card = (state: string | null) => ({ approval: state && { state } }) as unknown as BoardCard;
const status = { name: 'Client review' };

const codes: Record<DropCode, boolean> = {
  MOVE: true,
  REQUEST: true,
  EDIT: true,
  SKIP: true,
  OVERRIDE: true,
  NOT_YOURS: false,
  NEEDS_APPROVAL: false,
  IS_APPROVED: false,
  STEP_BACK: false,
  NO_SKIP: false,
  NOT_A_STEP: false,
  ONLY_BY_POSTING: false,
  PUBLISHED: false,
};
const texts = Object.entries(codes).map(([code, action]) => {
  assert.equal(isAction(code as DropCode), action, code);
  const text = dropText(code as DropCode, status, card('IN_REVIEW'));
  assert.ok(text && text.length <= 45, `${code}: one short line`);
  return text;
});
assert.equal(new Set(texts).size, texts.length, 'every code says something of its own');
assert.equal(dropText('MOVE', status, card(null)), 'Move to Client review');

// What "Edit" ends
assert.match(editQuestion(card('IN_REVIEW'), status)!.text, /Client review\. .*no longer needed/);
for (const state of ['APPROVED', 'APPROVED_WITHOUT_REVIEW']) {
  assert.match(editQuestion(card(state), status)!.text, /loses its approval/);
}
for (const state of ['NONE', 'CHANGES_REQUESTED', null]) assert.equal(editQuestion(card(state), status), null);
assert.equal(dropText('EDIT', status, card('NONE')), 'Move to Client review');

console.log('boardText.spec: ok');
