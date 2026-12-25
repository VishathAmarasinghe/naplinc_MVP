import { expect, test } from 'vitest';
import { reshaped } from './crop.ts';

test('another frame shape keeps the size and drops corners of its own; a device keeps its proportions inside the old room', () => {
  expect(reshaped({ w: 400, h: 300, shape: 'rect', radius: 40 }, 'heart')).toEqual({ w: 400, h: 300, shape: 'heart' });
  const phone = reshaped({ w: 400, h: 300, shape: 'rect' }, 'phone');
  expect(phone.h).toBe(300);
  expect(phone.w / phone.h).toBeCloseTo(360 / 740, 2);
});
