import assert from 'node:assert/strict';
import { parseTextPostIntakeBody } from './postGeneration.intake';
import { normalizeTextPostIntake } from './postGeneration.normalize';

function run() {
  const raw = parseTextPostIntakeBody({
    idea: '  Ship faster with small teams  ',
    tone: 'professional',
    length: 'medium',
    audience: ['B2B Founders', 'Product Managers'],
  });

  assert.equal(raw.topic, 'Ship faster with small teams');
  assert.equal(raw.tone, 'professional');
  assert.equal(raw.contentStyle, 'hook_insight_cta');
  assert.equal(raw.audience, 'B2B Founders, Product Managers');

  const normalized = normalizeTextPostIntake(raw);
  assert.equal(normalized.topic, 'Ship faster with small teams');
  assert.equal(normalized.length, 'medium');
  assert.equal(normalized.emojiPolicy, 'minimal');

  const fromTopic = parseTextPostIntakeBody({
    topic: 'Legacy topic field',
    tone: 'casual',
    length: 'short',
  });
  assert.equal(fromTopic.topic, 'Legacy topic field');

  let threw = false;
  try {
    parseTextPostIntakeBody({ tone: 'professional', length: 'medium' });
  } catch (e) {
    threw = true;
    assert.match(String(e), /idea is required/i);
  }
  assert.equal(threw, true);

  console.log('postGeneration.intake.spec: ok');
}

run();
