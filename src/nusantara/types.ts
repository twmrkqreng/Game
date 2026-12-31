export type DistrictId = 'kota' | 'desa' | 'bahari' | 'pegunungan' | 'industri';
export type WeatherType = 'cerah' | 'mendung' | 'hujan' | 'kabut';
export type CameraMode = 'third' | 'first' | 'vehicle';
export type GraphicsPreset = 'low' | 'medium' | 'high';
export type OutfitId = 'kasual' | 'ojol' | 'kantor' | 'sppg' | 'batik' | 'mekanik';
export type VehicleTypeId =
  | 'matic'
  | 'bebek'
  | 'sport'
  | 'mpv'
  | 'sedan'
  | 'pickup'
  | 'truk'
  | 'bus'
  | 'angkot'
  | 'perahu';

export type JobId =
  | 'ojol'
  | 'kurir'
  | 'minimarket'
  | 'kasir'
  | 'restoran'
  | 'kantor'
  | 'sopir_truk'
  | 'sopir_bus'
  | 'mekanik'
  | 'nelayan'
  | 'petani'
  | 'kopdes'
  | 'sppg_dapur'
  | 'sppg_distribusi'
  | 'gudang';

export type AppRoute =
  | 'home'
  | 'nusajek'
  | 'nusafood'
  | 'nusamart'
  | 'nusamap'
  | 'nusabank'
  | 'nusawork';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface DistrictDef {
  id: DistrictId;
  name: string;
  subtitle: string;
  center: { x: number; z: number };
  radius: number;
  color: string;
}

export interface LandmarkDef {
  id: string;
  name: string;
  district: DistrictId;
  x: number;
  z: number;
  kind:
    | 'rumah'
    | 'minimarket'
    | 'kopdes'
    | 'restoran'
    | 'bengkel'
    | 'kantor'
    | 'sekolah'
    | 'puskesmas'
    | 'balai'
    | 'gudang'
    | 'sppg'
    | 'spbu'
    | 'mall'
    | 'terminal'
    | 'pasar'
    | 'masjid'
    | 'pelabuhan'
    | 'tpi'
    | 'pantai'
    | 'wisata'
    | 'pabrik'
    | 'warkop'
    | 'barber'
    | 'lapangan'
    | 'stasiun'
    | 'apartemen'
    | 'penginapan';
  enterable: boolean;
  w?: number;
  d?: number;
  h?: number;
  rotY?: number;
  actionLabel?: string;
  jobId?: JobId;
}

export interface VehicleSpec {
  id: VehicleTypeId;
  name: string;
  category: 'motor' | 'mobil' | 'niaga' | 'laut';
  price: number;
  maxSpeed: number;
  accel: number;
  brake: number;
  turnRate: number;
  fuelCap: number;
  fuelRate: number;
  length: number;
  width: number;
  height: number;
  color: number;
  accentColor: number;
  seats: number;
  cargoSlots: number;
  description: string;
}

export interface JobDef {
  id: JobId;
  title: string;
  employer: string;
  district: DistrictId;
  landmarkId: string;
  baseSalary: number;
  bonusPerTask: number;
  minRep: number;
  requiresVehicle?: VehicleTypeId[];
  requirements: string;
  interviewQ: string;
  interviewOptions: { label: string; correct: boolean }[];
  activityHint: string;
}

export interface OutfitDef {
  id: OutfitId;
  name: string;
  price: number;
  shirt: number;
  pants: number;
  accent: number;
  hat?: number;
  role: string;
}

export interface MarketItemDef {
  id: string;
  name: string;
  unit: string;
  basePrice: number;
  sellPrice: number;
  category: 'pangan' | 'minuman' | 'kebutuhan' | 'tani' | 'laut';
  hungerRestore?: number;
  thirstRestore?: number;
  energyRestore?: number;
}

export interface OjolOrder {
  id: string;
  kind: 'ride' | 'food' | 'parcel';
  customer: string;
  pickupName: string;
  pickup: { x: number; z: number };
  dropoffName: string;
  dropoff: { x: number; z: number };
  fare: number;
  distanceM: number;
  status: 'offered' | 'to_pickup' | 'to_dropoff' | 'done';
  itemName?: string;
}

export interface EconomyStock {
  [itemId: string]: {
    qty: number;
    supply: number;
    demand: number;
    price: number;
  };
}

export interface KopdesTx {
  id: string;
  ts: number;
  label: string;
  qty: number;
  amount: number;
  type: 'buy' | 'sell' | 'supply';
}

