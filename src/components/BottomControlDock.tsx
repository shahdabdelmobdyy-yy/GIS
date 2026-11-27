import { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, Layers, SlidersHorizontal } from 'lucide-react';
import { FLOORS, type FloorId, type ViewStructureMode } from '../data/buildingData';
import type { CameraPresetId } from './IndoorViewport3D';

interface BottomControlDockProps {
  activeFloor: FloorId | 'all';
  onSelectFloor: (floor: FloorId | 'all') => void;
  structureMode: ViewStructureMode;
  onChangeStructureMode: (mode: ViewStructureMode) => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  activeCameraPreset: CameraPresetId;
  collapsed: boolean;
  onToggleCollapse: () => void;
  drawerOpen?: boolean;
}

type MobileDockTab = 'floors' | 'mode' | 'camera';

const STRUCTURE_MODES: Array<{ id: ViewStructureMode; label: string; shortLabel: string }> = [
  { id: 'assembled', label: 'غير شفاف', shortLabel: 'غير شفاف' },
  { id: 'transparent', label: 'وضع شفاف', shortLabel: 'شفاف' },
  { id: 'exploded', label: 'عرض مفكك', shortLabel: 'مفكك' },
  { id: 'cutaway', label: 'تقطيع داخلي', shortLabel: 'تقطيع' }
];

const CAMERA_OPTIONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'isometric', label: 'منظور' },
  { id: 'walk', label: 'تجول داخلي' },
  { id: 'dean-office', label: 'مكتب العميد' },
  { id: 'east-aud', label: 'د. عادل السعدني' },
  { id: 'west-aud', label: 'د. حسن يوسف' }
];

