import React, { useEffect, useMemo, useRef } from 'react';
import { EDITING_ROLES } from '../../lib/companyModel';
import { makeChangeSet } from '../../lib/modelChanges';
import { storeFor, useMapStore, type MapSource } from '../../lib/modelStore';
import { workSyncOps, type Member } from '../../lib/boardsOnMap';
import type { Project } from '../../types';

/**
 * Keeps the Company Map in step with the team and boards while the map itself isn't open (user, 2026-12-17): someone
 * who joins (a business colleague or a job seeker on the team) is on the map straight away, linked to their account.
 * The same sync the map page runs; only for people who can edit the map, and only once the map has something on it.
 */
export const TeamOnMapSync: React.FC<{ source: MapSource; boards?: Project[]; members?: Member[]; owners: Record<string, string[]> }> = ({ source, boards, members, owners }) => {
  const store = useMemo(() => storeFor(source), [source]);
  const state = useMapStore(store);
  const busy = useRef(false);
  useEffect(() => {
    if (!boards || !members || state.loading || store.readOnly || !EDITING_ROLES.includes(state.role) || !state.model.nodes.length || busy.current) return;
    const ops = workSyncOps(state.model, boards, store.actor, members, owners).slice(0, 400);
    if (!ops.length) return;
    busy.current = true;
    store
      .commit(makeChangeSet(state.model, ops, 'Boards and team from Project manager', store.actor))
      .catch(() => {})
      .finally(() => (busy.current = false));
  }, [boards, members, owners, state, store]);
  return null;
};
