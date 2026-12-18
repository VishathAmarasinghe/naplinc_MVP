import assert from 'node:assert/strict';
import {
  composeRecentLearningTopic,
  composeRecentStruggleTopic,
  composeTipsTopicTopic,
  composeToolLoveTopic,
  resolvePostTemplateTopic,
  validateRecentLearningTemplateFields,
  validateRecentStruggleTemplateFields,
  validateTipsTopicTemplateFields,
  validateToolLoveTemplateFields,
} from './postGeneration.postTemplates';

const validRecent = {
  whatYouLearned:
    'Shipping weekly beats polishing forever when you are still finding product-market fit.',
  howYouLearnedIt: 'A failed launch post-mortem with my team',
  whyItMatters: 'Founders waste months on invisible work.',
  adviceForReader: 'Pick one metric and ship something small every Friday.',
};

validateRecentLearningTemplateFields(validRecent);
const topic = composeRecentLearningTopic(validRecent);
assert.ok(topic.includes('Recent learning'));
assert.ok(topic.includes('failed launch'));

assert.throws(() => validateRecentLearningTemplateFields({ whatYouLearned: 'short', howYouLearnedIt: 'x' }));

const validTool = {
  toolName: 'Notion',
  whatItDoes: 'All-in-one workspace for notes, docs, and lightweight project tracking.',
  howYouUseIt:
    'I use Notion for weekly planning, customer interview synthesis, and drafting LinkedIn hooks from experiment results.',
};

validateToolLoveTemplateFields(validTool);
const toolTopic = composeToolLoveTopic(validTool);
assert.ok(toolTopic.includes('Notion'));

const resolved = resolvePostTemplateTopic('recent-learning', validRecent);
assert.equal(resolved, topic);

const validStruggle = {
  struggle:
    'We spent six weeks building a feature nobody asked for. Usage flatlined and the team was exhausted.',
  whatYouLearned: 'Validate demand before you polish — customer pain beats your roadmap ego.',
  beforeAfter: 'Now we ship a thin slice every week and talk to users first.',
  advice: 'If nobody is asking for it, pause and interview five churned users.',
};

validateRecentStruggleTemplateFields(validStruggle);
const struggleTopic = composeRecentStruggleTopic(validStruggle);
assert.ok(struggleTopic.includes('Recent struggle'));
assert.ok(struggleTopic.includes('six weeks'));

assert.throws(() =>
  validateRecentStruggleTemplateFields({ struggle: 'too short', whatYouLearned: 'also short' })
);

const validTips = {
  topic: 'Remote team productivity',
  tips: `1. Define async-first norms before buying more tools.
2. Batch deep work into protected morning blocks.
3. End each week with a 15-minute team retro on what blocked progress.`,
  audienceLevel: 'intermediate',
  mistakeToAvoid: 'Adding meetings when async updates would suffice.',
};

validateTipsTopicTemplateFields(validTips);
const tipsTopic = composeTipsTopicTopic(validTips);
assert.ok(tipsTopic.includes('Remote team productivity'));
assert.ok(tipsTopic.includes('async-first'));

assert.throws(() =>
  validateTipsTopicTemplateFields({
    topic: 'ab',
    tips: 'only two lines\nsecond line',
  })
);

console.log('postGeneration.postTemplates.spec: ok');
