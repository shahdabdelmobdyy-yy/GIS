import {
  FLOORS,
  INDOOR_ROOMS,
  NAV_EDGES,
  NAV_NODES,
  type FloorId,
  type IndoorRoom,
  type NavEdge,
  type NavNode,
  type RoomCategory,
  type ViewStructureMode
} from '../data/buildingData';

export interface PathWaypoint {
  nodeId: string;
  floorId: FloorId;
  position: [number, number, number];
  kind: NavNode['kind'];
}

export interface NavigationStep {
  id: string;
  floorId: FloorId;
  instruction: string;
  distanceMeters: number;
  kind: 'start' | 'walk' | 'stair' | 'elevator' | 'arrive';
}

export interface IndoorRouteResult {
  found: boolean;
  originId: string;
  destinationId: string;
  totalDistanceMeters: number;
  estimatedSeconds: number;
  floorsCrossed: FloorId[];
  waypoints: PathWaypoint[];
  steps: NavigationStep[];
}

export interface PathfindingOptions {
  accessibleOnly?: boolean;
  rooms?: IndoorRoom[];
}

const nodeById: Record<string, NavNode> = Object.fromEntries(
  NAV_NODES.map((n) => [n.id, n])
);

const floorLabelById: Record<FloorId, string> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f.label])
) as Record<FloorId, string>;

const floorIndexById: Record<FloorId, number> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f.index])
) as Record<FloorId, number>;

