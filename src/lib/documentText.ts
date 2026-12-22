/**
 * Turns a company's uploaded file into what the extraction endpoint (server/extractModel.ts) reads: PDFs and images
 * are sent as they are (Claude reads them, diagrams included); Word, Excel and PowerPoint files are unzipped here and
 * their text sent; CSV, text, Markdown and JSON as text. No library: Office files are zips of XML, and browsers can
 * inflate zip entries themselves (DecompressionStream).
 */

export interface DocumentPayload {
  fileName: string;
  mediaType: string;
  text?: string;
  data?: string;
}

export const ACCEPTED = '.pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.json,.png,.jpg,.jpeg,.webp,.gif';
const IMAGE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const MAX_BYTES = 3_000_000;
const MAX_TEXT = 60000;

const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';

export async function readDocument(file: File): Promise<DocumentPayload> {
  const e = ext(file.name);
  const buf = await file.arrayBuffer();
  return payloadFor(file.name, e, buf);
}

export async function payloadFor(fileName: string, e: string, buf: ArrayBuffer): Promise<DocumentPayload> {
  if (e === 'pdf' || IMAGE[e]) {
    if (buf.byteLength > MAX_BYTES) throw new Error(`${fileName} is over 3MB. Try a smaller file or split it.`);
    return { fileName, mediaType: e === 'pdf' ? 'application/pdf' : IMAGE[e], data: base64(buf) };
  }
  let text: string;
  if (e === 'docx') text = await docxText(buf);
  else if (e === 'xlsx') text = await xlsxText(buf);
  else if (e === 'pptx') text = await pptxText(buf);
  else if (['csv', 'tsv', 'txt', 'md', 'json'].includes(e)) text = new TextDecoder().decode(buf);
  else throw new Error(`Corprax can't read .${e} files yet. Try PDF, Word, Excel, PowerPoint, CSV, text or an image.`);
  text = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error(`${fileName} has no text Corprax could read.`);
  return { fileName, mediaType: 'text/plain', text: text.slice(0, MAX_TEXT) };
}

function base64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// --- Zip --------------------------------------------------------------------------------------------------------

export async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Record<string, string>> {
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('That file is damaged or not an Office document.');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = new Uint8Array(buf, start, size);
    const bytes = method === 0 ? raw : method === 8 ? await inflate(raw) : null;
    if (bytes) out[name] = new TextDecoder().decode(bytes);
  }
  return out;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// --- Office XML ---------------------------------------------------------------------------------------------------

const entities = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
const strip = (xml: string) => entities(xml.replace(/<[^>]+>/g, ''));
const byNumber = (a: string, b: string) => Number(a.match(/(\d+)\.xml$/)?.[1] ?? 0) - Number(b.match(/(\d+)\.xml$/)?.[1] ?? 0);

export async function docxText(buf: ArrayBuffer): Promise<string> {
  const files = await unzip(buf, (n) => n === 'word/document.xml');
  const xml = files['word/document.xml'];
  if (!xml) throw new Error('That Word file has no document text.');
  return strip(xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<\/w:tc>/g, '\t'));
}

export async function xlsxText(buf: ArrayBuffer): Promise<string> {
  const files = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = [...(files['xl/sharedStrings.xml'] ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => strip(m[1]));
  const sheets = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort(byNumber);
  return sheets
    .map((name, i) => {
      const rows = [...files[name].matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
        [...r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
          .map((c) => {
            const attrs = c[1];
            const inner = c[2] ?? '';
            if (/t="s"/.test(attrs)) return shared[Number(inner.match(/<v>(\d+)<\/v>/)?.[1])] ?? '';
            if (/t="inlineStr"/.test(attrs)) return strip(inner);
            return entities(inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '');
          })
          .join('\t')
      );
      return `Sheet ${i + 1}\n${rows.join('\n')}`;
    })
    .join('\n\n');
}

// A workbook's first sheet as a table, each cell in its own column (blank cells are left out of the file, so a cell's
// column comes from its address)
export async function xlsxRows(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  // Text only from <t>, without the reading aids (<rPh>) some languages add
  const textOf = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => entities(m[1])).join('');
  const shared = [...(files['xl/sharedStrings.xml'] ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  const first = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort(byNumber)[0];
  if (!first) throw new Error('That Excel file has no sheets.');
  return [...files[first].matchAll(/<row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((r) => {
    const row: string[] = [];
    for (const [, attrs, inner = ''] of (r[1] ?? '').matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const letters = attrs?.match(/\br="([A-Z]+)\d+"/)?.[1];
      const col = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length;
      const v = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1] ?? '';
      while (row.length < col) row.push('');
      row[col] = /\bt="s"/.test(attrs ?? '') ? (shared[Number(v)] ?? '') : /\bt="inlineStr"/.test(attrs ?? '') ? textOf(inner) : entities(v);
    }
    return row;
  });
}

export async function pptxText(buf: ArrayBuffer): Promise<string> {
  const files = await unzip(buf, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  return Object.keys(files)
    .sort(byNumber)
    .map((name, i) => `Slide ${i + 1}\n${[...files[name].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => entities(m[1])).join('\n')}`)
    .join('\n\n');
}
