import React, { useEffect, useRef, useState } from 'react';
import { exitFullscreen, fullscreenElement, fullscreenEnabled, onFullscreenChange, requestFullscreen } from '../lib/fullscreen';
import { AlertTriangle, Lightbulb, Lock, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { AppCallout, CaseFile } from '../types';
import { InTitleBar } from './desk/DeskChrome';
import { OpenFileDialog } from './desk/explorer';
import { appDocument, parseAppState, readAppMessage } from '../lib/appSimulation';

interface AppWindowProps {
  value: string;
  onChange: (json: string) => void;
  html: string;
  appName: string;
  // Tips pinned to parts of the app, shown as glowing pop-ups
  callouts?: AppCallout[];
  // On a desktop: its files, which the app can read (praxa.files), and where the app's exports are saved
  files?: CaseFile[];
  onSaveFile?: (f: CaseFile) => void;
  // In a desktop window, which is the app's own: no second frame around it, and Tips and Reset sit in the title bar
  inWindow?: boolean;
}

// A simulated product the candidate works in, framed like a browser window. Its state is saved as they go, and the
// app resumes from it when they come back to the task
export const AppWindow: React.FC<AppWindowProps> = ({ value, onChange, html, appName, callouts, files, onSaveFile, inWindow }) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Full screen: the browser's own where it has one, otherwise the window fills the page (e.g. iPhone Safari)
  const [full, setFull] = useState(false);
  // The page is built once per load: rebuilding it on every save would reload the app under the candidate
  const [doc, setDoc] = useState(() => appDocument(html, parseAppState(value), false, callouts));
  const [error, setError] = useState<string | null>(null);
  // The app asked for a file: the Open window, with the kinds it takes (".csv,.txt"; anything else is every file)
  const [picking, setPicking] = useState<{ accept: string; multiple: boolean } | null>(null);
  const ends = (picking?.accept ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const pickable = (files ?? []).filter((f) => !ends.length || ends.some((x) => !x.startsWith('.')) || ends.some((x) => f.name.toLowerCase().endsWith(x)));
  // Bumped on reset, so the frame reloads even when the page is the same as when it first loaded
  const [loads, setLoads] = useState(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSaveRef = useRef(onSaveFile);
  onSaveRef.current = onSaveFile;
  // The desktop's files go to the app as it loads and whenever they change
  const filesKey = (files ?? []).map((f) => `${f.name}:${f.content.length}`).join('|');
  const sendFiles = () => files && frameRef.current?.contentWindow?.postMessage({ source: 'vetter-files', files: files.map((f) => ({ name: f.name, content: f.content })) }, '*');
  useEffect(() => {
    sendFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filesKey]);
  // A test stored with a library app by reference may open before the app's code has loaded: it starts once it's here
  const started = useRef(!!html);
  useEffect(() => {
    if (started.current || !html) return;
    started.current = true;
    setDoc(appDocument(html, parseAppState(value), false, callouts));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const msg = readAppMessage(e, frameRef.current);
      if (msg?.state) onChangeRef.current(JSON.stringify(msg.state));
      if (msg?.saveFile) onSaveRef.current?.(msg.saveFile);
      if (msg?.pickFile) setPicking(msg.pickFile);
      if (msg?.error) setError(msg.error);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    // The browser's own full screen of this app ended or began; the fallback (inside a full-screen test) stays as it is
    const onChange = () => setFull((was) => (fullscreenElement() === boxRef.current && !!boxRef.current) || (was && !!fullscreenElement()));
    return onFullscreenChange(onChange);
  }, []);

  // Escape leaves the fallback full screen (the browser handles it for its own)
  useEffect(() => {
    if (!full || (fullscreenElement() && fullscreenElement() === boxRef.current)) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const toggleFull = () => {
    if (fullscreenElement() && fullscreenElement() === boxRef.current) {
      exitFullscreen().catch(() => setFull(false));
    } else if (full) {
      setFull(false);
    } else if (fullscreenElement()) {
      // The test is already full screen (it runs that way): the app fills the screen within it, so closing the app's
      // full screen never takes the test out of full screen
      setFull(true);
    } else if (boxRef.current && fullscreenEnabled()) {
      requestFullscreen(boxRef.current).catch(() => setFull(true));
    } else {
      setFull(true);
    }
  };

  const reset = () => {
    if (!window.confirm(`Start ${appName} again from the beginning? Your work in it will be lost.`)) return;
    setError(null);
    onChange('');
    setDoc(appDocument(html, null, false, callouts));
    setLoads((n) => n + 1);
  };

  return (
    <div
      ref={boxRef}
      className={`flex flex-col bg-white overflow-hidden ${full ? 'fixed inset-0 z-[100] w-screen h-[100dvh]' : `h-full ${inWindow ? '' : 'border border-slate-300 rounded-lg shadow-sm'}`}`}
    >
      {picking && (
        <OpenFileDialog
          kind={ends.length && ends.every((x) => x.startsWith('.')) ? `${ends.map((x) => x.slice(1).toUpperCase()).join(', ')} files` : undefined}
          multiple={picking.multiple}
          files={pickable.map((f) => ({ name: f.name, size: f.content.length }))}
          onClose={() => setPicking(null)}
          onPick={(names) => {
            frameRef.current?.contentWindow?.postMessage({ source: 'vetter-picked', files: names.map((n) => pickable.find((f) => f.name === n)!) }, '*');
            setPicking(null);
          }}
        />
      )}
      {inWindow && (
        <InTitleBar>
          {!!callouts?.length && (
            <button onClick={() => frameRef.current?.contentWindow?.postMessage({ source: 'vetter-tips' }, '*')} className="h-6 px-2 rounded hover:bg-black/10 flex items-center gap-1 text-[11px] text-[#424242]" title="Show the tips on the app again">
              <Lightbulb className="w-3 h-3" />
              Tips
            </button>
          )}
          <button onClick={reset} className="h-6 px-2 rounded hover:bg-black/10 flex items-center gap-1 text-[11px] text-[#424242]" title="Start the app again from the beginning">
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </InTitleBar>
      )}
      {!inWindow && <div className="h-9 px-3 flex items-center gap-3 bg-slate-100 border-b border-slate-200 shrink-0">
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-300" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-300" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-300" />
        </div>
        <div className="flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-0.5 bg-white border border-slate-200 rounded-md text-[11px] text-slate-500">
          <Lock className="w-3 h-3 shrink-0" />
          <span className="truncate">{appName} &middot; practice workspace</span>
        </div>
        {!!callouts?.length && (
          <button
            onClick={() => frameRef.current?.contentWindow?.postMessage({ source: 'vetter-tips' }, '*')}
            className="flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900"
            title="Show the tips on the app again"
          >
            <Lightbulb className="w-3 h-3" />
            Tips
          </button>
        )}
        {!full && <span className="hidden md:inline text-[11px] text-slate-500 whitespace-nowrap">Full screen for the full experience</span>}
        <button
          onClick={toggleFull}
          className="flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900"
          title={full ? 'Leave full screen (Esc)' : 'Open the app full screen'}
        >
          {full ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          {full ? 'Exit full screen' : 'Full screen'}
        </button>
        <button onClick={reset} className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900" title="Start the app again">
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>}
      {error && (
        <div className="px-3 py-1.5 bg-indigo-50 border-b border-slate-200 text-[11px] text-slate-800 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Part of the app stopped working ({error}). Your saved work is kept; Reset starts it again.</span>
        </div>
      )}
      {/* No same-origin, forms, popups or navigation: the app can run its own code and nothing else */}
      {html ? (
        <iframe key={loads} ref={frameRef} title={appName} srcDoc={doc} sandbox="allow-scripts" onLoad={sendFiles} className="flex-1 w-full border-0 bg-white" />
      ) : (
        <div className="flex-1 grid place-items-center text-sm text-slate-500" role="status">
          Loading {appName}…
        </div>
      )}
    </div>
  );
};
