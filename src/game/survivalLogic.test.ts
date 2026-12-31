import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coastZ,
  getBaseHeight,
  getExpHeight,
  isDeepOceanSwim,
  isFreshRiver,
  isInOcean,
  pushOutBox,
  pushOutCircle,
  riverX,
} from './terrainMath';
import {
  PlayerVitals,
  applyItemEffect,
  bulkStashDeposit,
  bulkStashWithdraw,
  canAfford,
  computeTargetTemperature,
  formatClock,
  stepVitals,
} from './survivalLogic';

test('terrain river and ocean detection are accurate', () => {
  const rx0 = riverX(0);
  assert.equal(isFreshRiver(rx0, 0, 'base'), true);
  assert.equal(isInOcean(rx0, 0, 'base'), false);
  assert.equal(isFreshRiver(rx0, 0, 'exp'), false);

  const seaZ = coastZ(0) + 18;
  assert.equal(isInOcean(0, seaZ, 'base'), true);
  assert.equal(isDeepOceanSwim(0, seaZ, 'base'), true);
  assert.ok(getBaseHeight(0, -108) > getBaseHeight(0, 20));
  assert.ok(getExpHeight(42, -34) > getExpHeight(0, 4));
});

test('collision pushOutBox and pushOutCircle resolve overlap cleanly', () => {
  const p1 = { x: 0.2, z: 0.1 };
  const hitBox = pushOutBox(p1, { x: 0, z: 0, a: 0, hw: 1, hd: 1 }, 0.2);
  assert.equal(hitBox, true);
  assert.ok(Math.abs(p1.x) >= 1.19 || Math.abs(p1.z) >= 1.19);

  const p2 = { x: 0.3, z: 0.4 };
  const hitCir = pushOutCircle(p2, 0, 0, 1.0);
  assert.equal(hitCir, true);
  assert.ok(Math.hypot(p2.x, p2.z) >= 0.999);
});

test('body temperature responds to storms, shelter, and campfire warmth', () => {
  const baseCtx = {
    dt: 1,
    clock: 13,
    weather: 'cerah' as const,
    rainAmt: 0,
    zone: 'base' as const,
    nearFire: false,
    holdingTorch: false,
    underRoof: false,
    inWater: false,
    hasArmor: false,
    hasHat: false,
    running: false,
    swimming: false,
    moving: false,
    runLevel: 0,
    diff: 'normal' as const,
  };
  const sunny = computeTargetTemperature(baseCtx);
  const storm = computeTargetTemperature({
    ...baseCtx,
    clock: 23,
    weather: 'badai',
    rainAmt: 1,
  });
  const warmByFire = computeTargetTemperature({
    ...baseCtx,
    clock: 23,
    weather: 'badai',
    rainAmt: 1,
    underRoof: true,
    nearFire: true,
  });
  assert.ok(sunny > storm + 5);
  assert.ok(warmByFire > storm + 5);
});

test('bleeding progresses to infection after 45 seconds untreated', () => {
  const v: PlayerVitals = {
    hp: 90,
    food: 80,
    water: 80,
    sta: 100,
    temp: 36.8,
    bleed: 1,
    bleedTime: 44.5,
    inf: 0,
    pois: 0,
    limp: false,
  };
  const res = stepVitals(v, {
    dt: 1.6,
    clock: 12,
    weather: 'cerah',
    rainAmt: 0,
    zone: 'base',
    nearFire: false,
    holdingTorch: false,
    underRoof: false,
    inWater: false,
    hasArmor: false,
    hasHat: false,
    running: false,
    swimming: false,
    moving: false,
    runLevel: 0,
    diff: 'normal',
  });
  assert.equal(res.infectedNow, true);
  assert.equal(v.inf, 1);
  assert.equal(res.bleedDmg, true);
});

test('medicines cure bleeding, limp, infection, and poisoning properly', () => {
  const v: PlayerVitals = {
    hp: 40,
    food: 60,
    water: 60,
    sta: 20,
    temp: 33.5,
    bleed: 1,
    bleedTime: 50,
    inf: 1,
    pois: 20,
    limp: true,
  };
  applyItemEffect('Perban', v);
  assert.equal(v.bleed, 0);
  assert.equal(v.limp, false);
  assert.equal(v.hp, 65);

  applyItemEffect('Jamu Kunyit Jahe', v);
  assert.equal(v.inf, 0);
  assert.equal(v.pois, 0);
  assert.equal(v.sta, 100);
  assert.ok(v.temp > 37);
});

test('crafting checks and stash bulk transfer preserve hotbar tools', () => {
  assert.equal(canAfford({ Kayu: 4, Ranting: 2 }, { Kayu: 3, Ranting: 2 }), true);
  assert.equal(canAfford({ Kayu: 2 }, { Kayu: 3 }), false);

  const inv: Record<string, number> = {
    'Kapak Batu': 1,
    Kayu: 10,
    Kelapa: 3,
  };
  const stash: Record<string, number> = {};
  const hot = ['Kapak Batu', null, null, null, null, null];

  const dep = bulkStashDeposit(inv, stash, hot);
  assert.equal(dep.moved, 13);
  assert.equal(dep.kept, 1);
  assert.equal(inv['Kapak Batu'], 1);
  assert.equal(stash.Kayu, 10);

  const taken = bulkStashWithdraw(inv, stash);
  assert.equal(taken, 13);
  assert.equal(inv.Kayu, 10);
  assert.equal(Object.keys(stash).length, 0);
  assert.equal(formatClock(8.5), '08:30');
});
