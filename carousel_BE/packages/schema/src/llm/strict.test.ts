import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { findOptionalFields } from './strict.ts';

describe('findOptionalFields', () => {
  test('findOptionalFields lists nested optional paths', () => {
    const s = z.object({ a: z.string(), b: z.object({ c: z.number().optional() }), d: z.array(z.object({ e: z.string().default('x') })) });
    expect(findOptionalFields(s)).toEqual(['b.c', 'd[].e']);
  });

  test('findOptionalFields accepts nullable', () => expect(findOptionalFields(z.object({ a: z.string().nullable() }))).toEqual([]));

  test('looks inside unions, records, refinements and nullable wrappers', () => {
    const s = z.object({
      u: z.union([z.object({ k: z.literal('a'), x: z.string().optional() }), z.object({ k: z.literal('b') })]),
      r: z.record(z.object({ y: z.number().optional() })),
      e: z.object({ z: z.string().optional() }).refine(() => true),
      n: z.object({ w: z.boolean().optional() }).nullable(),
    });
    expect(findOptionalFields(s)).toEqual(['u.x', 'r{}.y', 'e.z', 'n.w']);
  });

  test('a top-level optional reports the root as "(root)"', () => {
    expect(findOptionalFields(z.string().optional())).toEqual(['(root)']);
  });
});
