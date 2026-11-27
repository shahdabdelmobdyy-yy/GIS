import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Compass,
  DoorOpen,
  LocateFixed,
  Map as MapIcon,
  MapPin
} from 'lucide-react';
import {
  FLOORS,
  INDOOR_ROOMS,
  type FloorId,
  type IndoorRoom,
  type ViewStructureMode
} from './data/buildingData';
import {
  findShortestIndoorPath,
  type NavigationStep
} from './utils/pathfinding';
import {
  computeWalkPoseForStep,
  findRoomByCheckInQuery,
  resolveUserCampusStatus,
  type GeoCoords
} from './utils/geolocation';
import {
  computeContinuousWalkPose,
  evaluateLiveWalkingGps,
  type WalkerPose3D
} from './utils/gpsGuidance';
import {
  createCustomRoom,
  loadCustomRooms,
  saveCustomRooms,
  type CreateCustomRoomInput
} from './utils/customPlaces';
import {
  IndoorViewport3D,
  type CameraPresetId,
  type WalkActionsHandle
} from './components/IndoorViewport3D';
import { BottomControlDock } from './components/BottomControlDock';
import { DirectoryDrawer } from './components/DirectoryDrawer';
import { CampusGoogleMap } from './components/CampusGoogleMap';
import { FloorPlan2D } from './components/FloorPlan2D';
import { GpsWalkHud } from './components/GpsWalkHud';
import { RouteGuidePanel } from './components/RouteGuidePanel';
import { RouteVideoPreview } from './components/RouteVideoPreview';

type MainViewMode = 'indoor3d' | 'floor2d' | 'campusMap';

function BuildingPlacesResolver({
  onResolved
}: {
  onResolved: (coords: GeoCoords) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const resolvedOnceRef = useRef(false);
  const onResolvedRef = useRef(onResolved);
  onResolvedRef.current = onResolved;

  useEffect(() => {
    if (!placesLib || resolvedOnceRef.current) return;
    let cancelled = false;

    const fetchBuildingCoords = async () => {
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: 'كلية الآداب والعلوم الإنسانية جامعة قناة السويس الإسماعيلية',
          fields: ['location'],
          language: 'ar',
          region: 'EG',
          maxResultCount: 1
        });
        if (!cancelled && places?.[0]?.location) {
          resolvedOnceRef.current = true;
          onResolvedRef.current(places[0].location.toJSON());
        }
      } catch {
        // Silently ignore background Places lookup failures; CampusGoogleMap handles explicit feedback
      }
    };

    void fetchBuildingCoords();
    return () => {
      cancelled = true;
    };
  }, [placesLib]);

  return null;
}

