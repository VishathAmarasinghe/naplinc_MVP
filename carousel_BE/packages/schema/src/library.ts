import { z } from 'zod';
import { ARCHETYPES } from './constants.ts';

const Area = z.tuple([z.number(), z.number(), z.number(), z.number()]);

export const LibraryItemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['reference', 'template']),
  category: z.string().min(1),
  version: z.number().int().min(1),
  format: z.string(),
  preview: z.string().optional(),          // absent for idea-only items
  html: z.string().optional(),             // own designs only
  tags: z.object({ goodFor: z.array(z.string()), style: z.array(z.string()) }).strict(),
  ideas: z.array(z.string()),
  archetype: z.enum([...ARCHETYPES, 'other']).optional(),
  /** Craft notes passed to the designer with the reference. */
  whyItWorks: z.array(z.string()).optional(),
  layout: z.object({
    zones: z.array(z.object({ role: z.string(), area: Area, emphasis: z.string().optional() }).strict()),
    density: z.enum(['low', 'medium', 'high']),
    colourRoles: z.array(z.string()),
  }).strict(),
  rights: z.enum(['own', 'licensed', 'idea-only']).nullable(),
  origin: z.string(),
  status: z.enum(['review', 'ready']),
}).strict();
export type LibraryItem = z.infer<typeof LibraryItemSchema>;

export const LibraryPickSchema = z.object({
  items: z.array(z.object({ item: LibraryItemSchema, closeness: z.enum(['loose', 'close']) }).strict()),
  enabled: z.boolean(),
}).strict();
export type LibraryPick = z.infer<typeof LibraryPickSchema>;
