import type { AnalysisStepId } from '@/services/contentRepurposeTypes';
import type { AnalysisStepState } from '../documents/documentsTypes';
import {
  applyBackendStepToWebSteps,
  createInitialWebAnalysisSteps,
} from '../webContent/webContentAnalyzeSteps';
import type { WebAnalysisStepState } from '../webContent/webContentTypes';
import { ANALYSIS_STEPS } from '../documents/documentsConstants';

const BACKEND_STEP_ORDER: AnalysisStepId[] = [
  'processing',
  'chunking',
  'themes',
  'insights',
  'knowledge',
];

export function syncDocumentStepsFromBackendStep(
  steps: AnalysisStepState[],
  backendStep: string | null
): AnalysisStepState[] {
  if (!backendStep || !BACKEND_STEP_ORDER.includes(backendStep as AnalysisStepId)) {
    return steps;
  }
  const idx = BACKEND_STEP_ORDER.indexOf(backendStep as AnalysisStepId);
  return ANALYSIS_STEPS.map((def, i) => {
    const prev = steps.find((s) => s.id === def.id);
    let status: AnalysisStepState['status'] = 'pending';
    if (i < idx) status = 'complete';
    else if (i === idx) status = 'active';
    return { ...def, status, description: prev?.description ?? def.description };
  });
}

export function syncWebStepsFromBackendStep(
  backendStep: string | null
): WebAnalysisStepState[] {
  let steps = createInitialWebAnalysisSteps();
  if (!backendStep || !BACKEND_STEP_ORDER.includes(backendStep as AnalysisStepId)) {
    return steps;
  }
  const idx = BACKEND_STEP_ORDER.indexOf(backendStep as AnalysisStepId);
  for (let i = 0; i <= idx; i += 1) {
    const step = BACKEND_STEP_ORDER[i]!;
    steps = applyBackendStepToWebSteps(steps, step, i < idx ? 'completed' : 'started');
  }
  return steps;
}
