import { FLOORS, INDOOR_ROOMS, type FloorId, type IndoorRoom, type RoomCategory } from '../data/buildingData';
import { findShortestIndoorPath, getFloorExplosionOffset } from './pathfinding';
import type { ViewStructureMode } from '../data/buildingData';

export type GisThematicLayer = 'standard' | 'zoning' | 'heatmap' | 'isochrone';

export interface Wgs84Coord {
  lat: number;
  lng: number;
}

export interface UtmCoord {
  zone: string;
  easting: number;
  northing: number;
}

export interface GisCoordinateReadout {
  wgs84: Wgs84Coord;
  utm: UtmCoord;
  elevationAslMeters: number;
  localX: number;
  localZ: number;
}

export interface BufferRoomMatch {
  room: IndoorRoom;
  euclideanMeters: number;
  walkingMeters: number | null;
  walkingSeconds: number | null;
}

export interface SpatialBufferResult {
  centerRoom: IndoorRoom;
  radiusMeters: number;
  matches: BufferRoomMatch[];
  totalCapacity: number;
  byCategory: Partial<Record<RoomCategory, number>>;
}

export type IsochroneTier = 'fast' | 'medium' | 'far' | 'unreachable';

export interface IsochroneRoomEntry {
  roomId: string;
  distanceMeters: number;
  seconds: number;
  tier: IsochroneTier;
}

export interface BuildingGisStats {
  buildingName: string;
  datum: string;
  utmZone: string;
  footprintAreaSqM: number;
  grossFloorAreaSqM: number;
  totalRooms: number;
  totalFloors: number;
  totalCapacity: number;
  elevationRangeAsl: [number, number];
}

export interface MeasurePoint2D {
  x: number;
  z: number;
}

export interface MeasureSummary {
  pointCount: number;
  totalMeters: number;
  segmentMeters: number[];
  lastBearingDeg: number | null;
  areaSqM: number;
}

// Calibrated Geodetic Reference: Faculty of Arts & Humanities Building B, Suez Canal University, Ismailia
export const SCU_BUILDING_B_ORIGIN = {
  lat: 30.62092,
  lng: 32.26834,
  elevationAslMeters: 16.4,
  utmZone: '36R',
  utmEasting: 429880.4,
  utmNorthing: 3387742.8
};

const METERS_PER_DEG_LAT = 110862;
const METERS_PER_DEG_LNG = 95495; // ~111320 * cos(30.62°)

export function localToWgs84(localX: number, localZ: number): Wgs84Coord {
  // Local +X = East, Local -Z = North
  const dEast = localX;
  const dNorth = -localZ;
  return {
    lat: SCU_BUILDING_B_ORIGIN.lat + dNorth / METERS_PER_DEG_LAT,
    lng: SCU_BUILDING_B_ORIGIN.lng + dEast / METERS_PER_DEG_LNG
  };
}

export function localToUtm36N(localX: number, localZ: number): UtmCoord {
  return {
    zone: SCU_BUILDING_B_ORIGIN.utmZone,
    easting: SCU_BUILDING_B_ORIGIN.utmEasting + localX,
    northing: SCU_BUILDING_B_ORIGIN.utmNorthing - localZ
  };
}

export function getGisReadout(
  localX: number,
  localZ: number,
  floorId: FloorId = 'ground'
): GisCoordinateReadout {
  const floorMeta = FLOORS.find((f) => f.id === floorId) ?? FLOORS[0];
  return {
    wgs84: localToWgs84(localX, localZ),
    utm: localToUtm36N(localX, localZ),
    elevationAslMeters: Number((SCU_BUILDING_B_ORIGIN.elevationAslMeters + floorMeta.elevationY).toFixed(1)),
    localX: Number(localX.toFixed(1)),
    localZ: Number(localZ.toFixed(1))
  };
}

export function formatWgs84(coord: Wgs84Coord): string {
  return `${coord.lat.toFixed(5)}° N, ${coord.lng.toFixed(5)}° E`;
}

export function formatUtm(utm: UtmCoord): string {
  return `${utm.zone} ${Math.round(utm.easting)}E · ${Math.round(utm.northing)}N`;
}

export function computeSpatialBufferAnalysis(
  centerRoomId: string,
  radiusMeters: number,
  rooms: IndoorRoom[] = INDOOR_ROOMS,
  accessibleOnly = false
): SpatialBufferResult | null {
  const centerRoom = rooms.find((r) => r.id === centerRoomId);
  if (!centerRoom) return null;

  const clampedRadius = Math.max(2, Math.min(80, radiusMeters));
  const matches: BufferRoomMatch[] = [];
  const byCategory: Partial<Record<RoomCategory, number>> = {};
  let totalCapacity = 0;

  for (const room of rooms) {
    const dx = room.position[0] - centerRoom.position[0];
    const dy = (room.position[1] - centerRoom.position[1]) * 0.75; // vertical weight
    const dz = room.position[2] - centerRoom.position[2];
    const dist = Math.hypot(dx, dy, dz);

    if (dist <= clampedRadius) {
      const route =
        room.id === centerRoom.id
          ? { found: true, totalDistanceMeters: 0, estimatedSeconds: 0 }
          : findShortestIndoorPath(centerRoom.id, room.id, { accessibleOnly, rooms });

      matches.push({
        room,
        euclideanMeters: Math.round(dist * 10) / 10,
        walkingMeters: route.found ? route.totalDistanceMeters : null,
        walkingSeconds: route.found ? route.estimatedSeconds : null
      });
      totalCapacity += room.capacity ?? 0;
      byCategory[room.category] = (byCategory[room.category] ?? 0) + 1;
    }
  }

  matches.sort((a, b) => a.euclideanMeters - b.euclideanMeters);

  return {
    centerRoom,
    radiusMeters: clampedRadius,
    matches,
    totalCapacity,
    byCategory
  };
}