export interface SppgState {
  ingredients: { beras: number; sayur: number; ikan: number; bumbu: number };
  prepared: number;
  packedBoxes: number;
  loadedBoxes: number;
  deliveredToday: number;
  dailyTarget: number;
  score: number;
  scheduleLabel: string;
}

export interface BankTx {
  id: string;
  ts: number;
  desc: string;
  amount: number;
}

export interface SaveSlotMeta {
  slot: number; // 0 = autosave, 1-3 = manual
  name: string;
  updatedAt: number;
  locationName: string;
  day: number;
  money: number;
  jobTitle: string;
  version: number;
}

export interface GameSettings {
  graphics: GraphicsPreset;
  renderScale: number; // 0.6 - 1.5
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  textureQuality: 'low' | 'medium' | 'high';
  viewDistance: number; // 180 - 520
  fpsLimit: 30 | 60;
  musicVolume: number; // 0 - 1
  sfxVolume: number; // 0 - 1
  cameraSensitivity: number; // 0.4 - 2.0
  joystickSize: number; // 0.8 - 1.35
  invertCamera: boolean;
  defaultCamera: 'third' | 'first';
}

export interface SaveData {
  version: number;
  slotName: string;
  updatedAt: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    outfit: OutfitId;
    ownedOutfits: OutfitId[];
    hunger: number;
    thirst: number;
    energy: number;
    reputation: number;
    social: number;
    money: number;
    bankBalance: number;
    carrying: string | null;
    locationId: string;
  };
  inventory: Record<string, number>;
  career: {
    jobId: JobId | null;
    level: number;
    xp: number;
    shiftsDone: number;
    rejectedJobs: JobId[];
  };
  vehicles: {
    owned: VehicleTypeId[];
    active: VehicleTypeId;
    fuel: Record<string, number>;
    damage: Record<string, number>;
    parked: Record<string, { x: number; z: number; yaw: number }>;
  };
  properties: string[];
  ojol: {
    online: boolean;
    rating: number;
    trips: number;
    totalIncome: number;
    history: { id: string; customer: string; kind: string; fare: number; rating: number; ts: number }[];
  };
  kopdes: {
    cash: number;
    stock: Record<string, number>;
    totalProfit: number;
    transactions: KopdesTx[];
  };
  sppg: SppgState;
  economy: EconomyStock;
  bankLog: BankTx[];
  world: {
    day: number;
    timeOfDay: number; // 0..24 hours
    weather: WeatherType;
  };
  missions: string[];
  achievements: string[];
  stats: {
    distanceWalked: number;
    distanceDriven: number;
    fishCaught: number;
    goalsScored: number;
    totalEarned: number;
    playSeconds: number;
    tutorialDone: boolean;
  };
  checkpoint: { x: number; z: number; name: string };
  settings: GameSettings;
}

export const SAVE_VERSION = 1;
export const WATER_LEVEL = -0.35;
export const ISLAND_RADIUS = 195;

export const DISTRICTS: DistrictDef[] = [
  { id: 'kota', name: 'Kota Arunika', subtitle: 'Pusat kota, mall, kantor, SPBU & terminal', center: { x: 0, z: 0 }, radius: 70, color: '#e5a93b' },
  { id: 'desa', name: 'Desa Sukamaju', subtitle: 'Sawah, Kopdes Merah Putih, sekolah & SPPG', center: { x: -95, z: -85 }, radius: 68, color: '#45a86b' },
  { id: 'bahari', name: 'Kota Bahari', subtitle: 'Pantai, pelabuhan, TPI & wisata laut', center: { x: 108, z: 52 }, radius: 65, color: '#48a5d8' },
  { id: 'pegunungan', name: 'Pegunungan Lestari', subtitle: 'Hutan pinus, kebun teh & wisata alam', center: { x: -102, z: 86 }, radius: 68, color: '#6b9d5e' },
  { id: 'industri', name: 'Kawasan Industri', subtitle: 'Pabrik, gudang & pusat distribusi', center: { x: 22, z: 112 }, radius: 58, color: '#d8724a' },
];

