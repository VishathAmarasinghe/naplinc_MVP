import type { CostEntry } from '@vb/schema';

/** Running cost of one run against its cap. */
export class RunBudget {
  private total = 0;
  constructor(readonly capUsd: number) {}
  add(c: CostEntry): void { this.total += c.usd; }
  get totalUsd(): number { return Math.round(this.total * 1e6) / 1e6; }
  get exceeded(): boolean { return this.total >= this.capUsd; }
}

export class BudgetExceededError extends Error { override name = 'BudgetExceededError'; }
export class ModelOutputError extends Error { override name = 'ModelOutputError'; }
export class ModelUnavailableError extends Error { override name = 'ModelUnavailableError'; }