function distance3D(a: [number, number, number], b: [number, number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function findShortestIndoorPath(
  originRoomId: string,
  destinationRoomId: string,
  options: PathfindingOptions = {}
): IndoorRouteResult {
  const roomList = options.rooms ?? INDOOR_ROOMS;
  const originRoom = roomList.find((r) => r.id === originRoomId);
  const destRoom = roomList.find((r) => r.id === destinationRoomId);

  if (!originRoom || !destRoom) {
    return {
      found: false,
      originId: originRoomId,
      destinationId: destinationRoomId,
      totalDistanceMeters: 0,
      estimatedSeconds: 0,
      floorsCrossed: [],
      waypoints: [],
      steps: []
    };
  }

  if (originRoom.id === destRoom.id) {
    return {
      found: true,
      originId: originRoom.id,
      destinationId: destRoom.id,
      totalDistanceMeters: 0,
      estimatedSeconds: 0,
      floorsCrossed: [originRoom.floorId],
      waypoints: [
        {
          nodeId: originRoom.nodeId,
          floorId: originRoom.floorId,
          position: originRoom.position,
          kind: 'room'
        }
      ],
      steps: [
        {
          id: 'step-same',
          floorId: originRoom.floorId,
          instruction: `أنت بالفعل في ${originRoom.name} (${floorLabelById[originRoom.floorId]})`,
          distanceMeters: 0,
          kind: 'arrive'
        }
      ]
    };
  }

  // Build adjacency list
  const adj: Record<string, Array<{ to: string; weight: number; kind: NavEdge['kind'] }>> = {};
  for (const node of NAV_NODES) {
    adj[node.id] = [];
  }

  for (const edge of NAV_EDGES) {
    if (options.accessibleOnly && edge.kind === 'stair') {
      continue;
    }
    const a = nodeById[edge.from];
    const b = nodeById[edge.to];
    if (!a || !b) continue;

    // Physical distance plus slight preference penalty on elevator unless accessibleOnly
    const dist = distance3D(a.position, b.position);
    const penalty = edge.kind === 'elevator' && !options.accessibleOnly ? 3.5 : 0;
    const weight = dist + penalty;

    adj[edge.from].push({ to: edge.to, weight, kind: edge.kind });
    adj[edge.to].push({ to: edge.from, weight, kind: edge.kind });
  }

  // Dijkstra
  const distMap: Record<string, number> = {};
  const prevMap: Record<string, { nodeId: string; edgeKind: NavEdge['kind'] } | null> = {};
  const visited = new Set<string>();

  for (const node of NAV_NODES) {
    distMap[node.id] = Infinity;
    prevMap[node.id] = null;
  }
  distMap[originRoom.nodeId] = 0;

  while (true) {
    let u: string | null = null;
    let best = Infinity;
    for (const node of NAV_NODES) {
      if (!visited.has(node.id) && distMap[node.id] < best) {
        best = distMap[node.id];
        u = node.id;
      }
    }
    if (!u || u === destRoom.nodeId) break;
    visited.add(u);

    for (const edge of adj[u] ?? []) {
      if (visited.has(edge.to)) continue;
      const alt = distMap[u] + edge.weight;
      if (alt < distMap[edge.to]) {
        distMap[edge.to] = alt;
        prevMap[edge.to] = { nodeId: u, edgeKind: edge.kind };
      }
    }
  }

  if (distMap[destRoom.nodeId] === Infinity) {
    return {
      found: false,
      originId: originRoom.id,
      destinationId: destRoom.id,
      totalDistanceMeters: 0,
      estimatedSeconds: 0,
      floorsCrossed: [],
      waypoints: [],
      steps: []
    };
  }

  // Reconstruct node sequence
  const sequence: Array<{ node: NavNode; edgeFromPrev: NavEdge['kind'] | null }> = [];
  let curr: string | null = destRoom.nodeId;
  while (curr) {
    const prev: { nodeId: string; edgeKind: NavEdge['kind'] } | null = prevMap[curr];
    sequence.unshift({
      node: nodeById[curr],
      edgeFromPrev: prev ? prev.edgeKind : null
    });
    curr = prev ? prev.nodeId : null;
  }

  // Build waypoints including origin room exact position and destination room exact position
  const waypoints: PathWaypoint[] = [];
  const firstNode = sequence[0].node;
  if (distance3D(originRoom.position, firstNode.position) > 0.8) {
    waypoints.push({
      nodeId: `${originRoom.id}-start`,
      floorId: originRoom.floorId,
      position: [originRoom.position[0], firstNode.position[1], originRoom.position[2]],
      kind: 'room'
    });
  }
  for (const item of sequence) {
    waypoints.push({
      nodeId: item.node.id,
      floorId: item.node.floorId,
      position: item.node.position,
      kind: item.node.kind
    });
  }
  const lastNode = sequence[sequence.length - 1].node;
  if (distance3D(destRoom.position, lastNode.position) > 0.8) {
    waypoints.push({
      nodeId: `${destRoom.id}-end`,
      floorId: destRoom.floorId,
      position: [destRoom.position[0], lastNode.position[1], destRoom.position[2]],
      kind: 'room'
    });
  }

  // Compute physical distance & turn-by-turn steps
  let totalDistance = 0;
  for (let i = 1; i < waypoints.length; i++) {
    totalDistance += distance3D(waypoints[i - 1].position, waypoints[i].position);
  }
  const totalDistanceMeters = Math.round(totalDistance);
  const estimatedSeconds = Math.max(10, Math.round(totalDistance / 1.15));

  const floorsCrossed: FloorId[] = [];
  for (const wp of waypoints) {
    if (!floorsCrossed.includes(wp.floorId)) {
      floorsCrossed.push(wp.floorId);
    }
  }

  const steps: NavigationStep[] = [
    {
      id: 'step-0',
      floorId: originRoom.floorId,
      instruction: `ابدأ من ${originRoom.name} (${floorLabelById[originRoom.floorId]})`,
      distanceMeters: 0,
      kind: 'start'
    }
  ];

  // Collapse consecutive vertical transitions into clean steps
  let i = 1;
  while (i < sequence.length) {
    const prev = sequence[i - 1].node;
    const cur = sequence[i].node;
    const edgeKind = sequence[i].edgeFromPrev ?? 'walk';

    if (edgeKind === 'stair' || edgeKind === 'elevator') {
      const startFloor = prev.floorId;
      let j = i;
      let verticalDist = distance3D(prev.position, cur.position);
      while (
        j + 1 < sequence.length &&
        (sequence[j + 1].edgeFromPrev === 'stair' || sequence[j + 1].edgeFromPrev === 'elevator')
      ) {
        verticalDist += distance3D(sequence[j].node.position, sequence[j + 1].node.position);
        j++;
      }
      const endNode = sequence[j].node;
      const goingUp = floorIndexById[endNode.floorId] > floorIndexById[startFloor];
      const verb =
        edgeKind === 'elevator'
          ? goingUp
            ? 'اصعد بالمصعد إلى'
            : 'انزل بالمصعد إلى'
          : goingUp
            ? 'اصعد عبر السلم إلى'
            : 'انزل عبر السلم إلى';

      steps.push({
        id: `step-${steps.length}`,
        floorId: endNode.floorId,
        instruction: `${verb} ${floorLabelById[endNode.floorId]}`,
        distanceMeters: Math.round(verticalDist),
        kind: edgeKind
      });
      i = j + 1;
    } else {
      const segDist = Math.round(distance3D(prev.position, cur.position));
      steps.push({
        id: `step-${steps.length}`,
        floorId: cur.floorId,
        instruction: `اتجه نحو ${cur.label}`,
        distanceMeters: segDist,
        kind: 'walk'
      });
      i++;
    }
  }

  steps.push({
    id: `step-${steps.length}`,
    floorId: destRoom.floorId,
    instruction: `الوصول إلى ${destRoom.name}`,
    distanceMeters: 0,
    kind: 'arrive'
  });

  return {
    found: true,
    originId: originRoom.id,
    destinationId: destRoom.id,
    totalDistanceMeters,
    estimatedSeconds,
    floorsCrossed,
    waypoints,
    steps
  };
}

export function filterRooms(
  rooms: IndoorRoom[],
  query: string,
  floorFilter: FloorId | 'all',
  categoryFilter: RoomCategory | 'all' = 'all'
): IndoorRoom[] {
  const normalized = query.trim().toLowerCase();
  return rooms.filter((room) => {
    if (floorFilter !== 'all' && room.floorId !== floorFilter) return false;
    if (categoryFilter !== 'all' && room.category !== categoryFilter) return false;
    if (!normalized) return true;
    return (
      room.name.toLowerCase().includes(normalized) ||
      room.code.toLowerCase().includes(normalized) ||
      room.description.toLowerCase().includes(normalized) ||
      (room.characterName ? room.characterName.toLowerCase().includes(normalized) : false)
    );
  });
}

export function getFloorExplosionOffset(floorIndex: number, mode: ViewStructureMode): number {
  if (mode === 'exploded') {
    return floorIndex * 5.2;
  }
  return 0;
}

/**
 * Converts logical graph waypoints into true architectural 3D polyline coordinates:
 * - Orthogonal right-angle corridor elbows (walks into corridors before turning instead of slicing diagonally through office partitions)
 * - Physical U-turn zig-zag stair flights matching Building B's twin staircases
 */
export function buildArchitecturalPathPoints(
  waypoints: PathWaypoint[],
  structureMode: ViewStructureMode,
  elevationAboveFloor = 0.85
): Array<[number, number, number]> {
  if (waypoints.length === 0) return [];

  const toWorld = (wp: PathWaypoint): [number, number, number] => {
    const idx = floorIndexById[wp.floorId] ?? 0;
    const offset = getFloorExplosionOffset(idx, structureMode);
    return [wp.position[0], wp.position[1] + offset + elevationAboveFloor, wp.position[2]];
  };

  const raw: Array<[number, number, number]> = [];
  const pushUnique = (pt: [number, number, number]) => {
    const prev = raw[raw.length - 1];
    if (!prev) {
      raw.push(pt);
      return;
    }
    const d = Math.hypot(pt[0] - prev[0], pt[1] - prev[1], pt[2] - prev[2]);
    if (d > 0.12) {
      raw.push(pt);
    }
  };

  pushUnique(toWorld(waypoints[0]));

  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    const wa = toWorld(a);
    const wb = toWorld(b);

    // Stair flight transition between two different floors
    if (a.kind === 'stair' && b.kind === 'stair' && a.floorId !== b.floorId) {
      const goingUp = (floorIndexById[b.floorId] ?? 0) > (floorIndexById[a.floorId] ?? 0);
      const stairX = wa[0];
      const baseYA = wa[1] - 0.55;
      const baseYB = wb[1] - 0.55;
      const midY = (baseYA + baseYB) * 0.5;
      const lowerSide = goingUp ? -0.56 : 0.56;
      const upperSide = goingUp ? 0.56 : -0.56;

      // Walk onto lower flight -> north mid-landing -> upper flight -> upper hall entry
      pushUnique([stairX + lowerSide, baseYA + 0.15, 2.0]);
      pushUnique([stairX + lowerSide, midY, -2.5]);
      pushUnique([stairX + upperSide, midY, -2.5]);
      pushUnique([stairX + upperSide, baseYB + 0.15, 2.0]);
      pushUnique(wb);
      continue;
    }

    // Elevator shaft transition between floors
    if (a.kind === 'elevator' && b.kind === 'elevator' && a.floorId !== b.floorId) {
      pushUnique([wa[0], wb[1], wa[2]]);
      pushUnique(wb);
      continue;
    }

    // Same-floor horizontal move: use orthogonal corridor elbow if both X and Z differ significantly
    const dx = Math.abs(wb[0] - wa[0]);
    const dz = Math.abs(wb[2] - wa[2]);
    if (dx > 0.8 && dz > 0.8) {
      // If leaving a room/entrance (high |Z| -> lower |Z|), step out along Z into corridor first;
      // otherwise align along Z corridor first before stepping into X room.
      const enterAlongZFirst = Math.abs(wa[2]) > Math.abs(wb[2]);
      if (enterAlongZFirst) {
        pushUnique([wa[0], (wa[1] + wb[1]) * 0.5, wb[2]]);
      } else {
        pushUnique([wb[0], (wa[1] + wb[1]) * 0.5, wa[2]]);
      }
    }

    pushUnique(wb);
  }

  return raw;
}

export function formatWalkingDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} ثانية`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins} د ${rem} ث` : `${mins} دقيقة`;
}
