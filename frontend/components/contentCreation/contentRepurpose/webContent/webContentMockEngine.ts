import type { DocumentUnderstanding } from '../documents/documentsTypes';
import { formatPointForBrief, normalizeUnderstandingPoints } from '../shared/understandingPoints';
import type { WebAnalysisStepState, WebUrlItem } from './webContentTypes';
import { WEB_ANALYSIS_STEPS } from './webContentConstants';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createInitialWebAnalysisSteps(): WebAnalysisStepState[] {
  return WEB_ANALYSIS_STEPS.map((step, index) => ({
    ...step,
    status: index === 0 ? 'active' : 'pending',
  }));
}

export async function runWebContentAnalysis(
  urls: WebUrlItem[],
  onStepsUpdate: (steps: WebAnalysisStepState[]) => void,
): Promise<DocumentUnderstanding> {
  const base = createInitialWebAnalysisSteps();

  for (let i = 0; i < base.length; i++) {
    const steps = base.map((step, idx) => ({
      ...step,
      status:
        idx < i ? ('complete' as const) : idx === i ? ('active' as const) : ('pending' as const),
    }));
    onStepsUpdate(steps);
    await delay(750 + Math.random() * 450);
  }

  onStepsUpdate(base.map((step) => ({ ...step, status: 'complete' as const })));
  await delay(300);
  return buildMockUnderstanding(urls);
}

function buildMockUnderstanding(urls: WebUrlItem[]): DocumentUnderstanding {
  const hosts = urls.map((u) => u.hostname).join(', ');
  return {
    summary: `Reviewed ${urls.length} public page${urls.length === 1 ? '' : 's'} (${hosts}) and extracted themes, insights, and LinkedIn-ready angles.`,
    themes: normalizeUnderstandingPoints([
      'Maintainability and technical debt',
      'Language-specific code quality',
      'Evidence-backed engineering practices',
    ]),
    insights: normalizeUnderstandingPoints([
      'Addressing code smells early reduces long-term maintenance cost more than late refactors.',
      'JavaScript and TypeScript need dedicated quality datasets—Java-centric tooling misses async and dynamic patterns.',
      'Annotated, metric-enriched snippets help teams prioritize what to fix first.',
    ]),
    angles: normalizeUnderstandingPoints([
      'Educational: a practical checklist for spotting smells in JS/TS codebases',
      'Thought leadership: why “clean enough” code is a business decision, not a vanity metric',
      'Story: a moment a smell in production taught your team an expensive lesson',
    ]),
  };
}

export async function mockWebContentChatReply(
  userMessage: string,
  understanding: DocumentUnderstanding,
): Promise<string> {
  await delay(700 + Math.random() * 500);
  const lower = userMessage.toLowerCase();

  if (lower.includes('hook')) {
    return `Hook idea from your pages:\n\n"Your codebase is sending signals long before production breaks—are you listening?"\n\nGrounded in: ${formatPointForBrief(understanding.insights[0])}`;
  }

  if (lower.includes('post idea') || lower.includes('ideas')) {
    return understanding.angles.map((a, i) => `${i + 1}. ${formatPointForBrief(a)}`).join('\n\n');
  }

  if (lower.includes('summar')) {
    return understanding.summary;
  }

  if (lower.includes('strongest') || lower.includes('insight')) {
    return `Strongest insight:\n\n${formatPointForBrief(understanding.insights[0])}`;
  }

  return `From your web content: ${understanding.summary}\n\nThemes: ${understanding.themes.map(formatPointForBrief).join(' · ')}\n\nAsk for hooks, post ideas, or a summary for LinkedIn.`;
}
