import type { AnalysisStepId } from '@/services/contentRepurposeTypes';
import type { WebAnalysisStepId, WebAnalysisStepState } from './webContentTypes';
import { WEB_ANALYSIS_STEPS } from './webContentConstants';

const BACKEND_TO_WEB: Record<AnalysisStepId, WebAnalysisStepId[]> = {
  processing: ['fetching', 'extracting', 'structuring'],
  chunking: ['structuring'],
  themes: ['themes'],
  insights: ['insights'],
  knowledge: ['knowledge'],
};

export function createInitialWebAnalysisSteps(): WebAnalysisStepState[] {
  return WEB_ANALYSIS_STEPS.map((s, index) => ({
    ...s,
    status: index === 0 ? 'active' : 'pending',
  }));
}

export function applyBackendStepToWebSteps(
  steps: WebAnalysisStepState[],
  backendStep: AnalysisStepId,
  status: 'started' | 'completed' | 'failed'
): WebAnalysisStepState[] {
  const webIds = BACKEND_TO_WEB[backendStep] ?? [];
  if (!webIds.length) return steps;

  const order = WEB_ANALYSIS_STEPS.map((s) => s.id);
  const firstIdx = order.indexOf(webIds[0]!);
  const lastIdx = order.indexOf(webIds[webIds.length - 1]!);

  return steps.map((step) => {
    const idx = order.indexOf(step.id);
    if (!webIds.includes(step.id)) {
      if (status === 'started' && idx < firstIdx) return { ...step, status: 'complete' };
      return step;
    }

    if (status === 'started') {
      if (step.id === webIds[0]) return { ...step, status: 'active' };
      return { ...step, status: 'pending' };
    }

    if (status === 'completed') {
      if (idx <= lastIdx) return { ...step, status: 'complete' };
      return step;
    }

    if (status === 'failed' && webIds.includes(step.id)) {
      return { ...step, status: 'pending' };
    }

    return step;
  });
}
