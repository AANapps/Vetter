import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { docxText, payloadFor, pptxText, xlsxText } from './documentText';

const fixture = (name: string) => {
  const b = readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

describe('reading uploaded documents', () => {
  it('reads Word text with paragraphs, tabs and entities', async () => {
    const t = await docxText(fixture('org.docx'));
    expect(t).toContain('Refund policy\n');
    expect(t).toContain('Refunds over &pound;250 need\tCFO approval.');
  });
  it('reads Excel sheets: shared, rich, inline and number cells', async () => {
    expect(await xlsxText(fixture('systems.xlsx'))).toBe('Sheet 1\nSystem\tOwner\tUsers\nHelpdesk\tSupport team\t12');
  });
  it('reads PowerPoint slides in order (stored, not deflated)', async () => {
    expect(await pptxText(fixture('deck.pptx'))).toBe('Slide 1\nOnboarding\nStep one\n\nSlide 2\nSecond');
  });
  it('sends PDFs and images as files, CSV as text, and refuses unknown types', async () => {
    const pdf = await payloadFor('a.pdf', 'pdf', new TextEncoder().encode('%PDF-1.4').buffer as ArrayBuffer);
    expect(pdf.mediaType).toBe('application/pdf');
    expect(atob(pdf.data!)).toBe('%PDF-1.4');
    const csv = await payloadFor('a.csv', 'csv', new TextEncoder().encode('a,b\r\n1,2').buffer as ArrayBuffer);
    expect(csv.text).toBe('a,b\n1,2');
    await expect(payloadFor('a.exe', 'exe', new ArrayBuffer(1))).rejects.toThrow(/can't read/);
  });
});
