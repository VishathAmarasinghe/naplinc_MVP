import type { AnalysisStepId } from '@/services/contentRepurposeTypes';
import type { AnalysisStepState } from '../documents/documentsTypes';
import { NOTES_ANALYSIS_STEPS } from './notesConstants';

export function createInitialNotesAnalysisSteps(): AnalysisStepState[] {
  return NOTES_ANALYSIS_STEPS.map((s) => ({ ...s, status: 'pending' as const }));
}

export function syncNotesStepsFromBackendStep(
  backendStep: string | null
): AnalysisStepState[] {
  return syncNotesStepsFromBackendStepState(createInitialNotesAnalysisSteps(), backendStep);
}

export function syncNotesStepsFromBackendStepState(
  steps: AnalysisStepState[],
  backendStep: string | null
): AnalysisStepState[] {
  if (!backendStep) return steps;
  const order = NOTES_ANALYSIS_STEPS.map((s) => s.id);
  const idx = order.indexOf(backendStep as AnalysisStepId);
  if (idx < 0) return steps;
  return steps.map((s) => {
    const stepIdx = order.indexOf(s.id);
    if (stepIdx < idx) return { ...s, status: 'complete' };
    if (stepIdx === idx) return { ...s, status: 'active' };
    return { ...s, status: 'pending' };
  });
}

export function applyBackendStepToNotesSteps(
  steps: AnalysisStepState[],
  stepId: AnalysisStepId,
  status: 'started' | 'completed' | 'failed'
): AnalysisStepState[] {
  const order = NOTES_ANALYSIS_STEPS.map((s) => s.id);
  const idx = order.indexOf(stepId);
  if (idx < 0) return steps;

  return steps.map((s) => {
    const stepIdx = order.indexOf(s.id);
    if (status === 'started' && stepIdx === idx) return { ...s, status: 'active' };
    if (status === 'completed') {
      if (stepIdx < idx) return { ...s, status: 'complete' };
      if (stepIdx === idx) return { ...s, status: 'complete' };
    }
    if (status === 'failed' && stepIdx === idx) return { ...s, status: 'pending' };
    return s;
  });
}