export const LANDMARKS: LandmarkDef[] = [
  // Kota Arunika
  { id: 'rumah_raka', name: 'Rumah Raka', district: 'kota', x: -24, z: -18, kind: 'rumah', enterable: true, w: 12, d: 10, h: 4.4, actionLabel: 'Istirahat / Ganti Baju' },
  { id: 'minimarket_kota', name: 'Arunika Mart', district: 'kota', x: 22, z: -18, kind: 'minimarket', enterable: true, w: 14, d: 11, h: 4.8, actionLabel: 'Belanja / Shift Kasir', jobId: 'minimarket' },
  { id: 'restoran_kota', name: 'Warteg Nusantara', district: 'kota', x: -24, z: 18, kind: 'restoran', enterable: true, w: 13, d: 10, h: 4.4, actionLabel: 'Makan / Kerja Restoran', jobId: 'restoran' },
  { id: 'warkop_kota', name: 'Warkop Mas Bro', district: 'kota', x: -42, z: 14, kind: 'warkop', enterable: false, w: 8, d: 6, h: 3.6, actionLabel: 'Ngopi & Nongkrong' },
  { id: 'bengkel_kota', name: 'Bengkel Maju Jaya', district: 'kota', x: 26, z: 18, kind: 'bengkel', enterable: true, w: 14, d: 11, h: 5.0, actionLabel: 'Servis / Cuci Motor / Mekanik', jobId: 'mekanik' },
  { id: 'spbu_kota', name: 'SPBU Arunika', district: 'kota', x: 48, z: -2, kind: 'spbu', enterable: false, w: 18, d: 12, h: 5.6, actionLabel: 'Isi BBM' },
  { id: 'kantor_kota', name: 'Menara Arunika', district: 'kota', x: -4, z: -48, kind: 'kantor', enterable: true, w: 18, d: 14, h: 18.0, actionLabel: 'Masuk Kantor', jobId: 'kantor' },
  { id: 'mall_kota', name: 'Arunika Plaza', district: 'kota', x: 42, z: -44, kind: 'mall', enterable: false, w: 26, d: 18, h: 11.5, actionLabel: 'Kunjungi Mall & Belanja' },
  { id: 'apartemen_kota', name: 'Apartemen Mentari', district: 'kota', x: -48, z: -42, kind: 'apartemen', enterable: false, w: 16, d: 14, h: 16.5, actionLabel: 'Cek Properti' },
  { id: 'terminal_kota', name: 'Terminal Arunika', district: 'kota', x: 6, z: 48, kind: 'terminal', enterable: false, w: 24, d: 14, h: 6.2, actionLabel: 'Naik Bus / Shift Sopir Bus', jobId: 'sopir_bus' },
  { id: 'stasiun_kota', name: 'Stasiun Kereta Arunika', district: 'kota', x: 54, z: 28, kind: 'stasiun', enterable: false, w: 20, d: 10, h: 5.5, actionLabel: 'Naik Kereta Antar Kawasan' },
  { id: 'barber_kota', name: 'Pangkas Rambut Garuda', district: 'kota', x: -42, z: -12, kind: 'barber', enterable: false, w: 7, d: 6, h: 3.8, actionLabel: 'Potong Rambut' },
  { id: 'lapangan_kota', name: 'Lapangan Bola Arunika', district: 'kota', x: -48, z: 38, kind: 'lapangan', enterable: false, w: 26, d: 18, h: 0.4, actionLabel: 'Main Sepak Bola' },

  // Desa Sukamaju
  { id: 'kopdes_desa', name: 'Kopdes Merah Putih', district: 'desa', x: -82, z: -74, kind: 'kopdes', enterable: true, w: 15, d: 12, h: 5.0, actionLabel: 'Kelola Koperasi', jobId: 'kopdes' },
  { id: 'sppg_desa', name: 'Dapur SPPG Sukamaju', district: 'desa', x: -112, z: -74, kind: 'sppg', enterable: true, w: 16, d: 12, h: 5.0, actionLabel: 'Dapur MBG / Pengemasan', jobId: 'sppg_dapur' },
  { id: 'sekolah_desa', name: 'SDN Sukamaju 01', district: 'desa', x: -82, z: -104, kind: 'sekolah', enterable: true, w: 18, d: 11, h: 5.0, actionLabel: 'Antar MBG / Masuk Sekolah', jobId: 'sppg_distribusi' },
  { id: 'puskesmas_desa', name: 'Puskesmas Sukamaju', district: 'desa', x: -116, z: -104, kind: 'puskesmas', enterable: true, w: 14, d: 11, h: 4.8, actionLabel: 'Periksa Kesehatan' },
  { id: 'balai_desa', name: 'Balai Desa Sukamaju', district: 'desa', x: -64, z: -96, kind: 'balai', enterable: true, w: 14, d: 11, h: 5.2, actionLabel: 'Kegiatan Desa / Papan Info' },
  { id: 'pasar_desa', name: 'Pasar Tradisional Sukamaju', district: 'desa', x: -96, z: -56, kind: 'pasar', enterable: false, w: 20, d: 12, h: 5.2, actionLabel: 'Jual Hasil Tani / Belanja' },
  { id: 'masjid_desa', name: 'Masjid Al-Ikhlas', district: 'desa', x: -134, z: -88, kind: 'masjid', enterable: false, w: 14, d: 14, h: 9.5, actionLabel: 'Berkunjung & Istirahat' },

  // Kota Bahari
  { id: 'pelabuhan_bahari', name: 'Pelabuhan Bahari', district: 'bahari', x: 124, z: 54, kind: 'pelabuhan', enterable: false, w: 18, d: 10, h: 4.2, actionLabel: 'Naik Perahu / Memancing' },
  { id: 'tpi_bahari', name: 'TPI Pelelangan Ikan', district: 'bahari', x: 100, z: 42, kind: 'tpi', enterable: false, w: 18, d: 12, h: 5.4, actionLabel: 'Jual Ikan / Kerja Nelayan', jobId: 'nelayan' },
  { id: 'seafood_bahari', name: 'Resto Seafood Bahari', district: 'bahari', x: 96, z: 66, kind: 'restoran', enterable: true, w: 14, d: 10, h: 4.6, actionLabel: 'Makan Seafood Segar' },
  { id: 'penginapan_bahari', name: 'Penginapan Ombak', district: 'bahari', x: 82, z: 32, kind: 'penginapan', enterable: false, w: 14, d: 11, h: 7.4, actionLabel: 'Istirahat di Penginapan' },
  { id: 'pantai_bahari', name: 'Pantai Arunika', district: 'bahari', x: 132, z: 22, kind: 'pantai', enterable: false, w: 16, d: 12, h: 2.0, actionLabel: 'Bersantai / Memancing' },

  // Pegunungan Lestari
  { id: 'wisata_gunung', name: 'Wisata Puncak Lestari', district: 'pegunungan', x: -108, z: 98, kind: 'wisata', enterable: false, w: 14, d: 10, h: 4.8, actionLabel: 'Menikmati Pemandangan' },
  { id: 'kebun_gunung', name: 'Perkebunan Teh Lestari', district: 'pegunungan', x: -84, z: 74, kind: 'pasar', enterable: false, w: 14, d: 10, h: 4.2, actionLabel: 'Panen / Kerja Petani', jobId: 'petani' },

  // Kawasan Industri
  { id: 'gudang_industri', name: 'Gudang Logistik Arunika', district: 'industri', x: 10, z: 102, kind: 'gudang', enterable: true, w: 22, d: 15, h: 7.2, actionLabel: 'Kerja Gudang / Ambil Kargo', jobId: 'gudang' },
  { id: 'pabrik_industri', name: 'Pabrik Nusantara Pangan', district: 'industri', x: 44, z: 112, kind: 'pabrik', enterable: false, w: 26, d: 16, h: 9.8, actionLabel: 'Shift Sopir Truk / Pabrik', jobId: 'sopir_truk' },
  { id: 'kantor_industri', name: 'Kantor Distribusi Logistik', district: 'industri', x: -18, z: 116, kind: 'kantor', enterable: true, w: 14, d: 10, h: 6.4, actionLabel: 'Papan Lowongan Kurir', jobId: 'kurir' },
];

