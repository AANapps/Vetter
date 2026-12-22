import { expect, test } from 'vitest';
import { convert, formatMoney, localCurrency } from './currency';

const inZone = (zone: string) => {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    return localCurrency();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
};

test('the currency follows the time zone', () => {
  expect(inZone('Australia/Sydney')).toBe('AUD');
  expect(inZone('Australia/Perth')).toBe('AUD');
  expect(inZone('Europe/London')).toBe('GBP');
});

test('pound prices show as tidy Australian dollars', () => {
  expect([10, 25, 50, 99].map((n) => formatMoney(convert(n, 'GBP', 'AUD'), 'AUD'))).toEqual(['$19', '$48', '$97', '$190']);
});