export function computeFloorIsochroneZones(
  originId: string,
  rooms: IndoorRoom[] = INDOOR_ROOMS,
  accessibleOnly = false
): Record<string, IsochroneRoomEntry> {
  const result: Record<string, IsochroneRoomEntry> = {};

  for (const room of rooms) {
    if (room.id === originId) {
      result[room.id] = {
        roomId: room.id,
        distanceMeters: 0,
        seconds: 0,
        tier: 'fast'
      };
      continue;
    }

    const route = findShortestIndoorPath(originId, room.id, { accessibleOnly, rooms });
    if (!route.found) {
      result[room.id] = {
        roomId: room.id,
        distanceMeters: 999,
        seconds: 999,
        tier: 'unreachable'
      };
      continue;
    }

    const tier: IsochroneTier =
      route.estimatedSeconds <= 18
        ? 'fast'
        : route.estimatedSeconds <= 38
          ? 'medium'
          : 'far';

    result[room.id] = {
      roomId: room.id,
      distanceMeters: route.totalDistanceMeters,
      seconds: route.estimatedSeconds,
      tier
    };
  }

  return result;
}

export function findNearestFacility(
  originId: string,
  predicate: (room: IndoorRoom) => boolean,
  rooms: IndoorRoom[] = INDOOR_ROOMS,
  accessibleOnly = false
): { room: IndoorRoom; distanceMeters: number; estimatedSeconds: number } | null {
  let best: { room: IndoorRoom; distanceMeters: number; estimatedSeconds: number } | null = null;

  for (const candidate of rooms) {
    if (!predicate(candidate)) continue;
    if (candidate.id === originId) {
      return { room: candidate, distanceMeters: 0, estimatedSeconds: 0 };
    }
    const route = findShortestIndoorPath(originId, candidate.id, { accessibleOnly, rooms });
    if (!route.found) continue;
    if (!best || route.totalDistanceMeters < best.distanceMeters) {
      best = {
        room: candidate,
        distanceMeters: route.totalDistanceMeters,
        estimatedSeconds: route.estimatedSeconds
      };
    }
  }

  return best;
}

export function computeBuildingGisStats(rooms: IndoorRoom[] = INDOOR_ROOMS): BuildingGisStats {
  // Core (26x22=572) + West Wing (23x16=368) + East Wing (23x16=368) on ground/first -> ~1308 m² footprint
  const footprintAreaSqM = 1308;
  // Ground (1308) + First (1308) + Second (572) + Third (572)
  const grossFloorAreaSqM = 3760;
  const totalCapacity = rooms.reduce((acc, r) => acc + (r.capacity ?? 0), 0);

  return {
    buildingName: 'كلية الآداب والعلوم الإنسانية — مبنى ب',
    datum: 'WGS84 / EPSG:32636',
    utmZone: SCU_BUILDING_B_ORIGIN.utmZone,
    footprintAreaSqM,
    grossFloorAreaSqM,
    totalRooms: rooms.length,
    totalFloors: FLOORS.length,
    totalCapacity,
    elevationRangeAsl: [
      SCU_BUILDING_B_ORIGIN.elevationAslMeters,
      Number((SCU_BUILDING_B_ORIGIN.elevationAslMeters + FLOORS[FLOORS.length - 1].elevationY).toFixed(1))
    ]
  };
}

export function computeMeasureMetrics(points: MeasurePoint2D[]): MeasureSummary {
  if (points.length < 2) {
    return {
      pointCount: points.length,
      totalMeters: 0,
      segmentMeters: [],
      lastBearingDeg: null,
      areaSqM: 0
    };
  }

  const segmentMeters: number[] = [];
  let totalMeters = 0;
  let lastBearingDeg: number | null = null;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    segmentMeters.push(Math.round(d * 10) / 10);
    totalMeters += d;
    if (i === points.length - 1 && d > 0.05) {
      // North is -Z, East is +X => atan2(dx, -dz)
      const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
      lastBearingDeg = Math.round(((deg % 360) + 360) % 360);
    }
  }

  let areaSqM = 0;
  if (points.length >= 3) {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      sum += p1.x * p2.z - p2.x * p1.z;
    }
    areaSqM = Math.round(Math.abs(sum) * 0.5 * 10) / 10;
  }

  return {
    pointCount: points.length,
    totalMeters: Math.round(totalMeters * 10) / 10,
    segmentMeters,
    lastBearingDeg,
    areaSqM
  };
}

export function getRoomWorldElevationY(room: IndoorRoom, mode: ViewStructureMode): number {
  const fMeta = FLOORS.find((f) => f.id === room.floorId) ?? FLOORS[0];
  return fMeta.elevationY + getFloorExplosionOffset(fMeta.index, mode);
}