export const VEHICLES: Record<VehicleTypeId, VehicleSpec> = {
  matic: { id: 'matic', name: 'NusaMatic 125', category: 'motor', price: 0, maxSpeed: 22, accel: 14, brake: 20, turnRate: 2.8, fuelCap: 45, fuelRate: 0.45, length: 2.0, width: 0.78, height: 1.15, color: 0x16803d, accentColor: 0xf4f4f5, seats: 2, cargoSlots: 2, description: 'Skutik andalan driver ojol, irit & gesit di gang.' },
  bebek: { id: 'bebek', name: 'Garuda Bebek 110', category: 'motor', price: 95000, maxSpeed: 20, accel: 12.5, brake: 18, turnRate: 2.7, fuelCap: 50, fuelRate: 0.36, length: 1.95, width: 0.74, height: 1.12, color: 0xb91c1c, accentColor: 0x1f2937, seats: 2, cargoSlots: 2, description: 'Motor bebek tangguh harian pedesaan.' },
  sport: { id: 'sport', name: 'Surya R250 Sport', category: 'motor', price: 240000, maxSpeed: 32, accel: 21, brake: 24, turnRate: 2.6, fuelCap: 60, fuelRate: 0.78, length: 2.1, width: 0.82, height: 1.16, color: 0x1d4ed8, accentColor: 0xf59e0b, seats: 2, cargoSlots: 1, description: 'Motor sport fairing cepat dengan suara garang.' },
  mpv: { id: 'mpv', name: 'Arunika MPV Keluarga', category: 'mobil', price: 420000, maxSpeed: 25, accel: 11.5, brake: 18, turnRate: 2.0, fuelCap: 100, fuelRate: 0.85, length: 4.4, width: 1.85, height: 1.65, color: 0xd1d5db, accentColor: 0x1f2937, seats: 7, cargoSlots: 5, description: 'Mobil keluarga 7-penumpang nyaman untuk lintas kota.' },
  sedan: { id: 'sedan', name: 'Cakra Sedan GT', category: 'mobil', price: 560000, maxSpeed: 29, accel: 14, brake: 22, turnRate: 2.15, fuelCap: 90, fuelRate: 0.92, length: 4.5, width: 1.86, height: 1.38, color: 0x1e293b, accentColor: 0x94a3b8, seats: 4, cargoSlots: 3, description: 'Sedan eksekutif aerodinamis & responsif.' },
  pickup: { id: 'pickup', name: 'Nusantara Pikap', category: 'niaga', price: 320000, maxSpeed: 21, accel: 10.5, brake: 16, turnRate: 1.9, fuelCap: 110, fuelRate: 0.95, length: 4.6, width: 1.88, height: 1.72, color: 0xc2410c, accentColor: 0x27272a, seats: 2, cargoSlots: 8, description: 'Bak terbuka favorit petani & distribusi Kopdes.' },
  truk: { id: 'truk', name: 'Truk Engkel Box', category: 'niaga', price: 680000, maxSpeed: 18, accel: 7.5, brake: 14, turnRate: 1.45, fuelCap: 160, fuelRate: 1.35, length: 6.2, width: 2.25, height: 2.85, color: 0xd97706, accentColor: 0xfef3c7, seats: 3, cargoSlots: 16, description: 'Angkutan logistik berat pabrik ke gudang & pasar.' },
  bus: { id: 'bus', name: 'Bus TransArunika', category: 'niaga', price: 950000, maxSpeed: 19, accel: 6.8, brake: 13, turnRate: 1.25, fuelCap: 210, fuelRate: 1.6, length: 8.6, width: 2.45, height: 3.1, color: 0x0284c7, accentColor: 0xf8fafc, seats: 36, cargoSlots: 10, description: 'Bus antar kawasan Kota Arunika & Desa Sukamaju.' },
  angkot: { id: 'angkot', name: 'Angkot Trayek 04', category: 'niaga', price: 210000, maxSpeed: 20, accel: 10.0, brake: 17, turnRate: 2.05, fuelCap: 85, fuelRate: 0.72, length: 4.1, width: 1.76, height: 1.85, color: 0x0e7490, accentColor: 0xfacc15, seats: 12, cargoSlots: 4, description: 'Angkutan kota ikonik dengan trayek ramai.' },
  perahu: { id: 'perahu', name: 'Perahu Nelayan Jukung', category: 'laut', price: 180000, maxSpeed: 16, accel: 8.0, brake: 9.0, turnRate: 1.6, fuelCap: 90, fuelRate: 0.65, length: 5.4, width: 1.8, height: 1.35, color: 0x0369a1, accentColor: 0xfef08a, seats: 4, cargoSlots: 8, description: 'Perahu kayu bercadik untuk melaut di Kota Bahari.' },
};

