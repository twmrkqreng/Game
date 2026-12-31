import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCareerXp,
  computeShiftPay,
  createNewGameData,
  deleteSaveSlot,
  evaluateJobInterview,
  formatClock,
  formatRp,
  generateOjolOrder,
  getDistrictAt,
  getGroundHeight,
  getLatestValidSave,
  isOnRoad,
  isWater,
  kopdesBuySupply,
  kopdesSellToCitizens,
  listSaveSlots,
  readSaveSlot,
  renameSaveSlot,
  ROAD_SEGMENTS,
  sanitizeSaveData,
  sppgCookAndPack,
  sppgDeliverToSchool,
  tickNeeds,
  wrapAngleDiff,
  writeSaveSlot,
  StorageLike,
} from './core';
import { JOBS, WATER_LEVEL } from './types';

function createMemStorage(): StorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: (k) => {
      m.delete(k);
    },
  };
}

test('terrain heightfield is deterministic and Bahari ocean is below water level', () => {
  const h1 = getGroundHeight(0, 0);
  const h2 = getGroundHeight(0, 0);
  assert.equal(h1, h2);
  assert.ok(h1 > 0, 'Kota Arunika center must be above water');
  assert.ok(getGroundHeight(185, 40) < WATER_LEVEL, 'Deep eastern sea must be underwater');
  assert.equal(isWater(185, 40), true);
  assert.equal(isOnRoad(0, 0), true, 'Central intersection should be on road');
  assert.equal(getDistrictAt(-95, -85).id, 'desa');
  assert.equal(getDistrictAt(108, 52).id, 'bahari');
  assert.equal(getDistrictAt(-102, 86).id, 'pegunungan');
  assert.equal(getDistrictAt(22, 112).id, 'industri');
});

test('formatting helpers return Indonesian Rupiah and clock strings', () => {
  assert.equal(formatRp(125000), 'Rp 125.000');
  assert.equal(formatClock(8.5), '08:30');
  assert.equal(formatClock(25.25), '01:15');
});

test('save/load slots support write, read, rename, delete, latest lookup, and corrupt guard', () => {
  const store = createMemStorage();
  const game = createNewGameData('Raka Arunika');
  game.player.money = 543210;
  game.player.x = 22;
  game.player.z = -18;

  const wr = writeSaveSlot(store, 1, game);
  assert.equal(wr.ok, true);
  assert.equal(listSaveSlots(store).length, 1);

  const loaded = readSaveSlot(store, 1);
  assert.ok(loaded);
  assert.equal(loaded.player.money, 543210);
  assert.equal(loaded.player.x, 22);

  assert.equal(renameSaveSlot(store, 1, 'Hari Kedua'), true);
  assert.equal(readSaveSlot(store, 1)?.slotName, 'Hari Kedua');

  const latest = getLatestValidSave(store);
  assert.equal(latest?.slot, 1);

  // Corrupt JSON safety
  store.setItem('nusantara_life_slot_v1_2', '{broken json');
  assert.equal(readSaveSlot(store, 2), null);
  assert.equal(sanitizeSaveData({ bogus: true }), null);

  deleteSaveSlot(store, 1);
  assert.equal(readSaveSlot(store, 1), null);
  assert.equal(getLatestValidSave(store), null);
});

test('job interview, promotion, and salary calculation work correctly', () => {
  const office = JOBS.find((j) => j.id === 'kantor')!;
  const failRep = evaluateJobInterview(office, 5, 0);
  assert.equal(failRep.accepted, false);

  const failAns = evaluateJobInterview(office, 20, 1);
  assert.equal(failAns.accepted, false);

  const pass = evaluateJobInterview(office, 20, 0);
  assert.equal(pass.accepted, true);

  const pay1 = computeShiftPay(office, 1, 1);
  const pay2 = computeShiftPay(office, 2, 1);
  assert.ok(pay2 > pay1);

  const career = { jobId: 'kantor' as const, level: 1, xp: 80, shiftsDone: 2, rejectedJobs: [] };
  const promo = addCareerXp(career, 30);
  assert.equal(promo.promoted, true);
  assert.equal(promo.newLevel, 2);
});

test('NUSAJEK order generator builds valid pickup, dropoff, and fare', () => {
  const ord = generateOjolOrder(42.5, 0, 0);
  assert.ok(ord.fare >= 12000);
  assert.ok(ord.distanceM > 0);
  assert.notEqual(ord.pickupName, ord.dropoffName);
  assert.equal(ord.status, 'offered');
});

test('Kopdes Merah Putih supply chain buy and sell updates cash, stock, profit, and commission', () => {
  const game = createNewGameData();
  const initialCash = game.kopdes.cash;
  const initialMoney = game.player.money;
  const buy = kopdesBuySupply(game, 'beras', 5);
  assert.equal(buy.ok, true);
  assert.equal(game.kopdes.stock.beras, 23);
  assert.ok(game.kopdes.cash < initialCash);

  const sell = kopdesSellToCitizens(game, 'beras', 5);
  assert.equal(sell.ok, true);
  assert.equal(game.kopdes.stock.beras, 18);
  assert.ok(sell.profit > 0);
  assert.ok(game.player.money > initialMoney);
});

test('MBG/SPPG cooks, packs, and delivers meal boxes with target bonus', () => {
  const game = createNewGameData();
  const moneyBefore = game.player.money;
  const cook = sppgCookAndPack(game, 6);
  assert.equal(cook.ok, true);
  assert.equal(game.sppg.packedBoxes, 6);

  const deliv = sppgDeliverToSchool(game);
  assert.equal(deliv.ok, true);
  assert.equal(game.sppg.deliveredToday, 6);
  assert.ok(game.player.money > moneyBefore + 90000);
});

test('character needs decay cleanly and clamp between 0 and 100', () => {
  const game = createNewGameData();
  tickNeeds(game.player, 10, true);
  assert.ok(game.player.hunger < 88);
  assert.ok(game.player.thirst < 86);
  assert.ok(game.player.energy < 92);
  tickNeeds(game.player, 99999, true);
  assert.equal(game.player.hunger, 0);
  assert.equal(game.player.thirst, 0);
  assert.equal(game.player.energy, 0);
});

test('wrapAngleDiff computes shortest signed angle and all roads sit above water level', () => {
  const d1 = wrapAngleDiff(Math.PI - 0.1, -Math.PI + 0.1);
  assert.ok(Math.abs(d1 - 0.2) < 0.001, `expected ~0.2, got ${d1}`);
  const d2 = wrapAngleDiff(-Math.PI + 0.1, Math.PI - 0.1);
  assert.ok(Math.abs(d2 + 0.2) < 0.001, `expected ~-0.2, got ${d2}`);
  assert.equal(wrapAngleDiff(0, 0), 0);
  for (const s of ROAD_SEGMENTS) {
    const mx = (s.ax + s.bx) * 0.5;
    const mz = (s.az + s.bz) * 0.5;
    assert.ok(getGroundHeight(mx, mz) > WATER_LEVEL, `road midpoint (${mx},${mz}) must stay above water`);
  }
});

test('new game starts in coastal golden hour with clear starter motorcycle spot', () => {
  const game = createNewGameData();
  assert.ok(game.world.timeOfDay >= 16.5 && game.world.timeOfDay <= 18.0, `expected golden hour, got ${game.world.timeOfDay}`);
  const m = game.vehicles.parked.matic;
  assert.ok(m.x > -16.5 && m.z > -11.5, 'starter matic should sit clear of Rumah Raka wall corner');
  assert.equal(isOnRoad(m.x, m.z, 0.5), false, 'starter matic should park off the center road');
});
