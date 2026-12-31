export type ZoneId = 'base' | 'exp';

export interface Vec2 {
  x: number;
  z: number;
}

export interface BoxCollider {
  x: number;
  z: number;
  a: number;
  hw: number;
  hd: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export const cl = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = cl((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Naturally meandering freshwater river from northern waterfall cliff (-114) to southern beach estuary
export const riverX = (z: number): number =>
  Math.sin(z * 0.042) * 18 + Math.sin(z * 0.095 + 1.2) * 5.5 - 4;

export const riverW = (z: number): number =>
  4.6 + cl((z + 24) / 92, 0, 1) * 3.6;

export const coastZ = (x: number): number =>
  62 + Math.sin(x * 0.05) * 6 + Math.cos(x * 0.11) * 2.8;

export const FORD_ZS = [-76, -34, 8, 38] as const;

// Landmark locations on Base Island
export const LANDMARKS = {
  crashSite: { x: -10, z: 49 },
  tailWreck: { x: -18, z: 39 },
  cargoCrate: { x: -5, z: 51.5 },
  boat: { x: 38, z: 59 },
  waterfall: { x: riverX(-106), z: -106 },
  secretCave: { x: -78, z: -26 },
  ruins: { x: 52, z: -32 },
  extractLighthouse: { x: 42, z: -34 },
} as const;

export function getBaseHeight(x: number, z: number): number {
  const cz = coastZ(x);
  if (z > cz + 22) return -3.4;

  let y =
    Math.sin(x * 0.065) * Math.cos(z * 0.06) * 1.6 +
    Math.sin(x * 0.16 + z * 0.12) * 0.34;

  // Dramatic northern ridge & mountain peaks behind the waterfall
  const north = cl((-z - 42) / 56, 0, 1);
  y += north * (Math.sin(x * 0.07) * Math.cos(z * 0.065) * 3.4 + 4.8);
  const peakN = cl((-z - 88) / 28, 0, 1);
  y += peakN * (6.8 + Math.sin(x * 0.09) * 2.8);

  // Western sea-cliff ridge (hosts the hidden sea cave / grotto)
  const westRidge = cl((-x - 66) / 34, 0, 1);
  y += westRidge * (4.2 + Math.cos(z * 0.08) * 1.6);

  // Eastern rocky highland
  const eastRidge = cl((x - 74) / 34, 0, 1);
  y += eastRidge * (3.2 + Math.sin(z * 0.09) * 1.2);

  // Smooth beach slope down to sea floor
  if (z > cz - 24) {
    const t = cl((z - (cz - 24)) / 42, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    y = y * (1 - smooth) + -2.8 * smooth;
  }

  // Carve meandering river channel and rocky fords
  if (z < cz + 16 && z > -118) {
    const rw = riverW(z);
    const d = Math.abs(x - riverX(z));
    const bankOuter = rw + 6.4;
    if (d < bankOuter) {
      const bankT = 1 - smoothstep(rw * 0.55, bankOuter, d);
      const shallow = FORD_ZS.some((f) => Math.abs(z - f) < 4.2);
      const bedDepth = shallow ? -0.6 : -1.2;
      const innerT = 1 - smoothstep(0, rw * 0.98, d);
      const riverProfile = lerp(-0.14, bedDepth, innerT);
      y = lerp(y, riverProfile, bankT);
    }
  }

  // Gently flatten crash clearing so plane wreckage sits grounded
  const cd = Math.hypot(x + 10, z - 49);
  if (cd < 14) {
    const k = 1 - cd / 14;
    y = y * (1 - k * 0.55) + 0.78 * k * 0.55;
  }

  // Flatten ancient ruins plateau
  const ruD = Math.hypot(x - LANDMARKS.ruins.x, z - LANDMARKS.ruins.z);
  if (ruD < 13) {
    const k = 1 - smoothstep(6, 13, ruD);
    y = lerp(y, 1.4, k * 0.7);
  }

  // Flatten secret cave approach apron
  const cvD = Math.hypot(x - LANDMARKS.secretCave.x, z - LANDMARKS.secretCave.z);
  if (cvD < 11) {
    const k = 1 - smoothstep(4.5, 11, cvD);
    y = lerp(y, 1.35, k * 0.65);
  }

  return y;
}

export function getExpHeight(x: number, z: number): number {
  let y =
    Math.sin(x * 0.07) * Math.cos(z * 0.065) * 1.5 +
    Math.sin(x * 0.14 - z * 0.11) * 0.5;
  const rd = Math.hypot(x - 42, z + 34);
  if (rd < 26) {
    const k = 1 - rd / 26;
    y += k * k * 5.1;
  }
  const pd = Math.hypot(x, z - 4);
  if (pd < 28) {
    const k = 1 - pd / 28;
    y = y * (1 - k * 0.7) + 1.6 * k * 0.7;
  }
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e > 66) {
    const t = cl((e - 66) / 22, 0, 1);
    y = y * (1 - t) + -2.8 * t;
  }
  return y;
}

export function getTerrainHeight(x: number, z: number, zone: ZoneId): number {
  return zone === 'exp' ? getExpHeight(x, z) : getBaseHeight(x, z);
}

export function isFreshRiver(x: number, z: number, zone: ZoneId): boolean {
  return (
    zone === 'base' &&
    z < coastZ(x) - 9 &&
    z > -110 &&
    Math.abs(x - riverX(z)) < riverW(z) + 1.5
  );
}

export function isInOcean(x: number, z: number, zone: ZoneId): boolean {
  if (zone !== 'base') return false;
  return z > coastZ(x) - 8 && getBaseHeight(x, z) < -0.2;
}

export function isDeepOceanSwim(x: number, z: number, zone: ZoneId): boolean {
  if (zone !== 'base') return false;
  return z > coastZ(x) - 6 && getBaseHeight(x, z) < -0.72;
}

export function pushOutBox(pos: Vec2, w: BoxCollider, pad = 0): boolean {
  const dx = pos.x - w.x;
  const dz = pos.z - w.z;
  const c = Math.cos(w.a);
  const s = Math.sin(w.a);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const hw = w.hw + pad;
  const hd = w.hd + pad;
  if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
    const ox = hw - Math.abs(lx);
    const oz = hd - Math.abs(lz);
    let nx = lx;
    let nz = lz;
    if (ox < oz) nx = lx < 0 ? -hw : hw;
    else nz = lz < 0 ? -hd : hd;
    pos.x = w.x + nx * c + nz * s;
    pos.z = w.z - nx * s + nz * c;
    return true;
  }
  return false;
}

export function pushOutCircle(
  pos: Vec2,
  cx: number,
  cz: number,
  rad: number,
): boolean {
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  if (Math.abs(dx) < rad && Math.abs(dz) < rad) {
    const d = Math.hypot(dx, dz);
    if (d < rad) {
      if (d > 0.001) {
        const inv = rad / d;
        pos.x = cx + dx * inv;
        pos.z = cz + dz * inv;
      } else {
        pos.x = cx + rad;
        pos.z = cz;
      }
      return true;
    }
  }
  return false;
}