export const OUTFITS: OutfitDef[] = [
  { id: 'kasual', name: 'Kasual Tropis', price: 0, shirt: 0xe2e8f0, pants: 0x334155, accent: 0xb45309, role: 'Sehari-hari' },
  { id: 'ojol', name: 'Jaket NUSAJEK', price: 0, shirt: 0x15803d, pants: 0x1e293b, accent: 0xfacc15, hat: 0x16a34a, role: 'Driver Ojol' },
  { id: 'kantor', name: 'Kemeja Eksekutif', price: 45000, shirt: 0x1e3a8a, pants: 0x0f172a, accent: 0xf8fafc, role: 'Pegawai Kantor' },
  { id: 'sppg', name: 'Seragam Dapur SPPG', price: 0, shirt: 0xf8fafc, pants: 0x334155, accent: 0x0d9488, hat: 0xf8fafc, role: 'Pekerja MBG/SPPG' },
  { id: 'batik', name: 'Batik Nusantara', price: 65000, shirt: 0x7c2d12, pants: 0x1c1917, accent: 0xd97706, role: 'Acara Resmi & Desa' },
  { id: 'mekanik', name: 'Wearpack Bengkel', price: 35000, shirt: 0xb91c1c, pants: 0x1e293b, accent: 0x9ca3af, role: 'Mekanik' },
];

