import {
  DIFFICULTY,
  DifficultyId,
  ITEMS,
  TOOL_MAP,
  WX_META,
  WeatherId,
} from './survivalData';
import { ZoneId, cl } from './terrainMath';

export interface PlayerVitals {
  hp: number;
  food: number;
  water: number;
  sta: number;
  temp: number; // °C, ideal ~36.8, cold below 34.5, freezing below 32
  bleed: number; // 0 or 1
  bleedTime: number;
  inf: number; // 0 or 1
  pois: number; // seconds left
  limp: boolean;
}

export interface EnvContext {
  dt: number;
  clock: number;
  weather: WeatherId;
  rainAmt: number;
  zone: ZoneId;
  nearFire: boolean;
  holdingTorch: boolean;
  underRoof: boolean;
  inWater: boolean;
  hasArmor: boolean;
  hasHat: boolean;
  running: boolean;
  swimming: boolean;
  moving: boolean;
  runLevel: number;
  diff: DifficultyId;
}

export function computeTargetTemperature(ctx: EnvContext): number {
  const dayWave = Math.sin(((ctx.clock - 8) / 24) * Math.PI * 2);
  let target = 36.7 + dayWave * 0.7;

  // Ambient night / weather chill
  const wx = WX_META[ctx.weather] || WX_META.cerah;
  target += wx.tempMod * (ctx.underRoof ? 0.25 : 0.65);

  if (ctx.clock > 19 || ctx.clock < 5.5) {
    target -= ctx.underRoof ? 1.0 : 2.6;
  }

  if (ctx.rainAmt > 0.2 && !ctx.underRoof) {
    target -= ctx.rainAmt * (ctx.hasHat ? 1.2 : 2.3);
  }

  if (ctx.inWater) {
    target -= 2.2;
  }

  if (ctx.hasArmor) target += 0.9;
  if (ctx.running) target += 0.6;
  if (ctx.holdingTorch) target += 1.6;
  if (ctx.nearFire) target += 3.8;
  if (ctx.zone === 'exp') target -= 0.4;

  return cl(target, 28.5, 38.4);
}

export function stepVitals(
  vitals: PlayerVitals,
  ctx: EnvContext,
): { cold: boolean; infectedNow: boolean; bleedDmg: boolean; infDmg: boolean } {
  const df = DIFFICULTY[ctx.diff];
  const maxSta = vitals.inf ? 60 : 100;

  if (vitals.hp >= 65 && vitals.limp) {
    vitals.limp = false;
  }

  // Stamina update
  const staDelta = ctx.running
    ? -13 * (1 - ctx.runLevel * 0.04)
    : ctx.swimming && ctx.moving
      ? -2.5
      : vitals.food > 10 && vitals.water > 10
        ? 12
        : 4;
  vitals.sta = cl(vitals.sta + staDelta * ctx.dt, 0, maxSta);

  // Hunger & thirst drain
  vitals.food = cl(vitals.food - ctx.dt * 0.2 * df.drain, 0, 100);
  vitals.water = cl(vitals.water - ctx.dt * 0.3 * df.drain, 0, 100);

  // Body temperature converges gradually toward target
  const targetTemp = computeTargetTemperature(ctx);
  const tempRate = targetTemp > vitals.temp ? (ctx.nearFire ? 0.22 : 0.08) : 0.065;
  vitals.temp = cl(vitals.temp + (targetTemp - vitals.temp) * Math.min(1, ctx.dt * tempRate), 28, 39);

  const cold = vitals.temp < 34.4 || (ctx.zone === 'base' && (ctx.clock > 19 || ctx.clock < 5.5 || ctx.rainAmt > 0.4) && !ctx.nearFire && !ctx.holdingTorch && !ctx.underRoof);
  const freezing = vitals.temp < 32.8;

  // Base HP delta
  let hpDelta = 0;
  if (!vitals.food || !vitals.water) hpDelta = -2.0;
  else if (freezing) hpDelta = -0.7 * df.drain;
  else if (cold) hpDelta = -0.25 * df.drain * (ctx.rainAmt > 0.4 ? 1.4 : 1);
  else if (df.regen && !vitals.bleed && !vitals.inf && vitals.pois <= 0 && vitals.hp > 0 && vitals.food > 50 && vitals.water > 50) {
    hpDelta = 0.45;
  }
  vitals.hp = cl(vitals.hp + hpDelta * ctx.dt, 0, 100);

  // Bleeding → Infection after 45s untreated
  let infectedNow = false;
  let bleedDmg = false;
  if (vitals.bleed) {
    const prevTick = Math.floor(vitals.bleedTime / 2);
    vitals.bleedTime += ctx.dt;
    const nextTick = Math.floor(vitals.bleedTime / 2);
    if (nextTick > prevTick) {
      vitals.hp = Math.max(0, vitals.hp - 1);
      bleedDmg = true;
    }
    if (!vitals.inf && vitals.bleedTime >= 45) {
      vitals.inf = 1;
      infectedNow = true;
    }
  }

  // Poisoning
  if (vitals.pois > 0) {
    vitals.pois = Math.max(0, vitals.pois - ctx.dt);
    vitals.hp = Math.max(0, vitals.hp - 0.55 * ctx.dt);
    vitals.sta = Math.max(0, vitals.sta - 15 * ctx.dt);
  }

  // Fever infection gentle drain handled externally or via continuous rate here
  const infDmg = false;
  return { cold, infectedNow, bleedDmg, infDmg };
}

