import { afterEach, describe, expect, it } from 'vitest';
import { builtSims, monthWindow, simCover, simRequest } from './simLimit';
import { PLANS, applyTiers, planInfo, priceCents } from './plans';

const at = (iso: string) => Date.parse(iso) / 1000;

describe('monthWindow', () => {
  it('leaves a monthly period alone', () => {
    const p = { start: at('2026-12-10'), end: at('2027-01-10') };
    expect(monthWindow(p, at('2026-12-24'))).toEqual(p);
  });
  it('splits a year into its months', () => {
    const p = { start: at('2026-12-10'), end: at('2027-12-10') };
    expect(monthWindow(p, at('2026-12-24'))).toEqual({ start: at('2026-12-10'), end: at('2027-01-10') });
    expect(monthWindow(p, at('2027-03-10'))).toEqual({ start: at('2027-03-10'), end: at('2027-04-10') });
    expect(monthWindow(p, at('2027-12-09'))).toEqual({ start: at('2027-11-10'), end: at('2027-12-10') });
  });
  it('uses the last day of a shorter month', () => {
    const p = { start: at('2027-01-31'), end: at('2028-01-31') };
    expect(monthWindow(p, at('2027-03-01'))).toEqual({ start: at('2027-02-28'), end: at('2027-03-31') });
  });
});

describe('custom simulations', () => {
  it('counts each one once, oldest first, from the start of the period', () => {
    const e = (id: string, created: number, customSim?: string) => ({ id, created, ...(customSim && { metadata: { customSim } }) });
    expect(builtSims([e('5', 50, 'b'), e('4', 40), e('3', 30, 'a'), e('2', 20, 'a'), e('1', 5, 'old')], 10)).toEqual(['a', 'b']);
  });
  it('covers up to the limit, then the rest are extra; a retry of an included one stays included', () => {
    expect(simCover([], 2, 'a')).toBe('included');
    expect(simCover(['a', 'b'], 2, 'b')).toBe('included');
    expect(simCover(['a', 'b'], 2, 'c')).toBe('extra');
    expect(simCover(['a', 'b', 'c'], 2, 'c')).toBe('extra');
    expect(simCover([], 0, 'a')).toBe('none');
    expect(simCover(['a'], Infinity, 'b')).toBe('included');
  });
  it('gives every stage of one simulation the same key, and only its first starts it', () => {
    const base = { jobTitle: 'Bookkeeper', brief: 'Month end', plan: { title: 'Bookkeeper day' } };
    const world = simRequest('write-job-sim', { ...base, stage: 'world' });
    const script = simRequest('write-job-sim', { ...base, stage: 'script' });
    expect(world).toMatchObject({ planning: false, starts: true, change: false });
    expect(script).toMatchObject({ key: (world as { key: string }).key, starts: false });
    expect(simRequest('write-job-sim', { ...base, stage: 'world', current: {} })).toMatchObject({ starts: false, change: true });
  });
  it('spots planning a new simulation, not training or a change', () => {
    expect(simRequest('plan-test', { kind: 'simulation' })).toEqual({ planning: true });
    expect(simRequest('plan-test', { kind: 'training' })).toBeNull();
    expect(simRequest('plan-test', { kind: 'simulation', draft: {} })).toBeNull();
    expect(simRequest('map-agent', {})).toBeNull();
  });
});

describe('price list', () => {
  afterEach(() => applyTiers(null));
  it('charges the agreed Australian prices, in cents', () => {
    expect((['starter', 'growth', 'scale'] as const).map((p) => [priceCents(p, 'month'), priceCents(p, 'year')])).toEqual([
      [29900, 299000],
      [39900, 396000],
      [99000, 990000],
    ]);
    expect(priceCents('per-job', 'month')).toBe(49900);
  });
  it('keeps the limits of subscriptions sold in pounds', () => {
    expect([planInfo('growth').jobs, planInfo('growth', true).jobs]).toEqual([10, 10]);
    expect([planInfo('starter').jobs, planInfo('scale').jobs]).toEqual([2, Infinity]);
    expect(planInfo('starter', true)).toMatchObject({ jobs: 3, customSims: Infinity });
  });
  it('makes the year ten months when only the month is changed', () => {
    applyTiers({ growth: { monthly: 450 } });
    expect(PLANS.growth.yearly).toBe(4500);
    expect(PLANS.starter.yearly).toBe(2990);
  });
});
