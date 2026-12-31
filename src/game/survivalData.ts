export type DifficultyId = 'santai' | 'normal' | 'hardcore';
export type WeatherId = 'cerah' | 'mendung' | 'gerimis' | 'deras' | 'badai';
export type GfxQuality = 'LOW' | 'MED' | 'HIGH';

export interface ItemDef {
  icon: string;
  desc: string;
  food?: number;
  water?: number;
  hp?: number;
  temp?: number;
  kind?: 'resource' | 'food' | 'drink' | 'med' | 'tool' | 'gear' | 'ammo' | 'build';
}

export interface RecipeDef {
  name: string;
  cost: Record<string, number>;
  amt?: number;
  category: 'craft' | 'build' | 'cook';
}

export interface AnimalSpec {
  n: number;
  hp: number;
  v: number;
  hear: number;
  meat: number;
  skin: number;
  feather: number;
  r: number;
  c: number;
  kind: 'passive' | 'neutral' | 'snake';
}

export interface DifficultyPreset {
  label: string;
  drain: number;
  pois: number;
  aggro: number;
  regen: number;
  beastMul: number;
  banditCount: number;
  banditDmg: number;
  banditAggro: number;
}

export const MAX_PLAYERS = 12;

export const DIFFICULTY: Record<DifficultyId, DifficultyPreset> = {
  santai: {
    label: 'Easy (Santai)',
    drain: 0.5,
    pois: 0.15,
    aggro: 0,
    regen: 1,
    beastMul: 0.65,
    banditCount: 5,
    banditDmg: 8,
    banditAggro: 22,
  },
  normal: {
    label: 'Medium (Normal)',
    drain: 1,
    pois: 0.65,
    aggro: 7.5,
    regen: 1,
    beastMul: 0.85,
    banditCount: 7,
    banditDmg: 10,
    banditAggro: 30,
  },
  hardcore: {
    label: 'Hard (Hardcore)',
    drain: 1.45,
    pois: 0.92,
    aggro: 16,
    regen: 0,
    beastMul: 1,
    banditCount: 10,
    banditDmg: 14,
    banditAggro: 38,
  },
};

export const WX_META: Record<
  WeatherId,
  { label: string; over: number; rain: number; wind: number; dur: [number, number]; tempMod: number }
> = {
  cerah: { label: 'Cerah', over: 0, rain: 0, wind: 0.15, dur: [90, 150], tempMod: 2.0 },
  mendung: { label: 'Mendung', over: 0.78, rain: 0, wind: 0.42, dur: [24, 38], tempMod: -0.8 },
  gerimis: { label: 'Gerimis', over: 0.88, rain: 0.35, wind: 0.58, dur: [28, 45], tempMod: -2.4 },
  deras: { label: 'Hujan Deras', over: 0.95, rain: 0.78, wind: 0.82, dur: [26, 42], tempMod: -4.2 },
  badai: { label: 'Badai Petir', over: 1.0, rain: 1.0, wind: 1.0, dur: [24, 38], tempMod: -5.8 },
};

export const WX_ORDER: WeatherId[] = ['cerah', 'mendung', 'gerimis', 'deras', 'badai'];

