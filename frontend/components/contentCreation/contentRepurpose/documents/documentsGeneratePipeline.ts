import type {
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
} from './documentsTypes';
import { mockGenerateLinkedInPost } from './documentsMockEngine';
import { briefItemCount } from './postBriefHelpers';

export type DocumentsPipelineStepId = 'intake' | 'strategy' | 'writer' | 'validate';

export type DocumentsPipelineStepDef = {
  id: DocumentsPipelineStepId;
  title: string;
  subtitle: string;
};

export const DOCUMENTS_PIPELINE_STEPS: DocumentsPipelineStepDef[] = [
  {
    id: 'intake',
    title: 'Document Intake',
    subtitle: 'Aligns Your Post Brief, Instruction, And Generation Settings.',
  },
  {
    id: 'strategy',
    title: 'Content Strategist',
    subtitle: 'Maps Themes And Insights From Your Documents To A LinkedIn Angle.',
  },
  {
    id: 'writer',
    title: 'LinkedIn Writer',
    subtitle: 'Drafts Feed-Ready Copy Grounded In Your Source Material.',
  },
  {
    id: 'validate',
    title: 'Quality Review',
    subtitle: 'Checks Tone, Length, Audience Fit, And Readability.',
  },
];

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

export type DocumentsPipelineCallbacks = {
  onStepStart: (id: DocumentsPipelineStepId, detail?: Record<string, unknown>) => void;
  onStepComplete: (id: DocumentsPipelineStepId, detail: Record<string, unknown>) => void;
  onPostPreview?: (text: string) => void;
  signal?: AbortSignal;
};

export type RunDocumentsPipelineParams = {
  instruction: string;
  intent: string;
  settings: DocumentGenerateSettings;
  understanding: DocumentUnderstanding;
  brief: PostBrief;
};

export async function runDocumentsGeneratePipeline(
  params: RunDocumentsPipelineParams,
  callbacks: DocumentsPipelineCallbacks
): Promise<{ postText: string }> {
  const { signal } = callbacks;
  const { instruction, intent, settings, understanding, brief } = params;

  callbacks.onStepStart('intake', {
    instructionPreview: instruction.slice(0, 160),
    intent,
    tone: settings.tone,
    length: settings.length,
    audienceTags: settings.audienceTags,
    briefItems: briefItemCount(brief),
  });
  await delay(900 + Math.random() * 400, signal);
  callbacks.onStepComplete('intake', {
    instructionPreview: instruction.slice(0, 160),
    intent,
    tone: settings.tone,
    length: settings.length,
    audienceTags: settings.audienceTags,
    briefItems: briefItemCount(brief),
  });

  callbacks.onStepStart('strategy', {
    themeCount: understanding.themes.length,
    insightCount: understanding.insights.length,
  });
  await delay(1100 + Math.random() * 500, signal);
  callbacks.onStepComplete('strategy', {
    primaryTheme: understanding.themes[0] ?? '',
    primaryInsight: understanding.insights[0] ?? '',
    anglePreview: understanding.angles[0] ?? '',
  });

  callbacks.onStepStart('writer');
  const postText = await mockGenerateLinkedInPost(instruction, settings, understanding);
  callbacks.onPostPreview?.(postText);
  await delay(600, signal);
  callbacks.onStepComplete('writer', {
    hookPreview: postText.split('\n').find((line) => line.trim())?.slice(0, 120) ?? '',
    charCount: postText.length,
  });

  callbacks.onStepStart('validate');
  await delay(800 + Math.random() * 400, signal);
  const issues: string[] = [];
  if (postText.length > 2800) issues.push('Post may be long for some feeds.');
  callbacks.onStepComplete('validate', { ok: issues.length === 0, issues });

  return { postText };
}
