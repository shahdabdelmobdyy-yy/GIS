import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FLOORS,
  INDOOR_ROOMS,
  type FloorId,
  type IndoorRoom,
  type ViewStructureMode
} from '../data/buildingData';
import { buildBuildingBModel, type BuildingModelHandle } from '../three/buildingBuilder';
import { createArchitecturalShaderUniforms } from '../three/shaderEnhancer';
import { createArchitecturalTextures } from '../three/textures';
import {
  buildArchitecturalPathPoints,
  findShortestIndoorPath,
  getFloorExplosionOffset,
  type IndoorRouteResult
} from '../utils/pathfinding';
import type { WalkCameraPose } from '../utils/geolocation';
import { resolveFloorFromY, type WalkerPose3D } from '../utils/gpsGuidance';
import { RoomInfoCard } from './RoomInfoCard';

export type CameraPresetId =
  | 'isometric'
  | 'front'
  | 'top'
  | 'east-aud'
  | 'west-aud'
  | 'walk'
  | 'enter-door'
  | 'dean-office';

export interface WalkActionsHandle {
  walkStep: (forwardMeters: number, turnRadians: number) => void;
  climbStairs: (direction: 'up' | 'down') => void;
  enterWalkAtFloor: (floorId: FloorId) => void;
  focusRoutePoint: (position: [number, number, number], floorId: FloorId) => void;
}

interface IndoorViewport3DProps {
  activeFloor: FloorId | 'all';
  structureMode: ViewStructureMode;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  selectedRoomId: string | null;
  userLocationRoomId: string | null;
  originId: string;
  customRooms: IndoorRoom[];
  walkPose: WalkCameraPose | null;
  route: IndoorRouteResult | null;
  gpsPulseActive?: boolean;
  onSelectRoom: (roomId: string | null) => void;
  onSetAsCurrentLocation: (roomId: string) => void;
  onNavigateToRoom: (roomId: string) => void;
  walkActionsRef?: React.MutableRefObject<WalkActionsHandle | null>;
  onWalkerPoseChange?: (pose: WalkerPose3D) => void;
  onWalkUserInteracted?: () => void;
  drawerOpen?: boolean;
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  isometric: { pos: [38, 28, 46], target: [0, 5.5, 0] },
  front: { pos: [0, 12, 56], target: [0, 6.5, 0] },
  top: { pos: [0, 62, 6], target: [0, 4, 0] },
  'east-aud': { pos: [36, 18, 24], target: [22, 4.5, 0] },
  'west-aud': { pos: [-36, 18, 24], target: [-22, 4.5, 0] },
  walk: { pos: [0, 1.9, 9.5], target: [0, 1.65, -2.5] },
  'enter-door': { pos: [0, 1.95, 15.8], target: [0, 1.65, 3.0] },
  'dean-office': { pos: [12.5, 16.5, 3.6], target: [5.4, 9.2, -7.8] }
};