export const ITEMS: Record<string, ItemDef> = {
  Ranting: { icon: '🥢', desc: 'Ranting jatuh, bahan dasar alat.', kind: 'resource' },
  'Batu Kecil': { icon: '🪨', desc: 'Kerikil tajam untuk mata alat dan peluru.', kind: 'resource' },
  Daun: { icon: '🍃', desc: 'Bahan pengikat, atap, dan ramuan.', kind: 'resource' },
  'Daun Herbal': { icon: '🌿', desc: 'Daun Binahong mengilap. Bahan Tapal Daun Herbal.', kind: 'resource' },
  'Rimpang Kunyit': { icon: '🫚', desc: 'Rimpang kunyit/jahe liar. Bahan Jamu Antiseptik.', kind: 'resource' },
  Serat: { icon: '🧵', desc: 'Serat tanaman dari pakis dan bambu.', kind: 'resource' },
  Tali: { icon: '🪢', desc: 'Tali kuat untuk perahu & kerajinan.', kind: 'resource' },
  Bulu: { icon: '🪶', desc: 'Bulu ayam hutan/kelinci. Bahan anak panah.', kind: 'resource' },
  Kain: { icon: '🧻', desc: 'Kain bersih untuk perban, tas, dan tali.', kind: 'resource' },
  Kayu: { icon: '🪵', desc: 'Batang pohon hasil tebangan.', kind: 'resource' },
  Bambu: { icon: '🎋', desc: 'Bahan botol air dan pancing.', kind: 'resource' },
  Batu: { icon: '⛰️', desc: 'Bongkahan dari batu besar.', kind: 'resource' },
  Logam: { icon: '🔩', desc: 'Besi bekas dari reruntuhan & gua.', kind: 'resource' },
  'Komponen Senjata': { icon: '⚙️', desc: 'Sparepart langka untuk merakit Revolver Pipa.', kind: 'resource' },
  Kelapa: { icon: '🥥', desc: 'Makanan & minuman aman (+stamina penuh).', food: 18, water: 25, kind: 'food' },
  Buah: { icon: '🍒', desc: 'Buah hutan tropis.', food: 12, water: 6, kind: 'food' },
  'Ikan Mentah': { icon: '🐟', desc: 'Lebih aman jika dibakar di api unggun.', food: 10, water: 0, kind: 'food' },
  'Ikan Bakar': { icon: '🍢', desc: 'Mengenyangkan, aman, & menghangatkan.', food: 42, water: 0, temp: 2.2, kind: 'food' },
  'Daging Mentah': { icon: '🥩', desc: 'Sebaiknya dimasak dulu agar tidak keracunan.', food: 8, water: 0, kind: 'food' },
  'Daging Matang': { icon: '🍖', desc: '+45 lapar, +20 darah, menghangatkan tubuh.', food: 45, water: 0, hp: 20, temp: 2.8, kind: 'food' },
  'Daging Kaleng': { icon: '🥫', desc: 'Ransum awet dari ekspedisi.', food: 55, water: 10, hp: 10, kind: 'food' },
  Kulit: { icon: '🟫', desc: 'Kulit hewan buruan untuk armor.', kind: 'resource' },
  'Air Mentah': { icon: '🫗', desc: 'BERBAHAYA: berisiko keracunan!', food: 0, water: 30, temp: -0.8, kind: 'drink' },
  'Air Matang': { icon: '💧', desc: 'Aman, menyembuhkan racun & menghangatkan.', food: 0, water: 48, temp: 1.5, kind: 'drink' },
  'Ramuan Herbal': { icon: '🍵', desc: 'Obat sakit perut/keracunan.', food: 0, water: 8, hp: 15, temp: 1.5, kind: 'med' },
  Perban: { icon: '🩹', desc: 'Hentikan Pendarahan, sembuhkan Pincang, +25 Darah.', food: 0, water: 0, hp: 25, kind: 'med' },
  'Tapal Daun Herbal': { icon: '🌿', desc: 'Hentikan Pendarahan & cegah Infeksi (+20 Darah).', food: 0, water: 0, hp: 20, kind: 'med' },
  'Jamu Kunyit Jahe': { icon: '🍵', desc: 'Sembuhkan Infeksi & Keracunan (+30 Darah, Stamina & Hangat).', food: 0, water: 15, hp: 30, temp: 4.0, kind: 'med' },
  'Obat Kuat': { icon: '💊', desc: 'Memulihkan penuh (+75 darah, hapus semua luka/racun).', food: 0, water: 10, hp: 75, temp: 2.0, kind: 'med' },
  'Botol Bambu': { icon: '🧪', desc: 'Isi di tepi sungai air tawar.', kind: 'tool' },
  'Kapak Batu': { icon: '🪓', desc: 'Menebang pohon & memecah batu.', kind: 'tool' },
  'Tombak Kayu': { icon: '🔱', desc: 'Senjata jarak dekat & tombak ikan.', kind: 'tool' },
  'Pancing Bambu': { icon: '🎣', desc: 'Memancing ikan di sungai.', kind: 'tool' },
  Obor: { icon: '🔥', desc: 'Penerang & penghangat malam.', kind: 'tool' },
  'Busur Panah': { icon: '🏹', desc: 'Senjata jarak jauh. Butuh Anak Panah.', kind: 'tool' },
  'Anak Panah': { icon: '➶', desc: 'Amunisi busur.', kind: 'ammo' },
  'Revolver Pipa': { icon: '🔫', desc: 'Senjata api rakitan kuat. Butuh Peluru.', kind: 'tool' },
  Peluru: { icon: '💥', desc: 'Amunisi Revolver Pipa.', kind: 'ammo' },
  'Tas Ransel': { icon: '🎒', desc: 'Perlengkapan punggung (tampil di karakter 3D).', kind: 'gear' },
  'Topi Rimba': { icon: '👒', desc: 'Pelindung kepala dari panas & hujan (tampil 3D).', kind: 'gear' },
  'Rompi Pelindung': { icon: '🦺', desc: 'Armor dada -30% damage & menahan dingin (tampil 3D).', kind: 'gear' },
};

