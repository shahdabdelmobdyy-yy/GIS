import * as THREE from 'three';

export interface ArchitecturalShaderUniforms {
  uSunDir: { value: THREE.Vector3 };
  uIndoorGlow: { value: number };
  uShadowContrast: { value: number };
  uWallFloorBounce: { value: number };
}

export type ArchitecturalSurfaceKind =
  | 'wall'
  | 'floor'
  | 'exterior-wall'
  | 'ceiling'
  | 'terrain';

export function createArchitecturalShaderUniforms(): ArchitecturalShaderUniforms {
  return {
    uSunDir: { value: new THREE.Vector3(34, 48, 38).normalize() },
    uIndoorGlow: { value: 0.45 },
    uShadowContrast: { value: 1.0 },
    uWallFloorBounce: { value: 1.0 }
  };
}

/**
 * Extends Three.js MeshStandardMaterial via onBeforeCompile with world-space
 * architectural wall/floor contact AO shadows, crevice darkening, warm sun/ground
 * bounce illumination, and corridor LED light falloff. Works on both hardware GPU
 * and software WebGL without extra render passes.
 */
export function applyArchitecturalWallFloorShader(
  material: THREE.MeshStandardMaterial,
  uniforms: ArchitecturalShaderUniforms,
  surfaceKind: ArchitecturalSurfaceKind
): THREE.MeshStandardMaterial {
  const isFloor = surfaceKind === 'floor' || surfaceKind === 'terrain';
  const isCeiling = surfaceKind === 'ceiling';
  const isExterior = surfaceKind === 'exterior-wall';

  material.customProgramCacheKey = () => `arch-pbr-shader-v2-${surfaceKind}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uIndoorGlow = uniforms.uIndoorGlow;
    shader.uniforms.uShadowContrast = uniforms.uShadowContrast;
    shader.uniforms.uWallFloorBounce = uniforms.uWallFloorBounce;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vArchWorldPos;
        varying vec3 vArchWorldNormal;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 archLocalNormal = objectNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 archWorldPos4 = vec4(transformed, 1.0);
        vec3 archWorldN = archLocalNormal;
        #ifdef USE_INSTANCING
          archWorldPos4 = instanceMatrix * archWorldPos4;
          archWorldN = mat3(instanceMatrix) * archWorldN;
        #endif
        archWorldPos4 = modelMatrix * archWorldPos4;
        vArchWorldPos = archWorldPos4.xyz;
        vArchWorldNormal = normalize(mat3(modelMatrix) * archWorldN);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform float uIndoorGlow;
        uniform float uShadowContrast;
        uniform float uWallFloorBounce;
        varying vec3 vArchWorldPos;
        varying vec3 vArchWorldNormal;

        float archHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float archNoise2D(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = archHash21(i);
          float b = archHash21(i + vec2(1.0, 0.0));
          float c = archHash21(i + vec2(0.0, 1.0));
          float d = archHash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 1. World-space multi-scale mineral grain (fast GPU/SwiftShader math)
        vec2 archSampleCoord = abs(vArchWorldNormal.y) > 0.55
          ? vArchWorldPos.xz
          : vec2(vArchWorldPos.x + vArchWorldPos.z, vArchWorldPos.y);
        float macroVar = archNoise2D(archSampleCoord * 0.45);
        float microVar = sin(archSampleCoord.x * 11.3 + archSampleCoord.y * 7.7) * 0.5 + 0.5;
        float grainMix = 0.92 + macroVar * 0.10 + (microVar - 0.5) * 0.05;
        diffuseColor.rgb *= grainMix;

        // 2. Analytical architectural contact shadows & corner AO on walls and floors
        float contactAO = 1.0;
        ${
          isFloor
            ? `
          // Floor-to-wall contact shadows along interior corridor walls (z = +-6.2, +-3.2) & perimeter
          float distCorridorWall = min(abs(abs(vArchWorldPos.z) - 6.2), abs(abs(vArchWorldPos.z) - 3.2));
          float distPerimeterX = abs(13.0 - abs(vArchWorldPos.x));
          float distPerimeterZ = abs(11.0 - abs(vArchWorldPos.z));
          float wallProx = min(distCorridorWall, min(distPerimeterX, distPerimeterZ));
          if (abs(vArchWorldPos.x) < 13.4 && abs(vArchWorldPos.z) < 11.4 && vArchWorldPos.y > 0.05) {
            float wallContact = smoothstep(0.0, 1.3, wallProx);
            contactAO *= mix(0.60, 1.0, wallContact);
          }
          // Ground plaza shadow directly beneath building massing, wings & entrance canopy
          if (vArchWorldPos.y < 0.35) {
            float underCore = 1.0 - smoothstep(10.8, 13.6, abs(vArchWorldPos.z));
            float underSpan = 1.0 - smoothstep(35.0, 38.2, abs(vArchWorldPos.x));
            float canopyShad = (1.0 - smoothstep(2.8, 4.4, abs(vArchWorldPos.x))) *
                               (1.0 - smoothstep(11.0, 14.2, vArchWorldPos.z)) *
                               step(10.2, vArchWorldPos.z);
            float groundAO = max(underCore * underSpan * 0.35, canopyShad * 0.32);
            contactAO *= (1.0 - groundAO);
          }
        `
            : isCeiling
              ? `
          // Ceiling cornice edge darkening near core walls
          float ceilEdge = min(abs(13.0 - abs(vArchWorldPos.x)), abs(11.0 - abs(vArchWorldPos.z)));
          contactAO *= mix(0.78, 1.0, smoothstep(0.0, 1.6, ceilEdge));
        `
              : `
          // Vertical wall floor-skirting & ceiling-soffit AO gradient per 4.2m floor story
          float storyY = mod(max(0.0, vArchWorldPos.y), 4.2);
          float baseAO = mix(0.70, 1.0, smoothstep(0.0, 0.58, storyY));
          float topSoffitAO = mix(0.76, 1.0, smoothstep(4.2, 3.15, storyY));
          contactAO *= baseAO * topSoffitAO;
          ${
            isExterior
              ? `
          // Pier & fin vertical recess shadow modulation along facade bay intervals
          float pierProximity = abs(sin(vArchWorldPos.x * 0.654));
          contactAO *= mix(0.84, 1.0, smoothstep(0.0, 0.45, pierProximity));
          `
              : ''
          }
        `
        }
        diffuseColor.rgb *= mix(1.0, contactAO, clamp(uShadowContrast, 0.0, 1.25));`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // 3. Directional wrap bounce + warm sandstone floor bounce + sky fill + indoor corridor light pools
        vec3 sunDirN = normalize(uSunDir);
        float sunWrap = clamp(dot(vArchWorldNormal, sunDirN) * 0.5 + 0.5, 0.0, 1.0);
        float skyFactor = clamp(vArchWorldNormal.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 warmGroundBounce = vec3(0.98, 0.88, 0.74) * (1.0 - skyFactor) * 0.08 * uWallFloorBounce;
        vec3 coolSkyBounce = vec3(0.78, 0.87, 0.99) * skyFactor * 0.06 * uWallFloorBounce;
        vec3 sunRimBoost = vec3(1.0, 0.94, 0.83) * pow(sunWrap, 2.0) * 0.05;

        vec3 indoorPool = vec3(0.0);
        if (vArchWorldPos.y > 0.05 && abs(vArchWorldPos.x) < 34.0 && abs(vArchWorldPos.z) < 10.6) {
          if (abs(vArchWorldPos.x) < 12.6) {
            float corrZ = min(abs(vArchWorldPos.z - 5.2), abs(vArchWorldPos.z + 5.2));
            float sconceMod = 0.72 + 0.28 * cos(vArchWorldPos.x * 0.98);
            float corrGlow = exp(-corrZ * corrZ * 0.30) * sconceMod;
            float spineGlow = exp(-(vArchWorldPos.x * vArchWorldPos.x) * 0.16) *
                              (1.0 - smoothstep(7.0, 10.6, abs(vArchWorldPos.z)));
            float stairGlow = exp(-pow(abs(vArchWorldPos.x) - 5.8, 2.0) * 0.24) *
                              exp(-(vArchWorldPos.z * vArchWorldPos.z) * 0.14);
            float lobbyEntranceGlow = exp(-((vArchWorldPos.x * vArchWorldPos.x) * 0.08 + pow(vArchWorldPos.z - 8.5, 2.0) * 0.09));
            indoorPool = vec3(1.0, 0.90, 0.72) *
              (corrGlow * 0.22 + spineGlow * 0.14 + stairGlow * 0.15 + lobbyEntranceGlow * 0.17) *
              uIndoorGlow;
          } else if (abs(vArchWorldPos.z) < 5.5) {
            float wingCorrGlow = exp(-(vArchWorldPos.z * vArchWorldPos.z) * 0.22) *
                                 (0.74 + 0.26 * cos(vArchWorldPos.x * 0.75));
            indoorPool = vec3(1.0, 0.91, 0.74) * (wingCorrGlow * 0.17) * uIndoorGlow;
          }
        }

        reflectedLight.indirectDiffuse += diffuseColor.rgb * (warmGroundBounce + coolSkyBounce + sunRimBoost + indoorPool);`
      );
  };

  material.needsUpdate = true;
  return material;
}