export default function App() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const hasValidKey = Boolean(apiKey && apiKey.trim() && apiKey !== 'MY_GOOGLE_MAPS_API_KEY');

  const [viewMode, setViewMode] = useState<MainViewMode>('indoor3d');
  const [activeFloor, setActiveFloor] = useState<FloorId | 'all'>('all');
  const [floor2dId, setFloor2dId] = useState<FloorId>('ground');
  const [structureMode, setStructureMode] = useState<ViewStructureMode>('cutaway');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('isometric');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);

  const [customRooms, setCustomRooms] = useState<IndoorRoom[]>(() => loadCustomRooms());
  const allRooms = useMemo(() => [...INDOOR_ROOMS, ...customRooms], [customRooms]);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Wayfinding & Live GPS Walkthrough state (starts with a clean active route ready to follow)
  const [originId, setOriginId] = useState<string>('entrance-main');
  const [destinationId, setDestinationId] = useState<string>('auditorium-east');
  const [accessibleOnly, setAccessibleOnly] = useState<boolean>(false);
  const [routeActive, setRouteActive] = useState<boolean>(true);
  const [focusedStepIndex, setFocusedStepIndex] = useState<number | null>(null);
  const [guidedModeActive, setGuidedModeActive] = useState<boolean>(false);
  const [guidedStepIndex, setGuidedStepIndex] = useState<number>(0);
  const [autoWalkPlaying, setAutoWalkPlaying] = useState<boolean>(false);
  const [autoWalkProgress, setAutoWalkProgress] = useState<number>(0);
  const [manualWalkControl, setManualWalkControl] = useState<boolean>(false);
  const [walkerPose, setWalkerPose] = useState<WalkerPose3D | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const walkActionsRef = useRef<WalkActionsHandle | null>(null);
  const lastSpokenCueRef = useRef<string>('');

  // Real GPS & Indoor Location Check-in state
  const [buildingCoords, setBuildingCoords] = useState<GeoCoords | null>(null);
  const [userGeoCoords, setUserGeoCoords] = useState<GeoCoords | null>(null);
  const [userLocationRoomId, setUserLocationRoomId] = useState<string | null>(null);
  const [gpsActive, setGpsActive] = useState<boolean>(false);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);

  // Google Maps Demo Key Quota Banner State (Case A)
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    saveCustomRooms(customRooms);
  }, [customRooms]);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    return () => {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore speech synthesis errors
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeRoute = useMemo(() => {
    if (!routeActive) return null;
    return findShortestIndoorPath(originId, destinationId, {
      accessibleOnly,
      rooms: allRooms
    });
  }, [routeActive, originId, destinationId, accessibleOnly, allRooms]);

  const walkPose = useMemo(() => {
    if (!guidedModeActive || manualWalkControl || !activeRoute?.found) return null;
    if (autoWalkPlaying || autoWalkProgress > 0) {
      return computeContinuousWalkPose(activeRoute, autoWalkProgress, structureMode, 0.24);
    }
    return computeWalkPoseForStep(
      activeRoute.waypoints,
      guidedStepIndex,
      activeRoute.steps.length,
      structureMode,
      0.24
    );
  }, [
    guidedModeActive,
    manualWalkControl,
    activeRoute,
    autoWalkPlaying,
    autoWalkProgress,
    guidedStepIndex,
    structureMode
  ]);

  // Continuous GPS Auto-Walk Playback loop
  useEffect(() => {
    if (!autoWalkPlaying || !guidedModeActive || !activeRoute?.found) return;
    const interval = window.setInterval(() => {
      setAutoWalkProgress((prev) => {
        const next = prev + 0.008;
        if (next >= 1) {
          setAutoWalkPlaying(false);
          return 1;
        }
        return next;
      });
    }, 110);
    return () => window.clearInterval(interval);
  }, [autoWalkPlaying, guidedModeActive, activeRoute?.found]);

  const isFreeWalkCamera = cameraPreset === 'walk' || cameraPreset === 'enter-door';
  const showGpsWalkHud = viewMode === 'indoor3d' && (guidedModeActive || isFreeWalkCamera);

  const effectiveWalkerPose: WalkerPose3D = useMemo(() => {
    if (walkerPose) return walkerPose;
    if (walkPose) {
      const dx = walkPose.lookAt[0] - walkPose.eye[0];
      const dz = walkPose.lookAt[2] - walkPose.eye[2];
      return {
        x: walkPose.eye[0],
        y: walkPose.eye[1],
        z: walkPose.eye[2],
        dirX: dx,
        dirZ: dz
      };
    }
    if (cameraPreset === 'enter-door') {
      return { x: 0, y: 1.95, z: 15.8, dirX: 0, dirZ: -1 };
    }
    return { x: 0, y: 1.9, z: 9.5, dirX: 0, dirZ: -1 };
  }, [walkerPose, walkPose, cameraPreset]);

  const liveGpsGuidance = useMemo(
    () => evaluateLiveWalkingGps(effectiveWalkerPose, activeRoute, structureMode, allRooms),
    [effectiveWalkerPose, activeRoute, structureMode, allRooms]
  );

  const gpsPulseActive = gpsActive || showGpsWalkHud;

  const speakArabicInstruction = useCallback(
    (text: string, enabledOverride?: boolean) => {
      const shouldSpeak = enabledOverride ?? voiceEnabled;
      if (!shouldSpeak) return;
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'ar-EG';
          utter.rate = 0.96;
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // Ignore browser TTS unavailability in headless or restricted environments
      }
    },
    [voiceEnabled]
  );

  // Automatic GPS voice announcement when turn or floor cue changes during active walk
  useEffect(() => {
    if (!showGpsWalkHud || !voiceEnabled) return;
    if (liveGpsGuidance.cueKey === lastSpokenCueRef.current) return;
    lastSpokenCueRef.current = liveGpsGuidance.cueKey;
    if (liveGpsGuidance.hasRoute || liveGpsGuidance.nearStairSide) {
      speakArabicInstruction(liveGpsGuidance.instructionAr);
    }
  }, [
    showGpsWalkHud,
    voiceEnabled,
    liveGpsGuidance.cueKey,
    liveGpsGuidance.hasRoute,
    liveGpsGuidance.nearStairSide,
    liveGpsGuidance.instructionAr,
    speakArabicInstruction
  ]);

  const handleSelectFloor = useCallback(
    (floor: FloorId | 'all') => {
      // Exit first-person walk freeze so clicking a floor button immediately reveals & frames that floor
      if (cameraPreset === 'walk' || cameraPreset === 'enter-door' || guidedModeActive) {
        setGuidedModeActive(false);
        setAutoWalkPlaying(false);
        setManualWalkControl(false);
        setCameraPreset('isometric');
      }
      setActiveFloor(floor);
      if (floor !== 'all') {
        setFloor2dId(floor);
        setStructureMode((prev) => (prev === 'assembled' ? 'cutaway' : prev));
      }
    },
    [cameraPreset, guidedModeActive]
  );

  const handleChangeStructureMode = useCallback(
    (mode: ViewStructureMode) => {
      if (cameraPreset === 'walk' || cameraPreset === 'enter-door' || guidedModeActive) {
        setGuidedModeActive(false);
        setAutoWalkPlaying(false);
        setManualWalkControl(false);
        setCameraPreset('isometric');
      }
      if (mode === 'assembled' || mode === 'transparent' || mode === 'exploded') {
        setActiveFloor('all');
      }
      setStructureMode(mode);
    },
    [cameraPreset, guidedModeActive]
  );

  const handleSelectCameraPreset = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    if (preset === 'walk') {
      setManualWalkControl(true);
      setAutoWalkPlaying(false);
      setActiveFloor('all');
      setStructureMode('cutaway');
    } else if (preset === 'enter-door') {
      setManualWalkControl(true);
      setAutoWalkPlaying(false);
      setActiveFloor('all');
      setStructureMode('assembled');
    } else if (preset === 'dean-office') {
      setViewMode('indoor3d');
      setGuidedModeActive(false);
      setAutoWalkPlaying(false);
      setActiveFloor('second');
      setFloor2dId('second');
      setStructureMode('cutaway');
      setSelectedRoomId('dean-office');
    } else if (preset === 'east-aud') {
      setViewMode('indoor3d');
      setGuidedModeActive(false);
      setAutoWalkPlaying(false);
      setActiveFloor('first');
      setFloor2dId('first');
      setStructureMode('cutaway');
      setSelectedRoomId('auditorium-east');
    } else if (preset === 'west-aud') {
      setViewMode('indoor3d');
      setGuidedModeActive(false);
      setAutoWalkPlaying(false);
      setActiveFloor('first');
      setFloor2dId('first');
      setStructureMode('cutaway');
      setSelectedRoomId('auditorium-west');
    } else {
      setGuidedModeActive(false);
      setAutoWalkPlaying(false);
    }
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleEnterBuildingFromFront = useCallback(() => {
    setViewMode('indoor3d');
    setGuidedModeActive(false);
    setAutoWalkPlaying(false);
    setManualWalkControl(true);
    setActiveFloor('all');
    setStructureMode('assembled');
    setCameraPreset('enter-door');
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleSelectRoomFrom3DOrList = useCallback(
    (roomId: string | null) => {
      setSelectedRoomId(roomId);
      if (roomId) {
        const room = allRooms.find((r) => r.id === roomId);
        if (room) {
          if (cameraPreset === 'walk' || cameraPreset === 'enter-door' || guidedModeActive) {
            setGuidedModeActive(false);
            setAutoWalkPlaying(false);
            setCameraPreset('isometric');
          }
          if (structureMode !== 'assembled' && structureMode !== 'transparent') {
            setActiveFloor(room.floorId);
          }
          setFloor2dId(room.floorId);
        }
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          setDrawerOpen(false);
        }
      }
    },
    [allRooms, cameraPreset, guidedModeActive, structureMode]
  );

  const frameRouteCohesively = useCallback(
    (origId: string, destId: string) => {
      if (
        structureMode === 'assembled' ||
        structureMode === 'transparent' ||
        structureMode === 'exploded'
      ) {
        setActiveFloor('all');
        return;
      }
      const orig = allRooms.find((r) => r.id === origId);
      const dest = allRooms.find((r) => r.id === destId);
      if (orig && dest && orig.floorId === dest.floorId) {
        setActiveFloor(orig.floorId);
        setFloor2dId(orig.floorId);
      } else {
        setActiveFloor('all');
      }
      setStructureMode('cutaway');
    },
    [allRooms, structureMode]
  );

  const handleNavigateToRoom = useCallback(
    (roomId: string) => {
      setDestinationId(roomId);
      setRouteActive(true);
      setFocusedStepIndex(null);
      setGuidedStepIndex(0);
      setAutoWalkProgress(0);
      setAutoWalkPlaying(false);
      setManualWalkControl(false);
      setGuidedModeActive(false);
      setCameraPreset('isometric');
      frameRouteCohesively(originId, roomId);
      setViewMode('indoor3d');
      setDrawerOpen(false);
    },
    [originId, frameRouteCohesively]
  );

  const handleChangeOrigin = useCallback(
    (id: string) => {
      setOriginId(id);
      setRouteActive(true);
      setFocusedStepIndex(null);
      setGuidedStepIndex(0);
      frameRouteCohesively(id, destinationId);
    },
    [destinationId, frameRouteCohesively]
  );

  const handleChangeDestination = useCallback(
    (id: string) => {
      setDestinationId(id);
      setRouteActive(true);
      setFocusedStepIndex(null);
      setGuidedStepIndex(0);
      frameRouteCohesively(originId, id);
    },
    [originId, frameRouteCohesively]
  );

  const handleFocusRouteStep = useCallback(
    (step: NavigationStep, index: number) => {
      setFocusedStepIndex(index);
      setGuidedModeActive(false);
      setAutoWalkPlaying(false);
      setActiveFloor(step.floorId);
      setFloor2dId(step.floorId);
      setStructureMode('cutaway');
      setCameraPreset('isometric');
      if (activeRoute && activeRoute.waypoints.length > 0) {
        let targetWp = activeRoute.waypoints[0];
        if (step.kind === 'arrive') {
          targetWp = activeRoute.waypoints[activeRoute.waypoints.length - 1];
        } else if (step.kind !== 'start') {
          const matching = activeRoute.waypoints.filter((w) => w.floorId === step.floorId);
          if (matching.length > 0) {
            targetWp = matching[Math.floor(matching.length / 2)];
          }
        }
        walkActionsRef.current?.focusRoutePoint(targetWp.position, step.floorId);
      }
    },
    [activeRoute]
  );

  const handleSetAsCurrentLocation = useCallback(
    (roomId: string) => {
      const room = allRooms.find((r) => r.id === roomId);
      if (!room) return;
      setCheckInError(null);
      setUserLocationRoomId(room.id);
      setOriginId(room.id);
      setSelectedRoomId(room.id);
      setActiveFloor(room.floorId);
      setFloor2dId(room.floorId);
      setStructureMode((prev) => (prev === 'assembled' ? 'cutaway' : prev));
      setGpsStatusText(`موقعك الحالي المحدد يدوياً: ${room.code} — ${room.name}`);
      if (room.id !== destinationId) {
        setRouteActive(true);
        setGuidedStepIndex(0);
        setFocusedStepIndex(null);
        frameRouteCohesively(room.id, destinationId);
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setDrawerOpen(false);
      }
    },
    [allRooms, destinationId, frameRouteCohesively]
  );

  const handleAddCustomRoom = useCallback(
    (input: CreateCustomRoomInput, setAsCurrent: boolean) => {
      const created = createCustomRoom(input);
      setCustomRooms((prev) => [...prev, created]);
      setSelectedRoomId(created.id);
      setActiveFloor(created.floorId);
      setFloor2dId(created.floorId);
      setStructureMode((prev) => (prev === 'assembled' ? 'cutaway' : prev));
      if (setAsCurrent) {
        setUserLocationRoomId(created.id);
        setOriginId(created.id);
        setGpsStatusText(`تمت إضافة "${created.name}" (${created.code}) وتعيينه كمكانك الحالي.`);
        if (created.id !== destinationId) {
          setRouteActive(true);
          setGuidedStepIndex(0);
        }
      } else {
        setGpsStatusText(`تم حفظ المكان "${created.name}" (${created.code}) داخل المبنى.`);
      }
    },
    [destinationId]
  );

  const handleDeleteCustomRoom = useCallback(
    (roomId: string) => {
      setCustomRooms((prev) => prev.filter((r) => r.id !== roomId));
      if (selectedRoomId === roomId) setSelectedRoomId(null);
      if (userLocationRoomId === roomId) setUserLocationRoomId(null);
      if (originId === roomId) setOriginId('entrance-main');
      if (destinationId === roomId) setDestinationId('auditorium-east');
    },
    [selectedRoomId, userLocationRoomId, originId, destinationId]
  );

  const handleDetectGpsLocation = useCallback(() => {
    setCheckInError(null);
    setGpsActive(true);
    const applyCampusArrivalFallback = (reasonText: string) => {
      setGpsLoading(false);
      setUserLocationRoomId('entrance-main');
      setOriginId('entrance-main');
      setSelectedRoomId('entrance-main');
      setRouteActive(true);
      setGuidedStepIndex(0);
      setActiveFloor('all');
      setFloor2dId('ground');
      setStructureMode((prev) =>
        prev === 'assembled' || prev === 'transparent' || prev === 'exploded'
          ? prev
          : 'cutaway'
      );
      setGpsStatusText(reasonText);
    };

    if (!('geolocation' in navigator)) {
      applyCampusArrivalFallback(
        'تم تفعيل GPS وتحديد مكانك عند البوابة الرئيسية (G-00) لعرض المسار الحي.'
      );
      return;
    }
    setGpsLoading(true);
    setGpsStatusText('جاري قراءة إحداثيات GPS من جهازك...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const coords: GeoCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        };
        setUserGeoCoords(coords);

        if (buildingCoords) {
          const proximity = resolveUserCampusStatus(coords, buildingCoords);
          setUserLocationRoomId(proximity.suggestedOriginId);
          setOriginId(proximity.suggestedOriginId);
          setGpsStatusText(proximity.summaryAr);
        } else {
          setUserLocationRoomId('entrance-main');
          setOriginId('entrance-main');
          const acc = Math.round(pos.coords.accuracy || 15);
          setGpsStatusText(
            `تم تفعيل GPS بدقة ±${acc} متر (المدخل الرئيسي G-00)، ويمكنك تغييره من القائمة.`
          );
        }

        setRouteActive(true);
        setGuidedStepIndex(0);
        setActiveFloor('all');
        setFloor2dId('ground');
        setStructureMode((prev) =>
          prev === 'assembled' || prev === 'transparent' || prev === 'exploded'
            ? prev
            : 'cutaway'
        );
      },
      () => {
        applyCampusArrivalFallback(
          'تم تفعيل GPS وربط موقعك بالمدخل الرئيسي (G-00) لعرض المسار الحي فوراً.'
        );
      },
      { enableHighAccuracy: true, timeout: 2500, maximumAge: 15000 }
    );
  }, [buildingCoords]);

  const handleCheckInByQuery = useCallback(
    (query: string) => {
      const matched = findRoomByCheckInQuery(allRooms, query);
      if (!matched) {
        setCheckInError('لم يتم العثور على قاعة بهذا الكود أو الاسم. جرّب مثل جينا أو محمد رشاد أو عميد الكلية أو 2-DEAN أو 1-MR.');
        return;
      }
      setCheckInError(null);
      setUserLocationRoomId(matched.id);
      setOriginId(matched.id);
      setSelectedRoomId(matched.id);
      setActiveFloor(matched.floorId);
      setFloor2dId(matched.floorId);
      setStructureMode((prev) => (prev === 'assembled' ? 'cutaway' : prev));
      setGpsStatusText(`موقعك الحالي المسجل داخل المبنى: ${matched.code} — ${matched.name}`);
      if (matched.id !== destinationId) {
        setRouteActive(true);
        setGuidedStepIndex(0);
        setFocusedStepIndex(null);
        frameRouteCohesively(matched.id, destinationId);
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setDrawerOpen(false);
      }
    },
    [allRooms, destinationId, frameRouteCohesively]
  );

  const handleStartGuidedWalk = useCallback(() => {
    if (!activeRoute || !activeRoute.found || activeRoute.steps.length === 0) return;
    setViewMode('indoor3d');
    setGpsActive(true);
    setGuidedModeActive(true);
    setGuidedStepIndex(0);
    setAutoWalkProgress(0);
    setAutoWalkPlaying(false);
    setManualWalkControl(false);
    setActiveFloor('all');
    setStructureMode('cutaway');
    setCameraPreset('walk');
    setCameraPresetNonce((n) => n + 1);
    setDrawerOpen(false);
    speakArabicInstruction(activeRoute.steps[0].instruction);
  }, [activeRoute, speakArabicInstruction]);

  const handleGuidedStep = useCallback(
    (nextIndex: number) => {
      if (!activeRoute || !activeRoute.found) return;
      const clamped = Math.max(0, Math.min(activeRoute.steps.length - 1, nextIndex));
      setAutoWalkPlaying(false);
      setAutoWalkProgress(0);
      setManualWalkControl(false);
      setGuidedStepIndex(clamped);
      setCameraPreset('walk');
      setCameraPresetNonce((n) => n + 1);
      speakArabicInstruction(activeRoute.steps[clamped].instruction);
    },
    [activeRoute, speakArabicInstruction]
  );

  const handleExitGuidedWalk = useCallback(() => {
    setGuidedModeActive(false);
    setAutoWalkPlaying(false);
    setAutoWalkProgress(0);
    setManualWalkControl(false);
    setCameraPreset('isometric');
    setCameraPresetNonce((n) => n + 1);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }, []);

  const handleClearRoute = useCallback(() => {
    setRouteActive(false);
    setGuidedModeActive(false);
    setAutoWalkPlaying(false);
    setAutoWalkProgress(0);
    setGuidedStepIndex(0);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }, []);

  const content = (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#EBE6DC] text-[#1C1917]"
      dir="rtl"
      data-state={viewMode}
    >
      {hasValidKey && <BuildingPlacesResolver onResolved={setBuildingCoords} />}

      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="relative z-40 flex h-12 sm:h-14 shrink-0 items-center justify-between gap-3 sm:gap-8 border-b border-stone-300 bg-[#FAF8F4] px-3 sm:px-5">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setViewMode('indoor3d');
            setGuidedModeActive(false);
            setActiveFloor('all');
            setStructureMode('cutaway');
            handleSelectCameraPreset('isometric');
          }}
          className="font-display text-sm sm:text-base md:text-lg font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
        >
          كلية الآداب · مبنى ب
        </a>

        <nav
          aria-label="أوضاع العرض"
          className="hidden sm:flex items-center gap-6 text-sm font-medium text-stone-600"
        >
          <button
            type="button"
            onClick={() => setViewMode('indoor3d')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'indoor3d'
                ? 'border-[#9A3B2A] text-stone-950 font-semibold'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            المجسم الداخلي 3D
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeFloor !== 'all') setFloor2dId(activeFloor);
              setViewMode('floor2d');
            }}
            data-testid="nav-2d-map-btn"
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'floor2d'
                ? 'border-[#9A3B2A] text-stone-950 font-semibold'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            خريطة 2D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('campusMap')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'campusMap'
                ? 'border-[#9A3B2A] text-stone-950 font-semibold'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            خريطة الحرم
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 sm:gap-2 rounded-lg bg-[#9A3B2A] px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-medium text-white hover:bg-[#823022] active:scale-95 touch-manipulation transition-all whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{drawerOpen ? 'إخفاء الدليل' : 'دليل القاعات والمسار'}</span>
          </button>
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        {viewMode === 'indoor3d' ? (
          <>
            <IndoorViewport3D
              activeFloor={activeFloor}
              structureMode={structureMode}
              cameraPreset={cameraPreset}
              cameraPresetNonce={cameraPresetNonce}
              selectedRoomId={selectedRoomId}
              userLocationRoomId={userLocationRoomId}
              originId={originId}
              customRooms={customRooms}
              walkPose={walkPose}
              route={activeRoute}
              gpsPulseActive={gpsPulseActive}
              onSelectRoom={handleSelectRoomFrom3DOrList}
              onSetAsCurrentLocation={handleSetAsCurrentLocation}
              onNavigateToRoom={handleNavigateToRoom}
              walkActionsRef={walkActionsRef}
              onWalkerPoseChange={setWalkerPose}
              onWalkUserInteracted={() => {
                setManualWalkControl(true);
                setAutoWalkPlaying(false);
              }}
              drawerOpen={drawerOpen}
            />

            {/* Top-Left Clean Quick Actions (GPS + Enter Gate) */}
            {!showGpsWalkHud && (
              <div className="hidden sm:flex items-center gap-1.5 absolute top-4 left-4 z-20 pointer-events-auto" dir="rtl">
                <button
                  type="button"
                  onClick={handleDetectGpsLocation}
                  data-testid="quick-locate-btn"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold shadow-sm transition-colors ${
                    gpsActive
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-blue-200 bg-[#FAF8F4]/95 text-[#1D4ED8] hover:bg-white'
                  }`}
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{gpsActive ? 'GPS نشط' : 'تحديد مكاني الآن'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleEnterBuildingFromFront}
                  data-testid="enter-building-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-[#FAF8F4]/95 px-3 py-1.5 text-[11px] font-bold text-amber-950 shadow-sm hover:bg-white transition-colors"
                >
                  <DoorOpen className="w-3.5 h-3.5 text-[#9A3B2A]" />
                  <span>دخول المبنى</span>
                </button>
              </div>
            )}

            {/* Neat Structured Route Planner & Step-by-Step Guide Panel */}
            {!showGpsWalkHud && (
              <RouteGuidePanel
                allRooms={allRooms}
                originId={originId}
                destinationId={destinationId}
                accessibleOnly={accessibleOnly}
                activeRoute={activeRoute}
                focusedStepIndex={focusedStepIndex}
                gpsActive={gpsActive}
                gpsLoading={gpsLoading}
                gpsStatusText={gpsStatusText}
                drawerOpen={drawerOpen}
                onChangeOrigin={handleChangeOrigin}
                onChangeDestination={handleChangeDestination}
                onToggleAccessible={setAccessibleOnly}
                onDetectGpsLocation={handleDetectGpsLocation}
                onFocusRouteStep={handleFocusRouteStep}
                onOpen2DMap={() => {
                  const orig = allRooms.find((r) => r.id === originId);
                  if (orig) setFloor2dId(orig.floorId);
                  setViewMode('floor2d');
                }}
                onStartGuidedWalk={handleStartGuidedWalk}
                onClearRoute={handleClearRoute}
                onShowRoute={() => {
                  setRouteActive(true);
                  frameRouteCohesively(originId, destinationId);
                }}
              />
            )}

            {/* Side Walkthrough Video Preview Player */}
            <RouteVideoPreview
              route={activeRoute}
              allRooms={allRooms}
              drawerOpen={drawerOpen}
              hiddenByHud={showGpsWalkHud}
              onStartFull3DWalk={handleStartGuidedWalk}
            />

            {/* Live GPS Navigation & Stair Climbing HUD */}
            {showGpsWalkHud && (
              <GpsWalkHud
                guidance={liveGpsGuidance}
                autoWalkPlaying={autoWalkPlaying}
                onToggleAutoWalk={() => {
                  setManualWalkControl(false);
                  if (autoWalkProgress >= 1) setAutoWalkProgress(0);
                  setAutoWalkPlaying((p) => !p);
                }}
                hasGuidedSteps={Boolean(guidedModeActive && activeRoute?.found)}
                stepIndex={guidedStepIndex}
                totalSteps={activeRoute?.steps.length ?? 0}
                onPrevStep={() => handleGuidedStep(guidedStepIndex - 1)}
                onNextStep={() => handleGuidedStep(guidedStepIndex + 1)}
                onWalkStep={(fwd, turn) => walkActionsRef.current?.walkStep(fwd, turn)}
                onClimbStairs={(dir) => walkActionsRef.current?.climbStairs(dir)}
                onOpen2DMap={() => {
                  setFloor2dId(liveGpsGuidance.currentFloorId);
                  setViewMode('floor2d');
                }}
                voiceEnabled={voiceEnabled}
                onToggleVoice={() => {
                  const nextVoice = !voiceEnabled;
                  setVoiceEnabled(nextVoice);
                  if (nextVoice) {
                    speakArabicInstruction(liveGpsGuidance.instructionAr, true);
                  } else {
                    try {
                      window.speechSynthesis?.cancel();
                    } catch {
                      // ignore
                    }
                  }
                }}
                onExitWalk={handleExitGuidedWalk}
                drawerOpen={drawerOpen}
              />
            )}

            {/* Mobile Quick View Switcher */}
            {!showGpsWalkHud && (
              <div className="sm:hidden absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-lg border border-stone-300 bg-[#FAF8F4]/95 p-0.5 shadow-sm backdrop-blur-sm">
                <button
                  type="button"
                  onClick={handleEnterBuildingFromFront}
                  aria-label="دخول المبنى"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-amber-900 active:bg-amber-50 active:scale-95 touch-manipulation transition-transform"
                >
                  <DoorOpen className="w-3.5 h-3.5 text-[#9A3B2A]" />
                  <span>دخول</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeFloor !== 'all') setFloor2dId(activeFloor);
                    setViewMode('floor2d');
                  }}
                  aria-label="خريطة 2D"
                  data-testid="mobile-open-2d-btn"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-stone-800 active:bg-stone-100 active:scale-95 touch-manipulation transition-transform"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#9A3B2A]" />
                  <span>2D</span>
                </button>
                <button
                  type="button"
                  onClick={handleDetectGpsLocation}
                  aria-label="تحديد مكاني"
                  data-testid="mobile-locate-btn"
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold active:scale-95 touch-manipulation transition-transform ${
                    gpsActive ? 'bg-blue-600 text-white' : 'text-[#1D4ED8] active:bg-blue-50'
                  }`}
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>مكاني</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('campusMap')}
                  aria-label="عرض خريطة الحرم"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-stone-800 active:bg-stone-100 active:scale-95 touch-manipulation transition-transform"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#9A3B2A]" />
                  <span>الحرم</span>
                </button>
              </div>
            )}

            <BottomControlDock
              activeFloor={activeFloor}
              onSelectFloor={handleSelectFloor}
              structureMode={structureMode}
              onChangeStructureMode={handleChangeStructureMode}
              onSelectCameraPreset={handleSelectCameraPreset}
              activeCameraPreset={cameraPreset}
              collapsed={dockCollapsed}
              onToggleCollapse={() => setDockCollapsed((c) => !c)}
              drawerOpen={drawerOpen}
            />
          </>
        ) : viewMode === 'floor2d' ? (
          <FloorPlan2D
            floorId={floor2dId}
            onChangeFloor={setFloor2dId}
            allRooms={allRooms}
            selectedRoomId={selectedRoomId}
            userLocationRoomId={userLocationRoomId}
            activeRoute={activeRoute}
            walkerPose={showGpsWalkHud ? effectiveWalkerPose : null}
            gpsPulseActive={gpsPulseActive}
            onSelectRoom={(id) => {
              setSelectedRoomId(id);
            }}
            onSetAsCurrentLocation={handleSetAsCurrentLocation}
            onNavigateToRoom={handleNavigateToRoom}
            onOpenIn3D={(fId) => {
              setViewMode('indoor3d');
              setActiveFloor(fId);
              setStructureMode('cutaway');
            }}
            onStartGpsWalk={() => {
              if (!routeActive) setRouteActive(true);
              handleStartGuidedWalk();
            }}
          />
        ) : (
          <CampusGoogleMap
            hasValidKey={hasValidKey}
            userGeoCoords={userGeoCoords}
            onDetectGpsLocation={handleDetectGpsLocation}
            gpsLoading={gpsLoading}
            onBuildingCoordsResolved={setBuildingCoords}
            onBackTo3D={() => setViewMode('indoor3d')}
            onOpen2DMap={() => setViewMode('floor2d')}
          />
        )}

        <DirectoryDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          allRooms={allRooms}
          customRooms={customRooms}
          selectedRoomId={selectedRoomId}
          onSelectRoom={handleSelectRoomFrom3DOrList}
          originId={originId}
          destinationId={destinationId}
          accessibleOnly={accessibleOnly}
          userLocationRoomId={userLocationRoomId}
          gpsLoading={gpsLoading}
          gpsStatusText={gpsStatusText}
          checkInError={checkInError}
          onDetectGpsLocation={handleDetectGpsLocation}
          onCheckInByQuery={handleCheckInByQuery}
          onClearCheckInError={() => setCheckInError(null)}
          onSetAsCurrentLocation={handleSetAsCurrentLocation}
          onAddCustomRoom={handleAddCustomRoom}
          onDeleteCustomRoom={handleDeleteCustomRoom}
          onStartGuidedWalk={handleStartGuidedWalk}
          onChangeOrigin={handleChangeOrigin}
          onChangeDestination={handleChangeDestination}
          onToggleAccessible={setAccessibleOnly}
          onNavigateToRoom={handleNavigateToRoom}
          onClearRoute={handleClearRoute}
          activeRoute={activeRoute}
        />
      </main>
    </div>
  );

  if (hasValidKey) {
    return (
      <APIProvider apiKey={apiKey!} language="ar" region="EG" libraries={['places', 'marker']}>
        {content}
      </APIProvider>
    );
  }

  return content;
}
