import React, { useEffect, useRef, useState } from 'react';
import { PanelLeftOpen } from 'lucide-react';

/**
 * A secondary menu beside the main one, the same everywhere (user, 2026-12-18: "same as the agent/company map menu",
 * with the main menu's hover flow): on wide screens a full-height white rail of icons right of the main menu that
 * slides open over the page while the pointer is on it (the main menu's timing: opens after 120ms, closes 200ms after
 * the pointer leaves, 200ms slide). Keyboard users open it by tabbing in. Phones and tablets get the page's own menu.
 *
 * Fixed beside the main menu by default (pages then keep room with RAIL_ROOM); `inline` fills its place in a
 * full-height page (the Company Map).
 */
export const RAIL_ROOM = 'lg:pl-8';

export function useHover() {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const later = (v: boolean) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(v), v ? 120 : 200);
  };
  return {
    open,
    close: () => (window.clearTimeout(timer.current), setOpen(false)),
    bind: {
      onMouseEnter: () => later(true),
      onMouseLeave: () => later(false),
      onFocus: (e: React.FocusEvent) => (e.target as HTMLElement).matches(':focus-visible') && setOpen(true),
      onBlur: (e: React.FocusEvent<HTMLElement>) => !e.currentTarget.contains(e.relatedTarget as Node) && !e.currentTarget.matches(':hover') && later(false),
    },
  };
}

export const HoverRail: React.FC<{
  // The heading shown when open (the Company Map's says Operations)
  label: string;
  // The menu, drawn collapsed (icons only) or open; close() shuts it after a pick
  children: (collapsed: boolean, close: () => void) => React.ReactNode;
  // Under the items when open (notes, a button)
  footer?: React.ReactNode;
  // Keeps it open (e.g. while typing into it)
  hold?: boolean;
  inline?: boolean;
}> = ({ label, children, footer, hold, inline }) => {
  const h = useHover();
  const collapsed = !(h.open || hold);
  const nav = (
    <nav
      aria-label={label}
      {...h.bind}
      className={`${inline ? 'absolute inset-y-0 left-0' : 'fixed inset-y-0 left-16'} z-30 flex flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width,box-shadow] duration-200 ease-out ${
        collapsed ? 'w-12' : 'w-52 shadow-2xl shadow-slate-900/15'
      }`}
    >
      <div className={`flex items-center h-11 shrink-0 border-b border-slate-200 ${collapsed ? 'justify-center' : 'px-3'}`}>
        {collapsed ? <PanelLeftOpen className="w-4 h-4 text-slate-400" aria-hidden /> : <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap truncate">{label}</span>}
      </div>
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-1.5">{children(collapsed, h.close)}</div>
      {!collapsed && footer && <div className="p-3 border-t border-slate-200 text-[10.5px] leading-relaxed text-slate-500 space-y-2">{footer}</div>}
    </nav>
  );
  return inline ? <div className="relative w-12 shrink-0">{nav}</div> : <div className="hidden lg:block">{nav}</div>;
};

// A group heading when open, a thin line when collapsed
export const RailGroup: React.FC<{ collapsed: boolean; label: string }> = ({ collapsed, label }) =>
  collapsed ? (
    <div className="h-5 mx-3 flex items-center" aria-hidden="true">
      <span className="w-full border-t border-slate-200" />
    </div>
  ) : (
    <div className="h-7 flex items-end pb-1 px-3 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">{label}</div>
  );

// One item, as the Company Map's
export const RailItem: React.FC<{
  collapsed: boolean;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active?: boolean;
  count?: number;
  alert?: boolean;
  tone?: string;
  // Small text at the end when open ("Soon")
  note?: React.ReactNode;
  onClick: () => void;
}> = ({ collapsed, icon: Icon, label, active, count, alert, tone, note, onClick }) => (
  <button
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    aria-label={collapsed ? label : undefined}
    title={collapsed ? label : undefined}
    className={`relative w-full flex items-center gap-2.5 h-8 text-[12.5px] ${collapsed ? 'justify-center' : 'px-3'} ${
      active ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
    }`}
  >
    <Icon className={`w-4 h-4 shrink-0 ${tone ?? ''}`} />
    {!collapsed && <span className="flex-1 text-left truncate whitespace-nowrap">{label}</span>}
    {alert && (collapsed ? <span className="absolute top-1.5 right-3 w-1.5 h-1.5 rounded-full bg-rose-500" aria-hidden="true" /> : <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />)}
    {!collapsed && !!count && <span className="shrink-0 text-[10.5px] tabular-nums text-slate-400">{count}</span>}
    {!collapsed && note}
  </button>
);
