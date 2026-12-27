// Splits a script into coloured pieces for the query editor. The pieces joined together are always the script itself
export type SqlPiece = { text: string; kind: 'word' | 'fn' | 'text' | 'number' | 'comment' | 'plain' };

const WORDS = new Set(
  'select from where group by order having join left right inner outer full cross on as and or not in is null like between case when then else end distinct union all except intersect limit offset create view table index insert into values update set delete drop alter add primary key references with over partition rows range exists asc desc if temp temporary replace unique default check foreign constraint begin commit rollback cast using recursive glob collate pragma explain filter'.split(' ')
);

export function sqlPieces(sql: string): SqlPiece[] {
  const out: SqlPiece[] = [];
  const re = /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:[^']|'')*(?:'|$))|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|(\s+|[^\sA-Za-z_])/g;
  for (const m of sql.matchAll(re)) {
    const [text, comment, quoted, number, word] = m;
    const kind = comment ? 'comment' : quoted ? 'text' : number ? 'number' : word ? (WORDS.has(word.toLowerCase()) ? 'word' : /^\s*\(/.test(sql.slice(m.index + text.length, m.index + text.length + 3)) ? 'fn' : 'plain') : 'plain';
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ text, kind });
  }
  return out;
}
