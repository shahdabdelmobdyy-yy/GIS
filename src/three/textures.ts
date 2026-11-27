import * as THREE from 'three';

export interface ArchitecturalTextures {
  sandstoneColor: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  terracottaColor: THREE.CanvasTexture;
  terracottaBump: THREE.CanvasTexture;
  terracottaRoughness: THREE.CanvasTexture;
  terrazzoColor: THREE.CanvasTexture;
  terrazzoRoughness: THREE.CanvasTexture;
  plasterWallColor: THREE.CanvasTexture;
  plasterWallBump: THREE.CanvasTexture;
  ceilingTileColor: THREE.CanvasTexture;
  ceilingTileBump: THREE.CanvasTexture;
  oakParquetColor: THREE.CanvasTexture;
  oakParquetBump: THREE.CanvasTexture;
  ceramicTileColor: THREE.CanvasTexture;
  ceramicTileBump: THREE.CanvasTexture;
  graniteTreadColor: THREE.CanvasTexture;
  graniteTreadBump: THREE.CanvasTexture;
  lawnGrassColor: THREE.CanvasTexture;
  lawnGrassBump: THREE.CanvasTexture;
  courtyardStoneColor: THREE.CanvasTexture;
  fabricSeatColor: THREE.CanvasTexture;
  woodDeckColor: THREE.CanvasTexture;
  paverSidewalkColor: THREE.CanvasTexture;
  asphaltRoadColor: THREE.CanvasTexture;
  signagePlaque: THREE.CanvasTexture;
  skyDomeColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  corridorLightPool: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createArchitecturalTextures(maxAnisotropy: number): ArchitecturalTextures {
  const created: THREE.Texture[] = [];

  const register = (tex: THREE.CanvasTexture, isColor: boolean, repeatX = 1, repeatY = 1) => {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  // 1. Warm Cream Sandstone Stucco Plaster + Fine Masonry Reveal Joints (512x512)
  const [sandC, sandCtx] = makeCanvas(512, 512);
  sandCtx.fillStyle = '#DAC8A7';
  sandCtx.fillRect(0, 0, 512, 512);
  for (let c = 0; c < 48; c++) {
    const cx = (c * 109) % 512;
    const cy = (c * 173) % 512;
    const rad = 42 + (c % 4) * 18;
    const g = sandCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, c % 2 === 0 ? 'rgba(246, 237, 218, 0.14)' : 'rgba(176, 152, 114, 0.12)');
    g.addColorStop(1, 'rgba(218, 200, 167, 0)');
    sandCtx.fillStyle = g;
    sandCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 16000; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    sandCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(148, 124, 90, 0.18)'
        : i % 3 === 1
          ? 'rgba(250, 243, 228, 0.17)'
          : 'rgba(182, 158, 120, 0.14)';
    sandCtx.fillRect(x, y, 2, 2);
  }
  sandCtx.strokeStyle = 'rgba(122, 102, 74, 0.28)';
  sandCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 128) {
    sandCtx.beginPath();
    sandCtx.moveTo(0, y);
    sandCtx.lineTo(512, y);
    sandCtx.stroke();
  }
  const sandstoneColor = register(new THREE.CanvasTexture(sandC), true, 4, 2);

  const [bumpC, bumpCtx] = makeCanvas(256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    bumpCtx.fillStyle = i % 2 === 0 ? '#626262' : '#A2A2A2';
    bumpCtx.fillRect(x, y, 2, 2);
  }
  bumpCtx.fillStyle = '#505050';
  for (let y = 0; y < 256; y += 64) {
    bumpCtx.fillRect(0, y, 256, 2);
  }
  const sandstoneBump = register(new THREE.CanvasTexture(bumpC), false, 4, 2);

  // 2. Realistic Terracotta Brick Cladding + Recessed Mortar Bump & Roughness Maps (512x512)
  const [terraC, terraCtx] = makeCanvas(512, 512);
  const [terraBC, terraBCtx] = makeCanvas(512, 512);
  const [terraRC, terraRCtx] = makeCanvas(512, 512);
  terraCtx.fillStyle = '#6A2318';
  terraCtx.fillRect(0, 0, 512, 512);
  terraBCtx.fillStyle = '#404040'; // deep mortar recess
  terraBCtx.fillRect(0, 0, 512, 512);
  terraRCtx.fillStyle = '#ECECEC'; // matte mortar
  terraRCtx.fillRect(0, 0, 512, 512);

