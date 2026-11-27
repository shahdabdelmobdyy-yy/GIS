import { Clock, MapPin, Navigation, Users, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  FLOORS,
  getRoomVisualMedia,
  type IndoorRoom
} from '../data/buildingData';
import { formatWalkingDuration } from '../utils/pathfinding';

interface RoomInfoCardProps {
  room: IndoorRoom;
  isCurrentLocation: boolean;
  distanceFromOriginMeters?: number;
  etaSeconds?: number;
  onSetAsCurrentLocation: (roomId: string) => void;
  onNavigateHere: (roomId: string) => void;
  onClose: () => void;
  drawerOpen?: boolean;
}

export function RoomInfoCard({
  room,
  isCurrentLocation,
  distanceFromOriginMeters,
  etaSeconds,
  onSetAsCurrentLocation,
  onNavigateHere,
  onClose,
  drawerOpen = false
}: RoomInfoCardProps) {
  const media = getRoomVisualMedia(room);
  const floorLabel = FLOORS.find((f) => f.id === room.floorId)?.label ?? '';

  return (
    <section
      data-testid="room-info-card"
      dir="rtl"
      aria-label={`بيانات المكان: ${room.name}`}
      className={`pointer-events-auto absolute bottom-[106px] sm:bottom-[124px] left-2.5 sm:left-auto z-20 w-[min(350px,calc(100vw-20px))] rounded-xl border border-stone-300 bg-[#FAF8F4]/95 shadow-xl backdrop-blur-sm overflow-hidden transition-all ${
        drawerOpen ? 'sm:right-[416px]' : 'sm:right-4'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5 p-3">
        {media.isPortrait && (
          <img
            src={media.primaryUrl}
            alt={room.characterName ?? room.name}
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-xl border border-stone-300 object-cover object-top bg-white shadow-xs shrink-0"
          />
        )}

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-stone-500 truncate">
            <span dir="ltr" className="font-mono-code font-bold text-[#9A3B2A]">
              {room.code}
            </span>
            {' · '}
            <span>{floorLabel}</span>
            {' · '}
            <span>{CATEGORY_LABELS[room.category]}</span>
          </p>
          <h4 className="mt-0.5 font-display text-sm font-bold text-stone-900 leading-snug">
            {room.name}
          </h4>
          {room.characterName && (
            <p className="mt-0.5 text-[11px] font-semibold text-stone-700">
              {room.characterName}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق بطاقة المكان"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-3 pb-3 space-y-2.5">
        <p className="text-xs leading-relaxed text-stone-600 line-clamp-2">
          {room.description}
        </p>

        {(room.hours || room.capacity || distanceFromOriginMeters !== undefined) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600 font-mono-code">
            {distanceFromOriginMeters !== undefined && distanceFromOriginMeters > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#9A3B2A]">
                <Navigation className="w-3 h-3 shrink-0" />
                <span>
                  يبعد {distanceFromOriginMeters} م
                  {etaSeconds ? ` · ${formatWalkingDuration(etaSeconds)}` : ''}
                </span>
              </span>
            )}
            {room.hours && (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-stone-400 shrink-0" />
                <span>{room.hours}</span>
              </span>
            )}
            {room.capacity && (
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-stone-400 shrink-0" />
                <span>{room.capacity} مقعد</span>
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onNavigateHere(room.id)}
            data-testid="room-card-route-btn"
            className="flex-1 inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#9A3B2A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#823022] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>اعرض المسار إلى هنا</span>
          </button>

          <button
            type="button"
            onClick={() => onSetAsCurrentLocation(room.id)}
            data-testid="room-card-set-origin-btn"
            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              isCurrentLocation
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-blue-200 bg-blue-50 text-[#1D4ED8] hover:bg-blue-100'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{isCurrentLocation ? 'مكاني الحالي' : 'أنا هنا'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
