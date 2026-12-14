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
  ConnectionMode,
  applyNodeChanges,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { SlidersHorizontal, Check, Command, Funnel, Group, History, Layers, Maximize, Pencil, Plus, RotateCcw, Search, Undo2, Waves, X } from 'lucide-react';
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
  EDITING_ROLES,
  canEditEntity,
  type CompanyEdge,
  type MapRole,
} from '../../lib/companyModel';
import {
  addEdgeOp,
  addNodeOp,
  createEdge,
  createNode,
  deleteEdgeOp,
  deleteNodeOps,
  describeOps,
  historyOf,
  revertConflicts,
  updateEdgeOp,
  updateNodeOp,
  verifyOps,
  type ChangeOp,
  type ChangeSet,
} from '../../lib/modelChanges';
import type { Positions, SavedLayout } from '../../lib/modelStore';
import { ConfirmDialog, EdgeForm, EntityForm, ghostBtn } from './EntityForms';
import { DepartmentForm, DelegateForm } from './DepartmentForm';
import { ARRANGEMENTS, TYPE_GROUPS, directionFor, groupKeyOf, layoutGraph, nodeSize, type Arrangement } from '../../lib/companyMapLayout';
import { BrokenContext, EDGE_TYPES, NODE_TYPES, type EntityNodeData, type GroupNodeData } from './MapNodes';
const NO_BROKEN = new Map<string, string[]>();

// Connections that carry something from one node to the next: work handed on, the order of steps, data
const FLOWING = new Set<string>(['task', 'control', 'data']);
import { Inspector, type Selection } from './Inspector';
import { useSiteDark } from './useSiteDark';
import { CLASS_COLOURS, EDGE_STYLES, KIND_ICONS, VERIFICATION_COLOURS, tint } from './mapTheme';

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
  // Open straight into edit mode (the workflow builder)
  edit?: boolean;
  nonce: number;
}

// What the person can do to this map, and how changes are saved (CompanyMapPage passes the store's)
export interface MapEditing {
  role: MapRole;
  readOnly: boolean;
  enforcement: 'server' | 'none';
  actor: { uid: string; name: string };
  changes: ChangeSet[];
  canReadHistory: boolean;
  savedLayout: SavedLayout;
  saveLayout: (key: string, positions: Positions) => Promise<void>;
  commit: (ops: ChangeOp[], summary?: string) => Promise<void>;
  revert: (change: ChangeSet) => Promise<void>;
  // Opens the action builder for a department/team/role/person, or to edit an action
  onAction?: (o: { ownerId?: string; editId?: string }) => void;
  // The + menu's AI agent and automation: made in their own areas
  onOpenArea?: (area: 'agents' | 'automations') => void;
  // The + menu's "Add with AI": asked of the map's AI, which adds it (with Undo)
  onPrompt?: (text: string) => void;
  // Handing work out from the map (user, 2026-12-14): a person gets a task on a Project manager board, an AI agent a
  // task in its Tasks tab. Absent where there are no boards or agents to give work to (the demo)
  delegate?: {
    boards: { id: string; name: string }[];
    toPerson: (person: CompanyNode, title: string, boardId: string, due?: string) => Promise<void>;
    toAgent: (agent: CompanyNode, title: string) => Promise<void>;
  };
  // Inviting someone on the map who has no account yet
  onInvite?: () => void;
}

interface Props {
  model: CompanyModel;
  intent?: MapIntent;
  log: (text: string) => void;
  activity: ActivityEntry[];
  editing: MapEditing;
  // Workflows and agents that can't work (red marks)
  broken?: Map<string, string[]>;
}

type Form =
  | { type: 'node'; initial?: CompanyNode; kind?: NodeKind; after?: CompanyNode }
  | { type: 'edge'; initial?: CompanyEdge; source: string; target: string }
  | { type: 'delete'; id: string; target: 'node' | 'edge' }
  | { type: 'revert'; change: ChangeSet }
  | { type: 'department'; initial?: CompanyNode }
  | { type: 'delegate'; node: CompanyNode }
  | null;

type FlowNode = Node<EntityNodeData, 'entity'> | Node<GroupNodeData, 'cluster'>;

const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const ARRANGE_KEY = 'corprax-map:arrange';
// The views, named simply
const SIMPLE_VIEWS: Record<MapView, string> = { team: 'Team', all: 'Everything', org: 'Org chart', process: 'Automations', systems: 'Apps' };

// What each kind of link means, in plain words
const PLAIN: Record<EdgeKind, string> = { reporting: 'reports to', task: 'does', control: '', data: 'uses', access: 'uses', assignment: 'is' };

const btn = 'inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[12px] text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent';
const btnOn = 'bg-slate-100 text-slate-900 border-slate-200';

