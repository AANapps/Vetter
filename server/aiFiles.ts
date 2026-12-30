import Anthropic from '@anthropic-ai/sdk';

// Files a candidate attached for an AI to read (src/lib/aiFiles.ts), as the model takes them: words as a document, a PDF
// or a picture as itself. What doesn't fit is said, never dropped quietly
export interface SentFile {
  name: string;
  text?: string;
  data?: string;
  mediaType?: string;
}

const MAX_FILE = 80_000;
const MAX_ALL = 300_000;
const MAX_DATA = 4_000_000;
const IMAGES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;

type FileBlock = Anthropic.DocumentBlockParam | Anthropic.ImageBlockParam | Anthropic.TextBlockParam;

// One allowance for a whole request
export class FileRoom {
  private left = MAX_ALL;
  private data = MAX_DATA;

  blocks(files: unknown): FileBlock[] {
    return (Array.isArray(files) ? (files as SentFile[]) : []).slice(0, 20).flatMap((f): FileBlock[] => {
      const title = String(f?.name ?? 'file').slice(0, 200);
      if (typeof f?.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(f.data)) {
        if (f.data.length > this.data) return [{ type: 'text' as const, text: `[${title} was too big to read]` }];
        this.data -= f.data.length;
        const image = IMAGES.find((m) => m === f.mediaType);
        if (image) return [{ type: 'text' as const, text: `[Picture: ${title}]` }, { type: 'image' as const, source: { type: 'base64' as const, media_type: image, data: f.data } }];
        if (f.mediaType === 'application/pdf') return [{ type: 'document' as const, title, source: { type: 'base64' as const, media_type: 'application/pdf' as const, data: f.data } }];
      }
      return [{ type: 'document' as const, title, source: { type: 'text' as const, media_type: 'text/plain' as const, data: this.text(f) } }];
    });
  }

  text(f: SentFile): string {
    const all = String(f?.text ?? '');
    const max = Math.min(MAX_FILE, this.left);
    this.left -= Math.min(all.length, max);
    if (!all.trim()) return '(This file is empty.)';
    return all.length > max ? `${all.slice(0, max)}\n(Only the first ${max} of this file's ${all.length} characters are here. Say so if it matters to the answer.)` : all;
  }
}
