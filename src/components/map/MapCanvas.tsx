// The Company Map canvas: the interactive graph with its toolbar, filters, legend, command bar, inspector and status
// bar. Reads the company model only; edits and saving are Phase 2.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Command, Funnel, Group, Layers, Maximize, RotateCcw, Search, Waves, X } from 'lucide-react';
import {
  CLASS_LABELS,
  EDGE_KINDS,
  MAP_VIEWS,
  NODE_KINDS,
  VERIFICATION_LABELS,
  connectedIds,
  emptyFilters,
  nodeById,
  searchNodes,
  verificationCounts,
  visibleGraph,
  type CompanyModel,
  type CompanyNode,
  type EdgeKind,
  type EntityClass,
  type MapFilters,
  type MapView,
  type NodeKind,
  type Verification,
} from '../../lib/companyModel';
import { directionFor, groupKeyOf, layoutGraph, nodeSize, type Grouping } from '../../lib/companyMapLayout';
import { NODE_TYPES, type EntityNodeData, type GroupNodeData } from './MapNodes';
import { Inspector, type Selection } from './Inspector';
import { CLASS_COLOURS, EDGE_STYLES, KIND_ICONS, VERIFICATION_COLOURS } from './mapTheme';

export interface ActivityEntry {
  at: string;
  text: string;
}

export interface MapIntent {
  // Set by other areas ("Show on map"): a view, a workflow or department to narrow to, and a node to focus
  view?: MapView;
  workflowId?: string;
  departmentId?: string;
  focusId?: string;
  nonce: number;
}

interface Props {
  model: CompanyModel;
  intent?: MapIntent;
  log: (text: string) => void;
  activity: ActivityEntry[];
}

type FlowNode = Node<EntityNodeData, 'entity'> | Node<GroupNodeData, 'cluster'>;

const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const btn = 'inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[12px] text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent';
const btnOn = 'bg-white/[0.08] text-white border-white/10';

