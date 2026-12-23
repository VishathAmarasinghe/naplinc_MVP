import { z } from "zod";

export const wireframeLayoutSchema = z.enum([
  "heading",
  "full_width",
  "two_column",
  "three_column",
  "footer",
]);

export type WireframeLayout = z.infer<typeof wireframeLayoutSchema>;

export const wireframeColumnSchema = z.object({
  label: z.string().max(120).optional(),
  bullets: z.array(z.string().min(1).max(280)).default([]),
});

export const strategyAgreementSectionSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(120),
  bullets: z.array(z.string().min(1).max(280)).min(1).max(12),
  layout: wireframeLayoutSchema,
  columns: z.array(wireframeColumnSchema).max(3).optional(),
  heightPct: z.number().min(5).max(80).optional(),
});

export type StrategyAgreementSection = z.infer<
  typeof strategyAgreementSectionSchema
>;

export const emitStrategyWireframeInputSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  sections: z.array(strategyAgreementSectionSchema).min(2).max(10),
  /** Ignored — HTML is compiled from sections server-side. */
  bodyHtml: z.string().min(20).max(48_000).optional(),
  /** Ignored — default wireframe CSS is applied server-side. */
  css: z.string().min(10).max(24_000).optional(),
  chatSummary: z.string().max(600).optional(),
});

export type EmitStrategyWireframeInput = z.infer<
  typeof emitStrategyWireframeInputSchema
>;

export type StrategyWireframeDocument = {
  title?: string;
  sections: StrategyAgreementSection[];
  html: string;
  css: string;
  chatSummary?: string;
};
