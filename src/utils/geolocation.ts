import type { IndoorRoom, ViewStructureMode } from '../data/buildingData';
import { buildArchitecturalPathPoints, type PathWaypoint } from './pathfinding';

export interface GeoCoords {
  lat: number;
  lng: number;
}

export interface CampusProximityResult {
  status: 'at-building' | 'on-campus' | 'off-campus';
  distanceMeters: number;
  suggestedOriginId: string;
  bearingLabelAr: string;
  summaryAr: string;
}

export interface WalkCameraPose {
  eye: [number, number, number];
  lookAt: [number, number, number];
  markerPos: [number, number, number];
}

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function getArabicBearingDirection(from: GeoCoords, to: GeoCoords): string {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;

  if (bearing >= 337.5 || bearing < 22.5) return 'الشمال';
  if (bearing < 67.5) return 'الشمال الشرقي';
  if (bearing < 112.5) return 'الشرق';
  if (bearing < 157.5) return 'الجنوب الشرقي';
  if (bearing < 202.5) return 'الجنوب';
  if (bearing < 247.5) return 'الجنوب الغربي';
  if (bearing < 292.5) return 'الغرب';
  return 'الشمال الغربي';
}

/**
 * Evaluates user's live GPS location against Building B's live Google Places coordinates.
 */
export function resolveUserCampusStatus(
  userCoords: GeoCoords,
  buildingCoords: GeoCoords
): CampusProximityResult {
  const dist = Math.round(haversineMeters(userCoords, buildingCoords));
  const dir = getArabicBearingDirection(userCoords, buildingCoords);

  if (dist <= 65) {
    return {
      status: 'at-building',
      distanceMeters: dist,
      suggestedOriginId: 'entrance-main',
      bearingLabelAr: dir,
      summaryAr: `أنت الآن عند مبنى ب (دقة الموقع ±${Math.max(5, dist)} م). تم تعيين المدخل الرئيسي كنقطة انطلاق، ويمكنك اختيار أقرب قاعة منك إذا كنت في دور علوي.`
    };
  }

  if (dist <= 900) {
    // Choose west or east entrance slightly based on relative longitude if approaching from side
    const suggested =
      userCoords.lng > buildingCoords.lng + 0.00035
        ? 'faculty-library'
        : userCoords.lng < buildingCoords.lng - 0.00035
          ? 'trans-english'
          : 'entrance-main';

    return {
      status: 'on-campus',
      distanceMeters: dist,
      suggestedOriginId: suggested,
      bearingLabelAr: dir,
      summaryAr: `تم تحديد موقعك داخل الحرم الجامعي على بُعد ${dist} متر باتجاه ${dir} من مبنى ب. تم توجيه المسار من أقرب مدخل إليك.`
    };
  }

  const km = (dist / 1000).toFixed(1);
  return {
    status: 'off-campus',
    distanceMeters: dist,
    suggestedOriginId: 'entrance-main',
    bearingLabelAr: dir,
    summaryAr: `موقعك الحالي يبعد ${km} كم باتجاه ${dir} عن مبنى ب. تم ضبط المسار الداخلي بدءاً من المدخل الرئيسي (G-00)، ويمكنك فتح خريطة الحرم للوصول إلى الكلية.`
  };
}

/**
 * Finds a room by exact code (e.g. G-01, 3-04, 1-A1) or Arabic name/keyword for indoor check-in.
 */
export function findRoomByCheckInQuery(
  rooms: IndoorRoom[],
  rawInput: string
): IndoorRoom | null {
  const q = rawInput.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;

  const compactQ = q.replace(/[-/\s]/g, '');

  const exactCode = rooms.find((r) => r.code.toLowerCase() === q);
  if (exactCode) return exactCode;

  const compactExactCode = rooms.find(
    (r) => r.code.toLowerCase().replace(/[-/\s]/g, '') === compactQ
  );
  if (compactExactCode) return compactExactCode;

  const byName = rooms.find(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      (r.characterName ? r.characterName.toLowerCase().includes(q) : false)
  );
  if (byName) return byName;

  const partialCode = rooms.find((r) =>
    r.code.toLowerCase().replace(/[-/\s]/g, '').includes(compactQ)
  );
  return partialCode ?? null;
}

/**
 * Computes a realistic eye-level camera pose & floor beacon position along the 3D route
 * for a given step index (0 .. stepsLength - 1).
 */
export function computeWalkPoseForStep(
  waypoints: PathWaypoint[],
  stepIndex: number,
  totalSteps: number,
  structureMode: ViewStructureMode,
  pathHeightOffset = 0.85
): WalkCameraPose | null {
  const pts = buildArchitecturalPathPoints(waypoints, structureMode, pathHeightOffset);
  if (pts.length === 0) return null;

  if (pts.length === 1) {
    const p = pts[0];
    return {
      eye: [p[0], p[1] + 1.65, p[2] + 3.0],
      lookAt: [p[0], p[1] + 0.6, p[2]],
      markerPos: [p[0], p[1] - pathHeightOffset + 0.05, p[2]]
    };
  }

  const ratio =
    totalSteps <= 1 ? 0 : Math.min(1, Math.max(0, stepIndex / (totalSteps - 1)));
  const scaled = ratio * (pts.length - 1);
  const segIdx = Math.min(pts.length - 2, Math.floor(scaled));
  const localT = scaled - segIdx;

  const a = pts[segIdx];
  const b = pts[segIdx + 1];
  const cur: [number, number, number] = [
    a[0] + (b[0] - a[0]) * localT,
    a[1] + (b[1] - a[1]) * localT,
    a[2] + (b[2] - a[2]) * localT
  ];

  // Look ahead along the route direction (switch to next leg cleanly near corners)
  const distToNext = Math.hypot(b[0] - cur[0], b[2] - cur[2]);
  const lookIdx =
    distToNext < 1.8 && segIdx + 2 < pts.length ? segIdx + 2 : segIdx + 1;
  const lookTarget = pts[lookIdx];
  let dx = lookTarget[0] - cur[0];
  let dz = lookTarget[2] - cur[2];
  const horiz = Math.hypot(dx, dz);
  if (horiz < 0.25) {
    dx = 0;
    dz = -1;
  } else {
    dx /= horiz;
    dz /= horiz;
  }

  // Standing human eye-level (~1.95m above floor slab)
  const floorY = cur[1] - pathHeightOffset;
  const eye: [number, number, number] = [
    cur[0] - dx * 0.35,
    floorY + 1.95,
    cur[2] - dz * 0.35
  ];
  const lookAt: [number, number, number] = [
    cur[0] + dx * 6.5,
    floorY + 1.15,
    cur[2] + dz * 6.5
  ];

  return {
    eye,
    lookAt,
    markerPos: [cur[0] + dx * 1.5, floorY + 0.06, cur[2] + dz * 1.5]
  };
}
