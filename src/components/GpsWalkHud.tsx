import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { formatWalkingDuration } from '../utils/pathfinding';
import type { GpsTurnKind, LiveGpsGuidance } from '../utils/gpsGuidance';

interface GpsWalkHudProps {
  guidance: LiveGpsGuidance;
  autoWalkPlaying: boolean;
  onToggleAutoWalk: () => void;
  hasGuidedSteps: boolean;
  stepIndex: number;
  totalSteps: number;
  onPrevStep: () => void;
  onNextStep: () => void;
  onWalkStep: (forwardMeters: number, turnRadians: number) => void;
  onClimbStairs: (direction: 'up' | 'down') => void;
  onOpen2DMap: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onExitWalk: () => void;
  drawerOpen?: boolean;
}

function TurnDirectionIcon({ turnKind }: { turnKind: GpsTurnKind }) {
  switch (turnKind) {
    case 'right':
    case 'slight-right':
      return <CornerUpRight className="w-6 h-6 text-amber-300" />;
    case 'left':
    case 'slight-left':
      return <CornerUpLeft className="w-6 h-6 text-amber-300" />;
    case 'u-turn':
      return <RotateCcw className="w-6 h-6 text-orange-300" />;
    case 'stairs-up':
      return <TrendingUp className="w-6 h-6 text-emerald-300" />;
    case 'stairs-down':
      return <TrendingDown className="w-6 h-6 text-sky-300" />;
    case 'arrive':
      return <CheckCircle2 className="w-6 h-6 text-emerald-300" />;
    default:
      return <ArrowUp className="w-6 h-6 text-amber-300" />;
  }
}

export function GpsWalkHud({
  guidance,
  autoWalkPlaying,
  onToggleAutoWalk,
  hasGuidedSteps,
  stepIndex,
  totalSteps,
  onPrevStep,
  onNextStep,
  onWalkStep,
  onClimbStairs,
  onOpen2DMap,
  voiceEnabled,
  onToggleVoice,
  onExitWalk,
  drawerOpen = false
}: GpsWalkHudProps) {
  return (
    <div
      data-testid="gps-walk-hud"
      dir="rtl"
      className={`pointer-events-auto absolute top-2.5 sm:top-3 z-30 w-[min(390px,calc(100vw-20px))] rounded-2xl border border-stone-300 bg-[#FAF8F4]/95 shadow-2xl backdrop-blur-sm overflow-hidden transition-all ${
        drawerOpen ? 'hidden sm:block sm:right-[416px]' : 'right-2.5 sm:right-3'
      }`}
    >
      {/* Top Dark GPS Turn Header */}
      <div className="bg-[#1C1917] px-3.5 py-3 text-[#F5F3EE]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="rounded-md bg-[#9A3B2A] px-2 py-0.5 text-[11px] font-bold text-white whitespace-nowrap shrink-0">
              {guidance.currentFloorLabel}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-200 truncate">
              <Compass className="w-3 h-3 shrink-0" />
              <span className="truncate">{guidance.headingAr}</span>
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpen2DMap}
              title="عرض على خريطة 2D"
              aria-label="عرض على خريطة 2D"
              className="flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 text-[10px] font-semibold text-white hover:bg-white/20"
            >
              <MapIcon className="w-3 h-3" />
              <span>2D</span>
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={voiceEnabled ? 'كتم التوجيه الصوتي' : 'تفعيل التوجيه الصوتي'}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/10 text-white hover:bg-white/20"
            >
              {voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-stone-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onExitWalk}
              aria-label="إنهاء التجول والتوجيه"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/10 text-white hover:bg-white/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Turn Arrow + Instruction */}
        <div className="mt-2.5 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15">
            <TurnDirectionIcon turnKind={guidance.turnKind} />
          </div>
          <div className="min-w-0 flex-1">
            <p
              data-testid="gps-instruction-text"
              className="font-display text-sm sm:text-[15px] font-bold leading-snug text-white"
            >
              {guidance.instructionAr}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-stone-300">
              {guidance.subInstructionAr}
            </p>
          </div>
        </div>

        {/* Route Progress + Remaining Distance */}
        {guidance.hasRoute && (
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-code text-stone-300">
              <span>
                {guidance.remainingMeters > 0
                  ? `متبقي ${guidance.remainingMeters} م · ${formatWalkingDuration(guidance.etaSeconds)}`
                  : 'تم الوصول للوجهة'}
              </span>
              <span>{guidance.progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-amber-400 transition-all duration-150"
                style={{ width: `${guidance.progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Controls Body: Stair Climber + Live GPS Walk Pad + Auto-Walk Playback */}
      <div className="p-2.5 space-y-2">
        {/* Stair Climb / Descend Bar */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!guidance.canClimbUp}
            onClick={() => onClimbStairs('up')}
            data-testid="hud-climb-up-btn"
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all touch-manipulation active:scale-95 disabled:opacity-40 ${
              guidance.nearStairSide && guidance.canClimbUp
                ? 'border-emerald-600 bg-emerald-700 text-white shadow-sm'
                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>صعود طابق</span>
          </button>

          <button
            type="button"
            disabled={!guidance.canClimbDown}
            onClick={() => onClimbStairs('down')}
            data-testid="hud-climb-down-btn"
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all touch-manipulation active:scale-95 disabled:opacity-40 ${
              guidance.nearStairSide && guidance.canClimbDown
                ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
            }`}
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>نزول طابق</span>
          </button>
        </div>

        {/* Live Walk Directional Controls (works on touchscreens & mouse alongside WASD) */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => onWalkStep(0, Math.PI / 8)}
            aria-label="التفاف لليسار"
            data-testid="walk-turn-left-btn"
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 active:scale-95 touch-manipulation"
          >
            <CornerUpLeft className="w-3.5 h-3.5 text-[#9A3B2A]" />
            <span>يسار</span>
          </button>
          <button
            type="button"
            onClick={() => onWalkStep(1.6, 0)}
            aria-label="تقدم للأمام"
            data-testid="walk-forward-btn"
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-[#9A3B2A] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#823022] active:scale-95 touch-manipulation"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>أمام</span>
          </button>
          <button
            type="button"
            onClick={() => onWalkStep(-1.4, 0)}
            aria-label="تراجع للخلف"
            data-testid="walk-back-btn"
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 active:scale-95 touch-manipulation"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>خلف</span>
          </button>
          <button
            type="button"
            onClick={() => onWalkStep(0, -Math.PI / 8)}
            aria-label="التفاف لليمين"
            data-testid="walk-turn-right-btn"
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 active:scale-95 touch-manipulation"
          >
            <CornerUpRight className="w-3.5 h-3.5 text-[#9A3B2A]" />
            <span>يمين</span>
          </button>
        </div>

        {/* Guided Route Playback Controls */}
        {hasGuidedSteps && (
          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-stone-200">
            <button
              type="button"
              onClick={onToggleAutoWalk}
              data-testid="auto-walk-toggle-btn"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                autoWalkPlaying
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-[#1C1917] text-[#F5F3EE] hover:bg-stone-800'
              }`}
            >
              {autoWalkPlaying ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span>إيقاف المسار</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>سير تلقائي GPS</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={onPrevStep}
                className="inline-flex items-center gap-0.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={stepIndex >= totalSteps - 1}
                onClick={onNextStep}
                data-testid="guided-next-btn"
                className="inline-flex items-center gap-0.5 rounded-lg bg-[#9A3B2A] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#823022] disabled:opacity-40"
              >
                <span>التالي ({stepIndex + 1}/{totalSteps})</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
