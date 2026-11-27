import * as THREE from 'three';
import {
  FLOOR_HEIGHT,
  FLOORS,
  INDOOR_ROOMS,
  type FloorId,
  type IndoorRoom,
  type RoomCategory
} from '../data/buildingData';
import type { ArchitecturalTextures } from './textures';
import {
  applyArchitecturalWallFloorShader,
  type ArchitecturalShaderUniforms
} from './shaderEnhancer';

export interface FloorGroupEntry {
  floorId: FloorId;
  index: number;
  baseY: number;
  group: THREE.Group;
  walkEnclosureGroup: THREE.Group;
  roofMesh?: THREE.Object3D;
}

export interface RoomPinEntry {
  room: IndoorRoom;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  baseLocalY: number;
}

export interface BuildingModelHandle {
  root: THREE.Group;
  floorEntries: FloorGroupEntry[];
  exteriorShellGroup: THREE.Group;
  roomPins: RoomPinEntry[];
  floorPickMeshes: THREE.Mesh[];
  interactables: THREE.Object3D[];
  routeGroup: THREE.Group;
  routePulseMesh: THREE.Mesh;
  userBeaconGroup: THREE.Group;
  userBeaconRing: THREE.Mesh;
  syncCustomPins: (customRooms: IndoorRoom[]) => void;
  getRoomPins: () => RoomPinEntry[];
  setExteriorGhostMode: (ghost: boolean) => void;
  dispose: () => void;
}

const CATEGORY_COLORS: Record<RoomCategory, number> = {
  entrance: 0x0d9488,
  auditorium: 0xb91c1c,
  hall: 0xd97706,
  administration: 0x2563eb,
  department: 0x4f46e5,
  facility: 0x475569
};

/**
 * Creates a chamfered octagon-cornered floor slab matching Building B CAD plans.
 * Optionally cuts real rectangular stairwell voids so staircases & 3D paths pass cleanly floor-to-floor.
 */
function createChamferedSlabGeometry(
  halfW: number,
  halfD: number,
  chamfer: number,
  thickness: number,
  withStairHoles = false
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW + chamfer, -halfD);
  shape.lineTo(halfW - chamfer, -halfD);
  shape.lineTo(halfW, -halfD + chamfer);
  shape.lineTo(halfW, halfD - chamfer);
  shape.lineTo(halfW - chamfer, halfD);
  shape.lineTo(-halfW + chamfer, halfD);
  shape.lineTo(-halfW, halfD - chamfer);
  shape.lineTo(-halfW, -halfD + chamfer);
  shape.closePath();

  if (withStairHoles) {
    // Note: ExtrudeGeometry rotates -PI/2 around X later, so shape Y maps to -Z in world space.
    for (const stairX of [-5.8, 5.8]) {
      const hole = new THREE.Path();
      const hw = 1.25;
      const hd = 2.85;
      hole.moveTo(stairX - hw, -hd);
      hole.lineTo(stairX + hw, -hd);
      hole.lineTo(stairX + hw, hd);
      hole.lineTo(stairX - hw, hd);
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Extrudes Building B's signature trapezoidal terracotta eyebrow lintel (\___/)
 * visible above every wing window bay in the campus photograph.
 */
function createTrapezoidLintelGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const topW = hw - 0.36;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(topW, height);
  shape.lineTo(-topW, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Extrudes a sloped solid cheek wall for the exterior end terrace staircases.
 */
function createSlopedCheekGeometry(run: number, rise: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(run, 0);
  shape.lineTo(run, rise + 0.9);
  shape.lineTo(run - 1.1, rise + 0.9);
  shape.lineTo(0, 0.95);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/**
 * Builds a multi-part staircase flight + landing + handrails between y=0 and y=FLOOR_HEIGHT.
 */
function buildStaircaseGroup(
  stepMat: THREE.Material,
  railMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const numSteps = 14;
  const totalRise = FLOOR_HEIGHT;
  const runLength = 4.2;
  const stairWidth = 2.1;
  const stepRise = totalRise / numSteps;
  const stepRun = runLength / (numSteps / 2);

  // Lower flight (going -Z toward north mid-landing)
  const halfSteps = numSteps / 2;
  for (let i = 0; i < halfSteps; i++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(stairWidth * 0.44, stepRise, stepRun),
      stepMat
    );
    step.position.set(
      -stairWidth * 0.27,
      (i + 0.5) * stepRise,
      runLength * 0.5 - (i + 0.5) * stepRun
    );
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }

  // Mid landing at north end (z = -2.6)
  const landing = new THREE.Mesh(
    new THREE.BoxGeometry(stairWidth, 0.22, 1.3),
    stepMat
  );
  landing.position.set(0, totalRise * 0.5 - 0.11, -runLength * 0.5 - 0.55);
  landing.receiveShadow = true;
  g.add(landing);

  // Upper flight (going +Z back to south hall)
  for (let i = 0; i < halfSteps; i++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(stairWidth * 0.44, stepRise, stepRun),
      stepMat
    );
    step.position.set(
      stairWidth * 0.27,
      totalRise * 0.5 + (i + 0.5) * stepRise,
      -runLength * 0.5 + (i + 0.5) * stepRun
    );
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }

  // Handrails + center divider rail
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, runLength), railMat);
  railLeft.position.set(-stairWidth * 0.5, totalRise * 0.36, 0);
  railLeft.rotation.x = Math.atan2(totalRise * 0.5, runLength);
  g.add(railLeft);

  const railRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, runLength), railMat);
  railRight.position.set(stairWidth * 0.5, totalRise * 0.72, 0);
  railRight.rotation.x = -Math.atan2(totalRise * 0.5, runLength);
  g.add(railRight);

  return g;
}

/**
 * Builds a tiered university amphitheater (east or west wing) matching CAD plan & Section 1-1.
 */
function buildAmphitheaterWing(
  side: 'east' | 'west',
  materials: {
    floor: THREE.Material;
    wood: THREE.Material;
    seat: THREE.Material;
    desk: THREE.Material;
    wall: THREE.Material;
    metal: THREE.Material;
  }
): THREE.Group {
  const g = new THREE.Group();
  const dir = side === 'east' ? 1 : -1;

  const isEastWithOffices = side === 'east';
  const zAudCenter = isEastWithOffices ? -2.0 : 0;
  const stageDepth = isEastWithOffices ? 7.6 : 11.4;
  const benchLen = isEastWithOffices ? 2.75 : 4.2;
  const benchOffsets = isEastWithOffices ? [-2.15, 2.15] : [-3.3, 3.3];

  // Inner stage / lectern platform near central core
  const stage = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, stageDepth), materials.wood);
  stage.position.set(dir * 16.5, 0.22, zAudCenter);
  stage.receiveShadow = true;
  g.add(stage);

  // Instructor lectern / podium (3-part composite)
  const podiumBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.5), materials.wood);
  podiumBase.position.set(dir * 16.8, 0.95, zAudCenter);
  const podiumTop = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 1.65), materials.desk);
  podiumTop.position.set(dir * 16.8, 1.48, zAudCenter);
  g.add(podiumBase, podiumTop);

  // Projection screen on inner core wall
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.5, isEastWithOffices ? 4.4 : 5.2), materials.floor);
  screen.position.set(dir * 13.3, 2.6, zAudCenter);
  g.add(screen);

  // 10 Stepped seating tiers rising outward (from x = 19.5 to 33.0)
  const tierCount = 10;
  const tierWidth = 1.35;
  const tierRise = 0.36;
  for (let t = 0; t < tierCount; t++) {
    const xPos = dir * (19.8 + t * tierWidth);
    const yBase = t * tierRise;

    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(tierWidth, Math.max(0.25, yBase + 0.32), stageDepth + 0.2),
      materials.floor
    );
    riser.position.set(xPos, (yBase + 0.32) * 0.5, zAudCenter);
    riser.receiveShadow = true;
    riser.castShadow = true;
    g.add(riser);

    // Left & right lecture bench rows separated by central aisle
    for (const zBand of benchOffsets) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, benchLen), materials.seat);
      bench.position.set(xPos + dir * 0.15, yBase + 0.52, zAudCenter + zBand);
      bench.castShadow = true;
      g.add(bench);

      const deskStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, benchLen), materials.desk);
      deskStrip.position.set(xPos - dir * 0.25, yBase + 0.84, zAudCenter + zBand);
      g.add(deskStrip);
    }
  }

  // Side perimeter walls (cutaway height 2.1m so auditorium stays clear from above)
  for (const zEdge of [-7.6, 7.6]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(22.5, 2.1, 0.25), materials.wall);
    sideWall.position.set(dir * 24.5, 1.05, zEdge);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    g.add(sideWall);
  }

  // Outer wing end wall
  const outerWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 7.2, 16.5), materials.wall);
  outerWall.position.set(dir * 36.2, 3.6, 0);
  outerWall.castShadow = true;
  outerWall.receiveShadow = true;
  g.add(outerWall);

  // Exterior grand terrace staircase on far wing end (x = ±36.4..±40.8) with sloped concrete cheek wall
  for (let s = 0; s < 10; s++) {
    const extStep = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 3.8), materials.floor);
    extStep.position.set(dir * (36.8 + (9 - s) * 0.4), s * 0.36 + 0.18, 5.8);
    extStep.castShadow = true;
    extStep.receiveShadow = true;
    g.add(extStep);
  }
  const extLanding = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.32, 4.4), materials.floor);
  extLanding.position.set(dir * 37.8, 3.8, 2.2);
  g.add(extLanding);

  const cheekGeo = createSlopedCheekGeometry(4.8, 3.7, 0.28);
  const cheekWall = new THREE.Mesh(cheekGeo, materials.wall);
  if (dir === 1) {
    cheekWall.rotation.y = Math.PI;
    cheekWall.position.set(41.1, 0, 7.85);
  } else {
    cheekWall.position.set(-41.1, 0, 7.85);
  }
  cheekWall.castShadow = true;
  cheekWall.receiveShadow = true;
  g.add(cheekWall);

  const extRail = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.07, 0.07), materials.metal);
  extRail.position.set(dir * 38.6, 2.95, 7.85);
  extRail.rotation.z = dir * -0.68;
  g.add(extRail);

  return g;
}

