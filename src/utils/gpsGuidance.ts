import {
  FLOORS,
  type FloorId,
  type IndoorRoom,
  type ViewStructureMode
} from '../data/buildingData';
import {
  buildArchitecturalPathPoints,
  getFloorExplosionOffset,
  type IndoorRouteResult
} from './pathfinding';
import type { WalkCameraPose } from './geolocation';

export type GpsTurnKind =
  | 'start'
  | 'straight'
  | 'slight-right'
  | 'right'
  | 'slight-left'
  | 'left'
  | 'u-turn'
  | 'stairs-up'
  | 'stairs-down'
  | 'elevator'
  | 'arrive';

export interface WalkerPose3D {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
}

export interface LiveGpsGuidance {
  currentFloorId: FloorId;
  currentFloorIndex: number;
  currentFloorLabel: string;
  headingAr: string;
  nearestRoom: IndoorRoom | null;
  nearStairSide: 'west' | 'east' | null;
  nearStairLabel: string | null;
  canClimbUp: boolean;
  canClimbDown: boolean;
  hasRoute: boolean;
  turnKind: GpsTurnKind;
  instructionAr: string;
  subInstructionAr: string;
  remainingMeters: number;
  etaSeconds: number;
  progressPercent: number;
  cueKey: string;
}

const floorLabelMap: Record<FloorId, string> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f.label])
) as Record<FloorId, string>;

/**
 * Resolves the closest FloorMeta from an eye or foot Y coordinate under a given structureMode.
 */
export function resolveFloorFromY(
  worldY: number,
  structureMode: ViewStructureMode
): (typeof FLOORS)[number] {
  let best = FLOORS[0];
  let bestDist = Infinity;
  // Walk eye height sits ~1.85m above floor slab; compare against floor surface + 1.0
  for (const floor of FLOORS) {
    const floorSurfaceY = floor.elevationY + getFloorExplosionOffset(floor.index, structureMode);
    const d = Math.abs(worldY - (floorSurfaceY + 1.2));
    if (d < bestDist) {
      bestDist = d;
      best = floor;
    }
  }
  return best;
}

/**
 * Maps an indoor (dirX, dirZ) facing vector to a clear Arabic building compass direction.
 * Building B layout: -Z = North (rear/restrooms), +Z = South (front entrance), +X = East wing, -X = West wing.
 */
export function computeCompassHeadingAr(dirX: number, dirZ: number): string {
  const len = Math.hypot(dirX, dirZ);
  if (len < 0.001) return 'الشمال (داخل المبنى)';
  const nx = dirX / len;
  const nz = dirZ / len;
  // Angle in degrees where -Z is 0 (North), +X is 90 (East), +Z is 180 (South), -X is 270 (West)
  const deg = ((Math.atan2(nx, -nz) * 180) / Math.PI + 360) % 360;

  if (deg >= 337.5 || deg < 22.5) return 'الشمال (خلف المبنى)';
  if (deg < 67.5) return 'الشمال الشرقي';
  if (deg < 112.5) return 'الشرق (جناح د. عادل)';
  if (deg < 157.5) return 'الجنوب الشرقي';
  if (deg < 202.5) return 'الجنوب (البوابة الرئيسية)';
  if (deg < 247.5) return 'الجنوب الغربي';
  if (deg < 292.5) return 'الغرب (جناح د. حسن)';
  return 'الشمال الغربي';
}

/**
 * Computes relative GPS turn classification from walker's forward (fx, fz) to target direction (tx, tz).
 */
export function computeRelativeTurnKind(
  fx: number,
  fz: number,
  tx: number,
  tz: number
): GpsTurnKind {
  const fLen = Math.hypot(fx, fz);
  const tLen = Math.hypot(tx, tz);
  if (fLen < 0.01 || tLen < 0.01) return 'straight';

  const nfx = fx / fLen;
  const nfz = fz / fLen;
  const ntx = tx / tLen;
  const ntz = tz / tLen;

  const dot = Math.max(-1, Math.min(1, nfx * ntx + nfz * ntz));
  // Cross product Y in XZ plane: (fx * tz - fz * tx).
  // With Y-up, +X = right when facing -Z: fx=0,fz=-1 and tx=1,tz=0 -> cross = 0 - (-1)*(1) = +1 (right turn!).
  const crossY = nfx * ntz - nfz * ntx;
  const angleDeg = (Math.acos(dot) * 180) / Math.PI;

  if (angleDeg <= 24) return 'straight';
  if (angleDeg >= 142) return 'u-turn';
  if (crossY > 0) {
    return angleDeg <= 55 ? 'slight-right' : 'right';
  }
  return angleDeg <= 55 ? 'slight-left' : 'left';
}

