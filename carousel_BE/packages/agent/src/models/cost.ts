import type { ModelsConfig } from '@vb/schema';

export type TierConfig = ModelsConfig['tiers'][keyof ModelsConfig['tiers']];
export type Usage = { input: number; cachedInput: number; output: number };

/** US$ for one call: uncached input, cached input and output at their per-million-token prices, rounded to 6 decimals. */
export function costUsd(tier: Pick<TierConfig, 'inputPerMTok' | 'cachedInputPerMTok' | 'outputPerMTok'>, usage: Usage): number {
  const cached = Math.min(usage.cachedInput, usage.input);
  const raw = ((usage.input - cached) * tier.inputPerMTok + cached * tier.cachedInputPerMTok + usage.output * tier.outputPerMTok) / 1e6;
  return Math.round(raw * 1e6) / 1e6;
}
