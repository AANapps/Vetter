// The tools Corprax Work connects to, as names flowing right to left on the company page (user, 2026-12-02). Each
// name is set in a free font close to that company's own type, in muted grey: names, not logos, so nothing looks like
// an official badge or a partnership. The connections are read-only and in beta (server/connectors.ts).
import React, { useEffect, useRef } from 'react';
import { useInView } from 'motion/react';

// colour: the tool's own brand colour, for the candidate strip (user, 2026-12-08); without one the name is muted grey
type Tool = { name: string; font: string; weight: number; tracking?: string; lower?: boolean; colour?: string; darkColour?: string };

const TOOLS: Tool[] = [
  { name: 'HubSpot', font: "'Lexend Deca'", weight: 600 },
  { name: 'Slack', font: "'Lato'", weight: 900, tracking: '-0.02em' },
  { name: 'Google Sheets', font: "'Product Sans', 'Google Sans', 'Poppins'", weight: 500 },
  { name: 'Outlook', font: "'Segoe UI', 'Selawik', 'Open Sans'", weight: 600 },
  { name: 'monday.com', font: "'Poppins'", weight: 600, lower: true },
  { name: 'Salesforce', font: "'Salesforce Sans', 'Nunito Sans'", weight: 700 },
  { name: 'Notion', font: "'Inter'", weight: 700, tracking: '-0.03em' },
  { name: 'Microsoft Teams', font: "'Segoe UI', 'Selawik', 'Open Sans'", weight: 600 },
  { name: 'Shopify', font: "'Work Sans'", weight: 700 },
  { name: 'Xero', font: "'Montserrat'", weight: 600, lower: true },
  { name: 'Asana', font: "'DM Sans'", weight: 600, lower: true },
  { name: 'Airtable', font: "'Inter'", weight: 600 },
  { name: 'Jira', font: "'Roboto'", weight: 700 },
  { name: 'Zendesk', font: "'Nunito Sans'", weight: 700, lower: true },
  { name: 'QuickBooks', font: "'Nunito'", weight: 700 },
  { name: 'Google Drive', font: "'Product Sans', 'Google Sans', 'Poppins'", weight: 500 },
];

// The candidate page's strip: tools Corprax's tests cover (src/data), in the same style
export const CANDIDATE_TOOLS: Tool[] = [
  { name: 'Excel', font: "'Segoe UI', 'Selawik', 'Open Sans'", weight: 600, colour: '#217346' },
  { name: 'SQL', font: "'JetBrains Mono'", weight: 600, colour: '#336791', darkColour: '#7fa7cf' },
  { name: 'Python', font: "'Nunito'", weight: 700, colour: '#3776AB' },
  { name: 'Power BI', font: "'Segoe UI', 'Selawik', 'Open Sans'", weight: 600, colour: '#D9A400' },
  { name: 'JavaScript', font: "'JetBrains Mono'", weight: 600, colour: '#C9A800' },
  { name: 'Tableau', font: "'Montserrat'", weight: 600, colour: '#E97627' },
  { name: 'React', font: "'Inter'", weight: 700, colour: '#149ECA' },
  { name: 'Git', font: "'Roboto'", weight: 700, colour: '#F05032' },
  { name: 'Word', font: "'Segoe UI', 'Selawik', 'Open Sans'", weight: 600, colour: '#2B579A', darkColour: '#7ea6e6' },
];

// The look-alike fonts, loaded only on this page
const FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Lexend+Deca:wght@600&family=Lato:wght@900&family=Poppins:wght@500;600&family=Open+Sans:wght@600&family=Nunito+Sans:wght@700&family=Inter:wght@600;700&family=Work+Sans:wght@700&family=Montserrat:wght@600&family=DM+Sans:wght@600&family=Roboto:wght@700&family=Nunito:wght@700&display=swap';

export const IntegrationsMarquee: React.FC<{ tools?: Tool[]; lead?: string }> = ({ tools = TOOLS, lead = 'Connects with' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  useEffect(() => {
    if (document.querySelector(`link[href="${FONTS_URL}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONTS_URL;
    document.head.appendChild(link);
  }, []);
  return (
    <div ref={ref} className="ai-marquee-mask overflow-hidden">
      <p className="sr-only">
        {lead} {tools.map((t) => t.name).join(', ')}.
      </p>
      <div className="ai-marquee items-center py-2" data-paused={!inView} style={{ animationDuration: `${Math.max(30, tools.length * 3.5)}s` }} aria-hidden="true">
        {[...tools, ...tools].map((t, i) => (
          <span
            key={i}
            className={`shrink-0 px-7 text-2xl sm:text-[1.7rem] transition-opacity whitespace-nowrap ${t.colour ? 'tool-name opacity-90 hover:opacity-100' : 'text-slate-400 hover:text-slate-700'}`}
            style={{ fontFamily: `${t.font}, system-ui, sans-serif`, fontWeight: t.weight, letterSpacing: t.tracking, textTransform: t.lower ? 'lowercase' : undefined, ...(t.colour && { '--tool': t.colour, '--tool-dark': t.darkColour ?? t.colour }) } as React.CSSProperties}
          >
            {t.name}
          </span>
        ))}
      </div>
    </div>
  );
};
