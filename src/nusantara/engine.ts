import { getTHREE } from './threeGlobal';
import { AudioEngine } from './audio';
import {
  clamp,
  getDistrictAt,
  getGroundHeight,
  isOnRoad,
  isWater,
  lerp,
  tickNeeds,
  wrapAngleDiff,
} from './core';
import { CharacterRig, createCharacter, createVehicleMesh, VehicleRig } from './entities';
import { createProceduralTextures, TextureBundle } from './textures';
import {
  CameraMode,
  GameSettings,
  ISLAND_RADIUS,
  LandmarkDef,
  LANDMARKS,
  OutfitId,
  SaveData,
  VehicleTypeId,
  VEHICLES,
  WATER_LEVEL,
  WeatherType,
} from './types';
import { buildPulauArunika, EnterableInterior, WorldRefs } from './worldBuilder';

export interface HudSnapshot {
  x: number;
  z: number;
  yaw: number;
  speedKmh: number;
  inVehicle: boolean;
  vehicleType: VehicleTypeId;
  fuelPct: number;
  damagePct: number;
  insideBuilding: string | null;
  districtName: string;
  landmarkPrompt: LandmarkDef | null;
  vehiclePrompt: VehicleTypeId | null;
  npcPrompt: string | null;
  gpsDistance: number | null;
  gpsName: string | null;
  clock: number;
  day: number;
  weather: WeatherType;
  hunger: number;
  thirst: number;
  energy: number;
  money: number;
  carrying: string | null;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onInteractLandmark: (lm: LandmarkDef) => void;
  onTalkNpc: (name: string, role: string, dialog: string) => void;
  onGoalScored: () => void;
  onGpsArrived: () => void;
  onAutosaveTick: () => void;
  onToast: (msg: string) => void;
}

interface TrafficAgent {
  rig: VehicleRig;
  rider?: CharacterRig;
  path: { x: number; z: number }[];
  segIdx: number;
  t: number;
  speed: number;
}

