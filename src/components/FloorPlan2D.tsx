import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Compass,
  Footprints,
  MapPin,
  Navigation,
  Sparkles,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  FLOORS,
  getRoomVisualMedia,
  type FloorId,
  type IndoorRoom
} from '../data/buildingData';
import {
  buildArchitecturalPathPoints,
  formatWalkingDuration,
  type IndoorRouteResult
} from '../utils/pathfinding';
import { resolveFloorFromY, type WalkerPose3D } from '../utils/gpsGuidance';

interface FloorPlan2DProps {
  floorId: FloorId;
  onChangeFloor: (floorId: FloorId) => void;
  allRooms: IndoorRoom[];
  selectedRoomId: string | null;
  userLocationRoomId: string | null;
  activeRoute: IndoorRouteResult | null;
  walkerPose: WalkerPose3D | null;
  gpsPulseActive?: boolean;
  onSelectRoom: (roomId: string) => void;
  onSetAsCurrentLocation: (roomId: string) => void;
  onNavigateToRoom: (roomId: string) => void;
  onOpenIn3D: (floorId: FloorId) => void;
  onStartGpsWalk: () => void;
}

const WORLD_MIN_X = -38;
const WORLD_MAX_X = 38;
const WORLD_MIN_Z = -12.5;
const WORLD_MAX_Z = 12.5;
const WORLD_W = WORLD_MAX_X - WORLD_MIN_X; // 76
const WORLD_H = WORLD_MAX_Z - WORLD_MIN_Z; // 25

function toPercentX(wx: number): number {
  return ((wx - WORLD_MIN_X) / WORLD_W) * 100;
}

function toPercentZ(wz: number): number {
  return ((wz - WORLD_MIN_Z) / WORLD_H) * 100;
}

const CATEGORY_BADGE_BG: Record<IndoorRoom['category'], string> = {
  entrance: 'bg-teal-700 border-teal-800 text-white',
  auditorium: 'bg-[#9A3B2A] border-[#7f2d1f] text-white',
  hall: 'bg-amber-600 border-amber-700 text-white',
  administration: 'bg-blue-700 border-blue-800 text-white',
  department: 'bg-indigo-700 border-indigo-800 text-white',
  facility: 'bg-stone-700 border-stone-800 text-white'
};

