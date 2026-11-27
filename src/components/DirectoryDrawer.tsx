import { useMemo, useState } from 'react';
import {
  Accessibility,
  ArrowLeftRight,
  Compass,
  Footprints,
  LocateFixed,
  MapPinPlus,
  Navigation,
  Search,
  Trash2,
  X
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  FLOORS,
  getRoomVisualMedia,
  type FloorId,
  type IndoorRoom,
  type RoomCategory
} from '../data/buildingData';
import {
  filterRooms,
  formatWalkingDuration,
  type IndoorRouteResult
} from '../utils/pathfinding';
import {
  CUSTOM_PLACE_ZONES,
  type CreateCustomRoomInput,
  type CustomPlaceZone
} from '../utils/customPlaces';

interface DirectoryDrawerProps {
  open: boolean;
  onClose: () => void;
  allRooms: IndoorRoom[];
  customRooms: IndoorRoom[];
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  originId: string;
  destinationId: string;
  accessibleOnly: boolean;
  userLocationRoomId: string | null;
  gpsLoading: boolean;
  gpsStatusText: string | null;
  checkInError: string | null;
  onDetectGpsLocation: () => void;
  onCheckInByQuery: (query: string) => void;
  onClearCheckInError?: () => void;
  onSetAsCurrentLocation: (roomId: string) => void;
  onAddCustomRoom: (input: CreateCustomRoomInput, setAsCurrent: boolean) => void;
  onDeleteCustomRoom: (roomId: string) => void;
  onStartGuidedWalk: () => void;
  onChangeOrigin: (id: string) => void;
  onChangeDestination: (id: string) => void;
  onToggleAccessible: (val: boolean) => void;
  onNavigateToRoom: (roomId: string) => void;
  onClearRoute: () => void;
  activeRoute: IndoorRouteResult | null;
}

const floorLabelMap: Record<FloorId, string> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f.label])
) as Record<FloorId, string>;

