import {
  DISTRICTS,
  EconomyStock,
  GameSettings,
  ISLAND_RADIUS,
  JobDef,
  JobId,
  JOBS,
  LANDMARKS,
  MARKET_ITEMS,
  OjolOrder,
  SAVE_VERSION,
  SaveData,
  SaveSlotMeta,
  WATER_LEVEL,
} from './types';

export const SAVE_SLOT_PREFIX = 'nusantara_life_slot_v1_';
export const SAVE_META_KEY = 'nusantara_life_meta_v1';
export const SAVE_LAST_KEY = 'nusantara_life_last_slot_v1';

// ------------------------------------------------------------------
// 1. DETERMINISTIC TERRAIN HEIGHTFIELD & ROAD NETWORK MATH
// ------------------------------------------------------------------

export interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  width: number;
}

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Central Kota Arunika grid
  { ax: -62, az: 0, bx: 64, bz: 0, width: 10 },
  { ax: 0, az: -62, bx: 0, bz: 62, width: 10 },
  { ax: -62, az: -32, bx: 62, bz: -32, width: 8 },
  { ax: -62, az: 32, bx: 62, bz: 32, width: 8 },
  { ax: -34, az: -58, bx: -34, bz: 58, width: 7.5 },
  { ax: 34, az: -58, bx: 34, bz: 58, width: 7.5 },
  // Kota -> Desa Sukamaju
  { ax: -34, az: -32, bx: -96, bz: -64, width: 8.5 },
  { ax: -96, az: -64, bx: -96, bz: -116, width: 8.0 },
  { ax: -136, az: -88, bx: -58, bz: -88, width: 8.0 },
  // Kota -> Kota Bahari
  { ax: 64, az: 0, bx: 104, bz: 48, width: 8.5 },
  { ax: 62, az: 32, bx: 104, bz: 48, width: 8.0 },
  { ax: 104, az: 48, bx: 128, bz: 54, width: 7.0 },
  { ax: 104, az: 48, bx: 126, bz: 22, width: 6.5 },
  // Kota -> Kawasan Industri
  { ax: 0, az: 62, bx: 10, bz: 112, width: 9.0 },
  { ax: -26, az: 112, bx: 58, bz: 112, width: 8.5 },
  // Kota -> Pegunungan Lestari (winding highland road)
  { ax: -34, az: 32, bx: -68, bz: 58, width: 7.5 },
  { ax: -68, az: 58, bx: -88, bz: 82, width: 7.5 },
  { ax: -88, az: 82, bx: -112, bz: 98, width: 7.0 },
  // Industri <-> Bahari coastal connector
  { ax: 58, az: 112, bx: 96, bz: 68, width: 7.5 },
  // Desa <-> Pegunungan western ring
  { ax: -120, az: -64, bx: -112, bz: 40, width: 7.0 },
  { ax: -112, az: 40, bx: -108, bz: 96, width: 7.0 },
];

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Shortest signed angle difference (a -> b) in [-PI, PI]. */
export function wrapAngleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function getRoadInfo(x: number, z: number): { dist: number; width: number; t: number; seg: RoadSegment } {
  let best = ROAD_SEGMENTS[0];
  let bestEdge = Infinity;
  let bestDist = Infinity;
  let bestT = 0;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const vx = s.bx - s.ax;
    const vz = s.bz - s.az;
    const len2 = vx * vx + vz * vz;
    const t = len2 > 0 ? clamp(((x - s.ax) * vx + (z - s.az) * vz) / len2, 0, 1) : 0;
    const px = s.ax + vx * t;
    const pz = s.az + vz * t;
    const d = Math.hypot(x - px, z - pz);
    const edge = d - s.width * 0.5;
    if (edge < bestEdge) {
      bestEdge = edge;
      bestDist = d;
      bestT = t;
      best = s;
    }
  }
  return { dist: bestDist, width: best.width, t: bestT, seg: best };
}