export const BUILD_ICONS: Record<string, string> = {
  'Api Unggun': '🔥',
  'Lantai Kayu': '🟫',
  'Dinding Kayu': '🧱',
  'Pintu Kayu': '🚪',
  'Atap Daun': '🏠',
  'Pagar Kayu': '🚧',
  'Tenda Darurat': '⛺',
  'Gubuk Panggung': '🛖',
  'Meja Kerja': '🛠️',
  'Peti Markas': '📦',
};

export const TOOL_NAMES = [
  'Tangan',
  'Kapak',
  'Tombak',
  'Pancing Bambu',
  'Obor',
  'Makanan',
  'Busur',
  'Revolver',
] as const;

export const TOOL_MAP: Record<string, number> = {
  'Kapak Batu': 1,
  'Tombak Kayu': 2,
  'Pancing Bambu': 3,
  Obor: 4,
  'Busur Panah': 6,
  'Revolver Pipa': 7,
};

export const RECIPES: RecipeDef[] = [
  // Craftable tools, gear & medicines
  { name: 'Kapak Batu', cost: { Ranting: 3, 'Batu Kecil': 3 }, category: 'craft' },
  { name: 'Tombak Kayu', cost: { Ranting: 4, 'Batu Kecil': 1 }, category: 'craft' },
  { name: 'Tali', cost: { Serat: 2 }, category: 'craft' },
  { name: 'Tali', cost: { Kain: 1 }, category: 'craft' },
  { name: 'Perban', cost: { Kain: 2 }, category: 'craft' },
  { name: 'Tapal Daun Herbal', cost: { 'Daun Herbal': 2, Tali: 1 }, category: 'craft' },
  { name: 'Tas Ransel', cost: { Kain: 3, Tali: 2 }, category: 'craft' },
  { name: 'Topi Rimba', cost: { Daun: 4, Kain: 2 }, category: 'craft' },
  { name: 'Rompi Pelindung', cost: { Kulit: 4, Logam: 2, Tali: 2 }, category: 'craft' },
  { name: 'Pancing Bambu', cost: { Kayu: 1, Serat: 2 }, category: 'craft' },
  { name: 'Obor', cost: { Kayu: 1, Serat: 2 }, category: 'craft' },
  { name: 'Botol Bambu', cost: { Bambu: 2 }, category: 'craft' },
  { name: 'Botol Bambu', cost: { Kayu: 2 }, category: 'craft' },
  { name: 'Ramuan Herbal', cost: { Daun: 5 }, category: 'craft' },
  { name: 'Busur Panah', cost: { Kayu: 3, Tali: 1 }, category: 'craft' },
  { name: 'Anak Panah', cost: { Ranting: 1, 'Batu Kecil': 1 }, amt: 3, category: 'craft' },
  { name: 'Anak Panah', cost: { Ranting: 1, Bulu: 1 }, amt: 4, category: 'craft' },
  { name: 'Revolver Pipa', cost: { Logam: 3, 'Komponen Senjata': 2, Kayu: 2 }, category: 'craft' },
  { name: 'Peluru', cost: { Logam: 1, 'Batu Kecil': 1 }, amt: 4, category: 'craft' },

  // Modular Base Building
  { name: 'Api Unggun', cost: { Kayu: 3, Batu: 2 }, category: 'build' },
  { name: 'Lantai Kayu', cost: { Kayu: 2, Ranting: 2 }, category: 'build' },
  { name: 'Dinding Kayu', cost: { Kayu: 4 }, category: 'build' },
  { name: 'Pintu Kayu', cost: { Kayu: 3, Tali: 1 }, category: 'build' },
  { name: 'Atap Daun', cost: { Daun: 4, Kayu: 2 }, category: 'build' },
  { name: 'Pagar Kayu', cost: { Ranting: 4, Tali: 1 }, category: 'build' },
  { name: 'Tenda Darurat', cost: { Daun: 6, Ranting: 4 }, category: 'build' },
  { name: 'Gubuk Panggung', cost: { Kayu: 8, Daun: 6 }, category: 'build' },
  { name: 'Meja Kerja', cost: { Kayu: 4, Batu: 2, Ranting: 2 }, category: 'build' },
  { name: 'Peti Markas', cost: { Kayu: 4, Ranting: 2 }, category: 'build' },

  // Campfire Cooking
  { name: 'Jamu Kunyit Jahe', cost: { 'Rimpang Kunyit': 2, 'Air Matang': 1 }, category: 'cook' },
  { name: 'Daging Matang', cost: { 'Daging Mentah': 1 }, category: 'cook' },
  { name: 'Air Matang', cost: { 'Air Mentah': 1 }, category: 'cook' },
  { name: 'Ikan Bakar', cost: { 'Ikan Mentah': 1 }, category: 'cook' },
];