export function canAfford(
  inv: Record<string, number>,
  cost: Record<string, number>,
): boolean {
  return Object.entries(cost).every(([k, qty]) => (inv[k] || 0) >= qty);
}

export function applyItemEffect(
  name: string,
  vitals: PlayerVitals,
): { message: string; isMed: boolean; giveBottle: boolean; poisoned: boolean } {
  const def = ITEMS[name];
  if (!def || def.food === undefined) {
    return { message: '', isMed: false, giveBottle: false, poisoned: false };
  }

  const isMed = def.kind === 'med';
  vitals.food = cl(vitals.food + (def.food || 0), 0, 100);
  vitals.water = cl(vitals.water + (def.water || 0), 0, 100);
  if (def.hp) vitals.hp = cl(vitals.hp + def.hp, 0, 100);
  if (def.temp) vitals.temp = cl(vitals.temp + def.temp, 28, 38.2);

  let message = `Memakai ${name}`;
  let poisoned = false;

  if (name === 'Perban') {
    vitals.bleed = 0;
    vitals.bleedTime = 0;
    vitals.limp = false;
    message = 'Perban terpasang: Pendarahan berhenti & Pincang pulih (+25 Darah).';
  } else if (name === 'Tapal Daun Herbal') {
    vitals.bleed = 0;
    vitals.bleedTime = 0;
    message = 'Tapal Daun Herbal: Pendarahan berhenti & cegah Infeksi (+20 Darah).';
  } else if (name === 'Jamu Kunyit Jahe') {
    vitals.inf = 0;
    vitals.pois = 0;
    vitals.sta = 100;
    message = 'Jamu Kunyit Jahe: Infeksi & Keracunan sembuh, tubuh hangat!';
  } else if (name === 'Obat Kuat') {
    vitals.inf = 0;
    vitals.pois = 0;
    vitals.bleed = 0;
    vitals.bleedTime = 0;
    vitals.limp = false;
    message = 'Obat Kuat: seluruh luka & racun pulih (+75 Darah).';
  } else if (name === 'Air Matang' || name === 'Ramuan Herbal') {
    vitals.pois = 0;
  } else if (name === 'Kelapa') {
    vitals.sta = 100;
  } else if (name === 'Daging Mentah' || name === 'Ikan Mentah') {
    vitals.pois = 24;
    poisoned = true;
    message = 'Makanan mentah! Perut sakit & keracunan.';
  }

  return {
    message,
    isMed,
    giveBottle: name.startsWith('Air'),
    poisoned,
  };
}

export function bulkStashDeposit(
  inv: Record<string, number>,
  stash: Record<string, number>,
  hot: Array<string | null>,
): { moved: number; kept: number } {
  let moved = 0;
  let kept = 0;
  for (const key of Object.keys(inv)) {
    if (hot.includes(key) && TOOL_MAP[key]) {
      kept++;
      continue;
    }
    const qty = inv[key];
    stash[key] = (stash[key] || 0) + qty;
    delete inv[key];
    moved += qty;
  }
  return { moved, kept };
}

export function bulkStashWithdraw(
  inv: Record<string, number>,
  stash: Record<string, number>,
): number {
  let moved = 0;
  for (const key of Object.keys(stash)) {
    const qty = stash[key];
    inv[key] = (inv[key] || 0) + qty;
    delete stash[key];
    moved += qty;
  }
  return moved;
}

export function formatClock(clock: number): string {
  const h = Math.floor(clock) % 24;
  const m = Math.floor((clock % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