export function distToSegment(px: number, pz: number, s: RoadSegment): number {
  const vx = s.bx - s.ax;
  const vz = s.bz - s.az;
  const wx = px - s.ax;
  const wz = pz - s.az;
  const c1 = vx * wx + vz * wz;
  if (c1 <= 0) return Math.hypot(px - s.ax, pz - s.az);
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) return Math.hypot(px - s.bx, pz - s.bz);
  const b = c1 / c2;
  return Math.hypot(px - (s.ax + b * vx), pz - (s.az + b * vz));
}

export function roadProximity(x: number, z: number): { dist: number; width: number } {
  let best = 9999;
  let width = 8;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const d = distToSegment(x, z, s);
    if (d - s.width * 0.5 < best - width * 0.5) {
      best = d;
      width = s.width;
    }
  }
  return { dist: best, width };
}

export function isOnRoad(x: number, z: number, margin = 0): boolean {
  const r = roadProximity(x, z);
  return r.dist <= r.width * 0.5 + margin;
}

export function hash2D(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function getGroundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Coastline falloff around east/south-east for Kota Bahari beach & ocean
  const coastBias = x > 60 ? (x - 60) * 0.25 : 0;
  const edge = smoothstep(ISLAND_RADIUS - 36, ISLAND_RADIUS + 8, r + coastBias);

  // Base gentle rolling topography
  let h = (vNoise(x * 0.015, z * 0.015) - 0.45) * 3.2;

  // Flat central Kota Arunika
  const cityFlat = 1 - smoothstep(48, 76, r);
  h = lerp(h, 0.25, cityFlat);

  // Desa Sukamaju gently flat valley for sawah & village
  const desaDist = Math.hypot(x + 96, z + 86);
  const desaFlat = 1 - smoothstep(46, 72, desaDist);
  h = lerp(h, 0.35, desaFlat);

  // Pegunungan Lestari rise in SW
  const mtDist = Math.hypot(x + 114, z + -102);
  const mtRise = (1 - smoothstep(14, 78, mtDist)) * 12.5;
  const mtDetail = (1 - smoothstep(20, 82, mtDist)) * vNoise(x * 0.05, z * 0.05) * 2.2;
  h += mtRise + mtDetail;

  // Flatter plateau at Wisata Puncak
  const wisataFlat = 1 - smoothstep(10, 22, Math.hypot(x + 108, z - 98));
  h = lerp(h, 7.6, wisataFlat);

  // Kawasan Industri flat pad
  const indDist = Math.hypot(x - 20, z - 112);
  const indFlat = 1 - smoothstep(42, 64, indDist);
  h = lerp(h, 0.3, indFlat);

  // Kota Bahari sandy beach slope toward ocean (+X)
  const bahariDist = Math.hypot(x - 104, z - 48);
  const bahariSlope = 1 - smoothstep(15, 65, bahariDist);
  if (bahariSlope > 0) {
    const beachH = lerp(0.45, -1.6, smoothstep(108, 152, x));
    h = lerp(h, beachH, bahariSlope);
  }

  // Smooth coastline plunge to seabed
  h = lerp(h, -4.5, edge);

  // Keep harbor & ocean floor east of x=142 below water
  if (x > 136 && z > -20 && z < 110) {
    h = Math.min(h, lerp(0.05, -3.5, smoothstep(132, 165, x)));
  }

  // Gently level pads right under every landmark so no building floats
  for (let i = 0; i < LANDMARKS.length; i++) {
    const lm = LANDMARKS[i];
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < 16) {
      const target = lm.id === 'wisata_gunung' ? 7.6 : lm.id === 'kebun_gunung' ? 2.6 : lm.id === 'pantai_bahari' ? 0.12 : 0.28;
      if (lm.kind !== 'pelabuhan') {
        h = lerp(h, target, (1 - smoothstep(8, 16, d)) * 0.85);
      }
    }
  }

  // Smoothly flatten road corridors so terrain/grass NEVER pokes through asphalt!
  // Base raw height uses fixed endpoint elevation logic for smooth slopes across junctions.
  const ri = getRoadInfo(x, z);
  const edgeMargin = ri.width * 0.5 + 3.2;
  if (ri.dist < edgeMargin) {
    const flatBlend = 1 - smoothstep(ri.width * 0.5 + 0.35, edgeMargin, ri.dist);
    const s = ri.seg;
    // Compute smooth target road elevation from endpoints without recursion
    const sampleBase = (sx: number, sz: number) => {
      const rr = Math.hypot(sx, sz);
      const cb = sx > 60 ? (sx - 60) * 0.25 : 0;
      const ed = smoothstep(ISLAND_RADIUS - 36, ISLAND_RADIUS + 8, rr + cb);
      let hh = (vNoise(sx * 0.015, sz * 0.015) - 0.45) * 3.2;
      hh = lerp(hh, 0.25, 1 - smoothstep(48, 76, rr));
      hh = lerp(hh, 0.35, 1 - smoothstep(46, 72, Math.hypot(sx + 96, sz + 86)));
      const md = Math.hypot(sx + 114, sz - 102);
      hh += (1 - smoothstep(14, 78, md)) * 12.5;
      hh = lerp(hh, 7.6, 1 - smoothstep(10, 22, Math.hypot(sx + 108, sz - 98)));
      hh = lerp(hh, 0.3, 1 - smoothstep(42, 64, Math.hypot(sx - 20, sz - 112)));
      const bd = Math.hypot(sx - 104, sz - 48);
      const bs = 1 - smoothstep(15, 65, bd);
      if (bs > 0) hh = lerp(hh, lerp(0.45, -1.6, smoothstep(108, 152, sx)), bs);
      hh = lerp(hh, -4.5, ed);
      return Math.max(WATER_LEVEL + 0.32, hh);
    };
    const hA = sampleBase(s.ax, s.az);
    const hB = sampleBase(s.bx, s.bz);
    const roadTarget = lerp(hA, hB, ri.t);
    // Keep slightly depressed right under center asphalt plane so terrain never Z-fights
    h = lerp(h, roadTarget - 0.04, flatBlend * 0.96);
  }

  return h;
}

