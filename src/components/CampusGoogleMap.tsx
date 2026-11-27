import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search
} from 'lucide-react';
import { resolveUserCampusStatus, type GeoCoords } from '../utils/geolocation';
import { formatUtm, formatWgs84, localToUtm36N, SCU_BUILDING_B_ORIGIN } from '../utils/gisAnalytics';

interface ResolvedCampusPlace {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: GeoCoords;
  googleMapsURI?: string;
}

const CAMPUS_PRESET_QUERIES: Array<{ id: string; label: string; query: string }> = [
  {
    id: 'faculty-arts',
    label: 'كلية الآداب — مبنى ب',
    query: 'كلية الآداب والعلوم الإنسانية جامعة قناة السويس الإسماعيلية'
  },
  {
    id: 'scu-campus',
    label: 'الحرم الجامعي الرئيسي',
    query: 'جامعة قناة السويس الحرم الجديد الإسماعيلية'
  }
];

function CampusPlaceSearcher({
  searchQuery,
  onResolved
}: {
  searchQuery: string;
  onResolved: (place: ResolvedCampusPlace | null, errorMsg: string | null) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [resolved, setResolved] = useState<ResolvedCampusPlace | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);
  const [markerRef, marker] = useAdvancedMarkerRef();
  const onResolvedRef = useRef(onResolved);
  onResolvedRef.current = onResolved;

  useEffect(() => {
    if (!placesLib || !map || !searchQuery.trim()) return;
    let cancelled = false;

    const searchCampus = async () => {
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: searchQuery,
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
          language: 'ar',
          region: 'EG',
          maxResultCount: 3
        });

        if (cancelled) return;

        if (places && places.length > 0 && places[0].location) {
          const first = places[0];
          const loc = first.location.toJSON();
          const item: ResolvedCampusPlace = {
            id: first.id,
            displayName: first.displayName || 'كلية الآداب والعلوم الإنسانية - جامعة قناة السويس',
            formattedAddress: first.formattedAddress || 'الإسماعيلية، مصر',
            location: loc,
            googleMapsURI: first.googleMapsURI ?? undefined
          };
          setResolved(item);
          setInfoOpen(true);
          onResolvedRef.current(item, null);
          map.panTo(loc);
          map.setZoom(18);
        } else {
          onResolvedRef.current(null, 'لم يتم العثور على إحداثيات الموقع المطلوب عبر بحث الأماكن.');
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onResolvedRef.current(null, 'تعذر تحميل بيانات الموقع من خرائط Google في الوقت الحالي.');
      }
    };

    void searchCampus();
    return () => {
      cancelled = true;
    };
  }, [placesLib, map, searchQuery]);

  if (!resolved) return null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={resolved.location}
        title={resolved.displayName}
        onClick={() => setInfoOpen(true)}
      >
        <Pin background="#9A3B2A" borderColor="#5C1E14" glyphColor="#F5F3EE" scale={1.25} />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setInfoOpen(false)} maxWidth={290}>
          <div className="text-right font-sans p-1" dir="rtl">
            <p className="font-bold text-stone-900 text-sm">{resolved.displayName}</p>
            <p className="text-xs text-stone-600 mt-1">{resolved.formattedAddress}</p>
            {resolved.googleMapsURI && (
              <a
                href={resolved.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3B2A] hover:underline mt-2"
              >
                <span>فتح في خرائط Google</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface CampusGoogleMapProps {
  hasValidKey: boolean;
  userGeoCoords: GeoCoords | null;
  onDetectGpsLocation: () => void;
  gpsLoading: boolean;
  onBuildingCoordsResolved: (coords: GeoCoords) => void;
  onBackTo3D: () => void;
  onOpen2DMap?: () => void;
}

const CAMPUS_GIS_LANDMARKS = [
  { id: 'scu-gate', name: 'البوابة الرئيسية للجامعة', x: 50, y: 86, type: 'gate' },
  { id: 'arts-b', name: 'كلية الآداب — مبنى ب (هدفك)', x: 52, y: 46, type: 'target' },
  { id: 'arts-a', name: 'كلية الآداب — مبنى أ', x: 30, y: 50, type: 'building' },
  { id: 'central-lib', name: 'المكتبة المركزية', x: 72, y: 34, type: 'building' },
  { id: 'plaza', name: 'الساحة الأكاديمية الكبرى', x: 52, y: 66, type: 'plaza' },
  { id: 'gis-lab', name: 'وحدة نظم المعلومات الجغرافية GIS', x: 64, y: 52, type: 'gis' }
] as const;

export function CampusGoogleMap({
  hasValidKey,
  userGeoCoords,
  onDetectGpsLocation,
  gpsLoading,
  onBuildingCoordsResolved,
  onBackTo3D,
  onOpen2DMap
}: CampusGoogleMapProps) {
  const [placeInfo, setPlaceInfo] = useState<ResolvedCampusPlace | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [activeQuery, setActiveQuery] = useState<string>(CAMPUS_PRESET_QUERIES[0].query);
  const [customSearch, setCustomSearch] = useState('');
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>('arts-b');
  const [vectorGridOn, setVectorGridOn] = useState(true);

  const fallbackCoords: GeoCoords = {
    lat: SCU_BUILDING_B_ORIGIN.lat,
    lng: SCU_BUILDING_B_ORIGIN.lng
  };
  const campusStatus = userGeoCoords
    ? resolveUserCampusStatus(userGeoCoords, placeInfo?.location ?? fallbackCoords)
    : null;
  const originUtm = localToUtm36N(0, 0);

  return (
    <div data-testid="campus-gis-view" className="relative w-full h-full bg-[#192029] flex flex-col">
      {hasValidKey ? (
        <div className="relative w-full h-full">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultMapTypeId="hybrid"
            defaultCenter={{ lat: 30.0444, lng: 31.2357 }}
            defaultZoom={6}
            gestureHandling="greedy"
            mapTypeControl
            streetViewControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <CampusPlaceSearcher
              searchQuery={activeQuery}
              onResolved={(p, err) => {
                setPlaceInfo(p);
                setMapError(err);
                if (p && activeQuery === CAMPUS_PRESET_QUERIES[0].query) {
                  onBuildingCoordsResolved(p.location);
                }
              }}
            />

            {userGeoCoords && (
              <AdvancedMarker position={userGeoCoords} title="موقعي الحالي (GPS)">
                <Pin background="#2563EB" borderColor="#1E3A8A" glyphColor="#FFFFFF" scale={1.15} />
              </AdvancedMarker>
            )}
          </GoogleMap>

          {/* Campus Search & Quick Location Bar */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 w-[min(500px,92vw)] rounded-xl border border-stone-300 bg-[#FAF8F4]/95 p-2 shadow-md">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customSearch.trim()) {
                  setActiveQuery(customSearch.trim());
                }
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400" />
                <input
                  type="search"
                  value={customSearch}
                  onChange={(e) => setCustomSearch(e.target.value)}
                  placeholder="ابحث عن مبنى أو كلية داخل جامعة قناة السويس..."
                  className="w-full rounded-lg border border-stone-300 bg-white pr-8 pl-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#9A3B2A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#F5F3EE] hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                بحث
              </button>
              <button
                type="button"
                onClick={onDetectGpsLocation}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{gpsLoading ? 'جاري التحديد...' : 'موقعي'}</span>
              </button>
            </form>
            <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto">
              {CAMPUS_PRESET_QUERIES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setCustomSearch('');
                    setActiveQuery(preset.query);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeQuery === preset.query
                      ? 'bg-[#9A3B2A] text-white'
                      : 'bg-[#EBE6DC] text-stone-700 hover:text-stone-950'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Interactive Vector GIS Campus Map when live Google Map key is absent */
        <div className="relative flex-1 flex flex-col overflow-hidden bg-[#1E293B]">
          {/* GIS Top Strip */}
          <div
            dir="rtl"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-[#0F172A] px-4 py-2.5 text-xs text-slate-200 z-10"
          >
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-400" />
              <span className="font-display font-bold">
                خريطة GIS الحرم الجامعي — جامعة قناة السويس (الإسماعيلية)
              </span>
              <span
                dir="ltr"
                className="hidden md:inline-block rounded bg-slate-800 border border-slate-700 px-2 py-0.5 font-mono-code text-[10px] text-emerald-300"
              >
                {formatWgs84(fallbackCoords)} · {formatUtm(originUtm)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVectorGridOn((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  vectorGridOn
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-slate-600 bg-slate-800 text-slate-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>الشبكة الجيوديسية</span>
              </button>
              <button
                type="button"
                onClick={onDetectGpsLocation}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{gpsLoading ? 'جاري التحديد...' : 'تحديد موقعي GPS'}</span>
              </button>
              {onOpen2DMap && (
                <button
                  type="button"
                  onClick={onOpen2DMap}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
                >
                  <MapIcon className="w-3.5 h-3.5 text-amber-300" />
                  <span>خريطة 2D</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBackTo3D}
                className="inline-flex items-center gap-1 rounded-lg bg-[#9A3B2A] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#823022]"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>دخول المبنى 3D</span>
              </button>
            </div>
          </div>

          {/* Interactive Vector Campus GIS Canvas */}
          <div className="relative flex-1 overflow-hidden">
            <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
              <defs>
                <pattern id="utmGrid" width="5" height="5" patternUnits="userSpaceOnUse">
                  <path
                    d="M 5 0 L 0 0 0 5"
                    fill="none"
                    stroke="#334155"
                    strokeWidth="0.16"
                    opacity={vectorGridOn ? 0.65 : 0}
                  />
                </pattern>
              </defs>
              <rect width="100" height="100" fill="#17202C" />
              <rect width="100" height="100" fill="url(#utmGrid)" />

              {/* Campus Greenery Zones */}
              <ellipse cx="52" cy="64" rx="22" ry="11" fill="#1B4332" opacity="0.55" />
              <rect x="8" y="15" width="84" height="68" rx="4" fill="none" stroke="#475569" strokeWidth="0.4" />

              {/* Campus Arterial Roads */}
              <path d="M 10 86 L 90 86" stroke="#475569" strokeWidth="2.2" />
              <path d="M 52 86 L 52 38" stroke="#475569" strokeWidth="1.6" />
              <path d="M 28 50 L 74 50" stroke="#475569" strokeWidth="1.2" />

              {/* Geodetic Buffer Rings Around Building B */}
              <circle cx="52" cy="46" r="14" fill="#9A3B2A" fillOpacity="0.12" stroke="#EA580C" strokeWidth="0.28" strokeDasharray="1.2 0.8" />
              <circle cx="52" cy="46" r="24" fill="none" stroke="#38BDF8" strokeWidth="0.2" strokeDasharray="1 1" />

              {/* Campus Approach Route from University Main Gate to Building B */}
              <path
                d="M 50 86 L 52 66 L 52 46"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="0.9"
                strokeDasharray="1.8 1.2"
              />

              {/* Building B Footprint Polygon (Cruciform Wing Plan!) */}
              <polygon
                points="46,42 58,42 58,44 62,44 62,48 58,48 58,50 46,50 46,48 42,48 42,44 46,44"
                fill="#9A3B2A"
                stroke="#FBBF24"
                strokeWidth="0.45"
              />
              <rect x="26" y="47" width="8" height="6" rx="0.8" fill="#334155" stroke="#64748B" strokeWidth="0.3" />
              <rect x="68" y="31" width="9" height="6" rx="0.8" fill="#334155" stroke="#64748B" strokeWidth="0.3" />
            </svg>

            {/* Interactive Landmark Pins */}
            {CAMPUS_GIS_LANDMARKS.map((lm) => {
              const isSelected = selectedLandmarkId === lm.id;
              return (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => setSelectedLandmarkId(lm.id)}
                  style={{ left: `${lm.x}%`, top: `${lm.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold shadow-lg transition-transform hover:scale-105 ${
                    lm.type === 'target'
                      ? 'bg-[#9A3B2A] border-amber-300 text-white ring-2 ring-amber-400/50'
                      : isSelected
                        ? 'bg-sky-700 border-sky-300 text-white'
                        : 'bg-slate-900/90 border-slate-600 text-slate-100'
                  }`}
                >
                  <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                  <span className="whitespace-nowrap">{lm.name}</span>
                </button>
              );
            })}

            {/* Bottom Floating GIS Campus Status Card */}
            <div
              dir="rtl"
              className="absolute bottom-4 right-4 z-20 max-w-md rounded-xl border border-slate-600 bg-slate-900/95 p-3.5 text-slate-100 shadow-2xl"
            >
              <p className="text-[11px] font-bold text-amber-300">
                النظام الجغرافي للحرم الجامعي · EPSG:32636 (UTM 36R)
              </p>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                {campusStatus
                  ? campusStatus.summaryAr
                  : 'المسار المرجعي من البوابة الرئيسية لجامعة قناة السويس إلى مدخل كلية الآداب (مبنى ب) ممثل بوضوح على شبكة UTM الجغرافية.'}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackTo3D}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9A3B2A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#823022]"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>فتح المبنى 3D من الداخل</span>
                </button>
                {onOpen2DMap && (
                  <button
                    type="button"
                    onClick={onOpen2DMap}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    <MapIcon className="w-3.5 h-3.5 text-amber-300" />
                    <span>المسقط المعماري 2D</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Campus Details Card (when Google Maps API key is active) */}
      {(placeInfo || mapError) && hasValidKey && (
        <div className="absolute bottom-24 right-4 z-20 max-w-sm rounded-xl border border-stone-300 bg-[#FAF8F4]/95 p-4 shadow-md text-right">
          {placeInfo ? (
            <>
              <p className="text-xs font-medium text-[#9A3B2A]">الموقع المعتمد على القمر الصناعي</p>
              <h3 className="mt-0.5 font-display text-sm font-bold text-stone-900">
                {placeInfo.displayName}
              </h3>
              <p className="mt-1 text-xs text-stone-600">{placeInfo.formattedAddress}</p>
              {campusStatus && (
                <p className="mt-1.5 text-[11px] font-medium text-blue-800">{campusStatus.summaryAr}</p>
              )}
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onBackTo3D}
                  className="rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#F5F3EE] hover:bg-stone-800 transition-colors whitespace-nowrap"
                >
                  دخول المبنى 3D
                </button>
                {placeInfo.googleMapsURI && (
                  <a
                    href={placeInfo.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3B2A] hover:underline whitespace-nowrap"
                  >
                    <span>اتجاهات الوصول</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-stone-700">{mapError}</p>
          )}
        </div>
      )}
    </div>
  );
}
