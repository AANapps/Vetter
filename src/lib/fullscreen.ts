// Full screen in every browser that has it. Safari before 16.4 (Mac) and Safari on iPad only offer the webkit-prefixed
// versions; iPhone Safari has no full screen for pages at all (only for videos), so `fullscreenEnabled()` is false there.

type WebkitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = () => document as WebkitDocument;

export const fullscreenEnabled = (): boolean =>
  typeof document !== 'undefined' && !!(document.fullscreenEnabled || doc().webkitFullscreenEnabled);

export const fullscreenElement = (): Element | null =>
  typeof document === 'undefined' ? null : document.fullscreenElement ?? doc().webkitFullscreenElement ?? null;

/** Asks for full screen (call it straight from a click). Rejects when the browser refuses or can't. */
export const requestFullscreen = (el: HTMLElement = document.documentElement): Promise<void> => {
  const e = el as WebkitElement;
  try {
    if (e.requestFullscreen) return e.requestFullscreen();
    // The prefixed call returns nothing in older Safari: settle once the change event says whether it worked
    if (e.webkitRequestFullscreen) {
      return new Promise((resolve, reject) => {
        const done = () => {
          document.removeEventListener('webkitfullscreenchange', done);
          document.removeEventListener('webkitfullscreenerror', done);
          if (fullscreenElement()) resolve();
          else reject(new Error('Full screen refused'));
        };
        document.addEventListener('webkitfullscreenchange', done);
        document.addEventListener('webkitfullscreenerror', done);
        const r = e.webkitRequestFullscreen!();
        if (r && typeof (r as Promise<void>).then === 'function') (r as Promise<void>).catch(done);
      });
    }
  } catch (err) {
    return Promise.reject(err);
  }
  return Promise.reject(new Error('Full screen not available'));
};

export const exitFullscreen = (): Promise<void> => {
  try {
    if (!fullscreenElement()) return Promise.resolve();
    if (document.exitFullscreen) return document.exitFullscreen();
    const r = doc().webkitExitFullscreen?.();
    return r && typeof (r as Promise<void>).then === 'function' ? (r as Promise<void>) : Promise.resolve();
  } catch (err) {
    return Promise.reject(err);
  }
};

/** Listens for full screen starting or ending, prefixed or not. Returns the unsubscribe. */
export const onFullscreenChange = (fn: () => void): (() => void) => {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
  return () => {
    document.removeEventListener('fullscreenchange', fn);
    document.removeEventListener('webkitfullscreenchange', fn);
  };
};