export function FloorPlan2D({
  floorId,
  onChangeFloor,
  allRooms,
  selectedRoomId,
  userLocationRoomId,
  activeRoute,
  walkerPose,
  gpsPulseActive = false,
  onSelectRoom,
  onSetAsCurrentLocation,
  onNavigateToRoom,
  onOpenIn3D,
  onStartGpsWalk
}: FloorPlan2DProps) {
  const floorMeta = FLOORS.find((f) => f.id === floorId) ?? FLOORS[0];
  const floorIndex = floorMeta.index;
  const hasWings = floorId === 'ground' || floorId === 'first';

  const [zoomScale, setZoomScale] = useState<number>(1);

  const floorRooms = useMemo(
    () => allRooms.filter((r) => r.floorId === floorId),
    [allRooms, floorId]
  );

  const selectedRoom = selectedRoomId
    ? allRooms.find((r) => r.id === selectedRoomId)
    : undefined;

  const userLocRoom = userLocationRoomId
    ? allRooms.find((r) => r.id === userLocationRoomId)
    : undefined;

  // Project 3D architectural route points onto active 2D floor vs other floors
  const route2D = useMemo(() => {
    if (!activeRoute || !activeRoute.found || activeRoute.waypoints.length < 2) {
      return { activeSegments: [] as string[], dimmedPath: '' };
    }
    const pts = buildArchitecturalPathPoints(activeRoute.waypoints, 'cutaway', 0.24);
    const dimmedPath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0]} ${p[2]}`).join(' ');

    const segments: string[] = [];
    let currentD = '';
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const fMeta = resolveFloorFromY(p[1] + 1.0, 'cutaway');
      const onThisFloor = fMeta.id === floorId;
      if (onThisFloor) {
        currentD += currentD ? ` L ${p[0]} ${p[2]}` : `M ${p[0]} ${p[2]}`;
      } else if (currentD) {
        segments.push(currentD);
        currentD = '';
      }
    }
    if (currentD) segments.push(currentD);

    return { activeSegments: segments, dimmedPath };
  }, [activeRoute, floorId]);

  const walkerOnThisFloor = useMemo(() => {
    if (!walkerPose) return null;
    const wFloor = resolveFloorFromY(walkerPose.y, 'cutaway');
    if (wFloor.id !== floorId) return null;
    const angleDeg = (Math.atan2(walkerPose.dirX, -walkerPose.dirZ) * 180) / Math.PI;
    return {
      x: walkerPose.x,
      z: walkerPose.z,
      angleDeg
    };
  }, [walkerPose, floorId]);

  const canGoUp = floorIndex < FLOORS.length - 1;
  const canGoDown = floorIndex > 0;

  return (
    <div
      data-testid="floor-plan-2d"
      dir="rtl"
      className="flex h-full w-full flex-col bg-[#EDE8DD] overflow-hidden"
    >
      {/* Top Clean 2D Architectural Floor Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-300 bg-[#FAF8F4] px-3 sm:px-5 py-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {FLOORS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChangeFloor(f.id)}
              data-testid={`map2d-floor-${f.id}`}
              className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                floorId === f.id
                  ? 'bg-[#9A3B2A] text-white shadow-xs'
                  : 'bg-[#EBE6DC] text-stone-800 hover:bg-stone-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeRoute && activeRoute.found && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono-code font-bold text-[#9A3B2A] whitespace-nowrap">
                المسار: {activeRoute.totalDistanceMeters} م ·{' '}
                {formatWalkingDuration(activeRoute.estimatedSeconds)}
              </span>
              <button
                type="button"
                onClick={onStartGpsWalk}
                data-testid="map2d-start-gps-btn"
                className="inline-flex items-center gap-1 rounded-lg bg-[#9A3B2A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#823022] whitespace-nowrap"
              >
                <Footprints className="w-3.5 h-3.5" />
                <span>ابدأ التوجيه</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenIn3D(floorId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-[#F5F3EE] hover:bg-stone-800 whitespace-nowrap"
          >
            <Box className="w-3.5 h-3.5 text-amber-400" />
            <span>عرض 3D</span>
          </button>
        </div>
      </div>

      {/* Main 2D Architectural Blueprint Viewport */}
      <div className="relative flex-1 overflow-auto p-3 sm:p-6 flex items-center justify-center">
        {/* Floating Zoom Controls */}
        <div className="fixed left-4 top-24 z-30 flex flex-col gap-1 rounded-xl border border-stone-300 bg-[#FAF8F4]/95 p-1 shadow-md">
          <button
            type="button"
            onClick={() => setZoomScale((z) => Math.min(1.85, Number((z + 0.2).toFixed(2))))}
            aria-label="تكبير الخريطة 2D"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-800 hover:bg-stone-200"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomScale(1)}
            aria-label="إعادة ضبط التكبير"
            className="flex h-6 w-8 items-center justify-center rounded font-mono-code text-[10px] font-bold text-stone-700 hover:bg-stone-200"
          >
            {Math.round(zoomScale * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoomScale((z) => Math.max(0.85, Number((z - 0.2).toFixed(2))))}
            aria-label="تصغير الخريطة 2D"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-800 hover:bg-stone-200"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        <div
          data-testid="floor-plan-2d-canvas"
          style={{
            width: `${Math.round(zoomScale * 100)}%`,
            minWidth: `${Math.round(800 * zoomScale)}px`,
            maxWidth: `${Math.round(1140 * zoomScale)}px`
          }}
          className="relative aspect-[76/25] rounded-2xl border-2 border-stone-500/80 bg-[#FAF8F4] shadow-xl overflow-hidden transition-[width] duration-150"
        >
          {/* Architectural SVG Blueprint Grid, Walls & Animated Route */}
          <svg
            viewBox={`${WORLD_MIN_X} ${WORLD_MIN_Z} ${WORLD_W} ${WORLD_H}`}
            className="h-full w-full block select-none"
            preserveAspectRatio="none"
          >
            <defs>
              <pattern id="grid2d" width="2" height="2" patternUnits="userSpaceOnUse">
                <path
                  d="M 2 0 L 0 0 0 2"
                  fill="none"
                  stroke="#E5DFD3"
                  strokeWidth="0.06"
                />
              </pattern>
              <marker
                id="routeArrow"
                viewBox="0 0 10 10"
                refX="6"
                refY="5"
                markerWidth="2.1"
                markerHeight="2.1"
                orient="auto-start-reverse"
              >
                <path d="M 0 2 L 8 5 L 0 8 z" fill="#C2410C" />
              </marker>
            </defs>

            {/* Blueprint Grid Background */}
            <rect
              x={WORLD_MIN_X}
              y={WORLD_MIN_Z}
              width={WORLD_W}
              height={WORLD_H}
              fill="url(#grid2d)"
            />

            {/* Wings Outline (Ground & First Floors) */}
            {hasWings && (
              <>
                <rect
                  x={-36}
                  y={-8}
                  width={23}
                  height={16}
                  rx={0.5}
                  fill="#F3EDE0"
                  stroke="#78716C"
                  strokeWidth={0.28}
                />
                <rect x={-32} y={-1.8} width={19} height={3.6} fill="#FFF7E2" opacity={0.9} />
                <rect
                  x={13}
                  y={-8}
                  width={23}
                  height={16}
                  rx={0.5}
                  fill="#F3EDE0"
                  stroke="#78716C"
                  strokeWidth={0.28}
                />
                <rect x={13} y={-1.8} width={19} height={3.6} fill="#FFF7E2" opacity={0.9} />
                {floorId === 'first' && (
                  <rect x={13} y={2.4} width={18.5} height={2.3} fill="#FFF7E2" opacity={0.9} />
                )}
              </>
            )}

            {/* Central Core Slab */}
            <polygon
              points="-11.4,-11 11.4,-11 13,-9.4 13,9.4 11.4,11 -11.4,11 -13,9.4 -13,-9.4"
              fill="#F5F0E6"
              stroke="#57534E"
              strokeWidth={0.32}
            />

            {/* Illuminated Corridor Bands */}
            <rect x={-12} y={3.8} width={24} height={2.8} fill="#FFF8E6" />
            <rect x={-12} y={-6.6} width={24} height={2.8} fill="#FFF8E6" />
            <rect x={-2.2} y={-7.5} width={4.4} height={17.5} fill="#FFF8E6" />

            {/* North & South Bays */}
            <rect x={-11.2} y={-10.2} width={22.4} height={3.6} fill="none" stroke="#D6CFC2" strokeWidth={0.14} />
            <rect x={-11.2} y={6.6} width={22.4} height={3.6} fill="none" stroke="#D6CFC2" strokeWidth={0.14} />

            {/* Twin Stairwells */}
            {[-5.8, 5.8].map((sx, idx) => (
              <g key={sx}>
                <rect
                  x={sx - 1.35}
                  y={-2.9}
                  width={2.7}
                  height={5.8}
                  rx={0.2}
                  fill="#E7E0D3"
                  stroke="#9A3B2A"
                  strokeWidth={0.22}
                />
                {[-2.2, -1.6, -1.0, -0.4, 0.2, 0.8, 1.4, 2.0].map((sy) => (
                  <line
                    key={sy}
                    x1={sx - 1.1}
                    y1={sy}
                    x2={sx + 1.1}
                    y2={sy}
                    stroke="#78716C"
                    strokeWidth={0.1}
                  />
                ))}
                <text x={sx} y={3.65} textAnchor="middle" fontSize="0.88" fontWeight="700" fill="#7C2D12">
                  {idx === 0 ? 'سلم شمال' : 'سلم يمين'}
                </text>
              </g>
            ))}

            {/* Elevator Shaft */}
            <g>
              <rect
                x={-2.75}
                y={-5.15}
                width={1.9}
                height={1.9}
                rx={0.2}
                fill="#DBEAFE"
                stroke="#1D4ED8"
                strokeWidth={0.18}
              />
              <text x={-1.8} y={-3.95} textAnchor="middle" fontSize="0.72" fontWeight="700" fill="#1E3A8A">
                مصعد
              </text>
            </g>

            {/* South Main Entrance */}
            {floorId === 'ground' && (
              <g>
                <rect x={-2.5} y={10.5} width={5.0} height={1.2} rx={0.2} fill="#0D9488" />
                <text x={0} y={11.35} textAnchor="middle" fontSize="0.78" fontWeight="700" fill="#FFFFFF">
                  البوابة الرئيسية
                </text>
              </g>
            )}

            {/* Full Route Reference Dashed Line */}
            {route2D.dimmedPath && (
              <path
                d={route2D.dimmedPath}
                fill="none"
                stroke="#9A3B2A"
                strokeOpacity={0.24}
                strokeWidth={0.34}
                strokeDasharray="0.7 0.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Active Floor Architectural Route Polyline + Subtle GPS Pulse Animation */}
            {route2D.activeSegments.map((segD, idx) => (
              <g key={idx}>
                {gpsPulseActive && (
                  <path
                    d={segD}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={0.95}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-route-pulse"
                    strokeOpacity={0.32}
                  />
                )}
                <path
                  d={segD}
                  fill="none"
                  stroke="#9A3B2A"
                  strokeWidth={0.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  markerEnd="url(#routeArrow)"
                />
                {gpsPulseActive && (
                  <path
                    d={segD}
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth={0.26}
                    strokeDasharray="0.9 0.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-route-flow"
                  />
                )}
              </g>
            ))}

            {/* GPS Pulsing Beacon Ring at Current User Location on this Floor */}
            {gpsPulseActive && userLocRoom && userLocRoom.floorId === floorId && (
              <g transform={`translate(${userLocRoom.position[0]}, ${userLocRoom.position[2]})`}>
                <circle
                  r={1.45}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth={0.22}
                  className="animate-gps-ping"
                />
              </g>
            )}

            {/* Live Walker Arrow */}
            {walkerOnThisFloor && (
              <g
                transform={`translate(${walkerOnThisFloor.x}, ${walkerOnThisFloor.z}) rotate(${walkerOnThisFloor.angleDeg})`}
              >
                <circle r={1.35} fill="#2563EB" fillOpacity={0.2} />
                <polygon
                  points="0,-1.25 0.78,0.85 0,0.45 -0.78,0.85"
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth={0.18}
                />
              </g>
            )}

            {/* Cartographic Scale Bar (Bottom Left: 0 — 10m) & North Arrow (Top Right) */}
            <g transform="translate(-36.5, 11.1)">
              <rect x={0} y={0} width={5} height={0.35} fill="#1C1917" />
              <rect x={5} y={0} width={5} height={0.35} fill="#FAF8F4" stroke="#1C1917" strokeWidth={0.08} />
              <text x={0} y={-0.3} fontSize="0.58" fontWeight="700" fill="#1C1917">0</text>
              <text x={5} y={-0.3} textAnchor="middle" fontSize="0.58" fontWeight="700" fill="#1C1917">5m</text>
              <text x={10} y={-0.3} textAnchor="middle" fontSize="0.58" fontWeight="700" fill="#1C1917">10m</text>
            </g>
            <g transform="translate(35.2, -9.8)">
              <polygon points="0,-1.1 0.55,0.5 0,0.18 -0.55,0.5" fill="#9A3B2A" />
              <text x={0} y={1.3} textAnchor="middle" fontSize="0.72" fontWeight="800" fill="#1C1917">N</text>
            </g>
          </svg>

          {/* Interactive Stair Buttons at Twin Stairwells */}
          {[
            { x: -5.8, label: floorIndex <= 1 ? 'سلم شمال / يسار' : 'سلم يسار' },
            { x: 5.8, label: 'سلم يمين' }
          ].map((st) => (
            <div
              key={st.x}
              style={{ left: `${toPercentX(st.x)}%`, top: `${toPercentZ(0)}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5"
            >
              {canGoUp && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeFloor(FLOORS[floorIndex + 1].id);
                  }}
                  title={`صعود عبر ${st.label}`}
                  aria-label={`صعود عبر ${st.label}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-white shadow hover:bg-emerald-800"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
              )}
              {canGoDown && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeFloor(FLOORS[floorIndex - 1].id);
                  }}
                  title={`نزول عبر ${st.label}`}
                  aria-label={`نزول عبر ${st.label}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-700 text-white shadow hover:bg-amber-800"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}

          {/* Overlaid Interactive Room Chips (Zero-Overlap 2-Line Readable Labels + Portrait Avatars) */}
          {floorRooms.map((room) => {
            const media = getRoomVisualMedia(room);
            const isSelected = room.id === selectedRoomId;
            const isUserLoc = room.id === userLocationRoomId;
            const isOrigin = activeRoute?.originId === room.id;
            const isDest = activeRoute?.destinationId === room.id;
            const leftPct = Math.max(6, Math.min(94, toPercentX(room.position[0])));
            const topPct = Math.max(10, Math.min(90, toPercentZ(room.position[2])));
            const maxPillWidth =
              room.category === 'auditorium' ? 'max-w-[175px]' : 'max-w-[88px]';

            return (
              <button
                key={room.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRoom(room.id);
                }}
                data-testid={`map2d-room-${room.id}`}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[8.5px] leading-[1.15] font-semibold shadow-sm transition-transform hover:scale-105 hover:z-30 ${maxPillWidth} ${
                  isDest
                    ? 'bg-red-700 border-red-900 text-white ring-2 ring-red-300'
                    : isOrigin || isUserLoc
                      ? 'bg-emerald-700 border-emerald-900 text-white ring-2 ring-emerald-300'
                      : isSelected
                        ? 'bg-[#1C1917] border-amber-400 text-[#F5F3EE] ring-2 ring-amber-300'
                        : CATEGORY_BADGE_BG[room.category]
                }`}
              >
                {media.isPortrait && (
                  <img
                    src={media.primaryUrl}
                    alt={room.characterName ?? room.name}
                    className="h-5 w-5 rounded-full border border-white/80 object-cover object-top shrink-0 bg-white"
                  />
                )}
                {!media.isPortrait && room.characterName && (
                  <Sparkles className="w-2.5 h-2.5 text-amber-200 shrink-0" />
                )}
                <span className="line-clamp-2 text-center">{room.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Room Quick Strip */}
      {selectedRoom && (
        <div className="border-t border-stone-300 bg-[#FAF8F4] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {getRoomVisualMedia(selectedRoom).isPortrait && (
              <img
                src={getRoomVisualMedia(selectedRoom).primaryUrl}
                alt={selectedRoom.name}
                className="h-11 w-11 rounded-xl border border-stone-300 object-cover object-top shrink-0 bg-white shadow-xs"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  dir="ltr"
                  className="rounded bg-[#9A3B2A] px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-white"
                >
                  {selectedRoom.code}
                </span>
                <span className="text-[11px] text-stone-500">
                  {CATEGORY_LABELS[selectedRoom.category]}
                </span>
              </div>
              <p className="truncate font-display text-sm font-bold text-stone-900">
                {selectedRoom.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateToRoom(selectedRoom.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#9A3B2A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#823022]"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>اعرض المسار إلى هنا</span>
            </button>
            <button
              type="button"
              onClick={() => onSetAsCurrentLocation(selectedRoom.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>أنا هنا</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenIn3D(selectedRoom.floorId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
            >
              <Box className="w-3.5 h-3.5 text-amber-600" />
              <span>مشاهدة في 3D</span>
            </button>
            {activeRoute && activeRoute.found && (
              <button
                type="button"
                onClick={onStartGpsWalk}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-[#F5F3EE] hover:bg-stone-800"
              >
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                <span>توجيه الآن</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