export function isWater(x: number, z: number): boolean {
  return getGroundHeight(x, z) < WATER_LEVEL;
}

export function getDistrictAt(x: number, z: number): typeof DISTRICTS[number] {
  let best = DISTRICTS[0];
  let bestD = Infinity;
  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.center.x, z - d.center.z);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best;
}

export function formatRp(n: number): string {
  const neg = n < 0;
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-Rp ' : 'Rp ') + s;
}

export function formatClock(hours: number): string {
  const h = ((Math.floor(hours) % 24) + 24) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ------------------------------------------------------------------
// 2. DEFAULT STATE & SAVE / LOAD SYSTEM (VERSIONED + ROBUST)
// ------------------------------------------------------------------

export function defaultSettings(): GameSettings {
  return {
    graphics: 'medium',
    renderScale: 1.0,
    shadowQuality: 'medium',
    textureQuality: 'medium',
    viewDistance: 360,
    fpsLimit: 60,
    musicVolume: 0.35,
    sfxVolume: 0.65,
    cameraSensitivity: 1.0,
    joystickSize: 1.0,
    invertCamera: false,
    defaultCamera: 'third',
  };
}

export function createInitialEconomy(): EconomyStock {
  const eco: EconomyStock = {};
  for (const item of MARKET_ITEMS) {
    eco[item.id] = { qty: 24, supply: 20, demand: 20, price: item.basePrice };
  }
  return eco;
}

export function createNewGameData(slotName = 'Permainan Baru'): SaveData {
  return {
    version: SAVE_VERSION,
    slotName,
    updatedAt: Date.now(),
    player: {
      x: -14,
      y: getGroundHeight(-14, -8),
      z: -8,
      yaw: Math.PI,
      outfit: 'ojol',
      ownedOutfits: ['kasual', 'ojol', 'sppg'],
      hunger: 88,
      thirst: 86,
      energy: 92,
      reputation: 12,
      social: 20,
      money: 125000,
      bankBalance: 250000,
      carrying: null,
      locationId: 'kota',
    },
    inventory: {
      air_mineral: 2,
      nasi_goreng: 1,
      beras: 2,
    },
    career: {
      jobId: 'ojol',
      level: 1,
      xp: 0,
      shiftsDone: 0,
      rejectedJobs: [],
    },
    vehicles: {
      owned: ['matic'],
      active: 'matic',
      fuel: { matic: 42 },
      damage: { matic: 0 },
      parked: { matic: { x: -15.6, z: -10.4, yaw: 0.48 } },
    },
    properties: ['rumah_raka'],
    ojol: {
      online: false,
      rating: 4.9,
      trips: 0,
      totalIncome: 0,
      history: [],
    },
    kopdes: {
      cash: 450000,
      stock: { beras: 18, sayur: 14, ikan: 8, bumbu: 12, mie_instan: 10, air_mineral: 20 },
      totalProfit: 0,
      transactions: [],
    },
    sppg: {
      ingredients: { beras: 12, sayur: 12, ikan: 8, bumbu: 10 },
      prepared: 0,
      packedBoxes: 0,
      loadedBoxes: 0,
      deliveredToday: 0,
      dailyTarget: 6,
      score: 0,
      scheduleLabel: '10:30 — SDN Sukamaju 01',
    },
    economy: createInitialEconomy(),
    bankLog: [
      { id: 'init', ts: Date.now(), desc: 'Saldo Awal Rekening NUSABANK', amount: 250000 },
    ],
    world: {
      day: 1,
      timeOfDay: 17.1,
      weather: 'cerah',
    },
    missions: [
      'Aktifkan NUSAJEK di smartphone dan selesaikan 1 pesanan',
      'Kunjungi Kopdes Merah Putih di Desa Sukamaju',
      'Proses & antar kotak makan MBG dari Dapur SPPG ke SDN Sukamaju 01',
    ],
    achievements: ['Warga Baru Pulau Arunika'],
    stats: {
      distanceWalked: 0,
      distanceDriven: 0,
      fishCaught: 0,
      goalsScored: 0,
      totalEarned: 0,
      playSeconds: 0,
      tutorialDone: false,
    },
    checkpoint: { x: -14, z: -8, name: 'Rumah Raka' },
    settings: defaultSettings(),
  };
}

export function sanitizeSaveData(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  if (typeof r.player !== 'object' || !r.player) return null;
  const base = createNewGameData(typeof r.slotName === 'string' ? r.slotName : 'Simpanan');
  const num = (v: unknown, fb: number, min = -1e9, max = 1e9) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fb;

  base.version = SAVE_VERSION;
  base.updatedAt = num(r.updatedAt, Date.now(), 0);
  base.player.x = num(r.player.x, base.player.x, -ISLAND_RADIUS, ISLAND_RADIUS);
  base.player.z = num(r.player.z, base.player.z, -ISLAND_RADIUS, ISLAND_RADIUS);
  base.player.y = num(r.player.y, getGroundHeight(base.player.x, base.player.z), -5, 40);
  base.player.yaw = num(r.player.yaw, 0, -100, 100);
  base.player.hunger = num(r.player.hunger, 85, 0, 100);
  base.player.thirst = num(r.player.thirst, 85, 0, 100);
  base.player.energy = num(r.player.energy, 90, 0, 100);
  base.player.reputation = num(r.player.reputation, 10, 0, 1000);
  base.player.social = num(r.player.social, 15, 0, 1000);
  base.player.money = Math.round(num(r.player.money, base.player.money, 0, 999_999_999));
  base.player.bankBalance = Math.round(num(r.player.bankBalance, base.player.bankBalance, 0, 999_999_999));
  base.player.outfit = typeof r.player.outfit === 'string' ? r.player.outfit as any : base.player.outfit;
  base.player.ownedOutfits = Array.isArray(r.player.ownedOutfits) ? r.player.ownedOutfits : base.player.ownedOutfits;
  base.player.carrying = typeof r.player.carrying === 'string' ? r.player.carrying : null;
  base.player.locationId = typeof r.player.locationId === 'string' ? r.player.locationId : 'kota';

  if (r.inventory && typeof r.inventory === 'object') base.inventory = { ...r.inventory };
  if (r.career && typeof r.career === 'object') {
    base.career = {
      jobId: r.career.jobId ?? null,
      level: num(r.career.level, 1, 1, 20),
      xp: num(r.career.xp, 0, 0, 100000),
      shiftsDone: num(r.career.shiftsDone, 0, 0, 100000),
      rejectedJobs: Array.isArray(r.career.rejectedJobs) ? r.career.rejectedJobs : [],
    };
  }
  if (r.vehicles && typeof r.vehicles === 'object') {
    base.vehicles = {
      owned: Array.isArray(r.vehicles.owned) && r.vehicles.owned.length ? r.vehicles.owned : ['matic'],
      active: typeof r.vehicles.active === 'string' ? r.vehicles.active : 'matic',
      fuel: r.vehicles.fuel && typeof r.vehicles.fuel === 'object' ? { ...r.vehicles.fuel } : { matic: 40 },
      damage: r.vehicles.damage && typeof r.vehicles.damage === 'object' ? { ...r.vehicles.damage } : { matic: 0 },
      parked: r.vehicles.parked && typeof r.vehicles.parked === 'object' ? { ...r.vehicles.parked } : base.vehicles.parked,
    };
  }
  if (Array.isArray(r.properties)) base.properties = r.properties;
  if (r.ojol && typeof r.ojol === 'object') {
    base.ojol = {
      online: !!r.ojol.online,
      rating: num(r.ojol.rating, 4.9, 1, 5),
      trips: num(r.ojol.trips, 0, 0),
      totalIncome: Math.round(num(r.ojol.totalIncome, 0, 0)),
      history: Array.isArray(r.ojol.history) ? r.ojol.history.slice(0, 40) : [],
    };
  }
  if (r.kopdes && typeof r.kopdes === 'object') {
    base.kopdes = {
      cash: Math.round(num(r.kopdes.cash, base.kopdes.cash, 0)),
      stock: r.kopdes.stock && typeof r.kopdes.stock === 'object' ? { ...r.kopdes.stock } : base.kopdes.stock,
      totalProfit: Math.round(num(r.kopdes.totalProfit, 0)),
      transactions: Array.isArray(r.kopdes.transactions) ? r.kopdes.transactions.slice(0, 40) : [],
    };
  }
  if (r.sppg && typeof r.sppg === 'object') {
    base.sppg = { ...base.sppg, ...r.sppg };
  }
  if (r.economy && typeof r.economy === 'object') {
    base.economy = { ...createInitialEconomy(), ...r.economy };
  }
  if (Array.isArray(r.bankLog)) base.bankLog = r.bankLog.slice(0, 40);
  if (r.world && typeof r.world === 'object') {
    base.world = {
      day: Math.max(1, Math.round(num(r.world.day, 1, 1))),
      timeOfDay: ((num(r.world.timeOfDay, 17.1, 0, 2400)) % 24 + 24) % 24,
      weather: ['cerah', 'mendung', 'hujan', 'kabut'].includes(r.world.weather) ? r.world.weather : 'cerah',
    };
  }
  if (Array.isArray(r.missions)) base.missions = r.missions;
  if (Array.isArray(r.achievements)) base.achievements = r.achievements;
  if (r.stats && typeof r.stats === 'object') base.stats = { ...base.stats, ...r.stats };
  if (r.checkpoint && typeof r.checkpoint === 'object') base.checkpoint = r.checkpoint;
  if (r.settings && typeof r.settings === 'object') base.settings = { ...defaultSettings(), ...r.settings };
  return base;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function listSaveSlots(store: StorageLike): SaveSlotMeta[] {
  try {
    const raw = store.getItem(SAVE_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m) => m && typeof m.slot === 'number');
  } catch {
    return [];
  }
}

export function writeSaveSlot(
  store: StorageLike,
  slot: number,
  data: SaveData,
  overrideName?: string
): { ok: boolean; error?: string } {
  try {
    const clean = sanitizeSaveData({
      ...data,
      slotName: overrideName ?? data.slotName ?? (slot === 0 ? 'Autosave' : `Slot ${slot}`),
      updatedAt: Date.now(),
    });
    if (!clean) return { ok: false, error: 'Data save tidak valid.' };

    const key = SAVE_SLOT_PREFIX + slot;
    store.setItem(key, JSON.stringify(clean));

    const district = getDistrictAt(clean.player.x, clean.player.z);
    const job = JOBS.find((j) => j.id === clean.career.jobId);
    const meta: SaveSlotMeta = {
      slot,
      name: clean.slotName,
      updatedAt: clean.updatedAt,
      locationName: district.name,
      day: clean.world.day,
      money: clean.player.money,
      jobTitle: job ? job.title : 'Pengangguran',
      version: SAVE_VERSION,
    };
    const all = listSaveSlots(store).filter((m) => m.slot !== slot);
    all.push(meta);
    all.sort((a, b) => a.slot - b.slot);
    store.setItem(SAVE_META_KEY, JSON.stringify(all));
    store.setItem(SAVE_LAST_KEY, String(slot));
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.name === 'QuotaExceededError' ? 'Penyimpanan browser penuh.' : 'Gagal menyimpan ke LocalStorage.' };
  }
}

