import { CaseFile } from '../../types';
import { cleanHtml } from '../../lib/deskData';

// A copy of what an app's window shows, as a file: so work in any app (a help desk, an ads manager, a cloud console) can
// be saved to Files and attached to an email or a chat, whether or not the app has an export of its own.

// A picture bigger than this is kept as its words and tables instead: the whole desktop is stored with the answer
const MAX_PICTURE = 60_000;
const WAIT_MS = 2000;

const doc = (name: string, html: string): CaseFile => ({ name: `${name}.html`, content: `<h1>${name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</h1>${cleanHtml(html)}` });

export async function copyOfWindow(body: HTMLElement, label: string): Promise<CaseFile> {
  const name = label.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'App';
  const frame = body.querySelector('iframe');
  if (frame) {
    // An app in a frame makes its own copy (src/lib/appSimulation.ts), as the desktop can't see inside it
    const copy = await new Promise<{ picture: string; html: string } | null>((done) => {
      const finish = (v: { picture: string; html: string } | null) => {
        clearTimeout(timer);
        window.removeEventListener('message', on);
        done(v);
      };
      const on = (e: MessageEvent) => {
        if (e.source !== frame.contentWindow || e.data?.source !== 'vetter-app' || !e.data.copy) return;
        finish({ picture: String(e.data.copy.picture ?? ''), html: String(e.data.copy.html ?? '') });
      };
      const timer = setTimeout(() => finish(null), WAIT_MS);
      window.addEventListener('message', on);
      frame.contentWindow?.postMessage({ source: 'vetter-copy' }, '*');
    });
    if (!copy) throw new Error('The app didn’t answer');
    return /^<svg/.test(copy.picture) && copy.picture.length <= MAX_PICTURE ? { name: `${name}.svg`, content: copy.picture } : doc(name, copy.html.slice(0, MAX_PICTURE * 4));
  }
  const clone = body.cloneNode(true) as HTMLElement;
  // What was typed or picked isn't in the page's HTML, so it's written in
  const now = body.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select');
  clone.querySelectorAll('input, textarea, select').forEach((el, i) => {
    const was = now[i];
    const value = was instanceof HTMLSelectElement ? was.selectedOptions[0]?.text ?? '' : was instanceof HTMLInputElement && /^(checkbox|radio)$/.test(was.type) ? (was.checked ? '☑ ' : '☐ ') : was.type === 'password' || was.type === 'file' ? '' : was.value;
    const span = document.createElement('span');
    span.textContent = value;
    el.replaceWith(span);
  });
  return doc(name, clone.innerHTML);
}
