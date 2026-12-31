import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DataConnection } from 'peerjs';
import {
  ANIMAL_SPECS,
  BUILD_ICONS,
  DIFFICULTY,
  DifficultyId,
  GfxQuality,
  ITEMS,
  MAX_PLAYERS,
  RECIPES,
  TOOL_MAP,
  TOOL_NAMES,
  WX_META,
  WX_ORDER,
  WeatherId,
} from '../survivalData';
import {
  PlayerVitals,
  applyItemEffect,
  bulkStashDeposit,
  bulkStashWithdraw,
  canAfford,
  formatClock,
  stepVitals,
} from '../survivalLogic';
import {
  LANDMARKS,
  Vec2,
  ZoneId,
  cl,
  coastZ,
  getBaseHeight,
  getExpHeight,
  getTerrainHeight,
  isDeepOceanSwim,
  isFreshRiver,
  isInOcean,
  lerp,
  pushOutBox,
  pushOutCircle,
  riverW,
  riverX,
  smoothstep,
} from '../terrainMath';
import { SurvivalAudio } from './audio';
import {
  BeastEntity,
  HumanRig,
  box,
  buildAnimalModel,
  buildPlaneModel,
  buildToolModel,
  cone,
  createHeldTools,
  cyl,
  joint,
  makeHuman,
  sm,
} from './models';
import { NetRoomInfo, SurvivalNet } from './net';
import { SkyAtmosphere } from './sky';
import { MaterialSet, createMaterials } from './textures';
import { BuiltWorld, CrateEntity, WorldObj, buildWorld } from './world';

const PI = Math.PI;
const R = (a = 1, b = 0) => b + Math.random() * (a - b);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export type AppScreen = 'title' | 'cutscene' | 'playing' | 'paused' | 'dead';

export interface GameSettings {
  diff: DifficultyId;
  sens: number;
  scale: number;
  sfx: number;
  amb: number;
  gfx: GfxQuality;
}

export interface CompassMarker {
  id: string;
  leftPct: number;
  label: string;
  dist?: number;
}

export interface HudSnapshot {
  screen: AppScreen;
  zone: ZoneId;
  day: number;
  clockText: string;
  weatherLabel: string;
  weatherId: WeatherId;
  hp: number;
  food: number;
  water: number;
  sta: number;
  temp: number;
  bleed: boolean;
  inf: boolean;
  pois: boolean;
  limp: boolean;
  cold: boolean;
  nearFire: boolean;
  underRoof: boolean;
  swimming: boolean;
  firstPerson: boolean;
  sprinting: boolean;
  actionLabel: string;
  targetLabel: string;
  message: string;
  hotbar: Array<{ item: string | null; count: number; icon: string }>;
  selectedSlot: number;
  placingName: string | null;
  compass: CompassMarker[];
  extractPct: number;
  extractSec: number;
  extractActive: boolean;
  fishingActive: boolean;
  fishingTen: number;
  fishingPg: number;
  hasSave: boolean;
  playerName: string;
  skills: { tebang: number; ramu: number; lari: number };
  inv: Record<string, number>;
  stash: Record<string, number>;
  mpActive: boolean;
  mpSignal: { active: boolean; connected: boolean; label: string };
  mpStatus: string;
  mpRooms: NetRoomInfo[];
  mpHostRoom: { code: string; label: string } | null;
  logs: string[];
  settings: GameSettings;
  deadText: string;
  cutscene: {
    active: boolean;
    fade: number;
    eye: number;
    narr: string;
    skipVisible: boolean;
    blurPx: number;
  };
  overlays: {
    poison: number;
    fever: number;
    blood: number;
    hitFlash: number;
    boltFlash: number;
    smokeHaze: number;
    frost: number;
  };
  isSoftwareGl: boolean;
}

export interface SaveData {
  p: {
    x: number;
    z: number;
    hp: number;
    food: number;
    water: number;
    sta: number;
    temp?: number;
    bleed: number;
    bleedTime: number;
    inf: number;
    pois: number;
    limp: boolean;
  };
  inv: Record<string, number>;
  stash: Record<string, number>;
  hot: Array<string | null>;
  gear: { pack: boolean; armor: boolean; hat: boolean };
  clock: number;
  day: number;
  built: Array<[string, number, number, number, number?]>;
  boatFixed: boolean;
  cargoOpened: boolean;
  diff: DifficultyId;
}

const SAVE_KEY = 'flight407_survival_save';
const SETTINGS_KEY = 'flight407_settings';
const NAME_KEY = 'flight407_name';
const XP_KEY = 'flight407_xp';

const GFX_MAP: Record<GfxQuality, [number, boolean, number]> = {
  LOW: [1, false, 512],
  MED: [1.5, true, 1024],
  HIGH: [2, true, 2048],
};

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