export const MARKET_ITEMS: MarketItemDef[] = [
  { id: 'beras', name: 'Beras Sukamaju', unit: 'kg', basePrice: 14000, sellPrice: 17500, category: 'tani', hungerRestore: 22 },
  { id: 'sayur', name: 'Sayuran Segar', unit: 'ikat', basePrice: 6000, sellPrice: 9000, category: 'tani', hungerRestore: 14 },
  { id: 'ikan', name: 'Ikan Laut Segar', unit: 'kg', basePrice: 22000, sellPrice: 29000, category: 'laut', hungerRestore: 28 },
  { id: 'bumbu', name: 'Bumbu Dapur', unit: 'paket', basePrice: 8000, sellPrice: 11500, category: 'tani' },
  { id: 'nasi_goreng', name: 'Nasi Goreng Warteg', unit: 'porsi', basePrice: 15000, sellPrice: 18000, category: 'pangan', hungerRestore: 48, energyRestore: 10 },
  { id: 'kopi_tubruk', name: 'Kopi Tubruk', unit: 'gelas', basePrice: 6000, sellPrice: 8000, category: 'minuman', thirstRestore: 22, energyRestore: 26 },
  { id: 'air_mineral', name: 'Air Mineral', unit: 'botol', basePrice: 4000, sellPrice: 5500, category: 'minuman', thirstRestore: 42 },
  { id: 'mie_instan', name: 'Paket Sembako Mini', unit: 'box', basePrice: 25000, sellPrice: 32000, category: 'kebutuhan', hungerRestore: 30 },
  { id: 'mbg_box', name: 'Kotak Makan MBG', unit: 'kotak', basePrice: 12000, sellPrice: 16000, category: 'pangan', hungerRestore: 55, thirstRestore: 12 },
];