function Canvas({ model, intent, log, activity, editing: ed }: Props) {
  const rf = useReactFlow();
  const dark = useSiteDark();
  const [filters, setFilters] = useState<MapFilters>(emptyFilters('team'));
  const [plusOpen, setPlusOpen] = useState(false);
  // How the map is arranged, kept between visits
  const [arrangement, setArrangementState] = useState<Arrangement>(() => {
    try {
      const a = localStorage.getItem(ARRANGE_KEY) as Arrangement | null;
      return a && a in ARRANGEMENTS ? a : 'flow';
    } catch {
      return 'flow';
    }
  });
  const setArrangement = (a: Arrangement) => {
    setArrangementState(a);
    try {
      localStorage.setItem(ARRANGE_KEY, a);
    } catch {
      /* kept for this visit */
    }
  };
  const grouping = ARRANGEMENTS[arrangement].grouping;
  // Work and data moving along the connections: on by default (user, 2026-12-03), off for people who ask for less motion
  const [animate, setAnimate] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState<'filters' | 'legend' | 'activity' | 'history' | 'review' | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(() => !ed.readOnly && EDITING_ROLES.includes(ed.role));
  // Views, filters, legend and history sit under More (user, 2026-12-05: keep the map simple)
  const [advanced, setAdvanced] = useState(false);
  const [form, setForm] = useState<Form>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const canEditAny = !ed.readOnly && EDITING_ROLES.includes(ed.role);
  const isAdmin = ed.role === 'owner' || ed.role === 'admin';
  const editing = editMode && canEditAny;
  // What view and filters the current positions belong to: a new view lays out afresh, a model edit keeps places
  const shownKey = useRef('');
  // Where the person dragged things, per view and grouping, for this session
  const moved = useRef<Record<string, Record<string, { x: number; y: number }>>>({});
  const layoutKey = `${filters.view}:${arrangement}`;

  const graph = useMemo(() => visibleGraph(model, filters), [model, filters]);
  const direction = ARRANGEMENTS[arrangement].direction ?? directionFor(filters.view);
  const tree = !!ARRANGEMENTS[arrangement].tree;
  const layout = useMemo(() => layoutGraph(graph, direction, grouping, tree), [graph, direction, grouping, tree]);
  // What's on the map (items and links): when it changes, the map tidies itself
  const structure = useMemo(() => [...graph.nodes.map((n) => n.id)].sort().join(',') + '|' + [...graph.edges.map((e) => e.id)].sort().join(','), [graph]);
  const shownStructure = useRef('');

  const [entityNodes, setEntityNodes] = useState<Node<EntityNodeData, 'entity'>[]>([]);
  // Fit the map, but never so small that names can't be read: big maps open centred and readable, to pan around
  const fit = useCallback(() => rf.fitView({ padding: 0.12, duration: 300, minZoom: 0.42 }), [rf]);

  // Lay out again whenever what's shown changes. When only the model changed (an edit), things stay where they are
  // and only new items take their laid-out place
  useEffect(() => {
    const key = `${layoutKey}|${JSON.stringify(filters)}`;
    const sameView = shownKey.current === key;
    shownKey.current = key;
    // Something added, removed or linked: the whole map is laid out afresh, tidy (user, 2026-12-11: "the map needs to
    // clean up on its own"); places someone dragged things to last only until then. A saved layout is used only when
    // it still covers everything on the map
    const changed = shownStructure.current !== structure;
    shownStructure.current = structure;
    if (changed) delete moved.current[layoutKey];
    const saved = ed.savedLayout[layoutKey] ?? {};
    const savedFits = graph.nodes.every((n) => saved[n.id]);
    const overrides = { ...(savedFits ? saved : {}), ...(moved.current[layoutKey] ?? {}) };
    const tidy = sameView && changed;
    setEntityNodes((current) => {
      const here = new Map(current.map((n) => [n.id, n.position]));
      return graph.nodes.map((n) => {
        const s = nodeSize(n.kind);
        return {
          id: n.id,
          type: 'entity' as const,
          position: tidy ? layout.positions[n.id] : (sameView ? here.get(n.id) : undefined) ?? overrides[n.id] ?? layout.positions[n.id],
          data: { entity: n, direction, dim: false, focus: false, width: s.width, height: s.height, editing: false },
          width: s.width,
          height: s.height,
        };
      });
    });
    // Fit a new view (or a freshly tidied map) on the next frame, unless we're about to focus a node
    if ((!sameView || tidy) && !pendingFocus) requestAnimationFrame(() => fit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  // Positions saved by someone else (or another tab) arrive while nobody here is dragging
  useEffect(() => {
    const saved = ed.savedLayout[layoutKey];
    if (!saved) return;
    setEntityNodes((ns) => ns.map((n) => (saved[n.id] && !n.dragging && !moved.current[layoutKey]?.[n.id] ? { ...n, position: saved[n.id] } : n)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ed.savedLayout]);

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
        return n.data.dim === dim && n.data.focus === focus && n.selected === selected && n.data.editing === editing ? n : { ...n, selected, data: { ...n.data, dim, focus, editing } };
      })
    );
  }, [focusSet, selection, editing, entityNodes.length]);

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
        data: {
          label: g.key.startsWith('type:') ? TYPE_GROUPS[g.key.slice(5) as keyof typeof TYPE_GROUPS] : owner?.name ?? g.key,
          colour: grouping === 'workflow' ? CLASS_COLOURS.process : grouping === 'owner' ? CLASS_COLOURS.human : CLASS_COLOURS.org,
          dim: !!focusSet,
        },
      };
    });
  }, [entityNodes, grouping, layout.groups, model, focusSet]);

  const nodes: FlowNode[] = useMemo(() => [...groupNodes, ...entityNodes], [groupNodes, entityNodes]);

  const edges: Edge[] = useMemo(
    () =>
      graph.edges.map((e) => {
        // One plain arrow for every link (user, 2026-12-05: easy to understand). A condition on a step's arrow is
        // always shown, as in the builder; other links say in plain words what they are when an item is selected
        const touches = !selection || (selection.type === 'edge' ? selection.id === e.id : e.source === selection.id || e.target === selection.id);
        const isSel = selection?.type === 'edge' && selection.id === e.id;
        const condition = e.kind === 'control' && !!e.label && e.label !== 'starts';
        const words = e.label || PLAIN[e.kind];
        const showLabel = condition || (!!words && !!focusSet && touches && e.kind !== 'control');
        // Anything an AI agent does or uses runs in green (user, 2026-12-14), and always moves
        const agentLink = nodeById(model, e.source)?.kind === 'agent' || nodeById(model, e.target)?.kind === 'agent';
        const colour = condition ? 'var(--map-cond)' : agentLink ? 'var(--map-agent-flow)' : 'var(--map-arrow)';
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'flow',
          data: { flow: animate && (FLOWING.has(e.kind) || agentLink), colour: agentLink ? 'var(--map-agent-flow)' : 'var(--map-arrow)' },
          selected: isSel,
          label: showLabel ? (condition && !/^(otherwise|else|yes|no)$/i.test(words) ? `If ${words}` : words) : undefined,
          labelStyle: { fill: condition ? 'var(--map-cond-text)' : 'var(--map-label-text)', fontSize: 11, fontWeight: 500 },
          labelBgStyle: { fill: condition ? 'var(--map-cond-bg)' : 'var(--map-card)', fillOpacity: 1, stroke: condition ? 'var(--map-cond)' : 'var(--map-card-border)' },
          labelBgPadding: [6, 3] as [number, number],
          labelBgBorderRadius: 10,
          markerEnd: { type: MarkerType.ArrowClosed, color: colour, width: 14, height: 14 },
          style: {
            stroke: colour,
            strokeWidth: isSel ? 3 : 1.75,
            // Nothing selected: work moving (steps, data, reporting lines) stays solid; background links (who uses or owns
            // what) are faint, so the map reads at a glance. Selecting an item brings its links forward
            opacity: !touches ? 0.12 : focusSet || FLOWING.has(e.kind) || e.kind === 'reporting' || condition || agentLink || filters.view === 'team' ? 1 : 0.3,
            transition: 'opacity 150ms',
          },
          interactionWidth: 14,
          zIndex: touches && focusSet ? 1 : 0,
        } satisfies Edge;
      }),
    [graph.edges, focusSet, selection, animate, model, filters.view]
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
    setFilters({ ...emptyFilters(intent.view ?? 'team'), workflowId: intent.workflowId, departments: intent.departmentId ? [intent.departmentId] : [] });
    if (intent.focusId) {
      setSelection({ type: 'node', id: intent.focusId });
      setPendingFocus(intent.focusId);
    }
    if (intent.edit) setEditMode(true);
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
      } else if (!typing && editing && selection && !form && (ev.key === 'Delete' || ev.key === 'Backspace')) {
        const perm = selection.type === 'node' ? nodeById(model, selection.id)?.permissions : model.edges.find((e) => e.id === selection.id)?.permissions;
        if (perm && canEditEntity(ed.role, perm)) setForm({ type: 'delete', id: selection.id, target: selection.type });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, panel, rf, editing, selection, form, model, ed.role]);

  // --- Changes -------------------------------------------------------------------------------------------------

  const save = useCallback(
    async (ops: ChangeOp[], summary?: string) => {
      await ed.commit(ops, summary ?? describeOps(ops));
      const text = summary ?? describeOps(ops);
      log(text);
      setNotice({ text: `Saved: ${text}` });
    },
    [ed, log]
  );
  const tryTo = async (run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      setNotice({ text: (e as Error).message, error: true });
    }
  };
  useEffect(() => {
    if (!notice || notice.error) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  // Saving where things were dragged to, shortly after the last drag, for everyone at the company
  const layoutTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const persistLayout = () => {
    clearTimeout(layoutTimer.current);
    const key = layoutKey;
    layoutTimer.current = setTimeout(() => {
      tryTo(() => ed.saveLayout(key, { ...(ed.savedLayout[key] ?? {}), ...(moved.current[key] ?? {}) }));
    }, 700);
  };

  const selectedNode = selection?.type === 'node' ? nodeById(model, selection.id) : undefined;
  const selectedEdge = selection?.type === 'edge' ? model.edges.find((e) => e.id === selection.id) : undefined;
  const selectedPerm = selectedNode?.permissions ?? selectedEdge?.permissions;
  const inspectorActions =
    selectedPerm && !ed.readOnly && canEditEntity(ed.role, selectedPerm)
      ? {
          canEdit: true,
          onEdit: () => setForm(selectedNode?.kind === 'department' ? { type: 'department', initial: selectedNode } : selectedNode ? { type: 'node', initial: selectedNode } : { type: 'edge', initial: selectedEdge, source: selectedEdge!.source, target: selectedEdge!.target }),
          onDelete: () => setForm({ type: 'delete', id: selection!.id, target: selection!.type }),
          ...(ed.delegate && selectedNode && (selectedNode.kind === 'employee' || selectedNode.kind === 'agent') && { onDelegate: () => setForm({ type: 'delegate', node: selectedNode }) }),
          ...(ed.onInvite && { onInvite: ed.onInvite }),
          onVerify: (v: Verification) =>
            tryTo(() => save(verifyOps(model, [selection!.id], v, ed.actor), `${v === 'confirmed' ? 'Confirmed' : 'Marked outdated'} ${selectedNode ? `"${selectedNode.name}"` : 'a link'}`)),
          ...(ed.onAction && selectedNode && ['department', 'team', 'role', 'employee'].includes(selectedNode.kind)
            ? { onAction: () => ed.onAction!({ ownerId: selectedNode.id }), actionLabel: 'Add action' }
            : ed.onAction && selectedNode?.metadata.Action
              ? { onAction: () => ed.onAction!({ editId: selectedNode.id }), actionLabel: 'Edit action' }
              : {}),
        }
      : undefined;

  const unconfirmed = useMemo(
    () => [...model.nodes.filter((n) => n.verification === 'inferred' || n.verification === 'unverified'), ...model.edges.filter((e) => e.verification === 'inferred' || e.verification === 'unverified')],
    [model]
  );

  const activeFilterCount = filters.kinds.length + (filters.personId ? 1 : 0) + filters.departments.length + filters.verification.length + filters.edgeKinds.length + (filters.workflowId ? 1 : 0);
  const counts = verificationCounts(graph.nodes);
  const workflows = model.nodes.filter((n) => n.kind === 'workflow');
  const departments = model.nodes.filter((n) => n.kind === 'department').sort((a, b) => a.name.localeCompare(b.name));
  const people = model.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role' || n.kind === 'agent').sort((a, b) => a.name.localeCompare(b.name));
  const viewKinds = (MAP_VIEWS[filters.view].kinds === 'all' ? (Object.keys(NODE_KINDS) as NodeKind[]) : (MAP_VIEWS[filters.view].kinds as NodeKind[])).filter((k) => model.nodes.some((n) => n.kind === k));
  const viewEdges = MAP_VIEWS[filters.view].edges === 'all' ? (Object.keys(EDGE_KINDS) as EdgeKind[]) : (MAP_VIEWS[filters.view].edges as EdgeKind[]);

  return (
    <div className="flex h-full min-h-0">
      <div className="relative flex-1 min-w-0 flex flex-col">
        {/* Toolbar */}
        <div className="flex items-center gap-1 h-11 px-2 border-b border-slate-200 bg-white overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0 whitespace-nowrap">
          <button className={`${btn} w-9 xl:w-56 justify-start border-slate-200 bg-slate-100 text-slate-500`} onClick={() => setPaletteOpen(true)} aria-label="Search the map">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline flex-1 text-left">Search the map…</span>
            <kbd className="hidden xl:flex items-center gap-0.5 text-[10px] text-slate-500">
              <Command className="w-3 h-3" />K
            </kbd>
          </button>
          {canEditAny && (
            <button className={`${btn} border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100`} onClick={() => (setEditMode(true), setForm({ type: 'node' }))}>
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          )}
          <button className={btn} onClick={() => fit()} title="Fit to screen (F)" aria-label="Fit to screen">
            <Maximize className="w-3.5 h-3.5" />
          </button>
          <span className="ml-1 text-[11.5px] text-slate-500">Show</span>
          <div role="tablist" aria-label="Map view" className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200">
            {(Object.keys(MAP_VIEWS) as MapView[]).map((v) => (
              <button key={v} role="tab" aria-selected={filters.view === v} title={MAP_VIEWS[v].blurb} onClick={() => setView(v)} className={`h-6 px-2.5 rounded-md text-[12px] ${filters.view === v ? 'bg-white shadow-sm text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-800'}`}>
                {SIMPLE_VIEWS[v]}
              </button>
            ))}
          </div>
          <select
            aria-label="Show one person"
            value={filters.personId ?? ''}
            onChange={(ev) => {
              const id = ev.target.value || undefined;
              setFilters((f) => ({ ...f, personId: id }));
              log(id ? `Showing "${nodeById(model, id)?.name}"` : 'Showing everyone');
            }}
            className={`ml-1 h-7 w-36 pl-2 text-[12px] ${filters.personId ? 'text-indigo-700 font-medium' : ''}`}
          >
            <option value="">Everyone</option>
            {people.map((n) => (
              <option key={n.id} value={n.id}>
                {n.kind === 'agent' ? '🤖 ' : ''}
                {n.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Show one department"
            value={filters.departments[0] ?? ''}
            onChange={(ev) => {
              const id = ev.target.value;
              setFilters((f) => ({ ...f, departments: id ? [id] : [] }));
              log(id ? `Showing the ${nodeById(model, id)?.name} department` : 'Showing all departments');
            }}
            className={`h-7 w-40 pl-2 text-[12px] ${filters.departments.length ? 'text-indigo-700 font-medium' : ''}`}
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          {filters.view === 'process' && (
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
              <option value="">All automations</option>
              {workflows.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
          <label className="ml-1 inline-flex items-center gap-1.5 text-[11.5px] text-slate-500" title={ARRANGEMENTS[arrangement].blurb}>
            <Group className="w-3.5 h-3.5" />
            Arrange by
            <select
              aria-label="Arrange by"
              value={arrangement}
              onChange={(ev) => {
                const a = ev.target.value as Arrangement;
                setArrangement(a);
                log(`Arranged by ${ARRANGEMENTS[a].label.toLowerCase()}`);
              }}
              className="h-7 pl-2 text-[12px] text-slate-800"
            >
              {(Object.keys(ARRANGEMENTS) as Arrangement[]).map((a) => (
                <option key={a} value={a}>
                  {ARRANGEMENTS[a].label}
                </option>
              ))}
            </select>
          </label>
          <button
            className={btn}
            onClick={() => {
              delete moved.current[layoutKey];
              setEntityNodes((ns) => ns.map((n) => ({ ...n, position: layout.positions[n.id] })));
              requestAnimationFrame(() => fit());
              if (editing) tryTo(() => ed.saveLayout(layoutKey, {}));
              log('Tidied the map');
            }}
            title="Tidy the map: lay everything out neatly again"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Tidy up
          </button>
          <div className="flex-1" />
          <button className={`${btn} ${advanced ? btnOn : ''}`} onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced} title="Views, filters, legend, history">
            <SlidersHorizontal className="w-3.5 h-3.5" /> More
          </button>
        </div>
        {advanced && (
        <div className="flex items-center gap-1 h-10 px-2 border-b border-slate-200 bg-slate-50 overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0 whitespace-nowrap">
          {canEditAny && (
            <button className={`${btn} ${editing ? 'bg-indigo-50 text-indigo-700 border-indigo-400' : ''}`} onClick={() => (setEditMode((e) => !e), log(editing ? 'Stopped editing' : 'Started editing'))} aria-pressed={editing} title="Edit the map: add, link, move and delete">
              <Pencil className="w-3.5 h-3.5" /> {editing ? 'Editing' : 'Edit'}
            </button>
          )}
          {editing && selectedNode && ['workflow', 'task', 'decision', 'approval', 'event'].includes(selectedNode.kind) && (
            <span className="inline-flex items-center gap-0.5 pl-2 border-l border-slate-200 text-[11px] text-slate-500">
              Next step:
              {(['task', 'decision', 'approval'] as NodeKind[]).map((k) => (
                <button key={k} className={btn} onClick={() => setForm({ type: 'node', kind: k, after: selectedNode })}>
                  + {NODE_KINDS[k].label}
                </button>
              ))}
            </span>
          )}

          {ed.canReadHistory && (
            <button className={`${btn} ${panel === 'history' ? btnOn : ''}`} onClick={() => setPanel(panel === 'history' ? null : 'history')} aria-expanded={panel === 'history'} title="Version history">
              <History className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">History</span>
            </button>
          )}
          <button className={`${btn} ${panel === 'filters' || activeFilterCount ? btnOn : ''}`} onClick={() => setPanel(panel === 'filters' ? null : 'filters')} aria-expanded={panel === 'filters'}>
            <Funnel className="w-3.5 h-3.5" /> Filters
            {activeFilterCount > 0 && <span className="px-1 rounded bg-indigo-50 text-indigo-700 text-[10px]">{activeFilterCount}</span>}
          </button>
          <button className={`${btn} ${animate ? btnOn : ''}`} onClick={() => setAnimate((a) => !a)} aria-pressed={animate} title="Animate data flow">
            <Waves className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">Flow</span>
          </button>
          <button className={`${btn} ${panel === 'legend' ? btnOn : ''}`} onClick={() => setPanel(panel === 'legend' ? null : 'legend')} aria-expanded={panel === 'legend'} title="Legend">
            <Layers className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">Legend</span>
          </button>
        </div>
        )}

        {/* Canvas */}
        <div className="relative flex-1 min-h-0">
          {/* What the colours mean, always there */}
          <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-slate-200 bg-white/90 px-3 py-1.5 text-[11px] text-slate-600 shadow-sm pointer-events-none">
            {(
              [
                ['org', 'Teams'],
                ['human', 'People'],
                ['agent', 'AI agents'],
                ['process', 'Steps'],
                ['system', 'Apps'],
                ['info', 'Documents'],
              ] as [EntityClass, string][]
            ).map(([c, l]) => (
              <span key={c} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: CLASS_COLOURS[c] }} /> {l}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-4 px-1.5 rounded-full border text-[10px] leading-[14px]" style={{ borderColor: 'var(--map-cond)', background: 'var(--map-cond-bg)', color: 'var(--map-cond-text)' }}>
                If …
              </span>
              Condition
            </span>
          </div>
          {graph.nodes.length === 0 ? (
            <div className="absolute inset-0 grid place-items-center">
              <div className="text-center">
                <p className="text-sm text-slate-700">{model.nodes.length ? 'Nothing matches these filters.' : 'Nothing you can see in this view yet.'}</p>
                {model.nodes.length > 0 && (
                  <button className="mt-2 text-[12px] text-indigo-700 hover:underline" onClick={() => setFilters(emptyFilters(filters.view))}>
                    Clear filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              onNodesChange={onNodesChange}
              onNodeClick={(_, n) => !n.id.startsWith('group:') && select({ type: 'node', id: n.id })}
              onEdgeClick={(_, e) => !e.id.startsWith('dept:') && select({ type: 'edge', id: e.id })}
              onPaneClick={() => setSelection(null)}
              onNodeDragStop={(_, n) => {
                if (n.id.startsWith('group:')) return;
                moved.current[layoutKey] = { ...(moved.current[layoutKey] ?? {}), [n.id]: n.position };
                if (editing) persistLayout();
                log(`Moved "${nodeById(model, n.id)?.name}"${editing ? '' : ' (this session only: switch on Edit to save places)'}`);
              }}
              nodesConnectable={editing}
              connectionMode={ConnectionMode.Loose}
              onConnect={(c) => c.source && c.target && c.source !== c.target && setForm({ type: 'edge', source: c.source, target: c.target })}
              deleteKeyCode={null}
              elementsSelectable
              colorMode={dark ? 'dark' : 'light'}
              minZoom={0.1}
              maxZoom={2.5}
              proOptions={{ hideAttribution: true }}
              style={{ background: 'var(--map-canvas)' }}
              fitView
              fitViewOptions={{ padding: 0.12, minZoom: 0.42 }}
            >
              <Background variant={BackgroundVariant.Lines} gap={32} lineWidth={1} color="var(--map-grid)" />
              <Controls showInteractive={false} position="bottom-left" className="!shadow-sm !border !border-slate-200 !rounded" />
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                maskColor="var(--map-mask)"
                style={{ background: 'var(--map-card)', border: '1px solid var(--map-card-border)', width: 180, height: 120 }}
                nodeColor={(n) => (n.type === 'cluster' ? 'transparent' : CLASS_COLOURS[NODE_KINDS[(n.data as EntityNodeData).entity.kind].cls])}
                nodeStrokeColor={() => 'transparent'}
              />
            </ReactFlow>
          )}

          {/* The big + (user, 2026-12-14): add a person, department, process, app, AI agent or automation */}
          {canEditAny && (
            <div className="absolute right-4 top-4 z-20 flex flex-col items-end">
              <button
                onClick={() => setPlusOpen((o) => !o)}
                aria-expanded={plusOpen}
                aria-label="Add to the map"
                title="Add to the map"
                className="w-12 h-12 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg grid place-items-center"
              >
                <Plus className={`w-6 h-6 transition-transform ${plusOpen ? 'rotate-45' : ''}`} />
              </button>
              {plusOpen && (
                <div role="menu" className="mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5">
                  {ed.onPrompt && <AiAdd onSend={(t) => (setPlusOpen(false), ed.onPrompt!(t))} />}
                  {(
                    [
                      ['employee', 'Person', 'Someone on the team, or a role you’re hiring for'],
                      ['department', 'Department', 'Pick its people, apps and agents'],
                      ['workflow', 'Process', 'Work that happens step by step'],
                      ['application', 'App', 'A tool the team uses'],
                      ['agent', 'AI agent', 'An agent that does work for you'],
                      ['automation', 'Automation', 'Steps that run on their own'],
                    ] as [NodeKind | 'automation', string, string][]
                  ).map(([k, label, blurb]) => {
                    const Icon = k === 'automation' ? Waves : KIND_ICONS[k];
                    return (
                      <button
                        key={k}
                        role="menuitem"
                        onClick={() => {
                          setPlusOpen(false);
                          if (k === 'agent' || k === 'automation') return ed.onOpenArea ? ed.onOpenArea(k === 'agent' ? 'agents' : 'automations') : setForm({ type: 'node', kind: 'agent' });
                          setEditMode(true);
                          setForm(k === 'department' ? { type: 'department' } : { type: 'node', kind: k, ...(filters.departments[0] && { after: undefined }) });
                        }}
                        className="w-full flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50"
                      >
                        <Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: k === 'agent' ? 'var(--map-agent-flow)' : k === 'automation' ? CLASS_COLOURS.process : CLASS_COLOURS[NODE_KINDS[k].cls] }} />
                        <span>
                          <span className="block text-[13px] font-medium text-slate-900">{label}</span>
                          <span className="block text-[11.5px] text-slate-500">{blurb}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {form?.type === 'delegate' && ed.delegate && (
            <DelegateForm
              node={form.node}
              boards={ed.delegate.boards}
              onCancel={() => setForm(null)}
              onSave={async (title, boardId, due) => {
                if (form.node.kind === 'agent') await ed.delegate!.toAgent(form.node, title);
                else await ed.delegate!.toPerson(form.node, title, boardId, due);
                log(`Gave "${form.node.name}" a task: ${title}`);
                setNotice({ text: form.node.kind === 'agent' ? `Added to ${form.node.name}'s Tasks. Open the agent to run it.` : `Task added to the board for ${form.node.name}.` });
                setForm(null);
              }}
            />
          )}
          {form?.type === 'department' && (
            <DepartmentForm
              model={model}
              actor={ed.actor}
              initial={form.initial}
              onCancel={() => setForm(null)}
              onSave={async (ops, summary, id) => {
                await save(ops, summary);
                setForm(null);
                setSelection({ type: 'node', id });
                setPendingFocus(id);
              }}
            />
          )}

          {/* Demo label, always visible on the canvas */}
          {model.demo && (
            <div className="absolute top-3 left-3 px-2 py-1 rounded-md border border-amber-300 bg-amber-50 text-[11px] text-amber-700 pointer-events-none">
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
          {notice && (
            <div role={notice.error ? 'alert' : 'status'} className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 max-w-[80%] px-3 py-2 rounded-lg border text-[12px] shadow-xl ${notice.error ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
              <span className="truncate">{notice.text}</span>
              <button onClick={() => setNotice(null)} aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {panel === 'history' && (
            <HistoryPanel changes={ed.changes} model={model} canUndo={canEditAny} onUndo={(c) => setForm({ type: 'revert', change: c })} onSelect={(id) => select({ type: 'node', id }, true)} onClose={() => setPanel(null)} />
          )}
          {panel === 'review' && (
            <ReviewPanel
              model={model}
              items={unconfirmed}
              canEdit={(perm) => !ed.readOnly && canEditEntity(ed.role, perm)}
              onSelect={(sel) => select(sel, true)}
              onVerify={(ids, v, label) => tryTo(() => save(verifyOps(model, ids, v, ed.actor), label))}
              onClose={() => setPanel(null)}
            />
          )}
          {form?.type === 'node' && (
            <EntityForm
              model={model}
              initial={form.initial}
              presetKind={form.kind}
              presetWorkflowId={form.after ? (form.after.kind === 'workflow' ? form.after.id : form.after.workflowId) : undefined}
              presetDepartmentId={form.after?.departmentId}
              canSetPermissions={isAdmin && !ed.readOnly}
              onCancel={() => setForm(null)}
              onSave={async ({ draft, permissions }) => {
                if (form.initial) {
                  const { kind: _k, ...rest } = draft;
                  await save([updateNodeOp(model, form.initial.id, { ...rest, departmentId: form.initial.kind === 'department' ? form.initial.id : rest.departmentId, ...(permissions && { permissions }) })], `Edited "${draft.name}"`);
                } else {
                  const node = { ...createNode(draft, ed.actor), ...(permissions && { permissions }) };
                  const after = form.after;
                  await save(after ? [addNodeOp(node), addEdgeOp(createEdge({ source: after.id, target: node.id, kind: 'control', label: after.kind === 'workflow' ? 'starts' : undefined }, ed.actor))] : [addNodeOp(node)], after ? `Added step "${node.name}" after "${after.name}"` : undefined);
                  setSelection({ type: 'node', id: node.id });
                  setPendingFocus(node.id);
                }
                setForm(null);
              }}
            />
          )}
          {form?.type === 'edge' && (
            <EdgeForm
              model={model}
              initial={form.initial}
              source={form.source}
              target={form.target}
              canSetPermissions={isAdmin && !ed.readOnly}
              onCancel={() => setForm(null)}
              onSave={async ({ draft, permissions }) => {
                if (form.initial) {
                  const { source: _s, target: _t, kind: _k, ...rest } = draft;
                  await save([updateEdgeOp(model, form.initial.id, { ...rest, label: rest.label || undefined, ...(permissions && { permissions }) })], 'Edited a link');
                } else {
                  const edge = { ...createEdge(draft, ed.actor), ...(permissions && { permissions }) };
                  await save([addEdgeOp(edge)]);
                  setSelection({ type: 'edge', id: edge.id });
                }
                setForm(null);
              }}
            />
          )}
          {form?.type === 'delete' && (
            <ConfirmDialog
              title="Delete from the map?"
              danger
              confirm="Delete"
              body={
                form.target === 'node' ? (
                  <>
                    <b className="text-slate-900">{nodeById(model, form.id)?.name}</b> and its {model.edges.filter((e) => e.source === form.id || e.target === form.id).length} links will be removed. Anything it owned or contained
                    keeps its place without it. An owner or administrator can undo this from History.
                  </>
                ) : (
                  'This link will be removed. An owner or administrator can undo this from History.'
                )
              }
              onCancel={() => setForm(null)}
              onConfirm={async () => {
                await save(form.target === 'node' ? deleteNodeOps(model, form.id) : [deleteEdgeOp(model, form.id)]);
                setSelection(null);
                setForm(null);
              }}
            />
          )}
          {form?.type === 'revert' && (
            <ConfirmDialog
              title="Undo this change?"
              confirm="Undo change"
              body={
                <>
                  <p>
                    <b className="text-slate-900">{form.change.summary}</b> by {form.change.actorName}, {new Date(form.change.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. Undoing it saves a new version; the
                    original stays in the history.
                  </p>
                  {revertConflicts(model, form.change).length > 0 && (
                    <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-amber-700">
                      Changed since, and would be overwritten:
                      <ul className="list-disc pl-5">
                        {revertConflicts(model, form.change).slice(0, 6).map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              }
              onCancel={() => setForm(null)}
              onConfirm={async () => {
                await ed.revert(form.change);
                log(`Undid: ${form.change.summary}`);
                setNotice({ text: `Undone: ${form.change.summary}` });
                setForm(null);
              }}
            />
          )}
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
        <div className="relative flex items-center gap-3 h-7 px-3 border-t border-slate-200 bg-white text-[11px] text-slate-500 whitespace-nowrap [&>*]:shrink-0">
          <span>
            <b className="text-slate-800 font-medium">{graph.nodes.length}</b> of {model.nodes.length} entities · <b className="text-slate-800 font-medium">{graph.edges.length}</b> relationships
          </span>
          <span className="w-px h-3 bg-white/10" />
          {(Object.keys(counts) as Verification[]).map((v) => (
            <span key={v} className="flex items-center gap-1" title={VERIFICATION_LABELS[v]}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: VERIFICATION_COLOURS[v] }} />
              {VERIFICATION_LABELS[v]} {counts[v]}
            </span>
          ))}
          {unconfirmed.length > 0 && (
            <button onClick={() => setPanel(panel === 'review' ? null : 'review')} className="px-1.5 rounded border border-amber-300 text-amber-700 hover:bg-amber-50" aria-expanded={panel === 'review'}>
              {unconfirmed.length} to review
            </button>
          )}
          <span className="w-px h-3 bg-white/10" />
          <span className="text-slate-500">v{model.version}</span>
          <span className="hidden 2xl:inline !shrink truncate text-slate-500">{MAP_VIEWS[filters.view].blurb}</span>
          <div className="flex-1" />
          <button onClick={() => setPanel(panel === 'activity' ? null : 'activity')} className="!shrink min-w-0 truncate max-w-[40%] text-slate-500 hover:text-slate-900" aria-expanded={panel === 'activity'}>
            {activity[0] ? `${activity[0].text} · ${new Date(activity[0].at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'No activity yet'}
          </button>
          {panel === 'activity' && (
            <div className="absolute right-2 bottom-8 z-20 w-80 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg p-2">
              <div className="px-1 pb-1 text-[10.5px] uppercase tracking-wider text-slate-500">This session's activity{ed.canReadHistory ? ' (saved changes are in History)' : ''}</div>
              {activity.length === 0 ? (
                <p className="px-1 py-2 text-slate-500">Nothing yet.</p>
              ) : (
                activity.map((a, i) => (
                  <div key={i} className="flex gap-2 px-1 py-1 text-[11.5px]">
                    <span className="shrink-0 text-slate-500 tabular-nums">{new Date(a.at).toLocaleTimeString('en-GB')}</span>
                    <span className="text-slate-700">{a.text}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {selection && (
        <Inspector
          model={model}
          selection={selection}
          onSelect={(s) => select(s, true)}
          onClose={() => setSelection(null)}
          actions={inspectorActions}
          history={ed.canReadHistory ? historyOf(ed.changes, selection.id) : null}
          enforcement={ed.enforcement}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

const Popover: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; className?: string }> = ({ title, onClose, children, className }) => (
  <div className={`absolute top-3 right-3 z-20 w-80 max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg ${className ?? ''}`}>
    <div className="sticky top-0 flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-white">
      <span className="text-[12px] font-semibold text-slate-800">{title}</span>
      <button onClick={onClose} aria-label="Close" className="p-0.5 text-slate-500 hover:text-slate-900">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
    {children}
  </div>
);

const FilterChip: React.FC<{ on: boolean; colour?: string; onClick: () => void; children: React.ReactNode }> = ({ on, colour = 'var(--map-neutral)', onClick, children }) => (
  <button
    onClick={onClick}
    aria-pressed={on}
    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] transition-colors"
    style={on ? { color: colour, borderColor: tint(colour, 40), background: tint(colour, 8) } : { color: 'var(--map-neutral)', borderColor: 'var(--map-card-border)' }}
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
    <div className="px-3 py-2.5 border-b border-slate-200">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">{title}</span>
        {clear && (
          <button onClick={clear} className="text-[10.5px] text-slate-500 hover:text-slate-900">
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
        <button onClick={() => setFilters(emptyFilters(filters.view))} className="text-[11.5px] text-indigo-700 hover:underline">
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
      <div className="px-3 py-2.5 border-b border-slate-200">
        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Entities</div>
        {classes.map((c) => (
          <div key={c} className="py-1">
            <div className="flex items-center gap-2 text-[12px] text-slate-800">
              <span
                className={`w-3.5 h-3.5 border ${c === 'human' ? 'rounded-full' : c === 'system' ? 'rounded-[2px]' : 'rounded'}`}
                style={{ borderColor: CLASS_COLOURS[c], background: tint(CLASS_COLOURS[c], 13), outline: c === 'agent' ? `1px solid ${CLASS_COLOURS[c]}55` : undefined, outlineOffset: 2 }}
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
      <div className="px-3 py-2.5 border-b border-slate-200">
        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Relationships</div>
        {(Object.keys(EDGE_KINDS) as EdgeKind[]).map((k) => (
          <div key={k} className="flex items-center gap-2 py-1 text-[12px] text-slate-800">
            <svg width="34" height="8" className="shrink-0">
              <line x1="0" y1="4" x2="28" y2="4" style={{ stroke: EDGE_STYLES[k].colour }} strokeWidth={EDGE_STYLES[k].width + 0.5} strokeDasharray={EDGE_STYLES[k].dash} />
              <path d="M27 0 L34 4 L27 8 Z" style={{ fill: EDGE_STYLES[k].colour }} />
            </svg>
            <span>{EDGE_KINDS[k].label}</span>
            <span className="text-[10.5px] text-slate-500 truncate">{EDGE_KINDS[k].blurb}</span>
          </div>
        ))}
      </div>
      <div className="px-3 py-2.5">
        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Verification</div>
        {(Object.keys(VERIFICATION_LABELS) as Verification[]).map((v) => (
          <div key={v} className="flex items-center gap-2 py-0.5 text-[12px] text-slate-800">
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

function HistoryPanel({ changes, model, canUndo, onUndo, onSelect, onClose }: { changes: ChangeSet[]; model: CompanyModel; canUndo: boolean; onUndo: (c: ChangeSet) => void; onSelect: (id: string) => void; onClose: () => void }) {
  return (
    <Popover title={`Version history · v${model.version}`} onClose={onClose} className="!w-96">
      {changes.length === 0 ? (
        <p className="px-3 py-4 text-[12px] text-slate-500">No saved changes yet.</p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {changes.map((c) => {
            const reverted = changes.some((x) => x.reverts === c.id);
            const touched = c.ops.map((o) => o.after ?? o.before).filter((v): v is CompanyNode => !!v && 'name' in v);
            return (
              <li key={c.id} className="px-3 py-2">
                <div className="flex items-start gap-2">
                  <span className="shrink-0 mt-px px-1 rounded bg-slate-100 text-[10px] text-slate-500 tabular-nums">v{c.version}</span>
                  <div className="min-w-0 flex-1">
                    <div className={`text-[12px] ${reverted ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{c.summary}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.actorName} · {new Date(c.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {c.ops.length} change{c.ops.length === 1 ? '' : 's'}
                    </div>
                    {touched.length > 0 && touched.length <= 4 && (
                      <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px]">
                        {touched.map((n) =>
                          model.nodes.some((x) => x.id === n.id) ? (
                            <button key={n.id} onClick={() => onSelect(n.id)} className="text-indigo-700 hover:underline">
                              {n.name}
                            </button>
                          ) : (
                            <span key={n.id} className="text-slate-500">
                              {n.name}
                            </span>
                          )
                        )}
                      </div>
                    )}
                  </div>
                  {canUndo && !reverted && (
                    <button onClick={() => onUndo(c)} title="Undo this change" aria-label={`Undo: ${c.summary}`} className="shrink-0 p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Popover>
  );
}

function ReviewPanel({
  model,
  items,
  canEdit,
  onSelect,
  onVerify,
  onClose,
}: {
  model: CompanyModel;
  items: (CompanyNode | CompanyEdge)[];
  canEdit: (perm: CompanyNode['permissions']) => boolean;
  onSelect: (s: Selection) => void;
  onVerify: (ids: string[], v: Verification, label: string) => void;
  onClose: () => void;
}) {
  const sourceOf = (x: CompanyNode | CompanyEdge) => ('name' in x ? x.source : x.provenance);
  const bySource = new Map<string, (CompanyNode | CompanyEdge)[]>();
  for (const x of items) bySource.set(sourceOf(x).label, [...(bySource.get(sourceOf(x).label) ?? []), x]);
  return (
    <Popover title={`To review · ${items.length}`} onClose={onClose} className="!w-[26rem]">
      <p className="px-3 pt-2 text-[11.5px] text-slate-500">Read from documents or stated without checking. Nothing here counts as fact until someone confirms it.</p>
      {[...bySource.entries()].map(([label, list]) => {
        const editable = list.filter((x) => canEdit(x.permissions));
        return (
          <div key={label} className="px-3 py-2 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-medium text-slate-700 truncate">{label}</span>
              {editable.length > 1 && (
                <button onClick={() => onVerify(editable.map((x) => x.id), 'confirmed', `Confirmed ${editable.length} items from ${label}`)} className="shrink-0 text-[11px] text-emerald-700 hover:underline">
                  Confirm all {editable.length}
                </button>
              )}
            </div>
            {list.map((x) => {
              const isNode = 'name' in x;
              const Icon = isNode ? KIND_ICONS[x.kind] : null;
              const conf = sourceOf(x).confidence;
              const title = isNode ? x.name : `${nodeById(model, (x as CompanyEdge).source)?.name} → ${nodeById(model, (x as CompanyEdge).target)?.name}`;
              return (
                <div key={x.id} className="group flex items-center gap-2 py-0.5 text-[11.5px]">
                  {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: CLASS_COLOURS[NODE_KINDS[(x as CompanyNode).kind].cls] }} /> : <span className="w-3.5 shrink-0 text-center" style={{ color: EDGE_STYLES[(x as CompanyEdge).kind].colour }}>→</span>}
                  <button onClick={() => onSelect({ type: isNode ? 'node' : 'edge', id: x.id })} className="min-w-0 flex-1 truncate text-left text-slate-800 hover:underline">
                    {title}
                  </button>
                  <span className="shrink-0 text-[10.5px]" style={{ color: VERIFICATION_COLOURS[x.verification] }}>
                    {x.verification}
                    {conf !== undefined ? ` ${Math.round(conf * 100)}%` : ''}
                  </span>
                  {canEdit(x.permissions) && (
                    <button onClick={() => onVerify([x.id], 'confirmed', `Confirmed ${isNode ? `"${title}"` : 'a link'}`)} aria-label={`Confirm ${title}`} className="shrink-0 p-0.5 rounded text-emerald-700 hover:bg-emerald-50">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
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
    <div className="absolute inset-0 z-30 flex justify-center pt-16 bg-[rgba(8,12,22,0.4)]" onMouseDown={onClose}>
      <div role="dialog" aria-label="Search the map" className="w-[min(560px,92%)] h-fit max-h-[70%] flex flex-col rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-3 border-b border-slate-200">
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
            className="flex-1 h-11 bg-transparent outline-none text-[13.5px] text-slate-900 placeholder:text-slate-500"
          />
          <kbd className="text-[10px] text-slate-500 border border-slate-200 rounded px-1">Esc</kbd>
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
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left ${i === active ? 'bg-slate-100' : ''}`}
                >
                  {Icon && n ? <Icon className="w-4 h-4 shrink-0" style={{ color: CLASS_COLOURS[NODE_KINDS[n.kind].cls] }} /> : <span className="w-4 h-4 shrink-0" />}
                  <span className="flex-1 min-w-0 truncate text-[12.5px] text-slate-800">{it.label}</span>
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
    <BrokenContext.Provider value={props.broken ?? NO_BROKEN}>
      <Canvas {...props} />
    </BrokenContext.Provider>
  </ReactFlowProvider>
);

// The + menu's "Add with AI" (user, 2026-12-14): say who or what to add, Corprax adds it to the map
const AI_STARTS: [string, string][] = [
  ['Members', 'Add these people: '],
  ['Workflow', 'Add a workflow: '],
  ['Department', 'Add a department: '],
  ['Apps', 'We also use these apps: '],
];
function AiAdd({ onSend }: { onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const send = () => text.trim() && onSend(text.trim());
  return (
    <div className="p-1.5 mb-1 border-b border-slate-100">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">Add with AI</div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {AI_STARTS.map(([label, start]) => (
          <button key={label} type="button" onClick={() => setText(start)} className="h-6 px-2 rounded-full border border-slate-200 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
            {label}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
        rows={3}
        placeholder="e.g. Add Priya and Tom to Sales; they use HubSpot. Add a workflow for onboarding new clients."
        className="mt-1.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[12.5px] outline-none focus:border-indigo-400 resize-none"
      />
      <button type="button" onClick={send} disabled={!text.trim()} className="mt-1 w-full h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[12.5px] font-semibold disabled:opacity-40">
        Add to map
      </button>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">Or add one yourself</div>
    </div>
  );
}
