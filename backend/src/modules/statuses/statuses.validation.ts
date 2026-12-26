import { PostStatusGroup } from '@prisma/client';
import { z } from 'zod';

// What a name may be is said by statusRules.ts
const name = z.string({ required_error: 'Give the status a name.' }).max(200, 'The name is too long.');
const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'The colour is not valid.');
const group = z.nativeEnum(PostStatusGroup);

export const addStatusSchema = z.object({ group, name, color });
export type AddStatusInput = z.infer<typeof addStatusSchema>;

export const changeStatusSchema = z.object({ name: name.optional(), color: color.optional() });
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;

export const orderStatusesSchema = z.object({ group, statusIds: z.array(z.string().min(1)).max(100) });
export type OrderStatusesInput = z.infer<typeof orderStatusesSchema>;

export const deleteStatusSchema = z.object({ moveTo: z.string().min(1).optional() });