function Canvas({ model, intent, log, activity }: Props) {
  const rf = useReactFlow();
  const [filters, setFilters] = useState<MapFilters>(emptyFilters('all'));
  const [grouping, setGrouping] = useState<Grouping>('none');
  const [animate, setAnimate] = useState(true);
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState<'filters' | 'legend' | 'activity' | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  // Where the person dragged things, per view and grouping, for this session
  const moved = useRef<Record<string, Record<string, { x: number; y: number }>>>({});
  const layoutKey = `${filters.view}:${grouping}`;

  const graph = useMemo(() => visibleGraph(model, filters), [model, filters]);
  const direction = directionFor(filters.view);
  const layout = useMemo(() => layoutGraph(graph, direction, grouping), [graph, direction, grouping]);

  const [entityNodes, setEntityNodes] = useState<Node<EntityNodeData, 'entity'>[]>([]);
  // Fit the map, but never so small that names can't be read: big maps open centred and readable, to pan around
  const fit = useCallback(() => rf.fitView({ padding: 0.12, duration: 300, minZoom: 0.42 }), [rf]);

  // Lay out again whenever what's shown changes
  useEffect(() => {
    const overrides = moved.current[layoutKey] ?? {};
    setEntityNodes(
      graph.nodes.map((n) => {
        const s = nodeSize(n.kind);
        return {
          id: n.id,
          type: 'entity' as const,
          position: overrides[n.id] ?? layout.positions[n.id],
          data: { entity: n, direction, dim: false, focus: false, width: s.width, height: s.height },
          width: s.width,
          height: s.height,
        };
      })
    );
    // Fit to the new layout on the next frame, unless we're about to focus a node
    if (!pendingFocus) requestAnimationFrame(() => fit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  // Selection: dim everything that isn't the selection or one hop from it
  const focusSet = useMemo(() => {
    if (!selection) return null;
    if (selection.type === 'node') return connectedIds(model, selection.id);
    const e = model.edges.find((x) => x.id === selection.id);
    return e ? new Set([e.source, e.target]) : null;
  }, [selection, model]);

  useEffect(() => {
    setEntityNodes((ns) =>
      ns.map((n) => {
        const dim = !!focusSet && !focusSet.has(n.id);
        const focus = !!focusSet && focusSet.has(n.id);
        const selected = selection?.type === 'node' && selection.id === n.id;
        return n.data.dim === dim && n.data.focus === focus && n.selected === selected ? n : { ...n, selected, data: { ...n.data, dim, focus } };
      })
    );
  }, [focusSet, selection]);

  // Focus a node once it is on the canvas
  useEffect(() => {
    if (!pendingFocus) return;
    const n = entityNodes.find((x) => x.id === pendingFocus);
    if (!n) return;
    setPendingFocus(null);
    requestAnimationFrame(() => rf.setCenter(n.position.x + (n.width ?? 200) / 2, n.position.y + (n.height ?? 56) / 2, { zoom: 1.15, duration: 450 }));
  }, [entityNodes, pendingFocus, rf]);

  // Group boxes: where the layout put them, grown to follow members the person drags out
  const groupNodes = useMemo<Node<GroupNodeData, 'cluster'>[]>(() => {
    if (grouping === 'none') return [];
    return layout.groups.map((g) => {
      let x0 = g.x,
        y0 = g.y,
        x1 = g.x + g.width,
        y1 = g.y + g.height;
      for (const n of entityNodes) {
        if (groupKeyOf(n.data.entity, grouping) !== g.key) continue;
        x0 = Math.min(x0, n.position.x - 20);
        y0 = Math.min(y0, n.position.y - 46);
        x1 = Math.max(x1, n.position.x + n.data.width + 20);
        y1 = Math.max(y1, n.position.y + n.data.height + 20);
      }
      const owner = nodeById(model, g.key);
      return {
        id: g.id,
        type: 'cluster' as const,
        position: { x: x0, y: y0 },
        width: x1 - x0,
        height: y1 - y0,
        style: { width: x1 - x0, height: y1 - y0 },
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: -1,
        data: { label: owner?.name ?? g.key, colour: grouping === 'workflow' ? CLASS_COLOURS.process : CLASS_COLOURS.org, dim: !!focusSet },
      };
    });
  }, [entityNodes, grouping, layout.groups, model, focusSet]);

  const nodes: FlowNode[] = useMemo(() => [...groupNodes, ...entityNodes], [groupNodes, entityNodes]);

  const edges: Edge[] = useMemo(
    () =>
      graph.edges.map((e) => {
        const st = EDGE_STYLES[e.kind];
        const touches = !selection || (selection.type === 'edge' ? selection.id === e.id : e.source === selection.id || e.target === selection.id);
        const isSel = selection?.type === 'edge' && selection.id === e.id;
        const showLabel = !!e.label && (e.kind === 'control' || (!!focusSet && touches));
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'smoothstep',
          animated: animate && e.kind === 'data',
          selected: isSel,
          label: showLabel ? e.label : undefined,
          labelStyle: { fill: '#cbd5e1', fontSize: 10.5, fontWeight: 500 },
          labelBgStyle: { fill: '#0b0f17', fillOpacity: 0.95 },
          labelBgPadding: [4, 2] as [number, number],
          labelBgBorderRadius: 3,
          markerEnd: { type: MarkerType.ArrowClosed, color: st.colour, width: 14, height: 14 },
          style: {
            stroke: st.colour,
            strokeWidth: isSel ? st.width + 1.5 : st.width,
            strokeDasharray: st.dash,
            opacity: touches ? 1 : 0.1,
            transition: 'opacity 150ms',
          },
          interactionWidth: 14,
          zIndex: touches && focusSet ? 1 : 0,
        } satisfies Edge;
      }),
    [graph.edges, focusSet, selection, animate]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<FlowNode>[]) => {
      const own = changes.filter((c) => !('id' in c) || !String(c.id).startsWith('group:'));
      setEntityNodes((ns) => applyNodeChanges(own as NodeChange<Node<EntityNodeData, 'entity'>>[], ns));
    },
    []
  );

  const select = useCallback(
    (s: Selection, focus = false) => {
      setSelection(s);
      if (!s) return;
      if (s.type === 'node') {
        const n = nodeById(model, s.id);
        if (n) log(`Selected ${NODE_KINDS[n.kind].label.toLowerCase()} "${n.name}"`);
        if (focus) {
          // Not shown in this view or under these filters: widen until it is
          if (!graph.nodes.some((x) => x.id === s.id)) {
            const kinds = MAP_VIEWS[filters.view].kinds;
            const fits = n && (kinds === 'all' || kinds.includes(n.kind));
            setFilters(emptyFilters(fits ? filters.view : 'all'));
          }
          setPendingFocus(s.id);
        }
      } else {
        const e = model.edges.find((x) => x.id === s.id);
        if (e) log(`Selected ${EDGE_KINDS[e.kind].label.toLowerCase()}: ${nodeById(model, e.source)?.name} → ${nodeById(model, e.target)?.name}`);
        if (focus && e && !(graph.nodes.some((x) => x.id === e.source) && graph.nodes.some((x) => x.id === e.target))) {
          setFilters(emptyFilters('all'));
        }
      }
    },
    [model, graph.nodes, filters.view, log]
  );

  const setView = (view: MapView) => {
    setFilters({ ...emptyFilters(view) });
    setSelection(null);
    log(`Switched to ${MAP_VIEWS[view].label} view`);
  };

  // Another area asked to show something
  useEffect(() => {
    if (!intent) return;
    setFilters({ ...emptyFilters(intent.view ?? 'all'), workflowId: intent.workflowId, departments: intent.departmentId ? [intent.departmentId] : [] });
    if (intent.focusId) {
      setSelection({ type: 'node', id: intent.focusId });
      setPendingFocus(intent.focusId);
    }
  }, [intent]);

  // Keyboard: Ctrl/⌘K opens the command bar, Esc clears, F fits
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const typing = ev.target instanceof HTMLElement && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.target.isContentEditable);
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setPaletteOpen(true);
      } else if (ev.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        else if (panel) setPanel(null);
        else setSelection(null);
      } else if (!typing && ev.key === '/') {
        ev.preventDefault();
        setPaletteOpen(true);
      } else if (!typing && ev.key.toLowerCase() === 'f' && !ev.metaKey && !ev.ctrlKey) {
        fit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, panel, rf]);

  const activeFilterCount = filters.kinds.length + filters.departments.length + filters.verification.length + filters.edgeKinds.length + (filters.workflowId ? 1 : 0);
  const counts = verificationCounts(graph.nodes);
  const workflows = model.nodes.filter((n) => n.kind === 'workflow');
  const departments = model.nodes.filter((n) => n.kind === 'department');
  const viewKinds = (MAP_VIEWS[filters.view].kinds === 'all' ? (Object.keys(NODE_KINDS) as NodeKind[]) : (MAP_VIEWS[filters.view].kinds as NodeKind[])).filter((k) => model.nodes.some((n) => n.kind === k));
  const viewEdges = MAP_VIEWS[filters.view].edges === 'all' ? (Object.keys(EDGE_KINDS) as EdgeKind[]) : (MAP_VIEWS[filters.view].edges as EdgeKind[]);

  return (
    <div className="flex h-full min-h-0">
      <div className="relative flex-1 min-w-0 flex flex-col">
        {/* Toolbar */}
        <div className="flex items-center gap-1 h-11 px-2 border-b border-white/[0.07] bg-[#0e131c] overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0 whitespace-nowrap">
          <div role="tablist" aria-label="Map view" className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/30 border border-white/[0.06]">
            {(Object.keys(MAP_VIEWS) as MapView[]).map((v) => (
              <button key={v} role="tab" aria-selected={filters.view === v} title={MAP_VIEWS[v].blurb} onClick={() => setView(v)} className={`h-6 px-2.5 rounded-md text-[12px] ${filters.view === v ? 'bg-white/[0.1] text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                {MAP_VIEWS[v].label}
              </button>
            ))}
          </div>
          {(filters.view === 'process' || filters.view === 'all') && (
            <select
              aria-label="Workflow"
              value={filters.workflowId ?? ''}
              onChange={(ev) => {
                const id = ev.target.value || undefined;
                setFilters((f) => ({ ...f, workflowId: id }));
                log(id ? `Narrowed to workflow "${nodeById(model, id)?.name}"` : 'Showing all workflows');
              }}
              className="ml-1 h-7 w-44 pl-2 text-[12px]"
            >
              <option value="">All workflows</option>
              {workflows.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex-1" />
          <button className={`${btn} w-9 xl:w-56 justify-start border-white/[0.08] bg-black/20 text-slate-500`} onClick={() => setPaletteOpen(true)} aria-label="Search the map">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline flex-1 text-left">Search the map…</span>
            <kbd className="hidden xl:flex items-center gap-0.5 text-[10px] text-slate-500">
              <Command className="w-3 h-3" />K
            </kbd>
          </button>
          <button className={`${btn} ${panel === 'filters' || activeFilterCount ? btnOn : ''}`} onClick={() => setPanel(panel === 'filters' ? null : 'filters')} aria-expanded={panel === 'filters'}>
            <Funnel className="w-3.5 h-3.5" /> Filters
            {activeFilterCount > 0 && <span className="px-1 rounded bg-cyan-400/20 text-cyan-300 text-[10px]">{activeFilterCount}</span>}
          </button>
          <label className="inline-flex items-center gap-1.5 text-slate-400" title="Group by">
            <Group className="w-3.5 h-3.5" />
            <select
              aria-label="Group by"
              value={grouping}
              onChange={(ev) => {
                setGrouping(ev.target.value as Grouping);
                log(`Grouping: ${ev.target.value}`);
              }}
              className="h-7 pl-2 text-[12px]"
            >
              <option value="none">No grouping</option>
              <option value="department">By department</option>
              <option value="workflow">By workflow</option>
            </select>
          </label>
          <button className={`${btn} ${animate ? btnOn : ''}`} onClick={() => setAnimate((a) => !a)} aria-pressed={animate} title="Animate data flow">
            <Waves className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">Flow</span>
          </button>
          <button className={`${btn} ${panel === 'legend' ? btnOn : ''}`} onClick={() => setPanel(panel === 'legend' ? null : 'legend')} aria-expanded={panel === 'legend'} title="Legend">
            <Layers className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">Legend</span>
          </button>
          <button className={btn} onClick={() => fit()} title="Fit to screen (F)" aria-label="Fit to screen">
            <Maximize className="w-3.5 h-3.5" />
          </button>
          <button
            className={btn}
            onClick={() => {
              delete moved.current[layoutKey];
              setEntityNodes((ns) => ns.map((n) => ({ ...n, position: layout.positions[n.id] })));
              requestAnimationFrame(() => fit());
              log('Reset the layout');
            }}
            title="Reset layout"
            aria-label="Reset layout"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Canvas */}
        <div className="relative flex-1 min-h-0">
          {graph.nodes.length === 0 ? (
            <div className="absolute inset-0 grid place-items-center">
              <div className="text-center">
                <p className="text-sm text-slate-300">Nothing matches these filters.</p>
                <button className="mt-2 text-[12px] text-cyan-300 hover:underline" onClick={() => setFilters(emptyFilters(filters.view))}>
                  Clear filters
                </button>
              </div>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              onNodesChange={onNodesChange}
              onNodeClick={(_, n) => !n.id.startsWith('group:') && select({ type: 'node', id: n.id })}
              onEdgeClick={(_, e) => select({ type: 'edge', id: e.id })}
              onPaneClick={() => setSelection(null)}
              onNodeDragStop={(_, n) => {
                if (n.id.startsWith('group:')) return;
                moved.current[layoutKey] = { ...(moved.current[layoutKey] ?? {}), [n.id]: n.position };
                log(`Moved "${nodeById(model, n.id)?.name}" (this session only)`);
              }}
              nodesConnectable={false}
              elementsSelectable
              colorMode="dark"
              minZoom={0.1}
              maxZoom={2.5}
              proOptions={{ hideAttribution: true }}
              style={{ background: '#0a0d14' }}
              fitView
              fitViewOptions={{ padding: 0.12, minZoom: 0.42 }}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#1e2533" />
              <Controls showInteractive={false} position="bottom-left" className="!shadow-none" />
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                maskColor="rgba(5,8,14,0.7)"
                style={{ background: '#0e131c', border: '1px solid rgba(255,255,255,0.07)', width: 180, height: 120 }}
                nodeColor={(n) => (n.type === 'cluster' ? 'transparent' : CLASS_COLOURS[NODE_KINDS[(n.data as EntityNodeData).entity.kind].cls])}
                nodeStrokeColor={() => 'transparent'}
              />
            </ReactFlow>
          )}

          {/* Demo label, always visible on the canvas */}
          {model.demo && (
            <div className="absolute top-3 left-3 px-2 py-1 rounded-md border border-amber-400/30 bg-amber-400/10 text-[11px] text-amber-200 pointer-events-none">
              Demo data · Halden Cloud is a fictional company
            </div>
          )}

          {panel === 'filters' && (
            <FiltersPanel
              filters={filters}
              setFilters={(f) => {
                setFilters(f);
                log('Changed filters');
              }}
              kinds={viewKinds}
              edgeKinds={viewEdges}
              departments={departments.map((d) => ({ id: d.id, name: d.name }))}
              onClose={() => setPanel(null)}
            />
          )}
          {panel === 'legend' && <LegendPanel onClose={() => setPanel(null)} />}
          {paletteOpen && (
            <CommandPalette
              model={model}
              onClose={() => setPaletteOpen(false)}
              onPickNode={(id) => {
                setPaletteOpen(false);
                select({ type: 'node', id }, true);
              }}
              onPickView={(v) => {
                setPaletteOpen(false);
                setView(v);
              }}
              onPickWorkflow={(id) => {
                setPaletteOpen(false);
                setFilters({ ...emptyFilters('process'), workflowId: id });
                log(`Opened workflow "${nodeById(model, id)?.name}"`);
              }}
            />
          )}
        </div>

        {/* Status bar */}
        <div className="relative flex items-center gap-3 h-7 px-3 border-t border-white/[0.07] bg-[#0e131c] text-[11px] text-slate-400 whitespace-nowrap [&>*]:shrink-0">
          <span>
            <b className="text-slate-200 font-medium">{graph.nodes.length}</b> of {model.nodes.length} entities · <b className="text-slate-200 font-medium">{graph.edges.length}</b> relationships
          </span>
          <span className="w-px h-3 bg-white/10" />
          {(Object.keys(counts) as Verification[]).map((v) => (
            <span key={v} className="flex items-center gap-1" title={VERIFICATION_LABELS[v]}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: VERIFICATION_COLOURS[v] }} />
              {VERIFICATION_LABELS[v]} {counts[v]}
            </span>
          ))}
          <span className="w-px h-3 bg-white/10" />
          <span className="hidden 2xl:inline !shrink truncate text-slate-500">{MAP_VIEWS[filters.view].blurb}</span>
          <div className="flex-1" />
          <button onClick={() => setPanel(panel === 'activity' ? null : 'activity')} className="!shrink min-w-0 truncate max-w-[40%] text-slate-400 hover:text-white" aria-expanded={panel === 'activity'}>
            {activity[0] ? `${activity[0].text} · ${new Date(activity[0].at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'No activity yet'}
          </button>
          {panel === 'activity' && (
            <div className="absolute right-2 bottom-8 z-20 w-80 max-h-72 overflow-y-auto rounded-lg border border-white/10 bg-[#111723] shadow-2xl p-2">
              <div className="px-1 pb-1 text-[10.5px] uppercase tracking-wider text-slate-500">This session's activity (not saved yet: Phase 2)</div>
              {activity.length === 0 ? (
                <p className="px-1 py-2 text-slate-500">Nothing yet.</p>
              ) : (
                activity.map((a, i) => (
                  <div key={i} className="flex gap-2 px-1 py-1 text-[11.5px]">
                    <span className="shrink-0 text-slate-500 tabular-nums">{new Date(a.at).toLocaleTimeString('en-GB')}</span>
                    <span className="text-slate-300">{a.text}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {selection && <Inspector model={model} selection={selection} onSelect={(s) => select(s, true)} onClose={() => setSelection(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

const Popover: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; className?: string }> = ({ title, onClose, children, className }) => (
  <div className={`absolute top-3 right-3 z-20 w-80 max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-lg border border-white/10 bg-[#111723]/98 shadow-2xl ${className ?? ''}`}>
    <div className="sticky top-0 flex items-center justify-between px-3 py-2 border-b border-white/[0.07] bg-[#111723]">
      <span className="text-[12px] font-semibold text-slate-200">{title}</span>
      <button onClick={onClose} aria-label="Close" className="p-0.5 text-slate-500 hover:text-white">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
    {children}
  </div>
);

const FilterChip: React.FC<{ on: boolean; colour?: string; onClick: () => void; children: React.ReactNode }> = ({ on, colour = '#94a3b8', onClick, children }) => (
  <button
    onClick={onClick}
    aria-pressed={on}
    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] transition-colors"
    style={on ? { color: colour, borderColor: `${colour}66`, background: `${colour}14` } : { color: '#64748b', borderColor: 'rgba(255,255,255,0.08)' }}
  >
    {children}
  </button>
);

function FiltersPanel({
  filters,
  setFilters,
  kinds,
  edgeKinds,
  departments,
  onClose,
}: {
  filters: MapFilters;
  setFilters: (f: MapFilters) => void;
  kinds: NodeKind[];
  edgeKinds: EdgeKind[];
  departments: { id: string; name: string }[];
  onClose: () => void;
}) {
  // Empty means "all": every chip looks on, and picking one narrows to it
  const on = <T,>(list: T[], v: T) => list.length === 0 || list.includes(v);
  const pick = <T,>(list: T[], v: T) => (list.length === 0 ? [v] : toggle(list, v));
  const section = (title: string, body: React.ReactNode, clear?: () => void) => (
    <div className="px-3 py-2.5 border-b border-white/[0.05]">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">{title}</span>
        {clear && (
          <button onClick={clear} className="text-[10.5px] text-slate-400 hover:text-white">
            All
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1">{body}</div>
    </div>
  );
  return (
    <Popover title="Filters" onClose={onClose}>
      {section(
        'Entity types',
        kinds.map((k) => {
          const Icon = KIND_ICONS[k];
          return (
            <FilterChip key={k} on={on(filters.kinds, k)} colour={CLASS_COLOURS[NODE_KINDS[k].cls]} onClick={() => setFilters({ ...filters, kinds: pick(filters.kinds, k) })}>
              <Icon className="w-3 h-3" /> {NODE_KINDS[k].plural}
            </FilterChip>
          );
        }),
        filters.kinds.length ? () => setFilters({ ...filters, kinds: [] }) : undefined
      )}
      {section(
        'Departments',
        departments.map((d) => (
          <FilterChip key={d.id} on={on(filters.departments, d.id)} onClick={() => setFilters({ ...filters, departments: pick(filters.departments, d.id) })}>
            {d.name}
          </FilterChip>
        )),
        filters.departments.length ? () => setFilters({ ...filters, departments: [] }) : undefined
      )}
      {section(
        'Verification',
        (Object.keys(VERIFICATION_LABELS) as Verification[]).map((v) => (
          <FilterChip key={v} on={on(filters.verification, v)} colour={VERIFICATION_COLOURS[v]} onClick={() => setFilters({ ...filters, verification: pick(filters.verification, v) })}>
            {VERIFICATION_LABELS[v]}
          </FilterChip>
        )),
        filters.verification.length ? () => setFilters({ ...filters, verification: [] }) : undefined
      )}
      {section(
        'Relationships',
        edgeKinds.map((k) => (
          <FilterChip key={k} on={on(filters.edgeKinds, k)} colour={EDGE_STYLES[k].colour} onClick={() => setFilters({ ...filters, edgeKinds: pick(filters.edgeKinds, k) })}>
            {EDGE_KINDS[k].label}
          </FilterChip>
        )),
        filters.edgeKinds.length ? () => setFilters({ ...filters, edgeKinds: [] }) : undefined
      )}
      <div className="px-3 py-2 flex justify-end">
        <button onClick={() => setFilters(emptyFilters(filters.view))} className="text-[11.5px] text-cyan-300 hover:underline">
          Clear all filters
        </button>
      </div>
    </Popover>
  );
}

function LegendPanel({ onClose }: { onClose: () => void }) {
  const classes = Object.keys(CLASS_LABELS) as EntityClass[];
  return (
    <Popover title="Legend" onClose={onClose}>
      <div className="px-3 py-2.5 border-b border-white/[0.05]">
        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Entities</div>
        {classes.map((c) => (
          <div key={c} className="py-1">
            <div className="flex items-center gap-2 text-[12px] text-slate-200">
              <span
                className={`w-3.5 h-3.5 border ${c === 'human' ? 'rounded-full' : c === 'system' ? 'rounded-[2px]' : 'rounded'}`}
                style={{ borderColor: CLASS_COLOURS[c], background: `${CLASS_COLOURS[c]}22`, outline: c === 'agent' ? `1px solid ${CLASS_COLOURS[c]}55` : undefined, outlineOffset: 2 }}
              />
              {CLASS_LABELS[c]}
            </div>
            <div className="ml-5.5 mt-0.5 flex flex-wrap gap-x-2 text-[10.5px] text-slate-500">
              {(Object.keys(NODE_KINDS) as NodeKind[])
                .filter((k) => NODE_KINDS[k].cls === c)
                .map((k) => {
                  const Icon = KIND_ICONS[k];
                  return (
                    <span key={k} className="inline-flex items-center gap-1">
                      <Icon className="w-3 h-3" />
                      {NODE_KINDS[k].label}
                    </span>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
      <div className="px-3 py-2.5 border-b border-white/[0.05]">
        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Relationships</div>
        {(Object.keys(EDGE_KINDS) as EdgeKind[]).map((k) => (
          <div key={k} className="flex items-center gap-2 py-1 text-[12px] text-slate-200">
            <svg width="34" height="8" className="shrink-0">
              <line x1="0" y1="4" x2="28" y2="4" stroke={EDGE_STYLES[k].colour} strokeWidth={EDGE_STYLES[k].width + 0.5} strokeDasharray={EDGE_STYLES[k].dash} />
              <path d="M27 0 L34 4 L27 8 Z" fill={EDGE_STYLES[k].colour} />
            </svg>
            <span>{EDGE_KINDS[k].label}</span>
            <span className="text-[10.5px] text-slate-500 truncate">{EDGE_KINDS[k].blurb}</span>
          </div>
        ))}
      </div>
      <div className="px-3 py-2.5">
        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Verification</div>
        {(Object.keys(VERIFICATION_LABELS) as Verification[]).map((v) => (
          <div key={v} className="flex items-center gap-2 py-0.5 text-[12px] text-slate-200">
            <span className="w-2 h-2 rounded-full" style={{ background: VERIFICATION_COLOURS[v] }} />
            {VERIFICATION_LABELS[v]}
            <span className="text-[10.5px] text-slate-500">
              {v === 'confirmed' ? 'a person confirmed it' : v === 'inferred' ? 'read from a document or system' : v === 'unverified' ? 'stated, not checked' : 'known to be out of date'}
            </span>
          </div>
        ))}
      </div>
    </Popover>
  );
}

function CommandPalette({
  model,
  onClose,
  onPickNode,
  onPickView,
  onPickWorkflow,
}: {
  model: CompanyModel;
  onClose: () => void;
  onPickNode: (id: string) => void;
  onPickView: (v: MapView) => void;
  onPickWorkflow: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const ql = q.trim().toLowerCase();
  type Item = { key: string; label: string; hint: string; node?: CompanyNode; run: () => void };
  const items = useMemo<Item[]>(() => {
    const views = (Object.keys(MAP_VIEWS) as MapView[])
      .filter((v) => !ql || `view ${MAP_VIEWS[v].label}`.toLowerCase().includes(ql))
      .map((v) => ({ key: `view:${v}`, label: `${MAP_VIEWS[v].label} view`, hint: 'View', run: () => onPickView(v) }));
    const flows = model.nodes
      .filter((n) => n.kind === 'workflow' && (!ql || `open workflow ${n.name}`.toLowerCase().includes(ql)))
      .map((n) => ({ key: `wf:${n.id}`, label: `Open workflow: ${n.name}`, hint: 'Workflow', run: () => onPickWorkflow(n.id) }));
    const found = searchNodes(model, q, 14).map((n) => ({ key: n.id, label: n.name, hint: NODE_KINDS[n.kind].label, node: n, run: () => onPickNode(n.id) }));
    return ql ? [...found, ...flows, ...views] : [...views, ...flows];
  }, [model, q, ql, onPickNode, onPickView, onPickWorkflow]);

  useEffect(() => setActive(0), [q]);

  return (
    <div className="absolute inset-0 z-30 flex justify-center pt-16 bg-black/40" onMouseDown={onClose}>
      <div role="dialog" aria-label="Search the map" className="w-[min(560px,92%)] h-fit max-h-[70%] flex flex-col rounded-xl border border-white/10 bg-[#111723] shadow-2xl overflow-hidden" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-3 border-b border-white/[0.07]">
          <Search className="w-4 h-4 text-slate-500" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => Math.min(a + 1, items.length - 1)));
              else if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => Math.max(a - 1, 0)));
              else if (e.key === 'Enter') items[active]?.run();
              else if (e.key === 'Escape') onClose();
            }}
            placeholder="People, agents, systems, workflows, steps…"
            className="flex-1 h-11 bg-transparent outline-none text-[13.5px] text-slate-100 placeholder:text-slate-500"
          />
          <kbd className="text-[10px] text-slate-500 border border-white/10 rounded px-1">Esc</kbd>
        </div>
        <div className="overflow-y-auto py-1">
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-[12.5px] text-slate-500">Nothing on the map matches "{q}".</p>
          ) : (
            items.map((it, i) => {
              const n = it.node;
              const Icon = n ? KIND_ICONS[n.kind] : null;
              return (
                <button
                  key={it.key}
                  onMouseEnter={() => setActive(i)}
                  onClick={it.run}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left ${i === active ? 'bg-white/[0.07]' : ''}`}
                >
                  {Icon && n ? <Icon className="w-4 h-4 shrink-0" style={{ color: CLASS_COLOURS[NODE_KINDS[n.kind].cls] }} /> : <span className="w-4 h-4 shrink-0" />}
                  <span className="flex-1 min-w-0 truncate text-[12.5px] text-slate-200">{it.label}</span>
                  {n && n.description && <span className="hidden sm:block max-w-[45%] truncate text-[11px] text-slate-500">{n.description}</span>}
                  <span className="shrink-0 text-[10.5px] text-slate-500">{it.hint}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export const MapCanvas: React.FC<Props> = (props) => (
  <ReactFlowProvider>
    <Canvas {...props} />
  </ReactFlowProvider>
);
