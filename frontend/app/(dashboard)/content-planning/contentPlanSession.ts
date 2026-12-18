import type { ContentPlan } from './types';

const KEY_PREFIX = 'naplinc:contentPlan:';

export function stashContentPlanForRoute(plan: ContentPlan): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(`${KEY_PREFIX}${plan.id}`, JSON.stringify(plan));
  } catch {
    /* quota / private mode */
  }
}

export function readContentPlanFromRoute(planId: string): ContentPlan | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(`${KEY_PREFIX}${planId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ContentPlan;
  } catch {
    return null;
  }
}