// Reusable scratch math objects at module scope (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _vForward = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _proj = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function IndoorViewport3D({
  activeFloor,
  structureMode,
  cameraPreset,
  cameraPresetNonce,
  selectedRoomId,
  userLocationRoomId,
  originId,
  customRooms,
  walkPose,
  route,
  gpsPulseActive = false,
  onSelectRoom,
  onSetAsCurrentLocation,
  onNavigateToRoom,
  walkActionsRef,
  onWalkerPoseChange,
  onWalkUserInteracted,
  drawerOpen = false
}: IndoorViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const selectedLabelRef = useRef<HTMLDivElement | null>(null);
  const hoveredLabelRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Mutable state refs so WebGL scene mounts once and never tears down on React updates
  const propsRef = useRef({
    activeFloor,
    structureMode,
    cameraPreset,
    selectedRoomId,
    userLocationRoomId,
    customRooms,
    walkPose,
    route,
    gpsPulseActive,
    onSelectRoom,
    onWalkerPoseChange,
    onWalkUserInteracted
  });
  propsRef.current = {
    activeFloor,
    structureMode,
    cameraPreset,
    selectedRoomId,
    userLocationRoomId,
    customRooms,
    walkPose,
    route,
    gpsPulseActive,
    onSelectRoom,
    onWalkerPoseChange,
    onWalkUserInteracted
  };

  const sceneApiRef = useRef<{
    triggerCameraPreset: (preset: CameraPresetId) => void;
    syncPropsToScene: () => void;
    syncCustomRooms: (rooms: IndoorRoom[]) => void;
    rebuildRouteMesh: (route: IndoorRouteResult | null) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: isSoftwareGl,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const horizonColor = new THREE.Color(0xdce4ec);
    scene.background = horizonColor;
    scene.fog = new THREE.Fog(0xdce4ec, 90, 185);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x8b755e, 0.52);
    hemiLight.position.set(0, 45, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffefd2, 1.15);
    keyLight.position.set(34, 48, 38);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 140;
    keyLight.shadow.camera.left = -46;
    keyLight.shadow.camera.right = 46;
    keyLight.shadow.camera.top = 34;
    keyLight.shadow.camera.bottom = -34;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc7d2fe, 0.36);
    rimLight.position.set(-38, 26, -34);
    scene.add(rimLight);

    // Subtle warm architectural corridor PointLights anchored per floor (castShadow=false to keep 1-caster GPU budget)
    const corridorLightDefs: Array<{
      pos: [number, number, number];
      floorIndex: number;
      localY: number;
      color: number;
      distance: number;
      baseIntensity: number;
    }> = [
      { pos: [0, 3.25, 6.8], floorIndex: 0, localY: 3.25, color: 0xffe5b4, distance: 22, baseIntensity: 0.42 },
      { pos: [0, 3.25, -4.5], floorIndex: 0, localY: 3.25, color: 0xffebc2, distance: 22, baseIntensity: 0.36 },
      { pos: [12.0, 3.25, 2.2], floorIndex: 1, localY: 3.25, color: 0xffe6bd, distance: 24, baseIntensity: 0.4 },
      { pos: [-14.5, 3.25, 0], floorIndex: 1, localY: 3.25, color: 0xffe6bd, distance: 22, baseIntensity: 0.34 },
      { pos: [4.2, 3.25, -3.5], floorIndex: 2, localY: 3.25, color: 0xffe3b0, distance: 22, baseIntensity: 0.44 },
      { pos: [0, 3.25, 0], floorIndex: 3, localY: 3.25, color: 0xffebc2, distance: 21, baseIntensity: 0.36 }
    ];
    const corridorLights = corridorLightDefs.map((def) => {
      const floorElevation = FLOORS[def.floorIndex]?.elevationY ?? 0;
      const light = new THREE.PointLight(def.color, def.baseIntensity, def.distance, 1.55);
      light.position.set(def.pos[0], floorElevation + def.localY, def.pos[2]);
      scene.add(light);
      return {
        light,
        floorIndex: def.floorIndex,
        localY: def.localY,
        baseIntensity: def.baseIntensity
      };
    });

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.4, 260);
    camera.position.set(...CAMERA_PRESETS.isometric.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.isometric.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 12;
    controls.maxDistance = 105;
    controls.update();

    const textures = createArchitecturalTextures(renderer.capabilities.getMaxAnisotropy());
    const shaderUniforms = createArchitecturalShaderUniforms();
    const model: BuildingModelHandle = buildBuildingBModel(
      textures,
      isSoftwareGl,
      shaderUniforms,
      () => requestRender()
    );
    model.syncCustomPins(propsRef.current.customRooms);
    scene.add(model.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let cameraGoalPos: THREE.Vector3 | null = null;
    let cameraGoalTarget: THREE.Vector3 | null = null;
    const stairClimbQueue: Array<{ pos: THREE.Vector3; target: THREE.Vector3 }> = [];
    const lastEmittedPose: WalkerPose3D = { x: 999, y: 999, z: 999, dirX: 0, dirZ: -1 };
    let lastEmittedYawDeg = -999;

    function emitWalkerPoseIfChanged(force = false) {
      camera.getWorldDirection(_vForward);
      const len = Math.hypot(_vForward.x, _vForward.z);
      const dirX = len > 0.001 ? _vForward.x / len : 0;
      const dirZ = len > 0.001 ? _vForward.z / len : -1;

      const cb = propsRef.current.onWalkerPoseChange;
      if (!cb) return;
      const moved = Math.hypot(
        camera.position.x - lastEmittedPose.x,
        (camera.position.y - lastEmittedPose.y) * 2.0,
        camera.position.z - lastEmittedPose.z
      );
      const dotDir = dirX * lastEmittedPose.dirX + dirZ * lastEmittedPose.dirZ;
      if (force || moved > 0.22 || dotDir < 0.992) {
        lastEmittedPose.x = camera.position.x;
        lastEmittedPose.y = camera.position.y;
        lastEmittedPose.z = camera.position.z;
        lastEmittedPose.dirX = dirX;
        lastEmittedPose.dirZ = dirZ;
        cb({
          x: camera.position.x,
          y: camera.position.y,
          z: camera.position.z,
          dirX,
          dirZ
        });
      }
      void lastEmittedYawDeg;
    }

    const floorTargetY: Record<FloorId, number> = {
      ground: FLOORS[0].elevationY,
      first: FLOORS[1].elevationY,
      second: FLOORS[2].elevationY,
      third: FLOORS[3].elevationY
    };
    let activeRouteCurve: THREE.CurvePath<THREE.Vector3> | null = null;
    let routeOverlayGroup: THREE.Group | null = null;
    let routeCoreMat: THREE.MeshStandardMaterial | null = null;
    const routeDisposables: Array<{ dispose: () => void }> = [];
    let routeProgress = 0;
    let routePulsePhase = 0;
    let beaconPulse = 0;
    let hoveredRoomId: string | null = null;

    let rafId = 0;
    let timeoutId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        timeoutId = window.setTimeout(() => {
          if (!disposed) cb();
        }, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let pollCount = 0;
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED && pollCount++ < 12) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(() => {
            if (!disposed) cb();
          }, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    }

    function updateFloatingPinLabels() {
      const { selectedRoomId: selId } = propsRef.current;
      const allPins = model.getRoomPins();
      const updateBadge = (el: HTMLDivElement | null, roomId: string | null) => {
        if (!el) return;
        if (!roomId) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const pin = allPins.find((p) => p.room.id === roomId);
        if (!pin || !pin.group.parent?.visible || !pin.group.visible) {
          el.style.opacity = '0';
          return;
        }
        pin.headMesh.getWorldPosition(_proj);
        const isDoctorPortrait =
          pin.room.id === 'dr-adel-office' ||
          pin.room.id === 'dr-rashad-office' ||
          pin.room.id === 'dean-office';
        _proj.y += isDoctorPortrait ? 4.25 : 2.5;
        _proj.project(camera);
        if (_proj.z > 1) {
          el.style.opacity = '0';
          return;
        }
        const rawSx = ((_proj.x + 1) * 0.5) * container!.clientWidth;
        const sx = Math.max(140, Math.min(container!.clientWidth - 140, rawSx));
        const sy = Math.max(48, ((-_proj.y + 1) * 0.5) * container!.clientHeight);
        el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
        el.style.opacity = '1';
        const textNode = el.querySelector('[data-label-text]');
        if (textNode) {
          const charPrefix = pin.room.characterName ? `${pin.room.characterName} · ` : '';
          textNode.textContent = `${charPrefix}${pin.room.code} · ${pin.room.name}`;
        }
      };

      updateBadge(selectedLabelRef.current, selId);
      updateBadge(
        hoveredLabelRef.current,
        hoveredRoomId && hoveredRoomId !== selId ? hoveredRoomId : null
      );
    }

    function stepFrame(dt: number): boolean {
      let needsMore = false;

      if (cameraGoalPos && cameraGoalTarget) {
        if (isSoftwareGl) {
          controls.enabled = true;
          camera.position.copy(cameraGoalPos);
          controls.target.copy(cameraGoalTarget);
          cameraGoalPos = null;
          cameraGoalTarget = null;
          stairClimbQueue.length = 0;
        } else {
          controls.enabled = false;
          const factor = Math.min(1, 1 - Math.exp(-14 * dt));
          camera.position.lerp(cameraGoalPos, factor);
          controls.target.lerp(cameraGoalTarget, factor);
          if (
            camera.position.distanceTo(cameraGoalPos) < 0.22 &&
            controls.target.distanceTo(cameraGoalTarget) < 0.22
          ) {
            camera.position.copy(cameraGoalPos);
            controls.target.copy(cameraGoalTarget);
            if (stairClimbQueue.length > 0) {
              const nextLeg = stairClimbQueue.shift()!;
              cameraGoalPos = nextLeg.pos;
              cameraGoalTarget = nextLeg.target;
              needsMore = true;
            } else {
              cameraGoalPos = null;
              cameraGoalTarget = null;
              controls.enabled = true;
            }
          } else {
            needsMore = true;
          }
        }
      } else if (!controls.enabled) {
        controls.enabled = true;
      }

      for (const entry of model.floorEntries) {
        const goalY = floorTargetY[entry.floorId];
        if (isSoftwareGl) {
          entry.group.position.y = goalY;
        } else if (Math.abs(entry.group.position.y - goalY) > 0.01) {
          entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, goalY, 8, dt);
          needsMore = true;
        } else {
          entry.group.position.y = goalY;
        }
      }

      const { selectedRoomId: selId, route: activeRoute } = propsRef.current;
      for (const pin of model.getRoomPins()) {
        const isSelected = pin.room.id === selId;
        const isRouteEnd =
          activeRoute &&
          (pin.room.id === activeRoute.originId || pin.room.id === activeRoute.destinationId);
        const isHover = pin.room.id === hoveredRoomId;
        const targetScale = isSelected || isRouteEnd ? 1.24 : isHover ? 1.14 : 1.0;
        pin.headMesh.scale.setScalar(
          isSoftwareGl
            ? targetScale
            : THREE.MathUtils.lerp(pin.headMesh.scale.x, targetScale, Math.min(1, dt * 10))
        );
        pin.ringMesh.visible = isSelected || Boolean(isRouteEnd) || isHover;
      }

      if (activeRouteCurve) {
        const gpsActive = propsRef.current.gpsPulseActive;
        if (routeCoreMat) {
          if (gpsActive) {
            routePulsePhase = (routePulsePhase + dt * 0.85) % 1;
            const breath = 0.5 + 0.5 * Math.sin(routePulsePhase * Math.PI * 2);
            routeCoreMat.emissiveIntensity = 0.35 + breath * 0.55;
          } else {
            routeCoreMat.emissiveIntensity = 0.35;
          }
        }
        if (model.routePulseMesh.visible) {
          model.routePulseMesh.scale.setScalar(gpsActive ? 0.55 : 0);
          if (gpsActive) {
            routeProgress = (routeProgress + dt * 0.22) % 1;
            activeRouteCurve.getPointAt(routeProgress, _v1);
            model.routePulseMesh.position.copy(_v1);
          }
        }
        if (gpsActive && !isSoftwareGl) {
          needsMore = true;
        }
      }

      if (model.userBeaconGroup.visible) {
        beaconPulse = (beaconPulse + dt * 1.15) % 1;
        const ringScale = 0.95 + beaconPulse * 0.65;
        model.userBeaconRing.scale.set(ringScale, ringScale, 1);
        const haloMat = model.userBeaconRing.material as THREE.MeshBasicMaterial;
        haloMat.opacity = (1 - beaconPulse) * 0.45;
        if (!isSoftwareGl) {
          needsMore = true;
        }
      }

      shaderUniforms.uSunDir.value.copy(keyLight.position).normalize();
      controls.update();
      camera.updateMatrixWorld();
      updateFloatingPinLabels();
      emitWalkerPoseIfChanged();
      return needsMore;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        const keepAnimating = stepFrame(dt);
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepAnimating) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    let lastFramedMode: ViewStructureMode = propsRef.current.structureMode;
    let lastFramedFloor: FloorId | 'all' = propsRef.current.activeFloor;

    function syncPropsToScene() {
      const {
        activeFloor: floor,
        structureMode: mode,
        cameraPreset: preset,
        userLocationRoomId: locRoomId,
        walkPose: activeWalkPose,
        route: activeRoute
      } = propsRef.current;
      const activeIdx = FLOORS.find((f) => f.id === floor)?.index ?? -1;
      const isWalking = preset === 'walk' || preset === 'enter-door' || Boolean(activeWalkPose);

      const hasActiveRoute = Boolean(activeRoute && activeRoute.found);
      const isAssembledShell = mode === 'assembled' || mode === 'transparent';
      const showTransparentShell = floor === 'all' && mode === 'transparent' && !isWalking;

      // Show exterior shell in 'assembled' (solid opaque aesthetic view) and 'transparent' (X-ray shell showing route inside)
      model.exteriorShellGroup.visible =
        floor === 'all' && (isAssembledShell || (isWalking && mode !== 'exploded'));
      model.setExteriorGhostMode(showTransparentShell);

      for (const entry of model.floorEntries) {
        if (floor === 'all') {
          entry.group.visible = true;
        } else {
          entry.group.visible = entry.index <= activeIdx;
        }
        // Enable realistic full-height plaster walls & acoustic ceilings ONLY during eye-level walk
        entry.walkEnclosureGroup.visible = isWalking;

        if (entry.roofMesh) {
          entry.roofMesh.visible =
            floor === 'all' && (isAssembledShell || (isWalking && mode !== 'exploded'));
        }
        floorTargetY[entry.floorId] = entry.baseY + getFloorExplosionOffset(entry.index, mode);
      }

      // Drive architectural GLSL shader uniforms & subtle corridor ceiling/wall pools
      const indoorGlow = isWalking
        ? 1.05
        : floor !== 'all' || mode !== 'assembled'
          ? 0.78
          : 0.42;
      shaderUniforms.uIndoorGlow.value = indoorGlow;
      shaderUniforms.uShadowContrast.value = 1.0;
      shaderUniforms.uWallFloorBounce.value = 1.0;

      const lightMult = isWalking
        ? 1.85
        : floor !== 'all' || (mode !== 'assembled' && mode !== 'transparent')
          ? 1.15
          : showTransparentShell
            ? 0.9
            : 0.45;
      for (const entry of corridorLights) {
        const floorMeta = FLOORS[entry.floorIndex];
        const baseY = floorMeta ? floorMeta.elevationY : 0;
        entry.light.position.y =
          baseY + getFloorExplosionOffset(entry.floorIndex, mode) + entry.localY;
        const floorVisible = floor === 'all' || entry.floorIndex <= activeIdx;
        entry.light.intensity = floorVisible ? entry.baseIntensity * lightMult : 0;
      }

      const targetFov = isWalking ? 60 : 42;
      if (camera.fov !== targetFov) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      controls.minDistance = isWalking ? 0.5 : 12;
      controls.maxPolarAngle = isWalking ? Math.PI * 0.65 : Math.PI / 2 - 0.04;

      if (activeWalkPose && isWalking) {
        stairClimbQueue.length = 0;
        cameraGoalPos = new THREE.Vector3(...activeWalkPose.eye);
        cameraGoalTarget = new THREE.Vector3(...activeWalkPose.lookAt);
      } else if (!isWalking && (floor !== lastFramedFloor || mode !== lastFramedMode)) {
        lastFramedMode = mode;
        lastFramedFloor = floor;
        if (floor !== 'all') {
          const fMeta = FLOORS.find((f) => f.id === floor) ?? FLOORS[0];
          const fy = fMeta.elevationY + getFloorExplosionOffset(fMeta.index, mode);
          if (preset !== 'dean-office' && preset !== 'east-aud' && preset !== 'west-aud') {
            cameraGoalPos = new THREE.Vector3(26, fy + 22, 34);
            cameraGoalTarget = new THREE.Vector3(0, fy + 1.0, 0);
          }
        } else if (mode === 'exploded') {
          cameraGoalPos = new THREE.Vector3(46, 36, 56);
          cameraGoalTarget = new THREE.Vector3(0, 12.5, 0);
        } else if ((mode === 'assembled' || mode === 'transparent') && floor === 'all') {
          cameraGoalPos = new THREE.Vector3(...CAMERA_PRESETS.isometric.pos);
          cameraGoalTarget = new THREE.Vector3(...CAMERA_PRESETS.isometric.target);
        } else if (mode === 'cutaway' && floor === 'all') {
          cameraGoalPos = new THREE.Vector3(...CAMERA_PRESETS.isometric.pos);
          cameraGoalTarget = new THREE.Vector3(...CAMERA_PRESETS.isometric.target);
        }
      } else {
        lastFramedMode = mode;
        lastFramedFloor = floor;
      }

      // Blue GPS User Beacon position (hidden during 1st-person walk so sphere never clips bottom viewport edge)
      if (isWalking) {
        model.userBeaconGroup.visible = false;
      } else if (activeWalkPose) {
        model.userBeaconGroup.position.set(...activeWalkPose.markerPos);
        model.userBeaconGroup.visible = true;
      } else if (locRoomId) {
        const locRoom =
          INDOOR_ROOMS.find((r) => r.id === locRoomId) ??
          propsRef.current.customRooms.find((r) => r.id === locRoomId);
        const locFloor = locRoom ? FLOORS.find((f) => f.id === locRoom.floorId) : undefined;
        if (locRoom && locFloor) {
          const offsetY = getFloorExplosionOffset(locFloor.index, mode);
          model.userBeaconGroup.position.set(
            locRoom.position[0],
            locRoom.position[1] + offsetY + 0.05,
            locRoom.position[2]
          );
          model.userBeaconGroup.visible = true;
        } else {
          model.userBeaconGroup.visible = false;
        }
      } else {
        model.userBeaconGroup.visible = false;
      }

      // Pin visibility & scale — reduce visual clutter when a route is active
      const routeOriginId = hasActiveRoute ? activeRoute!.originId : null;
      const routeDestId = hasActiveRoute ? activeRoute!.destinationId : null;
      const selectedId = propsRef.current.selectedRoomId;
      for (const pin of model.getRoomPins()) {
        const floorMatches = floor === 'all' || pin.room.floorId === floor;
        if (!floorMatches) {
          pin.group.visible = false;
          continue;
        }
        if (hasActiveRoute) {
          const isRouteEndpoint = pin.room.id === routeOriginId || pin.room.id === routeDestId;
          const isFocused = pin.room.id === selectedId || pin.room.id === locRoomId;
          if (mode === 'transparent') {
            pin.group.visible = isRouteEndpoint || isFocused;
          } else if (mode === 'assembled') {
            // In solid exterior mode, only show ground entrance/focused exterior pins so nothing clips weirdly through solid walls
            pin.group.visible = pin.room.id === 'entrance-main' || isFocused;
          } else {
            const isDoctorOrGuide =
              Boolean(pin.room.characterName) || pin.room.markerGender === 'male';
            pin.group.visible = isRouteEndpoint || isFocused || isDoctorOrGuide;
          }
        } else {
          pin.group.visible = true;
        }
        pin.group.scale.setScalar(isWalking ? 0.35 : 1);
      }

      renderer.domElement.style.cursor = 'grab';
      requestRender();
    }

    function clearRouteOverlay() {
      if (routeOverlayGroup) {
        model.routeGroup.remove(routeOverlayGroup);
        routeOverlayGroup = null;
      }
      routeCoreMat = null;
      while (routeDisposables.length > 0) {
        routeDisposables.pop()?.dispose();
      }
      activeRouteCurve = null;
      model.routePulseMesh.visible = false;
    }

    function rebuildRouteMesh(routeData: IndoorRouteResult | null) {
      clearRouteOverlay();

      if (!routeData || !routeData.found || routeData.waypoints.length < 2) {
        requestRender();
        return;
      }

      const mode = propsRef.current.structureMode;
      const isWalking =
        propsRef.current.cameraPreset === 'walk' ||
        propsRef.current.cameraPreset === 'enter-door' ||
        Boolean(propsRef.current.walkPose);
      // Keep the architectural path cleanly hugging the floor surface instead of hovering mid-air
      const rawPts = buildArchitecturalPathPoints(
        routeData.waypoints,
        mode,
        isWalking ? 0.14 : 0.22
      );
      if (rawPts.length < 2) {
        requestRender();
        return;
      }

      const bedPts = rawPts.map(([x, y, z]) => new THREE.Vector3(x, y - 0.05, z));
      const corePts = rawPts.map(([x, y, z]) => new THREE.Vector3(x, y + 0.05, z));
      const bedCurve = new THREE.CurvePath<THREE.Vector3>();
      const curvePath = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < corePts.length; i++) {
        bedCurve.add(new THREE.LineCurve3(bedPts[i - 1], bedPts[i]));
        curvePath.add(new THREE.LineCurve3(corePts[i - 1], corePts[i]));
      }
      activeRouteCurve = curvePath;
      const pts = corePts;

      const overlay = new THREE.Group();
      const totalSegments = Math.max(56, pts.length * 16);

      // Architectural dark charcoal track bed beneath the main crimson ribbon
      const bedGeo = new THREE.TubeGeometry(
        bedCurve,
        totalSegments,
        isWalking ? 0.13 : 0.16,
        8,
        false
      );
      const bedMat = new THREE.MeshStandardMaterial({
        color: 0x292524,
        roughness: 0.7,
        metalness: 0.15
      });
      routeDisposables.push(bedGeo, bedMat);
      overlay.add(new THREE.Mesh(bedGeo, bedMat));

      // Crisp architectural terracotta-crimson wayfinding ribbon clearly above the trim
      const coreGeo = new THREE.TubeGeometry(
        curvePath,
        totalSegments,
        isWalking ? 0.11 : 0.135,
        10,
        false
      );
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        emissive: 0x9a3b2a,
        emissiveIntensity: propsRef.current.gpsPulseActive ? 0.72 : 0.45,
        roughness: 0.25,
        metalness: 0.15
      });
      routeCoreMat = coreMat;
      routeDisposables.push(coreGeo, coreMat);
      overlay.add(new THREE.Mesh(coreGeo, coreMat));

      // Refined architectural directional chevrons along corridor segments
      const chevronGeo = new THREE.ConeGeometry(isWalking ? 0.14 : 0.18, isWalking ? 0.32 : 0.42, 4);
      const chevronMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.25
      });
      routeDisposables.push(chevronGeo, chevronMat);

      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const segLen = a.distanceTo(b);
        if (segLen < 2.6) continue;
        const dir = _v1.copy(b).sub(a).normalize();
        const chevron = new THREE.Mesh(chevronGeo, chevronMat);
        chevron.position.copy(a).lerp(b, 0.5);
        chevron.position.y += 0.08;
        chevron.quaternion.setFromUnitVectors(_upAxis, dir);
        overlay.add(chevron);
      }

      // Architectural concentric floor target rings for Origin (emerald) & Destination (burgundy)
      const startRingGeo = new THREE.RingGeometry(0.45, 0.68, 28);
      const startMat = new THREE.MeshBasicMaterial({
        color: 0x059669,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88
      });
      const destOuterGeo = new THREE.RingGeometry(0.62, 0.85, 28);
      const destInnerGeo = new THREE.CircleGeometry(0.32, 24);
      const destMat = new THREE.MeshBasicMaterial({
        color: 0x9a3b2a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92
      });
      const spireGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.35, 10);
      routeDisposables.push(startRingGeo, startMat, destOuterGeo, destInnerGeo, destMat, spireGeo);

      const startMarker = new THREE.Mesh(startRingGeo, startMat);
      startMarker.rotation.x = -Math.PI / 2;
      startMarker.position.set(pts[0].x, pts[0].y - 0.12, pts[0].z);
      startMarker.visible = !isWalking;

      const destOuter = new THREE.Mesh(destOuterGeo, destMat);
      destOuter.rotation.x = -Math.PI / 2;
      destOuter.position.set(pts[pts.length - 1].x, pts[pts.length - 1].y - 0.12, pts[pts.length - 1].z);

      const destInner = new THREE.Mesh(destInnerGeo, destMat);
      destInner.rotation.x = -Math.PI / 2;
      destInner.position.set(pts[pts.length - 1].x, pts[pts.length - 1].y - 0.11, pts[pts.length - 1].z);

      const destSpire = new THREE.Mesh(spireGeo, chevronMat);
      destSpire.position.set(pts[pts.length - 1].x, pts[pts.length - 1].y + 0.55, pts[pts.length - 1].z);

      overlay.add(startMarker, destOuter, destInner, destSpire);

      routeOverlayGroup = overlay;
      model.routeGroup.add(overlay);

      routeProgress = 0;
      model.routePulseMesh.position.copy(pts[0]);
      model.routePulseMesh.visible = !isWalking && propsRef.current.gpsPulseActive;
      requestRender();
    }

    function triggerCameraPreset(preset: CameraPresetId) {
      stairClimbQueue.length = 0;
      if (preset === 'walk' && propsRef.current.walkPose) {
        cameraGoalPos = new THREE.Vector3(...propsRef.current.walkPose.eye);
        cameraGoalTarget = new THREE.Vector3(...propsRef.current.walkPose.lookAt);
      } else {
        const cfg = CAMERA_PRESETS[preset];
        cameraGoalPos = new THREE.Vector3(...cfg.pos);
        cameraGoalTarget = new THREE.Vector3(...cfg.target);
      }
      syncPropsToScene();
      requestRender();
    }

    function syncCustomRooms(rooms: IndoorRoom[]) {
      model.syncCustomPins(rooms);
      syncPropsToScene();
    }

    sceneApiRef.current = {
      triggerCameraPreset,
      syncPropsToScene,
      syncCustomRooms,
      rebuildRouteMesh
    };

    const onControlStart = () => {
      cameraGoalPos = null;
      cameraGoalTarget = null;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Layer 1 raycaster for room pins
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let downX = 0;
    let downY = 0;
    let lastMoveTs = 0;

    const getVisibleHitPins = () =>
      model
        .getRoomPins()
        .filter((p) => p.group.visible && p.group.parent?.visible)
        .map((p) => p.hitMesh);

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(getVisibleHitPins(), false);
      if (hits.length > 0) {
        const roomId = hits[0].object.userData.roomId as string;
        propsRef.current.onSelectRoom(roomId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTs < 55) return;
      lastMoveTs = now;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(getVisibleHitPins(), false);
      const nextHover = hits.length > 0 ? (hits[0].object.userData.roomId as string) : null;
      if (nextHover !== hoveredRoomId) {
        hoveredRoomId = nextHover;
        renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
        requestRender();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    function performWalkStep(forwardMeters: number, turnRadians: number) {
      propsRef.current.onWalkUserInteracted?.();
      stairClimbQueue.length = 0;
      cameraGoalPos = null;
      cameraGoalTarget = null;

      camera.getWorldDirection(_vForward);
      _vForward.y = 0;
      if (_vForward.lengthSq() < 0.001) _vForward.set(0, 0, -1);
      _vForward.normalize();

      if (Math.abs(turnRadians) > 0.0001) {
        const offset = _v1.copy(controls.target).sub(camera.position);
        if (offset.lengthSq() < 0.2) {
          offset.copy(_vForward).multiplyScalar(6.0);
        }
        offset.applyAxisAngle(_upAxis, turnRadians);
        controls.target.copy(camera.position).add(offset);
        camera.getWorldDirection(_vForward);
        _vForward.y = 0;
        if (_vForward.lengthSq() < 0.001) _vForward.set(0, 0, -1);
        _vForward.normalize();
      }

      if (Math.abs(forwardMeters) > 0.0001) {
        _v2.copy(_vForward).multiplyScalar(forwardMeters);
        const nextX = THREE.MathUtils.clamp(camera.position.x + _v2.x, -34.5, 34.5);
        const nextZ = THREE.MathUtils.clamp(camera.position.z + _v2.z, -10.2, 16.5);
        const dx = nextX - camera.position.x;
        const dz = nextZ - camera.position.z;
        camera.position.x += dx;
        camera.position.z += dz;
        controls.target.x += dx;
        controls.target.z += dz;
      }

      const mode = propsRef.current.structureMode;
      const curFloor = resolveFloorFromY(camera.position.y, mode);
      const eyeY = curFloor.elevationY + getFloorExplosionOffset(curFloor.index, mode) + 1.85;
      const dy = eyeY - camera.position.y;
      camera.position.y = eyeY;
      controls.target.y += dy * 0.5;

      controls.update();
      camera.updateMatrixWorld();
      emitWalkerPoseIfChanged(true);
      requestRender();
    }

    function performClimbStairs(direction: 'up' | 'down') {
      propsRef.current.onWalkUserInteracted?.();
      const mode = propsRef.current.structureMode;
      const curFloor = resolveFloorFromY(camera.position.y, mode);
      const nextIdx =
        direction === 'up'
          ? Math.min(FLOORS.length - 1, curFloor.index + 1)
          : Math.max(0, curFloor.index - 1);
      if (nextIdx === curFloor.index) return;

      const targetFloor = FLOORS[nextIdx];
      const stairX = camera.position.x >= 0 ? 5.8 : -5.8;
      const curBaseY = curFloor.elevationY + getFloorExplosionOffset(curFloor.index, mode);
      const nextBaseY = targetFloor.elevationY + getFloorExplosionOffset(targetFloor.index, mode);
      const midBaseY = (curBaseY + nextBaseY) * 0.5;
      const lowerOffsetX = direction === 'up' ? -0.55 : 0.55;
      const upperOffsetX = direction === 'up' ? 0.55 : -0.55;

      stairClimbQueue.length = 0;
      if (isSoftwareGl) {
        // Snap cleanly onto the target floor corridor just outside the stairwell
        const finalPos = new THREE.Vector3(stairX, nextBaseY + 1.85, 3.8);
        const finalTarget = new THREE.Vector3(stairX * 0.5, nextBaseY + 1.45, -2.5);
        camera.position.copy(finalPos);
        controls.target.copy(finalTarget);
        cameraGoalPos = null;
        cameraGoalTarget = null;
        controls.update();
        camera.updateMatrixWorld();
        emitWalkerPoseIfChanged(true);
        requestRender();
        return;
      }

      // Smooth multi-flight U-turn climb along the physical staircase steps & north landing
      cameraGoalPos = new THREE.Vector3(stairX + lowerOffsetX, curBaseY + 2.1, 2.2);
      cameraGoalTarget = new THREE.Vector3(stairX + lowerOffsetX, midBaseY + 1.5, -2.6);
      stairClimbQueue.push(
        {
          pos: new THREE.Vector3(stairX + upperOffsetX, midBaseY + 1.85, -2.4),
          target: new THREE.Vector3(stairX + upperOffsetX, nextBaseY + 1.45, 2.8)
        },
        {
          pos: new THREE.Vector3(stairX, nextBaseY + 1.85, 3.8),
          target: new THREE.Vector3(stairX * 0.45, nextBaseY + 1.45, -2.5)
        }
      );
      requestRender();
    }

    function enterWalkAtFloor(floorId: FloorId) {
      propsRef.current.onWalkUserInteracted?.();
      stairClimbQueue.length = 0;
      const mode = propsRef.current.structureMode;
      const fMeta = FLOORS.find((f) => f.id === floorId) ?? FLOORS[0];
      const eyeY = fMeta.elevationY + getFloorExplosionOffset(fMeta.index, mode) + 1.85;
      const pos = new THREE.Vector3(0, eyeY, 5.4);
      const target = new THREE.Vector3(0, eyeY - 0.35, -3.5);
      if (isSoftwareGl) {
        camera.position.copy(pos);
        controls.target.copy(target);
        cameraGoalPos = null;
        cameraGoalTarget = null;
        controls.update();
        camera.updateMatrixWorld();
      } else {
        cameraGoalPos = pos;
        cameraGoalTarget = target;
      }
      emitWalkerPoseIfChanged(true);
      requestRender();
    }

    function focusRoutePoint(position: [number, number, number], floorId: FloorId) {
      stairClimbQueue.length = 0;
      const mode = propsRef.current.structureMode;
      const fMeta = FLOORS.find((f) => f.id === floorId) ?? FLOORS[0];
      const baseY = fMeta.elevationY + getFloorExplosionOffset(fMeta.index, mode);
      const pos = new THREE.Vector3(
        position[0] + (position[0] >= 0 ? 11 : -11),
        baseY + 13.5,
        position[2] + 15.5
      );
      const target = new THREE.Vector3(position[0], baseY + 1.0, position[2]);
      if (isSoftwareGl) {
        camera.position.copy(pos);
        controls.target.copy(target);
        cameraGoalPos = null;
        cameraGoalTarget = null;
        controls.update();
        camera.updateMatrixWorld();
      } else {
        cameraGoalPos = pos;
        cameraGoalTarget = target;
      }
      requestRender();
    }

    if (walkActionsRef) {
      walkActionsRef.current = {
        walkStep: performWalkStep,
        climbStairs: performClimbStairs,
        enterWalkAtFloor,
        focusRoutePoint
      };
    }

    // Camera-relative WASD/Arrows movement + Stair Climbing (PageUp/U up, PageDown/J down)
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' || targetEl.tagName === 'SELECT' || targetEl.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const isWalking =
        propsRef.current.cameraPreset === 'walk' ||
        propsRef.current.cameraPreset === 'enter-door' ||
        Boolean(propsRef.current.walkPose);

      if (isWalking) {
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          performWalkStep(1.4, 0);
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          performWalkStep(-1.4, 0);
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          performWalkStep(0, Math.PI / 10);
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          performWalkStep(0, -Math.PI / 10);
          return;
        }
        if (e.key === 'PageUp' || e.key === 'u' || e.key === 'U') {
          performClimbStairs('up');
          return;
        }
        if (e.key === 'PageDown' || e.key === 'j' || e.key === 'J') {
          performClimbStairs('down');
          return;
        }
        return;
      }

      const step = 2.2;
      camera.getWorldDirection(_vForward);
      _vForward.y = 0;
      if (_vForward.lengthSq() < 0.001) _vForward.set(0, 0, -1);
      _vForward.normalize();
      _vRight.crossVectors(_vForward, _upAxis).normalize();

      _v2.set(0, 0, 0);
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') _v2.addScaledVector(_vForward, step);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') _v2.addScaledVector(_vForward, -step);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') _v2.addScaledVector(_vRight, step);
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') _v2.addScaledVector(_vRight, -step);
      else return;

      cameraGoalPos = null;
      cameraGoalTarget = null;
      camera.position.add(_v2);
      camera.position.y = Math.max(0.8, camera.position.y);
      controls.target.add(_v2);
      requestRender();
    };
    window.addEventListener('keydown', onKeyDown);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 200);
        const h = Math.max(entry.contentRect.height, 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    syncPropsToScene();
    rebuildRouteMesh(propsRef.current.route);
    stepFrame(0.016);
    renderer.render(scene, camera);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      clearRouteOverlay();
      if (walkActionsRef) {
        walkActionsRef.current = null;
      }
      model.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncCustomRooms(customRooms);
  }, [customRooms]);

  const isWalkingMode =
    cameraPreset === 'walk' || cameraPreset === 'enter-door' || Boolean(walkPose);

  useEffect(() => {
    sceneApiRef.current?.syncPropsToScene();
  }, [
    activeFloor,
    structureMode,
    selectedRoomId,
    userLocationRoomId,
    walkPose,
    cameraPreset,
    route,
    gpsPulseActive
  ]);

  useEffect(() => {
    sceneApiRef.current?.rebuildRouteMesh(route);
  }, [route, structureMode, isWalkingMode, gpsPulseActive]);

  useEffect(() => {
    if (cameraPresetNonce > 0) {
      sceneApiRef.current?.triggerCameraPreset(cameraPreset);
    }
  }, [cameraPreset, cameraPresetNonce]);

  const selectedRoom: IndoorRoom | undefined = selectedRoomId
    ? INDOOR_ROOMS.find((r) => r.id === selectedRoomId) ??
      customRooms.find((r) => r.id === selectedRoomId)
    : undefined;

  const selectedRoomDistance = (() => {
    if (!selectedRoom || selectedRoom.id === originId) return null;
    const res = findShortestIndoorPath(originId, selectedRoom.id, {
      rooms: [...INDOOR_ROOMS, ...customRooms]
    });
    return res.found
      ? { meters: res.totalDistanceMeters, seconds: res.estimatedSeconds }
      : null;
  })();

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#EBE6DC]">
      <div
        ref={mountRef}
        data-testid="indoor-canvas-container"
        className="w-full h-full"
        aria-label="نموذج ثلاثي الأبعاد لمبنى ب كلية الآداب والعلوم الإنسانية"
      />

      <div
        ref={selectedLabelRef}
        className="pointer-events-none absolute top-0 left-0 z-10 opacity-0"
      >
        <div className="max-w-[290px] truncate rounded-md bg-[#1C1917] px-2.5 py-1 text-xs font-medium text-[#F5F3EE] shadow-md whitespace-nowrap border border-white/15">
          <span data-label-text>
            {selectedRoom
              ? `${selectedRoom.characterName ? `${selectedRoom.characterName} · ` : ''}${selectedRoom.code} · ${selectedRoom.name}`
              : ''}
          </span>
        </div>
      </div>

      <div
        ref={hoveredLabelRef}
        className="pointer-events-none absolute top-0 left-0 z-10 opacity-0 transition-opacity duration-100"
      >
        <div className="rounded-md bg-[#F5F3EE] px-2 py-0.5 text-[11px] font-medium text-[#1C1917] shadow border border-stone-300 whitespace-nowrap">
          <span data-label-text />
        </div>
      </div>

      {/* Clean Selected Room Info & Doctor Portrait Card (no 360 panorama) */}
      {selectedRoom && (
        <RoomInfoCard
          room={selectedRoom}
          isCurrentLocation={selectedRoom.id === userLocationRoomId}
          distanceFromOriginMeters={selectedRoomDistance?.meters}
          etaSeconds={selectedRoomDistance?.seconds}
          onSetAsCurrentLocation={onSetAsCurrentLocation}
          onNavigateHere={onNavigateToRoom}
          onClose={() => onSelectRoom(null)}
          drawerOpen={drawerOpen}
        />
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#EBE6DC] p-6 text-center">
          <div className="max-w-md rounded-xl border border-stone-300 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold text-stone-900">
              تم إيقاف العرض ثلاثي الأبعاد مؤقتاً
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              فقد المتصفح سياق الرسوميات (WebGL). أعد تحميل الصفحة لاستعادة المجسم الداخلي.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