interface NpcAgent {
  rig: CharacterRig;
  name: string;
  role: string;
  dialog: string;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  wait: number;
  speed: number;
  x: number;
  z: number;
  yaw: number;
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class NusantaraEngine {
  private container: HTMLElement;
  private THREE: any;
  private renderer: any;
  private scene: any;
  private camera: any;
  private tex: TextureBundle;
  private world: WorldRefs;
  private audio = new AudioEngine();
  private sunLight: any;
  private hemiLight: any;
  private skyMesh: any;
  private skyUniforms: any;
  private rainPoints: any;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private destroyed = false;
  private lastTime = performance.now();
  private animT = 0;
  private mode: 'menu' | 'playing' | 'paused' = 'menu';
  private save!: SaveData;
  private cb: EngineCallbacks;

  private raka!: CharacterRig;
  private vehicleRigs = new Map<VehicleTypeId, VehicleRig>();
  private traffic: TrafficAgent[] = [];
  private npcs: NpcAgent[] = [];

  // Player physics state
  private px = -14;
  private py = 0.3;
  private pz = -8;
  private vy = 0;
  private yaw = Math.PI;
  private camYaw = 0; // ALWAYS behind Raka (yaw + PI)
  private camPitch = 0.2;
  private camDistScale = 1.0;
  private camOrbitIdle = 0;
  private steerSmooth = 0;
  private vehAccelSmooth = 0;
  private grounded = true;
  private sitting = false;
  private cameraMode: CameraMode = 'third';
  private inVehicle = false;
  private vehicleSpeed = 0;
  private headlightsOn = false;
  private activeInterior: EnterableInterior | null = null;
  private gpsTarget: { x: number; z: number; name: string } | null = null;
  private stepAccum = 0;
  private hudTimer = 0;
  private autosaveTimer = 0;
  private weatherTimer = 95;
  private nearestLandmark: LandmarkDef | null = null;
  private nearestVehicle: VehicleTypeId | null = null;
  private nearestNpc: NpcAgent | null = null;
  private fpsAccum = 0;
  private fpsLimit: 30 | 60 = 60;

  // Input state (isolated multi-touch pointer ID for camera swipe vs left joystick)
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private touchSprint = false;
  private touchGas = false;
  private touchBrake = false;
  private activeCamPointerId: number | null = null;
  private lastPtrX = 0;
  private lastPtrY = 0;

  // Scratch vectors (zero GC in loop)
  private _camTarget: any;
  private _camLook: any;

  constructor(container: HTMLElement, initialSave: SaveData, cb: EngineCallbacks, onProgress?: (p: number, label: string) => void) {
    this.container = container;
    this.THREE = getTHREE();
    this.save = initialSave;
    this.cb = cb;
    this.isSoftwareGl = detectSoftwareGl();

    onProgress?.(18, 'Menyiapkan WebGL & pencahayaan PBR...');
    const THREE = this.THREE;
    this._camTarget = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, initialSave.settings.renderScale * 1.35));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSave.settings.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xa9c9de, 0.0028);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, initialSave.settings.viewDistance + 220);

    // Multi-zone procedural PMREM tropical environment map (crisp car paint & glass reflections!)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const zenith = new THREE.Mesh(
        new THREE.SphereGeometry(24, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x3f7fc4, side: THREE.BackSide })
      );
      const horizonBand = new THREE.Mesh(
        new THREE.CylinderGeometry(22, 22, 8, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xd9e8f5, side: THREE.BackSide })
      );
      horizonBand.position.y = 0.5;
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(22, 16),
        new THREE.MeshBasicMaterial({ color: 0x3e5c31 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -3.8;
      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff5d6 })
      );
      sunDisc.position.set(11, 13, 7);
      envScene.add(zenith, horizonBand, ground, sunDisc);
      this.scene.environment = pmrem.fromScene(envScene, 0.035).texture;
      pmrem.dispose();
    } catch {
      // safe fallback
    }

    // Atmospheric Sky Dome Shader with subtle drifting wispy clouds & warm Mie sun scattering
    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x2867a8) },
      uHorizon: { value: new THREE.Color(0xc8dfee) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.35).normalize() },
      uSunCol: { value: new THREE.Color(0xfff0c8) },
      uTime: { value: 0 },
    };
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(540, 28, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          uniform vec3 uSunDir;
          uniform vec3 uSunCol;
          uniform float uTime;
          varying vec3 vDir;
          float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vnoise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
                       mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uTop, pow(h, 0.52));
            float sd = max(dot(d, normalize(uSunDir)), 0.0);
            col += uSunCol * (pow(sd, 160.0) * 1.5 + pow(sd, 9.0) * 0.30);
            if (d.y > 0.05) {
              vec2 uv = d.xz / (d.y + 0.16) * 2.1 + vec2(uTime * 0.012, uTime * 0.005);
              float c = vnoise(uv) * 0.65 + vnoise(uv * 2.3) * 0.35;
              float mask = smoothstep(0.56, 0.80, c) * smoothstep(0.05, 0.25, d.y) * 0.45;
              col = mix(col, mix(vec3(0.96, 0.97, 0.99), uSunCol, 0.22), mask);
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    this.scene.add(this.skyMesh);

    // Three-point outdoor lighting (warm sun key + cool sky hemi + subtle warm ground bounce)
    this.hemiLight = new THREE.HemisphereLight(0xaad4f5, 0x455832, 0.68);
    this.scene.add(this.hemiLight);

    const bounceFill = new THREE.DirectionalLight(0xf6dfba, 0.28);
    bounceFill.position.set(-45, 22, -40);
    this.scene.add(bounceFill);

    this.sunLight = new THREE.DirectionalLight(0xfff0cf, 1.28);
    this.sunLight.position.set(60, 80, 45);
    this.sunLight.castShadow = !this.isSoftwareGl && initialSave.settings.shadowQuality !== 'off';
    const smSize = initialSave.settings.shadowQuality === 'high' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(smSize, smSize);
    const d = 65;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    onProgress?.(40, 'Membuat tekstur PBR normal-map aspal, genteng, kayu & sawah...');
    this.tex = createProceduralTextures(this.renderer, initialSave.settings.textureQuality);

    onProgress?.(64, 'Membangun Pulau Arunika, Bundaran, jembatan, interior & vegetasi...');
    this.world = buildPulauArunika(this.scene, this.tex, initialSave.settings.graphics);

    onProgress?.(82, 'Menghidupkan karakter Raka, kendaraan & lalu lintas NPC...');
    this.raka = createCharacter(this.tex.shadowDisc, initialSave.player.outfit, true, this.tex.faceTex);
    this.scene.add(this.raka.group);

    this.buildRain();
    this.spawnVehiclesFromSave();
    this.spawnTraffic();
    this.spawnNpcs();
    this.applySaveState(initialSave);
    this.applySettings(initialSave.settings);
    this.bindEvents();

    onProgress?.(98, 'Menyempurnakan cuaca & atmosfer tropis...');
    this.updateAtmosphere(0);
    if (!this.isSoftwareGl) {
      try { this.renderer.compile(this.scene, this.camera); } catch {}
    }
    this.tick();
  }

  private buildRain(): void {
    const THREE = this.THREE;
    const count = this.save.settings.graphics === 'high' ? 850 : this.save.settings.graphics === 'medium' ? 500 : 250;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 35;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xcbe2f0, size: 0.24, transparent: true, opacity: 0.6 });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  private spawnVehiclesFromSave(): void {
    // Clear existing
    this.vehicleRigs.forEach((r) => this.scene.remove(r.group));
    this.vehicleRigs.clear();

    // Ensure starter matic & fishing boat at Pelabuhan always exist visually
    const list = new Set<VehicleTypeId>(this.save.vehicles.owned);
    list.add('matic');
    list.add('perahu');
    list.add('angkot');
    list.add('bus');
    list.add('pickup');

    const defaultSpots: Record<VehicleTypeId, { x: number; z: number; yaw: number }> = {
      matic: { x: -15.6, z: -10.4, yaw: 0.48 },
      bebek: { x: -20, z: -11.5, yaw: 0.25 },
      sport: { x: -12.5, z: -13.5, yaw: 0.1 },
      mpv: { x: -28, z: -10, yaw: Math.PI / 2 },
      sedan: { x: -12, z: -26, yaw: 0 },
      pickup: { x: -74, z: -68, yaw: 0.6 },
      truk: { x: 4, z: 92, yaw: 0 },
      bus: { x: 6, z: 38, yaw: Math.PI / 2 },
      angkot: { x: 18, z: 6, yaw: -Math.PI / 2 },
      perahu: { x: 146, z: 54, yaw: Math.PI / 2 },
    };

    list.forEach((vt) => {
      const rig = createVehicleMesh(vt, this.tex.shadowDisc, false, this.tex.plateTex, this.tex.speedoTex);
      const parked = this.save.vehicles.parked[vt] || defaultSpots[vt];
      const py = vt === 'perahu' ? WATER_LEVEL + 0.05 : getGroundHeight(parked.x, parked.z);
      rig.group.position.set(parked.x, py, parked.z);
      rig.group.rotation.y = parked.yaw;
      this.scene.add(rig.group);
      this.vehicleRigs.set(vt, rig);
    });
  }

  private spawnTraffic(): void {
    // Outer loops completely clear of Bundaran Arunika (0,0) center monument
    const loopA = [
      { x: -34, z: -32 }, { x: 34, z: -32 }, { x: 34, z: 32 }, { x: -34, z: 32 },
    ];
    const loopB = [
      { x: -34, z: -32 }, { x: 62, z: -32 }, { x: 62, z: 32 }, { x: 104, z: 48 }, { x: 62, z: 32 }, { x: -34, z: 32 },
    ];
    const defs: { t: VehicleTypeId; path: { x: number; z: number }[]; seg: number; spd: number }[] = [
      { t: 'angkot', path: loopA, seg: 0, spd: 8.5 },
      { t: 'mpv', path: loopA, seg: 1, spd: 10.2 },
      { t: 'sedan', path: loopA, seg: 2, spd: 11.0 },
      { t: 'bebek', path: loopA, seg: 3, spd: 8.8 },
      { t: 'bus', path: loopB, seg: 0, spd: 7.8 },
      { t: 'matic', path: loopB, seg: 1, spd: 9.4 },
      { t: 'truk', path: loopB, seg: 2, spd: 7.2 },
    ];
    for (const d of defs) {
      const rig = createVehicleMesh(d.t, this.tex.shadowDisc, true, this.tex.plateTex, this.tex.speedoTex);
      let rider: CharacterRig | undefined;
      if (rig.riderPose === 'motor') {
        rider = createCharacter(this.tex.shadowDisc, d.t === 'matic' ? 'ojol' : 'kasual', false, this.tex.faceTex);
        rig.bodyGroup.add(rider.group);
        rider.group.position.set(rig.seatOffset.x, rig.seatOffset.y, rig.seatOffset.z);
        rider.animate(0, 5, false, true, true, false, false, 'motor', 0);
      }
      const pt = d.path[d.seg];
      rig.group.position.set(pt.x, getGroundHeight(pt.x, pt.z), pt.z);
      this.scene.add(rig.group);
      this.traffic.push({ rig, rider, path: d.path, segIdx: d.seg, t: Math.random() * 0.4, speed: d.spd });
    }
  }

  private spawnNpcs(): void {
    const defs = [
      { name: 'Pak RT Hendro', role: 'Ketua RT Desa Sukamaju', x: -64, z: -90, outfit: 'batik' as OutfitId, dialog: 'Selamat datang di Desa Sukamaju! Kopdes Merah Putih dan Dapur SPPG selalu butuh bahan segar dari warga.' },
      { name: 'Bu Siti', role: 'Pengelola Kopdes', x: -80, z: -66, outfit: 'kasual' as OutfitId, dialog: 'Stok beras dan sayur kita dari petani lokal. Ayo bantu jual ke warga agar laba koperasi naik!' },
      { name: 'Chef Lina', role: 'Koordinator SPPG MBG', x: -110, z: -66, outfit: 'sppg' as OutfitId, dialog: 'Setiap pagi kita memasak dan mengemas kotak Makan Bergizi Gratis untuk SDN Sukamaju 01.' },
      { name: 'Bang Jali', role: 'Mekanik Bengkel', x: 24, z: 26, outfit: 'mekanik' as OutfitId, dialog: 'Kalau motor mulai rusak atau kotor kena hujan, mampir saja ke Bengkel Maju Jaya!' },
      { name: 'Mbak Maya', role: 'Kasir Arunika Mart', x: 20, z: -10, outfit: 'kantor' as OutfitId, dialog: 'Butuh air mineral atau sembako? Arunika Mart buka 24 jam, dan ada shift kasir juga loh.' },
      { name: 'Pak Ujang', role: 'Nelayan Bahari', x: 102, z: 48, outfit: 'kasual' as OutfitId, dialog: 'Ikan hasil tangkapan di Pelabuhan Bahari laku keras di TPI dan bisa dipasok ke Kopdes.' },
      { name: 'Dina', role: 'Warga Kota', x: -10, z: 12, outfit: 'kasual' as OutfitId, dialog: 'Coba aktifkan aplikasi NUSAJEK di HP kamu, banyak warga yang butuh ojek dan pesan makanan!' },
      { name: 'Mas Tono', role: 'Sopir Logistik', x: 12, z: 96, outfit: 'ojol' as OutfitId, dialog: 'Pabrik mengirim barang ke gudang lalu ke toko. Kalau mau kerja berat dengan gaji tinggi, coba jadi sopir truk!' },
      { name: 'Cak Arif', role: 'Pedagang Bakso', x: -12, z: -20, outfit: 'kasual' as OutfitId, dialog: 'Bakso hangat dan es teh siap! Kalau lapar saat keliling kota, tinggal mampir ke warung atau Warteg Nusantara.' },
      { name: 'Nadia', role: 'Karyawan Menara Arunika', x: 16, z: -26, outfit: 'kantor' as OutfitId, dialog: 'Sore hari di Bundaran Arunika paling ramai. Jangan lupa cek lowongan kerja di aplikasi NUSAWORK.' },
      { name: 'Bu Ratna', role: 'Guru SDN Sukamaju 01', x: -86, z: -106, outfit: 'batik' as OutfitId, dialog: 'Anak-anak sangat menantikan pengiriman makan siang bergizi dari Dapur SPPG setiap hari.' },
      { name: 'Kang Dedi', role: 'Petani Teh Lestari', x: -96, z: 86, outfit: 'kasual' as OutfitId, dialog: 'Udara Pegunungan Lestari sejuk sekali sore ini. Hasil kebun di sini langsung masuk ke pasar desa.' },
      { name: 'Rina', role: 'Wisatawan Pantai', x: 118, z: 32, outfit: 'kasual' as OutfitId, dialog: 'Senja di Pantai Bahari indah banget! Coba naik perahu nelayan dari dermaga untuk lihat pulau dari laut.' },
      { name: 'Pak Slamet', role: 'Penjaga Pos Kamling', x: -67, z: -76, outfit: 'batik' as OutfitId, dialog: 'Desa selalu aman dan rukun. Pastikan helm terpasang kalau mengendarai motor ya, Mas Raka!' },
    ];
    for (const d of defs) {
      const rig = createCharacter(this.tex.shadowDisc, d.outfit, false, this.tex.faceTex);
      rig.group.position.set(d.x, getGroundHeight(d.x, d.z), d.z);
      this.scene.add(rig.group);
      this.npcs.push({
        rig,
        name: d.name,
        role: d.role,
        dialog: d.dialog,
        homeX: d.x,
        homeZ: d.z,
        targetX: d.x,
        targetZ: d.z,
        wait: 1 + Math.random() * 3,
        speed: 1.45 + Math.random() * 0.25,
        x: d.x,
        z: d.z,
        yaw: 0,
      });
    }
  }

  public applySaveState(data: SaveData): void {
    this.save = data;
    this.detachRakaToScene();
    this.px = data.player.x;
    this.pz = data.player.z;
    this.py = getGroundHeight(this.px, this.pz);
    this.yaw = data.player.yaw;
    // Camera ALWAYS starts directly behind Raka!
    this.camYaw = this.yaw + Math.PI;
    this.camPitch = 0.2;
    this.camOrbitIdle = 3;
    this.inVehicle = false;
    this.vehicleSpeed = 0;
    this.raka.group.visible = data.settings.defaultCamera !== 'first';
    this.raka.setOutfit(data.player.outfit);
    this.raka.group.position.set(this.px, this.py, this.pz);
    this.raka.group.rotation.set(0, this.yaw, 0);
    this.cameraMode = data.settings.defaultCamera === 'first' ? 'first' : 'third';
    this.spawnVehiclesFromSave();
    this.updateAtmosphere(0);
    this.syncSaveFromTransform();
  }

  private detachRakaToScene(): void {
    if (this.raka && this.raka.group.parent !== this.scene) {
      this.scene.add(this.raka.group);
    }
  }

  public syncSaveFromTransform(): void {
    this.save.player.x = this.px;
    this.save.player.y = this.py;
    this.save.player.z = this.pz;
    this.save.player.yaw = this.yaw;
    this.save.player.locationId = getDistrictAt(this.px, this.pz).id;
    this.vehicleRigs.forEach((rig, vt) => {
      this.save.vehicles.parked[vt] = {
        x: rig.group.position.x,
        z: rig.group.position.z,
        yaw: rig.group.rotation.y,
      };
    });
  }

  public applySettings(s: GameSettings): void {
    this.save.settings = { ...s };
    this.fpsLimit = s.fpsLimit;
    this.audio.setVolumes(s.musicVolume, s.sfxVolume);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, s.renderScale * 1.4));
    this.camera.far = s.viewDistance + 220;
    this.camera.updateProjectionMatrix();
    const sh = !this.isSoftwareGl && s.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = sh;
    this.sunLight.castShadow = sh;
    this.renderer.toneMappingExposure = s.graphics === 'high' ? 1.12 : s.graphics === 'medium' ? 1.06 : 1.0;
  }

  public setMode(mode: 'menu' | 'playing' | 'paused'): void {
    this.mode = mode;
    if (mode !== 'playing') {
      this.keys.clear();
      this.touchGas = false;
      this.touchBrake = false;
      this.touchSprint = false;
      this.joyX = 0;
      this.joyY = 0;
    } else {
      this.emitHud();
    }
  }

  public setOutfit(id: OutfitId): void {
    this.save.player.outfit = id;
    this.raka.setOutfit(id);
  }

  public setJoystick(x: number, y: number): void {
    this.joyX = clamp(x, -1, 1);
    this.joyY = clamp(y, -1, 1);
  }

  public setTouchButton(btn: 'sprint' | 'gas' | 'brake', down: boolean): void {
    if (btn === 'sprint') this.touchSprint = down;
    if (btn === 'gas') this.touchGas = down;
    if (btn === 'brake') this.touchBrake = down;
  }

  public triggerJump(): void {
    if (this.inVehicle) return;
    if (this.grounded) {
      this.vy = 7.4;
      this.grounded = false;
      this.sitting = false;
      this.audio.playBeep(210, 0.08, 'triangle', 0.09);
    }
  }

  public toggleCamera(): CameraMode {
    if (this.inVehicle) {
      this.cameraMode = this.cameraMode === 'vehicle' ? 'first' : 'vehicle';
    } else {
      this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    }
    // Hide Raka only in first-person so head/helmet never blocks the camera!
    this.raka.group.visible = this.cameraMode !== 'first';
    this.cb.onToast(this.cameraMode === 'first' ? 'Kamera: First-Person' : this.cameraMode === 'vehicle' ? 'Kamera: Kendaraan' : 'Kamera: Third-Person');
    return this.cameraMode;
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    const rig = this.vehicleRigs.get(this.save.vehicles.active);
    rig?.setLights(this.headlightsOn);
    this.cb.onToast(this.headlightsOn ? 'Lampu kendaraan dinyalakan.' : 'Lampu kendaraan dimatikan.');
  }

  public honk(): void {
    this.audio.unlock();
    this.audio.playHorn(this.save.vehicles.active);
  }

  public toggleEnterVehicle(): void {
    if (this.inVehicle) {
      const rig = this.vehicleRigs.get(this.save.vehicles.active);
      this.detachRakaToScene();
      if (rig) {
        rig.bodyGroup.rotation.set(0, 0, 0);
        rig.bodyGroup.position.y = 0;
        const sideOffset = rig.spec.width * 0.65 + 0.85;
        const rightX = Math.cos(rig.group.rotation.y);
        const rightZ = -Math.sin(rig.group.rotation.y);
        const tryRight = this.resolveCollision(rig.group.position.x + rightX * sideOffset, rig.group.position.z + rightZ * sideOffset, 0.42);
        this.px = tryRight.x;
        this.pz = tryRight.z;
        this.py = Math.max(WATER_LEVEL + 0.1, getGroundHeight(this.px, this.pz));
        this.yaw = rig.group.rotation.y;
        this.camYaw = this.yaw + Math.PI;
        rig.setLights(false);
      }
      this.inVehicle = false;
      this.vehicleSpeed = 0;
      this.steerSmooth = 0;
      this.vehAccelSmooth = 0;
      this.raka.group.position.set(this.px, this.py, this.pz);
      this.raka.group.rotation.set(0, this.yaw, 0);
      this.raka.group.visible = true;
      this.raka.animate(this.animT, 0, false, true, false, false, !!this.save.player.carrying);
      this.cameraMode = 'third';
      this.audio.playDoor();
      this.cb.onToast('Keluar dari kendaraan.');
      return;
    }

    // Find closest vehicle
    let best: VehicleTypeId | null = null;
    let bestD = 5.8;
    for (const [vt, rig] of this.vehicleRigs.entries()) {
      const d = Math.hypot(rig.group.position.x - this.px, rig.group.position.z - this.pz);
      if (d < bestD) { bestD = d; best = vt; }
    }
    if (!best) {
      this.cb.onToast('Tidak ada kendaraan di dekat Raka.');
      return;
    }
    this.save.vehicles.active = best;
    this.inVehicle = true;
    this.sitting = false;
    this.cameraMode = 'vehicle';
    const rig = this.vehicleRigs.get(best)!;
    // Physically mount Raka visibly onto/into the vehicle's seatAnchor!
    rig.bodyGroup.add(this.raka.group);
    this.raka.group.position.set(rig.seatOffset.x, rig.seatOffset.y, rig.seatOffset.z);
    this.raka.group.rotation.set(0, 0, 0);
    this.raka.group.visible = true;
    this.raka.animate(this.animT, 0, false, true, true, false, false, rig.riderPose, 0);
    this.yaw = rig.group.rotation.y;
    // ALWAYS place camera cleanly behind the vehicle!
    this.camYaw = this.yaw + Math.PI;
    this.camPitch = rig.spec.category === 'motor' ? 0.18 : 0.22;
    this.camOrbitIdle = 3;
    this.audio.playDoor();
    this.cb.onToast(`Mengendarai ${VEHICLES[best].name}`);
  }

  public triggerInteract(): void {
    this.audio.unlock();
    if (this.nearestNpc && !this.inVehicle) {
      this.audio.playBeep(480, 0.08, 'sine', 0.1);
      this.cb.onTalkNpc(this.nearestNpc.name, this.nearestNpc.role, this.nearestNpc.dialog);
      return;
    }
    if (this.nearestLandmark) {
      this.audio.playDoor();
      this.cb.onInteractLandmark(this.nearestLandmark);
      return;
    }
    if (this.nearestVehicle) {
      this.toggleEnterVehicle();
      return;
    }
    this.cb.onToast('Tidak ada objek interaktif di dekat Raka.');
  }

  public setGpsTarget(x: number, z: number, name: string): void {
    this.gpsTarget = { x, z, name };
    this.world.markerMesh.visible = true;
    this.world.markerRing.visible = true;
  }

  public clearGpsTarget(): void {
    this.gpsTarget = null;
    this.world.markerMesh.visible = false;
    this.world.markerRing.visible = false;
  }

  public teleportTo(x: number, z: number, label?: string): void {
    this.detachRakaToScene();
    this.inVehicle = false;
    this.vehicleSpeed = 0;
    this.raka.group.visible = this.cameraMode !== 'first';
    this.px = x;
    this.pz = z;
    this.py = getGroundHeight(x, z);
    this.vy = 0;
    this.raka.group.position.set(this.px, this.py, this.pz);
    this.raka.group.rotation.set(0, this.yaw, 0);
    this.camYaw = this.yaw + Math.PI;
    this.save.checkpoint = { x, z, name: label || getDistrictAt(x, z).name };
    if (label) this.cb.onToast(`Tiba di ${label}`);
  }

  public refreshVehicles(): void {
    this.spawnVehiclesFromSave();
  }

  public setWeather(w: WeatherType): void {
    this.save.world.weather = w;
    this.updateAtmosphere(0);
  }

  public setTimeOfDay(hours: number): void {
    this.save.world.timeOfDay = ((hours % 24) + 24) % 24;
    this.updateAtmosphere(0);
  }

  public setSitting(val: boolean): void {
    this.sitting = val;
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.mode === 'playing') e.preventDefault();
      }
      this.keys.add(e.code);
      if (this.mode !== 'playing') return;
      if (e.code === 'Space') this.triggerJump();
      else if (e.code === 'KeyE') this.triggerInteract();
      else if (e.code === 'KeyF') this.toggleEnterVehicle();
      else if (e.code === 'KeyC') this.toggleCamera();
      else if (e.code === 'KeyL') this.toggleHeadlights();
      else if (e.code === 'KeyH') this.honk();
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onBlur = () => { this.keys.clear(); this.activeCamPointerId = null; };

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    const onPtrDown = (e: PointerEvent) => {
      if (this.mode !== 'playing') return;
      if (this.activeCamPointerId !== null) return;
      this.activeCamPointerId = e.pointerId;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
    };
    const onPtrMove = (e: PointerEvent) => {
      if (this.activeCamPointerId !== e.pointerId || this.mode !== 'playing') return;
      const dx = e.clientX - this.lastPtrX;
      const dy = e.clientY - this.lastPtrY;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      const sens = 0.006 * this.save.settings.cameraSensitivity;
      const inv = this.save.settings.invertCamera ? -1 : 1;
      this.camYaw -= dx * sens;
      this.camPitch = clamp(this.camPitch + dy * sens * inv, -0.32, 0.92);
      this.camOrbitIdle = 0; // Respect player camera control without fighting back!
    };
    const onPtrUp = (e: PointerEvent) => {
      if (this.activeCamPointerId === e.pointerId) this.activeCamPointerId = null;
    };
    const onWheel = (e: WheelEvent) => {
      if (this.mode !== 'playing') return;
      this.camDistScale = clamp(this.camDistScale + e.deltaY * 0.0008, 0.65, 1.7);
    };

    const onResize = () => {
      if (this.destroyed) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    dom.addEventListener('pointerdown', onPtrDown);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPtrMove);
    window.addEventListener('pointerup', onPtrUp);
    window.addEventListener('pointercancel', onPtrUp);
  }

  private resolveCollision(x: number, z: number, radius: number): { x: number; z: number } {
    let rx = x;
    let rz = z;
    // Island boundary
    const dist = Math.hypot(rx, rz);
    const maxR = ISLAND_RADIUS - 12;
    if (dist > maxR && !this.inVehicle) {
      rx = (rx / dist) * maxR;
      rz = (rz / dist) * maxR;
    }
    for (let i = 0; i < this.world.colliders.length; i++) {
      const c = this.world.colliders[i];
      const cx = clamp(rx, c.minX, c.maxX);
      const cz = clamp(rz, c.minZ, c.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        if (d > 0.0001) {
          rx = cx + (dx / d) * radius;
          rz = cz + (dz / d) * radius;
        } else {
          rx += radius;
        }
      }
    }
    return { x: rx, z: rz };
  }

  private updateAtmosphere(dt: number): void {
    const t = this.save.world.timeOfDay;
    const sunAngle = ((t - 6) / 12) * Math.PI;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const daylight = clamp(sunY * 1.38 + 0.24, 0, 1);
    const dusk = clamp(1 - Math.abs(sunY - 0.14) * 2.5, 0, 1);

    const w = this.save.world.weather;
    const isRain = w === 'hujan';
    const isCloudy = w === 'mendung' || isRain;
    const isFog = w === 'kabut';

    const topCol = this.THREE.Color ? new this.THREE.Color() : null;
    if (topCol) {
      const cNightTop = 0x0b132b;
      const cDayTop = isCloudy ? 0x455a64 : 0x1e60a8;
      const cDuskTop = 0x3b6ca8;
      const cDayHor = isCloudy ? 0x7c8e99 : 0xc4dced;
      const cDuskHor = 0xf49b56;
      const cNightHor = 0x18253d;

      this.skyUniforms.uTop.value.setHex(cNightTop).lerp(new this.THREE.Color(cDayTop), daylight);
      this.skyUniforms.uHorizon.value.setHex(cNightHor).lerp(new this.THREE.Color(cDayHor), daylight);
      if (dusk > 0.04 && !isCloudy) {
        this.skyUniforms.uTop.value.lerp(new this.THREE.Color(cDuskTop), dusk * 0.45);
        this.skyUniforms.uHorizon.value.lerp(new this.THREE.Color(cDuskHor), dusk * 0.78);
      }
      this.skyUniforms.uSunDir.value.set(sunX, Math.max(-0.18, sunY), 0.38).normalize();
      this.skyUniforms.uSunCol.value.setHex(dusk > 0.16 ? 0xffb357 : 0xfff3cf);
      this.skyUniforms.uTime.value = this.animT;

      this.scene.fog.color.copy(this.skyUniforms.uHorizon.value);
      const baseFog = isFog ? 0.0085 : isRain ? 0.0052 : 0.0021;
      this.scene.fog.density = baseFog * (360 / Math.max(180, this.save.settings.viewDistance));
      this.scene.background = this.skyUniforms.uHorizon.value;

      this.sunLight.position.set(this.px + sunX * 72, Math.max(18, sunY * 95), this.pz + 42);
      this.sunLight.target.position.set(this.px, 0, this.pz);
      this.sunLight.intensity = (isCloudy ? 0.62 : 1.42) * (0.34 + daylight * 0.78);
      this.sunLight.color.setHex(dusk > 0.16 && !isCloudy ? 0xffb96b : isCloudy ? 0xc0ced8 : 0xfff4d6);
      this.hemiLight.intensity = 0.36 + daylight * (isCloudy ? 0.44 : 0.52);
      this.hemiLight.color.setHex(dusk > 0.22 && !isCloudy ? 0xfad3a5 : 0xaad4f5);

      this.world.waterUniforms.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
      this.world.waterUniforms.uSkyColor.value.copy(this.skyUniforms.uHorizon.value);

      // Wet reflective asphalt when raining!
      this.world.asphaltMat.roughness = isRain ? 0.24 : 0.86;
      this.world.asphaltMat.metalness = isRain ? 0.32 : 0.06;

      // Street lamps turn on smoothly around golden sunset & night
      const lampsOn = daylight < 0.44 || t >= 17.25 || t <= 5.75;
      for (const bm of this.world.streetLampBulbs) {
        bm.emissive.setHex(lampsOn ? 0xffc66b : 0x000000);
        bm.emissiveIntensity = lampsOn ? 1.55 : 0;
      }
      for (const pl of this.world.streetLampLights) {
        pl.intensity = lampsOn ? 1.45 : 0;
      }
      if (this.inVehicle && lampsOn && !this.headlightsOn) {
        this.headlightsOn = true;
        this.vehicleRigs.get(this.save.vehicles.active)?.setLights(true);
      }
    }

    // Rain particle update
    if (this.rainPoints) {
      this.rainPoints.visible = isRain;
      if (isRain) {
        this.rainPoints.position.set(this.px, this.py, this.pz);
        const arr = this.rainPoints.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] -= dt * 28;
          if (arr[i + 1] < -2) arr[i + 1] = 32;
        }
        this.rainPoints.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  private stepSimulation(dt: number): void {
    // Advance world clock (1 real second ≈ 0.45 game minutes)
    this.save.world.timeOfDay += dt * 0.008;
    if (this.save.world.timeOfDay >= 24) {
      this.save.world.timeOfDay -= 24;
      this.save.world.day += 1;
      this.cb.onToast(`Hari ke-${this.save.world.day} di Pulau Arunika!`);
    }
    this.save.stats.playSeconds += dt;

    // Gentle dynamic weather shifts
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 85 + Math.random() * 65;
      const pool: WeatherType[] = ['cerah', 'cerah', 'mendung', 'hujan', 'kabut'];
      this.save.world.weather = pool[Math.floor(Math.random() * pool.length)];
      this.cb.onToast(`Cuaca berubah: ${this.save.world.weather.toUpperCase()}`);
    }

    // Autosave every 3 minutes (180 seconds)
    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 180) {
      this.autosaveTimer = 0;
      this.syncSaveFromTransform();
      this.cb.onAutosaveTick();
    }

    // Input axes
    let moveF = -this.joyY;
    let moveR = this.joyX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchGas) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;
    moveF = clamp(moveF, -1, 1);
    moveR = clamp(moveR, -1, 1);
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && this.save.player.energy > 6;

    if (this.inVehicle) {
      const vt = this.save.vehicles.active;
      const rig = this.vehicleRigs.get(vt);
      if (rig) {
        const spec = rig.spec;
        const fuel = this.save.vehicles.fuel[vt] ?? spec.fuelCap;
        const hasFuel = fuel > 0.2;
        if (hasFuel && Math.abs(moveF) > 0.05) {
          this.vehicleSpeed += moveF * (moveF > 0 ? spec.accel : spec.brake) * dt;
          this.save.vehicles.fuel[vt] = Math.max(0, fuel - dt * spec.fuelRate * (0.4 + Math.abs(this.vehicleSpeed) / spec.maxSpeed));
        } else {
          this.vehicleSpeed *= Math.exp(-3.4 * dt);
        }
        this.vehicleSpeed = clamp(this.vehicleSpeed, -spec.maxSpeed * 0.4, spec.maxSpeed);

        this.steerSmooth = lerp(this.steerSmooth, moveR, 1 - Math.exp(-10 * dt));
        this.vehAccelSmooth = lerp(this.vehAccelSmooth, moveF, 1 - Math.exp(-8 * dt));

        const steerDir = this.vehicleSpeed >= -0.2 ? 1 : -1;
        if (Math.abs(this.vehicleSpeed) > 0.25 && Math.abs(moveR) > 0.05) {
          this.yaw -= moveR * spec.turnRate * steerDir * dt * clamp(Math.abs(this.vehicleSpeed) / 7, 0.35, 1.0);
        }

        const nx = rig.group.position.x + Math.sin(this.yaw) * this.vehicleSpeed * dt;
        const nz = rig.group.position.z + Math.cos(this.yaw) * this.vehicleSpeed * dt;
        const canMove = spec.category === 'laut'
          ? getGroundHeight(nx, nz) < WATER_LEVEL + 0.15
          : getGroundHeight(nx, nz) >= WATER_LEVEL - 0.1;

        if (canMove) {
          const res = spec.category === 'laut' ? { x: nx, z: nz } : this.resolveCollision(nx, nz, spec.width * 0.55);
          if (Math.hypot(res.x - nx, res.z - nz) > 0.08 && Math.abs(this.vehicleSpeed) > 6) {
            this.save.vehicles.damage[vt] = clamp((this.save.vehicles.damage[vt] || 0) + 2.5, 0, 100);
            this.vehicleSpeed *= 0.3;
          }
          rig.group.position.x = res.x;
          rig.group.position.z = res.z;
          this.save.stats.distanceDriven += Math.abs(this.vehicleSpeed) * dt;
        } else {
          this.vehicleSpeed *= -0.25;
        }
        rig.group.position.y = spec.category === 'laut' ? WATER_LEVEL + 0.05 : getGroundHeight(rig.group.position.x, rig.group.position.z);
        rig.group.rotation.y = this.yaw;

        // Visible front-wheel & handlebar steering
        for (const sp of rig.steerPivots) sp.rotation.y = -this.steerSmooth * 0.44;
        if (rig.handlebarPivot) rig.handlebarPivot.rotation.y = -this.steerSmooth * 0.38;

        // Suspension bounce + authentic motorcycle corner lean / car accel pitch & roll
        const speedNorm = clamp(Math.abs(this.vehicleSpeed) / Math.max(1, spec.maxSpeed), 0, 1);
        const bounce = spec.category === 'laut'
          ? Math.sin(this.animT * 2.2) * 0.045
          : Math.sin(this.animT * (14 + speedNorm * 8)) * 0.014 * speedNorm;
        rig.bodyGroup.position.y = bounce;
        if (spec.category === 'motor') {
          rig.bodyGroup.rotation.z = this.steerSmooth * speedNorm * 0.28;
          rig.bodyGroup.rotation.x = -this.vehAccelSmooth * 0.04;
        } else {
          rig.bodyGroup.rotation.z = -this.steerSmooth * speedNorm * 0.055;
          rig.bodyGroup.rotation.x = -this.vehAccelSmooth * 0.032;
        }

        // Spin wheels
        for (const w of rig.wheels) {
          w.rotation.x += this.vehicleSpeed * dt * 2.1;
        }

        // Animate mounted Raka visibly on the seat/cabin (hidden only in first-person)!
        this.raka.group.visible = this.cameraMode !== 'first';
        this.raka.animate(this.animT, Math.abs(this.vehicleSpeed), false, true, true, false, false, rig.riderPose, this.steerSmooth);

        this.px = rig.group.position.x;
        this.py = rig.group.position.y;
        this.pz = rig.group.position.z;

        // Gentle shortest-angle auto-follow ONLY when player isn't actively orbiting camera!
        this.camOrbitIdle += dt;
        if (this.activeCamPointerId === null && this.camOrbitIdle > 2.0 && Math.abs(this.vehicleSpeed) > 1.2) {
          const desired = this.yaw + Math.PI;
          const diff = wrapAngleDiff(this.camYaw, desired);
          this.camYaw += diff * (1 - Math.exp(-3.2 * dt));
        }
      }
      tickNeeds(this.save.player, dt, false);
    } else {
      // On-foot movement relative to camera yaw
      const mag = Math.min(1, Math.hypot(moveF, moveR));
      const speed = (sprinting ? 9.8 : 5.4) * (this.save.player.energy < 8 ? 0.65 : 1);
      if (mag > 0.05) {
        this.sitting = false;
        const forwardX = -Math.sin(this.camYaw);
        const forwardZ = -Math.cos(this.camYaw);
        const rightX = Math.cos(this.camYaw);
        const rightZ = -Math.sin(this.camYaw);
        const dx = forwardX * moveF + rightX * moveR;
        const dz = forwardZ * moveF + rightZ * moveR;
        const len = Math.max(0.001, Math.hypot(dx, dz));
        const mx = (dx / len) * speed * mag * dt;
        const mz = (dz / len) * speed * mag * dt;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 12);

        const nx = this.px + mx;
        const nz = this.pz + mz;
        if (!isWater(nx, nz)) {
          const res = this.resolveCollision(nx, nz, 0.42);
          this.save.stats.distanceWalked += Math.hypot(res.x - this.px, res.z - this.pz);
          this.px = res.x;
          this.pz = res.z;
        }
        this.stepAccum += speed * mag * dt;
        if (this.stepAccum > (sprinting ? 2.4 : 2.1)) {
          this.stepAccum = 0;
          this.audio.playStep(sprinting);
        }
      }
      const groundY = this.activeInterior ? this.activeInterior.floorY : getGroundHeight(this.px, this.pz);
      this.vy -= 18.5 * dt;
      this.py += this.vy * dt;
      if (this.py <= groundY) {
        this.py = groundY;
        this.vy = 0;
        this.grounded = true;
      }
      this.raka.group.position.set(this.px, this.py, this.pz);
      this.raka.group.rotation.y = this.yaw;
      this.raka.animate(this.animT, mag * speed, sprinting, this.grounded, false, this.sitting, !!this.save.player.carrying);
      tickNeeds(this.save.player, dt, sprinting && mag > 0.1);
    }

    // Check interior roof auto-hide / transparency!
    this.activeInterior = null;
    for (const intr of this.world.interiors) {
      const b = intr.bounds;
      const inside = this.px >= b.minX && this.px <= b.maxX && this.pz >= b.minZ && this.pz <= b.maxZ && !this.inVehicle;
      intr.roofGroup.visible = !inside;
      if (inside) this.activeInterior = intr;
    }

    // Interactive football physics at Lapangan Bola Arunika
    if (this.world.footballMesh) {
      const fb = this.world.footballMesh;
      const d = Math.hypot(fb.position.x - this.px, fb.position.z - this.pz);
      if (d < 1.35) {
        const kx = fb.position.x - this.px;
        const kz = fb.position.z - this.pz;
        const kl = Math.max(0.01, Math.hypot(kx, kz));
        this.world.footballVel.x = (kx / kl) * 11;
        this.world.footballVel.z = (kz / kl) * 11;
        this.world.footballVel.y = 3.2;
        this.audio.playBeep(140, 0.08, 'sine', 0.15);
      }
      fb.position.x += this.world.footballVel.x * dt;
      fb.position.z += this.world.footballVel.z * dt;
      fb.position.y += this.world.footballVel.y * dt;
      const fy = getGroundHeight(fb.position.x, fb.position.z) + 0.32;
      if (fb.position.y <= fy) {
        fb.position.y = fy;
        this.world.footballVel.y = -this.world.footballVel.y * 0.45;
      } else {
        this.world.footballVel.y -= 14 * dt;
      }
      this.world.footballVel.x *= Math.exp(-2.2 * dt);
      this.world.footballVel.z *= Math.exp(-2.2 * dt);
      // Check goals around lapangan (-48, 38)
      const lx = fb.position.x + 48;
      const lz = fb.position.z - 38;
      if (Math.abs(lx) > 12.2 && Math.abs(lx) < 14.5 && Math.abs(lz) < 2.4) {
        fb.position.set(-48, getGroundHeight(-48, 38) + 0.4, 38);
        this.world.footballVel.x = 0; this.world.footballVel.z = 0; this.world.footballVel.y = 0;
        this.save.stats.goalsScored += 1;
        this.save.player.social = clamp(this.save.player.social + 3, 0, 1000);
        this.audio.playCash();
        this.cb.onGoalScored();
      }
    }

    // Proximity checks
    this.nearestLandmark = null;
    let bestLD = 9.5;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(lm.x - this.px, lm.z - this.pz);
      if (d < bestLD) { bestLD = d; this.nearestLandmark = lm; }
    }
    this.nearestVehicle = null;
    if (!this.inVehicle) {
      let bestVD = 5.0;
      this.vehicleRigs.forEach((rig, vt) => {
        const d = Math.hypot(rig.group.position.x - this.px, rig.group.position.z - this.pz);
        if (d < bestVD) { bestVD = d; this.nearestVehicle = vt; }
      });
    }
    this.nearestNpc = null;
    let bestND = 3.6;
    for (const npc of this.npcs) {
      const d = Math.hypot(npc.x - this.px, npc.z - this.pz);
      if (d < bestND) { bestND = d; this.nearestNpc = npc; }
    }

    // GPS check
    if (this.gpsTarget) {
      const gd = Math.hypot(this.gpsTarget.x - this.px, this.gpsTarget.z - this.pz);
      if (gd < 10) {
        this.cb.onGpsArrived();
      }
    }

    this.audio.update(dt, this.inVehicle, this.vehicleSpeed, this.save.vehicles.active, this.save.world.weather === 'hujan', false);
  }

  private updateAmbientWorld(dt: number): void {
    // Ocean waves & drifting clouds
    this.world.waterUniforms.uTime.value += dt;
    this.world.cloudsGroup.rotation.y += dt * 0.008;

    // Gentle tree wind sway (subset for perf)
    for (let i = 0; i < this.world.windTrees.length; i += 3) {
      const tr = this.world.windTrees[i];
      tr.rotation.z = Math.sin(this.animT * 1.1 + i * 0.7) * 0.018;
    }

    // Commuter train passing Stasiun Arunika
    if (this.world.trainMesh) {
      this.world.trainMesh.position.x = Math.sin(this.animT * 0.14) * 32;
    }

    // Factory smoke puffs rising
    for (const p of this.world.smokeParticles) {
      const cyc = (this.animT * 0.6 + p.userData.phase) % 6;
      p.position.set(p.userData.baseX + cyc * 0.6, p.userData.baseY + cyc * 1.8, p.userData.baseZ);
      p.scale.setScalar(0.8 + cyc * 0.35);
      p.material.opacity = Math.max(0, 0.45 - cyc * 0.075);
    }

    // Traffic lights cycle
    const phase = Math.floor(this.animT * 0.2) % 3;
    for (const tl of this.world.trafficLightHeads) {
      tl.r.material.color.setHex(phase === 0 ? 0xef4444 : 0x3f1212);
      tl.y.material.color.setHex(phase === 1 ? 0xfacc15 : 0x4b3b06);
      tl.g.material.color.setHex(phase === 2 ? 0x22c55e : 0x052e16);
    }

    // NPC Traffic AI (Indonesian LEFT-HAND lane + red-light yield)
    const isRedLight = Math.floor(this.animT * 0.2) % 3 === 0;
    for (const tr of this.traffic) {
      const a = tr.path[tr.segIdx];
      const b = tr.path[(tr.segIdx + 1) % tr.path.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.max(1, Math.hypot(dx, dz));
      const fx = dx / len;
      const fz = dz / len;
      // Left-hand normal in Y-up coordinates (Indonesia drives on the LEFT!)
      const lx = fz;
      const lz = -fx;
      const laneOffset = 2.05;
      const curX = lerp(a.x, b.x, tr.t) + lx * laneOffset;
      const curZ = lerp(a.z, b.z, tr.t) + lz * laneOffset;
      const distPlayer = Math.hypot(curX - this.px, curZ - this.pz);
      const redYield = isRedLight && Math.hypot(curX, curZ) < 16 && Math.hypot(curX, curZ) > 9;
      let blockedAhead = false;
      for (const other of this.traffic) {
        if (other === tr) continue;
        const ox = other.rig.group.position.x - curX;
        const oz = other.rig.group.position.z - curZ;
        const dist = Math.hypot(ox, oz);
        if (dist < 10.5 && dist > 0.01) {
          const fwdDot = (ox * fx + oz * fz) / dist;
          if (fwdDot > 0.65) { blockedAhead = true; break; }
        }
      }
      const effSpeed = (distPlayer < 6.5 || redYield || blockedAhead) ? 0 : tr.speed;

      tr.t += (effSpeed / len) * dt;
      if (tr.t >= 1) {
        tr.t = 0;
        tr.segIdx = (tr.segIdx + 1) % tr.path.length;
      }
      const x = lerp(a.x, b.x, tr.t) + lx * laneOffset;
      const z = lerp(a.z, b.z, tr.t) + lz * laneOffset;
      const yaw = Math.atan2(dx, dz);
      tr.rig.group.position.set(x, getGroundHeight(x, z), z);
      tr.rig.group.rotation.y = yaw;
      for (const w of tr.rig.wheels) w.rotation.x += effSpeed * dt * 1.8;
      if (tr.rider) tr.rider.animate(this.animT, effSpeed, false, true, true, false, false, 'motor', 0);
      tr.rig.setLights(this.save.world.timeOfDay < 6.5 || this.save.world.timeOfDay > 17.15);
    }

    // NPC daily walking routines (stay off asphalt road centers!)
    for (const npc of this.npcs) {
      const d = Math.hypot(npc.targetX - npc.x, npc.targetZ - npc.z);
      if (d < 0.6) {
        npc.wait -= dt;
        npc.rig.animate(this.animT, 0, false, true, false, false, false);
        if (npc.wait <= 0) {
          npc.wait = 2 + Math.random() * 4;
          for (let tries = 0; tries < 5; tries++) {
            const tx = npc.homeX + (Math.random() - 0.5) * 11;
            const tz = npc.homeZ + (Math.random() - 0.5) * 11;
            if (!isOnRoad(tx, tz, 0.8)) {
              npc.targetX = tx;
              npc.targetZ = tz;
              break;
            }
          }
        }
      } else {
        const dx = npc.targetX - npc.x;
        const dz = npc.targetZ - npc.z;
        npc.x += (dx / d) * npc.speed * dt;
        npc.z += (dz / d) * npc.speed * dt;
        npc.yaw = Math.atan2(dx, dz);
        npc.rig.group.position.set(npc.x, getGroundHeight(npc.x, npc.z), npc.z);
        npc.rig.group.rotation.y = npc.yaw;
        npc.rig.animate(this.animT, npc.speed, false, true, false, false, false);
      }
    }

    // GPS beacon pulse bobbing
    if (this.gpsTarget && this.world.markerMesh.visible) {
      const gy = getGroundHeight(this.gpsTarget.x, this.gpsTarget.z);
      this.world.markerMesh.position.set(this.gpsTarget.x, gy + 5.2 + Math.sin(this.animT * 3.5) * 0.7, this.gpsTarget.z);
      this.world.markerMesh.rotation.y += dt * 1.6;
      this.world.markerRing.position.set(this.gpsTarget.x, gy + 0.25, this.gpsTarget.z);
    }
  }

  /** Pull camera inward using a 5-point frustum sweep so near-plane corners never clip inside walls. */
  private clipCameraToColliders(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number): { x: number; y: number; z: number } {
    if (this.activeInterior) return { x: tx, y: ty, z: tz };
    const dx = tx - ox;
    const dz = tz - oz;
    const horiz = Math.max(0.001, Math.hypot(dx, dz));
    const rx = -dz / horiz;
    const rz = dx / horiz;
    const probes: [number, number, number][] = [
      [0, 0, 0],
      [rx * 0.68, 0, rz * 0.68],
      [-rx * 0.68, 0, -rz * 0.68],
      [0, 0.38, 0],
      [0, -0.38, 0],
    ];
    let bestT = 1.0;
    const steps = 20;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const bx = lerp(ox, tx, t);
      const by = lerp(oy, ty, t);
      const bz = lerp(oz, tz, t);
      let hit = false;
      for (let p = 0; p < probes.length && !hit; p++) {
        const px = bx + probes[p][0];
        const py = by + probes[p][1];
        const pz = bz + probes[p][2];
        for (let i = 0; i < this.world.colliders.length; i++) {
          const c = this.world.colliders[i];
          if (py < c.maxY + 0.35 && px > c.minX - 0.28 && px < c.maxX + 0.28 && pz > c.minZ - 0.28 && pz < c.maxZ + 0.28) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        bestT = Math.max(0.18, (s - 1.35) / steps);
        break;
      }
    }
    return {
      x: lerp(ox, tx, bestT),
      y: lerp(oy, ty, bestT),
      z: lerp(oz, tz, bestT),
    };
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'menu') {
      const a = this.animT * 0.14;
      this.camera.position.set(-14 + Math.sin(a) * 34, 14 + Math.sin(a * 0.6) * 2.2, -10 + Math.cos(a) * 34);
      this.camera.lookAt(-6, 3.2, -8);
      this.skyMesh.position.copy(this.camera.position);
      return;
    }

    if (this.cameraMode === 'first') {
      // Never show Raka's own head/helmet in first-person
      this.raka.group.visible = false;
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const eyeY = this.inVehicle ? (this.save.vehicles.active === 'bus' ? 2.45 : this.save.vehicles.active === 'truk' ? 2.15 : 1.55) : 1.66;
      this._camTarget.set(this.px, this.py + eyeY, this.pz);
      this._camLook.set(this.px + fx * 16, this.py + eyeY - Math.sin(this.camPitch) * 14, this.pz + fz * 16);
      this.camera.position.copy(this._camTarget);
      this.camera.lookAt(this._camLook);
    } else {
      this.raka.group.visible = true;
      const baseDist = this.activeInterior ? 5.6 : this.inVehicle ? (VEHICLES[this.save.vehicles.active].category === 'motor' ? 6.2 : VEHICLES[this.save.vehicles.active].length * 1.9 + 1.8) : 6.4;
      const dist = baseDist * this.camDistScale;
      const elev = this.activeInterior ? 4.8 : this.inVehicle ? (VEHICLES[this.save.vehicles.active].category === 'motor' ? 2.4 : 3.2) : 2.15;
      const ox = Math.sin(this.camYaw) * dist * Math.cos(this.camPitch * 0.72);
      const oz = Math.cos(this.camYaw) * dist * Math.cos(this.camPitch * 0.72);
      const oy = elev + Math.sin(this.camPitch) * dist * 0.7;

      const lookY = this.py + (this.inVehicle ? 1.35 : 1.48);
      const desiredX = this.px + ox;
      const desiredZ = this.pz + oz;
      const desiredY = Math.max(getGroundHeight(desiredX, desiredZ) + 0.85, this.py + oy);
      const clipped = this.clipCameraToColliders(this.px, lookY, this.pz, desiredX, desiredY, desiredZ);

      this._camTarget.set(clipped.x, clipped.y, clipped.z);
      const k = 1 - Math.exp(-(this.inVehicle ? 12 : 9.5) * dt);
      this.camera.position.lerp(this._camTarget, k);
      this._camLook.set(this.px, lookY, this.pz);
      this.camera.lookAt(this._camLook);
    }
    this.skyMesh.position.copy(this.camera.position);
  }

  private emitHud(): void {
    const vt = this.save.vehicles.active;
    const spec = VEHICLES[vt];
    const fuel = this.save.vehicles.fuel[vt] ?? spec.fuelCap;
    this.cb.onHudUpdate({
      x: this.px,
      z: this.pz,
      yaw: this.yaw,
      speedKmh: Math.round(Math.abs(this.vehicleSpeed) * 3.6),
      inVehicle: this.inVehicle,
      vehicleType: vt,
      fuelPct: Math.round((fuel / spec.fuelCap) * 100),
      damagePct: Math.round(this.save.vehicles.damage[vt] || 0),
      insideBuilding: this.activeInterior?.name || null,
      districtName: getDistrictAt(this.px, this.pz).name,
      landmarkPrompt: this.nearestLandmark,
      vehiclePrompt: this.nearestVehicle,
      npcPrompt: this.nearestNpc ? `${this.nearestNpc.name}` : null,
      gpsDistance: this.gpsTarget ? Math.round(Math.hypot(this.gpsTarget.x - this.px, this.gpsTarget.z - this.pz) * 2) : null,
      gpsName: this.gpsTarget?.name || null,
      clock: this.save.world.timeOfDay,
      day: this.save.world.day,
      weather: this.save.world.weather,
      hunger: Math.round(this.save.player.hunger),
      thirst: Math.round(this.save.player.thirst),
      energy: Math.round(this.save.player.energy),
      money: this.save.player.money,
      carrying: this.save.player.carrying,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 6);
        else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 85);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = window.setTimeout(cb, 95);
    }
  }

  private tick = (): void => {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.isSoftwareGl && this.fpsLimit === 30) {
      this.fpsAccum += rawDt;
      if (this.fpsAccum < 0.031) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
      this.fpsAccum = 0;
    }

    if (this.mode === 'playing') {
      this.animT += rawDt;
      this.stepSimulation(rawDt);
      this.updateAmbientWorld(rawDt);
      this.updateAtmosphere(rawDt);
      this.hudTimer += rawDt;
      if (this.hudTimer >= 0.14) {
        this.hudTimer = 0;
        this.emitHud();
      }
    } else if (this.mode === 'menu') {
      this.animT += rawDt;
      this.updateAmbientWorld(rawDt);
      this.updateAtmosphere(rawDt);
    } else {
      // Paused: freeze simulation, time, NPCs, traffic & silence engine audio!
      this.audio.update(rawDt, false, 0, this.save.vehicles.active, false, true);
    }

    this.updateCamera(rawDt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.audio.dispose();
    this.tex.dispose();
    this.renderer.dispose();
  }
}
