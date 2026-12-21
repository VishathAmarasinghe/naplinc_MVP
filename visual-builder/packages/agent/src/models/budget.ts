import type { CostEntry } from '@vb/schema';

/**
 * Running cost of one run against its cap, with every paid call in order. A step works on a `scope()` of the run's budget:
 * its calls count against the whole run, and `entries` holds what this step paid for, also when it threw afterwards.
 */
export class RunBudget {
  private spent = 0;
  readonly entries: CostEntry[] = [];
  constructor(readonly capUsd: number, private readonly parent?: RunBudget) {}
  scope(): RunBudget { return new RunBudget(this.capUsd, this); }
  /** The whole run's budget. */
  get run(): RunBudget { return this.parent?.run ?? this; }
  add(c: CostEntry): void { this.entries.push(c); this.spent += c.usd; this.parent?.add(c); }
  /** Spent through this budget only; `totalUsd` is the whole run's. */
  get spentUsd(): number { return Math.round(this.spent * 1e6) / 1e6; }
  get totalUsd(): number { return this.run.spentUsd; }
  get exceeded(): boolean { return this.run.spent >= this.capUsd; }
}

export class BudgetExceededError extends Error { override name = 'BudgetExceededError'; }
export class ModelOutputError extends Error { override name = 'ModelOutputError'; }
export class ModelUnavailableError extends Error { override name = 'ModelUnavailableError'; }