export function formatTurnPrefixAr(turnKind: GpsTurnKind): string {
  switch (turnKind) {
    case 'straight':
      return 'اتجه للأمام مباشرة';
    case 'slight-right':
      return 'انحرف قليلاً لليمين';
    case 'right':
      return 'انعطف يميناً';
    case 'slight-left':
      return 'انحرف قليلاً لليسار';
    case 'left':
      return 'انعطف يساراً';
    case 'u-turn':
      return 'استدر للخلف';
    case 'stairs-up':
      return 'اصعد السلم للأعلى';
    case 'stairs-down':
      return 'انزل السلم للأسفل';
    case 'elevator':
      return 'استخدم المصعد';
    case 'arrive':
      return 'وصلت إلى وجهتك';
    default:
      return 'تحرك نحو المسار';
  }
}

/**
 * Evaluates real-time GPS-style turn-by-turn guidance for a walker moving inside Building B.
 */
export function evaluateLiveWalkingGps(
  pose: WalkerPose3D,
  route: IndoorRouteResult | null,
  structureMode: ViewStructureMode,
  rooms: IndoorRoom[]
): LiveGpsGuidance {
  const floorMeta = resolveFloorFromY(pose.y, structureMode);
  const headingAr = computeCompassHeadingAr(pose.dirX, pose.dirZ);

  // Detect nearest room on current floor
  let nearestRoom: IndoorRoom | null = null;
  let nearestDist = Infinity;
  for (const r of rooms) {
    if (r.floorId !== floorMeta.id) continue;
    const d = Math.hypot(r.position[0] - pose.x, r.position[2] - pose.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearestRoom = r;
    }
  }

  // Detect stairwell proximity (west stairwell at x=-5.8, east stairwell at x=5.8, z in [-3.4, 3.4])
  let nearStairSide: 'west' | 'east' | null = null;
  let nearStairLabel: string | null = null;
  if (Math.abs(pose.z) <= 3.6) {
    if (Math.abs(pose.x + 5.8) <= 2.3) {
      nearStairSide = 'west';
      nearStairLabel = floorMeta.index <= 1 ? 'سلم شمال (يسار)' : 'سلم يسار';
    } else if (Math.abs(pose.x - 5.8) <= 2.3) {
      nearStairSide = 'east';
      nearStairLabel = 'سلم يمين';
    }
  }

  const canClimbUp = floorMeta.index < FLOORS.length - 1;
  const canClimbDown = floorMeta.index > 0;

  if (!route || !route.found || route.waypoints.length < 2) {
    const landmarkText =
      nearestRoom && nearestDist < 8.5
        ? `بجوار ${nearestRoom.name}`
        : Math.abs(pose.x) < 12 && Math.abs(pose.z) < 4
          ? 'في البهو المركزي'
          : 'في الممر الداخلي';

    const stairHint = nearStairLabel
      ? `أنت عند ${nearStairLabel} — يمكنك الصعود أو النزول بين الأدوار`
      : `تتجه نحو ${headingAr}`;

    return {
      currentFloorId: floorMeta.id,
      currentFloorIndex: floorMeta.index,
      currentFloorLabel: floorMeta.label,
      headingAr,
      nearestRoom,
      nearStairSide,
      nearStairLabel,
      canClimbUp,
      canClimbDown,
      hasRoute: false,
      turnKind: nearStairLabel ? (canClimbUp ? 'stairs-up' : 'stairs-down') : 'straight',
      instructionAr: `${floorMeta.label} · ${landmarkText}`,
      subInstructionAr: stairHint,
      remainingMeters: 0,
      etaSeconds: 0,
      progressPercent: 0,
      cueKey: `free-${floorMeta.id}-${nearestRoom?.id ?? 'hall'}-${nearStairSide ?? 'none'}`
    };
  }

  const pts = buildArchitecturalPathPoints(route.waypoints, structureMode, 0.24);
  if (pts.length < 2) {
    return {
      currentFloorId: floorMeta.id,
      currentFloorIndex: floorMeta.index,
      currentFloorLabel: floorMeta.label,
      headingAr,
      nearestRoom,
      nearStairSide,
      nearStairLabel,
      canClimbUp,
      canClimbDown,
      hasRoute: true,
      turnKind: 'arrive',
      instructionAr: 'وصلت إلى وجهتك المطلوبة',
      subInstructionAr: floorMeta.label,
      remainingMeters: 0,
      etaSeconds: 0,
      progressPercent: 100,
      cueKey: `arrive-${route.destinationId}`
    };
  }

  // Project walker position onto closest polyline segment
  let bestSegIdx = 0;
  let bestT = 0;
  let bestDistSq = Infinity;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const lenSq = abx * abx + aby * aby + abz * abz;
    let t = 0;
    if (lenSq > 0.0001) {
      t =
        ((pose.x - a[0]) * abx + (pose.y - a[1]) * aby + (pose.z - a[2]) * abz) /
        lenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const px = a[0] + abx * t;
    const py = a[1] + aby * t;
    const pz = a[2] + abz * t;
    const dSq = (pose.x - px) ** 2 + ((pose.y - py) * 1.6) ** 2 + (pose.z - pz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSegIdx = i;
      bestT = t;
    }
  }

  // Compute remaining distance from projected point to end
  let totalPathLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(
      pts[i + 1][0] - pts[i][0],
      pts[i + 1][1] - pts[i][1],
      pts[i + 1][2] - pts[i][2]
    );
    segLens.push(l);
    totalPathLen += l;
  }

  let walkedLen = 0;
  for (let i = 0; i < bestSegIdx; i++) {
    walkedLen += segLens[i];
  }
  walkedLen += segLens[bestSegIdx] * bestT;
  const remainingRaw = Math.max(0, totalPathLen - walkedLen);
  const remainingMeters = Math.round(remainingRaw);
  const etaSeconds = remainingMeters <= 1 ? 0 : Math.max(2, Math.round(remainingRaw / 1.15));
  const progressPercent =
    totalPathLen > 0.2 ? Math.min(100, Math.round((walkedLen / totalPathLen) * 100)) : 100;

  const destPt = pts[pts.length - 1];
  const distToDest = Math.hypot(destPt[0] - pose.x, destPt[2] - pose.z);
  const sameDestFloor =
    Math.abs(destPt[1] - (floorMeta.elevationY + getFloorExplosionOffset(floorMeta.index, structureMode) + 0.24)) < 2.2;

  if (distToDest < 2.3 && sameDestFloor) {
    const destRoom = rooms.find((r) => r.id === route.destinationId);
    return {
      currentFloorId: floorMeta.id,
      currentFloorIndex: floorMeta.index,
      currentFloorLabel: floorMeta.label,
      headingAr,
      nearestRoom,
      nearStairSide,
      nearStairLabel,
      canClimbUp,
      canClimbDown,
      hasRoute: true,
      turnKind: 'arrive',
      instructionAr: `وصلت إلى ${destRoom?.name ?? 'وجهتك'}!`,
      subInstructionAr: `${floorMeta.label} · انتهى المسار بنجاح`,
      remainingMeters: 0,
      etaSeconds: 0,
      progressPercent: 100,
      cueKey: `arrive-${route.destinationId}`
    };
  }

  // Pick a lookahead point at least ~2.5m ahead along the path
  let targetPt = pts[bestSegIdx + 1];
  let legDist = Math.hypot(targetPt[0] - pose.x, targetPt[2] - pose.z);
  let targetIdx = bestSegIdx + 1;
  while (legDist < 2.1 && targetIdx + 1 < pts.length) {
    targetIdx++;
    targetPt = pts[targetIdx];
    legDist = Math.hypot(targetPt[0] - pose.x, targetPt[2] - pose.z);
  }

  const dy = targetPt[1] - pts[bestSegIdx][1];
  let turnKind: GpsTurnKind;
  let instructionAr: string;
  let subInstructionAr: string;

  if (Math.abs(dy) > 1.35) {
    const goingUp = dy > 0;
    const targetFloor = resolveFloorFromY(targetPt[1] + 1.0, structureMode);
    turnKind = goingUp ? 'stairs-up' : 'stairs-down';
    instructionAr = goingUp
      ? `اصعد السلم للأعلى إلى ${targetFloor.label}`
      : `انزل السلم للأسفل إلى ${targetFloor.label}`;
    subInstructionAr = nearStairLabel
      ? `أنت عند ${nearStairLabel} — اضغط زر الصعود/النزول أو واصل السير`
      : `توجّه نحو السلم (${Math.max(1, Math.round(legDist))} م)`;
  } else {
    const tx = targetPt[0] - pose.x;
    const tz = targetPt[2] - pose.z;
    turnKind = computeRelativeTurnKind(pose.dirX, pose.dirZ, tx, tz);
    const metersAhead = Math.max(1, Math.round(legDist));
    const prefix = formatTurnPrefixAr(turnKind);

    // Find upcoming readable step hint
    const destRoom = rooms.find((r) => r.id === route.destinationId);
    const nextCompass = computeCompassHeadingAr(tx, tz);
    instructionAr =
      turnKind === 'straight'
        ? `${prefix} لمسافة ${metersAhead} م`
        : `${prefix} ثم سر ${metersAhead} م`;
    subInstructionAr = `الاتجاه: ${nextCompass} · نحو ${destRoom?.name ?? 'الوجهة'}`;
  }

  return {
    currentFloorId: floorMeta.id,
    currentFloorIndex: floorMeta.index,
    currentFloorLabel: floorMeta.label,
    headingAr,
    nearestRoom,
    nearStairSide,
    nearStairLabel,
    canClimbUp,
    canClimbDown,
    hasRoute: true,
    turnKind,
    instructionAr,
    subInstructionAr,
    remainingMeters,
    etaSeconds,
    progressPercent,
    cueKey: `${floorMeta.id}-${turnKind}-${targetIdx}`
  };
}

