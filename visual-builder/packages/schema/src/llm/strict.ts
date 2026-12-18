import { z } from 'zod';

/**
 * Paths of every `.optional()` or `.default()` inside a schema. OpenAI strict structured outputs need
 * every field present, so model-output schemas must return [] here (use `.nullable()` instead).
 * Paths: `a.b` for object keys, `a[]` for array items, `a{}` for record values; the root is "(root)".
 */
export function findOptionalFields(schema: z.ZodTypeAny): string[] {
  const out: string[] = [];
  const join = (base: string, key: string) => (base ? `${base}.${key}` : key);
  const visit = (s: z.ZodTypeAny, path: string, seen: Set<z.ZodTypeAny>) => {
    if (seen.has(s)) return;
    seen = new Set(seen).add(s);
    if (s instanceof z.ZodOptional || s instanceof z.ZodDefault) {
      out.push(path || '(root)');
      visit(s instanceof z.ZodOptional ? s.unwrap() : s.removeDefault(), path, seen);
    } else if (s instanceof z.ZodNullable) visit(s.unwrap(), path, seen);
    else if (s instanceof z.ZodEffects) visit(s.innerType(), path, seen);
    else if (s instanceof z.ZodLazy) visit(s.schema, path, seen);
    else if (s instanceof z.ZodBranded) visit(s.unwrap(), path, seen);
    else if (s instanceof z.ZodReadonly) visit(s.unwrap(), path, seen);
    else if (s instanceof z.ZodCatch) visit(s.removeCatch(), path, seen);
    else if (s instanceof z.ZodPipeline) visit(s._def.in, path, seen);
    else if (s instanceof z.ZodObject) for (const [k, v] of Object.entries(s.shape as Record<string, z.ZodTypeAny>)) visit(v, join(path, k), seen);
    else if (s instanceof z.ZodArray) visit(s.element, `${path}[]`, seen);
    else if (s instanceof z.ZodRecord) visit(s.valueSchema, `${path}{}`, seen);
    else if (s instanceof z.ZodTuple) (s.items as z.ZodTypeAny[]).forEach((item, i) => visit(item, `${path}[${i}]`, seen));
    else if (s instanceof z.ZodUnion || s instanceof z.ZodDiscriminatedUnion) for (const o of s.options as z.ZodTypeAny[]) visit(o, path, seen);
    else if (s instanceof z.ZodIntersection) {
      visit(s._def.left, path, seen);
      visit(s._def.right, path, seen);
    }
  };
  visit(schema, '', new Set());
  return [...new Set(out)];
}