export function DirectoryDrawer({
  open,
  onClose,
  allRooms,
  customRooms,
  selectedRoomId,
  onSelectRoom,
  originId,
  destinationId,
  accessibleOnly,
  userLocationRoomId,
  gpsLoading,
  gpsStatusText,
  checkInError,
  onDetectGpsLocation,
  onCheckInByQuery,
  onClearCheckInError,
  onSetAsCurrentLocation,
  onAddCustomRoom,
  onDeleteCustomRoom,
  onStartGuidedWalk,
  onChangeOrigin,
  onChangeDestination,
  onToggleAccessible,
  onNavigateToRoom,
  onClearRoute,
  activeRoute
}: DirectoryDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [checkInInput, setCheckInInput] = useState('');
  const [floorFilter, setFloorFilter] = useState<FloorId | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<RoomCategory | 'all'>('all');

  // Custom Place Form State ("إضافة مكان بنفسي")
  const [customFormOpen, setCustomFormOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customFloor, setCustomFloor] = useState<FloorId>('ground');
  const [customZone, setCustomZone] = useState<CustomPlaceZone>('front-stairs');
  const [customSetAsCurrent, setCustomSetAsCurrent] = useState(true);
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  const filteredRooms = useMemo(
    () => filterRooms(allRooms, searchQuery, floorFilter, categoryFilter),
    [allRooms, searchQuery, floorFilter, categoryFilter]
  );

  const selectedRoom: IndoorRoom | undefined = selectedRoomId
    ? allRooms.find((r) => r.id === selectedRoomId)
    : undefined;

  const userLocationRoom: IndoorRoom | undefined = userLocationRoomId
    ? allRooms.find((r) => r.id === userLocationRoomId)
    : undefined;

  if (!open) return null;

  const handleSubmitCustomPlace = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (trimmed.length < 2) {
      setCustomFormError('اكتب اسم المكان أو المكتب (حرفين على الأقل).');
      return;
    }
    setCustomFormError(null);
    onAddCustomRoom(
      {
        name: trimmed,
        floorId: customFloor,
        zone: customZone,
        existingCount: customRooms.length
      },
      customSetAsCurrent
    );
    setCustomName('');
  };

  return (
    <aside
      aria-label="دليل القاعات والتنقل الداخلي"
      dir="rtl"
      className="fixed top-12 sm:top-14 right-0 bottom-0 z-40 w-full max-w-[400px] border-l border-stone-300 bg-[#FAF8F4] shadow-xl flex flex-col"
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold text-stone-900">
            دليل القاعات والمسار الداخلي
          </h2>
          <p className="text-xs text-stone-500">
            مبنى ب · {allRooms.length} قاعة ومكتب
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق الدليل"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Selected Room Card */}
        {selectedRoom && (() => {
          const selectedMedia = getRoomVisualMedia(selectedRoom);
          return (
            <section className="rounded-xl border border-stone-300 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                {selectedMedia.isPortrait && (
                  <img
                    src={selectedMedia.primaryUrl}
                    alt={selectedRoom.characterName ?? selectedRoom.name}
                    className="h-16 w-16 rounded-xl border border-stone-300 object-cover object-top shadow-xs bg-white shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-stone-500 font-medium">
                    <span className="font-mono-code text-[#9A3B2A]">{selectedRoom.code}</span>
                    {' · '}
                    <span>{floorLabelMap[selectedRoom.floorId]}</span>
                    {' · '}
                    <span>{CATEGORY_LABELS[selectedRoom.category]}</span>
                  </p>
                  <h3 className="mt-1 font-display text-base font-bold text-stone-900">
                    {selectedRoom.name}
                  </h3>
                </div>
                {selectedRoom.id.startsWith('custom-') && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomRoom(selectedRoom.id)}
                    aria-label="حذف المكان المضاف"
                    className="rounded-md border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            <p className="mt-2 text-xs leading-relaxed text-stone-600">
              {selectedRoom.description}
            </p>
            {(selectedRoom.capacity || selectedRoom.hours) && (
              <p className="mt-2 text-xs text-stone-500 font-mono-code">
                {selectedRoom.capacity ? `السعة: ${selectedRoom.capacity} مقعد` : ''}
                {selectedRoom.capacity && selectedRoom.hours ? ' · ' : ''}
                {selectedRoom.hours ? `المواعيد: ${selectedRoom.hours}` : ''}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateToRoom(selectedRoom.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9A3B2A] px-3 py-2 text-xs font-medium text-white hover:bg-[#823022] transition-colors whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>توجيه المسار إلى هنا</span>
              </button>
              <button
                type="button"
                onClick={() => onSetAsCurrentLocation(selectedRoom.id)}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-[#1D4ED8] hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                أنا هنا (مكاني)
              </button>
            </div>
          </section>
          );
        })()}

        {/* Dual Locate-Me Card: Automatic GPS + Manual Check-in + Add/Pick Custom Place */}
        <section
          className="rounded-xl border border-blue-200 bg-white p-4 space-y-3"
          data-testid="locate-me-card"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <LocateFixed className="w-4 h-4 text-[#2563EB]" />
              <span>تحديد مكاني وإضافة مكان بنفسي</span>
            </h3>
            {userLocationRoom && (
              <span className="font-mono-code text-[11px] font-semibold text-[#2563EB]">
                {userLocationRoom.code}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div>
              <label htmlFor="drawer-current-loc-select" className="block text-[11px] font-medium text-stone-600 mb-1">
                اختر مكانك الحالي من القائمة:
              </label>
              <select
                id="drawer-current-loc-select"
                data-testid="drawer-current-loc-select"
                value={userLocationRoomId ?? originId}
                onChange={(e) => onSetAsCurrentLocation(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-[#FAF8F4] px-2.5 py-2 text-xs font-medium text-stone-900 focus:border-[#2563EB] focus:outline-none"
              >
                {FLOORS.map((fl) => {
                  const flRooms = allRooms.filter((r) => r.floorId === fl.id);
                  if (flRooms.length === 0) return null;
                  return (
                    <optgroup key={fl.id} label={fl.label}>
                      {flRooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.code} — {r.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>

            <button
              type="button"
              onClick={onDetectGpsLocation}
              disabled={gpsLoading}
              data-testid="gps-locate-btn"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{gpsLoading ? 'جاري التحديد...' : 'تحديد مكاني تلقائياً بالـ GPS'}</span>
            </button>
          </div>

          {gpsStatusText && (
            <p className="rounded-lg bg-blue-50 border border-blue-100 px-3 py-2 text-[11px] leading-relaxed text-blue-950">
              {gpsStatusText}
            </p>
          )}

          {/* Quick Room Code Check-in */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (checkInInput.trim()) {
                onCheckInByQuery(checkInInput.trim());
              }
            }}
            className="space-y-1.5"
          >
            <label htmlFor="indoor-checkin-input" className="block text-[11px] font-medium text-stone-600">
              أو سجّل مكانك الحالي بكود/اسم القاعة:
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="indoor-checkin-input"
                type="text"
                value={checkInInput}
                onChange={(e) => {
                  setCheckInInput(e.target.value);
                  if (checkInError) onClearCheckInError?.();
                }}
                placeholder="مثال: جينا أو محمد رشاد أو عميد الكلية أو الصينية أو الترجمة الفورية"
                className="flex-1 rounded-lg border border-stone-300 bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#F5F3EE] hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                تأكيد
              </button>
            </div>
            {checkInError && (
              <p className="text-[11px] text-red-700">{checkInError}</p>
            )}
          </form>

          {/* Add Custom Place Form ("إضافة مكان بنفسي") */}
          <div className="border-t border-stone-200 pt-2.5">
            <button
              type="button"
              onClick={() => setCustomFormOpen((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-bold text-stone-800 hover:text-[#9A3B2A]"
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPinPlus className="w-4 h-4 text-emerald-700" />
                <span>إضافة مكان أو مكتب جديد بنفسي</span>
              </span>
              <span className="text-[11px] font-medium text-stone-500">
                {customFormOpen ? 'إخفاء' : 'فتح'}
              </span>
            </button>

            {customFormOpen && (
              <form
                onSubmit={handleSubmitCustomPlace}
                data-testid="add-custom-place-form"
                className="mt-2.5 space-y-2 rounded-lg border border-stone-200 bg-[#FAF8F4] p-3"
              >
                <div>
                  <label htmlFor="custom-place-name" className="block text-[11px] font-medium text-stone-700 mb-1">
                    اسم المكان أو المكتب
                  </label>
                  <input
                    id="custom-place-name"
                    data-testid="custom-place-name-input"
                    type="text"
                    value={customName}
                    onChange={(e) => {
                      setCustomName(e.target.value);
                      if (customFormError) setCustomFormError(null);
                    }}
                    placeholder="مثال: مكتب د/ أحمد أو معمل الترجمة"
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="custom-place-floor" className="block text-[11px] font-medium text-stone-700 mb-1">
                      الدور
                    </label>
                    <select
                      id="custom-place-floor"
                      data-testid="custom-place-floor-select"
                      value={customFloor}
                      onChange={(e) => setCustomFloor(e.target.value as FloorId)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                    >
                      {FLOORS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="custom-place-zone" className="block text-[11px] font-medium text-stone-700 mb-1">
                      الموقع بالنسبة للسلم
                    </label>
                    <select
                      id="custom-place-zone"
                      data-testid="custom-place-zone-select"
                      value={customZone}
                      onChange={(e) => setCustomZone(e.target.value as CustomPlaceZone)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                    >
                      {CUSTOM_PLACE_ZONES.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-stone-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={customSetAsCurrent}
                    onChange={(e) => setCustomSetAsCurrent(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-stone-300 accent-emerald-700"
                  />
                  <span>تعيينه كمكاني الحالي ونقطة انطلاقي فوراً</span>
                </label>

                {customFormError && (
                  <p className="text-[11px] text-red-700">{customFormError}</p>
                )}

                <button
                  type="submit"
                  data-testid="add-custom-place-submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
                >
                  <MapPinPlus className="w-3.5 h-3.5" />
                  <span>حفظ وإضافة للمبنى 3D</span>
                </button>
              </form>
            )}

            {customRooms.length > 0 && (
              <div className="mt-2 space-y-1">
                <p className="text-[11px] font-medium text-stone-500">الأماكن التي أضفتها:</p>
                {customRooms.map((cr) => (
                  <div
                    key={cr.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectRoom(cr.id)}
                      className="flex-1 text-right font-medium text-emerald-950 truncate hover:underline"
                    >
                      {cr.code} · {cr.name} ({floorLabelMap[cr.floorId]})
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetAsCurrentLocation(cr.id)}
                      className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 shrink-0"
                    >
                      أنا هنا
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomRoom(cr.id)}
                      aria-label={`حذف ${cr.name}`}
                      className="text-red-700 hover:text-red-900 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Route Planner Section */}
        <section className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#9A3B2A]" />
              <span>مخطط المسار ثلاثي الأبعاد</span>
            </h3>
            {activeRoute && (
              <button
                type="button"
                onClick={onClearRoute}
                className="text-xs font-medium text-stone-500 hover:text-stone-900 underline"
              >
                مسح المسار
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div>
              <label htmlFor="origin-select" className="block text-xs font-medium text-stone-600 mb-1">
                نقطة الانطلاق
              </label>
              <select
                id="origin-select"
                value={originId}
                onChange={(e) => onChangeOrigin(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-[#FAF8F4] px-3 py-2 text-xs text-stone-900 focus:border-[#9A3B2A] focus:outline-none"
              >
                {allRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name} ({floorLabelMap[r.floorId]})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="dest-select" className="block text-xs font-medium text-stone-600">
                الوجهة المطلوبة
              </label>
              <button
                type="button"
                onClick={() => {
                  const prevOrig = originId;
                  onChangeOrigin(destinationId);
                  onChangeDestination(prevOrig);
                }}
                aria-label="تبديل نقطة الانطلاق والوجهة"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-900"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>تبديل</span>
              </button>
            </div>
            <select
              id="dest-select"
              value={destinationId}
              onChange={(e) => onChangeDestination(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-[#FAF8F4] px-3 py-2 text-xs text-stone-900 focus:border-[#9A3B2A] focus:outline-none"
            >
              {allRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name} ({floorLabelMap[r.floorId]})
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 pt-1 text-xs text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={accessibleOnly}
                onChange={(e) => onToggleAccessible(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 accent-[#9A3B2A]"
              />
              <Accessibility className="w-3.5 h-3.5 text-stone-500" />
              <span>مسار ميسر بالمصعد (تجنب السلالم)</span>
            </label>
          </div>

          {activeRoute && activeRoute.found && (
            <div className="border-t border-stone-200 pt-3 space-y-2.5" data-testid="route-summary">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-stone-700">المسافة المقدرة والزمن</span>
                <span className="font-mono-code font-semibold text-[#9A3B2A]">
                  {activeRoute.totalDistanceMeters} م ·{' '}
                  {formatWalkingDuration(activeRoute.estimatedSeconds)}
                </span>
              </div>
              <button
                type="button"
                onClick={onStartGuidedWalk}
                data-testid="start-guided-walk-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-medium text-[#F5F3EE] hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                <Footprints className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>ابدأ التوجيه الواقعي خطوة بخطوة</span>
              </button>
              <ol className="space-y-2 pr-1">
                {activeRoute.steps.map((step, idx) => (
                  <li key={step.id} className="flex items-start gap-2.5 text-xs text-stone-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EBE6DC] font-mono-code text-[11px] font-semibold text-stone-800">
                      {idx + 1}
                    </span>
                    <div className="flex-1">
                      <p className="leading-snug">{step.instruction}</p>
                      {step.distanceMeters > 0 && (
                        <p className="text-[11px] text-stone-400 font-mono-code">
                          {step.distanceMeters} متر
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* Search & Room List */}
        <section className="space-y-3">
          {/* Quick Faculty & Dean Portraits Strip */}
          <div className="grid grid-cols-3 gap-1.5" data-testid="faculty-portraits-strip">
            {[
              { id: 'dean-office', label: 'أ.د. محمد الضبع', role: 'العميد', img: '/assets/aistudio/image_64417625.png' },
              { id: 'dr-adel-office', label: 'د. عادل السعدني', role: 'الدور ١', img: '/assets/aistudio/image_13f9e7b6.png' },
              { id: 'dr-rashad-office', label: 'د. محمد رشاد', role: 'الدور ١', img: '/assets/aistudio/image_9a8263c5.png' }
            ].map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onSelectRoom(doc.id)}
                data-testid={`faculty-card-${doc.id}`}
                className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition-all hover:border-[#9A3B2A] ${
                  selectedRoomId === doc.id
                    ? 'border-[#9A3B2A] bg-[#9A3B2A]/8 shadow-xs'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <img
                  src={doc.img}
                  alt={doc.label}
                  className="h-11 w-11 rounded-full border-2 border-stone-200 object-cover object-top bg-white shadow-xs"
                />
                <span className="w-full truncate text-[10.5px] font-bold text-stone-900">
                  {doc.label}
                </span>
                <span className="text-[9.5px] text-stone-500">{doc.role}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم القاعة أو الدكتور أو القسم (مثل محمد رشاد أو الترجمة الفورية أو الكنترولات)..."
              aria-label="ابحث عن قاعة أو قسم"
              className="w-full rounded-lg border border-stone-300 bg-white pr-9 pl-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#9A3B2A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="تصفية حسب الدور"
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value as FloorId | 'all')}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 focus:border-[#9A3B2A] focus:outline-none"
            >
              <option value="all">جميع الأدوار</option>
              {FLOORS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>

            <select
              aria-label="تصفية حسب الفئة"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as RoomCategory | 'all')}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 focus:border-[#9A3B2A] focus:outline-none"
            >
              <option value="all">كل الفئات</option>
              {(Object.keys(CATEGORY_LABELS) as RoomCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5" data-testid="rooms-list">
            {filteredRooms.length === 0 ? (
              <div className="rounded-lg border border-stone-200 bg-white p-4 text-center space-y-2">
                <p className="text-xs text-stone-500">
                  لا توجد قاعات مطابقة لبحثك. جرّب مسح المرشحات أو البحث بكلمة أخرى.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFloorFilter('all');
                    setCategoryFilter('all');
                  }}
                  className="inline-flex items-center justify-center rounded-md border border-stone-300 bg-[#FAF8F4] px-3 py-1 text-xs font-medium text-stone-800 hover:bg-stone-100"
                >
                  إعادة ضبط الفلاتر
                </button>
              </div>
            ) : (
              filteredRooms.map((room) => {
                const isActive = room.id === selectedRoomId;
                const roomMedia = getRoomVisualMedia(room);
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => onSelectRoom(room.id)}
                    className={`w-full rounded-lg border p-3 text-right transition-colors ${
                      isActive
                        ? 'border-[#9A3B2A] bg-[#9A3B2A]/5'
                        : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {roomMedia.isPortrait && (
                        <img
                          src={roomMedia.primaryUrl}
                          alt={room.characterName ?? room.name}
                          className="h-10 w-10 rounded-full border border-stone-300 object-cover object-top shrink-0 bg-white"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-bold text-stone-900 truncate">
                            {room.name}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono-code text-[11px] font-medium text-[#9A3B2A] shrink-0"
                          >
                            {room.code}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-stone-500">
                          {floorLabelMap[room.floorId]} · {CATEGORY_LABELS[room.category]}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