export class Flight407Engine {
  private readonly mount: HTMLElement;
  private readonly onSnapshot: (snap: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly fireL: THREE.PointLight;
  private readonly torchL: THREE.PointLight;
  private readonly muzL: THREE.PointLight;
  private readonly boltL: THREE.PointLight;
  private readonly M: MaterialSet;
  private readonly world: BuiltWorld;
  private readonly sky: SkyAtmosphere;
  private readonly audio = new SurvivalAudio();
  private readonly net: SurvivalNet;

  // Player & Tools
  private readonly heroRig: HumanRig;
  private readonly fppGroup = new THREE.Group();
  private readonly heldTools: Array<[THREE.Group, THREE.Group]>;
  private readonly flameMat = new THREE.MeshBasicMaterial({ color: 0xffa030 });
  private readonly flyingPlane: THREE.Group;

  // Entities & pools
  private readonly beasts: BeastEntity[] = [];
  private readonly riverFish: Array<{
    g: THREE.Group;
    tl: THREE.Group;
    z: number;
    off: number;
    spd: number;
    ph: number;
    depth: number;
  }> = [];
  private readonly bandits: Array<{
    rig: HumanRig;
    hp: number;
    maxHp: number;
    home: THREE.Vector3;
    pat: THREE.Vector3;
    state: 'patrol' | 'chase' | 'cover';
    dir: number;
    phase: number;
    cd: number;
    covT: number;
    covSide: number;
    alive: boolean;
    muz: THREE.Mesh | null;
    mt: number;
  }> = [];
  private readonly drops: Array<{ m: THREE.Mesh; item: string; zone: ZoneId }> = [];
  private readonly falling: Array<{ g: THREE.Group; o: WorldObj; t: number; axis: THREE.Vector3 }> = [];
  private readonly bullets: Array<{ m: THREE.Mesh; v: THREE.Vector3; t: number; isEnemy: boolean; zone: ZoneId }> = [];
  private readonly arrows: Array<{ m: THREE.Mesh; v: THREE.Vector3; t: number; zone: ZoneId }> = [];
  private readonly particles: Array<{ o: THREE.Mesh; v: THREE.Vector3; t: number; max: number; type: string }> = [];
  private readonly ripples: Array<{ m: THREE.Mesh; t: number; life: number; s: number }> = [];
  private readonly pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private readonly pMats: Record<string, THREE.Material>;
  private readonly rippleGeo = new THREE.RingGeometry(0.16, 0.24, 22).rotateX(-PI / 2);

  // Drop meshes cache
  private readonly dropLook: Record<string, [THREE.BufferGeometry, THREE.Material, number]>;

  // Building state
  private readonly shelters: Array<{ x: number; z: number; a: number; t: string; zone: ZoneId }> = [];
  private readonly walls: Array<{ x: number; z: number; y: number; a: number }> = [];
  private readonly floors: Array<{ x: number; z: number; y: number; a: number; g: THREE.Group }> = [];
  private readonly roofs: Array<{
    x: number;
    z: number;
    y: number;
    a: number;
    mat: THREE.MeshStandardMaterial;
    beamMat: THREE.MeshStandardMaterial;
    g: THREE.Group;
  }> = [];
  private readonly doors: Array<{
    x: number;
    z: number;
    y: number;
    a: number;
    pivot: THREE.Group;
    open: boolean;
    ang: number;
  }> = [];
  private readonly fences: Array<{ x: number; z: number; y: number; a: number }> = [];
  private readonly stashes: Array<{ x: number; z: number; a: number }> = [];
  private readonly benches: Array<{ x: number; z: number; a: number }> = [];
  private readonly fires: Array<{
    x: number;
    z: number;
    y: number;
    fl: THREE.Mesh;
    on: boolean;
    wet: number;
    zone: ZoneId;
  }> = [];
  private readonly built: Array<[string, number, number, number, number?]> = [];
  private readonly ghostOkMat = new THREE.MeshBasicMaterial({ color: 0x44ff66, transparent: true, opacity: 0.44, depthWrite: false });
  private readonly ghostBadMat = new THREE.MeshBasicMaterial({ color: 0xff4444, transparent: true, opacity: 0.44, depthWrite: false });
  private place: {
    g: THREE.Group;
    mesh: THREE.Mesh;
    name: string;
    cost: Record<string, number>;
    x: number;
    z: number;
    y: number;
    a: number;
    customY: number | undefined;
    valid: boolean;
  } | null = null;
  private placeRot = 0;

  // Fishing visuals
  private readonly bob = new THREE.Group();
  private readonly fishLineGeo = new THREE.BufferGeometry().setFromPoints([...Array(14)].map(() => V3()));
  private readonly fishLine: THREE.Line;
  private fishing: { x: number; z: number; t: number; ten: number; pg: number; age: number } | null = null;
  private pulling = false;

  // Multiplayer avatars
  private readonly peers: Record<string, { rig: HumanRig; tag: { sp: THREE.Sprite; c: HTMLCanvasElement; tx: THREE.CanvasTexture }; name: string; ph: number; chat: number; zone: ZoneId; down: boolean }> = {};
  private readonly myTag: { sp: THREE.Sprite; c: HTMLCanvasElement; tx: THREE.CanvasTexture };
  private mpSignal = { active: false, connected: false, label: '' };
  private mpStatus = '';
  private mpRooms: NetRoomInfo[] = [];
  private mpHostRoom: { code: string; label: string } | null = null;

  // Gameplay state
  public playerName = 'Survivor';
  public settings: GameSettings;
  private screen: AppScreen = 'title';
  private zone: ZoneId = 'base';
  private boatFixed = false;
  private P = {
    x: -2,
    z: 54,
    y: 0,
    vy: 0,
    face: PI,
  };
  private vitals: PlayerVitals = {
    hp: 100,
    food: 85,
    water: 80,
    sta: 100,
    temp: 36.8,
    bleed: 0,
    bleedTime: 0,
    inf: 0,
    pois: 0,
    limp: false,
  };
  private inv: Record<string, number> = {};
  private stash: Record<string, number> = {};
  private hot: Array<string | null> = Array(6).fill(null);
  private gear = { pack: false, armor: false, hat: false };
  private xp: { tebang: number; ramu: number; lari: number };
  private tool = 0;
  private sel = 0;
  private first = false;
  private yaw = 0.45;
  private pitch = -0.15;
  private swing = 0;
  private hitDone = false;
  private phase = 0;
  private swimPhase = 0;
  private clock = 8;
  private day = 1;
  private run = false;
  private sprintToggle = false;
  private extTimer = 0;
  private down = 0;
  private msgText = '';
  private msgT = 0;
  private deadText = '';
  private logs: Array<{ text: string; t: number }> = [];
  private modalOpen = false;

  // Weather
  private wxState: WeatherId = 'cerah';
  private wxDir = 1;
  private wxTimer = R(135, 85);
  private overcastAmt = 0;
  private rainAmt = 0;
  private windAmt = 0.15;
  private thunderT = R(14, 7);
  private lightningAmt = 0;

  // Cutscene, Sleep & Juice
  private cutT = 0;
  private cutStage = 0;
  private cutAlarmT = 0;
  private cutCrashDone = false;
  private cutBreathT = 0;
  private cutFade = 0;
  private cutEye = 0;
  private cutNarr = '';
  private cutBlurPx = 0;
  private cutMpNames = '';

  private sleepSeq = { active: false, t: 0, wasFirst: false, yaw0: 0, pitch0: 0, sx: 0, sz: 0, sy: 0, sa: 0, slept: false };
  private actAnim: { type: string; t: number; dur: number } = { type: '', t: 0, dur: 0 };
  private shakeT = 0;
  private shakeMag = 0;
  private muzT = 0;
  private hitFlash = 0;
  private smokeHazeT = 0;
  private limpBreathT = 0;
  private infTickT = 0;
  private wasAir = false;
  private maxFallVy = 0;
  private lastCold = false;

  // Input state
  private readonly keys: Record<string, boolean> = {};
  private joy = { x: 0, y: 0 };
  private lookPtr: { id: number | null; x: number; y: number } = { id: null, x: 0, y: 0 };

  // Performance & culling
  private cullX = 1e9;
  private cullZ = 0;
  private swayTick = 0;
  private snapTimer = 0;
  private netSendT = 0;
  private netTimeT = 0;
  private myChatT = 0;
  private frameId = 0;
  private disposed = false;
  private lastMs = performance.now();

  // Zero-GC scratch objects
  private readonly _swayM = new THREE.Matrix4();
  private readonly _swayTmp = new THREE.Matrix4();
  private readonly _swayQ = new THREE.Quaternion();
  private readonly _swayE = new THREE.Euler();
  private readonly _swayS = V3(1, 1, 1);
  private readonly _swayP = V3();
  private readonly _vA = V3();
  private readonly _vB = V3();
  private readonly _vDir = V3();
  private readonly _vHead = V3();
  private readonly _upVec = V3(0, 1, 0);
  private readonly _fwdVec = V3(0, 0, 1);

  constructor(mount: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.mount = mount;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareGl();

    this.settings = {
      diff: 'normal',
      sens: 1,
      scale: 1,
      sfx: 0.8,
      amb: 0.7,
      gfx: this.isSoftwareGl ? 'LOW' : 'MED',
      ...readStore<Partial<GameSettings>>(SETTINGS_KEY, {}),
    };
    this.playerName = readStore<string>(NAME_KEY, 'Survivor').slice(0, 16) || 'Survivor';
    this.xp = { tebang: 0, ramu: 0, lari: 0, ...readStore<Partial<typeof this.xp>>(XP_KEY, {}) };

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.1, 380);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.scene.fog = new THREE.FogExp2(0xbbe0e5, 0.011);
    this.scene.background = new THREE.Color(0xbbe0e5);

    // Mandatory PBR Studio IBL via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool outdoor lighting rig
    this.hemi = new THREE.HemisphereLight(0xcfe9ff, 0x3b4d2b, 0.88);
    this.sun = new THREE.DirectionalLight(0xfff1cc, 2.1);
    this.sun.castShadow = !this.isSoftwareGl;
    Object.assign(this.sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 2, far: 145 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.fireL = new THREE.PointLight(0xff8a2a, 0, 26, 2);
    this.torchL = new THREE.PointLight(0xffa648, 0, 18, 2);
    this.muzL = new THREE.PointLight(0xffd266, 0, 14, 2);
    this.boltL = new THREE.PointLight(0xdcebff, 0, 180, 0.4);
    this.scene.add(this.fireL, this.torchL, this.muzL, this.boltL);

    this.M = createMaterials(this.renderer.capabilities.getMaxAnisotropy(), this.isSoftwareGl);
    this.sky = new SkyAtmosphere(this.scene);
    this.world = buildWorld(this.M);
    this.scene.add(this.world.baseWorld, this.world.expWorld);

    this.pMats = {
      smoke: new THREE.MeshBasicMaterial({ color: 0x242828, transparent: true, opacity: 0.56 }),
      gsmoke: new THREE.MeshBasicMaterial({ color: 0x36ff7d, transparent: true, opacity: 0.65 }),
      fire: new THREE.MeshBasicMaterial({ color: 0xff8822, transparent: true, opacity: 0.92 }),
      spark: new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      sand: new THREE.MeshBasicMaterial({ color: 0xd8c28a }),
      foam: new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.72 }),
      mist: new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.34, depthWrite: false }),
      leaf: sm(0x46962a),
      chip: sm(0xc59a62),
      blood: sm(0xc81e1e),
    };

    const stickGeo = cyl(0.035, 0.05, 0.72, 6);
    const logGeo = cyl(0.12, 0.12, 0.72, 7);
    const ballGeo = new THREE.SphereGeometry(1, 8, 6);
    const redM = sm(0xc0283a);
    const husk2 = sm(0x8a7a30);
    const bagM = sm(0xd8b454);
    this.dropLook = {
      Ranting: [stickGeo, this.M.kayu, 1],
      Kayu: [logGeo, this.M.kayu, 1],
      Bambu: [logGeo, this.M.bambu, 1],
      'Batu Kecil': [this.world.rockGeo, this.M.batu, 0.14],
      Batu: [this.world.rockGeo, this.M.batu, 0.26],
      Daun: [this.world.rockGeo, this.M.daun, 0.18],
      'Daun Herbal': [this.world.rockGeo, sm(0x1f8f34), 0.18],
      'Rimpang Kunyit': [this.world.rockGeo, sm(0xe68419), 0.17],
      Serat: [stickGeo, this.M.rumbia, 0.8],
      Tali: [logGeo, this.M.rumbia, 0.35],
      Bulu: [stickGeo, sm(0xf2efe6), 0.55],
      Kain: [this.world.rockGeo, sm(0xebe5d5), 0.18],
      Logam: [this.world.rockGeo, this.M.metal, 0.2],
      'Komponen Senjata': [this.world.rockGeo, bagM, 0.2],
      Peluru: [stickGeo, bagM, 0.45],
      Kelapa: [ballGeo, husk2, 0.2],
      Buah: [ballGeo, redM, 0.11],
      'Daging Mentah': [ballGeo, redM, 0.17],
      Kulit: [this.world.rockGeo, sm(0x8a5a30), 0.2],
      'Anak Panah': [stickGeo, this.M.kayu, 1],
      Perban: [this.world.rockGeo, sm(0xf4f0e8), 0.17],
    };

    // Hero character & FPP arm rig
    this.heroRig = makeHuman(this.M, { isPlayer: true });
    this.scene.add(this.heroRig.g);
    this.myTag = this.makeNameSprite();
    this.updateNameSprite(this.myTag, this.playerName);
    this.heroRig.g.add(this.myTag.sp);

    this.fppGroup.position.set(0.34, -0.35, -0.58);
    this.camera.add(this.fppGroup);
    box(this.fppGroup, 0.11, 0.11, 0.5, this.M.skin, 0, -0.02, 0.2);
    box(this.fppGroup, 0.14, 0.13, 0.15, this.M.skin, 0, 0, -0.05);
    this.heldTools = createHeldTools(this.M, this.heroRig.arms[0].h, this.fppGroup, this.flameMat);
    this.setTool(0);

    // Flying cutscene airliner
    this.flyingPlane = buildPlaneModel(this.M);
    this.flyingPlane.visible = false;
    this.scene.add(this.flyingPlane);

    // Fishing bobber & line
    const comb = sm(0xd01818);
    const ivory = sm(0xeee6cc);
    this.bob.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6, 0, 7, 0, PI / 2), comb));
    this.bob.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6, 0, 7, PI / 2, PI / 2), ivory));
    this.fishLine = new THREE.Line(this.fishLineGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
    this.fishLine.frustumCulled = false;
    this.bob.visible = this.fishLine.visible = false;
    this.scene.add(this.bob, this.fishLine);

    // Wildlife & River Fish
    for (const k in ANIMAL_SPECS) {
      for (let i = 0; i < ANIMAL_SPECS[k].n; i++) {
        const b = buildAnimalModel(k, this.M);
        this.world.baseWorld.add(b.g);
        this.spawnBeast(b);
        this.beasts.push(b);
      }
    }
    this.initRiverFish();
    this.scatter(1.6);
    (['Ranting', 'Batu Kecil', 'Kelapa'] as const).forEach((k, i) =>
      this.dropItem(k, { x: 2, z: 50 }, i === 2 ? 2 : 4, 4.5),
    );

    // P2P Multiplayer wrapper
    this.net = new SurvivalNet({
      onStatus: (msg) => {
        this.mpStatus = msg;
        if (this.screen === 'playing') this.addLog(msg);
        this.emitSnapshot();
      },
      onRoomsUpdated: (rooms) => {
        this.mpRooms = rooms;
        this.emitSnapshot();
      },
      onHostCreated: (info) => {
        this.mpHostRoom = info;
        this.emitSnapshot();
      },
      onData: (m, c) => this.handleNetData(m, c),
      onPeerClose: (c) => {
        const pid = (c as DataConnection & { pid?: string }).pid;
        if (this.net.guest && this.screen === 'playing') {
          this.addLog('Host P2P terputus');
          Object.keys(this.peers).forEach((id) => this.removeAvatar(id));
        } else if (pid) {
          this.removeAvatar(pid);
          this.net.send({ t: 'bye', id: pid, nm: '' });
        }
      },
      onSignalUpdate: (sig) => {
        this.mpSignal = sig;
        this.emitSnapshot();
      },
      getInitPayload: () => ({
        t: 'init',
        diff: this.settings.diff,
        clock: this.clock,
        day: this.day,
        built: this.built,
        boat: this.boatFixed,
        cut: this.world.objs.map((o, i) => (o.hp <= 0 ? i : -1)).filter((i) => i >= 0),
      }),
      getPlayerPayload: () => ({
        t: 'p',
        id: this.net.id,
        nm: this.playerName,
        x: this.P.x,
        y: this.P.y,
        z: this.P.z,
        f: this.P.face,
        tl: this.tool,
        dn: this.down > 0,
        z_: this.zone,
      }),
      getRoomMeta: () => ({
        code: this.net.code,
        slot: this.net.slot,
        title: this.net.title,
        diff: this.settings.diff,
        cnt: this.net.count(),
        max: MAX_PLAYERS,
        pub: this.net.pub,
      }),
    });

    this.applySettings();
    this.updateGearVisuals();
    this.bindEvents();

    document.body.dataset.state = 'title';

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.emitSnapshot();
    this.lastMs = performance.now();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  // ---------- PUBLIC ACTIONS FOR REACT UI ----------
  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.clearInputs();
    }
  }

  public setPlayerName(name: string): void {
    this.playerName = name.trim().slice(0, 16) || 'Survivor';
    writeStore(NAME_KEY, this.playerName);
    this.updateNameSprite(this.myTag, this.playerName);
    this.emitSnapshot();
  }

  public updateSettings(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.applySettings();
    this.emitSnapshot();
  }

  public cycleGfx(): void {
    const next: Record<GfxQuality, GfxQuality> = { LOW: 'MED', MED: 'HIGH', HIGH: 'LOW' };
    this.updateSettings({ gfx: next[this.settings.gfx] });
  }

  public startNewSolo(diff?: DifficultyId): void {
    if (diff) this.settings.diff = diff;
    this.audio.init();
    this.net.close();
    this.startCutscene();
  }

  public startDirectPlay(): void {
    this.audio.init();
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.world.crashSiteGroup.visible = true;
    this.flyingPlane.visible = false;
    this.P.x = -2;
    this.P.z = 51;
    this.P.y = getBaseHeight(-2, 51);
    this.yaw = 0.62;
    this.pitch = -0.04;
    this.P.face = this.yaw + PI;
    this.first = false;
    this.heroRig.g.visible = true;
    this.myTag.sp.visible = false;
    this.heroRig.g.position.set(this.P.x, this.P.y, this.P.z);
    this.heroRig.g.rotation.y = this.P.face;
    this.fppGroup.visible = false;
    this.snapCameraBehindPlayer();
    this.say('Selamat datang di Flight 407! Cek Kargo Pesawat di depanmu.');
    this.emitSnapshot();
  }

  private snapCameraBehindPlayer(): void {
    const headY = this.P.y + 1.72;
    this._vHead.set(this.P.x, headY, this.P.z);
    this._vDir.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    if (this.first) {
      this.camera.position.copy(this._vHead);
    } else {
      this.camera.position.copy(this._vHead).addScaledVector(this._vDir, -4.8);
      this.camera.position.y = Math.max(
        this.camera.position.y,
        getTerrainHeight(this.camera.position.x, this.camera.position.z, this.zone) + 0.6,
        0.2,
      );
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  public continueSave(): boolean {
    const data = readStore<SaveData | null>(SAVE_KEY, null);
    if (!data) return false;
    this.audio.init();
    this.net.close();
    this.loadSave(data);
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.world.crashSiteGroup.visible = true;
    this.flyingPlane.visible = false;
    this.heroRig.g.position.set(this.P.x, this.P.y, this.P.z);
    this.heroRig.g.rotation.y = this.P.face;
    this.snapCameraBehindPlayer();
    this.say('Save berhasil dimuat.');
    this.emitSnapshot();
    return true;
  }

  public skipCutscene(): void {
    if (this.screen === 'cutscene') this.endCutscene();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    if (this.place) {
      this.endPlace();
      this.emitSnapshot();
      return;
    }
    this.screen = 'paused';
    document.body.dataset.state = 'paused';
    this.audio.silenceAmbience();
    this.clearInputs();
    this.emitSnapshot();
  }

  public resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.emitSnapshot();
  }

  public saveGame(): void {
    if (this.net.guest) return;
    const data: SaveData = {
      p: {
        x: this.P.x,
        z: this.P.z,
        hp: this.vitals.hp,
        food: this.vitals.food,
        water: this.vitals.water,
        sta: this.vitals.sta,
        temp: this.vitals.temp,
        bleed: this.vitals.bleed,
        bleedTime: this.vitals.bleedTime,
        inf: this.vitals.inf,
        pois: this.vitals.pois,
        limp: this.vitals.limp,
      },
      inv: { ...this.inv },
      stash: { ...this.stash },
      hot: [...this.hot],
      gear: { ...this.gear },
      clock: this.clock,
      day: this.day,
      built: [...this.built],
      boatFixed: this.boatFixed,
      cargoOpened: this.world.cargoCrates[0]?.opened || false,
      diff: this.settings.diff,
    };
    writeStore(SAVE_KEY, data);
    writeStore(XP_KEY, this.xp);
    this.addLog('Permainan tersimpan!');
    this.emitSnapshot();
  }

  public resetSave(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
    this.toMenu();
  }

  public toMenu(): void {
    this.screen = 'title';
    document.body.dataset.state = 'title';
    this.zone = 'base';
    this.sleepSeq.active = false;
    this.modalOpen = false;
    this.down = 0;
    this.extTimer = 0;
    this.world.baseWorld.visible = true;
    this.world.expWorld.visible = false;
    this.world.crashSiteGroup.visible = true;
    this.flyingPlane.visible = false;
    this.renderer.domElement.style.filter = '';
    this.net.close();
    this.mpHostRoom = null;
    Object.keys(this.peers).forEach((id) => this.removeAvatar(id));
    this.endPlace();

    while (this.world.baseStructs.children.length) {
      this.world.baseStructs.remove(this.world.baseStructs.children[0]);
    }
    this.fires.length = this.shelters.length = this.walls.length = this.floors.length = 0;
    this.roofs.length = this.doors.length = this.fences.length = this.stashes.length = this.benches.length = this.built.length = 0;

    for (let i = this.drops.length; i--; ) {
      this.drops[i].m.parent?.remove(this.drops[i].m);
    }
    this.drops.length = 0;
    for (let i = this.bullets.length; i--; ) {
      this.bullets[i].m.parent?.remove(this.bullets[i].m);
    }
    this.bullets.length = 0;
    for (let i = this.arrows.length; i--; ) {
      this.scene.remove(this.arrows[i].m);
    }
    this.arrows.length = 0;
    for (let i = this.ripples.length; i--; ) {
      this.world.baseWorld.remove(this.ripples[i].m);
    }
    this.ripples.length = 0;

    this.world.objs.forEach((o) => {
      o.hp = this.world.types[o.t].hp;
      delete o.nut;
    });
    this.cullX = 1e9;
    this.world.spawnHerbs();
    this.world.cargoCrates.forEach((c) => {
      c.opened = false;
    });
    this.boatFixed = false;
    this.world.syncBoatVisual(false);
    this.scatter(1.6);
    (['Ranting', 'Batu Kecil', 'Kelapa'] as const).forEach((k, i) =>
      this.dropItem(k, { x: 2, z: 50 }, i === 2 ? 2 : 4, 4.5),
    );
    this.inv = {};
    this.stash = {};
    this.hot.fill(null);
    this.gear = { pack: false, armor: false, hat: false };
    this.updateGearVisuals();
    this.P = { x: -2, z: 54, y: getBaseHeight(-2, 54), vy: 0, face: PI };
    this.vitals = {
      hp: 100,
      food: 85,
      water: 80,
      sta: 100,
      temp: 36.8,
      bleed: 0,
      bleedTime: 0,
      inf: 0,
      pois: 0,
      limp: false,
    };
    this.clock = 8;
    this.day = 1;
    this.wxDir = 1;
    this.setWeather('cerah');
    this.overcastAmt = 0;
    this.rainAmt = 0;
    this.windAmt = 0.15;
    this.lightningAmt = 0;
    this.boltL.intensity = 0;
    this.swing = 0;
    this.fishing = null;
    this.pulling = false;
    this.first = false;
    this.yaw = 0.45;
    this.pitch = -0.15;
    this.beasts.forEach((b) => this.spawnBeast(b));
    this.setTool(0);
    this.audio.silenceAmbience();
    this.logs = [];
    this.msgText = '';
    this.cutFade = 0;
    this.cutEye = 0;
    this.cutNarr = '';
    this.cutBlurPx = 0;
    this.emitSnapshot();
  }

  public setTool(slot: number): void {
    this.sel = cl(slot, 0, 5);
    const k = this.hot[this.sel];
    this.tool = !k ? 0 : TOOL_MAP[k] || 5;
    this.fishing = null;
    this.heldTools.forEach((pair, n) => {
      pair[0].visible = n === this.tool;
      pair[1].visible = n === this.tool;
    });
    this.emitSnapshot();
  }

  public assignHotbar(item: string): void {
    const prev = this.hot.indexOf(item);
    if (prev >= 0) this.hot[prev] = null;
    this.hot[this.sel] = item;
    this.setTool(this.sel);
  }

  public useItem(name: string): void {
    if (!this.inv[name]) return;
    if (name === 'Tas Ransel') {
      this.gear.pack = true;
      this.updateGearVisuals();
      this.saveGame();
      return this.say('Tas Ransel terpasang!');
    }
    if (name === 'Topi Rimba') {
      this.gear.hat = true;
      this.updateGearVisuals();
      this.saveGame();
      return this.say('Topi Rimba terpasang!');
    }
    if (name === 'Rompi Pelindung') {
      this.gear.armor = true;
      this.updateGearVisuals();
      this.saveGame();
      return this.say('Rompi Pelindung terpasang!');
    }
    if (name === 'Botol Bambu') {
      if (!isFreshRiver(this.P.x, this.P.z, this.zone)) {
        return this.say('Isi botol hanya di tepi Sungai Air Tawar.');
      }
      this.triggerActAnim('drink', 0.48);
      this.spawnRipple(this.P.x + Math.sin(this.P.face) * 0.9, this.P.z + Math.cos(this.P.face) * 0.9, 0.55);
      this.addItem(name, -1);
      this.addItem('Air Mentah', 1);
      this.audio.snd(700, 0.4);
      return this.say('Botol terisi air sungai mentah.');
    }
    const def = ITEMS[name];
    if (!def || def.food === undefined) {
      return this.say('Pindahkan ke hotbar untuk dipakai.');
    }
    const res = applyItemEffect(name, this.vitals);
    this.triggerActAnim(res.isMed ? 'bandage' : 'eat', 0.55);
    this.addItem(name, -1);
    if (res.giveBottle) this.addItem('Botol Bambu', 1);
    if (res.poisoned) this.audio.playGurgle();
    this.audio.snd(res.isMed ? 840 : 600, 0.25, 0.5);
    this.say(res.message);
    this.emitSnapshot();
  }

  public craftRecipe(recipeIdx: number): void {
    const rc = RECIPES[recipeIdx];
    if (!rc) return;
    if (!canAfford(this.inv, rc.cost)) return this.say('Bahan kurang!');
    if (rc.category === 'build' || BUILD_ICONS[rc.name]) {
      if (this.zone !== 'base') return this.say('Bangun hanya di Pulau Base!');
      this.startPlace(rc.name, rc.cost);
      this.emitSnapshot();
      return;
    }
    for (const k in rc.cost) this.addItem(k, -rc.cost[k]);
    const amt = rc.amt || 1;
    this.addItem(rc.name, amt);
    this.audio.snd(920, 0.15, 0.55);
    if (rc.name === 'Tas Ransel') this.gear.pack = true;
    if (rc.name === 'Topi Rimba') this.gear.hat = true;
    if (rc.name === 'Rompi Pelindung') this.gear.armor = true;
    this.updateGearVisuals();
    if (TOOL_MAP[rc.name]) {
      const empty = this.hot.indexOf(null);
      if (empty >= 0 && !this.hot.includes(rc.name)) {
        this.hot[empty] = rc.name;
      }
    }
    this.say(`+${amt} ${rc.name} selesai dirakit!`);
    this.emitSnapshot();
  }

  public stashPut(item: string, fullStack: boolean): void {
    if (!this.inv[item]) return;
    const amt = fullStack ? this.inv[item] : 1;
    this.addItem(item, -amt);
    this.stash[item] = (this.stash[item] || 0) + amt;
    this.audio.snd(750, 0.1, 0.3);
    this.saveGame();
  }

  public stashTake(item: string, fullStack: boolean): void {
    if (!this.stash[item]) return;
    const amt = fullStack ? this.stash[item] : 1;
    this.stash[item] -= amt;
    if (this.stash[item] <= 0) delete this.stash[item];
    this.addItem(item, amt);
    this.audio.snd(850, 0.1, 0.3);
    this.saveGame();
  }

  public stashPutAll(): void {
    const res = bulkStashDeposit(this.inv, this.stash, this.hot);
    if (res.moved > 0) {
      this.audio.snd(750, 0.14, 0.38);
      this.saveGame();
      this.say(`Disimpan ${res.moved} item ke Peti Markas${res.kept ? ` (${res.kept} alat hotbar aman)` : ''}.`);
    } else {
      this.say(res.kept ? 'Hanya alat hotbar tersisa di tas.' : 'Tas kosong!');
    }
    this.refreshHotbar();
    this.emitSnapshot();
  }

  public stashTakeAll(): void {
    const moved = bulkStashWithdraw(this.inv, this.stash);
    if (moved > 0) {
      this.audio.snd(850, 0.14, 0.38);
      this.saveGame();
      this.say(`Diambil ${moved} item dari Peti Markas.`);
    } else {
      this.say('Peti Markas kosong!');
    }
    this.refreshHotbar();
    this.emitSnapshot();
  }

  public toggleView(): void {
    if (!this.sleepSeq.active) {
      this.first = !this.first;
      this.emitSnapshot();
    }
  }

  public toggleSprint(): void {
    this.sprintToggle = !this.sprintToggle;
    this.emitSnapshot();
  }

  public jump(): void {
    if (this.screen !== 'playing' || this.sleepSeq.active || this.vitals.hp <= 0) return;
    if ((isInOcean(this.P.x, this.P.z, this.zone) || this.P.y <= this.getWalkHeight(this.P.x, this.P.z) + 0.08) && this.vitals.sta > 10) {
      this.P.vy = 6.2;
      this.vitals.sta -= 10;
    }
  }

  public setJoystick(x: number, y: number): void {
    this.joy.x = x;
    this.joy.y = y;
  }

  public setPulling(val: boolean): void {
    this.pulling = val;
  }

  public rotatePlace(): void {
    if (!this.place) return;
    this.placeRot = (this.placeRot + PI / 2) % (PI * 2);
    this.audio.snd(980, 0.06, 0.22);
  }

  public cancelPlace(): void {
    this.endPlace();
    this.say('Penempatan dibatalkan.');
    this.emitSnapshot();
  }

  public triggerAction(): void {
    this.audio.init();
    if (this.screen !== 'playing' || this.sleepSeq.active || this.down > 0 || this.swing > 0 || this.fishing || this.modalOpen) return;
    const t = this.getTarget();
    this.P.face = this.yaw + PI;
    if (t) t.fn();
    else this.swingIt();
  }

  // Multiplayer actions
  public mpHost(title: string, isPub: boolean, diff: DifficultyId): void {
    this.audio.init();
    this.settings.diff = diff;
    this.net.host(title.trim().slice(0, 20) || `Mabar ${this.playerName}`, isPub);
  }
  public mpJoinCode(code: string): void {
    this.audio.init();
    this.net.joinByCode(code);
  }
  public mpJoinTarget(targetId: string): void {
    this.audio.init();
    this.net.connectToTarget(targetId);
  }
  public mpScan(): void {
    this.net.scanRooms();
  }
  public mpEnterHost(): void {
    this.startCutscene();
  }
  public mpReconnect(): void {
    this.net.reconnect();
  }
  public mpSendChat(msg: string): void {
    const clean = msg.slice(0, 36);
    this.updateNameSprite(this.myTag, this.playerName, clean);
    this.myChatT = 4;
    this.addLog(`[${this.playerName}]: ${clean}`);
    this.net.send({ t: 'chat', id: this.net.id, nm: this.playerName, msg: clean });
  }

  // Modal triggers from engine to React
  public onOpenBag: (() => void) | null = null;
  public onOpenCook: (() => void) | null = null;
  public onOpenStash: (() => void) | null = null;
  public onConfirm: ((text: string, onYes: () => void) => void) | null = null;

  // ---------- INTERNAL HELPERS ----------
  private applySettings(): void {
    const [pr, shadows, mapSz] = GFX_MAP[this.settings.gfx];
    const effPr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, pr);
    this.renderer.setPixelRatio(effPr);
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const cast = !this.isSoftwareGl && shadows;
    this.sun.castShadow = cast;
    if (cast && this.sun.shadow.mapSize.x !== mapSz) {
      this.sun.shadow.mapSize.set(mapSz, mapSz);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.audio.setVolumes(this.settings.sfx, this.settings.amb);
    document.body.style.setProperty('--k', String(this.settings.scale));
    writeStore(SETTINGS_KEY, this.settings);
  }

  private clearInputs(): void {
    for (const k in this.keys) this.keys[k] = false;
    this.joy.x = 0;
    this.joy.y = 0;
    this.lookPtr.id = null;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPtrDown);
    window.addEventListener('pointermove', this.onPtrMove);
    window.addEventListener('pointerup', this.onPtrUp);
    window.addEventListener('pointercancel', this.onPtrUp);
    dom.addEventListener('webglcontextlost', this.onCtxLost);
  }

  private onResize = () => {
    this.applySettings();
  };
  private onBlur = () => this.clearInputs();
  private onVisChange = () => {
    if (document.hidden) this.clearInputs();
  };
  private onCtxLost = (e: Event) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      this.startNewSolo();
      return;
    }
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    if (this.sleepSeq.active) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.modalOpen) return;
      if (this.screen === 'playing') this.pause();
      else if (this.screen === 'paused') this.resume();
      return;
    }
    if (this.screen !== 'playing') return;
    this.keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === 'KeyE') this.triggerAction();
    if (e.code === 'KeyR' && this.place) this.rotatePlace();
    if (e.code === 'KeyV') this.toggleView();
    if (e.code === 'Space') {
      e.preventDefault();
      this.jump();
    }
    if (e.code === 'KeyI' && this.onOpenBag) this.onOpenBag();
    if (/^Digit[1-6]$/.test(e.code)) this.setTool(Number(e.code[5]) - 1);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPtrDown = (e: PointerEvent) => {
    if (this.sleepSeq.active) return;
    this.audio.init();
    if (this.lookPtr.id === null) {
      this.lookPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  };

  private onPtrMove = (e: PointerEvent) => {
    if (this.sleepSeq.active || e.pointerId !== this.lookPtr.id) return;
    this.yaw -= (e.clientX - this.lookPtr.x) * 0.0058 * this.settings.sens;
    this.pitch = cl(this.pitch - (e.clientY - this.lookPtr.y) * 0.0048 * this.settings.sens, -1.2, 0.8);
    this.lookPtr.x = e.clientX;
    this.lookPtr.y = e.clientY;
  };

  private onPtrUp = (e: PointerEvent) => {
    if (e.pointerId === this.lookPtr.id) this.lookPtr.id = null;
  };

  private say(text: string): void {
    this.msgText = text;
    this.msgT = 3.2;
  }

  private addLog(text: string): void {
    this.logs.push({ text, t: 5.0 });
    if (this.logs.length > 5) this.logs.shift();
  }

  private addItem(k: string, n = 1): void {
    this.inv[k] = (this.inv[k] || 0) + n;
    if (this.inv[k] <= 0) delete this.inv[k];
    this.refreshHotbar();
  }

  private refreshHotbar(): void {
    for (let i = 0; i < 6; i++) {
      if (this.hot[i] && !this.inv[this.hot[i]!]) this.hot[i] = null;
    }
    const k = this.hot[this.sel];
    const t = !k ? 0 : TOOL_MAP[k] || 5;
    if (t !== this.tool) {
      this.tool = t;
      this.heldTools.forEach((p, n) => {
        p[0].visible = n === t;
        p[1].visible = n === t;
      });
    }
  }

  private updateGearVisuals(): void {
    if (this.inv['Tas Ransel']) this.gear.pack = true;
    if (this.inv['Rompi Pelindung']) this.gear.armor = true;
    if (this.inv['Topi Rimba']) this.gear.hat = true;
    this.heroRig.backpackMesh.visible = this.gear.pack;
    this.heroRig.armorMesh.visible = this.gear.armor;
    this.heroRig.hatMesh.visible = this.gear.hat;
    this.heroRig.hairMesh.visible = !this.gear.hat;
  }

  private skillLv(k: 'tebang' | 'ramu' | 'lari'): number {
    return Math.min(10, Math.floor(Math.sqrt(this.xp[k] / 10)));
  }

  private gainXp(k: 'tebang' | 'ramu' | 'lari', n: number): void {
    const prev = this.skillLv(k);
    this.xp[k] += n;
    if (this.skillLv(k) > prev) {
      this.addLog(`Keahlian naik: ${k} Lv ${this.skillLv(k)}`);
    }
    if (k !== 'lari' || this.skillLv(k) > prev) writeStore(XP_KEY, this.xp);
  }

  private addShake(mag = 0.08, dur = 0.18): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, dur);
  }

  private triggerActAnim(type: string, dur = 0.5): void {
    this.actAnim = { type, t: dur, dur };
  }

  private nearFire(): boolean {
    return this.fires.some(
      (f) => f.on && f.zone === this.zone && Math.hypot(f.x - this.P.x, f.z - this.P.z) < 4.2,
    );
  }

  private roofed(x: number, z: number): boolean {
    if (this.zone !== 'base') return false;
    if (this.shelters.some((s) => s.t === 'Gubuk Panggung' && Math.hypot(s.x - x, s.z - z) < 2.4)) return true;
    for (const r of this.roofs) {
      const dx = x - r.x;
      const dz = z - r.z;
      const c = Math.cos(r.a);
      const s = Math.sin(r.a);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) < 1.6 && Math.abs(lz) < 1.6) return true;
    }
    return false;
  }

  private floorHeightAt(x: number, z: number): number {
    let top = -1e9;
    for (const f of this.floors) {
      const dx = x - f.x;
      const dz = z - f.z;
      const c = Math.cos(f.a);
      const s = Math.sin(f.a);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) <= 1.28 && Math.abs(lz) <= 1.28) {
        if (f.y + 0.16 > top) top = f.y + 0.16;
      }
    }
    return top;
  }

  private getWalkHeight(x: number, z: number): number {
    const t = getTerrainHeight(x, z, this.zone);
    if (this.zone !== 'base' || !this.floors.length) return t;
    const f = this.floorHeightAt(x, z);
    return f > t ? f : t;
  }

  private resolveCollisions(pos: Vec2, rad = 0.36): boolean {
    let hit = false;
    if (this.zone === 'base') {
      for (const o of this.world.objs) {
        if (o.hp <= 0 || !o.r) continue;
        if (pushOutCircle(pos, o.x, o.z, o.r + rad)) hit = true;
      }
      if (this.world.crashSiteGroup.visible) {
        for (const w of this.world.crashColliders) if (pushOutBox(pos, w, rad)) hit = true;
        for (const c of this.world.crashCircles) if (pushOutCircle(pos, c.x, c.z, c.r + rad)) hit = true;
      }
      for (const w of this.world.baseBoxColliders) if (pushOutBox(pos, w, rad)) hit = true;
      for (const w of this.walls) if (pushOutBox(pos, { x: w.x, z: w.z, a: w.a, hw: 1.25, hd: 0.28 }, rad)) hit = true;
      for (const f of this.fences) if (pushOutBox(pos, { x: f.x, z: f.z, a: f.a, hw: 1.25, hd: 0.2 }, rad)) hit = true;
      for (const d of this.doors) {
        if (!d.open) {
          if (pushOutBox(pos, { x: d.x, z: d.z, a: d.a, hw: 1.25, hd: 0.28 }, rad)) hit = true;
        } else {
          const ca = Math.cos(d.a);
          const sa = Math.sin(d.a);
          [-1.04, 1.04].forEach((lx) => {
            if (pushOutBox(pos, { x: d.x + lx * ca, z: d.z - lx * sa, a: d.a, hw: 0.24, hd: 0.28 }, rad)) hit = true;
          });
        }
      }
      for (const s of this.shelters) {
        if (s.t === 'Tenda Darurat') {
          if (pushOutBox(pos, { x: s.x, z: s.z, a: s.a || 0, hw: 0.95, hd: 1.05 }, rad)) hit = true;
        } else {
          const ca = Math.cos(s.a || 0);
          const sa = Math.sin(s.a || 0);
          [-1, 1].forEach((i) =>
            [-1, 1].forEach((j) => {
              const lx = i * 1.45;
              const lz = j * 1.45;
              if (pushOutCircle(pos, s.x + lx * ca + lz * sa, s.z - lx * sa + lz * ca, 0.18 + rad)) hit = true;
            }),
          );
        }
      }
      for (const st of this.stashes) if (pushOutBox(pos, { x: st.x, z: st.z, a: st.a || 0, hw: 0.65, hd: 0.45 }, rad)) hit = true;
      for (const bn of this.benches) if (pushOutBox(pos, { x: bn.x, z: bn.z, a: bn.a || 0, hw: 0.88, hd: 0.55 }, rad)) hit = true;
      for (const f of this.fires) if (f.zone === 'base' && pushOutCircle(pos, f.x, f.z, 0.62 + rad * 0.6)) hit = true;
    } else {
      for (const w of this.world.expWalls) if (pushOutBox(pos, w, rad * 0.6)) hit = true;
    }
    return hit;
  }

  private spawnP(x: number, y: number, z: number, type: string, vx: number, vy: number, vz: number, life = 1, scale = 1): void {
    if (this.particles.length > 200) return;
    const o = new THREE.Mesh(this.pGeo, this.pMats[type] || this.pMats.smoke);
    o.position.set(x, y, z);
    o.scale.setScalar(scale);
    this.scene.add(o);
    this.particles.push({ o, v: V3(vx, vy, vz), t: life, max: life, type });
  }

  private burst(x: number, y: number, z: number, type: string, n = 10, spd = 3.2): void {
    for (let i = 0; i < n; i++) {
      this.spawnP(x, y, z, type, R(spd, -spd), R(spd * 1.3, 0.8), R(spd, -spd), R(0.8, 0.4), R(1, 0.45));
    }
  }

  private spawnRipple(x: number, z: number, scale0 = 0.6): void {
    if (this.ripples.length > 18) return;
    const m = new THREE.Mesh(
      this.rippleGeo,
      new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    m.position.set(x, -0.2, z);
    m.scale.setScalar(scale0);
    this.world.baseWorld.add(m);
    this.ripples.push({ m, t: 0, life: 1.35, s: scale0 });
  }

  private dropItem(item: string, o: { x: number; z: number }, n: number, spread = 1.3): void {
    const cfg = this.dropLook[item] || [this.world.rockGeo, sm(0xd8b454), 0.18];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(cfg[0], cfg[1]);
      m.scale.setScalar(cfg[2]);
      if (cfg[2] === 1) {
        m.rotation.z = PI / 2;
        m.rotation.y = R(7);
      }
      const x = o.x + R(spread, -spread);
      const z = o.z + R(spread, -spread);
      m.position.set(x, getTerrainHeight(x, z, this.zone) + 0.12, z);
      (this.zone === 'exp' ? this.world.expWorld : this.world.baseWorld).add(m);
      this.drops.push({ m, item, zone: this.zone });
    }
  }

  private scatter(k: number): void {
    const list: Array<[string, number]> = [
      ['Ranting', 32],
      ['Batu Kecil', 30],
      ['Buah', 10],
      ['Kelapa', 7],
    ];
    list.forEach(([it, n]) => {
      const cfg = this.dropLook[it];
      for (let i = 0; i < n * k; i++) {
        const z = R(54, -98);
        const x = R(100, -100);
        if (getBaseHeight(x, z) < 0.3 || Math.abs(x - riverX(z)) < riverW(z) + 2.4) continue;
        const m = new THREE.Mesh(cfg[0], cfg[1]);
        m.scale.setScalar(cfg[2]);
        if (cfg[2] === 1) {
          m.rotation.z = PI / 2;
          m.rotation.y = R(7);
        }
        m.position.set(x, getBaseHeight(x, z) + 0.12, z);
        this.world.baseWorld.add(m);
        this.drops.push({ m, item: it, zone: 'base' });
      }
    });
  }

  private initRiverFish(): void {
    const fm1 = sm(0x28688c, 0.3, 0.25);
    const fm2 = sm(0xe07e28, 0.35, 0.15);
    const finM = sm(0xd8f0ff, 0.5);
    for (let i = 0; i < 22; i++) {
      const g = new THREE.Group();
      box(g, 0.07, 0.1, 0.3, i % 3 === 0 ? fm2 : fm1, 0, 0, 0);
      const tl = joint(g, 0, 0, -0.16);
      box(tl, 0.02, 0.12, 0.14, finM, 0, 0, -0.06);
      this.world.baseWorld.add(g);
      const z = R(46, -98);
      const rw = riverW(z);
      this.riverFish.push({
        g,
        tl,
        z,
        off: R(rw * 0.65, -rw * 0.65),
        spd: R(1.6, 0.75) * (Math.random() < 0.5 ? 1 : -1),
        ph: R(7),
        depth: R(-0.45, -0.68),
      });
    }
  }

  private spawnBeast(a: BeastEntity): void {
    const k = a.k;
    let x = 0;
    let z = 0;
    let n = 0;
    do {
      n++;
      if (k === 'kepiting') {
        x = R(95, -95);
        z = coastZ(x) - R(10, 3);
      } else if (k === 'biawak') {
        z = R(42, -96);
        x = riverX(z) + (Math.random() < 0.5 ? -1 : 1) * (riverW(z) + R(7.5, 2.2));
      } else if (k === 'rusa') {
        const grp = Math.floor(R(4));
        x = [-48, 38, -22, 52][grp] + R(14, -14);
        z = [-24, -18, -62, -56][grp] + R(14, -14);
      } else {
        x = R(95, -95);
        z = R(38, -96);
      }
    } while (
      n < 50 &&
      (getBaseHeight(x, z) < 0.3 ||
        Math.abs(x - riverX(z)) < riverW(z) + 1.4 ||
        Math.hypot(x - this.P.x, z - this.P.z) < 14)
    );
    a.hp = ANIMAL_SPECS[k].hp;
    a.dir = R(7);
    a.t = a.sp = a.flee = a.angry = a.cd = a.hissCd = a.dead = a.step = 0;
    a.g.position.set(x, getBaseHeight(x, z), z);
    a.g.visible = true;
  }

  private createBandits(): void {
    this.bandits.forEach((b) => this.world.expWorld.remove(b.rig.g));
    this.bandits.length = 0;
    const count = DIFFICULTY[this.settings.diff].banditCount;
    const pts = [
      [-6, 4],
      [10, -4],
      [-18, -10],
      [20, 10],
      [-26, 16],
      [28, -18],
      [0, -22],
      [36, -26],
      [-12, 26],
      [18, -28],
    ];
    for (let i = 0; i < count; i++) {
      const rig = makeHuman(this.M, { torso: 0x4a2420, vest: 0x222624, hat: 0x3d2222, bandana: true });
      const gun = buildToolModel(7, this.M, this.flameMat);
      gun.rotation.x = PI / 2;
      rig.arms[0].h.add(gun);
      const [hx, hz] = pts[i % pts.length];
      rig.g.position.set(hx, getExpHeight(hx, hz), hz);
      this.world.expWorld.add(rig.g);
      this.bandits.push({
        rig,
        hp: 5,
        maxHp: 5,
        home: V3(hx, 0, hz),
        pat: V3(hx + R(10, -10), 0, hz + R(10, -10)),
        state: 'patrol',
        dir: 0,
        phase: 0,
        cd: R(1.8, 0.6),
        covT: 0,
        covSide: 1,
        alive: true,
        muz: gun.userData.muz || null,
        mt: 0,
      });
    }
  }

  private poisonCheck(): void {
    if (Math.random() < DIFFICULTY[this.settings.diff].pois) {
      this.vitals.pois = 30;
      this.say('Perut sakit! Air sungai mentah beracun.');
      this.audio.playGurgle();
    } else {
      this.say('Minum air sungai mentah — untung selamat.');
    }
  }

  private damagePlayer(amt: number, reason: string, causeBleed = false): void {
    if (this.down > 0 || this.screen !== 'playing' || this.sleepSeq.active) return;
    const finalAmt = this.gear.armor ? Math.max(1, Math.round(amt * 0.7)) : amt;
    this.vitals.hp = Math.max(0, this.vitals.hp - finalAmt);
    if (causeBleed) {
      this.vitals.bleed = 1;
    }
    this.addShake(0.12, 0.22);
    this.hitFlash = 0.85;
    this.audio.tone(90, 0.25, 40, 'sawtooth', 0.55);
    this.say(`${reason} (-${finalAmt} darah${causeBleed ? ', Pendarahan!' : ''})`);
  }

  private die(): void {
    if (this.zone === 'exp') {
      this.inv = {};
      this.hot.fill(null);
      this.refreshHotbar();
      Object.assign(this.vitals, { hp: 60, food: 60, water: 60, pois: 0, bleed: 0, bleedTime: 0, inf: 0, limp: false, temp: 36.2 });
      this.switchZone('base', 'Anda tumbang di ekspedisi! Isi tas hilang, Peti Markas tetap aman.');
      this.saveGame();
      return;
    }
    this.screen = 'dead';
    this.down = 0;
    document.body.dataset.state = 'gameover';
    this.deadText = `Bertahan selama ${this.day} hari. Simpanan markas masih bisa dilanjutkan atau mulai baru.`;
    this.emitSnapshot();
  }

  // ---------- BUILDING & DOORS ----------
  private buildPiece(n: string, x: number, z: number, a: number, yOverride?: number): void {
    const hasCustomY = typeof yOverride === 'number' && Number.isFinite(yOverride);
    this.built.push(hasCustomY ? [n, x, z, a, yOverride] : [n, x, z, a]);
    const parent = this.world.baseStructs;

    if (n === 'Api Unggun') {
      const g = new THREE.Group();
      g.position.set(x, getTerrainHeight(x, z, this.zone), z);
      parent.add(g);
      for (let i = 0; i < 7; i++) {
        const s = new THREE.Mesh(this.world.rockGeo, this.M.batu);
        s.scale.setScalar(0.18);
        s.position.set(Math.cos(i * 0.9) * 0.6, 0.08, Math.sin(i * 0.9) * 0.6);
        g.add(s);
      }
      for (let i = 0; i < 3; i++) {
        box(g, 0.14, 0.14, 0.95, this.M.kayu, 0, 0.12).rotation.y = (i * PI) / 3;
      }
      const fl = new THREE.Mesh(cone(0.28, 0.82, 8), this.flameMat);
      fl.position.y = 0.55;
      g.add(fl);
      this.fires.push({ x, z, y: g.position.y, fl, on: true, wet: 0, zone: this.zone });
      return;
    }

    if (n === 'Tenda Darurat') {
      const g = new THREE.Group();
      g.position.set(x, getTerrainHeight(x, z, this.zone), z);
      g.rotation.y = a;
      parent.add(g);
      [-1, 1].forEach((s) => {
        box(g, 1.55, 0.1, 2.1, this.M.rumbia, s * 0.55, 0.85).rotation.z = -s * 0.85;
        box(g, 0.1, 1.5, 0.1, this.M.kayu, 0, 0.75, s * 0.95);
      });
      box(g, 0.12, 0.12, 2.2, this.M.kayu, 0, 1.45);
      this.shelters.push({ x, z, a, t: n, zone: this.zone });
      return;
    }

    const by = hasCustomY ? yOverride! : getBaseHeight(x, z);
    const w = new THREE.Group();
    w.position.set(x, by, z);
    w.rotation.y = a;
    parent.add(w);

    if (n === 'Lantai Kayu') {
      box(w, 2.42, 0.16, 2.42, this.M.papan, 0, 0.08, 0);
      [-1.02, 1.02].forEach((bx) =>
        [-1.02, 1.02].forEach((bz) => box(w, 0.16, 0.55, 0.16, this.M.kayu, bx, -0.26, bz)),
      );
      [-0.95, 0, 0.95].forEach((bz) => box(w, 2.38, 0.08, 0.12, this.M.kayu, 0, 0.01, bz));
      this.floors.push({ x, z, y: by, a, g: w });
      return;
    }
    if (n === 'Dinding Kayu') {
      for (let i = -3; i <= 3; i++) {
        const l = new THREE.Mesh(cyl(0.17, 0.19, 1.95, 7), this.M.kayu);
        l.position.set(i * 0.34, 0.97, 0);
        l.castShadow = true;
        w.add(l);
      }
      [0.5, 1.4].forEach((y) => box(w, 2.4, 0.1, 0.42, this.M.bambu, 0, y));
      this.walls.push({ x, z, y: by, a });
      return;
    }
    if (n === 'Pintu Kayu') {
      [-1.04, 1.04].forEach((lx) => box(w, 0.36, 2.0, 0.28, this.M.kayu, lx, 1.0, 0));
      box(w, 2.44, 0.28, 0.3, this.M.kayu, 0, 1.94, 0);
      const pivot = joint(w, -0.84, 0, 0);
      box(pivot, 1.66, 1.76, 0.1, this.M.papan, 0.83, 0.9, 0);
      box(pivot, 1.62, 0.1, 0.13, this.M.kayu, 0.83, 0.34, 0);
      box(pivot, 1.62, 0.1, 0.13, this.M.kayu, 0.83, 1.46, 0);
      box(pivot, 0.1, 0.1, 0.2, sm(0xd8b454, 0.4, 0.6), 1.48, 0.92, 0);
      this.doors.push({ x, z, y: by, a, pivot, open: false, ang: 0 });
      return;
    }
    if (n === 'Atap Daun') {
      const ry = hasCustomY ? yOverride! : getBaseHeight(x, z) + 1.95;
      w.position.y = ry;
      const roofMat = this.M.rumbia.clone();
      roofMat.transparent = true;
      roofMat.opacity = 1;
      roofMat.side = THREE.DoubleSide;
      const beamMat = this.M.kayu.clone();
      beamMat.transparent = true;
      beamMat.opacity = 1;
      [-1, 1].forEach((s) => {
        box(w, 2.78, 0.11, 1.52, roofMat, 0, 0.22, s * 0.68).rotation.x = s * 0.24;
      });
      box(w, 2.8, 0.13, 0.22, beamMat, 0, 0.4, 0);
      [-1.05, 0, 1.05].forEach((bx) => box(w, 0.1, 0.1, 2.56, beamMat, bx, 0.02, 0));
      [-1.12, 1.12].forEach((bz) => box(w, 2.68, 0.1, 0.1, beamMat, 0, -0.02, bz));
      this.roofs.push({ x, z, y: ry, a, mat: roofMat, beamMat, g: w });
      return;
    }
    if (n === 'Pagar Kayu') {
      [-1.05, 0, 1.05].forEach((lx) => {
        const post = new THREE.Mesh(cyl(0.09, 0.1, 1.08, 6), this.M.kayu);
        post.position.set(lx, 0.54, 0);
        post.castShadow = true;
        w.add(post);
      });
      [0.36, 0.78].forEach((ry) => box(w, 2.42, 0.08, 0.1, this.M.bambu, 0, ry, 0));
      [-1.05, 1.05].forEach((lx) => box(w, 0.2, 0.05, 0.18, sm(0xd8c28a), lx, 0.78, 0));
      this.fences.push({ x, z, y: by, a });
      return;
    }
    if (n === 'Peti Markas') {
      box(w, 1.15, 0.65, 0.78, this.M.papan, 0, 0.32, 0);
      box(w, 1.2, 0.16, 0.82, this.M.kayu, 0, 0.72, 0);
      box(w, 0.18, 0.18, 0.84, sm(0xd8b454, 0.4, 0.6), 0, 0.56, 0);
      this.stashes.push({ x, z, a });
      return;
    }
    if (n === 'Meja Kerja') {
      [-0.65, 0.65].forEach((lx) =>
        [-0.35, 0.35].forEach((lz) => box(w, 0.12, 0.85, 0.12, this.M.kayu, lx, 0.42, lz)),
      );
      box(w, 1.65, 0.12, 0.95, this.M.papan, 0, 0.88, 0);
      box(w, 0.35, 0.06, 0.12, sm(0x5a6266, 0.4, 0.8), -0.3, 0.96, 0.1);
      box(w, 0.25, 0.12, 0.2, sm(0x9a2e24, 0.5), 0.35, 0.96, -0.1);
      this.benches.push({ x, z, a });
      return;
    }
    // Gubuk Panggung
    [-1, 1].forEach((i) =>
      [-1, 1].forEach((j) => box(w, 0.16, 2.6, 0.16, this.M.kayu, i * 1.45, 1.3, j * 1.45)),
    );
    box(w, 3.1, 0.14, 3.1, this.M.papan, 0, 0.14, 0);
    [-1, 1].forEach((i) => (box(w, 2.05, 0.12, 3.5, this.M.rumbia, i * 0.86, 2.85).rotation.z = -i * 0.52));
    this.shelters.push({ x, z, a, t: n, zone: 'base' });
  }

  private startPlace(name: string, cost: Record<string, number>): void {
    this.endPlace();
    this.placeRot = 0;
    let m: THREE.Mesh;
    if (name === 'Dinding Kayu') m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.95, 0.3), this.ghostOkMat);
    else if (name === 'Pintu Kayu') m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 0.28), this.ghostOkMat);
    else if (name === 'Pagar Kayu') m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.08, 0.16), this.ghostOkMat);
    else if (name === 'Lantai Kayu') m = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.18, 2.42), this.ghostOkMat);
    else if (name === 'Atap Daun') m = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.36, 2.76), this.ghostOkMat);
    else if (name === 'Tenda Darurat' || name === 'Gubuk Panggung') {
      m = new THREE.Mesh(cyl(1.3, 1.3, 2.2, 3), this.ghostOkMat);
      m.rotation.x = -PI / 2;
    } else if (name === 'Peti Markas' || name === 'Meja Kerja') {
      m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.9), this.ghostOkMat);
    } else {
      m = new THREE.Mesh(cyl(0.8, 0.8, 0.5, 16), this.ghostOkMat);
    }
    const g = new THREE.Group();
    g.add(m);
    if (name === 'Dinding Kayu' || name === 'Pintu Kayu') m.position.y = 0.98;
    else if (name === 'Pagar Kayu') m.position.y = 0.54;
    else if (name === 'Lantai Kayu') m.position.y = 0.09;
    else if (name === 'Atap Daun') m.position.y = 0.18;
    else if (name === 'Tenda Darurat' || name === 'Gubuk Panggung') m.position.y = 0.65;
    else if (name === 'Peti Markas' || name === 'Meja Kerja') m.position.y = 0.45;
    else m.position.y = 0.25;
    this.scene.add(g);
    this.place = { g, mesh: m, name, cost, x: this.P.x, z: this.P.z, y: getTerrainHeight(this.P.x, this.P.z, this.zone), a: 0, customY: undefined, valid: true };
    this.say('AKSI pasang · PUTAR 90° (R) · BATAL');
  }

  private endPlace(): void {
    if (this.place) this.scene.remove(this.place.g);
    this.place = null;
  }

  private updatePlacePreview(): void {
    const pl = this.place;
    if (!pl) return;
    const n = pl.name;
    const dist = n === 'Atap Daun' ? 2.2 : 2.6;
    let tx = this.P.x + Math.sin(this.P.face) * dist;
    let tz = this.P.z + Math.cos(this.P.face) * dist;
    let ta = (Math.round(this.P.face / (PI / 2)) * (PI / 2) + this.placeRot) % (PI * 2);
    let ty = getBaseHeight(tx, tz);
    let customY: number | undefined;

    if (n === 'Lantai Kayu' && this.floors.length) {
      let bestF = this.floors[0];
      let bd = 3.2;
      for (const f of this.floors) {
        const d = Math.hypot(tx - f.x, tz - f.z);
        if (d < bd) {
          bd = d;
          bestF = f;
        }
      }
      if (bd < 3.2) {
        const c = Math.cos(bestF.a);
        const s = Math.sin(bestF.a);
        const lx = (tx - bestF.x) * c - (tz - bestF.z) * s;
        const lz = (tx - bestF.x) * s + (tz - bestF.z) * c;
        let bestO: [number, number] | null = null;
        let od = 1e9;
        for (const [ox, oz] of [[2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]] as Array<[number, number]>) {
          const d = Math.hypot(lx - ox, lz - oz);
          if (d < od) {
            od = d;
            bestO = [ox, oz];
          }
        }
        if (bestO) {
          tx = bestF.x + bestO[0] * c + bestO[1] * s;
          tz = bestF.z - bestO[0] * s + bestO[1] * c;
          ta = bestF.a + this.placeRot;
          ty = bestF.y;
          customY = ty;
        }
      }
    } else if (n === 'Atap Daun') {
      let snapped = false;
      let bestF: typeof this.floors[0] | null = null;
      let bd = 2.4;
      for (const f of this.floors) {
        const d = Math.hypot(tx - f.x, tz - f.z);
        if (d < bd) {
          bd = d;
          bestF = f;
        }
      }
      if (bestF) {
        tx = bestF.x;
        tz = bestF.z;
        ta = bestF.a + this.placeRot;
        ty = bestF.y + 2.06;
        customY = ty;
        snapped = true;
      }
      if (!snapped) {
        let bestW: { x: number; z: number; y: number; a: number } | null = null;
        let wd = 2.2;
        for (const w of [...this.walls, ...this.doors]) {
          const d = Math.hypot(tx - w.x, tz - w.z);
          if (d < wd) {
            wd = d;
            bestW = w;
          }
        }
        if (bestW) {
          tx = bestW.x;
          tz = bestW.z;
          ta = bestW.a + this.placeRot;
          ty = bestW.y + 1.94;
          customY = ty;
          snapped = true;
        }
      }
      if (!snapped) {
        ty = getBaseHeight(tx, tz) + 1.95;
        customY = ty;
      }
    } else if ((n === 'Dinding Kayu' || n === 'Pintu Kayu' || n === 'Pagar Kayu') && this.floors.length) {
      let bestF: typeof this.floors[0] | null = null;
      let bd = 2.6;
      for (const f of this.floors) {
        const d = Math.hypot(tx - f.x, tz - f.z);
        if (d < bd) {
          bd = d;
          bestF = f;
        }
      }
      if (bestF) {
        const c = Math.cos(bestF.a);
        const s = Math.sin(bestF.a);
        const lx = (tx - bestF.x) * c - (tz - bestF.z) * s;
        const lz = (tx - bestF.x) * s + (tz - bestF.z) * c;
        const cands = [
          { ox: 0, oz: -1.2, a: bestF.a },
          { ox: 0, oz: 1.2, a: bestF.a },
          { ox: -1.2, oz: 0, a: bestF.a + PI / 2 },
          { ox: 1.2, oz: 0, a: bestF.a + PI / 2 },
        ];
        let best = cands[0];
        let cdMin = 1e9;
        for (const cd of cands) {
          const d = Math.hypot(lx - cd.ox, lz - cd.oz);
          if (d < cdMin) {
            cdMin = d;
            best = cd;
          }
        }
        if (cdMin < 1.55) {
          tx = bestF.x + best.ox * c + best.oz * s;
          tz = bestF.z - best.ox * s + best.oz * c;
          ta = best.a + this.placeRot;
          ty = bestF.y + 0.14;
          customY = ty;
        }
      }
    }

    const groundY = getBaseHeight(tx, tz);
    const valid = groundY >= 0.3 && Math.abs(tx - riverX(tz)) >= riverW(tz) + 1.5;
    pl.x = tx;
    pl.z = tz;
    pl.y = ty;
    pl.a = ta;
    pl.customY = customY;
    pl.valid = valid;
    pl.g.position.set(tx, ty, tz);
    pl.g.rotation.y = ta;
    pl.mesh.material = valid ? this.ghostOkMat : this.ghostBadMat;
  }

  private confirmPlace(): void {
    const pl = this.place;
    if (!pl) return;
    if (!pl.valid) return this.say('Tidak bisa dibangun di air!');
    if (!canAfford(this.inv, pl.cost)) return this.say('Bahan kurang!');
    for (const k in pl.cost) this.addItem(k, -pl.cost[k]);
    this.buildPiece(pl.name, pl.x, pl.z, pl.a, pl.customY);
    const pkt: Record<string, unknown> = { t: 'b', who: this.playerName, n: pl.name, x: pl.x, z: pl.z, a: pl.a };
    if (typeof pl.customY === 'number') pkt.y = pl.customY;
    this.net.send(pkt);
    this.endPlace();
    this.audio.tone(160);
    this.saveGame();
    this.say(`${pl.name} berhasil dibangun!`);
    this.emitSnapshot();
  }

  // ---------- CONTEXTUAL TARGET & COMBAT ----------
  private getTarget(): { label: string; target: string; fn: () => void } | null {
    if (this.place) return { label: 'PASANG', target: this.place.name, fn: () => this.confirmPlace() };
    for (const id in this.peers) {
      const a = this.peers[id];
      const q = a.rig.g.position;
      if (a.down && Math.hypot(q.x - this.P.x, q.z - this.P.z) < 2.9) {
        return {
          label: 'TOLONG',
          target: a.name,
          fn: () => {
            this.net.send({ t: 'rev', to: id, id: this.net.id, nm: this.playerName });
            this.addLog(`Menolong ${a.name}`);
          },
        };
      }
    }

    const ax = -Math.sin(this.yaw);
    const az = -Math.cos(this.yaw);
    const ahead = (x: number, z: number) => {
      const dx = x - this.P.x;
      const dz = z - this.P.z;
      const d = Math.hypot(dx, dz);
      return d < 1.2 || (dx * ax + dz * az) / d > 0.36 ? d : 99;
    };
    const pickNear = <T,>(list: T[], max: number, get: (o: T) => { x: number; z: number; r?: number } | null): T | null => {
      let best: T | null = null;
      let bm = max;
      for (const o of list) {
        const p = get(o);
        if (!p) continue;
        const d = ahead(p.x, p.z) - (p.r || 0);
        if (d < bm) {
          bm = d;
          best = o;
        }
      }
      return best;
    };

    const dr = pickNear(this.drops, 2.3, (d) => (d.zone === this.zone ? { x: d.m.position.x, z: d.m.position.z } : null));
    if (dr) {
      return {
        label: 'AMBIL',
        target: dr.item,
        fn: () => {
          this.triggerActAnim('pick', 0.42);
          const idx = this.drops.indexOf(dr);
          if (idx >= 0) this.drops.splice(idx, 1);
          dr.m.parent?.remove(dr.m);
          this.addItem(dr.item, 1);
          this.gainXp('ramu', 1);
          this.audio.snd(1200, 0.1, 0.5);
          this.say(`+1 ${dr.item}`);
        },
      };
    }

    if (this.zone === 'base') {
      const hb = pickNear(this.world.herbs, 2.3, (h) => (!h.picked ? { x: h.x, z: h.z } : null));
      if (hb) {
        return {
          label: 'PETIK',
          target: hb.kind,
          fn: () => {
            this.triggerActAnim('pick', 0.48);
            hb.picked = true;
            hb.respawn = 180;
            hb.g.visible = false;
            this.addItem(hb.kind, 1);
            this.gainXp('ramu', 1);
            this.audio.snd(1100, 0.14, 0.45);
            this.burst(hb.x, getBaseHeight(hb.x, hb.z) + 0.2, hb.z, 'leaf', 5, 1.8);
            this.say(`+1 ${hb.kind}`);
          },
        };
      }
    }

    const crateList: CrateEntity[] = this.zone === 'base' ? this.world.cargoCrates : this.world.expCrates;
    const cr = pickNear(crateList, 2.8, (c) => (!c.opened ? { x: c.x, z: c.z } : null));
    if (cr) {
      return {
        label: 'BUKA PETI',
        target: cr.label,
        fn: () => {
          this.triggerActAnim('pick', 0.5);
          cr.opened = true;
          if (cr.zone === 'exp') cr.g.visible = false;
          const got: string[] = [];
          for (const k in cr.loot) {
            this.addItem(k, cr.loot[k]);
            got.push(`${k}×${cr.loot[k]}`);
          }
          if (this.inv.Perban && !this.hot.includes('Perban')) {
            const ei = this.hot.indexOf(null);
            if (ei >= 0) this.hot[ei] = 'Perban';
          }
          this.audio.snd(900, 0.2, 0.6);
          this.say(`Isi peti: ${got.join(', ')}`);
          this.saveGame();
        },
      };
    }

    const k = this.hot[this.sel];
    if (this.tool === 7) return { label: 'TEMBAK', target: 'Revolver Pipa', fn: () => this.shootGun() };
    if (this.tool === 6) return { label: 'PANAH', target: 'Busur Panah', fn: () => this.shootBow() };

    if (this.zone === 'base') {
      if (Math.hypot(this.P.x - LANDMARKS.boat.x, this.P.z - LANDMARKS.boat.z) < 4.4) {
        if (!this.boatFixed) {
          return {
            label: 'PERBAIKI PERAHU',
            target: '15 Kayu, 5 Tali',
            fn: () => {
              if ((this.inv.Kayu || 0) < 15 || (this.inv.Tali || 0) < 5) return this.say('Butuh 15 Kayu & 5 Tali!');
              this.addItem('Kayu', -15);
              this.addItem('Tali', -5);
              this.boatFixed = true;
              this.world.syncBoatVisual(true);
              this.saveGame();
              this.audio.tone(420, 0.3, 780);
              this.say('Perahu diperbaiki! Tekan lagi untuk berlayar.');
            },
          };
        }
        return {
          label: 'BERLAYAR',
          target: 'Pulau Ekspedisi',
          fn: () => {
            const go = () => this.switchZone('exp', 'Tiba di Pulau Ekspedisi! Rebut loot lalu ekstraksi di Mercusuar.');
            if (this.onConfirm) this.onConfirm('Berangkat ke Zona Ekspedisi Berbahaya? (Barang di Peti Markas tetap aman)', go);
            else go();
          },
        };
      }
      const doorT = pickNear(this.doors, 2.8, (d) => d);
      if (doorT) {
        return {
          label: doorT.open ? 'TUTUP' : 'BUKA',
          target: 'Pintu Kayu',
          fn: () => {
            doorT.open = !doorT.open;
            this.audio.tone(doorT.open ? 340 : 210, 0.14, doorT.open ? 460 : 140, 'triangle', 0.35);
            this.say(doorT.open ? 'Pintu Kayu dibuka' : 'Pintu Kayu ditutup');
            const idx = this.doors.indexOf(doorT);
            if (idx >= 0) this.net.send({ t: 'door', i: idx, o: doorT.open ? 1 : 0 });
          },
        };
      }
      if (pickNear(this.stashes, 2.7, (s) => s)) {
        return { label: 'PETI MARKAS', target: 'Simpan Barang Aman', fn: () => this.onOpenStash?.() };
      }
      if (pickNear(this.benches, 2.7, (b) => b)) {
        return { label: 'MEJA KERJA', target: 'Buka Crafting', fn: () => this.onOpenBag?.() };
      }
      const f = pickNear(this.fires, 3.2, (fi) => (fi.zone === this.zone ? fi : null));
      if (f) {
        return f.on
          ? { label: 'MASAK / JAMU', target: 'Api Unggun', fn: () => this.onOpenCook?.() }
          : {
              label: 'NYALAKAN',
              target: 'Api Padam',
              fn: () => {
                if (!this.inv.Ranting) return this.say('Butuh 1 Ranting.');
                this.addItem('Ranting', -1);
                f.on = true;
                f.wet = 0;
                this.audio.snd(1500, 0.4);
              },
            };
      }
      const sh = pickNear(this.shelters, 3.0, (s) => (s.zone === this.zone ? s : null));
      if (sh) return { label: 'TIDUR', target: 'Shelter / Save', fn: () => this.startSleep(sh) };
      const b = pickNear(this.beasts, 2.6, (a) => (a.hp > 0 && a.g.visible ? { x: a.g.position.x, z: a.g.position.z } : null));
      if (b) return { label: 'SERANG', target: b.k, fn: () => this.swingIt() };
      const o = pickNear(this.world.objs, 2.2, (obj) => (obj.hp > 0 ? obj : null));
      if (o) {
        if (o.t === 1 && o.nut !== 0) {
          return {
            label: 'GUNCANG',
            target: 'Pohon Kelapa',
            fn: () => {
              o.nut = (o.nut === undefined ? 3 : o.nut) - 1;
              this.dropItem('Kelapa', { x: (o.x + this.P.x) / 2, z: (o.z + this.P.z) / 2 }, 1, 0.3);
              this.audio.snd(900, 0.5, 0.7);
              this.audio.tone(120);
              this.addShake(0.06, 0.16);
              this.burst(o.x, o.y + 4, o.z, 'leaf', 8, 2.2);
            },
          };
        }
        return {
          label: o.t === 4 ? 'TAMBANG' : o.t === 3 ? 'PANGKAS' : 'TEBANG',
          target: this.world.types[o.t].name,
          fn: () => this.swingIt(),
        };
      }
      if (isFreshRiver(this.P.x, this.P.z, this.zone) && !isInOcean(this.P.x, this.P.z, this.zone)) {
        if (this.tool === 3) return { label: 'MANCING', target: 'Air Sungai', fn: () => this.castRod() };
        if (k === 'Botol Bambu') return { label: 'ISI AIR', target: 'Air Sungai', fn: () => this.useItem(k) };
        if (this.tool === 2) return { label: 'TOMBAK IKAN', target: 'Air Sungai', fn: () => this.swingIt() };
        return {
          label: 'MINUM',
          target: 'Air Sungai',
          fn: () => {
            this.triggerActAnim('drink', 0.68);
            const rx = this.P.x + Math.sin(this.P.face) * 1.05;
            const rz = this.P.z + Math.cos(this.P.face) * 1.05;
            this.spawnRipple(rx, rz, 0.6);
            this.vitals.water = Math.min(100, this.vitals.water + 20);
            this.audio.snd(700, 0.35, 0.6);
            this.poisonCheck();
          },
        };
      }
    } else {
      const bn = pickNear(this.bandits, 2.6, (a) => (a.alive ? { x: a.rig.g.position.x, z: a.rig.g.position.z } : null));
      if (bn) return { label: 'SERANG', target: 'Bandit', fn: () => this.swingIt() };
      if (Math.hypot(this.P.x - LANDMARKS.extractLighthouse.x, this.P.z - LANDMARKS.extractLighthouse.z) < 6.8) {
        return { label: 'EKSTRAKSI', target: 'Tahan di Lingkaran Hijau', fn: () => this.say('Tetap di dalam lingkaran hijau!') };
      }
    }

    if (this.tool === 5 && k && ITEMS[k]?.food !== undefined) {
      return { label: 'PAKAI', target: k, fn: () => this.useItem(k) };
    }
    return null;
  }

  private swingIt(): void {
    this.swing = 0.46;
    this.hitDone = false;
    this.audio.snd(1600, 0.16, 0.2);
  }

  private strike(): void {
    if (this.zone === 'exp') {
      for (const b of this.bandits) {
        if (!b.alive) continue;
        const q = b.rig.g.position;
        const dx = q.x - this.P.x;
        const dz = q.z - this.P.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.6 && (dx * Math.sin(this.P.face) + dz * Math.cos(this.P.face)) / (d || 1) > 0.25) {
          this.hurtBandit(b, this.tool === 2 ? 3 : this.tool === 1 ? 2 : 1);
          return;
        }
      }
      return;
    }

    for (const a of this.beasts) {
      const q = a.g.position;
      const dx = q.x - this.P.x;
      const dz = q.z - this.P.z;
      const d = Math.hypot(dx, dz);
      if (a.hp > 0 && a.g.visible && d < 2.6 && (dx * Math.sin(this.P.face) + dz * Math.cos(this.P.face)) / (d || 1) > 0.3) {
        this.hurtBeast(a, this.tool === 2 ? 3 : this.tool === 1 ? 2 : 1);
        return;
      }
    }

    if (this.tool === 2 && isFreshRiver(this.P.x, this.P.z, this.zone)) {
      this.audio.snd(800, 0.3, 0.7);
      this.spawnRipple(this.P.x + Math.sin(this.P.face) * 1.2, this.P.z + Math.cos(this.P.face) * 1.2, 0.65);
      if (Math.random() < 0.38) {
        this.addItem('Ikan Mentah', 1);
        this.say('+1 Ikan Mentah');
      }
      return;
    }

    let best: WorldObj | null = null;
    let bd = 2.1;
    for (const o of this.world.objs) {
      if (o.hp <= 0) continue;
      const dx = o.x - this.P.x;
      const dz = o.z - this.P.z;
      const d = Math.hypot(dx, dz) - o.r;
      const front = (dx * Math.sin(this.P.face) + dz * Math.cos(this.P.face)) / (Math.hypot(dx, dz) || 1);
      if (d < bd && front > 0.3) {
        bd = d;
        best = o;
      }
    }
    if (!best) return;
    const o = best;
    const t = this.world.types[o.t];
    const rock = o.t === 4;
    const soft = o.t === 2 || o.t === 3;
    this.audio.snd(rock ? 2800 : 460, 0.18, 1.1);
    this.audio.tone(rock ? 190 : 95);
    this.addShake(rock ? 0.075 : 0.06, 0.16);
    const hx = this.P.x + Math.sin(this.P.face);
    const hz = this.P.z + Math.cos(this.P.face);
    this.burst(hx, this.P.y + 1, hz, rock ? 'spark' : 'chip', 8, 3);
    if (!rock) this.burst(hx, this.P.y + 1.4, hz, 'leaf', 4, 2.2);

    if (this.tool !== 1 && !soft) {
      if (Math.random() < 0.5) this.dropItem(rock ? 'Batu Kecil' : 'Ranting', this.P, 1, 1);
      return this.say(`Butuh Kapak Batu untuk ${t.name}`);
    }
    o.hp -= Math.random() < this.skillLv('tebang') * 0.08 ? 2 : 1;
    this.gainXp('tebang', 1);
    this.say(`${t.name} ${'▮'.repeat(Math.max(0, o.hp))}`);
    if (o.hp > 0) return;
    o.hp = 0;
    this.cullX = 1e9;
    this.net.send({ t: 'cut', i: o.i });
    if (rock) {
      this.dropItem('Batu', o, 2);
      this.dropItem('Batu Kecil', o, 3);
      if (Math.random() < 0.35) this.dropItem('Logam', o, 1);
      return;
    }
    if (o.t === 3) {
      this.dropItem('Serat', o, 2);
      this.dropItem('Daun', o, 3);
      this.dropItem('Ranting', o, 1);
      if (Math.random() < 0.4) this.dropItem('Buah', o, 1);
      return;
    }
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.position.set(o.x, o.y, o.z);
    t.parts.forEach((part) =>
      part.locals.forEach((lm) => {
        const e = new THREE.Mesh(part.geo, part.mat);
        e.applyMatrix4(lm);
        e.castShadow = true;
        inner.add(e);
      }),
    );
    inner.scale.setScalar(o.s);
    g.add(inner);
    this.world.baseWorld.add(g);
    this.falling.push({ g, o, t: 0, axis: V3(Math.cos(this.P.face), 0, -Math.sin(this.P.face)) });
  }

  private hurtBeast(a: BeastEntity, d: number): void {
    const q = a.g.position;
    a.hp -= d;
    this.burst(q.x, q.y + 0.6, q.z, 'blood', 8, 2.8);
    this.audio.tone(220, 0.15, 80);
    this.addShake(0.06, 0.14);
    if (a.hp <= 0) {
      const c = ANIMAL_SPECS[a.k];
      this.gainXp('ramu', 3);
      this.dropItem('Daging Mentah', q, c.meat + (Math.random() < this.skillLv('ramu') * 0.06 ? 1 : 0), 0.7);
      if (c.skin) this.dropItem('Kulit', q, c.skin, 0.7);
      if (c.feather) this.dropItem('Bulu', q, c.feather, 0.6);
      a.dead = 45;
      a.g.visible = false;
      this.say(`${a.k} berhasil diburu!`);
      return;
    }
    if (a.k === 'babi' || a.k === 'biawak') {
      a.angry = 10;
      this.say(a.k === 'biawak' ? 'Biawak berbalik menggigit!' : 'Babi hutan menyeruduk!');
    } else if (a.k === 'ular') {
      a.angry = 8;
      this.audio.playHiss();
      this.say('Ular hutan menyerang balik!');
    } else {
      a.flee = 5;
      this.say(`${a.k} terluka`);
    }
  }

  private hurtBandit(b: typeof this.bandits[0], d: number): void {
    if (!b.alive) return;
    b.hp -= d;
    const q = b.rig.g.position;
    this.burst(q.x, q.y + 1.2, q.z, 'blood', 9, 3.5);
    this.audio.tone(240, 0.14, 70);
    this.addShake(0.07, 0.15);
    if (b.hp <= 0) {
      b.alive = false;
      b.rig.g.visible = false;
      this.gainXp('ramu', 5);
      this.dropItem('Peluru', q, Math.floor(R(5, 2)), 0.6);
      if (Math.random() < 0.7) this.dropItem('Logam', q, 1, 0.5);
      if (Math.random() < 0.6) this.dropItem('Komponen Senjata', q, 1, 0.5);
      if (Math.random() < 0.5) this.dropItem('Perban', q, 1, 0.5);
      this.say('Bandit dikalahkan! Cek loot.');
      return;
    }
    b.state = 'cover';
    b.covT = 2.0;
    b.covSide = Math.random() < 0.5 ? -1 : 1;
    this.say(`Bandit kena! (${b.hp}/${b.maxHp})`);
  }

  private fireBullet(from: THREE.Vector3, dir: THREE.Vector3, isEnemy: boolean): void {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.45),
      new THREE.MeshBasicMaterial({ color: isEnemy ? 0xff6644 : 0xffee66 }),
    );
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(this._fwdVec, dir);
    (this.zone === 'exp' ? this.world.expWorld : this.world.baseWorld).add(m);
    this.bullets.push({ m, v: dir.clone().multiplyScalar(isEnemy ? 28 : 52), t: 1.4, isEnemy, zone: this.zone });
  }

  private shootBow(): void {
    if (!this.inv['Anak Panah']) return this.say('Anak panah habis!');
    this.addItem('Anak Panah', -1);
    this.audio.snd(2000, 0.18, 0.6);
    if (!this.first) this.P.face = this.yaw + PI;
    this.camera.updateMatrixWorld();
    const from = V3(this.P.x, this.P.y + 1.5, this.P.z);
    const to = this.camera.getWorldDirection(V3()).multiplyScalar(28).add(this.camera.position);
    const m = new THREE.Mesh(cyl(0.02, 0.02, 0.8, 5), sm(0xeee6cc));
    m.position.copy(from);
    this.scene.add(m);
    this.arrows.push({ m, v: to.sub(from).normalize().multiplyScalar(36), t: 2.8, zone: this.zone });
    this.swing = 0;
  }

  private shootGun(): void {
    if (!this.inv.Peluru) return this.say('Peluru habis! Cari di Ekspedisi atau rakit.');
    this.addItem('Peluru', -1);
    this.audio.playGunShot();
    this.muzT = 0.09;
    this.addShake(0.09, 0.16);
    if (!this.first) this.P.face = this.yaw + PI;
    this.camera.updateMatrixWorld();
    const dir = this.camera.getWorldDirection(V3()).normalize();
    const from = V3(this.P.x, this.P.y + 1.45, this.P.z).addScaledVector(dir, 0.7);
    this.fireBullet(from, dir, false);
    this.muzL.position.copy(from);
    this.muzL.intensity = 4.5;
    const muzM = this.heldTools[7][this.first ? 1 : 0].userData.muz;
    if (muzM) muzM.visible = true;
    this.pitch = cl(this.pitch + 0.025, -1.2, 0.8);
    this.swing = 0.22;
    this.hitDone = true;
  }

  private castRod(): void {
    const x = riverX(this.P.z) + (this.P.x < riverX(this.P.z) ? -2 : 2);
    this.P.face = Math.atan2(x - this.P.x, 0.01);
    this.yaw = this.P.face - PI;
    this.fishing = { x, z: this.P.z, t: R(5.5, 2.5), ten: 50, pg: 30, age: 0 };
    this.audio.snd(900, 0.4, 0.5);
    this.spawnRipple(x, this.P.z, 0.45);
    this.say('Umpan dilempar, tunggu...');
  }

  private switchZone(targetZone: ZoneId, msg: string): void {
    this.zone = targetZone;
    this.world.baseWorld.visible = targetZone === 'base';
    this.world.expWorld.visible = targetZone === 'exp';
    this.extTimer = 0;
    if (targetZone === 'exp') {
      this.world.resetExpCrates();
      this.createBandits();
      this.P.x = 0;
      this.P.z = 52;
      this.yaw = 0;
      this.P.face = PI;
    } else {
      this.P.x = 36;
      this.P.z = 54;
      this.yaw = PI;
      this.P.face = 0;
    }
    this.P.y = getTerrainHeight(this.P.x, this.P.z, this.zone);
    this.P.vy = 0;
    this.cullX = 1e9;
    for (let i = this.bullets.length; i--; ) {
      this.bullets[i].m.parent?.remove(this.bullets[i].m);
    }
    this.bullets.length = 0;
    this.say(msg);
    this.emitSnapshot();
  }

  // ---------- CUTSCENE & SLEEP ----------
  private startCutscene(): void {
    this.screen = 'cutscene';
    document.body.dataset.state = 'cutscene';
    this.cutT = 0;
    this.cutStage = 0;
    this.cutAlarmT = 0;
    this.cutCrashDone = false;
    this.cutBreathT = 0.2;
    this.cutFade = 0;
    this.cutEye = 0;
    this.cutNarr = '';
    this.cutBlurPx = 0;
    this.zone = 'base';
    this.world.baseWorld.visible = true;
    this.world.expWorld.visible = false;
    this.world.crashSiteGroup.visible = false;
    this.gear = { pack: false, armor: false, hat: false };
    this.updateGearVisuals();
    this.cutMpNames = Object.values(this.peers)
      .map((p) => p.name)
      .filter(Boolean)
      .join(', ');
    this.flyingPlane.visible = true;
    this.heroRig.g.visible = false;
    this.fppGroup.visible = false;
    this.audio.tone(115, 4.6, 52, 'sawtooth', 0.16);
    this.emitSnapshot();
  }

  private endCutscene(): void {
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.flyingPlane.visible = false;
    this.world.crashSiteGroup.visible = true;
    this.renderer.domElement.style.filter = '';
    this.cutFade = 0;
    this.cutEye = 0;
    this.cutNarr = '';
    this.cutBlurPx = 0;
    this.P.x = -2;
    this.P.z = 54;
    this.P.y = getBaseHeight(-2, 54);
    this.P.vy = 0;
    this.vitals = { ...this.vitals, hp: 48, limp: true, bleed: 1, bleedTime: 0, inf: 0, pois: 0, temp: 36.2 };
    this.smokeHazeT = 10;
    this.limpBreathT = 2.2;
    this.first = true;
    this.yaw = 0.58;
    this.pitch = -0.05;
    this.P.face = this.yaw + PI;
    this.heroRig.g.visible = false;
    this.fppGroup.visible = true;
    this.say('Terluka (Pincang)! Segera cari Perban di Kargo Penerbangan 407.');
    this.saveGame();
    this.emitSnapshot();
  }

  private updateCutscene(dt: number, now: number): void {
    this.cutT += dt;
    const isMp = this.net.isActive() && Object.keys(this.peers).length > 0;
    if (this.cutT < 4.5) {
      const u = this.cutT / 4.5;
      const easeIn = u * u * 0.35 + u * 0.65;
      const px = 48 - easeIn * 58;
      const py = 29 - Math.pow(u, 1.25) * 27.5;
      const pz = 134 - u * 85;
      this.flyingPlane.position.set(px, py, pz);
      this.flyingPlane.rotation.order = 'YXZ';
      this.flyingPlane.rotation.set(0.16 + u * 0.24, -2.54, 0.28 + u * 0.26 + Math.sin(now * 4) * 0.06);
      const fp = this._vA;
      const fp2 = this._vB;
      this.flyingPlane.userData.firePoint.getWorldPosition(fp);
      this.flyingPlane.userData.firePoint2.getWorldPosition(fp2);
      this.spawnP(fp.x, fp.y, fp.z, 'smoke', R(1.2, -1.2), R(1.8, 0.5), R(1.2, -1.2), 1.6, 2.0);
      this.spawnP(fp.x, fp.y, fp.z, 'fire', R(1.6, -1.6), R(1.6, 0.2), R(1.6, -1.6), 0.4, 1.3);
      if (Math.random() < 0.55) this.spawnP(fp2.x, fp2.y, fp2.z, 'spark', R(2.5, -2.5), R(2, -1), R(2.5, -2.5), 0.35, 0.8);
      this.cutAlarmT -= dt;
      if (this.cutAlarmT <= 0) {
        this.cutAlarmT = 0.52;
        this.audio.tone(880, 0.14, 820, 'square', 0.11);
      }
      const sh = (0.14 + u * 0.26) * Math.sin(now * 44);
      this.camera.position.set(px + 13 + sh, py + 4.8 + sh * 0.6, pz + 16);
      this.camera.lookAt(px - 2, py - 0.6, pz - 6);
    } else if (this.cutT < 6.4) {
      if (!this.cutCrashDone) {
        this.cutCrashDone = true;
        this.flyingPlane.visible = false;
        this.cutNarr = '';
        const wy = getBaseHeight(-10, 49);
        this.burst(-10, wy + 1.5, 49, 'fire', 30, 9.5);
        this.burst(-10, wy + 1.3, 49, 'smoke', 26, 6.5);
        this.burst(-10, wy + 1.0, 49, 'sand', 26, 8.5);
        this.audio.snd(130, 1.4, 0.95, 'lowpass');
        this.audio.tone(95, 1.1, 24, 'sawtooth', 0.75);
      }
      const u = (this.cutT - 4.5) / 1.9;
      const sh = 0.65 * (1 - u);
      this.camera.position.set(-22 + Math.sin(now * 50) * sh, 8.5 + Math.cos(now * 46) * sh, 68);
      this.camera.lookAt(-10, 1.2, 49);
      if (this.cutT > 4.9) this.cutFade = 1;
      if (this.cutT > 5.6 && !this.world.crashSiteGroup.visible) this.world.crashSiteGroup.visible = true;
    } else if (this.cutT < 13.4) {
      if (!this.world.crashSiteGroup.visible) this.world.crashSiteGroup.visible = true;
      const t = this.cutT - 6.4;
      this.cutFade = Math.max(0, 1 - t * 1.1);
      let blink = 0;
      if (t < 1.4) blink = 1 - (t / 1.4) * 0.82;
      else if (t < 2.1) blink = 0.18 + Math.sin(((t - 1.4) / 0.7) * PI) * 0.68;
      else if (t < 3.4) blink = 0.18 * (1 - (t - 2.1) / 1.3);
      this.cutEye = cl(blink, 0, 1);
      this.cutBlurPx = Math.max(0, (1 - t / 4.2) * 5.0);
      this.renderer.domElement.style.filter = this.cutBlurPx > 0.1 ? `blur(${this.cutBlurPx.toFixed(1)}px)` : '';

      const sy = getBaseHeight(-2, 54);
      this.camera.position.set(-2, sy + 0.28, 54);
      let lookYaw = 0.58;
      if (t > 1.0 && t < 2.8) lookYaw = 0.58 + Math.sin(((t - 1.0) / 1.8) * PI) * 0.85;
      else if (t >= 2.8 && t < 4.8) lookYaw = 0.58 - Math.sin(((t - 2.8) / 2.0) * PI) * 0.78;
      else if (t >= 4.8) lookYaw = 0.58 + Math.sin((t - 4.8) * 1.4) * 0.15;
      const headTilt = 0.34 * (1 - cl((t - 4.2) / 2.8, 0, 1)) + Math.sin(now * 1.8) * 0.03;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(0.08 + Math.sin(now * 1.5) * 0.025, lookYaw, headTilt);

      this.cutBreathT -= dt;
      if (this.cutBreathT <= 0) {
        this.cutBreathT = R(2.2, 1.6);
        this.audio.playBreathGroan(t < 2.5);
      }

      const lines = isMp
        ? [
            '"Uhuk... a-aku masih hidup? Kepalaku berat..."',
            `"Hei, kalian baik-baik aja?! ${this.cutMpNames ? this.cutMpNames + '... ' : ''}Haloo?!"`,
            '"Syukurlah, kalian sadar! Ayo cek peti kargo pesawat!"',
          ]
        : [
            '"Uhuk... a-aku masih hidup? Kepala pusing sekali..."',
            '"Orang lain ke mana?! Haloo?! Ada orang di sini?!"',
            '"...Sunyi sekali. Jangan-jangan cuma aku yang selamat?"',
          ];
      const stage = t < 2.4 ? 1 : t < 4.8 ? 2 : 3;
      if (this.cutStage !== stage) {
        this.cutStage = stage;
        this.cutNarr = lines[stage - 1];
      }
    } else if (this.cutT < 15.2) {
      const u = (this.cutT - 13.4) / 1.8;
      const ease = u * u * (3 - 2 * u);
      this.renderer.domElement.style.filter = '';
      this.cutEye = 0;
      this.cutNarr = '';
      const sy = getBaseHeight(-2, 54);
      this.camera.position.set(-2, sy + 0.28 + ease * 1.44, 54);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(0.08 * (1 - ease) - 0.05 * ease, 0.58, Math.sin(u * PI) * 0.05);
    } else {
      this.endCutscene();
    }
  }

  private startSleep(sh: { x: number; z: number; a?: number }): void {
    if (this.clock < 18 && this.clock > 5) return this.say('Tidur hanya bisa sore atau malam (18:00 - 05:00).');
    if (this.sleepSeq.active) return;
    this.sleepSeq = {
      active: true,
      t: 0,
      slept: false,
      wasFirst: this.first,
      yaw0: this.yaw,
      pitch0: this.pitch,
      sx: sh.x,
      sz: sh.z,
      sy: getTerrainHeight(sh.x, sh.z, this.zone),
      sa: sh.a || 0,
    };
    this.clearInputs();
    this.say('Merebahkan diri untuk tidur...');
  }

  private updateSleep(dt: number): void {
    const ss = this.sleepSeq;
    ss.t += dt;
    const t = ss.t;
    if (t < 3.0) {
      const u = t / 3.0;
      const ease = u * u * (3 - 2 * u);
      this.cutEye = smoothstep(0.25, 0.98, u);
      this.cutFade = smoothstep(0.62, 1.0, u);
      if (ss.wasFirst) {
        this.heroRig.g.visible = false;
        this.fppGroup.visible = false;
        this.camera.position.set(this.P.x, lerp(ss.sy + 1.72, ss.sy + 0.4, ease), this.P.z);
        this.camera.rotation.set(lerp(ss.pitch0, -0.28, ease), ss.yaw0, lerp(0, 0.52, ease));
      } else {
        this.heroRig.g.visible = true;
        this.fppGroup.visible = false;
        this.heroRig.g.position.set(ss.sx, ss.sy + lerp(0, 0.22, ease), ss.sz);
        this.heroRig.g.rotation.set(lerp(0, -PI / 2, ease), ss.sa, 0);
        const ang = ss.sa + PI * 0.45 + ease * 0.35;
        this.camera.position.set(ss.sx + Math.sin(ang) * 4.4, ss.sy + lerp(2.4, 1.35, ease), ss.sz + Math.cos(ang) * 4.4);
        this.camera.lookAt(ss.sx, ss.sy + 0.35, ss.sz);
      }
    } else if (t < 4.1) {
      this.cutEye = 1;
      this.cutFade = 1;
      if (!ss.slept) {
        ss.slept = true;
        if (this.clock > 12) this.day++;
        this.clock = 7.0;
        this.setWeather('cerah');
        this.vitals.hp = Math.min(100, this.vitals.hp + 35);
        this.vitals.food = Math.max(0, this.vitals.food - 15);
        this.vitals.water = Math.max(0, this.vitals.water - 15);
        this.vitals.sta = 100;
        this.vitals.temp = 36.8;
        this.saveGame();
        this.cutNarr = `Hari ${this.day} — Pagi tiba...`;
      }
    } else if (t < 7.2) {
      const u = (t - 4.1) / 3.1;
      const ease = u * u * (3 - 2 * u);
      this.cutEye = 1 - smoothstep(0, 0.78, u);
      this.cutFade = Math.max(0, 1 - u * 2.1);
      if (u > 0.45) this.cutNarr = '';
      if (ss.wasFirst) {
        this.heroRig.g.visible = false;
        this.fppGroup.visible = u > 0.55;
        this.camera.position.set(this.P.x, lerp(ss.sy + 0.4, ss.sy + 1.72, ease), this.P.z);
        this.camera.rotation.set(lerp(-0.28, -0.06, ease), ss.yaw0, lerp(0.52, 0, ease));
      } else {
        this.heroRig.g.visible = true;
        this.fppGroup.visible = false;
        const stand = smoothstep(0.52, 1.0, u);
        this.heroRig.g.position.set(ss.sx, ss.sy + lerp(0.22, 0, stand), ss.sz);
        this.heroRig.g.rotation.set(lerp(-PI / 2, 0, stand), ss.sa, 0);
        const ang = ss.sa + PI * 0.45 + lerp(0.35, 0, ease);
        this.camera.position.set(ss.sx + Math.sin(ang) * 4.4, ss.sy + lerp(1.35, 2.35, ease), ss.sz + Math.cos(ang) * 4.4);
        this.camera.lookAt(ss.sx, ss.sy + lerp(0.35, 1.45, ease), ss.sz);
      }
    } else {
      ss.active = false;
      this.cutEye = 0;
      this.cutFade = 0;
      this.cutNarr = '';
      this.P.y = this.getWalkHeight(this.P.x, this.P.z);
      this.yaw = ss.yaw0;
      this.pitch = ss.pitch0;
      this.first = ss.wasFirst;
      this.heroRig.g.visible = !this.first;
      this.fppGroup.visible = this.first;
      this.say('Selamat pagi! Progres tersimpan.');
    }
  }

  // ---------- WEATHER ----------
  private setWeather(st: WeatherId, announce = false): void {
    this.wxState = st;
    const m = WX_META[st];
    this.wxTimer = R(m.dur[1], m.dur[0]);
    if (announce) {
      if (st === 'mendung') this.say(this.wxDir > 0 ? 'Langit mulai mendung dan angin mengencang...' : 'Awan mendung perlahan menipis...');
      else if (st === 'gerimis') this.say('Gerimis tipis mulai turun.');
      else if (st === 'deras') this.say('Hujan turun semakin deras!');
      else if (st === 'badai') this.say('Badai petir datang! Segera cari tempat berteduh.');
      else if (st === 'cerah') this.say('Langit kembali cerah.');
    }
  }

  private updateWeather(dt: number): void {
    if ((this.wxTimer -= dt) < 0) {
      const idx = WX_ORDER.indexOf(this.wxState);
      if (this.wxState === 'cerah') {
        this.wxDir = 1;
        this.setWeather('mendung', true);
      } else if (this.wxState === 'badai') {
        this.wxDir = -1;
        this.setWeather('deras', true);
      } else {
        if (this.wxDir > 0 && (this.wxState === 'gerimis' || this.wxState === 'deras') && Math.random() < 0.26) this.wxDir = -1;
        this.setWeather(WX_ORDER[cl(idx + this.wxDir, 0, WX_ORDER.length - 1)], true);
      }
    }
    const tgt = WX_META[this.wxState];
    this.overcastAmt = lerp(this.overcastAmt, tgt.over, Math.min(1, dt * 0.18));
    this.rainAmt = lerp(this.rainAmt, tgt.rain, Math.min(1, dt * 0.22));
    this.windAmt = lerp(this.windAmt, tgt.wind, Math.min(1, dt * 0.2));

    if (this.wxState === 'badai' && this.rainAmt > 0.68) {
      this.thunderT -= dt;
      if (this.thunderT <= 0) {
        this.thunderT = R(13, 5.5);
        this.lightningAmt = 1.0;
        this.boltL.position.set(this.P.x + R(50, -50), 48, this.P.z + R(50, -50));
        this.addShake(0.06, 0.18);
        setTimeout(() => this.audio.playThunder(), R(420, 90));
      }
    }
    if (this.lightningAmt > 0) {
      this.lightningAmt = Math.max(0, this.lightningAmt - dt * 2.8);
      this.boltL.intensity = this.lightningAmt * 6.5;
    } else {
      this.boltL.intensity = 0;
    }

    for (const a of this.fires) {
      if (this.rainAmt > 0.35 && a.on && a.zone === 'base' && !this.roofed(a.x, a.z)) {
        if ((a.wet += dt * this.rainAmt) > 9.5) {
          a.on = false;
          this.say('Api unggun padam terkena hujan!');
        }
      } else {
        a.wet = Math.max(0, a.wet - dt * 0.5);
      }
    }
  }

  // ---------- SIMULATION TICK ----------
  private updateGameplay(dt: number, now: number): void {
    this.clock += (dt * 24) / 520;
    if (this.clock >= 24) {
      this.clock -= 24;
      this.day++;
      if (this.zone === 'base') this.scatter(0.6);
    }

    if (this.zone === 'base') {
      for (const hb of this.world.herbs) {
        if (hb.picked && (hb.respawn -= dt) <= 0) {
          hb.picked = false;
          hb.g.visible = true;
        }
      }
      for (const d of this.doors) {
        d.ang = lerp(d.ang, d.open ? -PI * 0.52 : 0, Math.min(1, dt * 10));
        d.pivot.rotation.y = d.ang;
      }
    }

    const injured = this.vitals.hp < 65 || this.vitals.limp;
    let mx = this.joy.x + (this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0);
    let my = this.joy.y + (this.keys.KeyS ? 1 : 0) - (this.keys.KeyW ? 1 : 0);
    // Support Arrow keys too
    if (this.keys.ArrowRight) mx += 1;
    if (this.keys.ArrowLeft) mx -= 1;
    if (this.keys.ArrowDown) my += 1;
    if (this.keys.ArrowUp) my -= 1;
    const len = this.down > 0 ? 0 : Math.min(1, Math.hypot(mx, my));
    const moving = len > 0.1;

    const inRiverWater = this.zone === 'base' && isFreshRiver(this.P.x, this.P.z, this.zone) && this.P.y < -0.05;
    const inSea = isInOcean(this.P.x, this.P.z, this.zone);
    const swimming = isDeepOceanSwim(this.P.x, this.P.z, this.zone);

    if (this.vitals.sta < 2 || injured) this.run = false;
    else this.run = moving && !swimming && (this.keys.ShiftLeft || this.keys.ShiftRight || this.sprintToggle || Math.hypot(this.joy.x, this.joy.y) > 0.95);

    const speed = moving
      ? (swimming ? 2.9 : this.run ? 6.5 : 3.5) * len * (injured ? 0.62 : 1) * (inRiverWater ? 0.72 : inSea && !swimming ? 0.78 : 1)
      : 0;
    let gone = 0;
    if (moving) {
      const a = Math.atan2(mx, my) + this.yaw;
      const ox = this.P.x;
      const oz = this.P.z;
      const lim = this.zone === 'exp' ? 76 : 112;
      let nx = cl(this.P.x + Math.sin(a) * speed * dt, -lim, lim);
      let nz = cl(this.P.z + Math.cos(a) * speed * dt, -lim, lim);
      if (this.zone === 'base' && nz > coastZ(nx) + 20) nz = oz;
      const pos = { x: nx, z: nz };
      this.resolveCollisions(pos, 0.36);
      this.P.x = pos.x;
      this.P.z = pos.z;
      gone = Math.hypot(this.P.x - ox, this.P.z - oz);
      if (!this.fishing && this.swing <= 0) {
        const df = a - this.P.face;
        this.P.face += Math.atan2(Math.sin(df), Math.cos(df)) * Math.min(1, dt * 12);
      } else {
        this.fishing = null;
      }
    }
    if (this.first) this.P.face = this.yaw + PI;

    const gy = this.getWalkHeight(this.P.x, this.P.z);
    if (swimming) {
      const surf = -1.05 + Math.sin(now * 2.6 + this.P.x * 0.3) * 0.06;
      this.P.y += (surf - this.P.y) * Math.min(1, dt * 7);
      this.P.vy = 0;
      this.wasAir = false;
      this.maxFallVy = 0;
      this.swimPhase += dt * (moving ? 6.5 : 2.2);
      if (moving && Math.random() < dt * 7) this.spawnP(this.P.x + R(0.35, -0.35), -0.26, this.P.z + R(0.35, -0.35), 'foam', R(0.8, -0.8), R(1.2, 0.4), R(0.8, -0.8), 0.45, 0.8);
      if (Math.random() < dt * 1.6 && moving) this.audio.snd(1100, 0.22, 0.35, 'lowpass');
    } else {
      this.P.vy -= 16 * dt;
      this.P.y += this.P.vy * dt;
      if (this.P.y > gy + 0.15) {
        this.wasAir = true;
        if (this.P.vy < this.maxFallVy) this.maxFallVy = this.P.vy;
      }
      if (this.P.y <= gy) {
        this.P.y = gy;
        if (this.wasAir && this.maxFallVy < -9.5) this.damagePlayer(10, 'Terjatuh dari ketinggian!', true);
        this.P.vy = 0;
        this.wasAir = false;
        this.maxFallVy = 0;
      }
      if (inSea && moving && Math.random() < dt * 6) this.spawnP(this.P.x + R(0.3, -0.3), -0.26, this.P.z + R(0.3, -0.3), 'foam', R(0.7, -0.7), R(1.0, 0.3), R(0.7, -0.7), 0.4, 0.65);
      if (inRiverWater && moving && Math.random() < dt * 4) this.spawnRipple(this.P.x, this.P.z, 0.38);
    }

    if (this.run) this.gainXp('lari', dt * 0.2);

    const underRoof = this.roofed(this.P.x, this.P.z);
    const nearFire = this.nearFire();
    const vRes = stepVitals(this.vitals, {
      dt,
      clock: this.clock,
      weather: this.wxState,
      rainAmt: this.rainAmt,
      zone: this.zone,
      nearFire,
      holdingTorch: this.tool === 4,
      underRoof,
      inWater: inRiverWater || inSea,
      hasArmor: this.gear.armor,
      hasHat: this.gear.hat,
      running: this.run,
      swimming,
      moving,
      runLevel: this.skillLv('lari'),
      diff: this.settings.diff,
    });
    this.lastCold = vRes.cold;
    if (vRes.infectedNow) {
      this.say('Luka Anda mengalami INFEKSI! Buat Jamu Kunyit Jahe di Api Unggun.');
      this.audio.tone(190, 0.35, 90, 'sawtooth', 0.4);
    }
    if (this.vitals.inf) {
      this.infTickT += dt;
      if (this.infTickT >= 2) {
        this.infTickT -= 2;
        this.vitals.hp = Math.max(0, this.vitals.hp - 0.5);
      }
    } else this.infTickT = 0;

    if (this.smokeHazeT > 0) this.smokeHazeT -= dt;
    if (injured && moving && !swimming) {
      this.limpBreathT -= dt;
      if (this.limpBreathT <= 0) {
        this.limpBreathT = R(4.0, 3.1);
        this.audio.playBreathGroan(this.vitals.hp < 35);
      }
    }

    if (this.zone === 'base') this.updateWeather(dt);

    if (this.vitals.hp <= 0) {
      if (!this.net.conns.length || this.zone === 'exp') this.die();
      else {
        if (!this.down) {
          this.down = 30;
          this.fishing = null;
          this.addLog(`[${this.playerName}] tumbang!`);
        }
        this.down -= dt;
        this.say(`TUMBANG (${Math.ceil(this.down)}s) — Tunggu teman menolong!`);
        if (this.down <= 0) this.die();
      }
    }

    // Footstep sound by surface
    const step = Math.floor(this.phase / PI);
    this.phase += gone * (this.run ? 1.85 : injured ? 2.2 : 2.65);
    if (!swimming && Math.floor(this.phase / PI) !== step && this.P.y <= gy + 0.12) {
      this.audio.snd(inRiverWater || inSea ? 1350 : this.run ? 560 : 390, inRiverWater || inSea ? 0.18 : 0.09, 0.5, 'lowpass');
    }

    // Hero character animation
    let actU = 0;
    let actSin = 0;
    if (this.actAnim.t > 0) {
      this.actAnim.t = Math.max(0, this.actAnim.t - dt);
      actU = 1 - this.actAnim.t / this.actAnim.dur;
      actSin = Math.sin(actU * PI);
    }

    const air = !swimming && this.P.y > gy + 0.12;
    const amp = moving ? (this.run ? 0.92 : injured ? 0.44 : 0.55) : 0;
    const limpBob = injured && moving && !swimming ? Math.max(0, Math.sin(this.phase)) * 0.08 : 0;
    const limpRoll = injured && moving && !swimming ? Math.max(0, Math.sin(this.phase)) * 0.11 : 0;
    const bendAct = this.actAnim.type === 'pick' || this.actAnim.type === 'drink' ? actSin * 0.38 : 0;

    this.heroRig.g.position.set(
      this.P.x,
      this.P.y + (swimming ? 0 : moving ? Math.abs(Math.cos(this.phase)) * 0.05 - limpBob : Math.sin(now * 2) * 0.008),
      this.P.z,
    );
    this.heroRig.g.rotation.order = 'YXZ';
    this.heroRig.g.rotation.y = this.P.face;
    this.heroRig.g.rotation.x = this.down > 0 ? -PI / 2 : swimming ? (moving ? 0.92 : 0.35) : (injured && moving ? 0.09 : 0) + bendAct;
    this.heroRig.g.rotation.z = this.down > 0 ? 0 : limpRoll;
    this.heroRig.g.visible = !this.first;
    this.fppGroup.visible = this.first;
    this.heroRig.shadow.visible = !swimming && this.P.y < gy + 1.5;

    if (swimming) {
      this.heroRig.legs.forEach((l, i) => {
        l.a.rotation.x = Math.sin(this.swimPhase * 1.6 + i * PI) * 0.45;
        l.k.rotation.x = 0.3 + Math.max(0, Math.cos(this.swimPhase * 1.6 + i * PI)) * 0.4;
      });
      this.heroRig.arms.forEach((a, i) => {
        a.a.rotation.x = -1.5 + Math.sin(this.swimPhase + i * PI) * (moving ? 0.95 : 0.35);
        a.e.rotation.x = -0.45;
      });
    } else {
      this.heroRig.legs.forEach((l, i) => {
        const s = Math.sin(this.phase + i * PI);
        if (injured && i === 1) {
          l.a.rotation.x = air ? -0.35 : s * amp * 0.38 + 0.12;
          l.k.rotation.x = air ? 0.7 : 0.22 + Math.max(0, -s) * 0.25;
        } else {
          l.a.rotation.x = air ? -0.55 + i * 0.75 : s * amp;
          l.k.rotation.x = air ? 1 : Math.max(0, -Math.cos(this.phase + i * PI)) * amp * 1.5;
        }
      });
      this.heroRig.arms.forEach((a, i) => {
        const s = Math.sin(this.phase + i * PI);
        a.a.rotation.x = -s * amp * 0.75;
        a.e.rotation.x = this.run ? -1.1 : -0.2;
      });
      if (this.tool === 7) {
        this.heroRig.arms[0].a.rotation.x = -1.45;
        this.heroRig.arms[0].e.rotation.x = -0.1;
      } else if (this.tool) {
        this.heroRig.arms[0].a.rotation.x = -0.5;
        this.heroRig.arms[0].e.rotation.x = -0.4;
      }
      if (this.actAnim.t > 0) {
        if (this.actAnim.type === 'pick') {
          this.heroRig.arms[0].a.rotation.x = -1.1 * actSin;
          this.heroRig.arms[0].e.rotation.x = -0.15;
        } else if (this.actAnim.type === 'drink') {
          this.heroRig.arms[0].a.rotation.x = -1.35 * actSin;
          this.heroRig.arms[0].e.rotation.x = -0.85 * actSin;
        } else if (this.actAnim.type === 'eat' || this.actAnim.type === 'bandage') {
          this.heroRig.arms[0].a.rotation.x = -1.55 * actSin;
          this.heroRig.arms[0].e.rotation.x = -1.15 * actSin;
          if (this.actAnim.type === 'bandage') {
            this.heroRig.arms[1].a.rotation.x = -1.05 * actSin;
            this.heroRig.arms[1].e.rotation.x = -0.7 * actSin;
          }
        }
      }
    }

    // Tool swing & FPP animations
    let fppSwX = 0;
    let fppSwY = 0;
    let fppSwZ = 0;
    let fppPosX = 0.34;
    let fppPosY = -0.35;
    let fppPosZ = -0.58;
    if (this.swing > 0) {
      this.swing -= dt;
      const k = 1 - this.swing / 0.46;
      if (this.tool !== 7) {
        if (k < 0.34) {
          const u = k / 0.34;
          this.heroRig.arms[0].a.rotation.x = -0.5 - u * 2.45;
          this.heroRig.arms[0].a.rotation.z = u * 0.28;
          fppSwX = u * 0.65;
          fppSwY = u * 0.25;
          fppSwZ = u * 0.32;
          fppPosY += u * 0.14;
          fppPosZ += u * 0.06;
        } else if (k < 0.68) {
          const u = (k - 0.34) / 0.34;
          const e = u * u;
          this.heroRig.arms[0].a.rotation.x = -2.95 + e * 2.75;
          this.heroRig.arms[0].a.rotation.z = 0.28 - e * 0.65;
          fppSwX = 0.65 - e * 1.65;
          fppSwY = 0.25 - e * 0.55;
          fppSwZ = 0.32 - e * 0.75;
          fppPosX -= e * 0.18;
          fppPosY = -0.21 - e * 0.16;
          fppPosZ = -0.52 - e * 0.18;
        } else {
          const u = (k - 0.68) / 0.32;
          this.heroRig.arms[0].a.rotation.x = -0.2 - u * 0.3;
          this.heroRig.arms[0].a.rotation.z = -0.37 + u * 0.37;
          fppSwX = -1.0 * (1 - u);
          fppSwY = -0.3 * (1 - u);
          fppSwZ = -0.43 * (1 - u);
        }
      } else {
        const rec = Math.sin(k * PI);
        fppSwX = rec * 0.28;
        fppPosZ += rec * 0.09;
      }
      if (k > 0.5 && !this.hitDone) {
        this.hitDone = true;
        this.strike();
      }
    } else {
      this.heroRig.arms[0].a.rotation.z = 0;
    }

    let camDrinkPitch = 0;
    if (this.actAnim.t > 0) {
      if (this.actAnim.type === 'pick') {
        fppPosZ -= actSin * 0.26;
        fppPosY -= actSin * 0.14;
        fppSwX -= actSin * 0.38;
      } else if (this.actAnim.type === 'drink') {
        camDrinkPitch = -actSin * 0.36;
        fppPosX -= actSin * 0.14;
        fppPosY += actSin * 0.16;
        fppSwX += actSin * 0.45;
      } else if (this.actAnim.type === 'eat') {
        fppPosX -= actSin * 0.2;
        fppPosY += actSin * 0.18;
        fppSwX += actSin * 0.35;
      } else if (this.actAnim.type === 'bandage') {
        fppPosX -= actSin * 0.24;
        fppPosY += actSin * 0.1;
        fppSwZ += actSin * 0.65;
      }
    }

    const breath = Math.sin(now * 1.85) * 0.01;
    const walkBobY = moving && !swimming ? Math.abs(Math.sin(this.phase)) * (this.run ? 0.055 : 0.028) : 0;
    const walkBobX = moving && !swimming ? Math.cos(this.phase) * (this.run ? 0.028 : 0.014) : 0;
    this.fppGroup.position.set(fppPosX + walkBobX * 0.45, fppPosY + breath * 0.9, fppPosZ);
    this.fppGroup.rotation.set(fppSwX + breath * 0.5, fppSwY, fppSwZ + Math.sin(now * 1.3) * 0.012);

    if (this.muzT > 0) {
      this.muzT -= dt;
      if (this.muzT <= 0) {
        this.muzL.intensity = 0;
        this.heldTools[7].forEach((m) => {
          if (m.userData.muz) m.userData.muz.visible = false;
        });
      }
    }

    let shX = 0;
    let shY = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const s = this.shakeMag * (this.shakeT / 0.18);
      shX = (Math.random() * 2 - 1) * s;
      shY = (Math.random() * 2 - 1) * s;
    }

    // Smooth damped camera positioning
    this._vHead.set(this.P.x, this.P.y + (swimming ? 1.25 : 1.72 - limpBob * 1.1 + walkBobY + (this.first ? breath * 0.75 : 0)), this.P.z);
    this._vDir.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    if (this.first) {
      this.camera.position.set(this._vHead.x + shX, this._vHead.y + shY, this._vHead.z);
    } else {
      this._vA.copy(this._vHead).addScaledVector(this._vDir, -4.8);
      this._vA.x += shX;
      this._vA.y = Math.max(this._vA.y + shY, getTerrainHeight(this._vA.x, this._vA.z, this.zone) + 0.5, -0.05);
      this.camera.position.lerp(this._vA, 1 - Math.exp(-16 * dt));
    }
    const fppRoll = (this.vitals.pois > 0 ? Math.sin(now * 3) * 0.035 : 0) + (this.first && injured && moving ? Math.sin(this.phase) * 0.038 : 0);
    const fppPitch = (this.vitals.pois > 0 ? Math.sin(now * 5) * 0.015 : 0) + camDrinkPitch;
    this.camera.rotation.set(this.pitch + fppPitch + shY * 0.35, this.yaw + shX * 0.25, fppRoll);

    // Auto-transparent roofs when player/camera is beneath them in TPP
    if (this.zone === 'base' && this.roofs.length) {
      for (const r of this.roofs) {
        const c = Math.cos(r.a);
        const s = Math.sin(r.a);
        const plx = (this.P.x - r.x) * c - (this.P.z - r.z) * s;
        const plz = (this.P.x - r.x) * s + (this.P.z - r.z) * c;
        const underP = Math.abs(plx) < 1.68 && Math.abs(plz) < 1.68 && this.P.y < r.y + 0.45;
        const targetOp = !this.first && underP ? 0.24 : 1.0;
        r.mat.opacity = lerp(r.mat.opacity, targetOp, Math.min(1, dt * 8.5));
        r.beamMat.opacity = r.mat.opacity;
      }
    }

    // Wildlife AI
    this.updateWildlife(dt, now, moving);
    this.updateRiverFish(dt, now);
    this.updateBandits(dt);
    this.updateFishing(dt, now);

    // Expedition extraction ring
    if (this.zone === 'exp') {
      const ed = Math.hypot(this.P.x - LANDMARKS.extractLighthouse.x, this.P.z - LANDMARKS.extractLighthouse.z);
      if (ed < 6.4) {
        this.extTimer += dt;
        if (this.extTimer >= 10) {
          this.extTimer = 0;
          this.saveGame();
          this.switchZone('base', 'Ekstraksi berhasil! Semua loot aman dibawa pulang.');
          this.audio.tone(520, 0.3, 920);
        }
      } else {
        this.extTimer = Math.max(0, this.extTimer - dt * 1.5);
      }
      if (Math.random() < dt * 7) {
        const sp = this.world.extSmokePos;
        this.spawnP(sp.x, sp.y, sp.z, 'gsmoke', R(0.5, -0.5), R(3.6, 2.2), R(0.5, -0.5), 2.2, 1.6);
      }
      this.world.extLight.intensity = 3.5 + Math.sin(now * 6) * 1.8;
      this.world.extRingMat.opacity = 0.32 + Math.sin(now * 5) * 0.2;
      this.world.lighthouseBeam.rotation.y += dt * 0.9;
    }

    if (this.place) this.updatePlacePreview();

    // Falling trees
    for (let i = this.falling.length; i--; ) {
      const a = this.falling[i];
      a.t += dt;
      a.g.quaternion.setFromAxisAngle(a.axis, Math.min(1, (a.t / 1.55) ** 2) * (PI / 2));
      if (a.t > 2.1) {
        this.world.baseWorld.remove(a.g);
        this.falling.splice(i, 1);
        this.audio.snd(150, 0.5, 0.9, 'lowpass');
        this.dropItem(a.o.t === 2 ? 'Bambu' : 'Kayu', a.o, 3);
        this.dropItem('Daun', a.o, 2);
        if (a.o.t === 2) this.dropItem('Serat', a.o, 2);
        if (a.o.t === 1) this.dropItem('Kelapa', a.o, 2);
      }
    }

    // Projectiles
    for (let i = this.arrows.length; i--; ) {
      const a = this.arrows[i];
      const q = a.m.position;
      a.t -= dt;
      a.v.y -= 7 * dt;
      q.addScaledVector(a.v, dt);
      a.m.quaternion.setFromUnitVectors(this._upVec, this._vA.copy(a.v).normalize());
      let hitObj = false;
      if (this.zone === 'base') {
        const b = this.beasts.find((b) => b.hp > 0 && b.g.visible && Math.hypot(q.x - b.g.position.x, q.z - b.g.position.z) < ANIMAL_SPECS[b.k].r + 0.2 && Math.abs(q.y - (b.g.position.y + 0.7)) < 1.1);
        if (b) {
          this.hurtBeast(b, 3);
          hitObj = true;
        }
      } else {
        const b = this.bandits.find((b) => b.alive && Math.hypot(q.x - b.rig.g.position.x, q.z - b.rig.g.position.z) < 0.75 && Math.abs(q.y - (b.rig.g.position.y + 1.0)) < 1.1);
        if (b) {
          this.hurtBandit(b, 3);
          hitObj = true;
        }
      }
      if (hitObj || a.t < 0 || q.y < getTerrainHeight(q.x, q.z, this.zone)) {
        if (!hitObj) this.dropItem('Anak Panah', q, 1, 0);
        this.scene.remove(a.m);
        this.arrows.splice(i, 1);
      }
    }

    for (let i = this.bullets.length; i--; ) {
      const a = this.bullets[i];
      const q = a.m.position;
      a.t -= dt;
      q.addScaledVector(a.v, dt);
      let stop = a.t <= 0 || q.y < getTerrainHeight(q.x, q.z, this.zone);
      if (a.isEnemy) {
        if (Math.hypot(q.x - this.P.x, q.z - this.P.z) < 0.75 && Math.abs(q.y - (this.P.y + 1.0)) < 1.1) {
          this.damagePlayer(DIFFICULTY[this.settings.diff].banditDmg, 'Tertembak bandit!', true);
          stop = true;
        }
      } else if (this.zone === 'exp') {
        const b = this.bandits.find((b) => b.alive && Math.hypot(q.x - b.rig.g.position.x, q.z - b.rig.g.position.z) < 0.8 && Math.abs(q.y - (b.rig.g.position.y + 1.0)) < 1.2);
        if (b) {
          this.hurtBandit(b, 3);
          stop = true;
        }
      } else {
        const b = this.beasts.find((b) => b.hp > 0 && b.g.visible && Math.hypot(q.x - b.g.position.x, q.z - b.g.position.z) < ANIMAL_SPECS[b.k].r + 0.25 && Math.abs(q.y - (b.g.position.y + 0.7)) < 1.2);
        if (b) {
          this.hurtBeast(b, 4);
          stop = true;
        }
      }
      if (stop) {
        a.m.parent?.remove(a.m);
        this.bullets.splice(i, 1);
      }
    }

    // Campfire lights & smoke
    let nearF: typeof this.fires[0] | null = null;
    let nd = 1e9;
    for (const a of this.fires) {
      if (a.zone !== this.zone) continue;
      a.fl.visible = a.on;
      if (!a.on) continue;
      const d = Math.hypot(a.x - this.P.x, a.z - this.P.z);
      a.fl.scale.set(1, 1 + Math.sin(now * 13 + a.x) * 0.18 + R(0.08), 1);
      if (Math.random() < dt * 2.5 && d < 32) {
        this.spawnP(a.x + R(0.2, -0.2), a.y + 0.8, a.z + R(0.2, -0.2), 'smoke', R(0.3, -0.3) + this.windAmt * 0.8, R(1.6, 0.9), R(0.3, -0.3), 1.5, 0.8);
      }
      if (d < nd) {
        nd = d;
        nearF = a;
      }
    }
    if (nearF) this.fireL.position.set(nearF.x, nearF.y + 1.1, nearF.z);
    this.fireL.intensity = nearF ? 2.8 + Math.sin(now * 17) * 0.3 : 0;
    this.torchL.position.set(this.P.x + Math.sin(this.P.face) * 0.6, this.P.y + 2, this.P.z + Math.cos(this.P.face) * 0.6);
    this.torchL.intensity = this.tool === 4 ? 2.4 + R(0.3) : 0;

    // Audio ambience update
    this.audio.updateAmbience(dt, now, {
      riverLevel: this.zone === 'base' && isFreshRiver(this.P.x, this.P.z, this.zone) ? cl(1 - Math.abs(this.P.x - riverX(this.P.z)) / 18, 0, 1) * 0.22 : 0,
      seaLevel: this.zone === 'base' ? cl((this.P.z - (coastZ(this.P.x) - 38)) / 35, 0, 1) * 0.26 : 0.12,
      fireLevel: cl(1 - nd / 10, 0, 1),
      rainAmt: this.zone === 'base' ? this.rainAmt : 0,
      windAmt: this.windAmt,
      clock: this.clock,
      isBase: this.zone === 'base',
      sleeping: this.sleepSeq.active,
    });
  }

  private updateWildlife(dt: number, now: number, moving: boolean): void {
    if (this.zone !== 'base') return;
    const maxRatio = DIFFICULTY[this.settings.diff].beastMul * (this.settings.gfx === 'LOW' ? 0.75 : 1);
    const visDist = this.settings.gfx === 'LOW' ? 44 : 64;
    this.beasts.forEach((a, idx) => {
      const spec = ANIMAL_SPECS[a.k];
      if (idx % 10 >= Math.ceil(10 * maxRatio)) {
        a.g.visible = false;
        return;
      }
      const q = a.g.position;
      if (a.hp <= 0) {
        if ((a.dead -= dt) < 0) this.spawnBeast(a);
        return;
      }
      const dx = this.P.x - q.x;
      const dz = this.P.z - q.z;
      const d = Math.hypot(dx, dz);
      a.g.visible = d < visDist;
      if (d > visDist + 14) return;
      a.t -= dt;
      a.cd -= dt;
      if (a.hissCd > 0) a.hissCd -= dt;

      if (a.k === 'babi') {
        if (this.roofed(this.P.x, this.P.z)) a.angry = 0;
        else if (d < DIFFICULTY[this.settings.diff].aggro) a.angry = Math.max(a.angry, 1);
      } else if (a.k === 'ular') {
        if (this.roofed(this.P.x, this.P.z)) a.angry = 0;
        else if (d < 5.2 && d >= 2.6 && a.hissCd <= 0) {
          this.audio.playHiss();
          a.hissCd = 3.2;
          this.say('Ular hutan mendesis! Mundur atau serang.');
        } else if (d < 3.0) a.angry = Math.max(a.angry, 2.5);
      }

      if (spec.kind === 'passive' && moving && d < spec.hear * (this.run ? 1.5 : 1)) a.flee = 3.5;

      if (a.angry > 0) {
        a.angry -= dt;
        a.dir = Math.atan2(dx, dz);
        a.sp = spec.v;
        if (d < (a.k === 'ular' ? 1.35 : 1.45) && a.cd <= 0) {
          if (a.k === 'ular') {
            this.damagePlayer(8, 'Digigit ular berbisa!', false);
            if (Math.random() < 0.85) {
              this.vitals.pois = 35;
              this.audio.playGurgle();
              this.say('Racun ular menyebar! Racik Jamu Kunyit Jahe.');
            }
            this.audio.playHiss();
            a.cd = 1.9;
          } else if (a.k === 'biawak') {
            this.damagePlayer(10, 'Digigit biawak!', true);
            a.cd = 1.6;
          } else {
            this.damagePlayer(12, 'Diseruduk babi hutan!', true);
            a.cd = 1.5;
          }
        }
      } else if (a.flee > 0) {
        a.flee -= dt;
        a.dir = Math.atan2(-dx, -dz) + (a.k === 'ayam' || a.k === 'kelinci' ? Math.sin(now * 7) * 1.1 : 0);
        a.sp = spec.v;
      } else if (a.t < 0) {
        a.t = R(5, 2);
        a.dir = R(7);
        a.sp = Math.random() < 0.45 ? 0 : spec.v * 0.24;
      }

      const nx = q.x + Math.sin(a.dir) * a.sp * dt;
      const nz = q.z + Math.cos(a.dir) * a.sp * dt;
      const minRiv = a.k === 'biawak' ? riverW(nz) + 0.2 : riverW(nz) + 1.2;
      if (getBaseHeight(nx, nz) < 0.25 || Math.abs(nx - riverX(nz)) < minRiv || Math.abs(nx) > 105 || nz < -105 || nz > coastZ(nx) - 2) {
        a.dir += PI * 0.65;
      } else {
        const tmp = { x: nx, z: nz };
        if (this.resolveCollisions(tmp, spec.r * 0.58)) a.dir += PI * 0.55;
        q.x = tmp.x;
        q.z = tmp.z;
      }
      a.step += a.sp * dt * (a.k === 'kelinci' ? 5.5 : 4);
      const hop = a.k === 'kelinci' && a.sp > 0.2 ? Math.abs(Math.sin(a.step)) * 0.24 : 0;
      q.y = getBaseHeight(q.x, q.z) + hop;
      a.g.rotation.y = a.dir + (a.k === 'kepiting' ? PI / 2 : 0);

      if (a.k === 'ular' && a.segs) {
        a.segs.forEach((sg, i) => {
          const coil = a.angry > 0 && d < 5.2;
          sg.position.x = Math.sin(now * (coil ? 10 : 5) + i * 0.95) * (a.sp > 0.1 ? 0.12 : 0.04);
          sg.position.y = 0.08 + (coil && i === 0 ? 0.24 : 0);
        });
      } else {
        a.legs.forEach((l, i) => {
          const w = a.sp ? Math.sin(a.step + (i % 3 & 1 || i === 2 ? PI : 0)) * 0.58 : 0;
          if (a.k === 'kepiting' || a.k === 'biawak') l.rotation.z = w * 0.55;
          else l.rotation.x = w;
        });
        if (a.tail) a.tail.rotation.y = Math.sin(a.step * 0.9 + now * 1.5) * (a.sp ? 0.32 : 0.1);
      }
      if (a.head && a.k !== 'ular') {
        a.head.rotation.x = !a.sp && (a.k === 'rusa' || a.k === 'ayam' || a.k === 'kelinci') ? 0.85 + Math.sin(now * 3) * 0.14 : 0;
      }
    });
  }

  private updateRiverFish(dt: number, now: number): void {
    if (this.zone !== 'base') return;
    const maxD = this.settings.gfx === 'LOW' ? 42 : 65;
    for (const f of this.riverFish) {
      f.z += f.spd * dt;
      if (f.z > 50) f.z = -98;
      if (f.z < -102) f.z = 48;
      const rx = riverX(f.z) + f.off + Math.sin(now * 1.1 + f.ph) * 0.35;
      const d = Math.hypot(rx - this.P.x, f.z - this.P.z);
      f.g.visible = d < maxD;
      if (!f.g.visible) continue;
      f.g.position.set(rx, f.depth + Math.sin(now * 2 + f.ph) * 0.05, f.z);
      const rx2 = riverX(f.z + f.spd * 0.2) + f.off;
      f.g.rotation.y = Math.atan2(rx2 - rx, f.spd * 0.2);
      f.tl.rotation.y = Math.sin(now * (8 + Math.abs(f.spd) * 2) + f.ph) * 0.48;
    }
  }

  private updateBandits(dt: number): void {
    if (this.zone !== 'exp') return;
    const aggroR = DIFFICULTY[this.settings.diff].banditAggro;
    for (const b of this.bandits) {
      if (!b.alive) continue;
      const q = b.rig.g.position;
      const dx = this.P.x - q.x;
      const dz = this.P.z - q.z;
      const d = Math.hypot(dx, dz);
      b.rig.g.visible = d < 80;
      if (b.mt > 0) {
        b.mt -= dt;
        if (b.mt <= 0 && b.muz) b.muz.visible = false;
      }
      if (d < aggroR || this.extTimer > 0) {
        if (b.state === 'patrol') b.state = 'chase';
      } else {
        b.state = 'patrol';
      }

      let mvx = 0;
      let mvz = 0;
      let spd = 0;
      if (b.state === 'patrol') {
        const tx = b.pat.x - q.x;
        const tz = b.pat.z - q.z;
        const td = Math.hypot(tx, tz);
        if (td < 1.5) b.pat.set(b.home.x + R(12, -12), 0, b.home.z + R(12, -12));
        else {
          mvx = tx / td;
          mvz = tz / td;
          spd = 1.9;
          b.dir = Math.atan2(mvx, mvz);
        }
      } else if (b.state === 'cover') {
        b.covT -= dt;
        const ang = Math.atan2(dx, dz) + b.covSide * PI * 0.5;
        mvx = Math.sin(ang);
        mvz = Math.cos(ang);
        spd = 3.4;
        b.dir = Math.atan2(dx, dz);
        if (b.covT <= 0) b.state = 'chase';
      } else {
        b.dir = Math.atan2(dx, dz);
        if (d > 12) {
          mvx = dx / d;
          mvz = dz / d;
          spd = 3.1;
        } else if (d < 6) {
          mvx = -dx / d;
          mvz = -dz / d;
          spd = 2.2;
        }
        b.cd -= dt;
        if (d < 28 && b.cd <= 0) {
          b.cd = this.settings.diff === 'hardcore' ? R(1.3, 0.7) : R(2.2, 1.2);
          const from = V3(q.x, q.y + 1.4, q.z);
          const spread = this.settings.diff === 'hardcore' ? 0.04 : this.settings.diff === 'normal' ? 0.075 : 0.11;
          const aim = V3(this.P.x - q.x, this.P.y + 1.15 - from.y, this.P.z - q.z).normalize();
          aim.x += R(spread, -spread);
          aim.y += R(spread * 0.5, -spread * 0.5);
          aim.z += R(spread, -spread);
          aim.normalize();
          this.fireBullet(from, aim, true);
          this.audio.playGunShot();
          if (b.muz) b.muz.visible = true;
          b.mt = 0.07;
        }
      }
      if (spd > 0) {
        const tmp = { x: cl(q.x + mvx * spd * dt, -72, 72), z: cl(q.z + mvz * spd * dt, -72, 72) };
        this.resolveCollisions(tmp, 0.36);
        q.x = tmp.x;
        q.z = tmp.z;
        q.y = getExpHeight(q.x, q.z);
        b.phase += spd * dt * 2.4;
        b.rig.legs.forEach((l, i) => (l.a.rotation.x = Math.sin(b.phase + i * PI) * 0.55));
        b.rig.arms[1].a.rotation.x = -Math.sin(b.phase) * 0.4;
      }
      b.rig.arms[0].a.rotation.x = b.state === 'patrol' ? -0.25 : -1.35;
      b.rig.g.rotation.y = b.dir;
    }
  }

  private updateFishing(dt: number, now: number): void {
    const f = this.fishing;
    const bite = !!(f && f.t <= 0);
    this.bob.visible = this.fishLine.visible = !!f;
    if (!f) return;
    f.age += dt;
    const was = f.t > 0;
    f.t -= dt;
    if (was && f.t <= 0) {
      this.audio.snd(700, 0.5, 0.9);
      this.spawnRipple(f.x, f.z, 0.7);
      this.say('Ikan menyambar! Tahan tombol TARIK.');
    }
    const k = Math.min(1, f.age * 2);
    this.bob.position.set(this.P.x + (f.x - this.P.x) * k, -0.2 + Math.sin(now * 3) * 0.03 + (1 - k) * 2 + (bite ? Math.sin(now * 35) * 0.08 : 0), this.P.z + (f.z - this.P.z) * k);
    const rod = this.heldTools[3][this.first ? 1 : 0];
    rod.updateWorldMatrix(true, false);
    const a = rod.localToWorld(this._vA.set(0, 1.55, 0));
    const p = this.fishLineGeo.attributes.position;
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      this._vB.copy(a).lerp(this.bob.position, u);
      this._vB.y -= Math.sin(u * PI) * (bite ? 0.1 : 0.7);
      p.setXYZ(i, this._vB.x, this._vB.y, this._vB.z);
    }
    p.needsUpdate = true;
    if (!bite) return;
    const hold = this.pulling || !!this.keys.KeyE;
    f.ten = cl(f.ten + ((hold ? 48 : -42) + Math.sin(now * 3.3) * 18) * dt, 0, 100);
    f.pg += (f.ten > 35 && f.ten < 70 ? 23 : -11) * dt;
    if (f.pg >= 100) {
      this.addItem('Ikan Mentah', 1);
      this.fishing = null;
      this.audio.snd(600, 0.4, 0.8);
      this.say('+1 Ikan Mentah!');
    } else if (f.pg <= 0 || f.ten >= 100) {
      this.fishing = null;
      this.say(f.ten >= 100 ? 'Senar putus!' : 'Ikan lepas!');
    }
  }

  private cullVegetation(now: number, dt: number): void {
    if (this.zone !== 'base') return;
    const c = this.camera.position;
    this.swayTick -= dt;
    const moved = Math.hypot(c.x - this.cullX, c.z - this.cullZ) >= 7;
    const swayRate = this.settings.gfx === 'HIGH' ? 0.035 : this.settings.gfx === 'MED' ? 0.07 : 0.14;
    const needSway = !this.isSoftwareGl && this.windAmt > 0.22 && this.swayTick <= 0;
    if (!moved && !needSway) return;
    if (moved) {
      this.cullX = c.x;
      this.cullZ = c.z;
    }
    if (needSway) this.swayTick = swayRate;

    const far = this.settings.gfx === 'LOW' ? 68 : 102;
    const swayScale = this.windAmt * (this.settings.gfx === 'LOW' ? 0.5 : 1);
    const wSpeed = 1.35 + this.windAmt * 2.4;

    this.world.types.forEach((t, ti) => {
      let n = 0;
      const doSway = !this.isSoftwareGl && t.sway > 0 && this.windAmt > 0.22;
      for (const o of this.world.objs) {
        if (o.t === ti && o.hp > 0 && Math.abs(o.x - c.x) < far && Math.abs(o.z - c.z) < far) {
          const nearSway = doSway && Math.hypot(o.x - c.x, o.z - c.z) < (this.settings.gfx === 'LOW' ? 32 : 52);
          if (nearSway) {
            const ang = Math.sin(now * wSpeed + o.ph + o.x * 0.08) * t.sway * swayScale;
            const angZ = Math.cos(now * wSpeed * 0.85 + o.ph) * t.sway * swayScale * 0.7;
            this._swayE.set(ang, 0, angZ, 'YXZ');
            this._swayQ.setFromEuler(this._swayE);
            this._swayM.compose(this._swayP.set(0, 0, 0), this._swayQ, this._swayS);
            o.ms.forEach((l, p) => {
              l.forEach((m, j) => {
                if (p === 0 && (ti === 0 || ti === 5)) {
                  t.im[p].setMatrixAt(n * l.length + j, m);
                } else {
                  this._swayTmp.copy(m).multiply(this._swayM);
                  t.im[p].setMatrixAt(n * l.length + j, this._swayTmp);
                }
              });
            });
          } else {
            o.ms.forEach((l, p) => l.forEach((m, j) => t.im[p].setMatrixAt(n * l.length + j, m)));
          }
          n++;
        }
      }
      t.im.forEach((im, p) => {
        im.count = n * t.parts[p].locals.length;
        im.instanceMatrix.needsUpdate = true;
      });
    });
  }

  // ---------- MULTIPLAYER HELPERS ----------
  private makeNameSprite() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false }));
    sp.scale.set(2, 0.75, 1);
    sp.position.y = 2.7;
    return { sp, c, tx };
  }

  private updateNameSprite(tag: { c: HTMLCanvasElement; tx: THREE.CanvasTexture }, name: string, chat?: string): void {
    const x = tag.c.getContext('2d')!;
    x.clearRect(0, 0, 256, 96);
    x.textAlign = 'center';
    x.font = 'bold 24px sans-serif';
    x.fillStyle = 'rgba(0,0,0,0.68)';
    x.fillRect(14, chat ? 4 : 52, 228, chat ? 88 : 40);
    if (chat) {
      x.fillStyle = '#f4d78b';
      x.fillText(chat, 128, 36, 216);
    }
    x.fillStyle = '#fff';
    x.fillText(name, 128, 81, 216);
    tag.tx.needsUpdate = true;
  }

  private addAvatar(id: string, name: string) {
    if (this.peers[id]) return this.peers[id];
    const rig = makeHuman(this.M, { torso: 0x3b6e5c });
    const tag = this.makeNameSprite();
    this.updateNameSprite(tag, name);
    rig.g.add(tag.sp);
    this.scene.add(rig.g);
    this.addLog(`[${name}] bergabung!`);
    return (this.peers[id] = { rig, tag, name, ph: 0, chat: 0, zone: 'base', down: false });
  }

  private removeAvatar(id: string): void {
    const a = this.peers[id];
    if (!a) return;
    this.scene.remove(a.rig.g);
    this.addLog(`[${a.name}] keluar.`);
    delete this.peers[id];
  }

  private handleNetData(m: Record<string, unknown>, c: DataConnection): void {
    if (!m || !m.t) return;
    if (m.t === 'full') {
      this.mpStatus = `Room penuh (${MAX_PLAYERS}/${MAX_PLAYERS}).`;
      try {
        c.close();
      } catch {
        // ignore
      }
      this.emitSnapshot();
      return;
    }
    if (m.t === 'init') {
      this.settings.diff = (m.diff as DifficultyId) || 'normal';
      this.clock = Number(m.clock) || 8;
      this.day = Number(m.day) || 1;
      this.boatFixed = !!m.boat;
      this.world.syncBoatVisual(this.boatFixed);
      ((m.built as Array<[string, number, number, number, number?]>) || []).forEach((b) => this.buildPiece(...b));
      ((m.cut as number[]) || []).forEach((i) => {
        if (this.world.objs[i]) this.world.objs[i].hp = 0;
      });
      this.cullX = 1e9;
      this.startCutscene();
      return;
    }
    if (m.t === 'time') {
      if (this.net.guest) {
        this.clock = Number(m.clock) || this.clock;
        this.day = Number(m.day) || this.day;
      }
      return;
    }
    if (!this.net.guest) this.net.send(m, c);
    if (m.t === 'cut' && typeof m.i === 'number' && this.world.objs[m.i]) {
      this.world.objs[m.i].hp = 0;
      this.cullX = 1e9;
    }
    if (m.t === 'b' && typeof m.n === 'string' && BUILD_ICONS[m.n]) {
      this.buildPiece(m.n, Number(m.x), Number(m.z), Number(m.a), typeof m.y === 'number' ? m.y : undefined);
    }
    if (m.t === 'door' && typeof m.i === 'number' && this.doors[m.i]) {
      this.doors[m.i].open = !!m.o;
    }
    if (typeof m.id === 'string') {
      (c as DataConnection & { pid?: string }).pid = m.id;
      const a = this.addAvatar(m.id, String(m.nm || 'Survivor').slice(0, 16));
      if (m.t === 'p') {
        const q = a.rig.g.position;
        const mv = Math.hypot(Number(m.x) - q.x, Number(m.z) - q.z);
        q.set(Number(m.x), Number(m.y), Number(m.z));
        a.rig.g.rotation.y = Number(m.f);
        a.down = !!m.dn;
        a.zone = (m.z_ as ZoneId) || 'base';
        a.rig.g.visible = a.zone === this.zone;
        a.rig.g.rotation.order = 'YXZ';
        a.rig.g.rotation.x = m.dn ? -PI / 2 : 0;
        a.ph += mv * 2.5;
        a.rig.legs.forEach((lg, i) => (lg.a.rotation.x = mv > 0.02 ? Math.sin(a.ph + i * PI) * 0.6 : 0));
      }
      if (m.t === 'chat') {
        const tx = String(m.msg).slice(0, 36);
        this.updateNameSprite(a.tag, a.name, tx);
        a.chat = 4;
        this.addLog(`[${a.name}]: ${tx}`);
      }
      if (m.t === 'rev' && m.to === this.net.id && this.down > 0) {
        this.down = 0;
        this.vitals.hp = 35;
        this.addLog(`[${String(m.nm || 'Teman')}] menolong Anda!`);
      }
      if (m.t === 'bye') this.removeAvatar(m.id);
    }
  }

  private loadSave(d: SaveData): void {
    this.P.x = d.p.x;
    this.P.z = d.p.z;
    this.P.y = getBaseHeight(this.P.x, this.P.z);
    this.vitals = {
      hp: d.p.hp ?? 100,
      food: d.p.food ?? 85,
      water: d.p.water ?? 80,
      sta: d.p.sta ?? 100,
      temp: d.p.temp ?? 36.8,
      bleed: d.p.bleed ?? 0,
      bleedTime: d.p.bleedTime ?? 0,
      inf: d.p.inf ?? 0,
      pois: d.p.pois ?? 0,
      limp: !!d.p.limp,
    };
    this.inv = { ...(d.inv || {}) };
    this.stash = { ...(d.stash || {}) };
    this.gear = { pack: !!d.gear?.pack, armor: !!d.gear?.armor, hat: !!d.gear?.hat };
    (d.hot || []).forEach((k, i) => {
      if (i < 6) this.hot[i] = k;
    });
    this.clock = d.clock || 8;
    this.day = d.day || 1;
    this.settings.diff = d.diff || 'normal';
    this.boatFixed = !!d.boatFixed;
    this.world.syncBoatVisual(this.boatFixed);
    if (d.cargoOpened && this.world.cargoCrates[0]) this.world.cargoCrates[0].opened = true;
    (d.built || []).forEach((b) => this.buildPiece(...b));
    this.updateGearVisuals();
    this.setTool(0);
  }

  // ---------- COMPASS & SNAPSHOT ----------
  private buildCompass(): CompassMarker[] {
    if (this.screen !== 'playing') return [];
    const list: CompassMarker[] = [];
    const pushMark = (id: string, ang: number, label: string, dist?: number) => {
      const o = Math.atan2(Math.sin(ang + this.yaw), Math.cos(ang + this.yaw));
      if (Math.abs(o) < 1.6) {
        list.push({ id, leftPct: 50 + cl(o / (PI / 2), -1, 1) * 46, label, dist });
      }
    };
    pushMark('N', 0, 'U');
    pushMark('E', PI / 2, 'T');
    pushMark('S', PI, 'S');
    pushMark('W', -PI / 2, 'B');
    const addWay = (id: string, x: number, z: number, label: string) =>
      pushMark(id, Math.atan2(x - this.P.x, this.P.z - z), label, Math.round(Math.hypot(x - this.P.x, z - this.P.z)));

    if (this.zone === 'base') {
      if (this.world.crashSiteGroup.visible) addWay('wreck', -10, 49, 'Wreck');
      addWay('boat', LANDMARKS.boat.x, LANDMARKS.boat.z, 'Boat');
      addWay('wf', LANDMARKS.waterfall.x, LANDMARKS.waterfall.z, 'Falls');
      addWay('cave', LANDMARKS.secretCave.x, LANDMARKS.secretCave.z, 'Cave');
      addWay('ruin', LANDMARKS.ruins.x, LANDMARKS.ruins.z, 'Ruins');
      if (this.stashes[0]) addWay('stash', this.stashes[0].x, this.stashes[0].z, 'Stash');
      if (this.shelters[0]) addWay('home', this.shelters[0].x, this.shelters[0].z, 'Base');
    } else {
      addWay('ext', LANDMARKS.extractLighthouse.x, LANDMARKS.extractLighthouse.z, 'Suar');
    }
    return list;
  }

  private emitSnapshot(): void {
    const tg = this.screen === 'playing' ? this.getTarget() : null;
    const nearWreck = this.zone === 'base' && this.world.crashSiteGroup.visible && Math.hypot(this.P.x + 10, this.P.z - 49) < 19;
    const smokeHaze = this.smokeHazeT > 0 ? cl(this.smokeHazeT / 12, 0, 1) * 0.56 : nearWreck ? cl((19 - Math.hypot(this.P.x + 10, this.P.z - 49)) / 15, 0, 1) * 0.45 : 0;
    const injured = this.vitals.hp < 65 || this.vitals.limp;

    this.onSnapshot({
      screen: this.screen,
      zone: this.zone,
      day: this.day,
      clockText: formatClock(this.clock),
      weatherLabel: WX_META[this.wxState].label,
      weatherId: this.wxState,
      hp: Math.round(this.vitals.hp),
      food: Math.round(this.vitals.food),
      water: Math.round(this.vitals.water),
      sta: Math.round(this.vitals.sta),
      temp: Number(this.vitals.temp.toFixed(1)),
      bleed: !!this.vitals.bleed,
      inf: !!this.vitals.inf,
      pois: this.vitals.pois > 0,
      limp: injured,
      cold: this.lastCold,
      nearFire: this.nearFire(),
      underRoof: this.roofed(this.P.x, this.P.z),
      swimming: isDeepOceanSwim(this.P.x, this.P.z, this.zone),
      firstPerson: this.first,
      sprinting: this.sprintToggle,
      actionLabel: tg ? tg.label : 'AKSI',
      targetLabel: tg ? tg.target : isDeepOceanSwim(this.P.x, this.P.z, this.zone) ? 'Air Laut - Asin' : '',
      message: this.msgT > 0 ? this.msgText : '',
      hotbar: this.hot.map((item) => ({
        item,
        count: item ? this.inv[item] || 0 : 0,
        icon: item ? ITEMS[item]?.icon || '?' : '',
      })),
      selectedSlot: this.sel,
      placingName: this.place ? this.place.name : null,
      compass: this.buildCompass(),
      extractActive: this.zone === 'exp' && this.extTimer > 0,
      extractPct: Math.min(100, this.extTimer * 10),
      extractSec: Math.max(0, 10 - this.extTimer),
      fishingActive: !!(this.fishing && this.fishing.t <= 0),
      fishingTen: this.fishing ? this.fishing.ten : 50,
      fishingPg: this.fishing ? cl(this.fishing.pg, 0, 100) : 0,
      hasSave: !!readStore<SaveData | null>(SAVE_KEY, null),
      playerName: this.playerName,
      skills: {
        tebang: this.skillLv('tebang'),
        ramu: this.skillLv('ramu'),
        lari: this.skillLv('lari'),
      },
      inv: { ...this.inv },
      stash: { ...this.stash },
      mpActive: this.net ? this.net.isActive() : false,
      mpSignal: this.mpSignal,
      mpStatus: this.mpStatus,
      mpRooms: this.mpRooms,
      mpHostRoom: this.mpHostRoom,
      logs: this.logs.map((l) => l.text),
      settings: { ...this.settings },
      deadText: this.deadText,
      cutscene: {
        active: this.screen === 'cutscene' || this.sleepSeq.active,
        fade: this.cutFade,
        eye: this.cutEye,
        narr: this.cutNarr,
        skipVisible: this.screen === 'cutscene',
        blurPx: this.cutBlurPx,
      },
      overlays: {
        poison: this.vitals.pois > 0 ? 0.65 : 0,
        fever: this.vitals.inf ? 0.58 : 0,
        blood: injured || this.vitals.bleed ? cl((65 - this.vitals.hp) / 55, 0, 0.65) + (this.vitals.bleed ? 0.25 : 0) : 0,
        hitFlash: this.hitFlash,
        boltFlash: this.lightningAmt * 0.28,
        smokeHaze,
        frost: this.vitals.temp < 34.4 ? cl((34.4 - this.vitals.temp) / 4.5, 0, 0.72) : 0,
      },
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  // ---------- MAIN RENDER LOOP ----------
  private tick(): void {
    if (this.disposed) return;
    const ms = performance.now();
    const now = ms / 1000;
    const dt = Math.min(0.05, Math.max(0.001, (ms - this.lastMs) / 1000));
    this.lastMs = ms;

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.msgT > 0) this.msgT -= dt;
    for (let i = this.logs.length; i--; ) {
      this.logs[i].t -= dt;
      if (this.logs[i].t <= 0) this.logs.splice(i, 1);
    }

    // Ambient smoke from wreckage & waterfall mist
    if (this.zone === 'base' && this.world.crashSiteGroup.visible && Math.random() < dt * 5) {
      const s = this.world.wreckSmoke[Math.floor(R(this.world.wreckSmoke.length))];
      if (s) this.spawnP(s.x + R(0.5, -0.5), s.y, s.z + R(0.5, -0.5), 'smoke', R(0.4, -0.4) + 0.3 + this.windAmt * 0.9, R(2.2, 1.2), R(0.4, -0.4), 2.4, 1.5);
    }
    if (this.zone === 'base' && Math.random() < dt * 4) {
      const wp = this.world.waterfallMistPos;
      if (Math.hypot(wp.x - this.camera.position.x, wp.z - this.camera.position.z) < 90) {
        this.spawnP(wp.x + R(3.2, -3.2), wp.y, wp.z + R(1.8, -1.2), 'mist', R(0.7, -0.7), R(1.9, 0.7), R(0.7, -0.7), 2.0, R(2.4, 1.3));
      }
    }

    for (let i = this.particles.length; i--; ) {
      const p = this.particles[i];
      p.t -= dt;
      if (p.type === 'sand' || p.type === 'chip' || p.type === 'blood' || p.type === 'foam') p.v.y -= 11 * dt;
      if (p.type === 'leaf') {
        p.v.x += Math.sin(now * 6 + i) * 0.15;
        p.v.y -= 0.8 * dt;
      }
      p.o.position.addScaledVector(p.v, dt);
      if (p.type === 'smoke' || p.type === 'gsmoke' || p.type === 'mist') p.o.scale.addScalar(dt * 0.85);
      if (p.t <= 0) {
        this.scene.remove(p.o);
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.ripples.length; i--; ) {
      const r = this.ripples[i];
      r.t += dt;
      const u = r.t / r.life;
      r.m.scale.setScalar(r.s + u * 2.6);
      (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - u) * 0.68);
      if (r.t >= r.life) {
        this.world.baseWorld.remove(r.m);
        (r.m.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      }
    }

    if (this.screen === 'cutscene') {
      this.updateCutscene(dt, now);
    } else if (this.sleepSeq.active) {
      this.updateSleep(dt);
    } else if (this.screen === 'playing' && !this.modalOpen) {
      this.updateGameplay(dt, now);
    } else if (this.screen === 'title') {
      // Live tropical beach + Flight 407 wreckage orbit flyover
      const a = now * 0.055;
      const fx = 6;
      const fz = 50;
      const cx = fx + Math.sin(a) * 34;
      const cz = fz + 24 + Math.cos(a) * 14;
      const cy = 9.0 + Math.sin(now * 0.28) * 1.4;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(-6 + Math.sin(a * 0.5) * 8, 2.2, 42);
      this.heroRig.g.visible = false;
      this.fppGroup.visible = false;
    }

    // Multiplayer sync tick
    if (this.myChatT > 0 && (this.myChatT -= dt) <= 0) this.updateNameSprite(this.myTag, this.playerName);
    this.myTag.sp.visible = !this.first && (this.myChatT > 0 || this.net.conns.length > 0);
    for (const id in this.peers) {
      const a = this.peers[id];
      if (a.chat > 0 && (a.chat -= dt) <= 0) this.updateNameSprite(a.tag, a.name);
      a.rig.g.visible = a.zone === this.zone;
    }
    if (this.screen === 'playing' && this.net.conns.length) {
      if ((this.netSendT -= dt) < 0) {
        this.netSendT = 0.09;
        this.net.send({ t: 'p', id: this.net.id, nm: this.playerName, x: this.P.x, y: this.P.y, z: this.P.z, f: this.P.face, tl: this.tool, dn: this.down > 0, z_: this.zone });
      }
      if (!this.net.guest && (this.netTimeT -= dt) < 0) {
        this.netTimeT = 5;
        this.net.send({ t: 'time', clock: this.clock, day: this.day });
      }
    }

    this.sky.update(dt, now, this.scene, this.sun, this.hemi, {
      px: this.screen === 'title' ? 0 : this.P.x,
      py: this.P.y,
      pz: this.screen === 'title' ? 40 : this.P.z,
      clock: this.clock,
      zone: this.zone,
      overcastAmt: this.overcastAmt,
      rainAmt: this.rainAmt,
      windAmt: this.windAmt,
      lightningAmt: this.lightningAmt,
      quality: this.settings.gfx,
    });

    // Animated water, foam, waterfall & cave crystals
    if (this.M.laut.map) {
      this.M.laut.map.offset.set(Math.sin(now * 0.3) * 0.04, now * (0.04 + this.windAmt * 0.03));
      if (this.M.laut.bumpMap) this.M.laut.bumpMap.offset.copy(this.M.laut.map.offset);
    }
    if (this.M.air.map) {
      this.M.air.map.offset.set(Math.sin(now * 0.6) * 0.015, -now * (0.24 + this.windAmt * 0.08));
      if (this.M.air.bumpMap) this.M.air.bumpMap.offset.copy(this.M.air.map.offset);
    }
    if (this.world.waterfallMat.map) {
      this.world.waterfallMat.map.offset.y = now * 0.9;
    }
    this.world.caveCrystalLight.intensity = 1.9 + Math.sin(now * 2.4) * 0.45;
    this.world.glintMat.opacity = (0.09 + Math.sin(now * 2.8) * 0.045) * (1 - this.overcastAmt * 0.75);
    this.world.foamMat.opacity = 0.36 + Math.sin(now * (2.1 + this.windAmt * 0.8)) * 0.18;

    const waveAmp = 0.14 + this.windAmt * 0.11;
    const op = this.world.ocean.geometry.attributes.position;
    for (let i = 0; i < op.count; i++) {
      op.setY(i, -0.32 + Math.sin(op.getX(i) * 0.09 + now * 1.7) * waveAmp + Math.cos(op.getZ(i) * 0.11 + now * 1.3) * (waveAmp * 0.85));
    }
    op.needsUpdate = true;

    this.cullVegetation(now, dt);
    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD updates to ~10Hz
    this.snapTimer += dt;
    if (this.snapTimer >= 0.1) {
      this.snapTimer = 0;
      this.emitSnapshot();
    }

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisChange);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPtrDown);
    window.removeEventListener('pointermove', this.onPtrMove);
    window.removeEventListener('pointerup', this.onPtrUp);
    window.removeEventListener('pointercancel', this.onPtrUp);
    dom.removeEventListener('webglcontextlost', this.onCtxLost);
    this.net.dispose();
    this.audio.dispose();
    this.M.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.mount) {
      this.mount.removeChild(dom);
    }
  }
}