  const brickH = 32;
  const brickW = 96;
  for (let row = 0; row < 512 / brickH; row++) {
    const y = row * brickH;
    const offset = (row % 2) * (brickW * 0.5);
    for (let col = -1; col < 512 / brickW + 1; col++) {
      const x = col * brickW + offset;
      const shade = ((row * 7 + col * 13) % 7) * 5;
      terraCtx.fillStyle = `rgb(${124 + shade}, ${40 + Math.floor(shade * 0.4)}, ${28})`;
      terraCtx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
      // Subtle kiln clay highlight along brick center
      terraCtx.fillStyle = 'rgba(255, 220, 195, 0.08)';
      terraCtx.fillRect(x + 6, y + 5, brickW - 12, 6);

      terraBCtx.fillStyle = `rgb(${175 + ((row + col) % 4) * 10}, ${175 + ((row + col) % 4) * 10}, ${175 + ((row + col) % 4) * 10})`;
      terraBCtx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);

      const rVal = 155 + ((row * 5 + col * 3) % 5) * 10;
      terraRCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      terraRCtx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
    }
  }
  const terracottaColor = register(new THREE.CanvasTexture(terraC), true, 3, 1.5);
  const terracottaBump = register(new THREE.CanvasTexture(terraBC), false, 3, 1.5);
  const terracottaRoughness = register(new THREE.CanvasTexture(terraRC), false, 3, 1.5);

  // 3. Polished Veined Terrazzo Corridor Tiles + Roughness Map (512x512)
  const [terzC, terzCtx] = makeCanvas(512, 512);
  const [terzRC, terzRCtx] = makeCanvas(512, 512);
  terzCtx.fillStyle = '#E4DDD0';
  terzCtx.fillRect(0, 0, 512, 512);
  terzRCtx.fillStyle = '#686868'; // semi-polished stone slab
  terzRCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6000; i++) {
    const x = (i * 89) % 512;
    const y = (i * 151) % 512;
    const sz = i % 5 === 0 ? 4 : 2;
    terzCtx.fillStyle =
      i % 4 === 0
        ? '#B3AA99'
        : i % 4 === 1
          ? '#968C7B'
          : i % 4 === 2
            ? '#CFC7B8'
            : '#F6F2EA';
    terzCtx.fillRect(x, y, sz, sz);
    terzRCtx.fillStyle = i % 3 === 0 ? '#525252' : '#7E7E7E';
    terzRCtx.fillRect(x, y, sz, sz);
  }
  terzCtx.strokeStyle = 'rgba(86, 78, 66, 0.4)';
  terzCtx.lineWidth = 3;
  terzRCtx.strokeStyle = '#DCDCDC'; // matte grout joints
  terzRCtx.lineWidth = 4;
  for (let p = 0; p < 512; p += 128) {
    terzCtx.beginPath();
    terzCtx.moveTo(p, 0);
    terzCtx.lineTo(p, 512);
    terzCtx.stroke();
    terzCtx.beginPath();
    terzCtx.moveTo(0, p);
    terzCtx.lineTo(512, p);
    terzCtx.stroke();

    terzRCtx.beginPath();
    terzRCtx.moveTo(p, 0);
    terzRCtx.lineTo(p, 512);
    terzRCtx.stroke();
    terzRCtx.beginPath();
    terzRCtx.moveTo(0, p);
    terzRCtx.lineTo(512, p);
    terzRCtx.stroke();
  }
  const terrazzoColor = register(new THREE.CanvasTexture(terzC), true, 10, 6);
  const terrazzoRoughness = register(new THREE.CanvasTexture(terzRC), false, 10, 6);

  // 4. Painted Gypsum Plaster Interior Walls (replaces flat solid innerWallMat/partitionMat)
  const [plasterC, plasterCtx] = makeCanvas(512, 512);
  const [plasterBC, plasterBCtx] = makeCanvas(256, 256);
  plasterCtx.fillStyle = '#EAE3D5';
  plasterCtx.fillRect(0, 0, 512, 512);
  plasterBCtx.fillStyle = '#808080';
  plasterBCtx.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 40; c++) {
    const cx = (c * 131) % 512;
    const cy = (c * 197) % 512;
    const rad = 48 + (c % 3) * 20;
    const g = plasterCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, c % 2 === 0 ? 'rgba(255, 251, 244, 0.14)' : 'rgba(205, 194, 174, 0.12)');
    g.addColorStop(1, 'rgba(234, 227, 213, 0)');
    plasterCtx.fillStyle = g;
    plasterCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 14000; i++) {
    const x = (i * 67) % 512;
    const y = (i * 113) % 512;
    plasterCtx.fillStyle = i % 2 === 0 ? 'rgba(182, 171, 152, 0.11)' : 'rgba(255, 253, 249, 0.11)';
    plasterCtx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 5000; i++) {
    const x = (i * 43) % 256;
    const y = (i * 89) % 256;
    plasterBCtx.fillStyle = i % 2 === 0 ? '#727272' : '#909090';
    plasterBCtx.fillRect(x, y, 2, 2);
  }
  const plasterWallColor = register(new THREE.CanvasTexture(plasterC), true, 3, 2);
  const plasterWallBump = register(new THREE.CanvasTexture(plasterBC), false, 4, 2);

  // 5. Perforated Acoustic Suspended Ceiling Tiles (replaces flat solid ceilingMat)
  const [ceilC, ceilCtx] = makeCanvas(512, 512);
  const [ceilBC, ceilBCtx] = makeCanvas(256, 256);
  ceilCtx.fillStyle = '#F2EFE8';
  ceilCtx.fillRect(0, 0, 512, 512);
  ceilBCtx.fillStyle = '#909090';
  ceilBCtx.fillRect(0, 0, 256, 256);
  ceilCtx.strokeStyle = 'rgba(145, 138, 126, 0.45)';
  ceilCtx.lineWidth = 4;
  ceilBCtx.strokeStyle = '#484848';
  ceilBCtx.lineWidth = 3;
  for (let p = 0; p < 512; p += 128) {
    ceilCtx.strokeRect(p + 2, 2, 124, 508);
    ceilCtx.strokeRect(2, p + 2, 508, 124);
  }
  for (let p = 0; p < 256; p += 64) {
    ceilBCtx.strokeRect(p + 1, 1, 62, 254);
    ceilBCtx.strokeRect(1, p + 1, 254, 62);
  }
  for (let y = 10; y < 512; y += 16) {
    for (let x = 10; x < 512; x += 16) {
      if ((x % 128) < 8 || (y % 128) < 8) continue;
      ceilCtx.fillStyle = 'rgba(130, 125, 115, 0.16)';
      ceilCtx.fillRect(x, y, 2, 2);
    }
  }
  const ceilingTileColor = register(new THREE.CanvasTexture(ceilC), true, 6, 6);
  const ceilingTileBump = register(new THREE.CanvasTexture(ceilBC), false, 6, 6);

  // 6. Warm Oak Parquet Office Flooring (replaces solid officeFloorMat)
  const [oakC, oakCtx] = makeCanvas(512, 512);
  const [oakBC, oakBCtx] = makeCanvas(256, 256);
  oakCtx.fillStyle = '#C9B28E';
  oakCtx.fillRect(0, 0, 512, 512);
  oakBCtx.fillStyle = '#888888';
  oakBCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) {
    const y = r * 32;
    const shift = (r % 2) * 64;
    for (let c = -1; c < 5; c++) {
      const x = c * 128 + shift;
      const tint = ((r * 3 + c * 7) % 4) * 6;
      oakCtx.fillStyle = `rgb(${194 + tint}, ${170 + tint}, ${134 + tint})`;
      oakCtx.fillRect(x + 1, y + 1, 126, 30);
      oakCtx.fillStyle = 'rgba(110, 76, 40, 0.18)';
      oakCtx.fillRect(x + 1, y + 30, 126, 2);
    }
  }
  for (let i = 0; i < 900; i++) {
    oakCtx.fillStyle = 'rgba(120, 84, 42, 0.1)';
    oakCtx.fillRect((i * 59) % 512, (i * 97) % 512, 24, 1);
  }
  for (let r = 0; r < 16; r++) {
    oakBCtx.fillStyle = '#555555';
    oakBCtx.fillRect(0, r * 16, 256, 1);
  }
  const oakParquetColor = register(new THREE.CanvasTexture(oakC), true, 3, 2);
  const oakParquetBump = register(new THREE.CanvasTexture(oakBC), false, 3, 2);

  // 7. Ceramic Porcelain Restroom Floor Tiles (replaces solid restroomTileMat)
  const [cerC, cerCtx] = makeCanvas(256, 256);
  const [cerBC, cerBCtx] = makeCanvas(256, 256);
  cerCtx.fillStyle = '#B8C4D0';
  cerCtx.fillRect(0, 0, 256, 256);
  cerBCtx.fillStyle = '#909090';
  cerBCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const v = ((x / 32 + y / 32) % 3) * 5;
      cerCtx.fillStyle = `rgb(${178 + v}, ${191 + v}, ${204 + v})`;
      cerCtx.fillRect(x + 2, y + 2, 28, 28);
      cerBCtx.fillStyle = '#484848';
      cerBCtx.fillRect(x, y, 32, 2);
      cerBCtx.fillRect(x, y, 2, 32);
    }
  }
  const ceramicTileColor = register(new THREE.CanvasTexture(cerC), true, 4, 3);
  const ceramicTileBump = register(new THREE.CanvasTexture(cerBC), false, 4, 3);

  // 8. Flamed Speckled Granite Stair Treads (replaces solid stairStepMat)
  const [granC, granCtx] = makeCanvas(256, 256);
  const [granBC, granBCtx] = makeCanvas(256, 256);
  granCtx.fillStyle = '#9AA2AC';
  granCtx.fillRect(0, 0, 256, 256);
  granBCtx.fillStyle = '#808080';
  granBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 71) % 256;
    const y = (i * 127) % 256;
    granCtx.fillStyle = i % 3 === 0 ? '#5D6570' : i % 3 === 1 ? '#D0D6DE' : '#7C848F';
    granCtx.fillRect(x, y, 2, 2);
    granBCtx.fillStyle = i % 2 === 0 ? '#686868' : '#9B9B9B';
    granBCtx.fillRect(x, y, 2, 2);
  }
  // Anti-slip stair nosing grooves
  granCtx.fillStyle = 'rgba(40, 45, 52, 0.35)';
  granBCtx.fillStyle = '#404040';
  for (const gy of [16, 26, 36]) {
    granCtx.fillRect(0, gy, 256, 3);
    granBCtx.fillRect(0, gy, 256, 3);
  }
  const graniteTreadColor = register(new THREE.CanvasTexture(granC), true, 2, 1);
  const graniteTreadBump = register(new THREE.CanvasTexture(granBC), false, 2, 1);

  // 9. Botanical Courtyard Lawn Grass (replaces solid grassMat)
  const [grsC, grsCtx] = makeCanvas(512, 512);
  const [grsBC, grsBCtx] = makeCanvas(256, 256);
  grsCtx.fillStyle = '#3B5F2A';
  grsCtx.fillRect(0, 0, 512, 512);
  grsBCtx.fillStyle = '#808080';
  grsBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18000; i++) {
    const x = (i * 83) % 512;
    const y = (i * 149) % 512;
    grsCtx.fillStyle =
      i % 4 === 0
        ? '#4F7A39'
        : i % 4 === 1
          ? '#2D4B20'
          : i % 4 === 2
            ? '#5E8A44'
            : '#375827';
    grsCtx.fillRect(x, y, 2, 4);
  }
  for (let i = 0; i < 6000; i++) {
    grsBCtx.fillStyle = i % 2 === 0 ? '#5C5C5C' : '#A6A6A6';
    grsBCtx.fillRect((i * 59) % 256, (i * 97) % 256, 2, 3);
  }
  const lawnGrassColor = register(new THREE.CanvasTexture(grsC), true, 6, 2);
  const lawnGrassBump = register(new THREE.CanvasTexture(grsBC), false, 6, 2);

  // 10. Textured Stone Courtyard Plaza (replaces solid plazaMat)
  const [plzC, plzCtx] = makeCanvas(512, 512);
  plzCtx.fillStyle = '#B9AC9A';
  plzCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const s = ((x / 64 + y / 64) % 5) * 3;
      plzCtx.fillStyle = `rgb(${180 + s}, ${167 + s}, ${150 + s})`;
      plzCtx.fillRect(x + 1, y + 1, 62, 62);
    }
  }
  for (let i = 0; i < 8000; i++) {
    plzCtx.fillStyle = i % 2 === 0 ? 'rgba(110, 98, 82, 0.12)' : 'rgba(245, 236, 224, 0.12)';
    plzCtx.fillRect((i * 79) % 512, (i * 139) % 512, 2, 2);
  }
  const courtyardStoneColor = register(new THREE.CanvasTexture(plzC), true, 16, 10);

  // 11. Woven Crimson Auditorium Seat Fabric (replaces solid audSeatMat)
  const [fabC, fabCtx] = makeCanvas(256, 256);
  fabCtx.fillStyle = '#821E1E';
  fabCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    fabCtx.fillStyle = x % 8 === 0 ? 'rgba(255, 210, 210, 0.08)' : 'rgba(30, 5, 5, 0.16)';
    fabCtx.fillRect(x, 0, 2, 256);
  }
  for (let y = 0; y < 256; y += 4) {
    fabCtx.fillStyle = 'rgba(40, 8, 8, 0.12)';
    fabCtx.fillRect(0, y, 256, 1);
  }
  const fabricSeatColor = register(new THREE.CanvasTexture(fabC), true, 4, 2);

  // 12. Natural Oak Wood Planks (doors, podiums, desks)
  const [woodC, woodCtx] = makeCanvas(512, 512);
  woodCtx.fillStyle = '#B58350';
  woodCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    woodCtx.fillStyle = x % 64 === 0 ? 'rgba(92, 58, 28, 0.22)' : 'rgba(240, 200, 155, 0.14)';
    woodCtx.fillRect(x, 0, 30, 512);
    woodCtx.fillStyle = 'rgba(65, 38, 16, 0.26)';
    woodCtx.fillRect(x + 30, 0, 2, 512);
  }
  for (let i = 0; i < 800; i++) {
    const gx = (i * 47) % 512;
    const gy = (i * 83) % 512;
    woodCtx.fillStyle = 'rgba(78, 46, 20, 0.12)';
    woodCtx.fillRect(gx, gy, 2, 26);
  }
  const woodDeckColor = register(new THREE.CanvasTexture(woodC), true, 4, 2);

  // 13. Interlocking Campus Paver Sidewalk
  const [pavC, pavCtx] = makeCanvas(256, 256);
  pavCtx.fillStyle = '#BCA697';
  pavCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const shift = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + shift;
      const isAccent = (row + col) % 5 === 0;
      pavCtx.fillStyle = isAccent ? '#A67A6E' : '#C9B7A9';
      pavCtx.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  const paverSidewalkColor = register(new THREE.CanvasTexture(pavC), true, 16, 2);

  // 14. Campus Road Asphalt
  const [roadC, roadCtx] = makeCanvas(256, 256);
  roadCtx.fillStyle = '#444442';
  roadCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 61) % 256;
    const y = (i * 113) % 256;
    roadCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    roadCtx.fillRect(x, y, 2, 2);
  }
  roadCtx.fillStyle = 'rgba(244, 240, 228, 0.52)';
  roadCtx.fillRect(24, 124, 80, 6);
  roadCtx.fillRect(152, 124, 80, 6);
  const asphaltRoadColor = register(new THREE.CanvasTexture(roadC), true, 6, 1);

  // 15. Arabic Faculty Signage Plaque
  const [signC, signCtx] = makeCanvas(1024, 192);
  signCtx.fillStyle = '#23201E';
  signCtx.fillRect(0, 0, 1024, 192);
  signCtx.strokeStyle = '#C99B4E';
  signCtx.lineWidth = 8;
  signCtx.strokeRect(10, 10, 1004, 172);
  signCtx.fillStyle = '#F7EFE1';
  signCtx.font = 'bold 54px Cairo, Arial, sans-serif';
  signCtx.textAlign = 'center';
  signCtx.textBaseline = 'middle';
  signCtx.fillText('كلية الآداب والعلوم الإنسانية · مبنى ب', 512, 78);
  signCtx.fillStyle = '#D9B166';
  signCtx.font = '600 28px Cairo, Arial, sans-serif';
  signCtx.fillText('FACULTY OF ARTS & HUMANITIES — SUEZ CANAL UNIVERSITY', 512, 138);
  const signagePlaque = register(new THREE.CanvasTexture(signC), true, 1, 1);
  signagePlaque.wrapS = THREE.ClampToEdgeWrapping;
  signagePlaque.wrapT = THREE.ClampToEdgeWrapping;

  // 16. Egyptian Daylight Sky Dome Gradient with Soft Clouds
  const [skyC, skyCtx] = makeCanvas(512, 256);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0.0, '#4E86C1');
  skyGrad.addColorStop(0.32, '#83B4DE');
  skyGrad.addColorStop(0.55, '#C8DFEE');
  skyGrad.addColorStop(0.75, '#E8E4DA');
  skyGrad.addColorStop(1.0, '#DCD6CA');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 512, 256);
  for (let c = 0; c < 18; c++) {
    const cx = (c * 79 + 30) % 512;
    const cy = 48 + (c % 5) * 16;
    const rad = 26 + (c % 3) * 14;
    const cg = skyCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    skyCtx.fillStyle = cg;
    skyCtx.beginPath();
    skyCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    skyCtx.fill();
  }
  const skyDomeColor = register(new THREE.CanvasTexture(skyC), true, 1, 1);
  skyDomeColor.wrapS = THREE.RepeatWrapping;
  skyDomeColor.wrapT = THREE.ClampToEdgeWrapping;

  // 17. Radial Contact Shadow
  const [shadC, shadCtx] = makeCanvas(128, 128);
  const grad = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(20, 18, 15, 0.56)');
  grad.addColorStop(0.65, 'rgba(20, 18, 15, 0.24)');
  grad.addColorStop(1, 'rgba(20, 18, 15, 0)');
  shadCtx.fillStyle = grad;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadow = register(new THREE.CanvasTexture(shadC), true, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 18. Subtle Warm Corridor Floor Light Pool
  const [poolC, poolCtx] = makeCanvas(128, 128);
  const poolGrad = poolCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  poolGrad.addColorStop(0.0, 'rgba(255, 241, 206, 0.56)');
  poolGrad.addColorStop(0.45, 'rgba(255, 226, 170, 0.24)');
  poolGrad.addColorStop(1.0, 'rgba(255, 218, 155, 0)');
  poolCtx.fillStyle = poolGrad;
  poolCtx.fillRect(0, 0, 128, 128);
  const corridorLightPool = register(new THREE.CanvasTexture(poolC), true, 1, 1);
  corridorLightPool.wrapS = THREE.ClampToEdgeWrapping;
  corridorLightPool.wrapT = THREE.ClampToEdgeWrapping;

  return {
    sandstoneColor,
    sandstoneBump,
    terracottaColor,
    terracottaBump,
    terracottaRoughness,
    terrazzoColor,
    terrazzoRoughness,
    plasterWallColor,
    plasterWallBump,
    ceilingTileColor,
    ceilingTileBump,
    oakParquetColor,
    oakParquetBump,
    ceramicTileColor,
    ceramicTileBump,
    graniteTreadColor,
    graniteTreadBump,
    lawnGrassColor,
    lawnGrassBump,
    courtyardStoneColor,
    fabricSeatColor,
    woodDeckColor,
    paverSidewalkColor,
    asphaltRoadColor,
    signagePlaque,
    skyDomeColor,
    contactShadow,
    corridorLightPool,
    dispose: () => {
      created.forEach((t) => t.dispose());
    }
  };
}