export function readSaveSlot(store: StorageLike, slot: number): SaveData | null {
  try {
    const raw = store.getItem(SAVE_SLOT_PREFIX + slot);
    if (!raw) return null;
    return sanitizeSaveData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function deleteSaveSlot(store: StorageLike, slot: number): void {
  try {
    store.removeItem(SAVE_SLOT_PREFIX + slot);
    const all = listSaveSlots(store).filter((m) => m.slot !== slot);
    store.setItem(SAVE_META_KEY, JSON.stringify(all));
    if (store.getItem(SAVE_LAST_KEY) === String(slot)) {
      const latest = all.sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (latest) store.setItem(SAVE_LAST_KEY, String(latest.slot));
      else store.removeItem(SAVE_LAST_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function renameSaveSlot(store: StorageLike, slot: number, newName: string): boolean {
  const data = readSaveSlot(store, slot);
  if (!data) return false;
  const trimmed = newName.trim().slice(0, 32) || `Slot ${slot}`;
  return writeSaveSlot(store, slot, data, trimmed).ok;
}

export function getLatestValidSave(store: StorageLike): { slot: number; data: SaveData } | null {
  const last = store.getItem(SAVE_LAST_KEY);
  if (last !== null) {
    const n = Number(last);
    if (Number.isInteger(n)) {
      const d = readSaveSlot(store, n);
      if (d) return { slot: n, data: d };
    }
  }
  const metas = listSaveSlots(store).sort((a, b) => b.updatedAt - a.updatedAt);
  for (const m of metas) {
    const d = readSaveSlot(store, m.slot);
    if (d) return { slot: m.slot, data: d };
  }
  return null;
}

// ------------------------------------------------------------------
// 3. NEEDS, JOBS, NUSAJEK, KOPDES, SPPG & ECONOMY LOGIC
// ------------------------------------------------------------------

export function tickNeeds(
  player: SaveData['player'],
  dtSeconds: number,
  sprinting: boolean
): void {
  const mult = sprinting ? 1.85 : 1.0;
  player.hunger = clamp(player.hunger - dtSeconds * 0.085 * mult, 0, 100);
  player.thirst = clamp(player.thirst - dtSeconds * 0.11 * mult, 0, 100);
  player.energy = clamp(player.energy - dtSeconds * (sprinting ? 0.42 : 0.045), 0, 100);
}

export function evaluateJobInterview(
  job: JobDef,
  reputation: number,
  selectedOptionIdx: number
): { accepted: boolean; reason: string } {
  if (reputation < job.minRep) {
    return {
      accepted: false,
      reason: `Reputasi belum mencukupi (butuh ${job.minRep}, saat ini ${Math.round(reputation)}).`,
    };
  }
  const opt = job.interviewOptions[selectedOptionIdx];
  if (!opt || !opt.correct) {
    return {
      accepted: false,
      reason: 'Jawaban wawancara kurang sesuai dengan standar kerja perusahaan.',
    };
  }
  return {
    accepted: true,
    reason: `Selamat! Anda diterima sebagai ${job.title} di ${job.employer}.`,
  };
}

export function computeShiftPay(job: JobDef, level: number, quality = 1.0): number {
  const lvlMult = 1 + (Math.max(1, level) - 1) * 0.16;
  return Math.round((job.baseSalary + job.bonusPerTask * clamp(quality, 0.5, 1.5)) * lvlMult);
}

export function addCareerXp(career: SaveData['career'], xpGain: number): { promoted: boolean; newLevel: number } {
  career.xp += Math.max(0, Math.round(xpGain));
  career.shiftsDone += 1;
  const needed = career.level * 100;
  if (career.xp >= needed) {
    career.xp -= needed;
    career.level += 1;
    return { promoted: true, newLevel: career.level };
  }
  return { promoted: false, newLevel: career.level };
}

const CUSTOMER_NAMES = ['Budi Santoso', 'Siti Aminah', 'Dina Lestari', 'Andi Pratama', 'Rina Wijaya', 'Pak Eko', 'Mbak Sari', 'Reza Mahendra', 'Tari Putri', 'Mas Hendra'];
const FOOD_NAMES = ['Nasi Goreng Spesial', 'Ayam Geprek Sambal Matah', 'Soto Lamongan Hangat', 'Sate Ayam Madura', 'Bakso Urat Komplit', 'Gado-Gado Siram'];

export function generateOjolOrder(seed: number, playerX: number, playerZ: number): OjolOrder {
  const landPool = LANDMARKS.filter((l) => l.kind !== 'pantai' && l.kind !== 'pelabuhan');
  const idxA = Math.abs(Math.floor(seed * 7.3)) % landPool.length;
  let idxB = Math.abs(Math.floor(seed * 13.7 + 5)) % landPool.length;
  if (idxB === idxA) idxB = (idxA + 3) % landPool.length;
  const a = landPool[idxA];
  const b = landPool[idxB];
  const kinds: OjolOrder['kind'][] = ['ride', 'food', 'parcel'];
  const kind = kinds[Math.abs(Math.floor(seed * 3.1)) % kinds.length];
  const distM = Math.round(Math.hypot(b.x - a.x, b.z - a.z) * 2.2);
  const pickupDist = Math.round(Math.hypot(a.x - playerX, a.z - playerZ) * 1.4);
  const base = kind === 'ride' ? 12000 : kind === 'food' ? 15000 : 14000;
  const fare = Math.round((base + distM * 42 + pickupDist * 10) / 500) * 500;
  return {
    id: `NJ-${Math.floor(1000 + (Math.abs(seed * 997) % 8999))}`,
    kind,
    customer: CUSTOMER_NAMES[Math.abs(Math.floor(seed * 5.9)) % CUSTOMER_NAMES.length],
    pickupName: a.name,
    pickup: { x: a.x, z: a.z + 6 },
    dropoffName: b.name,
    dropoff: { x: b.x, z: b.z + 6 },
    fare,
    distanceM: distM,
    status: 'offered',
    itemName: kind === 'food' ? FOOD_NAMES[Math.abs(Math.floor(seed * 4.3)) % FOOD_NAMES.length] : kind === 'parcel' ? 'Paket Logistik Express' : undefined,
  };
}

export function recalcEconomyPrice(entry: EconomyStock[string], basePrice: number): number {
  const ratio = clamp((entry.demand + 5) / Math.max(5, entry.supply + 5), 0.72, 1.55);
  return Math.round((basePrice * ratio) / 100) * 100;
}

export function kopdesBuySupply(
  data: SaveData,
  itemId: string,
  qty: number
): { ok: boolean; msg: string; cost: number } {
  const def = MARKET_ITEMS.find((i) => i.id === itemId);
  if (!def || qty <= 0) return { ok: false, msg: 'Item tidak valid.', cost: 0 };
  const eco = data.economy[itemId];
  const unitPrice = Math.round((eco?.price ?? def.basePrice) * 0.85);
  const cost = unitPrice * qty;
  if (data.kopdes.cash < cost) {
    return { ok: false, msg: `Kas Kopdes tidak cukup (${formatRp(cost)}).`, cost };
  }
  data.kopdes.cash -= cost;
  data.kopdes.stock[itemId] = (data.kopdes.stock[itemId] || 0) + qty;
  if (eco) {
    eco.demand += qty * 0.4;
    eco.price = recalcEconomyPrice(eco, def.basePrice);
  }
  data.kopdes.transactions.unshift({
    id: `KP-${Date.now()}`,
    ts: Date.now(),
    label: `Pasok ${def.name}`,
    qty,
    amount: -cost,
    type: 'supply',
  });
  data.kopdes.transactions = data.kopdes.transactions.slice(0, 30);
  return { ok: true, msg: `Membeli ${qty} ${def.unit} ${def.name} dari pemasok lokal.`, cost };
}

export function kopdesSellToCitizens(
  data: SaveData,
  itemId: string,
  qty: number
): { ok: boolean; msg: string; revenue: number; profit: number } {
  const def = MARKET_ITEMS.find((i) => i.id === itemId);
  if (!def || qty <= 0) return { ok: false, msg: 'Item tidak valid.', revenue: 0, profit: 0 };
  const have = data.kopdes.stock[itemId] || 0;
  if (have < qty) return { ok: false, msg: `Stok ${def.name} tidak mencukupi.`, revenue: 0, profit: 0 };
  const eco = data.economy[itemId];
  const unitSell = Math.round((eco?.price ?? def.basePrice) * 1.18);
  const unitCost = Math.round((eco?.price ?? def.basePrice) * 0.85);
  const revenue = unitSell * qty;
  const profit = (unitSell - unitCost) * qty;
  data.kopdes.stock[itemId] = have - qty;
  data.kopdes.cash += revenue;
  data.kopdes.totalProfit += profit;
  // Driver/manager commission to Raka
  const commission = Math.round(profit * 0.35);
  data.player.money += commission;
  data.stats.totalEarned += commission;
  data.player.reputation = clamp(data.player.reputation + 1, 0, 1000);
  if (eco) {
    eco.supply += qty * 0.35;
    eco.price = recalcEconomyPrice(eco, def.basePrice);
  }
  data.kopdes.transactions.unshift({
    id: `KS-${Date.now()}`,
    ts: Date.now(),
    label: `Jual ${def.name}`,
    qty,
    amount: revenue,
    type: 'sell',
  });
  data.kopdes.transactions = data.kopdes.transactions.slice(0, 30);
  return { ok: true, msg: `Terjual ${qty} ${def.unit} ${def.name}. Komisi Anda +${formatRp(commission)}.`, revenue, profit };
}

export function sppgCookAndPack(
  data: SaveData,
  batches: number
): { ok: boolean; msg: string; packed: number } {
  const s = data.sppg;
  const n = Math.max(1, Math.floor(batches));
  if (s.ingredients.beras < n || s.ingredients.sayur < n || s.ingredients.ikan < n || s.ingredients.bumbu < n) {
    return { ok: false, msg: 'Bahan makanan kurang! Beli/pasok beras, sayur, ikan, atau bumbu.', packed: 0 };
  }
  s.ingredients.beras -= n;
  s.ingredients.sayur -= n;
  s.ingredients.ikan -= n;
  s.ingredients.bumbu -= n;
  s.prepared += n;
  s.packedBoxes += n;
  s.score += n * 15;
  return { ok: true, msg: `${n} kotak makan MBG berhasil dimasak dan dikemas higienis!`, packed: n };
}

export function sppgDeliverToSchool(
  data: SaveData
): { ok: boolean; msg: string; payout: number } {
  const s = data.sppg;
  const qty = s.loadedBoxes > 0 ? s.loadedBoxes : s.packedBoxes;
  if (qty <= 0) {
    return { ok: false, msg: 'Belum ada kotak makan MBG siap antar di SPPG.', payout: 0 };
  }
  s.loadedBoxes = 0;
  s.packedBoxes = Math.max(0, s.packedBoxes - qty);
  s.deliveredToday += qty;
  const bonusTarget = s.deliveredToday >= s.dailyTarget ? 25000 : 0;
  const payout = qty * 16000 + bonusTarget;
  s.score += qty * 25 + (bonusTarget > 0 ? 50 : 0);
  data.player.money += payout;
  data.stats.totalEarned += payout;
  data.player.reputation = clamp(data.player.reputation + qty, 0, 1000);
  return {
    ok: true,
    msg: `${qty} kotak MBG tiba di SDN Sukamaju 01! Honor +${formatRp(payout)}${bonusTarget ? ' (termasuk bonus target!)' : ''}.`,
    payout,
  };
}

export function getJobById(id: JobId | null): JobDef | undefined {
  return JOBS.find((j) => j.id === id);
}
