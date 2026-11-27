import { useState } from 'react';
import {
  Accessibility,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  TrendingDown,
  TrendingUp,
  X
} from 'lucide-react';
import { FLOORS, type FloorId, type IndoorRoom } from '../data/buildingData';
import {
  formatWalkingDuration,
  type IndoorRouteResult,
  type NavigationStep
} from '../utils/pathfinding';

interface RouteGuidePanelProps {
  allRooms: IndoorRoom[];
  originId: string;
  destinationId: string;
  accessibleOnly: boolean;
  activeRoute: IndoorRouteResult | null;
  focusedStepIndex: number | null;
  gpsActive: boolean;
  gpsLoading: boolean;
  gpsStatusText: string | null;
  drawerOpen: boolean;
  onChangeOrigin: (roomId: string) => void;
  onChangeDestination: (roomId: string) => void;
  onToggleAccessible: (val: boolean) => void;
  onDetectGpsLocation: () => void;
  onFocusRouteStep: (step: NavigationStep, index: number) => void;
  onOpen2DMap: () => void;
  onStartGuidedWalk: () => void;
  onClearRoute: () => void;
  onShowRoute: () => void;
}

const floorLabelMap: Record<FloorId, string> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f.shortLabel])
) as Record<FloorId, string>;

const QUICK_DESTINATIONS: Array<{ id: string; label: string }> = [
  { id: 'dean-office', label: 'مكتب العميد' },
  { id: 'auditorium-east', label: 'مدرج د. عادل' },
  { id: 'auditorium-west', label: 'مدرج د. حسن' },
  { id: 'library', label: 'المكتبة' },
  { id: 'control-rooms', label: 'الكنترولات' }
];

function StepIcon({ kind }: { kind: NavigationStep['kind'] }) {
  switch (kind) {
    case 'stair':
      return <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />;
    case 'elevator':
      return <Accessibility className="w-3.5 h-3.5 text-blue-700" />;
    case 'arrive':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />;
    case 'start':
      return <LocateFixed className="w-3.5 h-3.5 text-[#9A3B2A]" />;
    default:
      return <Navigation className="w-3.5 h-3.5 text-stone-600" />;
  }
}

