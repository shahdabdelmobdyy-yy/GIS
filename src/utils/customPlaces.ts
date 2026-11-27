import {
  FLOORS,
  NAV_NODES,
  type FloorId,
  type IndoorRoom
} from '../data/buildingData';

export type CustomPlaceZone =
  | 'front-stairs'
  | 'back-stairs'
  | 'center'
  | 'east-wing'
  | 'west-wing';

export const CUSTOM_PLACE_ZONES: Array<{ id: CustomPlaceZone; label: string }> = [
  { id: 'front-stairs', label: 'قدام السلم (الجانب الأمامي)' },
  { id: 'back-stairs', label: 'ورا السلم (الجانب الخلفي)' },
  { id: 'center', label: 'البهو الأوسط بين السلمين' },
  { id: 'east-wing', label: 'الجناح الشرقي (جهة مدرج د عادل السعدني - المساحة وGIS)' },
  { id: 'west-wing', label: 'الجناح الغربي (جهة مدرج دكتور حسن يوسف - الجيوماتكس والذكاء الاصطناعي)' }
];

const ZONE_SLOT_ANCHORS: Record<
  FloorId,
  Record<CustomPlaceZone, { pos: [number, number, number]; nodeId: string; wing: IndoorRoom['wing'] }>
> = {
  ground: {
    'front-stairs': { pos: [-3.2, 0.8, 6.4], nodeId: 'n-g-south-corr', wing: 'core' },
    'back-stairs': { pos: [-2.8, 0.8, -6.4], nodeId: 'n-g-lobby-n', wing: 'core' },
    center: { pos: [0, 0.8, 1.8], nodeId: 'n-g-center', wing: 'core' },
    'east-wing': { pos: [14.5, 0.8, 2.2], nodeId: 'n-g-east-lib', wing: 'east' },
    'west-wing': { pos: [-14.5, 0.8, 2.2], nodeId: 'n-g-west-trans', wing: 'west' }
  },
  first: {
    'front-stairs': { pos: [-3.0, 5.0, 6.4], nodeId: 'n-1-south-corr', wing: 'core' },
    'back-stairs': { pos: [-2.8, 5.0, -6.4], nodeId: 'n-1-north-corr', wing: 'core' },
    center: { pos: [0, 5.0, 1.5], nodeId: 'n-1-center', wing: 'core' },
    'east-wing': { pos: [14.5, 5.0, 2.0], nodeId: 'n-1-east-wing-entry', wing: 'east' },
    'west-wing': { pos: [-14.5, 5.0, 2.0], nodeId: 'n-1-west-wing-entry', wing: 'west' }
  },
  second: {
    'front-stairs': { pos: [-2.6, 9.2, 6.4], nodeId: 'n-2-south-c', wing: 'core' },
    'back-stairs': { pos: [-2.6, 9.2, -6.4], nodeId: 'n-2-north-c', wing: 'core' },
    center: { pos: [0, 9.2, 1.5], nodeId: 'n-2-center', wing: 'core' },
    'east-wing': { pos: [10.5, 9.2, 2.2], nodeId: 'n-2-e-front', wing: 'east' },
    'west-wing': { pos: [-10.5, 9.2, 2.2], nodeId: 'n-2-w-front', wing: 'west' }
  },
  third: {
    'front-stairs': { pos: [-2.6, 13.4, 6.4], nodeId: 'n-3-south-c', wing: 'core' },
    'back-stairs': { pos: [-2.6, 13.4, -6.4], nodeId: 'n-3-north-c', wing: 'core' },
    center: { pos: [0, 13.4, 2.0], nodeId: 'n-3-center', wing: 'core' },
    'east-wing': { pos: [10.4, 13.4, 2.2], nodeId: 'n-3-e-front', wing: 'east' },
    'west-wing': { pos: [-10.4, 13.4, 2.2], nodeId: 'n-3-w-front', wing: 'west' }
  }
};