export function BottomControlDock({
  activeFloor,
  onSelectFloor,
  structureMode,
  onChangeStructureMode,
  onSelectCameraPreset,
  activeCameraPreset,
  collapsed,
  onToggleCollapse,
  drawerOpen = false
}: BottomControlDockProps) {
  const [mobileTab, setMobileTab] = useState<MobileDockTab>('floors');

  const activeFloorShort =
    activeFloor === 'all'
      ? 'الكل'
      : FLOORS.find((f) => f.id === activeFloor)?.shortLabel ?? 'الكل';
  const activeModeShort =
    STRUCTURE_MODES.find((m) => m.id === structureMode)?.shortLabel ?? 'تجميع';
  const activeCameraShort =
    CAMERA_OPTIONS.find((c) => c.id === activeCameraPreset)?.label ?? 'منظور';

  return (
    <div
      data-testid="bottom-control-dock"
      className={`fixed bottom-2.5 sm:bottom-4 z-30 -translate-x-1/2 flex flex-col items-center pointer-events-none transition-all duration-200 pb-[env(safe-area-inset-bottom)] ${
        drawerOpen
          ? 'left-1/2 md:left-[calc(50%-195px)] w-[min(960px,calc(100vw-420px))] max-md:w-[96vw]'
          : 'left-1/2 w-[min(1040px,96vw)] sm:w-[min(1040px,95vw)]'
      }`}
      dir="rtl"
    >
      {/* Desktop Collapse/Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="hidden sm:inline-flex pointer-events-auto mb-1.5 items-center gap-1.5 rounded-lg border border-stone-300 bg-[#FAF8F4]/95 px-3 py-1 text-xs font-medium text-stone-700 shadow-sm hover:bg-white transition-colors whitespace-nowrap shrink-0"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>إظهار أدوات التحكم</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>إخفاء الأدوات</span>
          </>
        )}
      </button>

      {/* Mobile Compact Collapsed Handle */}
      {collapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={false}
          data-testid="mobile-dock-expand-btn"
          className="sm:hidden pointer-events-auto inline-flex min-h-[40px] items-center gap-2 rounded-full border border-stone-300 bg-[#FAF8F4]/95 px-4 py-1.5 text-xs font-semibold text-stone-800 shadow-md active:scale-95 touch-manipulation transition-transform whitespace-nowrap"
        >
          <ChevronUp className="w-4 h-4 text-[#9A3B2A]" />
          <span>الأدوات · {activeFloorShort} · {activeModeShort}</span>
        </button>
      )}

      {/* Mobile Ultra-Compact Single-Strip Dock (frees portrait 3D viewport space + larger 40px touch buttons) */}
      {!collapsed && (
        <div
          data-testid="mobile-compact-dock"
          className="sm:hidden pointer-events-auto w-full rounded-xl border border-stone-300 bg-[#FAF8F4]/95 px-2 py-1.5 shadow-lg backdrop-blur-sm"
        >
          {/* Row 1: Compact Category Tabs + Inline Collapse Button */}
          <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-stone-200/80">
            <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setMobileTab('floors')}
                data-testid="mobile-tab-floors"
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors touch-manipulation active:scale-95 whitespace-nowrap shrink-0 ${
                  mobileTab === 'floors'
                    ? 'bg-[#1C1917] text-[#F5F3EE]'
                    : 'bg-[#EBE6DC] text-stone-700'
                }`}
              >
                <Layers className="w-3 h-3 shrink-0" />
                <span>الأدوار ({activeFloorShort})</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileTab('mode')}
                data-testid="mobile-tab-mode"
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors touch-manipulation active:scale-95 whitespace-nowrap shrink-0 ${
                  mobileTab === 'mode'
                    ? 'bg-[#1C1917] text-[#F5F3EE]'
                    : 'bg-[#EBE6DC] text-stone-700'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0" />
                <span>العرض ({activeModeShort})</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileTab('camera')}
                data-testid="mobile-tab-camera"
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors touch-manipulation active:scale-95 whitespace-nowrap shrink-0 ${
                  mobileTab === 'camera'
                    ? 'bg-[#1C1917] text-[#F5F3EE]'
                    : 'bg-[#EBE6DC] text-stone-700'
                }`}
              >
                <Eye className="w-3 h-3 shrink-0" />
                <span className="max-w-[105px] truncate">{activeCameraShort}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="إخفاء الأدوات"
              data-testid="mobile-dock-collapse-btn"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 active:scale-95 touch-manipulation"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Row 2: Active Touch-Responsive Horizontal Control Strip */}
          <div className="pt-1.5">
            {mobileTab === 'floors' && (
              <div className="flex items-center gap-1.5 overflow-x-auto touch-pan-x snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => onSelectFloor('all')}
                  className={`min-h-[40px] flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-all touch-manipulation active:scale-[0.97] snap-start whitespace-nowrap shrink-0 ${
                    activeFloor === 'all'
                      ? 'bg-[#1C1917] text-[#F5F3EE] shadow-xs'
                      : 'bg-[#EBE6DC] text-stone-800'
                  }`}
                >
                  الكل
                </button>
                {FLOORS.map((floor) => (
                  <button
                    key={floor.id}
                    type="button"
                    onClick={() => onSelectFloor(floor.id)}
                    className={`min-h-[40px] flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-all touch-manipulation active:scale-[0.97] snap-start whitespace-nowrap shrink-0 ${
                      activeFloor === floor.id
                        ? 'bg-[#9A3B2A] text-white shadow-xs'
                        : 'bg-[#EBE6DC] text-stone-800'
                    }`}
                  >
                    {floor.shortLabel}
                  </button>
                ))}
              </div>
            )}

            {mobileTab === 'mode' && (
              <div className="grid grid-cols-4 gap-1">
                {STRUCTURE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeStructureMode(m.id)}
                    className={`min-h-[40px] rounded-lg px-2.5 py-2 text-xs font-semibold transition-all touch-manipulation active:scale-[0.97] whitespace-nowrap ${
                      structureMode === m.id
                        ? 'bg-[#9A3B2A] text-white shadow-xs'
                        : 'bg-[#EBE6DC] text-stone-800'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {mobileTab === 'camera' && (
              <div className="flex items-center gap-1.5 overflow-x-auto touch-pan-x snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {CAMERA_OPTIONS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onSelectCameraPreset(cam.id)}
                    className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-all touch-manipulation active:scale-[0.97] snap-start whitespace-nowrap shrink-0 ${
                      activeCameraPreset === cam.id
                        ? 'bg-[#9A3B2A] text-white shadow-xs'
                        : 'bg-[#EBE6DC] text-stone-800'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Desktop Unified Dock */}
      {!collapsed && (
        <div className="hidden sm:block pointer-events-auto w-full rounded-xl border border-stone-300 bg-[#FAF8F4]/95 p-2.5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Floor Switcher */}
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 pl-1 whitespace-nowrap shrink-0">
                <Layers className="w-3.5 h-3.5" />
                <span>الدور:</span>
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-[#EBE6DC] p-1">
                <button
                  type="button"
                  onClick={() => onSelectFloor('all')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeFloor === 'all'
                      ? 'bg-[#1C1917] text-[#F5F3EE]'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  الكل
                </button>
                {FLOORS.map((floor) => (
                  <button
                    key={floor.id}
                    type="button"
                    onClick={() => onSelectFloor(floor.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeFloor === floor.id
                        ? 'bg-[#9A3B2A] text-white'
                        : 'text-stone-700 hover:text-stone-950'
                    }`}
                  >
                    {floor.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Structure Mode */}
            <div className="flex items-center gap-1 rounded-lg bg-[#EBE6DC] p-1">
              {STRUCTURE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeStructureMode(m.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    structureMode === m.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Camera Angle Presets */}
            <div className="flex items-center gap-1 rounded-lg bg-[#EBE6DC] p-1 overflow-x-auto max-w-full">
              <span className="px-1.5 text-stone-500 shrink-0">
                <Eye className="w-3.5 h-3.5" />
              </span>
              {CAMERA_OPTIONS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCameraPreset(cam.id)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeCameraPreset === cam.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