export function RouteGuidePanel({
  allRooms,
  originId,
  destinationId,
  accessibleOnly,
  activeRoute,
  focusedStepIndex,
  gpsActive,
  gpsLoading,
  gpsStatusText,
  drawerOpen,
  onChangeOrigin,
  onChangeDestination,
  onToggleAccessible,
  onDetectGpsLocation,
  onFocusRouteStep,
  onOpen2DMap,
  onStartGuidedWalk,
  onClearRoute,
  onShowRoute
}: RouteGuidePanelProps) {
  const [minimized, setMinimized] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  // Hide floating panel when DirectoryDrawer is open (the drawer holds the full planner)
  if (drawerOpen) return null;

  const groupedRooms = FLOORS.map((floor) => ({
    floor,
    rooms: allRooms.filter((r) => r.floorId === floor.id)
  })).filter((g) => g.rooms.length > 0);

  const originRoom = allRooms.find((r) => r.id === originId);
  const destRoom = allRooms.find((r) => r.id === destinationId);

  if (minimized) {
    return (
      <div
        data-testid="route-guide-panel"
        dir="rtl"
        className="pointer-events-auto absolute top-14 sm:top-4 right-2.5 sm:right-4 z-20"
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          data-testid="expand-route-panel-btn"
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-stone-300 bg-[#FAF8F4]/95 px-3 py-1.5 text-xs font-bold text-stone-900 shadow-lg backdrop-blur-sm hover:bg-white transition-colors"
        >
          <Compass className="w-4 h-4 text-[#9A3B2A]" />
          <span>
            {activeRoute?.found
              ? `المسار: ${destRoom?.name ?? ''} (${activeRoute.totalDistanceMeters} م)`
              : 'مخطط المسار الداخلي'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
        </button>
      </div>
    );
  }

  return (
    <section
      data-testid="route-guide-panel"
      dir="rtl"
      aria-label="مخطط خط السير الهندسي"
      className="pointer-events-auto absolute top-14 sm:top-4 right-2.5 sm:right-4 z-20 w-[min(365px,calc(100vw-20px))] max-h-[calc(100vh-215px)] sm:max-h-[435px] flex flex-col rounded-xl border border-stone-300 bg-[#FAF8F4]/95 shadow-xl backdrop-blur-sm overflow-hidden"
    >
      {/* Clean Header */}
      <div className="flex items-center justify-between gap-2 border-b border-stone-200 bg-white px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-[#9A3B2A] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-sm font-bold text-stone-900 truncate">
              دليل المسار الداخلي
            </h2>
            {gpsActive && (
              <p className="text-[10px] font-medium text-blue-700 truncate">
                توجيه GPS نشط · الخريطة متصلة
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDetectGpsLocation}
            disabled={gpsLoading}
            data-testid="route-panel-gps-btn"
            title="تحديد مكاني الحالي عبر GPS"
            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              gpsActive
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-blue-200 bg-blue-50 text-[#1D4ED8] hover:bg-blue-100'
            }`}
          >
            <LocateFixed className="w-3 h-3 shrink-0" />
            <span>{gpsLoading ? 'جاري...' : 'GPS'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="تصغير لوحة المسار"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-[#FAF8F4] text-stone-600 hover:bg-stone-100"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body: Clean Selectors + Structured Step-by-Step Path */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {/* Origin & Destination Choice Selectors */}
        <div className="space-y-1.5">
          <div>
            <label
              htmlFor="quick-origin-select"
              className="block text-[10.5px] font-semibold text-stone-600 mb-0.5"
            >
              مكاني الحالي (اختر من القائمة)
            </label>
            <select
              id="quick-origin-select"
              data-testid="quick-origin-select"
              value={originId}
              onChange={(e) => onChangeOrigin(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-900 focus:border-[#9A3B2A] focus:outline-none"
            >
              {groupedRooms.map((g) => (
                <optgroup key={g.floor.id} label={g.floor.label}>
                  {g.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <label
                htmlFor="quick-dest-select"
                className="block text-[10.5px] font-semibold text-stone-600"
              >
                الوجهة المطلوبة
              </label>
              <button
                type="button"
                onClick={() => {
                  const prev = originId;
                  onChangeOrigin(destinationId);
                  onChangeDestination(prev);
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-stone-500 hover:text-[#9A3B2A]"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>عكس الاتجاه</span>
              </button>
            </div>
            <select
              id="quick-dest-select"
              data-testid="quick-dest-select"
              value={destinationId}
              onChange={(e) => onChangeDestination(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-900 focus:border-[#9A3B2A] focus:outline-none"
            >
              {groupedRooms.map((g) => (
                <optgroup key={g.floor.id} label={g.floor.label}>
                  {g.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Useful Quick Destination Shortcuts */}
          <div className="flex flex-wrap items-center gap-1">
            {QUICK_DESTINATIONS.map((qd) => (
              <button
                key={qd.id}
                type="button"
                onClick={() => onChangeDestination(qd.id)}
                className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                  destinationId === qd.id && activeRoute?.found
                    ? 'border-[#9A3B2A] bg-[#9A3B2A] text-white'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                }`}
              >
                {qd.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={accessibleOnly}
                onChange={(e) => onToggleAccessible(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-stone-300 accent-[#9A3B2A]"
              />
              <Accessibility className="w-3.5 h-3.5 text-stone-500" />
              <span>بالمصعد (دون سلالم)</span>
            </label>

            {!activeRoute && (
              <button
                type="button"
                onClick={onShowRoute}
                data-testid="show-route-btn"
                className="rounded-lg bg-[#9A3B2A] px-3 py-1 text-xs font-semibold text-white hover:bg-[#823022]"
              >
                عرض المسار
              </button>
            )}
          </div>
        </div>

        {gpsStatusText && (
          <p className="rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-blue-950">
            {gpsStatusText}
          </p>
        )}

        {/* Active Structured Route Summary & Numbered Architectural Steps */}
        {activeRoute && activeRoute.found && (
          <div
            data-testid="route-itinerary-box"
            className="border-t border-stone-200 pt-2.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-stone-900 truncate">
                  {originRoom?.name ?? 'البداية'} ← {destRoom?.name ?? 'الوجهة'}
                </p>
                <p className="mt-0.5 font-mono-code text-[11px] text-[#9A3B2A] font-semibold">
                  {activeRoute.totalDistanceMeters} متر ·{' '}
                  {formatWalkingDuration(activeRoute.estimatedSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClearRoute}
                aria-label="إخفاء المسار"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onStartGuidedWalk}
                data-testid="banner-start-gps-btn"
                className="flex-1 inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-2.5 py-1.5 text-[11px] font-semibold text-[#F5F3EE] hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                <Footprints className="w-3.5 h-3.5 text-amber-400" />
                <span>توجيه خطوة بخطوة</span>
              </button>
              <button
                type="button"
                onClick={onOpen2DMap}
                data-testid="banner-open-2d-btn"
                className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 transition-colors whitespace-nowrap"
              >
                <MapIcon className="w-3.5 h-3.5 text-[#9A3B2A]" />
                <span>خريطة 2D</span>
              </button>
            </div>

            <ol className="space-y-1.5" data-testid="route-steps-list">
              {activeRoute.steps.map((step, idx) => {
                const isFocused = focusedStepIndex === idx;
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => onFocusRouteStep(step, idx)}
                      data-testid={`route-step-${idx}`}
                      className={`w-full flex items-start gap-2 rounded-lg border p-2 text-right transition-colors ${
                        isFocused
                          ? 'border-[#9A3B2A] bg-[#9A3B2A]/8'
                          : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                      }`}
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#EBE6DC] font-mono-code text-[10.5px] font-bold text-stone-900">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-medium leading-snug text-stone-900">
                          {step.instruction}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-stone-500 font-mono-code">
                          <span>{floorLabelMap[step.floorId]}</span>
                          {step.distanceMeters > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{step.distanceMeters} م</span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="mt-0.5 shrink-0">
                        <StepIcon kind={step.kind} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
