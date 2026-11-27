import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Film,
  Footprints,
  Pause,
  Play,
  RotateCcw,
  TrendingUp
} from 'lucide-react';
import { FLOORS, type FloorId, type IndoorRoom } from '../data/buildingData';
import {
  buildArchitecturalPathPoints,
  formatWalkingDuration,
  type IndoorRouteResult
} from '../utils/pathfinding';
import {
  computeContinuousWalkPose,
  evaluateLiveWalkingGps,
  type WalkerPose3D
} from '../utils/gpsGuidance';
import type { WalkCameraPose } from '../utils/geolocation';

function poseToWalker(pose: WalkCameraPose): WalkerPose3D {
  const dx = pose.lookAt[0] - pose.eye[0];
  const dz = pose.lookAt[2] - pose.eye[2];
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: pose.markerPos[0],
    y: pose.eye[1],
    z: pose.markerPos[2],
    dirX: dx / len,
    dirZ: dz / len
  };
}

interface RouteVideoPreviewProps {
  route: IndoorRouteResult | null;
  allRooms: IndoorRoom[];
  drawerOpen: boolean;
  hiddenByHud: boolean;
  onStartFull3DWalk: () => void;
}

const floorShortMap: Record<FloorId, string> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f.shortLabel])
) as Record<FloorId, string>;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function RouteVideoPreview({
  route,
  allRooms,
  drawerOpen,
  hiddenByHud,
  onStartFull3DWalk
}: RouteVideoPreviewProps) {
  const [minimized, setMinimized] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [progress, setProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(0);
  const playingRef = useRef(true);
  const speedRef = useRef<1 | 2>(1);

  playingRef.current = playing;
  speedRef.current = speed;

  // Reset playback neatly whenever origin/destination changes
  const routeKey = route?.found ? `${route.originId}->${route.destinationId}:${route.totalDistanceMeters}` : '';
  useEffect(() => {
    progressRef.current = 0;
    setProgress(0);
    setPlaying(true);
  }, [routeKey]);

  const pathPoints = useMemo(() => {
    if (!route || !route.found || route.waypoints.length < 2) return [];
    return buildArchitecturalPathPoints(route.waypoints, 'cutaway', 0.24);
  }, [route]);

  const liveGuidance = useMemo(() => {
    if (!route || !route.found || pathPoints.length < 2) return null;
    const pose = computeContinuousWalkPose(route, progress, 'cutaway');
    if (!pose) return null;
    const walker = poseToWalker(pose);
    return {
      walker,
      guidance: evaluateLiveWalkingGps(walker, route, 'cutaway', allRooms)
    };
  }, [route, pathPoints.length, progress, allRooms]);

  // Smooth 60fps 2D canvas animation loop for the walking character video
  useEffect(() => {
    if (!route || !route.found || pathPoints.length < 2 || minimized || drawerOpen || hiddenByHud) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    // Duration scales naturally with distance (between 11s and 22s at 1x)
    const baseDurationSec = Math.max(11, Math.min(22, route.totalDistanceMeters * 0.28));

    const drawFrame = (p: number, timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 308;
      const cssH = canvas.clientHeight || 176;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      const walkInfo = computeContinuousWalkPose(route, p, 'cutaway');
      if (!walkInfo) {
        ctx.restore();
        return;
      }
      const walker = poseToWalker(walkInfo);
      const guidance = evaluateLiveWalkingGps(walker, route, 'cutaway', allRooms);
      const currentFloorId = guidance.currentFloorId;
      const floorRooms = allRooms.filter((r) => r.floorId === currentFloorId);

      // Background architectural slate-paper backdrop
      ctx.fillStyle = '#EFE9DD';
      ctx.fillRect(0, 0, cssW, cssH);

      // Camera follows the walking person smoothly
      const zoom = 11.2; // px per meter
      const camX = walker.x + walker.dirX * 1.4;
      const camZ = walker.z + walker.dirZ * 0.9;
      const toScreen = (wx: number, wz: number): [number, number] => [
        cssW * 0.5 + (wx - camX) * zoom,
        cssH * 0.54 + (wz - camZ) * zoom
      ];

      // Subtle architectural floor slab & grid
      const [slabX1, slabY1] = toScreen(-37, -12);
      const [slabX2, slabY2] = toScreen(37, 12);
      ctx.fillStyle = '#FAF8F4';
      ctx.strokeStyle = '#C7BFB2';
      ctx.lineWidth = 1.5;
      ctx.fillRect(slabX1, slabY1, slabX2 - slabX1, slabY2 - slabY1);
      ctx.strokeRect(slabX1, slabY1, slabX2 - slabX1, slabY2 - slabY1);

      // 2m subtle grid
      ctx.strokeStyle = 'rgba(180, 170, 155, 0.25)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let gx = -36; gx <= 36; gx += 4) {
        const [sx] = toScreen(gx, 0);
        ctx.moveTo(sx, slabY1);
        ctx.lineTo(sx, slabY2);
      }
      for (let gz = -12; gz <= 12; gz += 4) {
        const [, sy] = toScreen(0, gz);
        ctx.moveTo(slabX1, sy);
        ctx.lineTo(slabX2, sy);
      }
      ctx.stroke();

      // Main horizontal corridor band
      const [corX1, corY1] = toScreen(-34, -2.5);
      const [corX2, corY2] = toScreen(34, 2.5);
      ctx.fillStyle = '#F2ECE1';
      ctx.fillRect(corX1, corY1, corX2 - corX1, corY2 - corY1);

      // Twin Stairwells (West x=-5.8, East x=+5.8) & Elevator
      for (const sx of [-5.8, 5.8]) {
        const [stX1, stY1] = toScreen(sx - 1.6, -3.2);
        const [stX2, stY2] = toScreen(sx + 1.6, 3.2);
        ctx.fillStyle = '#EAE2D3';
        ctx.strokeStyle = '#8C7A68';
        ctx.lineWidth = 1.2;
        ctx.fillRect(stX1, stY1, stX2 - stX1, stY2 - stY1);
        ctx.strokeRect(stX1, stY1, stX2 - stX1, stY2 - stY1);
        // Draw stair treads
        ctx.strokeStyle = '#B8AB99';
        ctx.lineWidth = 0.8;
        for (let stepY = stY1 + 5; stepY < stY2 - 3; stepY += 5) {
          ctx.beginPath();
          ctx.moveTo(stX1 + 2, stepY);
          ctx.lineTo(stX2 - 2, stepY);
          ctx.stroke();
        }
      }

      // Elevator box
      const [elX1, elY1] = toScreen(-2.75, -5.15);
      const [elX2, elY2] = toScreen(-0.85, -3.25);
      ctx.fillStyle = '#DBEAFE';
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 1.2;
      ctx.fillRect(elX1, elY1, elX2 - elX1, elY2 - elY1);
      ctx.strokeRect(elX1, elY1, elX2 - elX1, elY2 - elY1);

      // Ground Main Entrance Gate
      if (currentFloorId === 'ground') {
        const [enX1, enY1] = toScreen(-2.4, 10.4);
        const [enX2, enY2] = toScreen(2.4, 11.7);
        ctx.fillStyle = '#0D9488';
        ctx.fillRect(enX1, enY1, enX2 - enX1, enY2 - enY1);
      }

      // Nearby Rooms on current floor (clean architectural blocks + labels)
      for (const room of floorRooms) {
        const [rx, ry] = toScreen(room.position[0], room.position[2]);
        const isOrigin = room.id === route.originId;
        const isDest = room.id === route.destinationId;
        const boxW = room.category === 'auditorium' ? 56 : 42;
        const boxH = 20;

        ctx.fillStyle = isDest
          ? 'rgba(154, 59, 42, 0.14)'
          : isOrigin
            ? 'rgba(5, 150, 105, 0.14)'
            : 'rgba(255, 255, 255, 0.88)';
        ctx.strokeStyle = isDest ? '#9A3B2A' : isOrigin ? '#059669' : '#B5ADA0';
        ctx.lineWidth = isDest || isOrigin ? 1.8 : 1;
        drawRoundedRect(ctx, rx - boxW / 2, ry - boxH / 2, boxW, boxH, 4);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        drawRoundedRect(ctx, rx - boxW / 2 + 2, ry - boxH / 2 + 1, boxW - 4, boxH - 2, 3);
        ctx.clip();
        ctx.font = '600 8.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isDest ? '#7F1D1D' : isOrigin ? '#065F46' : '#44403C';
        const rawTitle = room.characterName || room.name;
        const shortTitle =
          rawTitle.length > 10 ? `${rawTitle.slice(0, 9)}…` : rawTitle;
        ctx.fillText(shortTitle, rx, ry);
        ctx.restore();
      }

      // Draw full route reference on current floor + animated dashed guide ahead
      const currentFloorIndex = guidance.currentFloorIndex;
      const floorYMin = FLOORS[currentFloorIndex].elevationY - 1.6;
      const floorYMax = FLOORS[currentFloorIndex].elevationY + 2.6;

      // Dimmed full-floor path
      ctx.strokeStyle = 'rgba(154, 59, 42, 0.25)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let started = false;
      for (const pt of pathPoints) {
        if (pt[1] >= floorYMin && pt[1] <= floorYMax) {
          const [px, py] = toScreen(pt[0], pt[2]);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();

      // Active vivid crimson route on current floor
      ctx.strokeStyle = '#9A3B2A';
      ctx.lineWidth = 4.4;
      ctx.stroke();

      // Animated marching amber dashes showing direction of travel
      ctx.save();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 8]);
      ctx.lineDashOffset = -timeSec * 28;
      ctx.stroke();
      ctx.restore();

      // Destination target pulse if on current floor
      const lastPt = pathPoints[pathPoints.length - 1];
      if (lastPt[1] >= floorYMin && lastPt[1] <= floorYMax) {
        const [dx, dy] = toScreen(lastPt[0], lastPt[2]);
        const pulseR = 8 + Math.sin(timeSec * 5) * 2.5;
        ctx.beginPath();
        ctx.arc(dx, dy, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(154, 59, 42, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // ==================== ANIMATED WALKING PERSON CHARACTER ====================
      const [wx, wy] = toScreen(walker.x, walker.z);
      const angle = Math.atan2(walker.dirZ, walker.dirX);
      const isMoving = playingRef.current && p < 0.999;
      const stride = isMoving ? Math.sin(timeSec * 11 * speedRef.current) : 0;
      const bobY = isMoving ? Math.abs(Math.cos(timeSec * 11 * speedRef.current)) * 1.8 : 0;

      // Soft directional field-of-view cone in front of walker
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(angle);
      const fovGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
      fovGrad.addColorStop(0, 'rgba(37, 99, 235, 0.28)');
      fovGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = fovGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 42, -0.45, 0.45);
      ctx.closePath();
      ctx.fill();

      // Ground drop shadow
      ctx.fillStyle = 'rgba(28, 25, 23, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 5, 8.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated stepping feet/legs
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.ellipse(stride * 5.2, -3.4, 3.8, 2.1, 0, 0, Math.PI * 2);
      ctx.ellipse(-stride * 5.2, 3.4, 3.8, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated swinging arms
      ctx.fillStyle = '#93C5FD';
      ctx.beginPath();
      ctx.ellipse(-stride * 4.2, -6.4, 3.0, 1.9, 0, 0, Math.PI * 2);
      ctx.ellipse(stride * 4.2, 6.4, 3.0, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Torso jacket
      ctx.fillStyle = '#1D4ED8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, -bobY * 0.5, 6.2, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Forward facing indicator nose + head
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(1.2, -bobY * 0.6, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(-0.3, -bobY * 0.6, 3.5, Math.PI * 0.35, Math.PI * 1.65);
      ctx.fill();

      // Crisp white direction chevron ahead of person
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(7, -3.5);
      ctx.lineTo(7, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Subtle stair-climb indicator pill inside canvas if climbing/descending
      if (guidance.turnKind === 'stairs-up' || guidance.turnKind === 'stairs-down') {
        ctx.save();
        ctx.fillStyle = 'rgba(28, 25, 23, 0.85)';
        drawRoundedRect(ctx, cssW * 0.5 - 58, 8, 116, 20, 6);
        ctx.fill();
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#FCD34D';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          guidance.turnKind === 'stairs-up' ? '▲ صعود عبر السلم' : '▼ نزول عبر السلم',
          cssW * 0.5,
          18
        );
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      if (playingRef.current) {
        let next = progressRef.current + (dt * speedRef.current) / baseDurationSec;
        if (next >= 1) {
          next = 0; // Loop smoothly like a preview reel
        }
        progressRef.current = next;
        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.08) {
          uiSyncAccum = 0;
          setProgress(next);
        }
      }

      drawFrame(progressRef.current, now / 1000);
      rafId = requestAnimationFrame(tick);
    };

    drawFrame(progressRef.current, performance.now() / 1000);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [route, pathPoints, allRooms, minimized, drawerOpen, hiddenByHud]);

  if (!route || !route.found || pathPoints.length < 2 || drawerOpen || hiddenByHud) {
    return null;
  }

  if (minimized) {
    return (
      <div
        data-testid="route-video-preview"
        dir="rtl"
        className="pointer-events-auto fixed sm:absolute bottom-[132px] sm:top-16 sm:bottom-auto left-2.5 sm:left-4 z-20"
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          data-testid="expand-route-video-btn"
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-stone-300 bg-[#FAF8F4]/95 px-3 py-1.5 text-xs font-bold text-stone-900 shadow-lg backdrop-blur-sm hover:bg-white transition-colors"
        >
          <Film className="w-4 h-4 text-[#9A3B2A]" />
          <span>فيديو المسار</span>
          <ChevronUp className="w-3.5 h-3.5 text-stone-500" />
        </button>
      </div>
    );
  }

  const pct = Math.round(progress * 100);
  const currentGuidance = liveGuidance?.guidance;

  return (
    <aside
      data-testid="route-video-preview"
      dir="rtl"
      aria-label="فيديو محاكاة السير على المسار"
      className="pointer-events-auto fixed sm:absolute bottom-[132px] sm:top-16 sm:bottom-auto left-2.5 sm:left-4 z-20 w-[min(312px,calc(100vw-20px))] rounded-xl border border-stone-300 bg-[#FAF8F4]/96 shadow-xl backdrop-blur-sm overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-stone-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="flex h-2 w-2 rounded-full bg-[#9A3B2A] animate-pulse shrink-0" />
          <Film className="w-3.5 h-3.5 text-[#9A3B2A] shrink-0" />
          <h3 className="font-display text-xs font-bold text-stone-900 truncate">
            فيديو محاكاة المسار
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
            data-testid="video-speed-btn"
            className="rounded-md border border-stone-200 bg-[#FAF8F4] px-1.5 py-0.5 font-mono-code text-[10.5px] font-bold text-stone-700 hover:bg-stone-100"
          >
            {speed}x
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="تصغير فيديو المسار"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-200 bg-[#FAF8F4] text-stone-600 hover:bg-stone-100"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Video Viewport */}
      <div className="relative bg-[#EFE9DD]">
        <canvas
          ref={canvasRef}
          data-testid="route-video-canvas"
          className="block w-full h-[176px]"
        />

        {/* Top-Right Floor Badge inside video */}
        {currentGuidance && (
          <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-1 rounded-md bg-stone-900/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
            {currentGuidance.turnKind === 'stairs-up' || currentGuidance.turnKind === 'stairs-down' ? (
              <TrendingUp className="w-3 h-3 text-amber-300" />
            ) : null}
            <span>{floorShortMap[currentGuidance.currentFloorId]}</span>
          </div>
        )}

        {/* Bottom Subtitle Bar inside video */}
        {currentGuidance && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950/85 via-stone-950/60 to-transparent px-2.5 pt-5 pb-1.5 text-white">
            <p className="text-[11px] font-semibold leading-tight truncate">
              {currentGuidance.instructionAr}
            </p>
            <p className="mt-0.5 font-mono-code text-[10px] text-amber-200">
              متبقي {currentGuidance.remainingMeters} م · {formatWalkingDuration(currentGuidance.etaSeconds)}
            </p>
          </div>
        )}
      </div>

      {/* Video Player Controls & Timeline */}
      <div className="px-3 py-2 space-y-1.5 bg-[#FAF8F4]">
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            aria-label="شريط تقدم فيديو المسار"
            data-testid="video-scrubber"
            onChange={(e) => {
              const next = Number(e.target.value) / 1000;
              progressRef.current = next;
              setProgress(next);
            }}
            className="flex-1 h-1.5 accent-[#9A3B2A] cursor-pointer"
          />
          <span className="font-mono-code text-[10px] font-semibold text-stone-600 w-8 text-left">
            {pct}%
          </span>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              data-testid="video-play-pause-btn"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[#1C1917] px-2.5 text-[11px] font-semibold text-white hover:bg-stone-800"
            >
              {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{playing ? 'إيقاف' : 'تشغيل'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                progressRef.current = 0;
                setProgress(0);
                setPlaying(true);
              }}
              aria-label="إعادة تشغيل الفيديو"
              data-testid="video-replay-btn"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onStartFull3DWalk}
            data-testid="video-full-3d-walk-btn"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#9A3B2A]/40 bg-[#9A3B2A]/10 px-2 text-[10.5px] font-bold text-[#9A3B2A] hover:bg-[#9A3B2A]/20"
          >
            <Footprints className="w-3 h-3" />
            <span>تجول 3D كامل</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
