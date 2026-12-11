import React, { useEffect, useRef, useState } from 'react';

/**
 * An AI reply written out quickly, as if typed live (like Claude's chat): only a reply that has just arrived; one shown
 * again (a refresh, an earlier chat) appears whole. Long replies speed up so none takes much over 1.5 seconds.
 */
export const TypeOut: React.FC<{ text: string; animate?: boolean; className?: string; onDone?: () => void }> = ({ text, animate, className, onDone }) => {
  const [shown, setShown] = useState(animate ? 0 : text.length);
  const done = useRef(!animate);
  useEffect(() => {
    if (!animate) {
      setShown(text.length);
      return;
    }
    let n = 0;
    const step = typingStep(text);
    let raf = 0;
    const tick = () => {
      n = Math.min(text.length, n + step);
      setShown(n);
      if (n < text.length) raf = requestAnimationFrame(tick);
      else if (!done.current) {
        done.current = true;
        onDone?.();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, animate]);
  const typing = shown < text.length;
  return (
    <p className={className} aria-live="polite">
      {typing ? text.slice(0, shown) : text}
      {typing && <span className="ai-caret" aria-hidden="true" />}
    </p>
  );
};

/**
 * Which messages of a chat have just arrived: one or two added to the end since the last render (a reply, or a message
 * and its reply). A chat loaded all at once (a refresh, an earlier chat) has none, and a chat that got shorter (a new
 * chat) starts again.
 */
export function useFreshMessages(length: number): (index: number) => boolean {
  const prev = useRef(length);
  const fresh = useRef(new Set<number>());
  if (length < prev.current) fresh.current = new Set();
  else if (length > prev.current && length - prev.current <= 2) fresh.current.add(length - 1);
  prev.current = length;
  return (i) => fresh.current.has(i);
}

// Characters added per frame, and how long writing a text out takes (about 60 frames a second)
const typingStep = (text: string) => Math.max(2, Math.ceil(text.length / 90));
export const typingMs = (text: string) => Math.ceil(text.length / typingStep(text)) * 17;
