import { describe, expect, it } from 'vitest';

import { computeLayoutForType, getTotalPages } from './layout';

describe('layout', () => {
  it('keeps badge layout metrics stable', () => {
    expect(computeLayoutForType('badge')).toMatchObject({
      cols: 2,
      rows: 4,
      perPage: 8,
      startX: 12.5,
      startY: 16.5,
    });
  });

  it('keeps seat layout metrics stable', () => {
    expect(computeLayoutForType('seat')).toMatchObject({
      cols: 1,
      rows: 3,
      perPage: 3,
      startX: 15,
      startY: 19,
    });
  });

  it('keeps pass layout metrics stable', () => {
    expect(computeLayoutForType('pass')).toMatchObject({
      cols: 2,
      rows: 2,
      perPage: 4,
      startX: 12.5,
      startY: 11.5,
    });
  });

  it('calculates total pages with a lower bound of one', () => {
    expect(getTotalPages(0, 8)).toBe(1);
    expect(getTotalPages(9, 8)).toBe(2);
  });
});