export const ANIMAL_SPECS: Record<string, AnimalSpec> = {
  rusa: { n: 12, hp: 4, v: 6.2, hear: 11, meat: 3, skin: 2, feather: 0, r: 0.85, c: 0xa0692f, kind: 'passive' },
  babi: { n: 7, hp: 5, v: 4.9, hear: 0, meat: 3, skin: 1, feather: 0, r: 0.78, c: 0x35241a, kind: 'neutral' },
  ayam: { n: 12, hp: 1, v: 4.4, hear: 7, meat: 1, skin: 0, feather: 2, r: 0.45, c: 0xc8531c, kind: 'passive' },
  kelinci: { n: 12, hp: 1, v: 5.8, hear: 8, meat: 1, skin: 0, feather: 1, r: 0.38, c: 0xd9d2c5, kind: 'passive' },
  biawak: { n: 8, hp: 4, v: 4.6, hear: 5, meat: 2, skin: 1, feather: 0, r: 0.68, c: 0x4b5c34, kind: 'neutral' },
  ular: { n: 10, hp: 2, v: 3.9, hear: 0, meat: 1, skin: 0, feather: 0, r: 0.46, c: 0x2d5420, kind: 'snake' },
  kepiting: { n: 12, hp: 1, v: 1.6, hear: 3, meat: 1, skin: 0, feather: 0, r: 0.42, c: 0xd0602a, kind: 'passive' },
};

export const SURVIVAL_TIPS = [
  'Cari Daun Herbal & Rimpang Kunyit di hutan untuk meracik obat tradisional.',
  'Obati Pendarahan segera agar tidak berkembang menjadi Infeksi.',
  'Waspadai Ular Hutan di semak — dengarkan desisnya sebelum melangkah.',
  'Jaga Suhu Tubuh tetap hangat di malam hari atau saat badai dengan Api Unggun & Shelter.',
  'Jelajahi Gua Rahasia di tebing barat & Reruntuhan Kuno di timur laut untuk suplai langka.',
  'Gunakan tombol PUTAR 90° (atau R) saat memasang bangunan modular.',
  'Simpan barang berharga di Peti Markas sebelum berlayar ke Pulau Ekspedisi.',
];