export const CUSTOM_ROOMS_STORAGE_KEY = 'buildingB_custom_rooms_v1';

export interface CreateCustomRoomInput {
  name: string;
  floorId: FloorId;
  zone: CustomPlaceZone;
  code?: string;
  description?: string;
  customPosition?: [number, number, number];
  existingCount?: number;
}

export function findNearestNodeOnFloor(
  floorId: FloorId,
  pos: [number, number, number]
): string {
  const candidates = NAV_NODES.filter((n) => n.floorId === floorId);
  if (candidates.length === 0) return 'n-g-center';
  let best = candidates[0];
  let bestDist = Infinity;
  for (const node of candidates) {
    const d = Math.hypot(
      node.position[0] - pos[0],
      node.position[2] - pos[2]
    );
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best.id;
}

export function resolveZoneFromCoordinates(
  x: number,
  z: number
): CustomPlaceZone {
  if (x > 11.5) return 'east-wing';
  if (x < -11.5) return 'west-wing';
  if (z >= 2.6) return 'front-stairs';
  if (z <= -2.6) return 'back-stairs';
  return 'center';
}

export function createCustomRoom(input: CreateCustomRoomInput): IndoorRoom {
  const floorMeta = FLOORS.find((f) => f.id === input.floorId) ?? FLOORS[0];
  const anchor = ZONE_SLOT_ANCHORS[input.floorId][input.zone];
  const pos: [number, number, number] = input.customPosition
    ? [
        Number(input.customPosition[0].toFixed(2)),
        Number((floorMeta.elevationY + 0.8).toFixed(2)),
        Number(input.customPosition[2].toFixed(2))
      ]
    : [
        anchor.pos[0] + ((input.existingCount ?? 0) % 3) * 0.75,
        anchor.pos[1],
        anchor.pos[2]
      ];

  const nodeId = input.customPosition
    ? findNearestNodeOnFloor(input.floorId, pos)
    : anchor.nodeId;

  const zoneLabel =
    CUSTOM_PLACE_ZONES.find((z) => z.id === input.zone)?.label ?? '';
  const suffixNum = (input.existingCount ?? 0) + 1;
  const floorPrefix =
    input.floorId === 'ground'
      ? 'G'
      : input.floorId === 'first'
        ? '1'
        : input.floorId === 'second'
          ? '2'
          : '3';

  return {
    id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    code: (input.code ?? '').trim() || `${floorPrefix}-U${suffixNum}`,
    name: input.name.trim(),
    floorId: input.floorId,
    wing: input.customPosition
      ? pos[0] > 12
        ? 'east'
        : pos[0] < -12
          ? 'west'
          : 'core'
      : anchor.wing,
    zone:
      input.zone === 'front-stairs'
        ? 'front-stairs'
        : input.zone === 'back-stairs'
          ? 'back-stairs'
          : input.zone === 'center'
            ? 'center'
            : 'wing',
    category: 'administration',
    position: pos,
    nodeId,
    description:
      (input.description ?? '').trim() ||
      `مكان مضاف بواسطة المستخدم في ${floorMeta.label} (${zoneLabel}).`
  };
}

const validNodeIds = new Set(NAV_NODES.map((n) => n.id));
const validFloorIds = new Set<FloorId>(['ground', 'first', 'second', 'third']);

export function loadCustomRooms(): IndoorRoom[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is IndoorRoom =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              typeof item.nodeId === 'string' &&
              validFloorIds.has(item.floorId) &&
              Array.isArray(item.position) &&
              item.position.length === 3
          )
      )
      .map((item) =>
        validNodeIds.has(item.nodeId)
          ? item
          : {
              ...item,
              nodeId: findNearestNodeOnFloor(item.floorId, item.position)
            }
      );
  } catch {
    return [];
  }
}

export function saveCustomRooms(rooms: IndoorRoom[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CUSTOM_ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // ignore storage quota failures
  }
}
