import { describe, expect, it } from 'vitest';
import type { WordEntry } from '../../src/words.ts';
import { extendDailyOrder } from './daily-order.ts';

const words = (...raws: string[]): WordEntry[] => raws.map((raw) => ({ raw, letters: [...raw] }));
const raws = (order: readonly WordEntry[]) => order.map((w) => w.raw);

describe('extendDailyOrder', () => {
  it('is a seeded shuffle of all answers when there is no previous order', () => {
    const answers = words('alma', 'banán', 'citrom', 'dinnye', 'eper');
    const { order, replaced } = extendDailyOrder([], answers, 42);
    expect([...raws(order)].sort()).toEqual(raws(answers));
    expect(raws(extendDailyOrder([], [...answers].reverse(), 42).order)).toEqual(raws(order));
    expect(replaced).toEqual([]);
  });

  it('keeps every day and appends new words', () => {
    const previous = ['eper', 'alma', 'citrom'];
    const { order, replaced } = extendDailyOrder(previous, words('alma', 'citrom', 'eper', 'füge', 'banán'), 42);
    expect(raws(order).slice(0, 3)).toEqual(previous);
    expect(raws(order).slice(3).sort()).toEqual(['banán', 'füge']);
    expect(replaced).toEqual([]);
  });

  it('gives the day of a removed word to a new word', () => {
    const { order, replaced } = extendDailyOrder(['eper', 'alma', 'citrom'], words('eper', 'citrom', 'füge'), 42);
    expect(raws(order)).toEqual(['eper', 'füge', 'citrom']);
    expect(replaced).toEqual([1]);
  });

  it('gives the day of a removed word to the last word when there is no new word', () => {
    const previous = ['eper', 'alma', 'citrom', 'dinnye'];
    const { order, replaced } = extendDailyOrder(previous, words('eper', 'citrom', 'dinnye'), 42);
    expect(raws(order)).toEqual(['eper', 'dinnye', 'citrom']);
    expect(replaced).toEqual([1]);
  });

  it('drops removed words at the end', () => {
    const { order, replaced } = extendDailyOrder(['eper', 'alma', 'citrom'], words('eper'), 42);
    expect(raws(order)).toEqual(['eper']);
    expect(replaced).toEqual([]);
  });
});
