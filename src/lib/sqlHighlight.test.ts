import { describe, expect, it } from 'vitest';
import { sqlPieces } from './sqlHighlight';

describe('sqlPieces', () => {
  it('never loses or changes a character', () => {
    for (const sql of ["SELECT strftime('%Y-%m', d) AS m, 1.5x, [a b], \"q\" -- it's\nFROM t WHERE n='O''Brien' /* open", '', '£$€ 日本 \t\n;;', "'unclosed", '3abc _x9 1.2.3'])
      expect(sqlPieces(sql).map((p) => p.text).join('')).toBe(sql);
  });
  it('tells keywords, functions, text and comments apart', () => {
    const kinds = Object.fromEntries(sqlPieces("SELECT COUNT(*) FROM t WHERE a = 'from' -- where").map((p) => [p.text.trim(), p.kind]));
    expect(kinds).toMatchObject({ SELECT: 'word', COUNT: 'fn', "'from'": 'text', '-- where': 'comment' });
  });
});
