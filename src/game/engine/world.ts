import * as THREE from 'three';
import {
  BoxCollider,
  CircleCollider,
  FORD_ZS,
  LANDMARKS,
  coastZ,
  getBaseHeight,
  getExpHeight,
  lerp,
  riverW,
  riverX,
  smoothstep,
  cl,
} from '../terrainMath';
import { MaterialSet } from './textures';
import { box, buildEnginePod, buildWingMesh, cyl, cone, sm } from './models';

const PI = Math.PI;
const R = (a = 1, b = 0) => b + Math.random() * (a - b);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const mat4From = (x: number, y: number, z: number, rx = 0, ry = 0, s = 1) =>
  new THREE.Matrix4().compose(
    V3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')),
    V3(s, s, s),
  );

export interface VegPart {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  locals: THREE.Matrix4[];
}

export interface VegType {
  n: number;
  r: number;
  hp: number;
  name: string;
  sway: number;
  parts: VegPart[];
  im: THREE.InstancedMesh[];
}

export interface WorldObj {
  t: number;
  x: number;
  z: number;
  y: number;
  s: number;
  hp: number;
  r: number;
  i: number;
  ph: number;
  nut?: number;
  m: THREE.Matrix4;
  ms: THREE.Matrix4[][];
}

export interface HerbEntity {
  g: THREE.Group;
  x: number;
  z: number;
  kind: 'Daun Herbal' | 'Rimpang Kunyit';
  picked: boolean;
  respawn: number;
}

export interface CrateEntity {
  g: THREE.Group;
  x: number;
  z: number;
  opened: boolean;
  zone: 'base' | 'exp';
  label: string;
  loot: Record<string, number>;
  idx?: number;
}

export interface BuiltWorld {
  baseWorld: THREE.Group;
  expWorld: THREE.Group;
  baseStructs: THREE.Group;
  expStructs: THREE.Group;
  crashSiteGroup: THREE.Group;
  boatGroup: THREE.Group;
  ocean: THREE.Mesh;
  foam: THREE.Mesh;
  foamMat: THREE.MeshBasicMaterial;
  glintMat: THREE.MeshBasicMaterial;
  waterfallMat: THREE.MeshBasicMaterial;
  waterfallMistPos: THREE.Vector3;
  extRing: THREE.Mesh;
  extRingMat: THREE.MeshBasicMaterial;
  extLight: THREE.PointLight;
  lighthouseBeam: THREE.Group;
  extSmokePos: THREE.Vector3;
  caveCrystalLight: THREE.PointLight;
  rockGeo: THREE.BufferGeometry;
  types: VegType[];
  objs: WorldObj[];
  herbs: HerbEntity[];
  cargoCrates: CrateEntity[];
  expCrates: CrateEntity[];
  wreckSmoke: THREE.Vector3[];
  crashColliders: BoxCollider[];
  crashCircles: CircleCollider[];
  baseBoxColliders: BoxCollider[];
  expWalls: BoxCollider[];
  grassIM: THREE.InstancedMesh;
  spawnHerbs: () => void;
  resetExpCrates: () => void;
  syncBoatVisual: (fixed: boolean) => void;
}

function makeSeeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function buildWorld(M: MaterialSet): BuiltWorld {
  const baseWorld = new THREE.Group();
  const expWorld = new THREE.Group();
  expWorld.visible = false;
  const baseStructs = new THREE.Group();
  const expStructs = new THREE.Group();
  baseWorld.add(baseStructs);
  expWorld.add(expStructs);

  const crashColliders: BoxCollider[] = [];
  const crashCircles: CircleCollider[] = [];
  const baseBoxColliders: BoxCollider[] = [];
  const expWalls: BoxCollider[] = [];
  const wreckSmoke: THREE.Vector3[] = [];
  const cargoCrates: CrateEntity[] = [];
  const expCrates: CrateEntity[] = [];
  const herbs: HerbEntity[] = [];

  // Shared organic rock geometry
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  {
    const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V3().fromBufferAttribute(p, i);
      v.multiplyScalar(1 + Math.sin(v.x * 7 + v.y * 5 + v.z * 9) * 0.16);
      p.setXYZ(i, v.x, v.y * 0.72, v.z);
    }
    rockGeo.computeVertexNormals();
  }

  // ---------- BASE TERRAIN (240x240) ----------
  const bGeo = new THREE.PlaneGeometry(240, 240, 152, 152);
  bGeo.rotateX(-PI / 2);
  {
    const p = bGeo.attributes.position;
    const c: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const y = getBaseHeight(x, z);
      p.setY(i, y);

      const cz = coastZ(x);
      const rw = riverW(z);
      const rd = Math.abs(x - riverX(z));
      const sand = cl((z - (cz - 30)) / 14, 0, 1);
      const rivBank = z < cz + 4 ? 1 - smoothstep(rw * 0.8, rw + 4.8, rd) : 0;
      const rivBed = z < cz + 6 ? 1 - smoothstep(0, rw * 0.95, rd) : 0;
      const hill = cl((-z - 50) / 38, 0, 1);
      const rockyPeak = smoothstep(5.5, 11.5, y);
      const westCliff = smoothstep(3.8, 7.2, y) * cl((-x - 58) / 28, 0, 1);

      let r = 0.28;
      let g = 0.48;
      let b = 0.19;
      // Richer northern highland forest tint
      r = lerp(r, 0.34, hill);
      g = lerp(g, 0.43, hill);
      b = lerp(b, 0.24, hill);
      // Exposed cliff strata rock
      const rockMix = Math.max(rockyPeak, westCliff);
      r = lerp(r, 0.42, rockMix);
      g = lerp(g, 0.41, rockMix);
      b = lerp(b, 0.36, rockMix);
      // Sandy river banks & pebble bed
      r = lerp(r, 0.64, rivBank);
      g = lerp(g, 0.56, rivBank);
      b = lerp(b, 0.36, rivBank);
      r = lerp(r, 0.38, rivBed);
      g = lerp(g, 0.36, rivBed);
      b = lerp(b, 0.28, rivBed);
      // Tropical beach sand
      r = lerp(r, 0.86, sand);
      g = lerp(g, 0.77, sand);
      b = lerp(b, 0.52, sand);
      // Wet shoreline darkening
      if (y < -0.1) {
        r *= 0.74;
        g *= 0.75;
        b *= 0.72;
      }
      c.push(r, g, b);
    }
    bGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    bGeo.computeVertexNormals();
  }
  const baseGround = new THREE.Mesh(bGeo, M.tanah);
  baseGround.receiveShadow = true;
  baseWorld.add(baseGround);

  // Ocean & distant sea skirt
  const seaG = new THREE.PlaneGeometry(540, 260, 64, 24);
  seaG.rotateX(-PI / 2);
  seaG.translate(0, -0.32, 165);
  const ocean = new THREE.Mesh(seaG, M.laut);
  ocean.receiveShadow = true;
  baseWorld.add(ocean);

  const skirt = new THREE.Mesh(new THREE.RingGeometry(126, 330, 42).rotateX(-PI / 2), M.laut);
  skirt.position.y = -0.38;
  baseWorld.add(skirt);

  // Shoreline surf foam
  const foamG = new THREE.PlaneGeometry(240, 8.5, 92, 2);
  foamG.rotateX(-PI / 2);
  {
    const p = foamG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const lz = p.getZ(i);
      p.setZ(i, coastZ(x) + lz - 2.4);
      p.setY(i, -0.22);
    }
    foamG.computeVertexNormals();
  }
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xeefbff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const foam = new THREE.Mesh(foamG, foamMat);
  baseWorld.add(foam);

  // Winding freshwater river
  const RIV_Z0 = -112;
  const RIV_Z1 = 74;
  const RIV_LEN = RIV_Z1 - RIV_Z0;
  const rivG = new THREE.PlaneGeometry(1, RIV_LEN, 10, 140);
  rivG.rotateX(-PI / 2);
  {
    const p = rivG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const z = p.getZ(i) + RIV_LEN / 2 + RIV_Z0;
      const w = riverW(z) * 2.45;
      p.setX(i, riverX(z) + u * w);
      p.setZ(i, z);
      p.setY(i, -0.24);
    }
    rivG.computeVertexNormals();
  }
  const riverMesh = new THREE.Mesh(rivG, M.air);
  riverMesh.receiveShadow = true;
  riverMesh.renderOrder = 1;
  baseWorld.add(riverMesh);

  // River caustic glint ribbon
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xf2fdff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const glintG = new THREE.PlaneGeometry(1, RIV_LEN, 2, 90);
  glintG.rotateX(-PI / 2);
  {
    const p = glintG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const z = p.getZ(i) + RIV_LEN / 2 + RIV_Z0;
      p.setX(i, riverX(z) + u * riverW(z) * 0.72 + Math.sin(z * 0.35) * 0.55);
      p.setZ(i, z);
      p.setY(i, -0.22);
    }
  }
  const riverGlint = new THREE.Mesh(glintG, glintMat);
  riverGlint.renderOrder = 2;
  baseWorld.add(riverGlint);

  // River stepping stones & pebbles
  FORD_ZS.forEach((z) => {
    const rw = riverW(z);
    for (let i = -3; i <= 3; i++) {
      const px = riverX(z) + i * (rw * 0.28);
      const pz = z + (i & 1) * 0.45;
      const m = new THREE.Mesh(rockGeo, M.batu);
      m.position.set(px, -0.35, pz);
      m.scale.set(R(0.85, 0.6), 0.36, R(0.8, 0.55));
      m.rotation.y = R(7);
      m.receiveShadow = true;
      baseWorld.add(m);
    }
  });
  {
    const pebCount = 220;
    const pebIM = new THREE.InstancedMesh(rockGeo, M.batu, pebCount);
    pebIM.receiveShadow = true;
    const dm = new THREE.Matrix4();
    const dq = new THREE.Quaternion();
    const de = new THREE.Euler();
    const dv = V3();
    const ds = V3();
    const sr = makeSeeded(9103);
    for (let i = 0; i < pebCount; i++) {
      const z = RIV_Z0 + sr() * (RIV_LEN - 14);
      const rw = riverW(z);
      const x = riverX(z) + (sr() * 2 - 1) * (rw * 1.1);
      const y = getBaseHeight(x, z);
      const s = sr() * 0.55 + 0.16;
      de.set(sr() * 0.4, sr() * 6.28, sr() * 0.4);
      dq.setFromEuler(de);
      dv.set(x, y + 0.02, z);
      ds.set(s * 1.25, s * 0.55, s);
      dm.compose(dv, dq, ds);
      pebIM.setMatrixAt(i, dm);
    }
    pebIM.instanceMatrix.needsUpdate = true;
    pebIM.computeBoundingSphere();
    baseWorld.add(pebIM);
  }

  // ---------- LANDMARK: NORTHERN WATERFALL & CLIFF ----------
  const wfX = LANDMARKS.waterfall.x;
  const wfZ = LANDMARKS.waterfall.z;
  const waterfallMistPos = V3(wfX, 0.35, wfZ + 2.8);
  const wfCanvas = document.createElement('canvas');
  wfCanvas.width = 128;
  wfCanvas.height = 256;
  const wg = wfCanvas.getContext('2d')!;
  wg.fillStyle = '#38a9c4';
  wg.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 120; i++) {
    wg.fillStyle = i % 2 === 0 ? 'rgba(235,252,255,0.55)' : 'rgba(22,95,120,0.4)';
    wg.fillRect(R(128), R(256), R(10, 3), R(42, 16));
  }
  const wfTex = new THREE.CanvasTexture(wfCanvas);
  wfTex.wrapS = wfTex.wrapT = THREE.RepeatWrapping;
  wfTex.colorSpace = THREE.SRGBColorSpace;
  const waterfallMat = new THREE.MeshBasicMaterial({
    map: wfTex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  {
    const wfGroup = new THREE.Group();
    wfGroup.position.set(wfX, -0.3, wfZ);
    baseWorld.add(wfGroup);
    // Flanking dramatic rock cliff pillars
    [
      [-7.5, 5.5, -2.5, 6.2, 13.5, 5.5],
      [7.8, 5.8, -2.0, 6.6, 14.0, 5.2],
      [0, 6.8, -4.6, 10.5, 14.8, 4.6],
      [-5.2, 2.2, 0.8, 3.2, 4.8, 2.6],
      [5.4, 2.0, 0.5, 3.4, 4.4, 2.8],
    ].forEach(([lx, ly, lz, sx, sy, sz]) => {
      const m = new THREE.Mesh(rockGeo, M.tebing);
      m.position.set(lx, ly, lz);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      wfGroup.add(m);
    });
    // Waterfall curtain + crest foam
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 12.6, 4, 10), waterfallMat);
    fall.position.set(0, 5.8, -1.2);
    fall.rotation.x = -0.14;
    wfGroup.add(fall);
    const poolFoam = new THREE.Mesh(
      new THREE.CircleGeometry(5.6, 20).rotateX(-PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.52, depthWrite: false }),
    );
    poolFoam.position.set(0, 0.14, 1.4);
    wfGroup.add(poolFoam);
  }

  // ---------- LANDMARK: SECRET SEA CAVE / GROTTO (WEST CLIFF) ----------
  const cvX = LANDMARKS.secretCave.x;
  const cvZ = LANDMARKS.secretCave.z;
  const cvY = getBaseHeight(cvX, cvZ);
  const caveCrystalLight = new THREE.PointLight(0x45e0d4, 2.2, 14, 1.8);
  {
    const cvG = new THREE.Group();
    cvG.position.set(cvX, cvY, cvZ);
    cvG.rotation.y = PI * 0.42;
    baseWorld.add(cvG);
    const darkRock = sm(0x282b29, 0.96);
    // Arch & cavern walls
    [
      [-3.4, 2.6, 0, 2.4, 6.2, 3.8],
      [3.4, 2.6, 0, 2.4, 6.2, 3.8],
      [0, 5.2, -0.5, 5.4, 2.6, 4.4],
      [0, 2.8, -3.6, 5.6, 6.0, 2.2],
    ].forEach(([lx, ly, lz, sx, sy, sz]) => {
      const m = new THREE.Mesh(rockGeo, M.tebing);
      m.position.set(lx, ly, lz);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      cvG.add(m);
    });
    const backVoid = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 0.4), darkRock);
    backVoid.position.set(0, 2.0, -2.5);
    cvG.add(backVoid);
    // Glowing mineral crystals inside the cave
    const crysM = new THREE.MeshBasicMaterial({ color: 0x45f0e2 });
    [
      [-1.8, 0.6, -1.6, 0.25, 1.3, 0.3],
      [1.9, 0.5, -1.4, 0.22, 1.1, -0.25],
      [-1.3, 0.4, -1.9, 0.16, 0.85, 0.15],
    ].forEach(([lx, ly, lz, r, h, tilt]) => {
      const cr = new THREE.Mesh(cone(r, h, 5), crysM);
      cr.position.set(lx, ly, lz);
      cr.rotation.z = tilt;
      cvG.add(cr);
    });
    caveCrystalLight.position.set(cvX + 1.2, cvY + 1.8, cvZ + 0.5);
    baseWorld.add(caveCrystalLight);

    // Hidden supply crate inside the secret cave
    const cg = new THREE.Group();
    cg.position.set(0, 0, -1.2);
    box(cg, 1.1, 0.68, 0.72, M.karat, 0, 0.34, 0);
    box(cg, 1.15, 0.08, 0.76, sm(0x3ba89a, 0.45, 0.4), 0, 0.71, 0);
    cvG.add(cg);
    const wPos = V3(0, 0, -1.2).applyAxisAngle(V3(0, 1, 0), cvG.rotation.y).add(cvG.position);
    cargoCrates.push({
      g: cg,
      x: wPos.x,
      z: wPos.z,
      opened: false,
      zone: 'base',
      label: 'Peti Rahasia Gua',
      loot: { Logam: 4, 'Komponen Senjata': 2, Peluru: 8, 'Obat Kuat': 1, Kain: 3 },
    });
  }

  // ---------- LANDMARK: ANCIENT STONE RUINS (NE PLATEAU) ----------
  const ruX = LANDMARKS.ruins.x;
  const ruZ = LANDMARKS.ruins.z;
  const ruY = getBaseHeight(ruX, ruZ);
  {
    const ruG = new THREE.Group();
    ruG.position.set(ruX, ruY, ruZ);
    baseWorld.add(ruG);
    // Mossy stepped stone plaza
    box(ruG, 10.5, 0.28, 10.5, M.lumut, 0, 0.14, 0);
    box(ruG, 7.6, 0.24, 7.6, M.beton, 0, 0.38, 0);
    // Standing & broken carved pillars
    const pillars: Array<[number, number, number]> = [
      [-3.1, -3.1, 4.4],
      [3.1, -3.1, 4.4],
      [-3.1, 3.1, 2.2],
      [3.1, 3.1, 3.6],
    ];
    pillars.forEach(([px, pz, h]) => {
      box(ruG, 1.05, 0.35, 1.05, M.lumut, px, 0.55, pz);
      const colMesh = new THREE.Mesh(cyl(0.38, 0.44, h, 8), M.beton);
      colMesh.position.set(px, 0.55 + h / 2, pz);
      colMesh.castShadow = true;
      colMesh.receiveShadow = true;
      ruG.add(colMesh);
      baseBoxColliders.push({ x: ruX + px, z: ruZ + pz, a: 0, hw: 0.55, hd: 0.55 });
    });
    // Back lintel beam across the northern pair
    box(ruG, 7.4, 0.65, 1.0, M.lumut, 0, 5.1, -3.1);
    // Central relic altar + supply crate
    box(ruG, 2.0, 0.72, 1.3, M.batu, 0, 0.85, -0.5);
    const rg = new THREE.Group();
    rg.position.set(0, 1.22, -0.5);
    box(rg, 1.05, 0.62, 0.7, M.papan, 0, 0.31, 0);
    box(rg, 1.1, 0.08, 0.74, sm(0xcfa648, 0.4, 0.5), 0, 0.65, 0);
    ruG.add(rg);
    cargoCrates.push({
      g: rg,
      x: ruX,
      z: ruZ - 0.5,
      opened: false,
      zone: 'base',
      label: 'Peti Reruntuhan Kuno',
      loot: { Logam: 3, 'Komponen Senjata': 1, 'Daging Kaleng': 2, Tali: 3, 'Jamu Kunyit Jahe': 1 },
    });
  }

  // ---------- INSTANCED VEGETATION, BUSHES, GRASS & ROCKS ----------
  const leafG = new THREE.PlaneGeometry(0.85, 3.1, 1, 5);
  leafG.translate(0, 1.55, 0);
  {
    const p = leafG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setX(i, p.getX(i) * (1 - y / 3.4));
      p.setZ(i, -y * y * 0.14);
    }
    leafG.computeVertexNormals();
  }
  const frondG = new THREE.PlaneGeometry(1, 1, 4, 12);
  {
    const p = frondG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) + 0.5;
      const x = p.getX(i) * (1 - u * 0.85) * 1.45 * (Math.round(u * 12) % 2 ? 0.5 : 1);
      p.setXYZ(i, x, 1.55 * u - 2.65 * u * u - Math.abs(x) * 0.42, u * 3.4);
    }
    frondG.computeVertexNormals();
  }
  const bushLeafG = new THREE.PlaneGeometry(1.15, 1.4, 2, 3);
  bushLeafG.translate(0, 0.7, 0);
  {
    const p = bushLeafG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setZ(i, -y * y * 0.25);
    }
    bushLeafG.computeVertexNormals();
  }
  const canopyGeo = new THREE.IcosahedronGeometry(1.85, 1);
  {
    const p = canopyGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V3().fromBufferAttribute(p, i);
      v.multiplyScalar(1 + Math.sin(v.x * 4.5 + v.z * 3.2) * 0.18);
      p.setXYZ(i, v.x, v.y * 0.68, v.z);
    }
    canopyGeo.computeVertexNormals();
  }

  const fan = (n: number, y: number, tilt: number, s: number) =>
    [...Array(n)].map((_, i) => mat4From(0, y, 0, tilt + (i % 2) * 0.24, (i * 2 * PI) / n, s));
  const clump = [
    [0, 0],
    [0.42, 0.2],
    [-0.3, 0.38],
    [0.12, -0.42],
    [-0.38, -0.22],
  ];
  const huskM = sm(0x4a5e18, 0.65);

  const types: VegType[] = [
    {
      // 0: Tall Tropical Canopy Tree (multi-tier rounded crown + flared trunk)
      n: 210,
      r: 0.5,
      hp: 4,
      name: 'Pohon Rimba Besar',
      sway: 0.025,
      parts: [
        { geo: cyl(0.22, 0.44, 5.2, 8), mat: M.kayu, locals: [mat4From(0, 2.5, 0)] },
        {
          geo: canopyGeo,
          mat: M.daunCard,
          locals: [mat4From(0, 5.8, 0, 0, 0, 1.35), mat4From(1.1, 5.2, 0.7, 0.1, 1.2, 0.9), mat4From(-1.0, 5.1, -0.6, -0.1, 2.4, 0.92)],
        },
      ],
      im: [],
    },
    {
      // 1: Coconut Palm
      n: 96,
      r: 0.4,
      hp: 4,
      name: 'Pohon Kelapa',
      sway: 0.055,
      parts: [
        {
          geo: cyl(0.2, 0.17, 0.76, 8),
          mat: M.kayu,
          locals: [...Array(10)].map((_, k) => {
            const y = 0.3 + k * 0.58;
            return mat4From(0.028 * y * y, y, 0, 0.055 * y, PI / 2, 1 - k * 0.02);
          }),
        },
        {
          geo: frondG,
          mat: M.daun,
          locals: [...Array(9)].map((_, k) => mat4From(0.95, 6.0, 0, (k % 2) * 0.28 - 0.18, (k * 2 * PI) / 9)),
        },
        {
          geo: new THREE.SphereGeometry(0.22, 8, 6),
          mat: huskM,
          locals: [mat4From(1.12, 5.65, 0), mat4From(0.76, 5.62, 0.22), mat4From(0.82, 5.65, -0.22)],
        },
      ],
      im: [],
    },
    {
      // 2: Bamboo Clump
      n: 74,
      r: 0.72,
      hp: 3,
      name: 'Rumpun Bambu',
      sway: 0.068,
      parts: [
        { geo: cyl(0.07, 0.09, 5.4, 6), mat: M.bambu, locals: clump.map((c) => mat4From(c[0], 2.7, c[1])) },
        { geo: leafG, mat: M.daun, locals: clump.map((c, i) => mat4From(c[0], 4.9, c[1], 0.8, i * 1.7, 0.52)) },
      ],
      im: [],
    },
    {
      // 3: Tropical Ferns & Bushes
      n: 360,
      r: 0,
      hp: 1,
      name: 'Semak Pakis',
      sway: 0.048,
      parts: [
        { geo: bushLeafG, mat: M.daun, locals: fan(6, 0, 0.78, 0.72) },
      ],
      im: [],
    },
    {
      // 4: Detailed Mossy Boulders / Mineable Rock
      n: 175,
      r: 0.96,
      hp: 4,
      name: 'Batu Tambang',
      sway: 0,
      parts: [{ geo: rockGeo, mat: M.batu, locals: [mat4From(0, 0.35, 0)] }],
      im: [],
    },
    {
      // 5: Highland Pine Trees
      n: 120,
      r: 0.45,
      hp: 4,
      name: 'Pinus Rimba',
      sway: 0.032,
      parts: [
        { geo: cyl(0.18, 0.34, 4.6, 8), mat: M.kayu, locals: [mat4From(0, 2.3, 0)] },
        { geo: cone(2.1, 2.8, 9), mat: M.pinus, locals: [mat4From(0, 3.6, 0)] },
        { geo: cone(1.55, 2.5, 9), mat: M.pinus, locals: [mat4From(0, 5.1, 0)] },
        { geo: cone(0.98, 2.1, 9), mat: M.pinus, locals: [mat4From(0, 6.5, 0)] },
      ],
      im: [],
    },
  ];

  const objs: WorldObj[] = [];
  {
    const sr = makeSeeded(2026);
    const tintColor = new THREE.Color();
    types.forEach((t, ti) => {
      t.im = t.parts.map((part) => {
        const im = new THREE.InstancedMesh(part.geo, part.mat, t.n * part.locals.length);
        im.castShadow = ti !== 3;
        im.receiveShadow = true;
        im.frustumCulled = false;
        baseWorld.add(im);
        return im;
      });
      for (let i = 0; i < t.n; i++) {
        let x = 0;
        let z = 0;
        let ok = false;
        let k = 0;
        while (!ok && k < 60) {
          k++;
          x = sr() * 212 - 106;
          z = sr() * 200 - 108;
          const cz = coastZ(x);
          const rd = Math.abs(x - riverX(z));
          const rw = riverW(z);
          const y = getBaseHeight(x, z);
          if (y < 0.25) continue;
          if (Math.hypot(x + 10, z - 49) < 16) continue;
          if (Math.hypot(x - 38, z - 59) < 9.5) continue;
          if (Math.hypot(x + 2, z - 54) < 7.5) continue;
          if (Math.hypot(x - ruX, z - ruZ) < 11) continue;
          if (Math.hypot(x - cvX, z - cvZ) < 10) continue;
          if (Math.hypot(x - wfX, z - wfZ) < 11) continue;
          if (ti === 1) ok = z > cz - 28 && z < cz - 4 && rd > rw + 2.5;
          else if (ti === 2) ok = rd > rw + 2.8 && rd < rw + 20 && z < cz - 16;
          else if (ti === 4) ok = rd > rw + 1.8 && z < cz - 3;
          else if (ti === 5) ok = z < -18 && rd > rw + 3.0;
          else ok = rd > rw + 3.2 && z < cz - 22;
        }
        if (!ok) continue;
        const s = ti === 4 ? sr() * 1.3 + 0.45 : sr() * 0.48 + 0.8;
        const y = getBaseHeight(x, z);
        const o: WorldObj = {
          t: ti,
          x,
          z,
          y,
          s,
          hp: t.hp,
          r: t.r * s,
          i: objs.length,
          ph: sr() * 6.28,
          m: mat4From(x, y - 0.08, z, 0, sr() * 7, s),
          ms: [],
        };
        o.ms = t.parts.map((part) => part.locals.map((lm) => o.m.clone().multiply(lm)));
        // Subtle per-instance organic color tint on foliage/rocks
        tintColor.setHSL(0.24 + (sr() - 0.5) * 0.05, 0.08 + sr() * 0.08, 0.9 + (sr() - 0.5) * 0.16);
        objs.push(o);
      }
    });
  }

  // Dense instanced grass tufts across inland tropical clearings
  const bladeGeo = new THREE.PlaneGeometry(0.45, 0.72, 1, 2);
  bladeGeo.translate(0, 0.36, 0);
  const grassCount = 900;
  const grassIM = new THREE.InstancedMesh(bladeGeo, M.rumput, grassCount);
  grassIM.receiveShadow = true;
  {
    const sr = makeSeeded(4409);
    const dm = new THREE.Matrix4();
    const dq = new THREE.Quaternion();
    const de = new THREE.Euler();
    const dv = V3();
    const ds = V3();
    const tc = new THREE.Color();
    let placed = 0;
    for (let i = 0; i < grassCount * 3 && placed < grassCount; i++) {
      const x = sr() * 190 - 95;
      const z = sr() * 150 - 95;
      const cz = coastZ(x);
      const rd = Math.abs(x - riverX(z));
      const y = getBaseHeight(x, z);
      if (y < 0.35 || z > cz - 26 || rd < riverW(z) + 1.8) continue;
      const s = 0.75 + sr() * 0.85;
      de.set((sr() - 0.5) * 0.25, sr() * PI, (sr() - 0.5) * 0.2);
      dq.setFromEuler(de);
      dv.set(x, y - 0.04, z);
      ds.set(s, s * (0.8 + sr() * 0.6), s);
      dm.compose(dv, dq, ds);
      grassIM.setMatrixAt(placed, dm);
      tc.setRGB(0.88 + sr() * 0.16, 0.92 + sr() * 0.14, 0.78 + sr() * 0.18);
      grassIM.setColorAt(placed, tc);
      placed++;
    }
    grassIM.count = placed;
    grassIM.instanceMatrix.needsUpdate = true;
    if (grassIM.instanceColor) grassIM.instanceColor.needsUpdate = true;
    grassIM.computeBoundingSphere();
    baseWorld.add(grassIM);
  }

  // ---------- WILD MEDICINAL HERBS ----------
  const makeHerbMesh = (kind: 'Daun Herbal' | 'Rimpang Kunyit') => {
    const g = new THREE.Group();
    if (kind === 'Daun Herbal') {
      const lm = new THREE.MeshStandardMaterial({ color: 0x1f8f34, roughness: 0.28, side: THREE.DoubleSide });
      const lg = new THREE.CircleGeometry(0.24, 8);
      lg.scale(0.85, 1.25, 1);
      lg.rotateX(-PI / 2);
      for (let i = 0; i < 6; i++) {
        const lf = new THREE.Mesh(lg, lm);
        const a = (i * PI) / 3;
        lf.position.set(Math.cos(a) * 0.2, 0.12 + (i % 2) * 0.06, Math.sin(a) * 0.2);
        lf.rotation.set(0.25, a, 0.18);
        lf.castShadow = true;
        g.add(lf);
      }
      const stem = new THREE.Mesh(cyl(0.03, 0.04, 0.2, 6), sm(0x2d6b24));
      stem.position.y = 0.08;
      g.add(stem);
    } else {
      const lm = new THREE.MeshStandardMaterial({ color: 0x46962a, roughness: 0.45, side: THREE.DoubleSide });
      const rm = new THREE.MeshStandardMaterial({ color: 0xe68419, roughness: 0.55 });
      const ym = new THREE.MeshStandardMaterial({ color: 0xf2b52c, roughness: 0.55 });
      const blG = new THREE.PlaneGeometry(0.24, 0.95, 1, 3);
      blG.translate(0, 0.48, 0);
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(blG, lm);
        b.rotation.set(0.32 + (i % 2) * 0.14, (i * 2 * PI) / 5, 0);
        b.castShadow = true;
        g.add(b);
      }
      for (let i = 0; i < 3; i++) {
        const rh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), i === 0 ? rm : ym);
        rh.scale.set(1.4, 0.75, 0.8);
        rh.position.set(Math.cos(i * 2.1) * 0.16, 0.07, Math.sin(i * 2.1) * 0.16);
        g.add(rh);
      }
    }
    return g;
  };

  const spawnHerbs = () => {
    herbs.forEach((h) => baseWorld.remove(h.g));
    herbs.length = 0;
    const sr = makeSeeded(7717);
    const list: Array<['Daun Herbal' | 'Rimpang Kunyit', number]> = [
      ['Daun Herbal', 32],
      ['Rimpang Kunyit', 28],
    ];
    list.forEach(([kind, count]) => {
      for (let i = 0; i < count; i++) {
        let x = 0;
        let z = 0;
        let ok = false;
        let k = 0;
        while (!ok && k < 50) {
          k++;
          x = sr() * 196 - 98;
          z = sr() * 140 - 100;
          const cz = coastZ(x);
          const rd = Math.abs(x - riverX(z));
          const rw = riverW(z);
          const y = getBaseHeight(x, z);
          ok = y > 0.35 && z < cz - 20 && rd > rw + 2.5 && Math.hypot(x + 10, z - 49) > 16;
        }
        if (!ok) continue;
        const g = makeHerbMesh(kind);
        g.position.set(x, getBaseHeight(x, z), z);
        g.rotation.y = sr() * 7;
        baseWorld.add(g);
        herbs.push({ g, x, z, kind, picked: false, respawn: 0 });
      }
    });
  };
  spawnHerbs();

  // ---------- CRASH SITE WRECKAGE (FLIGHT 407) ----------
  const crashSiteGroup = new THREE.Group();
  crashSiteGroup.visible = true; // visible on title live beach orbit for instant storytelling!
  baseWorld.add(crashSiteGroup);
  {
    const wy = getBaseHeight(-10, 49);
    const g = new THREE.Group();
    g.position.set(-10, wy + 0.55, 49);
    g.rotation.set(0.08, 0.58, -0.14);
    crashSiteGroup.add(g);
    const darkM = sm(0x2c3033, 0.5, 0.68);
    const wingM = sm(0xb8c0c4, 0.48, 0.48);
    const stripeM = sm(0x9a2a22, 0.58, 0.22);

    const f1 = new THREE.Mesh(cyl(0.96, 0.96, 6.0, 18).rotateX(PI / 2), M.karat);
    f1.castShadow = true;
    f1.receiveShadow = true;
    g.add(f1);
    const nose = new THREE.Mesh(cyl(0.24, 0.96, 2.8, 18).rotateX(PI / 2), M.karat);
    nose.position.z = 4.4;
    nose.castShadow = true;
    g.add(nose);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), darkM);
    tip.position.z = 5.82;
    g.add(tip);
    const cock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.64, 0.82, 0.95, 12, 1, false, -PI * 0.38, PI * 0.76).rotateX(PI / 2),
      sm(0x162b36, 0.14, 0.8),
    );
    cock.position.set(0, 0.28, 3.55);
    g.add(cock);
    box(g, 1.95, 0.2, 5.8, stripeM, 0, 0.04, 0);
    for (let z = -2.2; z <= 2.2; z += 0.95) {
      box(g, 1.96, 0.2, 0.34, sm(0x16242b, 0.2, 0.6), 0, 0.32, z);
    }
    const wL = buildWingMesh(6.2, 2.8, 1.0, 2.4, 0.16, wingM, false);
    wL.position.set(0.6, -0.22, 1.1);
    wL.rotation.z = -0.12;
    const wR = buildWingMesh(3.4, 2.4, 1.3, 1.2, 0.16, M.karat, true);
    wR.position.set(-0.6, -0.28, 0.9);
    wR.rotation.set(0.12, 0, 0.25);
    g.add(wL, wR);
    const engR = buildEnginePod(M.karat, darkM);
    engR.position.set(-2.2, -0.82, 0.1);
    engR.rotation.z = 0.22;
    const engL = buildEnginePod(wingM, darkM);
    engL.position.set(2.9, -0.88, -0.15);
    g.add(engR, engL);
    const emL = new THREE.PointLight(0xff7722, 1.9, 12, 2);
    emL.position.set(-2.2, -0.3, 0.1);
    g.add(emL);
    wreckSmoke.push(V3(-11.8, wy + 1.0, 47.8), V3(-7.4, wy + 1.2, 50.5));
    crashColliders.push(
      { x: -10, z: 49, a: 0.58, hw: 1.25, hd: 4.6 },
      { x: -7.1, z: 47.3, a: 0.58, hw: 2.6, hd: 1.3 },
      { x: -12.3, z: 50.2, a: 0.58, hw: 1.6, hd: 1.2 },
    );

    const ty = getBaseHeight(-18, 39);
    const t = new THREE.Group();
    t.position.set(-18, ty + 0.52, 39);
    t.rotation.set(-0.12, 2.15, 0.2);
    crashSiteGroup.add(t);
    const tf = new THREE.Mesh(cyl(0.28, 0.95, 4.1, 16).rotateX(PI / 2), M.karat);
    tf.castShadow = true;
    t.add(tf);
    const finS = new THREE.Shape();
    finS.moveTo(0, 0);
    finS.lineTo(2.4, 0);
    finS.lineTo(0.35, 3.1);
    finS.lineTo(-0.6, 3.1);
    finS.closePath();
    const finG = new THREE.ExtrudeGeometry(finS, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    finG.rotateY(PI / 2);
    finG.translate(-0.08, 0.45, -0.2);
    t.add(new THREE.Mesh(finG, stripeM));
    const stabR = buildWingMesh(3.2, 1.25, 0.5, 1.1, 0.1, wingM, true);
    stabR.position.set(-0.25, 0.45, -0.7);
    const stabL = buildWingMesh(3.2, 1.25, 0.5, 1.1, 0.1, wingM, false);
    stabL.position.set(0.25, 0.45, -0.7);
    t.add(stabR, stabL);
    wreckSmoke.push(V3(-18, ty + 1.3, 39));
    crashColliders.push({ x: -18, z: 39, a: 2.15, hw: 1.4, hd: 2.6 });

    const seatM = sm(0x2f4868);
    const caseMs = [sm(0x8a3a26), sm(0x2f4b3e), sm(0x4a3d66), sm(0xb08a38)];
    [
      [-6.5, 53.2, 0.4],
      [-14.2, 52.6, 1.7],
      [-15.1, 44.8, 2.4],
    ].forEach(([x, z, a]) => {
      const s = new THREE.Group();
      s.position.set(x, getBaseHeight(x, z) + 0.12, z);
      s.rotation.set(R(0.3, -0.3), a, R(0.4, -0.4));
      box(s, 0.55, 0.12, 0.55, seatM, 0, 0.18, 0);
      box(s, 0.55, 0.65, 0.12, seatM, 0, 0.52, -0.22);
      crashSiteGroup.add(s);
      crashCircles.push({ x, z, r: 0.42 });
    });
    [
      [-4.2, 52.3, 0.9],
      [-8.1, 54.8, 2.1],
      [-13.5, 47.2, 0.4],
      [-6.8, 46.8, 1.5],
    ].forEach(([x, z, a], i) => {
      box(crashSiteGroup, 0.7, 0.26, 0.48, caseMs[i % caseMs.length], x, getBaseHeight(x, z) + 0.13, z).rotation.y = a;
    });

    const cx = LANDMARKS.cargoCrate.x;
    const cz = LANDMARKS.cargoCrate.z;
    const cy = getBaseHeight(cx, cz);
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.rotation.y = 0.3;
    crashSiteGroup.add(cg);
    box(cg, 1.15, 0.72, 0.78, M.papan, 0, 0.36, 0);
    box(cg, 1.2, 0.08, 0.82, sm(0xd87c1e, 0.58), 0, 0.73, 0);
    box(cg, 0.24, 0.22, 0.82, sm(0xfff4d0), 0, 0.36, 0);
    crashCircles.push({ x: cx, z: cz, r: 0.68 });
    cargoCrates.unshift({
      g: cg,
      x: cx,
      z: cz,
      opened: false,
      zone: 'base',
      label: 'Kargo Penerbangan 407',
      loot: { Perban: 2, Kain: 3, Ranting: 4, 'Batu Kecil': 3 },
    });
  }

  // ---------- REPAIRABLE BOAT (EAST BEACH) ----------
  const boatPos = LANDMARKS.boat;
  const boatGroup = new THREE.Group();
  {
    const by = getBaseHeight(boatPos.x, boatPos.z);
    boatGroup.position.set(boatPos.x, by + 0.15, boatPos.z);
    boatGroup.rotation.y = 0.12;
    baseWorld.add(boatGroup);
    const rubber = sm(0xd87a24, 0.55);
    const patchM = sm(0x2a2d2f, 0.7);
    [-0.85, 0.85].forEach((s) => {
      const t = new THREE.Mesh(cyl(0.32, 0.32, 3.4, 12).rotateX(PI / 2), rubber);
      t.position.set(s, 0.32, 0);
      t.castShadow = true;
      boatGroup.add(t);
    });
    box(boatGroup, 1.8, 0.12, 3.2, M.papan, 0, 0.15, 0);
    const bow = new THREE.Mesh(cyl(0.32, 0.32, 1.9, 12).rotateZ(PI / 2), rubber);
    bow.position.set(0, 0.34, 1.65);
    boatGroup.add(bow);
    box(boatGroup, 1.7, 0.6, 0.14, M.kayu, 0, 0.38, -1.6);
    box(boatGroup, 0.42, 0.65, 0.48, sm(0x283238, 0.45, 0.6), 0, 0.68, -1.85);
    const dmg = new THREE.Group();
    box(dmg, 0.4, 0.2, 0.4, patchM, 0.85, 0.56, 0.4);
    box(dmg, 0.45, 0.1, 0.7, sm(0x3a2a1a), -0.1, 0.24, 0.2).rotation.y = 0.5;
    boatGroup.add(dmg);
    box(boatGroup, 0.08, 2.8, 0.08, M.bambu, -0.85, 1.5, -1.5);
    const flag = box(boatGroup, 0.7, 0.4, 0.05, sm(0xff4433), -0.48, 2.6, -1.5);
    boatGroup.userData.dmg = dmg;
    boatGroup.userData.flag = flag;
    baseBoxColliders.push({ x: boatPos.x, z: boatPos.z, a: 0.12, hw: 1.15, hd: 1.85 });
  }
  const syncBoatVisual = (fixed: boolean) => {
    boatGroup.userData.dmg.visible = !fixed;
    boatGroup.userData.flag.material = sm(fixed ? 0x38e86b : 0xff4433);
  };

  // ---------- EXPEDITION WORLD ----------
  const eGeo = new THREE.PlaneGeometry(180, 180, 96, 96);
  eGeo.rotateX(-PI / 2);
  {
    const p = eGeo.attributes.position;
    const c: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const y = getExpHeight(x, z);
      p.setY(i, y);
      const e = Math.max(Math.abs(x), Math.abs(z));
      const sand = cl((e - 54) / 14, 0, 1);
      const mud = cl(1 - Math.hypot(x, z - 4) / 24, 0, 1);
      let r = 0.34;
      let g = 0.4;
      let b = 0.24;
      r = lerp(r, 0.42, mud);
      g = lerp(g, 0.37, mud);
      b = lerp(b, 0.27, mud);
      r = lerp(r, 0.76, sand);
      g = lerp(g, 0.66, sand);
      b = lerp(b, 0.46, sand);
      c.push(r, g, b);
    }
    eGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    eGeo.computeVertexNormals();
  }
  const expGround = new THREE.Mesh(eGeo, M.tanah);
  expGround.receiveShadow = true;
  expWorld.add(expGround);
  const expSea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 30, 30).rotateX(-PI / 2), M.laut);
  expSea.position.y = -0.35;
  expWorld.add(expSea);

  // Arrival boat
  const eb = new THREE.Group();
  eb.position.set(0, getExpHeight(0, 58) + 0.15, 58);
  eb.rotation.y = PI;
  expWorld.add(eb);
  [-0.85, 0.85].forEach((s) => {
    const t = new THREE.Mesh(cyl(0.32, 0.32, 3.4, 10).rotateX(PI / 2), sm(0x329855, 0.55));
    t.position.set(s, 0.32, 0);
    eb.add(t);
  });
  box(eb, 1.8, 0.12, 3.2, M.papan, 0, 0.15, 0);

  const addWall = (x: number, z: number, w: number, h: number, d: number, a: number, mat: THREE.Material = M.beton) => {
    const y = getExpHeight(x, z);
    box(expWorld, w, h, d, mat, x, y + h / 2 - 0.1, z).rotation.y = a;
    expWalls.push({ x, z, a, hw: w / 2 + 0.38, hd: d / 2 + 0.38 });
  };
  addWall(-10, 2, 10, 2.8, 0.5, 0);
  addWall(10, 2, 10, 2.8, 0.5, 0);
  addWall(-15, -6, 9, 2.6, 0.5, PI / 2);
  addWall(15, -6, 9, 2.6, 0.5, PI / 2);
  addWall(0, -12, 14, 3.1, 0.5, 0);
  addWall(-28, 14, 6, 2.4, 2.6, 0.2, M.karat);
  addWall(24, 18, 6, 2.4, 2.6, -0.3, M.karat);
  addWall(-26, -26, 8, 2.6, 0.5, 0.5);
  addWall(16, -22, 6, 2.4, 2.6, 0.8, M.karat);

  const wy = getExpHeight(-6, -5);
  const wt = new THREE.Group();
  wt.position.set(-6, wy, -5);
  expWorld.add(wt);
  [-1, 1].forEach((i) =>
    [-1, 1].forEach((j) => {
      box(wt, 0.25, 5.5, 0.25, M.kayu, i * 1.6, 2.75, j * 1.6);
      expWalls.push({ x: -6 + i * 1.6, z: -5 + j * 1.6, a: 0, hw: 0.35, hd: 0.35 });
    }),
  );
  box(wt, 3.8, 0.2, 3.8, M.papan, 0, 4.2, 0);
  box(wt, 4.2, 0.18, 4.2, M.karat, 0, 6.2, 0);

  for (let i = 0; i < 60; i++) {
    const x = R(64, -64);
    const z = R(52, -54);
    if (Math.hypot(x, z - 4) < 10 || Math.hypot(x - 42, z + 34) < 10 || Math.hypot(x, z - 58) < 9) continue;
    const y = getExpHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    expWorld.add(g);
    if (i % 3 === 0) {
      const r = new THREE.Mesh(rockGeo, M.batu);
      const s = R(1.7, 0.8);
      r.scale.setScalar(s);
      r.position.y = 0.25 * s;
      r.castShadow = true;
      g.add(r);
      expWalls.push({ x, z, a: 0, hw: s * 0.88, hd: s * 0.88 });
    } else {
      const tr = new THREE.Mesh(cyl(0.15, 0.28, R(6, 4), 6), M.kayu);
      tr.position.y = 2.2;
      tr.castShadow = true;
      g.add(tr);
      const top = new THREE.Mesh(cone(1.8, 3.2, 8), M.pinus);
      top.position.y = 4.5;
      top.castShadow = true;
      g.add(top);
      expWalls.push({ x, z, a: 0, hw: 0.48, hd: 0.48 });
    }
  }

  // Extraction Lighthouse with rotating beacon beam
  const ex = LANDMARKS.extractLighthouse.x;
  const ez = LANDMARKS.extractLighthouse.z;
  const ey = getExpHeight(ex, ez);
  const lh = new THREE.Group();
  lh.position.set(ex, ey, ez);
  expWorld.add(lh);
  const lhBase = new THREE.Mesh(cyl(1.5, 2.2, 9, 14), M.beton);
  lhBase.position.y = 4.5;
  lhBase.castShadow = true;
  lh.add(lhBase);
  expWalls.push({ x: ex, z: ez, a: 0, hw: 2.1, hd: 2.1 });
  const lhStripe = new THREE.Mesh(cyl(1.68, 1.9, 2.2, 14), sm(0xb82e24, 0.6));
  lhStripe.position.y = 5;
  lh.add(lhStripe);
  const lhTop = new THREE.Mesh(cyl(1.65, 1.65, 1.5, 14), sm(0x283236, 0.3, 0.72));
  lhTop.position.y = 9.6;
  lh.add(lhTop);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x4dff88 }),
  );
  lamp.position.y = 9.7;
  lh.add(lamp);
  const roof = new THREE.Mesh(cone(1.9, 1.8, 14), sm(0x9a2c24, 0.5));
  roof.position.y = 11.1;
  lh.add(roof);

  // Rotating volumetric-style light beam cone
  const lighthouseBeam = new THREE.Group();
  lighthouseBeam.position.set(0, 9.7, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x6dff9e,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(cone(4.5, 28, 14).rotateX(PI / 2), beamMat);
  beamCone.position.z = 14;
  lighthouseBeam.add(beamCone);
  lh.add(lighthouseBeam);

  const extLight = new THREE.PointLight(0x3dff80, 4.5, 38, 1.6);
  extLight.position.set(ex, ey + 9.8, ez);
  expWorld.add(extLight);
  const extRingMat = new THREE.MeshBasicMaterial({
    color: 0x3dff80,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const extRing = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.4, 36).rotateX(-PI / 2), extRingMat);
  extRing.position.set(ex, ey + 0.18, ez);
  expWorld.add(extRing);
  const flr = new THREE.Mesh(cyl(0.18, 0.18, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0x3dff80 }));
  flr.position.set(ex - 2.4, ey + 0.3, ez + 1.8);
  expWorld.add(flr);
  const extSmokePos = V3(ex - 2.4, ey + 0.65, ez + 1.8);

  const expPts = [
    [-2, -6],
    [9, -8],
    [-12, -2],
    [-28, 17],
    [24, 21],
    [-26, -23],
    [16, -19],
    [26, -4],
  ];
  expPts.forEach(([x, z], i) => {
    const cg = new THREE.Group();
    cg.position.set(x, getExpHeight(x, z), z);
    cg.rotation.y = R(3);
    expWorld.add(cg);
    box(cg, 1.15, 0.68, 0.75, M.karat, 0, 0.34, 0);
    box(cg, 1.2, 0.1, 0.8, sm(0x3b6e44, 0.5), 0, 0.7, 0);
    box(cg, 0.28, 0.16, 0.8, sm(0xe9c46a, 0.4, 0.5), 0, 0.45, 0);
    expCrates.push({ g: cg, x, z, opened: false, zone: 'exp', label: 'Peti Loot Langka', loot: {}, idx: i });
  });

  const resetExpCrates = () => {
    expCrates.forEach((c) => {
      c.opened = false;
      c.g.visible = true;
      const loot: Record<string, number> = {
        'Komponen Senjata': Math.random() < 0.75 ? 1 : 2,
        Peluru: Math.floor(R(7, 3)),
        Logam: Math.floor(R(4, 2)),
      };
      if (Math.random() < 0.65) loot.Perban = 1;
      if (Math.random() < 0.55) loot['Daging Kaleng'] = 1;
      if (Math.random() < 0.45) loot['Obat Kuat'] = 1;
      if (Math.random() < 0.5) loot.Kain = 2;
      if (Math.random() < 0.5) loot.Tali = 1;
      c.loot = loot;
    });
  };
  resetExpCrates();

  return {
    baseWorld,
    expWorld,
    baseStructs,
    expStructs,
    crashSiteGroup,
    boatGroup,
    ocean,
    foam,
    foamMat,
    glintMat,
    waterfallMat,
    waterfallMistPos,
    extRing,
    extRingMat,
    extLight,
    lighthouseBeam,
    extSmokePos,
    caveCrystalLight,
    rockGeo,
    types,
    objs,
    herbs,
    cargoCrates,
    expCrates,
    wreckSmoke,
    crashColliders,
    crashCircles,
    baseBoxColliders,
    expWalls,
    grassIM,
    spawnHerbs,
    resetExpCrates,
    syncBoatVisual,
  };
}
