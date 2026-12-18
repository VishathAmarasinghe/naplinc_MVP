import { nanoid } from 'nanoid';
import type {
  AnalysisStepState,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  DocumentUploadItem,
} from './documentsTypes';
import { ANALYSIS_STEPS } from './documentsConstants';
import { formatPointForBrief } from '../shared/understandingPoints';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createInitialAnalysisSteps(): AnalysisStepState[] {
  return ANALYSIS_STEPS.map((step, index) => ({
    ...step,
    status: index === 0 ? 'active' : 'pending',
  }));
}

export async function runDocumentAnalysis(
  files: DocumentUploadItem[],
  onStepsUpdate: (steps: AnalysisStepState[]) => void
): Promise<DocumentUnderstanding> {
  const base = createInitialAnalysisSteps();

  for (let i = 0; i < base.length; i++) {
    const steps = base.map((step, idx) => ({
      ...step,
      status:
        idx < i ? ('complete' as const) : idx === i ? ('active' as const) : ('pending' as const),
    }));
    onStepsUpdate(steps);
    await delay(900 + Math.random() * 500);
  }

  onStepsUpdate(base.map((step) => ({ ...step, status: 'complete' as const })));
  await delay(350);
  return buildMockUnderstanding(files);
}

function buildMockUnderstanding(files: DocumentUploadItem[]): DocumentUnderstanding {
  const names = files.map((f) => f.name.replace(/\.[^.]+$/, '')).join(', ');
  return {
    summary: `AI reviewed ${files.length} document${files.length === 1 ? '' : 's'} (${names}) and built a structured understanding layer for LinkedIn repurposing.`,
    themes: [
      {
        topic: 'Execution and prioritization',
        description: 'Teams that ship validated slices outperform those polishing unused features.',
      },
      {
        topic: 'Customer-led product decisions',
        description: 'Outcomes convert better when the customer problem stays visible in every update.',
      },
      {
        topic: 'Founder communication',
        description: 'Clear narrative around tradeoffs builds trust with operators and investors.',
      },
    ],
    insights: [
      {
        topic: 'Validate before you polish',
        description: 'Shipping small, validated slices beats polishing features nobody asked for.',
      },
      {
        topic: 'Outcomes over feature lists',
        description: 'Clear messaging on outcomes converts better than feature lists.',
      },
      {
        topic: 'Weekly debriefs compound learning',
        description: 'Teams that debrief weekly compound learning faster than those that only celebrate wins.',
      },
    ],
    angles: [
      {
        topic: 'Operating model shift',
        description: 'Thought leadership on what changed in your operating model this quarter.',
      },
      {
        topic: 'Framework readers can use today',
        description: 'Educational breakdown of a repeatable decision framework from your docs.',
      },
      {
        topic: 'Founder story moment',
        description: 'A specific moment that shifted your strategy — tension, choice, and takeaway.',
      },
    ],
  };
}

export async function mockDocumentChatReply(
  userMessage: string,
  understanding: DocumentUnderstanding
): Promise<string> {
  await delay(800 + Math.random() * 600);
  const lower = userMessage.toLowerCase();

  if (lower.includes('hook')) {
    return `Here is a hook grounded in your documents:\n\n"Most teams don't fail from lack of ideas — they fail from building the wrong thing with confidence."\n\nStrongest supporting insight: ${formatPointForBrief(understanding.insights[0]!)}`;
  }

  if (lower.includes('post idea') || lower.includes('ideas')) {
    return understanding.angles
      .map((a, i) => `${i + 1}. ${formatPointForBrief(a)}`)
      .join('\n\n');
  }

  if (lower.includes('strongest') || lower.includes('insight')) {
    return `The strongest insight from your material:\n\n**${formatPointForBrief(understanding.insights[0]!)}**\n\nRelated themes: ${understanding.themes.map((t) => t.topic).join(', ')}.`;
  }

  return `Based on your documents, a useful angle is **${understanding.themes[0]!.topic}**.\n\n${understanding.insights[1]!.description}\n\nYou could turn this into a post shaped like: ${understanding.angles[0]!.topic}. Ask me to draft a hook or outline if helpful.`;
}

export async function mockGenerateLinkedInPost(
  instruction: string,
  settings: DocumentGenerateSettings,
  understanding: DocumentUnderstanding
): Promise<string> {
  await delay(1200 + Math.random() * 800);
  const tone = settings.tone || 'professional';
  const audience =
    settings.audienceTags.length > 0
      ? settings.audienceTags.join(', ')
      : 'professionals on LinkedIn';

  return `${instruction.trim() || 'Key takeaways from my recent work'}.

After reviewing my notes, one theme kept appearing: ${understanding.themes[0]!.topic.toLowerCase()}.

${understanding.insights[0]!.description}

Three things I would tell ${audience}:

→ Validate demand before you polish the solution
→ Make the customer problem visible in every update
→ Treat communication as part of the product

${understanding.insights[1]!.description}

If you are building in a similar space — what is one assumption you are testing this week?

#buildinpublic #leadership`;
}

export function createChatMessage(
  role: 'user' | 'assistant',
  content: string,
  isStreaming?: boolean
) {
  return { id: nanoid(), role, content, isStreaming };
}
