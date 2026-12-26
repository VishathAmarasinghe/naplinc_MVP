import assert from 'node:assert/strict';
import { ChatOpenAI } from '@langchain/openai';
import { config } from '../../shared/config';
import { runGhostwriterDraft } from '../ghostwriter/ghostwriter.agents';
import { runIdeationChatDraft } from '../ideationChat/ideationChat.agents';
import { runPostQualityRemediateLlm } from '../postGeneration/postGeneration.qualityReview.remediate';

// An AI text over 3,000 characters reaches the editor whole. The model is replaced: nothing is sent.
const LONG = `${'word '.repeat(680)}end.`;
const answer = { post_text: LONG, postText: LONG, notes: '', hook_line: 'Hook', cta_line: '' };
(ChatOpenAI.prototype as any).withStructuredOutput = () => ({ invoke: async () => answer });
require('../ideationChat/ideationChat.llm').ideationChatStructuredOutput = async () => answer;
(config.openai as any).apiKey = 'not-a-key';

async function main() {
  assert.ok(LONG.length > 3000);
  const remediated = await runPostQualityRemediateLlm({ postText: 'x', metricId: 'hook' as any, improvements: ['y'] });
  assert.equal(remediated.postText, LONG);
  const ghost = await runGhostwriterDraft({
    postType: 'learning',
    coreIdea: 'x',
    answers: [],
    structuredContext: {},
    summary: { overallSummary: '', sections: [] },
  } as any);
  assert.equal(ghost.postText, LONG);
  const chat = await runIdeationChatDraft({
    conversation: { conversationSummary: null, recentMessages: [] },
    extractedContext: { topic: null, audience: null, mainInsight: null, tone: null, hookIdeas: [] },
    developedSummary: { overview: '', points: [] },
  } as any);
  assert.equal(chat.postText, LONG);
}

main().then(
  () => console.log('longAiTexts.spec: ok'),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