/**
 * Computes a smooth continuous 1st-person camera pose along the architectural 3D polyline
 * for normalized progress t in [0, 1]. Used for smooth GPS Auto-Walk playback.
 */
export function computeContinuousWalkPose(
  route: IndoorRouteResult,
  progress01: number,
  structureMode: ViewStructureMode,
  pathHeightOffset = 0.24
): WalkCameraPose | null {
  if (!route.found || route.waypoints.length === 0) return null;
  const pts = buildArchitecturalPathPoints(route.waypoints, structureMode, pathHeightOffset);
  if (pts.length === 0) return null;
  if (pts.length === 1) {
    const p = pts[0];
    return {
      eye: [p[0], p[1] + 1.68, p[2] + 2.8],
      lookAt: [p[0], p[1] + 1.0, p[2]],
      markerPos: [p[0], p[1] - pathHeightOffset + 0.05, p[2]]
    };
  }

  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(
      pts[i + 1][0] - pts[i][0],
      pts[i + 1][1] - pts[i][1],
      pts[i + 1][2] - pts[i][2]
    );
    segLens.push(l);
    totalLen += l;
  }

  if (totalLen < 0.05) {
    const p = pts[0];
    return {
      eye: [p[0], p[1] + 1.68, p[2] + 2.5],
      lookAt: [p[0], p[1] + 1.1, p[2]],
      markerPos: [p[0], p[1] - pathHeightOffset + 0.05, p[2]]
    };
  }

  const clamped = Math.max(0, Math.min(1, progress01));
  const targetDist = clamped * totalLen;

  let accum = 0;
  let segIdx = 0;
  let localT = 0;
  for (let i = 0; i < segLens.length; i++) {
    const l = segLens[i];
    if (accum + l >= targetDist || i === segLens.length - 1) {
      segIdx = i;
      localT = l > 0.0001 ? Math.min(1, Math.max(0, (targetDist - accum) / l)) : 0;
      break;
    }
    accum += l;
  }

  const a = pts[segIdx];
  const b = pts[segIdx + 1];
  const cur: [number, number, number] = [
    a[0] + (b[0] - a[0]) * localT,
    a[1] + (b[1] - a[1]) * localT,
    a[2] + (b[2] - a[2]) * localT
  ];

  // Look ahead smoothly along upcoming segment
  const distToB = Math.hypot(b[0] - cur[0], b[2] - cur[2]);
  const lookTarget =
    distToB < 1.3 && segIdx + 2 < pts.length ? pts[segIdx + 2] : b;
  let dx = lookTarget[0] - cur[0];
  let dyLook = lookTarget[1] - cur[1];
  let dz = lookTarget[2] - cur[2];
  const horiz = Math.hypot(dx, dz);
  if (horiz < 0.15) {
    dx = 0;
    dz = -1;
  } else {
    dx /= horiz;
    dz /= horiz;
  }

  const floorY = cur[1] - pathHeightOffset;
  const eye: [number, number, number] = [
    cur[0] - dx * 0.25,
    floorY + 1.85,
    cur[2] - dz * 0.25
  ];
  const lookAt: [number, number, number] = [
    cur[0] + dx * 6.0,
    floorY + 1.35 + Math.max(-0.9, Math.min(1.4, dyLook * 0.35)),
    cur[2] + dz * 6.0
  ];

  return {
    eye,
    lookAt,
    markerPos: [cur[0], floorY + 0.06, cur[2]]
  };
}

export function getFloorLabelAr(floorId: FloorId): string {
  return floorLabelMap[floorId] ?? floorId;
}