export function buildBuildingBModel(
  textures: ArchitecturalTextures,
  isSoftwareGl: boolean,
  shaderUniforms: ArchitecturalShaderUniforms,
  onAssetLoaded?: () => void
): BuildingModelHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // ==================== TEXTURED PBR PALETTE + GLSL WALL/FLOOR SHADERS ====================
  const sandstoneMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.sandstoneColor,
        bumpMap: textures.sandstoneBump,
        bumpScale: 0.065,
        roughness: 0.84,
        metalness: 0.03
      }),
      shaderUniforms,
      'exterior-wall'
    )
  );

  const terracottaMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.terracottaColor,
        bumpMap: textures.terracottaBump,
        bumpScale: 0.065,
        roughnessMap: textures.terracottaRoughness,
        roughness: 0.9,
        metalness: 0.04
      }),
      shaderUniforms,
      'exterior-wall'
    )
  );

  const terrazzoMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.terrazzoColor,
        roughnessMap: textures.terrazzoRoughness,
        roughness: 0.55,
        metalness: 0.06
      }),
      shaderUniforms,
      'floor'
    )
  );

  const officeFloorMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.oakParquetColor,
        bumpMap: textures.oakParquetBump,
        bumpScale: 0.035,
        roughness: 0.52,
        metalness: 0.05
      }),
      shaderUniforms,
      'floor'
    )
  );

  const restroomTileMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.ceramicTileColor,
        bumpMap: textures.ceramicTileBump,
        bumpScale: 0.03,
        roughness: 0.36,
        metalness: 0.08
      }),
      shaderUniforms,
      'floor'
    )
  );

  const stairStepMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.graniteTreadColor,
        bumpMap: textures.graniteTreadBump,
        bumpScale: 0.045,
        roughness: 0.62,
        metalness: 0.06
      }),
      shaderUniforms,
      'floor'
    )
  );

  const innerWallMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.plasterWallColor,
        bumpMap: textures.plasterWallBump,
        bumpScale: 0.035,
        roughness: 0.86,
        metalness: 0.02
      }),
      shaderUniforms,
      'wall'
    )
  );

  const ceilingMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.ceilingTileColor,
        bumpMap: textures.ceilingTileBump,
        bumpScale: 0.035,
        roughness: 0.88,
        metalness: 0.02
      }),
      shaderUniforms,
      'ceiling'
    )
  );

  const partitionMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xe6dccb,
        map: textures.plasterWallColor,
        bumpMap: textures.plasterWallBump,
        bumpScale: 0.03,
        roughness: 0.8,
        metalness: 0.03
      }),
      shaderUniforms,
      'wall'
    )
  );

  const wallCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b4036,
      roughness: 0.65,
      metalness: 0.08
    })
  );

  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b332c,
      roughness: 0.55,
      metalness: 0.12
    })
  );

  const bronzeMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2420,
      roughness: 0.32,
      metalness: 0.76
    })
  );

  const brassHandleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a448,
      roughness: 0.22,
      metalness: 0.88
    })
  );

  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodDeckColor,
      roughness: 0.52,
      metalness: 0.06
    })
  );

  const deskMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f6b4b,
      map: textures.woodDeckColor,
      roughness: 0.44,
      metalness: 0.08
    })
  );

  const chairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: textures.fabricSeatColor,
      roughness: 0.7,
      metalness: 0.06
    })
  );

  const audSeatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fabricSeatColor,
      roughness: 0.72,
      metalness: 0.04
    })
  );

  // Dark bronze-tinted reflective architectural glazing (matching real exterior photo)
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x26343d,
      roughness: 0.08,
      metalness: 0.22,
      transmission: isSoftwareGl ? 0 : 0.42,
      transparent: true,
      opacity: isSoftwareGl ? 0.64 : 0.78,
      ior: 1.5,
      depthWrite: false
    })
  );

  const clearEntryGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcfe8f7,
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    })
  );

  const skylightGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x76a6c0,
      roughness: 0.1,
      metalness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.65,
      transparent: true,
      opacity: isSoftwareGl ? 0.5 : 0.7,
      ior: 1.5,
      depthWrite: false
    })
  );

  const roadMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.asphaltRoadColor,
        roughness: 0.88,
        metalness: 0.02
      }),
      shaderUniforms,
      'terrain'
    )
  );

  const grassMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.lawnGrassColor,
        bumpMap: textures.lawnGrassBump,
        bumpScale: 0.05,
        roughness: 0.9,
        metalness: 0.02
      }),
      shaderUniforms,
      'terrain'
    )
  );

  const hedgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9ebd0,
      map: textures.lawnGrassColor,
      bumpMap: textures.lawnGrassBump,
      bumpScale: 0.05,
      roughness: 0.88,
      metalness: 0.02
    })
  );

  const plazaMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.courtyardStoneColor,
        roughness: 0.86,
        metalness: 0.02
      }),
      shaderUniforms,
      'terrain'
    )
  );

  const sidewalkMat = trackMat(
    applyArchitecturalWallFloorShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.paverSidewalkColor,
        roughness: 0.82,
        metalness: 0.03
      }),
      shaderUniforms,
      'floor'
    )
  );

  const upperTransomGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.22 : 0.18,
      depthWrite: false
    })
  );

  const monitorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.35
    })
  );

  const acUnitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf3f4f6,
      roughness: 0.52,
      metalness: 0.12
    })
  );

  const ledPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 0.95,
      roughness: 0.2
    })
  );

  const entryWarmMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.3
    })
  );

  const corridorGuideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9ec,
      emissive: 0xf7cf78,
      emissiveIntensity: 0.72,
      roughness: 0.32
    })
  );

  const corridorPoolGeo = trackGeo(new THREE.PlaneGeometry(5.6, 4.4));
  const corridorPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.corridorLightPool,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );

  // ==================== ARCHITECTURAL WALL & ROOM BUILDERS ====================
  const CUT_WALL_H = 1.85;
  const addInteriorWall = (
    parent: THREE.Group,
    wx: number,
    wz: number,
    ww: number,
    wd: number,
    mat: THREE.Material = innerWallMat,
    height = CUT_WALL_H,
    withUpperTransom = false
  ) => {
    const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ww, height, wd)), mat);
    wall.position.set(wx, height * 0.5, wz);
    wall.castShadow = true;
    wall.receiveShadow = true;

    const plinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(ww + 0.015, 0.11, wd + 0.015)),
      baseboardMat
    );
    plinth.position.set(wx, 0.28, wz);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(ww + 0.03, 0.08, wd + 0.03)),
      wallCapMat
    );
    cap.position.set(wx, height + 0.04, wz);
    parent.add(wall, plinth, cap);

    if (withUpperTransom) {
      const glassH = 1.4;
      const paneW = ww > wd ? ww : Math.min(ww, 0.06);
      const paneD = wd >= ww ? wd : Math.min(wd, 0.06);
      const transom = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(paneW, glassH, paneD)),
        upperTransomGlassMat
      );
      transom.position.set(wx, height + 0.08 + glassH * 0.5, wz);
      parent.add(transom);
    }
  };

  // Upper header band added ONLY to walkEnclosureGroup (y = 3.33..3.95m above transoms & door frames)
  // so aerial cutaways stay open while 1st-person walk keeps doors & glass transoms unobstructed up to the ceiling
  const addWalkWallInfill = (
    walkGroup: THREE.Group,
    wx: number,
    wz: number,
    ww: number,
    wd: number,
    mat: THREE.Material = innerWallMat
  ) => {
    const infillH = 0.64;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ww, infillH, wd)), mat);
    mesh.position.set(wx, 3.31 + infillH * 0.5, wz);
    mesh.receiveShadow = true;
    walkGroup.add(mesh);
  };

  const addWallWithDoor = (
    parent: THREE.Group,
    cx: number,
    cz: number,
    totalLen: number,
    orientation: 'x' | 'z',
    mat: THREE.Material = innerWallMat,
    doorWidth = 1.3
  ) => {
    const segLen = Math.max(0.4, (totalLen - doorWidth) * 0.5);
    if (orientation === 'x') {
      addInteriorWall(parent, cx - (doorWidth + segLen) * 0.5, cz, segLen, 0.18, mat, CUT_WALL_H, true);
      addInteriorWall(parent, cx + (doorWidth + segLen) * 0.5, cz, segLen, 0.18, mat, CUT_WALL_H, true);
      const jambL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.2, 0.22)), deskMat);
      jambL.position.set(cx - doorWidth * 0.5, 1.1, cz);
      const jambR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.2, 0.22)), deskMat);
      jambR.position.set(cx + doorWidth * 0.5, 1.1, cz);
      const doorHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorWidth + 0.12, 0.12, 0.22)), deskMat);
      doorHeader.position.set(cx, 2.22, cz);

      const doorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 2.1, doorWidth * 0.72)), woodMat);
      doorLeaf.position.set(cx - doorWidth * 0.44, 1.05, cz - 0.35);
      doorLeaf.rotation.y = 0.25;
      const doorHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.04, 0.14)), brassHandleMat);
      doorHandle.position.set(cx - doorWidth * 0.36, 1.02, cz - 0.62);

      parent.add(jambL, jambR, doorHeader, doorLeaf, doorHandle);
    } else {
      addInteriorWall(parent, cx, cz - (doorWidth + segLen) * 0.5, 0.18, segLen, mat, CUT_WALL_H, true);
      addInteriorWall(parent, cx, cz + (doorWidth + segLen) * 0.5, 0.18, segLen, mat, CUT_WALL_H, true);
    }
  };

  const addFurnishedOffice = (
    parent: THREE.Group,
    ox: number,
    oz: number,
    ow: number,
    od: number,
    facingDir: 1 | -1
  ) => {
    const floorPad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(ow - 0.16, 0.05, od - 0.16)),
      officeFloorMat
    );
    floorPad.position.set(ox, 0.25, oz);
    floorPad.receiveShadow = true;

    const desk = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(Math.min(1.5, ow * 0.55), 0.72, 0.72)),
      deskMat
    );
    desk.position.set(ox, 0.62, oz - facingDir * 0.25);

    const monitor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.36, 0.05)),
      monitorMat
    );
    monitor.position.set(ox, 1.18, oz - facingDir * 0.22);

    const chair = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.5, 0.52, 0.5)),
      chairMat
    );
    chair.position.set(ox, 0.52, oz - facingDir * 0.9);

    parent.add(floorPad, desk, monitor, chair);
  };

  const buildOfficeRow = (
    parent: THREE.Group,
    baysX: number[],
    bayWidth: number,
    zCenter: number,
    bayDepth: number,
    doorFacingZ: 1 | -1
  ) => {
    const zDoor = zCenter + doorFacingZ * (bayDepth * 0.5);
    const zBack = zCenter - doorFacingZ * (bayDepth * 0.5);
    const totalWidth = baysX.length * bayWidth;
    const midX = (baysX[0] + baysX[baysX.length - 1]) * 0.5;

    addInteriorWall(parent, midX, zBack, totalWidth, 0.18, innerWallMat, CUT_WALL_H, true);

    for (let i = 0; i <= baysX.length; i++) {
      const px = baysX[0] - bayWidth * 0.5 + i * bayWidth;
      addInteriorWall(parent, px, zCenter, 0.16, bayDepth, partitionMat);
    }
    for (const bx of baysX) {
      addWallWithDoor(parent, bx, zDoor, bayWidth, 'x', innerWallMat, 1.15);
      addFurnishedOffice(parent, bx, zCenter, bayWidth, bayDepth, doorFacingZ);
    }
  };

  const addCorridorLighting = (
    parent: THREE.Group,
    walkGroup: THREE.Group,
    includeWings = false
  ) => {
    // Ceiling recessed LED panels (visible during eye-level indoor walk)
    for (const zCorridor of [-5.2, 5.2]) {
      for (const xFixture of [-6.4, 0, 6.4]) {
        const fixture = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.8, 0.05, 0.34)),
          ledPanelMat
        );
        fixture.position.set(xFixture, 3.74, zCorridor);
        walkGroup.add(fixture);
      }
    }

    // Subtle warm floor light pools along corridors & central atrium
    const poolCoords: Array<[number, number]> = [
      [-6.4, 5.2],
      [0, 5.2],
      [6.4, 5.2],
      [-6.4, -5.2],
      [0, -5.2],
      [6.4, -5.2],
      [0, 0],
      [-5.8, 3.3],
      [5.8, 3.3]
    ];
    if (includeWings) {
      poolCoords.push([-14.5, 0], [14.5, 0], [16.5, 3.4], [22.2, 3.4], [27.8, 3.4]);
    }
    for (const [px, pz] of poolCoords) {
      const pool = new THREE.Mesh(corridorPoolGeo, corridorPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, 0.255, pz);
      parent.add(pool);
    }

    // Low-glare warm wall/stairwell guide sconces delineating corridor edges
    for (const sx of [-5.8, 5.8]) {
      const stairEdgeGlow = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.3, 0.06, 0.08)),
        corridorGuideMat
      );
      stairEdgeGlow.position.set(sx, 0.28, -2.84);
      parent.add(stairEdgeGlow);
    }
    for (const zCorr of [-5.2, 5.2]) {
      for (const side of [-1, 1]) {
        const sconce = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.1, 0.38, 0.24)),
          corridorGuideMat
        );
        sconce.position.set(side * 10.6, 1.32, zCorr);
        parent.add(sconce);
      }
    }
    if (includeWings) {
      for (const wx of [16.5, 22.2, 27.8]) {
        const wingSconce = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.08)),
          corridorGuideMat
        );
        wingSconce.position.set(wx, 1.48, 3.45);
        parent.add(wingSconce);
      }
    }
  };

  const addStairwellGuardRails = (parent: THREE.Group) => {
    for (const sx of [-5.8, 5.8]) {
      const railN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.55, 0.9, 0.08)), bronzeMetalMat);
      railN.position.set(sx, 0.7, -2.88);
      const railL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.9, 5.7)), bronzeMetalMat);
      railL.position.set(sx - 1.26, 0.7, 0);
      const railR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.9, 5.7)), bronzeMetalMat);
      railR.position.set(sx + 1.26, 0.7, 0);
      parent.add(railN, railL, railR);
    }
  };

  // Builds open glass double entrance doors at Ground Lobby South threshold (z = 10.95)
  const buildOpenEntranceDoubleDoors = (parent: THREE.Group) => {
    const portalFrameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.24, 0.28)), bronzeMetalMat);
    portalFrameTop.position.set(0, 3.25, 10.95);
    const portalPostL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 3.2, 0.28)), bronzeMetalMat);
    portalPostL.position.set(-2.1, 1.6, 10.95);
    const portalPostR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 3.2, 0.28)), bronzeMetalMat);
    portalPostR.position.set(2.1, 1.6, 10.95);
    const transomGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.65, 0.08)), clearEntryGlassMat);
    transomGlass.position.set(0, 2.85, 10.95);
    const transomBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.08, 0.14)), bronzeMetalMat);
    transomBar.position.set(0, 2.5, 10.95);
    parent.add(portalFrameTop, portalPostL, portalPostR, transomGlass, transomBar);

    for (const side of [-1, 1] as const) {
      const doorPivot = new THREE.Group();
      doorPivot.position.set(side * 1.92, 0.24, 10.95);
      // Swung open ~58 degrees inward into the lobby so entrance path is unmistakably open!
      doorPivot.rotation.y = side * -1.02;

      const leafFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 2.25, 0.07)), bronzeMetalMat);
      leafFrame.position.set(side * -0.71, 1.12, 0);
      const leafGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 1.95, 0.09)), clearEntryGlassMat);
      leafGlass.position.set(side * -0.71, 1.12, 0);
      const pushBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.06, 0.16)), brassHandleMat);
      pushBar.position.set(side * -0.71, 1.05, 0);
      doorPivot.add(leafFrame, leafGlass, pushBar);
      parent.add(doorPivot);
    }
  };

  const root = new THREE.Group();
  root.name = 'BuildingB_Root';

  // ==================== 0. SUNLIT DAYLIGHT SKY DOME ====================
  const skyDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(185, 24, 16)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.skyDomeColor,
        side: THREE.BackSide,
        fog: false
      })
    )
  );
  skyDome.name = 'Campus_Sky_Dome';
  root.add(skyDome);

  // ==================== 1. CAMPUS GROUND, ENTRY WALKWAY & FOLIAGE ====================
  const campusGround = new THREE.Group();
  campusGround.name = 'Campus_Ground';

  const terrain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(140, 0.4, 90)), plazaMat);
  terrain.position.set(0, -0.25, 4);
  terrain.receiveShadow = true;
  campusGround.add(terrain);

  // Soft radial architectural contact shadow grounding Building B onto the plaza
  const contactPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(88, 32)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      })
    )
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.set(0, 0.015, 0);
  campusGround.add(contactPlane);

  const sidewalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(108, 0.16, 7.5)), sidewalkMat);
  sidewalk.position.set(0, 0.02, 16.5);
  sidewalk.receiveShadow = true;
  campusGround.add(sidewalk);

  const road = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(130, 0.06, 9.5)), roadMat);
  road.position.set(0, 0.01, 25.0);
  road.receiveShadow = true;
  campusGround.add(road);

  // Iconic Black & White Egyptian University Curb Stones
  const curbCount = 44;
  const curbGeo = trackGeo(new THREE.BoxGeometry(2.3, 0.22, 0.35));
  const curbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }));
  const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < curbCount; i++) {
    dummy.position.set(-50 + i * 2.35, 0.11, 20.2);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    curbInst.setMatrixAt(i, dummy.matrix);
    curbInst.setColorAt(i, new THREE.Color(i % 2 === 0 ? 0xf5f5f4 : 0x202020));
  }
  curbInst.instanceMatrix.needsUpdate = true;
  if (curbInst.instanceColor) curbInst.instanceColor.needsUpdate = true;
  curbInst.computeBoundingSphere();
  campusGround.add(curbInst);

  // Split West & East green lawns leaving an explicit paved central entrance path (x = -3.4..+3.4)
  for (const xBed of [-19.8, 19.8]) {
    const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(31.5, 0.16, 4.4)), grassMat);
    bed.position.set(xBed, 0.08, 14.7);
    bed.receiveShadow = true;
    campusGround.add(bed);
  }

  // Central Paved Entrance Approach Walkway + Curb Borders + Low Hedges + 4 Wide Granite Steps
  const entryWalkway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 0.12, 8.6)), sidewalkMat);
  entryWalkway.position.set(0, 0.06, 15.8);
  entryWalkway.receiveShadow = true;
  campusGround.add(entryWalkway);

  for (const sx of [-3.4, 3.4]) {
    const walkCurb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.2, 6.4)), sandstoneMat);
    walkCurb.position.set(sx, 0.1, 16.5);
    const hedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.72, 4.6)), hedgeMat);
    hedge.position.set(sx + (sx > 0 ? 0.55 : -0.55), 0.44, 15.8);
    hedge.castShadow = true;
    const bollard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.85, 10)), bronzeMetalMat);
    bollard.position.set(sx * 0.82, 0.48, 18.6);
    const bollardGlow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 10)), entryWarmMat);
    bollardGlow.position.set(sx * 0.82, 0.88, 18.6);
    campusGround.add(walkCurb, hedge, bollard, bollardGlow);
  }

  // 4 Wide Granite Entrance Steps leading cleanly up from front walkway (z = 13.4) to Lobby threshold (z = 11.1)
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.4, 0.09, 0.62)),
      stairStepMat
    );
    step.position.set(0, 0.06 + s * 0.055, 13.15 - s * 0.56);
    step.receiveShadow = true;
    campusGround.add(step);
  }

  // Front wooden Gazebo Pergola (visible in real photo)
  const gazebo = new THREE.Group();
  gazebo.position.set(14.5, 0.08, 15.2);
  const gazeboBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.2, 2.3, 0.18, 6)), sidewalkMat);
  gazebo.add(gazeboBase);
  for (let p = 0; p < 6; p++) {
    const ang = (p / 6) * Math.PI * 2;
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 2.6, 8)), deskMat);
    post.position.set(Math.cos(ang) * 1.8, 1.35, Math.sin(ang) * 1.8);
    post.castShadow = true;
    gazebo.add(post);
  }
  const gazeboRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.55, 1.1, 6)), deskMat);
  gazeboRoof.position.set(0, 3.1, 0);
  gazeboRoof.castShadow = true;
  gazebo.add(gazeboRoof);
  campusGround.add(gazebo);

  // Lush Multi-Cluster Campus Trees (matching real Building B courtyard trees)
  const treeCoords: Array<[number, number]> = [
    [-38, 16], [-31, 15.5], [-25, 16], [-16, 15.2], [-11.5, 16],
    [10.2, 15.8], [19, 15.6], [27, 16], [34, 15.5], [40, 16.2],
    [-42, -8], [42, -8], [-22, -14], [22, -14]
  ];
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.25, 2.0, 8));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d3428, roughness: 0.9 }));
  const canopyGeo = trackGeo(new THREE.IcosahedronGeometry(1.18, 2));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const canopiesA = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  const canopiesB = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  const canopiesC = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);

  treeCoords.forEach(([tx, tz], idx) => {
    const s = 0.85 + (idx % 4) * 0.1;
    dummy.position.set(tx, 1.0 * s, tz);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx - 0.35 * s, 2.25 * s, tz + 0.15 * s);
    dummy.scale.set(s * 1.15, s * 0.88, s * 1.15);
    dummy.updateMatrix();
    canopiesA.setMatrixAt(idx, dummy.matrix);
    canopiesA.setColorAt(idx, new THREE.Color().setHSL(0.27 + (idx % 3) * 0.014, 0.45, 0.20 + (idx % 3) * 0.02));

    dummy.position.set(tx + 0.42 * s, 2.4 * s, tz - 0.22 * s);
    dummy.scale.set(s * 0.95, s * 0.85, s * 0.95);
    dummy.updateMatrix();
    canopiesB.setMatrixAt(idx, dummy.matrix);
    canopiesB.setColorAt(idx, new THREE.Color().setHSL(0.28 + (idx % 3) * 0.012, 0.48, 0.24 + (idx % 4) * 0.02));

    dummy.position.set(tx, 3.05 * s, tz + 0.05 * s);
    dummy.scale.set(s * 0.82, s * 0.78, s * 0.82);
    dummy.updateMatrix();
    canopiesC.setMatrixAt(idx, dummy.matrix);
    canopiesC.setColorAt(idx, new THREE.Color().setHSL(0.26 + (idx % 3) * 0.014, 0.46, 0.27 + (idx % 3) * 0.02));
  });
  [trunks, canopiesA, canopiesB, canopiesC].forEach((inst) => {
    inst.castShadow = true;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  });
  if (canopiesA.instanceColor) canopiesA.instanceColor.needsUpdate = true;
  if (canopiesB.instanceColor) canopiesB.instanceColor.needsUpdate = true;
  if (canopiesC.instanceColor) canopiesC.instanceColor.needsUpdate = true;
  campusGround.add(trunks, canopiesA, canopiesB, canopiesC);

  // Street Lamp Poles along the front sidewalk
  for (const lx of [-24, -8, 8, 24]) {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 8)), bronzeMetalMat);
    pole.position.set(lx, 3.1, 19.3);
    pole.castShadow = true;
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 1.35)), bronzeMetalMat);
    arm.position.set(lx, 6.15, 19.9);
    const lampHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 0.12, 0.55)), ledPanelMat);
    lampHead.position.set(lx, 6.08, 20.45);
    campusGround.add(pole, arm, lampHead);
  }

  root.add(campusGround);

  // ==================== 2. FLOOR GROUPS (INDOOR ARCHITECTURE + WALK ENCLOSURES) ====================
  const floorEntries: FloorGroupEntry[] = [];
  const floorPickMeshes: THREE.Mesh[] = [];
  const solidCoreSlabGeo = trackGeo(createChamferedSlabGeometry(13.0, 11.0, 2.4, 0.24, false));
  const openCoreSlabGeo = trackGeo(createChamferedSlabGeometry(13.0, 11.0, 2.4, 0.24, true));
  const openCeilingGeo = trackGeo(createChamferedSlabGeometry(12.9, 10.9, 2.38, 0.14, true));
  const solidCeilingGeo = trackGeo(createChamferedSlabGeometry(13.3, 11.3, 2.5, 0.18, false));

  const registerPickSlab = (mesh: THREE.Mesh, floorId: FloorId) => {
    mesh.userData.floorId = floorId;
    floorPickMeshes.push(mesh);
  };

  // ---------- GROUND FLOOR (index 0, y = 0) ----------
  const gFloor = new THREE.Group();
  gFloor.position.y = FLOORS[0].elevationY;
  const gWalk = new THREE.Group();
  gWalk.visible = false;
  gFloor.add(gWalk);

  const gCoreSlab = new THREE.Mesh(solidCoreSlabGeo, terrazzoMat);
  gCoreSlab.receiveShadow = true;
  registerPickSlab(gCoreSlab, 'ground');
  gFloor.add(gCoreSlab);

  for (const dir of [-1, 1]) {
    const wingSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.5, 0.24, 17.0)), terrazzoMat);
    wingSlab.position.set(dir * 24.5, 0.12, 0);
    wingSlab.receiveShadow = true;
    registerPickSlab(wingSlab, 'ground');
    gFloor.add(wingSlab);
  }

  buildOpenEntranceDoubleDoors(gFloor);

  // Front offices (الجانب الأمامي): مكتب يمين الغربي + مكتب يمين الشرقي (رعاية الشباب)
  addWallWithDoor(gFloor, -7.8, 6.2, 6.8, 'x', innerWallMat, 1.4);
  addInteriorWall(gFloor, -4.4, 8.4, 0.18, 4.4, partitionMat);
  addFurnishedOffice(gFloor, -7.8, 8.2, 6.2, 3.6, -1);

  addWallWithDoor(gFloor, 8.0, 6.2, 7.0, 'x', innerWallMat, 1.4);
  addInteriorWall(gFloor, 4.4, 8.4, 0.18, 4.4, partitionMat);
  addFurnishedOffice(gFloor, 8.0, 8.2, 6.4, 3.6, -1);

  // Offset reception/security counter east of center so entry axis (x = -2.2..2.2) stays completely open
  addFurnishedOffice(gFloor, 3.2, 4.3, 2.6, 2.0, 1);

  // Back row (الجانب الشمالي): مكتب شمال الغربي + الحمامات في الوش + مكتب شمال الشرقي + قاعة المؤتمرات
  addWallWithDoor(gFloor, -7.6, -6.2, 5.8, 'x', innerWallMat, 1.3);
  addInteriorWall(gFloor, -4.5, -8.4, 0.18, 4.4, partitionMat);
  addFurnishedOffice(gFloor, -7.6, -8.2, 5.2, 3.6, 1);

  addWallWithDoor(gFloor, 0, -6.2, 5.2, 'x', innerWallMat, 1.4);
  const gWcPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.0, 0.05, 3.8)), restroomTileMat);
  gWcPad.position.set(0, 0.25, -8.3);
  gFloor.add(gWcPad);

  addWallWithDoor(gFloor, 4.8, -6.2, 4.2, 'x', innerWallMat, 1.2);
  addInteriorWall(gFloor, 7.0, -8.4, 0.18, 4.4, partitionMat);
  addFurnishedOffice(gFloor, 4.8, -8.2, 3.8, 3.4, 1);

  addWallWithDoor(gFloor, 9.8, -6.2, 5.2, 'x', innerWallMat, 1.4);
  const confTableG = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.78, 1.4)), woodMat);
  confTableG.position.set(9.8, 0.62, -8.2);
  gFloor.add(confTableG);

  // West Wing Ground Floor: 6 Simultaneous Translation Booths / Halls (قاعات الترجمة الفورية الإنجليزية والفرنسية)
  for (const bx of [-17.5, -23.5, -29.5]) {
    for (const bz of [-3.4, 3.4]) {
      addInteriorWall(gFloor, bx - 2.6, bz, 0.16, 4.8, partitionMat);
      addWallWithDoor(gFloor, bx, bz > 0 ? 1.0 : -1.0, 5.2, 'x', innerWallMat, 1.2);
      addFurnishedOffice(gFloor, bx, bz, 4.6, 3.8, bz > 0 ? -1 : 1);
    }
  }

  // East Wing Ground Floor: Central Faculty Library (المكتبة في وش البوابة)
  const libFloorG = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(19.5, 0.05, 13.6)), officeFloorMat);
  libFloorG.position.set(24.0, 0.25, 0);
  libFloorG.receiveShadow = true;
  gFloor.add(libFloorG);
  for (const lx of [18.0, 24.0, 30.0]) {
    const shelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 1.65, 5.4)), woodMat);
    shelf.position.set(lx, 1.05, -3.4);
    shelf.castShadow = true;
    const readTbl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.76, 1.45)), deskMat);
    readTbl.position.set(lx, 0.62, 3.2);
    readTbl.castShadow = true;
    gFloor.add(shelf, readTbl);
  }

  // Core side walls with open wing portals (بوابة يسار لبجوار السلم وبوابة يمين للمكتبة)
  for (const dir of [-1, 1]) {
    addInteriorWall(gFloor, dir * 12.8, -5.8, 0.22, 6.8, innerWallMat);
    addInteriorWall(gFloor, dir * 12.8, 5.8, 0.22, 6.8, innerWallMat);
    addWalkWallInfill(gWalk, dir * 12.8, -5.8, 0.22, 6.8);
    addWalkWallInfill(gWalk, dir * 12.8, 5.8, 0.22, 6.8);
  }

  const gStairW = buildStaircaseGroup(stairStepMat, bronzeMetalMat);
  gStairW.position.set(-5.8, 0.15, 0);
  const gStairE = buildStaircaseGroup(stairStepMat, bronzeMetalMat);
  gStairE.position.set(5.8, 0.15, 0);
  gFloor.add(gStairW, gStairE);

  const elevCore0 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.2, 2.2)), partitionMat);
  elevCore0.position.set(-1.8, 1.1, -4.2);
  const elevDoor0 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 1.8, 0.1)), bronzeMetalMat);
  elevDoor0.position.set(-1.8, 0.9, -3.08);
  gFloor.add(elevCore0, elevDoor0);
  addCorridorLighting(gFloor, gWalk, true);

  // Ground walk enclosure: real acoustic ceiling + full-height upper corridor walls
  const gCeiling = new THREE.Mesh(openCeilingGeo, ceilingMat);
  gCeiling.position.y = 3.92;
  gWalk.add(gCeiling);
  addWalkWallInfill(gWalk, -8.4, 6.2, 7.6, 0.18);
  addWalkWallInfill(gWalk, 8.4, 6.2, 7.6, 0.18);
  addWalkWallInfill(gWalk, -7.8, -6.2, 6.4, 0.18);
  addWalkWallInfill(gWalk, 4.5, -6.2, 11.4, 0.18);

  floorEntries.push({
    floorId: 'ground',
    index: 0,
    baseY: FLOORS[0].elevationY,
    group: gFloor,
    walkEnclosureGroup: gWalk
  });

  // ---------- FIRST FLOOR (index 1, y = 4.2) ----------
  const f1Floor = new THREE.Group();
  f1Floor.position.y = FLOORS[1].elevationY;
  const f1Walk = new THREE.Group();
  f1Walk.visible = false;
  f1Floor.add(f1Walk);

  const f1CoreSlab = new THREE.Mesh(openCoreSlabGeo, terrazzoMat);
  f1CoreSlab.receiveShadow = true;
  registerPickSlab(f1CoreSlab, 'first');
  f1Floor.add(f1CoreSlab);
  addStairwellGuardRails(f1Floor);

  const audMaterials = {
    floor: terrazzoMat,
    wood: woodMat,
    seat: audSeatMat,
    desk: deskMat,
    wall: sandstoneMat,
    metal: bronzeMetalMat
  };
  const eastAud = buildAmphitheaterWing('east', audMaterials);
  eastAud.position.y = -2.2;
  const westAud = buildAmphitheaterWing('west', audMaterials);
  westAud.position.y = -2.2;
  f1Floor.add(eastAud, westAud);

  // Invisible pick targets for East & West amphitheater floors
  for (const dir of [-1, 1]) {
    const audPick = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(22.0, 0.16, 15.0)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    audPick.position.set(dir * 24.5, 0.1, 0);
    registerPickSlab(audPick, 'first');
    f1Floor.add(audPick);
  }

  // First Floor South (الطرقة الأمامية): مكتب التأمين (غرب) + الكانتين (شرق)
  addWallWithDoor(f1Floor, -8.2, 6.2, 6.8, 'x', innerWallMat, 1.4);
  addInteriorWall(f1Floor, -4.6, 8.4, 0.18, 4.4, partitionMat);
  addFurnishedOffice(f1Floor, -8.2, 8.0, 5.6, 3.2, -1);

  addWallWithDoor(f1Floor, 4.2, 6.2, 7.2, 'x', innerWallMat, 1.6);
  const canteenCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.85, 1.2)), woodMat);
  canteenCounter.position.set(4.2, 0.65, 8.2);
  f1Floor.add(canteenCounter);

  // First Floor North: حمامات بنات (-9.2), حمامات أولاد (-4.6), مرسم الخرائط (+0.4)
  addWallWithDoor(f1Floor, -9.2, -6.2, 4.4, 'x', innerWallMat, 1.2);
  addInteriorWall(f1Floor, -6.9, -8.4, 0.18, 4.4, partitionMat);
  addWallWithDoor(f1Floor, -4.6, -6.2, 4.4, 'x', innerWallMat, 1.2);
  addInteriorWall(f1Floor, -2.2, -8.4, 0.18, 4.4, partitionMat);
  addWallWithDoor(f1Floor, 0.6, -6.2, 5.2, 'x', innerWallMat, 1.4);
  const draftTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.82, 1.6)), deskMat);
  draftTable.position.set(0.6, 0.65, -8.2);
  f1Floor.add(draftTable);

  for (const wx of [-9.2, -4.6]) {
    const wcPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.05, 3.8)), restroomTileMat);
    wcPad.position.set(wx, 0.25, -8.3);
    f1Floor.add(wcPad);
  }

  // East Wing Front Strip (بجوار مدرج د. عادل السعدني): مكتب المعيدين، مكتب د. عادل السعدني، مكتب د. محمد رشاد
  const eastOfficeFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.6, 0.24, 4.4)), officeFloorMat);
  eastOfficeFloor.position.set(24.5, 0.12, 5.7);
  eastOfficeFloor.receiveShadow = true;
  f1Floor.add(eastOfficeFloor);
  buildOfficeRow(f1Floor, [16.5, 22.2, 28.0], 5.5, 5.8, 3.6, -1);

  const f1StairW = buildStaircaseGroup(stairStepMat, bronzeMetalMat);
  f1StairW.position.set(-5.8, 0.15, 0);
  const f1StairE = buildStaircaseGroup(stairStepMat, bronzeMetalMat);
  f1StairE.position.set(5.8, 0.15, 0);
  f1Floor.add(f1StairW, f1StairE);

  const elevCore1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.2, 2.2)), partitionMat);
  elevCore1.position.set(-1.8, 1.1, -4.2);
  f1Floor.add(elevCore1);
  addCorridorLighting(f1Floor, f1Walk, true);

  // First floor walk enclosure (ceiling + wing theater ceilings + upper corridor walls)
  const f1Ceiling = new THREE.Mesh(openCeilingGeo, ceilingMat);
  f1Ceiling.position.y = 3.92;
  f1Walk.add(f1Ceiling);
  addWalkWallInfill(f1Walk, -1.6, 6.2, 18.0, 0.18);
  addWalkWallInfill(f1Walk, 0.8, -6.2, 20.4, 0.18);
  for (const dir of [-1, 1]) {
    const audCeil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.6, 0.16, 15.8)), ceilingMat);
    audCeil.position.set(dir * 24.5, 4.15, 0);
    f1Walk.add(audCeil);
  }

  floorEntries.push({
    floorId: 'first',
    index: 1,
    baseY: FLOORS[1].elevationY,
    group: f1Floor,
    walkEnclosureGroup: f1Walk
  });

  // ---------- SECOND FLOOR (index 2, y = 8.4) ----------
  const f2Floor = new THREE.Group();
  f2Floor.position.y = FLOORS[2].elevationY;
  const f2Walk = new THREE.Group();
  f2Walk.visible = false;
  f2Floor.add(f2Walk);

  const f2CoreSlab = new THREE.Mesh(openCoreSlabGeo, terrazzoMat);
  f2CoreSlab.receiveShadow = true;
  registerPickSlab(f2CoreSlab, 'second');
  f2Floor.add(f2CoreSlab);
  addStairwellGuardRails(f2Floor);

  // East & West Wing Roof Terraces with Hollow Skylight Monitors
  for (const dir of [-1, 1]) {
    const innerTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.0, 0.24, 17.0)), sidewalkMat);
    innerTerrace.position.set(dir * 17.5, 0.1, 0);
    const outerTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 0.24, 17.0)), sidewalkMat);
    outerTerrace.position.set(dir * 32.0, 0.1, 0);
    const northTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.24, 5.5)), sidewalkMat);
    northTerrace.position.set(dir * 24.8, 0.1, -5.75);
    const southTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.24, 5.5)), sidewalkMat);
    southTerrace.position.set(dir * 24.8, 0.1, 5.75);

    const cx = dir * 24.8;
    const curbN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.6, 0.3)), sandstoneMat);
    curbN.position.set(cx, 0.42, -2.85);
    const curbS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.6, 0.3)), sandstoneMat);
    curbS.position.set(cx, 0.42, 2.85);
    const curbW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.6, 5.4)), sandstoneMat);
    curbW.position.set(cx - 2.75, 0.42, 0);
    const curbE = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.6, 5.4)), sandstoneMat);
    curbE.position.set(cx + 2.75, 0.42, 0);
    const mullionX = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.4, 0.14, 0.14)), bronzeMetalMat);
    mullionX.position.set(cx, 0.72, 0);
    const mullionZ = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, 5.4)), bronzeMetalMat);
    mullionZ.position.set(cx, 0.72, 0);
    const skylightGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.3, 0.08, 5.4)), skylightGlassMat);
    skylightGlass.position.set(cx, 0.72, 0);

    for (const zPar of [-8.4, 8.4]) {
      const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.2, 0.95, 0.24)), sandstoneMat);
      parapet.position.set(dir * 24.6, 0.5, zPar);
      f2Floor.add(parapet);
    }
    const endParapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.95, 17.0)), sandstoneMat);
    endParapet.position.set(dir * 36.2, 0.5, 0);

    f2Floor.add(
      innerTerrace,
      outerTerrace,
      northTerrace,
      southTerrace,
      curbN,
      curbS,
      curbW,
      curbE,
      mullionX,
      mullionZ,
      skylightGlass,
      endParapet
    );
  }

  // West Wing Bays (مجلس الكلية / قسم الاستحقاقات شمالاً، قسم التاريخ / القياس والتقويم جنوباً)
  // & East Wing Bays (مكتب أ.د/ عميد الكلية / الدعم الأكاديمي شمالاً، التحول الرقمي / اللغة الصينية جنوباً)
  // leaving the center (x in [-3.7, +3.7]) completely open for بهو وممرات الدور الثاني علوي
  buildOfficeRow(f2Floor, [-9.1, -5.5], 3.6, 8.4, 3.8, -1);
  buildOfficeRow(f2Floor, [5.5, 9.1], 3.6, 8.4, 3.8, -1);
  buildOfficeRow(f2Floor, [-9.1, -5.5], 3.6, -8.4, 3.8, 1);
  buildOfficeRow(f2Floor, [5.5, 9.1], 3.6, -8.4, 3.8, 1);

  const f2StairW = buildStaircaseGroup(stairStepMat, bronzeMetalMat);
  f2StairW.position.set(-5.8, 0.15, 0);
  const f2StairE = buildStaircaseGroup(stairStepMat, bronzeMetalMat);
  f2StairE.position.set(5.8, 0.15, 0);
  f2Floor.add(f2StairW, f2StairE);

  const elevCore2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.2, 2.2)), partitionMat);
  elevCore2.position.set(-1.8, 1.1, -4.2);
  f2Floor.add(elevCore2);
  addCorridorLighting(f2Floor, f2Walk, false);

  const f2Ceiling = new THREE.Mesh(openCeilingGeo, ceilingMat);
  f2Ceiling.position.y = 3.92;
  f2Walk.add(f2Ceiling);
  addWalkWallInfill(f2Walk, -7.3, 6.5, 7.2, 0.18);
  addWalkWallInfill(f2Walk, 7.3, 6.5, 7.2, 0.18);
  addWalkWallInfill(f2Walk, -7.3, -6.5, 7.2, 0.18);
  addWalkWallInfill(f2Walk, 7.3, -6.5, 7.2, 0.18);

  floorEntries.push({
    floorId: 'second',
    index: 2,
    baseY: FLOORS[2].elevationY,
    group: f2Floor,
    walkEnclosureGroup: f2Walk
  });

  // ---------- THIRD FLOOR (index 3, y = 12.6) ----------
  const f3Floor = new THREE.Group();
  f3Floor.position.y = FLOORS[3].elevationY;
  const f3Walk = new THREE.Group();
  f3Walk.visible = false;
  f3Floor.add(f3Walk);

  const f3CoreSlab = new THREE.Mesh(openCoreSlabGeo, terrazzoMat);
  f3CoreSlab.receiveShadow = true;
  registerPickSlab(f3CoreSlab, 'third');
  f3Floor.add(f3CoreSlab);
  addStairwellGuardRails(f3Floor);

  // West Bays (وكيل الدراسات العليا والبيئة والمكاتب المساعدة) & East Bays (وكيل التعليم وأمين الكلية والكنترولات والفرنسية)
  // leaving the center (x in [-3.7, +3.7]) completely open for بهو وممرات الدور الثالث علوي
  buildOfficeRow(f3Floor, [-9.1, -5.5], 3.6, 8.4, 3.8, -1);
  buildOfficeRow(f3Floor, [5.5, 9.1], 3.6, 8.4, 3.8, -1);
  buildOfficeRow(f3Floor, [-9.1, -5.5], 3.6, -8.4, 3.8, 1);
  buildOfficeRow(f3Floor, [5.5, 9.1], 3.6, -8.4, 3.8, 1);

  const elevCore3 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.2, 2.2)), partitionMat);
  elevCore3.position.set(-1.8, 1.1, -4.2);
  f3Floor.add(elevCore3);
  addCorridorLighting(f3Floor, f3Walk, false);

  const f3Ceiling = new THREE.Mesh(solidCeilingGeo, ceilingMat);
  f3Ceiling.position.y = 3.92;
  f3Walk.add(f3Ceiling);
  addWalkWallInfill(f3Walk, -7.3, 6.5, 7.2, 0.18);
  addWalkWallInfill(f3Walk, 7.3, 6.5, 7.2, 0.18);
  addWalkWallInfill(f3Walk, -7.3, -6.5, 7.2, 0.18);
  addWalkWallInfill(f3Walk, 7.3, -6.5, 7.2, 0.18);

  // Rooftop slab / crown cap (overhanging 3rd floor parapet)
  const roofCapGroup = new THREE.Group();
  const roofSlab = new THREE.Mesh(
    trackGeo(createChamferedSlabGeometry(13.65, 11.65, 2.55, 0.36, false)),
    sandstoneMat
  );
  roofSlab.position.y = 4.0;
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  roofCapGroup.add(roofSlab);

  const roofParapetS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.8, 0.9, 0.28)), sandstoneMat);
  roofParapetS.position.set(0, 4.5, 11.45);
  const roofParapetN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.8, 0.9, 0.28)), sandstoneMat);
  roofParapetN.position.set(0, 4.5, -11.45);
  roofCapGroup.add(roofParapetS, roofParapetN);

  const signPlaqueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.signagePlaque,
      roughness: 0.32,
      metalness: 0.25
    })
  );
  const signPlaque = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 1.45, 0.22)),
    signPlaqueMat
  );
  signPlaque.position.set(0, 4.65, 11.68);
  roofCapGroup.add(signPlaque);

  f3Floor.add(roofCapGroup);
  floorEntries.push({
    floorId: 'third',
    index: 3,
    baseY: FLOORS[3].elevationY,
    group: f3Floor,
    walkEnclosureGroup: f3Walk,
    roofMesh: roofCapGroup
  });

  floorEntries.forEach((f) => root.add(f.group));

  // ==================== 3. AUTHENTIC EXTERIOR SHELL (MATCHING PHOTO) ====================
  const exteriorShellGroup = new THREE.Group();
  exteriorShellGroup.name = 'Exterior_Shell';

  // A. Central Core Lower 3 Levels (y = 0..12.6m)
  for (const zFace of [11.0, -11.0]) {
    const zSign = zFace > 0 ? 1 : -1;

    // 5 Proud Vertical Cream Sandstone Piers (front center pier starts above portico canopy so doorway stays open)
    for (const px of [-9.6, -4.8, 0, 4.8, 9.6]) {
      const isFrontCenterPier = zSign > 0 && px === 0;
      const pierH = isFrontCenterPier ? 8.55 : 12.6;
      const pierY = isFrontCenterPier ? 8.32 : 6.3;
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, pierH, 0.56)), sandstoneMat);
      pier.position.set(px, pierY, zFace + zSign * 0.06);
      pier.castShadow = true;
      exteriorShellGroup.add(pier);
    }

    // Horizontal cream floor band beams
    for (const yBeam of [4.12, 8.32, 12.45]) {
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20.0, 0.42, 0.38)), sandstoneMat);
      beam.position.set(0, yBeam, zFace + zSign * 0.02);
      exteriorShellGroup.add(beam);
    }

    // Terracotta recessed brick spandrels + divided-light windows
    const bayCentersX = [-7.2, -2.4, 2.4, 7.2];
    for (const levelIdx of [0, 1, 2]) {
      const baseFloorY = levelIdx * FLOOR_HEIGHT;
      for (const bx of bayCentersX) {
        // Leave central front ground bay (x = -2.4..2.4, y = 0..4.2) PHYSICALLY OPEN for Main Entrance Doors!
        if (zSign > 0 && levelIdx === 0 && Math.abs(bx) < 3.0) {
          // Flanking terracotta cheeks beside the 4.2m entrance portal
          for (const side of [-1, 1]) {
            const cheek = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(1.3, 3.85, 0.24)),
              terracottaMat
            );
            cheek.position.set(side * 2.85, 1.92, zFace - zSign * 0.08);
            exteriorShellGroup.add(cheek);
          }
          continue;
        }

        // Recessed terracotta masonry panel
        const terraPanel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(4.18, 1.55, 0.22)),
          terracottaMat
        );
        terraPanel.position.set(bx, baseFloorY + 0.85, zFace - zSign * 0.1);
        exteriorShellGroup.add(terraPanel);

        // Cream window sill
        const sill = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(4.12, 0.14, 0.32)),
          sandstoneMat
        );
        sill.position.set(bx, baseFloorY + 1.66, zFace - zSign * 0.04);
        exteriorShellGroup.add(sill);

        // Dark-bronze window + 3 vertical mullions
        const winGlass = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(3.96, 1.95, 0.12)),
          glassMat
        );
        winGlass.position.set(bx, baseFloorY + 2.7, zFace - zSign * 0.12);
        exteriorShellGroup.add(winGlass);

        for (const mx of [-1.98, -0.66, 0.66, 1.98]) {
          const mullion = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.08, 2.0, 0.16)),
            bronzeMetalMat
          );
          mullion.position.set(bx + mx, baseFloorY + 2.7, zFace - zSign * 0.1);
          exteriorShellGroup.add(mullion);
        }
        const transomBar = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(4.0, 0.08, 0.16)),
          bronzeMetalMat
        );
        transomBar.position.set(bx, baseFloorY + 3.05, zFace - zSign * 0.1);
        exteriorShellGroup.add(transomBar);
      }
    }
  }

  // B. Solid Cream 45° Chamfered Corners (Floors 0–2) with Raised Terracotta Octagon-Arch Relief Panels
  for (const dir of [-1, 1]) {
    for (const zDir of [-1, 1]) {
      const ang = dir * zDir * (Math.PI / 4);
      const chamferWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.48, 12.6, 0.34)), sandstoneMat);
      chamferWall.position.set(dir * 11.8, 6.3, zDir * 9.8);
      chamferWall.rotation.y = ang;
      chamferWall.castShadow = true;

      // Raised terracotta relief frame across floors 1–2 (exact signature motif from photo!)
      const chamferTerra = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 5.4, 0.42)), terracottaMat);
      chamferTerra.position.set(dir * 11.84, 6.5, zDir * 9.84);
      chamferTerra.rotation.y = ang;

      const chamferInnerTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.68, 4.9, 0.46)), sandstoneMat);
      chamferInnerTrim.position.set(dir * 11.85, 6.5, zDir * 9.85);
      chamferInnerTrim.rotation.y = ang;

      const chamferCoreTerra = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 4.7, 0.48)), terracottaMat);
      chamferCoreTerra.position.set(dir * 11.86, 6.5, zDir * 9.86);
      chamferCoreTerra.rotation.y = ang;

      exteriorShellGroup.add(chamferWall, chamferTerra, chamferInnerTrim, chamferCoreTerra);
    }
  }

  // C. Overhanging 3rd Floor Octagonal Crown (y = 12.6..17.2m, projecting +0.55m outward!)
  const crownSoffit = new THREE.Mesh(
    trackGeo(createChamferedSlabGeometry(13.6, 11.6, 2.55, 0.34, false)),
    sandstoneMat
  );
  crownSoffit.position.y = 12.48;
  crownSoffit.castShadow = true;
  exteriorShellGroup.add(crownSoffit);

  // Lower apron wall + panoramic ribbon glass + upper parapet on Front & Back of 3rd floor
  for (const zFace of [11.52, -11.52]) {
    const zSign = zFace > 0 ? 1 : -1;
    const apron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.1, 0.95, 0.28)), sandstoneMat);
    apron.position.set(0, 13.05, zFace);
    const ribbonGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.0, 1.85, 0.14)), glassMat);
    ribbonGlass.position.set(0, 14.42, zFace - zSign * 0.08);
    const parapetTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.2, 1.85, 0.3)), sandstoneMat);
    parapetTop.position.set(0, 16.2, zFace);
    exteriorShellGroup.add(apron, ribbonGlass, parapetTop);

    for (let mx = -10.4; mx <= 10.4; mx += 1.73) {
      const mullion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.9, 0.18)), bronzeMetalMat);
      mullion.position.set(mx, 14.42, zFace - zSign * 0.05);
      exteriorShellGroup.add(mullion);
    }
  }

  // Overhanging 3rd floor East & West side walls + panoramic strip glass
  for (const dir of [-1, 1]) {
    const sideLower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 4.9, 18.2)), sandstoneMat);
    sideLower.position.set(dir * 12.95, 10.85, 0);
    const crownSideApron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.95, 18.2)), sandstoneMat);
    crownSideApron.position.set(dir * 13.5, 13.05, 0);
    const crownSideGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.85, 18.0)), glassMat);
    crownSideGlass.position.set(dir * 13.42, 14.42, 0);
    const crownSideTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 1.85, 18.3)), sandstoneMat);
    crownSideTop.position.set(dir * 13.5, 16.2, 0);
    exteriorShellGroup.add(sideLower, crownSideApron, crownSideGlass, crownSideTop);

    // 45° Overhanging Crown Corner Windows + Apron + Top Fascia
    for (const zDir of [-1, 1]) {
      const ang = dir * zDir * (Math.PI / 4);
      const cApron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.68, 0.95, 0.3)), sandstoneMat);
      cApron.position.set(dir * 12.32, 13.05, zDir * 10.32);
      cApron.rotation.y = ang;
      const cWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 1.85, 0.16)), glassMat);
      cWin.position.set(dir * 12.26, 14.42, zDir * 10.26);
      cWin.rotation.y = ang;
      const cMullion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 1.9, 0.22)), bronzeMetalMat);
      cMullion.position.set(dir * 12.28, 14.42, zDir * 10.28);
      cMullion.rotation.y = ang;
      const cTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.72, 1.85, 0.32)), sandstoneMat);
      cTop.position.set(dir * 12.32, 16.2, zDir * 10.32);
      cTop.rotation.y = ang;
      exteriorShellGroup.add(cApron, cWin, cMullion, cTop);
    }
  }

  // Exterior AC condenser boxes mounted beneath central windows (matching photo)
  for (const yAc of [5.38, 9.58, 13.38]) {
    for (const xAc of [-7.4, -2.5, 2.5, 7.4]) {
      const acBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.52, 0.34)), acUnitMat);
      acBox.position.set(xAc, yAc, yAc > 12 ? 11.68 : 11.12);
      exteriorShellGroup.add(acBox);
    }
  }

  // D. Main Entrance Portico Canopy & Illuminated Threshold Sign
  const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.38, 3.2)), sandstoneMat);
  canopy.position.set(0, 3.85, 12.35);
  canopy.castShadow = true;
  const canopyColL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 3.85, 0.44)), sandstoneMat);
  canopyColL.position.set(-3.1, 1.92, 13.55);
  canopyColL.castShadow = true;
  const canopyColR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 3.85, 0.44)), sandstoneMat);
  canopyColR.position.set(3.1, 1.92, 13.55);
  canopyColR.castShadow = true;
  const canopyDownlight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.08, 0.4)), ledPanelMat);
  canopyDownlight.position.set(0, 3.63, 12.4);
  const entryLintelPlaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.56, 0.14)), bronzeMetalMat);
  entryLintelPlaque.position.set(0, 3.92, 13.98);
  const entryLintelAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 0.12, 0.16)), brassHandleMat);
  entryLintelAccent.position.set(0, 4.12, 14.0);
  exteriorShellGroup.add(canopy, canopyColL, canopyColR, canopyDownlight, entryLintelPlaque, entryLintelAccent);

  // E. East & West Auditorium Wings (7 Deep Fins + Trapezoidal Terracotta Eyebrow Lintels)
  const finPositions: Array<[number, number]> = [];
  for (const dir of [-1, 1]) {
    for (let b = 0; b < 7; b++) {
      const xFin = dir * (14.4 + b * 3.48);
      finPositions.push([xFin, 8.65]);
      finPositions.push([xFin, -8.65]);
    }
  }
  const finGeo = trackGeo(new THREE.BoxGeometry(0.56, 8.8, 1.35));
  const finInst = new THREE.InstancedMesh(finGeo, sandstoneMat, finPositions.length);
  finPositions.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, 4.4, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    finInst.setMatrixAt(idx, dummy.matrix);
  });
  finInst.castShadow = true;
  finInst.receiveShadow = true;
  finInst.instanceMatrix.needsUpdate = true;
  finInst.computeBoundingSphere();
  exteriorShellGroup.add(finInst);

  const eyebrowGeo = trackGeo(createTrapezoidLintelGeometry(2.88, 0.44, 0.24));

  for (const dir of [-1, 1]) {
    for (const zSide of [-8.22, 8.22]) {
      const lowerWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.0, 1.9, 0.26)), sandstoneMat);
      lowerWall.position.set(dir * 24.8, 0.95, zSide);
      const midBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.0, 1.9, 0.26)), sandstoneMat);
      midBand.position.set(dir * 24.8, 4.2, zSide);
      const topBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.4, 1.15, 0.45)), sandstoneMat);
      topBeam.position.set(dir * 24.8, 8.22, zSide);
      exteriorShellGroup.add(lowerWall, midBand, topBeam);

      for (let b = 0; b < 6; b++) {
        const bx = dir * (16.14 + b * 3.48);
        // Ground wing bay window + trapezoidal terracotta eyebrow
        const wingGlass1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.88, 1.28, 0.12)), glassMat);
        wingGlass1.position.set(bx, 2.52, zSide * 0.985);
        const brow1 = new THREE.Mesh(eyebrowGeo, terracottaMat);
        brow1.position.set(bx, 3.16, zSide * 0.995);

        // Upper wing bay window + trapezoidal terracotta eyebrow + AC unit below sill
        const wingGlass2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.88, 1.85, 0.12)), glassMat);
        wingGlass2.position.set(bx, 6.08, zSide * 0.985);
        const brow2 = new THREE.Mesh(eyebrowGeo, terracottaMat);
        brow2.position.set(bx, 7.02, zSide * 0.995);

        const mMid1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 1.3, 0.15)), bronzeMetalMat);
        mMid1.position.set(bx, 2.52, zSide * 0.99);
        const mMid2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 1.88, 0.15)), bronzeMetalMat);
        mMid2.position.set(bx, 6.08, zSide * 0.99);

        exteriorShellGroup.add(wingGlass1, brow1, wingGlass2, brow2, mMid1, mMid2);

        if (zSide > 0 && b % 2 === 1) {
          const wingAc = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.5, 0.3)), acUnitMat);
          wingAc.position.set(bx, 4.55, zSide + 0.22);
          exteriorShellGroup.add(wingAc);
        }
      }
    }
  }

  root.add(exteriorShellGroup);

  // ==================== 4. INTERACTIVE 3D CUTE GIRL MARKERS (STATIC + CUSTOM) ====================
  const staticPins: RoomPinEntry[] = [];
  const customPins: RoomPinEntry[] = [];
  const customPinsGroup = new THREE.Group();
  customPinsGroup.name = 'Custom_Room_Pins';
  root.add(customPinsGroup);

  const interactables: THREE.Object3D[] = [];

  // Shared cute girl character geometries (bottom-center pivoted at y = 0)
  const pedestalGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.44, 0.08, 16));
  const skirtGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.34, 0.56, 14));
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 12));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12));
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.038, 0.34, 8));
  const headGeo = trackGeo(new THREE.SphereGeometry(0.22, 16, 14));
  const hairCapGeo = trackGeo(new THREE.SphereGeometry(0.238, 14, 12));
  const hairBackGeo = trackGeo(new THREE.SphereGeometry(0.22, 12, 12));
  const bunGeo = trackGeo(new THREE.SphereGeometry(0.105, 10, 10));
  const bowWingGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.08, 0.05));
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
  const cheekGeo = trackGeo(new THREE.SphereGeometry(0.042, 8, 8));
  const pinRingGeo = trackGeo(new THREE.RingGeometry(0.52, 0.72, 24));
  const hitGeo = trackGeo(new THREE.CylinderGeometry(0.82, 0.82, 2.05, 12));

  // Architectural GIS pin geometries for standard rooms (clean, non-toy markers)
  const archPlinthGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.32, 0.07, 18));
  const archStemGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.74, 10));
  const archCapGeo = trackGeo(new THREE.OctahedronGeometry(0.20, 0));
  const archCollarGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.025, 8, 20));

  const hitMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8d4ba, roughness: 0.55, metalness: 0.02 }));
  const hairDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x291d18, roughness: 0.65, metalness: 0.06 }));
  const hairChestnutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.62, metalness: 0.05 }));
  const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15, metalness: 0.1 }));
  const blushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.7, metalness: 0.0 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.05 }));
  const pedestalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.45, metalness: 0.08 }));
  const archStemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.32, metalness: 0.58 }));

  const createCharacterNameplate = (label: string, accentHex: string): THREE.Sprite => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);

    // Rounded pill background
    ctx.fillStyle = 'rgba(28, 25, 23, 0.92)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(16, 18, c.width - 32, c.height - 36, 44);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FAF8F4';
    ctx.font = '700 46px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, c.width / 2, c.height / 2 + 2);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
      depthWrite: false
    });
    disposables.push(tex, spriteMat);
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2.35, 0.58, 1);
    return sprite;
  };

  const DOCTOR_PORTRAIT_URLS: Record<string, string> = {
    'dr-adel-office': '/assets/aistudio/image_13f9e7b6.png',
    'dr-rashad-office': '/assets/aistudio/image_9a8263c5.png',
    'dean-office': '/assets/aistudio/image_64417625.png'
  };

  const createDoctorPortraitSprite = (imgUrl: string, accentHex: string): THREE.Sprite => {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const cx = c.width / 2;
    const cy = c.height / 2;
    const r = 82;

    const drawFrame = (loadedImg?: HTMLImageElement) => {
      ctx.clearRect(0, 0, c.width, c.height);

      // Soft shadow disc
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy + 4, r + 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fill();
      ctx.restore();

      // White circular backdrop
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      if (loadedImg && loadedImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
        ctx.clip();
        const iw = loadedImg.naturalWidth;
        const ih = loadedImg.naturalHeight;
        const scale = Math.max((r * 2) / iw, (r * 2) / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        ctx.drawImage(loadedImg, cx - dw / 2, cy - dh * 0.42, dw, dh);
        ctx.restore();
      }

      // Crisp accent ring border
      ctx.beginPath();
      ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 5;
      ctx.stroke();
    };

    drawFrame();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const img = new Image();
    img.onload = () => {
      drawFrame(img);
      tex.needsUpdate = true;
      onAssetLoaded?.();
    };
    img.src = imgUrl;

    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
      depthWrite: false
    });
    disposables.push(tex, spriteMat);
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(1.65, 1.65, 1);
    return sprite;
  };

  const buildSingleCuteGirl = (
    dressHex: number,
    bowHex: number,
    hairStyle: 'buns' | 'ponytail' | 'bob',
    hairMaterial: THREE.Material,
    trackMatsList: THREE.Material[]
  ): THREE.Group => {
    const girl = new THREE.Group();

    const dressMat = new THREE.MeshStandardMaterial({
      color: dressHex,
      emissive: dressHex,
      emissiveIntensity: 0.14,
      roughness: 0.45,
      metalness: 0.08
    });
    const bowMat = new THREE.MeshStandardMaterial({
      color: bowHex,
      emissive: bowHex,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.12
    });
    trackMatsList.push(dressMat, bowMat);

    const skirt = new THREE.Mesh(skirtGeo, dressMat);
    skirt.position.y = 0.36;
    skirt.castShadow = true;

    const torso = new THREE.Mesh(torsoGeo, dressMat);
    torso.position.y = 0.72;
    torso.castShadow = true;

    const collar = new THREE.Mesh(collarGeo, whiteTrimMat);
    collar.position.y = 0.85;

    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.21, 0.68, 0.03);
    armL.rotation.z = 0.36;
    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.21, 0.68, 0.03);
    armR.rotation.z = -0.36;

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.07;
    head.castShadow = true;

    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.075, 1.08, 0.19);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.075, 1.08, 0.19);

    const cheekL = new THREE.Mesh(cheekGeo, blushMat);
    cheekL.scale.set(1.2, 0.65, 0.5);
    cheekL.position.set(-0.115, 1.01, 0.175);
    const cheekR = new THREE.Mesh(cheekGeo, blushMat);
    cheekR.scale.set(1.2, 0.65, 0.5);
    cheekR.position.set(0.115, 1.01, 0.175);

    const hairCap = new THREE.Mesh(hairCapGeo, hairMaterial);
    hairCap.position.set(0, 1.11, -0.035);
    hairCap.scale.set(1.02, 0.96, 1.04);

    const hairBack = new THREE.Mesh(hairBackGeo, hairMaterial);
    hairBack.position.set(0, 0.96, -0.14);
    hairBack.scale.set(1.05, 1.12, 0.72);

    girl.add(skirt, torso, collar, armL, armR, head, eyeL, eyeR, cheekL, cheekR, hairCap, hairBack);

    if (hairStyle === 'buns') {
      const bunL = new THREE.Mesh(bunGeo, hairMaterial);
      bunL.position.set(-0.2, 1.29, -0.02);
      const bunR = new THREE.Mesh(bunGeo, hairMaterial);
      bunR.position.set(0.2, 1.29, -0.02);
      const bowL = new THREE.Mesh(bowWingGeo, bowMat);
      bowL.position.set(-0.07, 1.33, 0.08);
      bowL.rotation.z = 0.25;
      const bowR = new THREE.Mesh(bowWingGeo, bowMat);
      bowR.position.set(0.07, 1.33, 0.08);
      bowR.rotation.z = -0.25;
      girl.add(bunL, bunR, bowL, bowR);
    } else if (hairStyle === 'ponytail') {
      const pony = new THREE.Mesh(bunGeo, hairMaterial);
      pony.scale.set(0.95, 1.65, 0.95);
      pony.position.set(0, 1.15, -0.26);
      const bowL = new THREE.Mesh(bowWingGeo, bowMat);
      bowL.position.set(-0.07, 1.34, 0.04);
      bowL.rotation.z = 0.22;
      const bowR = new THREE.Mesh(bowWingGeo, bowMat);
      bowR.position.set(0.07, 1.34, 0.04);
      bowR.rotation.z = -0.22;
      girl.add(pony, bowL, bowR);
    } else {
      const sideBun = new THREE.Mesh(bunGeo, hairMaterial);
      sideBun.position.set(0.18, 1.28, -0.02);
      const bowL = new THREE.Mesh(bowWingGeo, bowMat);
      bowL.position.set(0.12, 1.32, 0.08);
      bowL.rotation.z = -0.35;
      girl.add(sideBun, bowL);
    }

    return girl;
  };

  // Shared male faculty suit/trousers/shirt geometries
  const maleLegGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.058, 0.46, 10));
  const maleShoeGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.06, 0.16));
  const maleJacketGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.22));
  const maleShirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.36, 0.23));
  const maleTieGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.28, 0.04));
  const maleHairTopGeo = trackGeo(new THREE.SphereGeometry(0.225, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const maleMustacheGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.035, 0.04));
  const trousersMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.05 }));
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.12 }));
  const shirtWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.02 }));
  const hairSilverMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.58, metalness: 0.08 }));

  const buildSingleMaleFigure = (
    suitHex: number,
    tieHex: number,
    shirtMatChoice: THREE.Material,
    hairMaterial: THREE.Material,
    hasMustache: boolean,
    trackMatsList: THREE.Material[]
  ): THREE.Group => {
    const man = new THREE.Group();

    const suitMat = new THREE.MeshStandardMaterial({
      color: suitHex,
      emissive: suitHex,
      emissiveIntensity: 0.1,
      roughness: 0.52,
      metalness: 0.08
    });
    const tieMat = new THREE.MeshStandardMaterial({
      color: tieHex,
      emissive: tieHex,
      emissiveIntensity: 0.18,
      roughness: 0.36,
      metalness: 0.12
    });
    trackMatsList.push(suitMat, tieMat);

    const legL = new THREE.Mesh(maleLegGeo, trousersMat);
    legL.position.set(-0.09, 0.27, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(maleLegGeo, trousersMat);
    legR.position.set(0.09, 0.27, 0);
    legR.castShadow = true;

    const shoeL = new THREE.Mesh(maleShoeGeo, shoeMat);
    shoeL.position.set(-0.09, 0.05, 0.03);
    const shoeR = new THREE.Mesh(maleShoeGeo, shoeMat);
    shoeR.position.set(0.09, 0.05, 0.03);

    const jacket = new THREE.Mesh(maleJacketGeo, suitMat);
    jacket.position.y = 0.7;
    jacket.castShadow = true;

    const shirt = new THREE.Mesh(maleShirtGeo, shirtMatChoice);
    shirt.position.set(0, 0.72, 0.01);

    const tie = new THREE.Mesh(maleTieGeo, tieMat);
    tie.position.set(0, 0.72, 0.12);

    const armL = new THREE.Mesh(armGeo, suitMat);
    armL.scale.set(1.3, 1.08, 1.3);
    armL.position.set(-0.23, 0.69, 0.01);
    armL.rotation.z = 0.18;
    const armR = new THREE.Mesh(armGeo, suitMat);
    armR.scale.set(1.3, 1.08, 1.3);
    armR.position.set(0.23, 0.69, 0.01);
    armR.rotation.z = -0.18;

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.13;
    head.castShadow = true;

    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.072, 1.14, 0.195);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.072, 1.14, 0.195);

    const hairTop = new THREE.Mesh(maleHairTopGeo, hairMaterial);
    hairTop.position.set(0, 1.17, -0.02);
    hairTop.scale.set(1.03, 0.92, 1.04);

    const hairBack = new THREE.Mesh(hairBackGeo, hairMaterial);
    hairBack.position.set(0, 1.11, -0.11);
    hairBack.scale.set(1.02, 0.72, 0.65);

    man.add(legL, legR, shoeL, shoeR, jacket, shirt, tie, armL, armR, head, eyeL, eyeR, hairTop, hairBack);

    if (hasMustache) {
      const mustache = new THREE.Mesh(maleMustacheGeo, hairMaterial);
      mustache.position.set(0, 1.055, 0.21);
      man.add(mustache);
    }

    return man;
  };

  const createPinEntry = (room: IndoorRoom, isCustom: boolean): RoomPinEntry => {
    const floorEntry = floorEntries.find((f) => f.floorId === room.floorId) ?? floorEntries[0];
    const localY = room.position[1] - floorEntry.baseY + 0.04;
    const colorHex = isCustom ? 0x059669 : CATEGORY_COLORS[room.category];
    const isTwinDuo = room.characterName === 'مادونا وملك';
    const isMaleMarker = room.markerGender === 'male';

    const pinGroup = new THREE.Group();
    pinGroup.position.set(room.position[0], localY, room.position[2]);

    const localMats: THREE.Material[] = [];

    const ringMat = new THREE.MeshBasicMaterial({
      color: isMaleMarker ? 0x1d4ed8 : colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.74
    });
    localMats.push(ringMat);

    const figureGroup = new THREE.Group();

    if (isMaleMarker || isTwinDuo || Boolean(room.characterName)) {
      const baseDisc = new THREE.Mesh(pedestalGeo, pedestalMat);
      baseDisc.position.y = 0.04;
      baseDisc.scale.set(isTwinDuo ? 1.55 : 1.0, 1.0, isTwinDuo ? 1.15 : 1.0);
      figureGroup.add(baseDisc);

      if (isMaleMarker) {
        const isRashad = room.id === 'dr-rashad-office';
        const isDean = room.id === 'dean-office';
        const suitHex = isRashad ? 0xd6cfc2 : isDean ? 0x1e293b : 0x334155;
        const tieHex = isRashad ? 0x1e293b : isDean ? 0x64748b : 0x9a3b2a;
        const shirtChoice = isRashad ? eyeMat : shirtWhiteMat;
        const hairChoice = isDean ? hairSilverMat : hairDarkMat;
        const maleFig = buildSingleMaleFigure(
          suitHex,
          tieHex,
          shirtChoice,
          hairChoice,
          isRashad,
          localMats
        );
        maleFig.position.y = 0.04;
        figureGroup.add(maleFig);
      } else if (isTwinDuo) {
        const madonna = buildSingleCuteGirl(0x4338ca, 0xf472b6, 'buns', hairDarkMat, localMats);
        madonna.position.set(-0.3, 0.04, 0);
        madonna.scale.setScalar(0.95);

        const malak = buildSingleCuteGirl(0xe11d48, 0xfbbf24, 'ponytail', hairChestnutMat, localMats);
        malak.position.set(0.3, 0.04, 0);
        malak.scale.setScalar(0.95);

        figureGroup.add(madonna, malak);
      } else {
        const dressColor =
          room.characterName === 'جينا'
            ? 0x0d9488
            : room.characterName === 'شهد'
              ? 0xbe123c
              : colorHex;
        const bowColor =
          room.characterName === 'جينا'
            ? 0xfbbf24
            : room.characterName === 'شهد'
              ? 0xfda4af
              : 0xf472b6;
        const hairStyle =
          room.characterName === 'جينا'
            ? 'buns'
            : room.characterName === 'شهد'
              ? 'ponytail'
              : 'bob';
        const hairM = room.id.length % 2 === 0 ? hairDarkMat : hairChestnutMat;
        const girl = buildSingleCuteGirl(dressColor, bowColor, hairStyle, hairM, localMats);
        girl.position.y = 0.04;
        figureGroup.add(girl);
      }
    } else {
      // Refined architectural GIS beacon for standard halls, offices, and facilities
      const plinth = new THREE.Mesh(archPlinthGeo, pedestalMat);
      plinth.position.y = 0.035;
      const stem = new THREE.Mesh(archStemGeo, archStemMat);
      stem.position.y = 0.42;
      const accentMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.18,
        roughness: 0.34,
        metalness: 0.25
      });
      localMats.push(accentMat);
      const collar = new THREE.Mesh(archCollarGeo, accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.08;
      const cap = new THREE.Mesh(archCapGeo, accentMat);
      cap.position.y = 0.92;
      cap.castShadow = true;
      figureGroup.add(plinth, collar, stem, cap);
    }

    if (!isCustom) {
      disposables.push(...localMats);
    }

    const ring = new THREE.Mesh(pinRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.scale.setScalar(isTwinDuo ? 1.35 : 1.0);

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 1.02;
    hitMesh.layers.set(1);
    hitMesh.userData.roomId = room.id;

    pinGroup.add(figureGroup, ring, hitMesh);

    if (room.characterName) {
      const accentCss = isMaleMarker
        ? '#3b82f6'
        : room.characterName === 'جينا'
          ? '#14b8a6'
          : room.characterName === 'شهد'
            ? '#fb7185'
            : '#a78bfa';
      const nameplate = createCharacterNameplate(room.characterName, accentCss);
      nameplate.position.set(0, 1.9, 0);
      pinGroup.add(nameplate);

      const portraitUrl = DOCTOR_PORTRAIT_URLS[room.id];
      if (portraitUrl) {
        const portraitSprite = createDoctorPortraitSprite(portraitUrl, accentCss);
        portraitSprite.position.set(0, 2.95, 0);
        pinGroup.add(portraitSprite);
      }
    }

    floorEntry.group.add(pinGroup);

    return {
      room,
      group: pinGroup,
      hitMesh,
      headMesh: figureGroup as unknown as THREE.Mesh,
      ringMesh: ring,
      baseLocalY: localY
    };
  };

  for (const room of INDOOR_ROOMS) {
    const entry = createPinEntry(room, false);
    staticPins.push(entry);
    interactables.push(entry.hitMesh);
  }

  const syncCustomPins = (customRooms: IndoorRoom[]) => {
    while (customPins.length > 0) {
      const old = customPins.pop()!;
      old.group.parent?.remove(old.group);
      old.group.traverse((obj) => {
        if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        } else if (obj instanceof THREE.Mesh && obj.material !== hitMat) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else if (
            obj.material !== skinMat &&
            obj.material !== hairDarkMat &&
            obj.material !== hairChestnutMat &&
            obj.material !== hairSilverMat &&
            obj.material !== eyeMat &&
            obj.material !== blushMat &&
            obj.material !== whiteTrimMat &&
            obj.material !== shirtWhiteMat &&
            obj.material !== trousersMat &&
            obj.material !== shoeMat &&
            obj.material !== pedestalMat
          ) {
            obj.material.dispose();
          }
        }
      });
    }
    for (const room of customRooms) {
      customPins.push(createPinEntry(room, true));
    }
  };

  const getRoomPins = () => [...staticPins, ...customPins];

  // ==================== 5. WAYFINDING ROUTE GROUP ====================
  const routeGroup = new THREE.Group();
  routeGroup.name = 'Indoor_Route_Group';
  routeGroup.renderOrder = 15;
  root.add(routeGroup);

  const pulseGeo = trackGeo(new THREE.SphereGeometry(0.48, 16, 16));
  const pulseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xd97706,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.1
    })
  );
  const routePulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
  routePulseMesh.visible = false;
  routeGroup.add(routePulseMesh);

  // ==================== 6. LIVE USER GPS / INDOOR LOCATION BEACON (CUTE GIRL AVATAR) ====================
  const userBeaconGroup = new THREE.Group();
  userBeaconGroup.name = 'User_Location_Beacon';
  userBeaconGroup.visible = false;

  const userMats: THREE.Material[] = [];
  const userGirlAvatar = buildSingleCuteGirl(0x2563eb, 0xfde047, 'buns', hairDarkMat, userMats);
  userGirlAvatar.scale.setScalar(1.08);
  disposables.push(...userMats);

  const userHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const userBeaconRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.55, 0.95, 28)), userHaloMat);
  userBeaconRing.rotation.x = -Math.PI / 2;
  userBeaconRing.position.y = 0.05;

  userBeaconGroup.add(userGirlAvatar, userBeaconRing);
  root.add(userBeaconGroup);

  const ghostShellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ddd0,
      roughness: 0.42,
      metalness: 0.04,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    })
  );
  const ghostFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4efe6,
      roughness: 0.55,
      metalness: 0.02,
      transparent: true,
      opacity: 0.15,
      depthWrite: false
    })
  );
  const ghostWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6cfc2,
      roughness: 0.7,
      metalness: 0.02,
      transparent: true,
      opacity: 0.09,
      depthWrite: false
    })
  );
  const ghostGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.08,
      depthWrite: false
    })
  );

  const pinGroupSet = new Set<THREE.Object3D>(staticPins.map((p) => p.group));
  const walkGroupSet = new Set<THREE.Object3D>(floorEntries.map((f) => f.walkEnclosureGroup));
  const floorMatSet = new Set<THREE.Material>([
    terrazzoMat,
    officeFloorMat,
    restroomTileMat,
    stairStepMat
  ]);
  const clutterMatSet = new Set<THREE.Material>([
    deskMat,
    chairMat,
    audSeatMat,
    monitorMat,
    woodMat,
    brassHandleMat,
    acUnitMat,
    corridorPoolMat,
    corridorGuideMat,
    ledPanelMat,
    entryWarmMat
  ]);
  const wallMatSet = new Set<THREE.Material>([
    innerWallMat,
    partitionMat,
    wallCapMat,
    baseboardMat,
    upperTransomGlassMat
  ]);

  const shellTargets: Array<{
    mesh: THREE.Mesh;
    origMat: THREE.Material | THREE.Material[];
    origCastShadow: boolean;
    origVisible: boolean;
    role: 'shell' | 'glass' | 'floor' | 'wall' | 'clutter';
  }> = [];

  const classifyRole = (mat: THREE.Material | THREE.Material[], isShell: boolean) => {
    const m = Array.isArray(mat) ? mat[0] : mat;
    if (m === glassMat || m === skylightGlassMat || m === clearEntryGlassMat) return 'glass';
    if (clutterMatSet.has(m)) return 'clutter';
    if (!isShell && floorMatSet.has(m)) return 'floor';
    if (!isShell && wallMatSet.has(m)) return 'wall';
    return isShell ? 'shell' : 'wall';
  };

  const collectTargets = (obj: THREE.Object3D, isShell: boolean) => {
    if (pinGroupSet.has(obj) || walkGroupSet.has(obj) || obj === customPinsGroup) return;
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      shellTargets.push({
        mesh,
        origMat: mesh.material,
        origCastShadow: mesh.castShadow,
        origVisible: mesh.visible,
        role: classifyRole(mesh.material, isShell)
      });
    }
    for (const child of obj.children) {
      collectTargets(child, isShell || obj === roofCapGroup);
    }
  };

  collectTargets(exteriorShellGroup, true);
  for (const entry of floorEntries) {
    collectTargets(entry.group, false);
  }

  let exteriorGhostActive = false;
  const setExteriorGhostMode = (ghost: boolean) => {
    if (ghost === exteriorGhostActive) return;
    exteriorGhostActive = ghost;
    for (const item of shellTargets) {
      if (ghost) {
        if (item.role === 'clutter') {
          item.mesh.visible = false;
        } else {
          item.mesh.material =
            item.role === 'glass'
              ? ghostGlassMat
              : item.role === 'floor'
                ? ghostFloorMat
                : item.role === 'wall'
                  ? ghostWallMat
                  : ghostShellMat;
          item.mesh.renderOrder = item.role === 'floor' ? 1 : 2;
          item.mesh.castShadow = false;
        }
      } else {
        item.mesh.visible = item.origVisible;
        item.mesh.material = item.origMat;
        item.mesh.renderOrder = 0;
        item.mesh.castShadow = item.origCastShadow;
      }
    }
  };

  return {
    root,
    floorEntries,
    exteriorShellGroup,
    roomPins: staticPins,
    floorPickMeshes,
    interactables,
    routeGroup,
    routePulseMesh,
    userBeaconGroup,
    userBeaconRing,
    syncCustomPins,
    getRoomPins,
    setExteriorGhostMode,
    dispose: () => {
      syncCustomPins([]);
      disposables.forEach((d) => d.dispose());
    }
  };
}