export const JOBS: JobDef[] = [
  {
    id: 'ojol', title: 'Driver Ojol NUSAJEK', employer: 'NUSAJEK Indonesia', district: 'kota', landmarkId: 'terminal_kota',
    baseSalary: 15000, bonusPerTask: 22000, minRep: 0, requiresVehicle: ['matic', 'bebek', 'sport'],
    requirements: 'Memiliki motor & akun NUSAJEK aktif.',
    interviewQ: 'Apa prioritas utama saat mengantar penumpang di jalan ramai?',
    interviewOptions: [
      { label: 'Keselamatan, helm & ramah kepada pelanggan', correct: true },
      { label: 'Menerobos lampu merah agar cepat', correct: false },
    ],
    activityHint: 'Buka HP → NUSAJEK → Online untuk menerima order.',
  },
  {
    id: 'kurir', title: 'Kurir Paket Express', employer: 'Logistik Arunika', district: 'industri', landmarkId: 'kantor_industri',
    baseSalary: 25000, bonusPerTask: 18000, minRep: 0,
    requirements: 'Siap mengantar paket antar kawasan.',
    interviewQ: 'Jika alamat penerima berada di gang sempit, apa langkah terbaik?',
    interviewOptions: [
      { label: 'Parkir aman lalu antar paket secara manual', correct: true },
      { label: 'Tinggalkan paket di tengah jalan raya', correct: false },
    ],
    activityHint: 'Ambil tugas pengiriman di NUSAJEK atau Gudang Industri.',
  },
  {
    id: 'minimarket', title: 'Karyawan Minimarket', employer: 'Arunika Mart', district: 'kota', landmarkId: 'minimarket_kota',
    baseSalary: 32000, bonusPerTask: 14000, minRep: 0,
    requirements: 'Ramah, teliti menghitung kembalian.',
    interviewQ: 'Bagaimana sikap Anda saat antrean kasir mulai panjang?',
    interviewOptions: [
      { label: 'Tetap tersenyum, cepat & akurat melayani', correct: true },
      { label: 'Menutup kasir tanpa pemberitahuan', correct: false },
    ],
    activityHint: 'Masuk Arunika Mart untuk mulai shift kasir & rak.',
  },
  {
    id: 'kasir', title: 'Kasir Kopdes', employer: 'Kopdes Merah Putih', district: 'desa', landmarkId: 'kopdes_desa',
    baseSalary: 30000, bonusPerTask: 15000, minRep: 5,
    requirements: 'Jujur & paham pembukuan stok harian.',
    interviewQ: 'Apa fungsi pencatatan transaksi di koperasi desa?',
    interviewOptions: [
      { label: 'Menjaga transparansi stok dan laba anggota', correct: true },
      { label: 'Hanya formalitas yang tidak perlu diisi', correct: false },
    ],
    activityHint: 'Masuk Kopdes Merah Putih di Desa Sukamaju.',
  },
  {
    id: 'restoran', title: 'Pegawai Restoran', employer: 'Warteg Nusantara', district: 'kota', landmarkId: 'restoran_kota',
    baseSalary: 28000, bonusPerTask: 15000, minRep: 0,
    requirements: 'Cekatan menyajikan makanan hangat.',
    interviewQ: 'Bagaimana standar kebersihan dapur warteg?',
    interviewOptions: [
      { label: 'Selalu mencuci tangan & menutup makanan rapi', correct: true },
      { label: 'Membersihkan dapur sebulan sekali', correct: false },
    ],
    activityHint: 'Masuk Warteg Nusantara untuk shift penyajian.',
  },
  {
    id: 'kantor', title: 'Pegawai Kantor', employer: 'Menara Arunika Corp', district: 'kota', landmarkId: 'kantor_kota',
    baseSalary: 58000, bonusPerTask: 25000, minRep: 15,
    requirements: 'Reputasi ≥ 15 & berpakaian rapi.',
    interviewQ: 'Bagaimana cara menyusun laporan operasional bulanan?',
    interviewOptions: [
      { label: 'Berdasarkan data valid & diserahkan tepat waktu', correct: true },
      { label: 'Menebak angka agar terlihat bagus', correct: false },
    ],
    activityHint: 'Masuk Menara Arunika untuk menyelesaikan shift.',
  },
  {
    id: 'sopir_truk', title: 'Sopir Truk Logistik', employer: 'Pabrik Nusantara Pangan', district: 'industri', landmarkId: 'pabrik_industri',
    baseSalary: 48000, bonusPerTask: 32000, minRep: 10,
    requirements: 'Reputasi ≥ 10 & menguasai rute antar kota.',
    interviewQ: 'Apa yang harus dicek sebelum truk berangkat dari pabrik?',
    interviewOptions: [
      { label: 'Rem, BBM, kondisi bodi & ikatan muatan', correct: true },
      { label: 'Langsung tancap gas tanpa cek', correct: false },
    ],
    activityHint: 'Datangi Pabrik Nusantara Pangan di Kawasan Industri.',
  },
  {
    id: 'sopir_bus', title: 'Sopir Bus TransArunika', employer: 'Dinas Transportasi', district: 'kota', landmarkId: 'terminal_kota',
    baseSalary: 46000, bonusPerTask: 28000, minRep: 10,
    requirements: 'Reputasi ≥ 10 & mengutamakan penumpang.',
    interviewQ: 'Di mana penumpang bus seharusnya turun?',
    interviewOptions: [
      { label: 'Di halte atau terminal yang ditentukan', correct: true },
      { label: 'Berhenti mendadak di tikungan', correct: false },
    ],
    activityHint: 'Datangi Terminal Arunika untuk mulai trayek.',
  },
  {
    id: 'mekanik', title: 'Mekanik Bengkel', employer: 'Bengkel Maju Jaya', district: 'kota', landmarkId: 'bengkel_kota',
    baseSalary: 38000, bonusPerTask: 20000, minRep: 0,
    requirements: 'Teliti memeriksa mesin & ban kendaraan.',
    interviewQ: 'Apa langkah awal saat mesin kendaraan sulit menyala?',
    interviewOptions: [
      { label: 'Cek bahan bakar, aki & busi secara berurutan', correct: true },
      { label: 'Ganti seluruh bodi kendaraan', correct: false },
    ],
    activityHint: 'Masuk Bengkel Maju Jaya untuk servis kendaraan.',
  },
  {
    id: 'nelayan', title: 'Nelayan Bahari', employer: 'TPI Kota Bahari', district: 'bahari', landmarkId: 'tpi_bahari',
    baseSalary: 26000, bonusPerTask: 26000, minRep: 0,
    requirements: 'Bisa memancing atau melaut di Kota Bahari.',
    interviewQ: 'Ke mana hasil tangkapan segar sebaiknya disalurkan?',
    interviewOptions: [
      { label: 'TPI Bahari & Kopdes Merah Putih', correct: true },
      { label: 'Dibuang kembali tanpa pendingin', correct: false },
    ],
    activityHint: 'Memancing di Pelabuhan Bahari lalu jual di TPI.',
  },
  {
    id: 'petani', title: 'Petani Sukamaju', employer: 'Gapoktan Lestari', district: 'pegunungan', landmarkId: 'kebun_gunung',
    baseSalary: 24000, bonusPerTask: 22000, minRep: 0,
    requirements: 'Tekun merawat sawah & kebun.',
    interviewQ: 'Hasil panen padi & sayur memasok fasilitas mana?',
    interviewOptions: [
      { label: 'Pasar tradisional, Kopdes & dapur SPPG', correct: true },
      { label: 'Tidak terhubung ke ekonomi warga', correct: false },
    ],
    activityHint: 'Bekerja di Perkebunan Lestari atau sawah Desa Sukamaju.',
  },
  {
    id: 'kopdes', title: 'Pengelola Kopdes', employer: 'Kopdes Merah Putih', district: 'desa', landmarkId: 'kopdes_desa',
    baseSalary: 40000, bonusPerTask: 24000, minRep: 5,
    requirements: 'Paham rantai pasok petani-nelayan-warga.',
    interviewQ: 'Bagaimana menjaga stok Kopdes selalu cukup?',
    interviewOptions: [
      { label: 'Membeli pasokan rutin dari petani & nelayan lokal', correct: true },
      { label: 'Menunggu rak kosong total baru memesan', correct: false },
    ],
    activityHint: 'Masuk Kopdes Merah Putih untuk beli pasokan & jual stok.',
  },
  {
    id: 'sppg_dapur', title: 'Pekerja Dapur SPPG', employer: 'SPPG Desa Sukamaju', district: 'desa', landmarkId: 'sppg_desa',
    baseSalary: 38000, bonusPerTask: 28000, minRep: 0,
    requirements: 'Disiplin gizi & kebersihan pengolahan makanan.',
    interviewQ: 'Apa syarat utama setiap kotak makan MBG?',
    interviewOptions: [
      { label: 'Higienis, porsi seimbang & tepat waktu', correct: true },
      { label: 'Dikemas seadanya tanpa cek bahan', correct: false },
    ],
    activityHint: 'Masuk Dapur SPPG untuk memasak & mengemas kotak MBG.',
  },
  {
    id: 'sppg_distribusi', title: 'Petugas Distribusi MBG', employer: 'SPPG Desa Sukamaju', district: 'desa', landmarkId: 'sekolah_desa',
    baseSalary: 36000, bonusPerTask: 30000, minRep: 0,
    requirements: 'Siap memuat & mengantar kotak MBG ke sekolah.',
    interviewQ: 'Kapan makanan MBG sebaiknya tiba di sekolah?',
    interviewOptions: [
      { label: 'Sesuai jadwal makan siang sebelum jam istirahat', correct: true },
      { label: 'Tengah malam setelah sekolah tutup', correct: false },
    ],
    activityHint: 'Ambil kotak dari SPPG lalu antarkan ke SDN Sukamaju 01.',
  },
  {
    id: 'gudang', title: 'Pegawai Gudang', employer: 'Gudang Logistik Arunika', district: 'industri', landmarkId: 'gudang_industri',
    baseSalary: 34000, bonusPerTask: 19000, minRep: 0,
    requirements: 'Mampu menyusun stok & kargo secara rapi.',
    interviewQ: 'Bagaimana sistem pengeluaran barang gudang yang benar?',
    interviewOptions: [
      { label: 'FIFO (barang masuk lebih dulu keluar lebih dulu)', correct: true },
      { label: 'Acak tanpa pencatatan rak', correct: false },
    ],
    activityHint: 'Masuk Gudang Logistik di Kawasan Industri.',
  },
];

export const TIPS = [
  'Gunakan HP (ikon smartphone) untuk membuka NUSAJEK, NUSAWORK, NUSAMAP, dan NUSABANK.',
  'Masuk ke dalam bangunan seperti Rumah Raka, Kopdes Merah Putih, dan Dapur SPPG — atap otomatis transparan!',
  'Rantai ekonomi hidup: beli hasil tani/ikan untuk Kopdes Merah Putih dan suplai bahan ke Dapur SPPG.',
  'Tekan E atau tombol Interaksi saat berada dekat pintu, NPC, kendaraan, atau papan pekerjaan.',
  'Tekan C untuk berpindah kamera Third-Person, First-Person, dan kamera kendaraan.',
  'Progres permainan otomatis tersimpan setiap 3 menit ke LocalStorage di 1 slot autosave + 3 slot manual.',
];
