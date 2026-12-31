import {
  addCareerXp,
  clamp,
  computeShiftPay,
  createNewGameData,
  deleteSaveSlot,
  evaluateJobInterview,
  formatClock,
  formatRp,
  generateOjolOrder,
  getJobById,
  getLatestValidSave,
  kopdesBuySupply,
  kopdesSellToCitizens,
  listSaveSlots,
  readSaveSlot,
  renameSaveSlot,
  ROAD_SEGMENTS,
  sppgCookAndPack,
  sppgDeliverToSchool,
  writeSaveSlot,
} from './core';
import { HudSnapshot, NusantaraEngine } from './engine';
import { GAME_CSS } from './styles';
import {
  AppRoute,
  DISTRICTS,
  GameSettings,
  ISLAND_RADIUS,
  JobDef,
  JOBS,
  LandmarkDef,
  LANDMARKS,
  MARKET_ITEMS,
  OjolOrder,
  OUTFITS,
  OutfitId,
  SaveData,
  TIPS,
  VehicleTypeId,
  VEHICLES,
} from './types';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
}

class NusantaraApp {
  private save: SaveData = createNewGameData();
  private engine: NusantaraEngine | null = null;
  private modalOpen: string | null = null;
  private phoneRoute: AppRoute = 'home';
  private activeOrder: OjolOrder | null = null;
  private orderSeed = 11.3;
  private toastTimer = 0;
  private lastHud: HudSnapshot | null = null;
  private interviewJob: JobDef | null = null;
  private cookStage = 0;
  private tipIdx = 0;
  private tipTimer = 0;
  private prevBodyState: 'title' | 'playing' | 'paused' = 'playing';
  private store = window.localStorage;

  constructor() {
    this.injectCss();
    this.buildShell();
    this.bindGlobalKeys();
    this.refreshTitleButtons();

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    this.startLoadingSequence(autostart, () => {
      this.initEngine();
      if (autostart) {
        this.enterPlayingState();
      } else {
        document.body.dataset.state = 'title';
        this.engine?.setMode('menu');
      }
    });
  }

  private injectCss(): void {
    const s = document.createElement('style');
    s.textContent = GAME_CSS;
    document.head.appendChild(s);
  }

  private buildShell(): void {
    document.body.dataset.state = 'title';
    document.body.innerHTML = `
      <div id="nl-canvas" data-testid="webgl-canvas-host"></div>

      <!-- Loading Screen -->
      <div id="nl-loading" role="status" aria-live="polite">
        <svg width="310" height="70" viewBox="0 0 310 70" fill="none" aria-hidden="true">
          <path d="M16 50 L44 16 L66 40 L84 22 L110 50 Z" fill="#0f766e" stroke="#f5f0e6" stroke-width="2" stroke-linejoin="round"/>
          <path d="M8 56 Q62 46 116 56" stroke="#eab308" stroke-width="3" stroke-linecap="round"/>
          <text x="124" y="34" fill="#f5f0e6" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="26" letter-spacing="1.5">NUSANTARA</text>
          <text x="124" y="52" fill="#eab308" font-family="JetBrains Mono, monospace" font-weight="700" font-size="11" letter-spacing="2">LIFE: OPEN WORLD</text>
        </svg>
        <div class="load-bar-wrap"><div class="load-bar-fill" id="nl-load-bar"></div></div>
        <div class="load-status" id="nl-load-status">Memuat Pulau Arunika...</div>
        <div class="load-tip" id="nl-load-tip">${TIPS[0]}</div>
      </div>

      <!-- Main Menu -->
      <section id="nl-title" class="nl-layer" aria-label="Main Menu">
        <div class="title-brand">
          <svg width="240" height="46" viewBox="0 0 240 46" fill="none" aria-hidden="true">
            <path d="M4 34 L26 8 L42 26 L56 12 L74 34 Z" fill="#16a34a" stroke="#f5f0e6" stroke-width="2" stroke-linejoin="round"/>
            <path d="M2 39 H236" stroke="#eab308" stroke-width="2.5"/>
            <text x="84" y="21" fill="#eab308" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="16" letter-spacing="2.5">PULAU ARUNIKA</text>
            <text x="84" y="33" fill="#dce4de" font-family="JetBrains Mono, monospace" font-size="10" letter-spacing="1.2">SIMULASI KEHIDUPAN 3D</text>
          </svg>
          <h1 class="title-h1">NUSANTARA LIFE</h1>
          <div class="title-tag">Open World Indonesia</div>
          <p class="title-desc">Jelajahi Kota Arunika, Desa Sukamaju, Kota Bahari, Pegunungan Lestari, dan Kawasan Industri. Jadilah driver ojol NUSAJEK, kelola Kopdes Merah Putih, olah makanan MBG di Dapur SPPG, beli kendaraan, dan bangun karier.</p>
          <div class="title-meta" id="nl-title-meta">Siap dimainkan · Penyimpanan LocalStorage aktif</div>
        </div>
        <nav class="title-menu" aria-label="Navigasi Utama">
          <button class="t-btn primary" id="btn-new" data-start="true"><span>NEW GAME</span><small>Mulai Baru</small></button>
          <button class="t-btn" id="btn-continue"><span>CONTINUE</span><small id="btn-cont-sub">Belum ada save</small></button>
          <button class="t-btn" id="btn-load"><span>LOAD GAME</span><small>3 Slot + Auto</small></button>
          <button class="t-btn" id="btn-settings"><span>SETTINGS</span><small>Grafik & Audio</small></button>
          <button class="t-btn" id="btn-controls"><span>CONTROLS</span><small>Panduan</small></button>
          <button class="t-btn" id="btn-credits"><span>CREDITS</span><small>Info Game</small></button>
          <button class="t-btn" id="btn-exit"><span>EXIT</span><small>Keluar</small></button>
        </nav>
        <div class="title-hint">WASD Jalan · Shift Lari · Space Lompat · E Interaksi · F Kendaraan · C Kamera · L Lampu · H Klakson · P Pause</div>
      </section>

      <!-- Active Gameplay HUD -->
      <section id="nl-hud" class="nl-layer" aria-label="HUD Permainan">
        <div class="hud-top">
          <div class="hud-box hud-left">
            <div class="hud-loc" id="hud-loc">Kota Arunika</div>
            <div class="hud-clock" id="hud-clock">Hari 1 · 08:15 · Cerah</div>
            <div class="hud-money" id="hud-money">Rp 125.000</div>
            <div class="need-row"><span>Lapar</span><div class="need-track"><div class="need-fill" id="bar-hunger" style="width:88%;background:#f59e0b"></div></div><span class="need-val" id="val-hunger">88</span></div>
            <div class="need-row"><span>Haus</span><div class="need-track"><div class="need-fill" id="bar-thirst" style="width:86%;background:#38bdf8"></div></div><span class="need-val" id="val-thirst">86</span></div>
            <div class="need-row"><span>Energi</span><div class="need-track"><div class="need-fill" id="bar-energy" style="width:92%;background:#22c55e"></div></div><span class="need-val" id="val-energy">92</span></div>
          </div>

          <div class="hud-center">
            <div class="gps-bar" id="hud-gps" style="display:none"><b id="hud-gps-name">Tujuan</b> · <span id="hud-gps-dist">0 m</span></div>
            <button class="prompt-btn" id="hud-prompt" style="display:none"></button>
          </div>

          <div class="hud-right">
            <div class="hud-utils">
              <button class="icon-btn accent" id="btn-hud-phone" aria-label="Buka Smartphone">HP</button>
              <button class="icon-btn" id="btn-hud-cam" aria-label="Ganti Kamera">CAM</button>
              <button class="icon-btn" id="btn-hud-save" aria-label="Simpan Cepat">SAVE</button>
              <button class="icon-btn" id="btn-hud-pause" aria-label="Pause Permainan">II</button>
            </div>
            <canvas id="nl-minimap" width="128" height="128" aria-label="Peta Mini Pulau Arunika"></canvas>
          </div>
        </div>

        <div class="hud-bottom">
          <div id="nl-joy-wrap" aria-label="Joystick Gerak Android">
            <div id="nl-joy-knob"></div>
          </div>
          <div class="action-pad">
            <div class="speed-pill" id="hud-speed-box" style="display:none">
              <div class="speed-val" id="hud-speed">0</div>
              <div class="speed-sub" id="hud-veh-sub">KM/J · BBM 95%</div>
            </div>
            <div class="act-grid" id="pad-foot">
              <button class="pad-btn" id="t-sprint" aria-label="Lari">LARI</button>
              <button class="pad-btn" id="t-jump" aria-label="Lompat">LOMPAT</button>
              <button class="pad-btn" id="t-interact" aria-label="Interaksi">AKSI (E)</button>
              <button class="pad-btn" id="t-veh" aria-label="Masuk Kendaraan">NAIK (F)</button>
            </div>
            <div id="pad-drive" style="display:none;gap:6px;align-items:flex-end">
              <button class="pad-btn" id="t-exit" aria-label="Keluar Kendaraan">TURUN</button>
              <button class="pad-btn brake" id="t-brake" aria-label="Rem atau Mundur">REM</button>
              <button class="pad-btn gas" id="t-gas" aria-label="Gas">GAS</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Pause Modal -->
      <section id="nl-pause" class="nl-layer modal-bg" aria-label="Menu Jeda">
        <div class="modal-card narrow">
          <div class="m-head"><h2 class="m-title">PERMAINAN DIJEDA</h2><span class="kv" id="pause-meta">Hari 1</span></div>
          <p style="font-size:12px;color:var(--muted)">Simulasi gameplay, waktu dunia, NPC, dan lalu lintas dihentikan sementara.</p>
          <button class="m-btn primary" id="p-resume">RESUME</button>
          <button class="m-btn" id="p-save">SAVE GAME</button>
          <button class="m-btn" id="p-load">LOAD GAME</button>
          <button class="m-btn" id="p-settings">SETTINGS</button>
          <button class="m-btn" id="p-controls">CONTROLS</button>
          <button class="m-btn red" id="p-menu">RETURN TO MAIN MENU</button>
        </div>
      </section>

      <!-- Dynamic Modal Host -->
      <section id="nl-modal" class="nl-layer modal-bg" aria-label="Panel Interaksi">
        <div class="modal-card" id="nl-modal-card"></div>
      </section>

      <div id="nl-toast" role="status" aria-live="polite"></div>
    `;

    this.wireStaticButtons();
    this.wireJoystickAndTouch();
  }

  private startLoadingSequence(instant: boolean, onDone: () => void): void {
    const bar = document.getElementById('nl-load-bar')!;
    const st = document.getElementById('nl-load-status')!;
    const tip = document.getElementById('nl-load-tip')!;
    const iv = window.setInterval(() => {
      this.tipIdx = (this.tipIdx + 1) % TIPS.length;
      tip.textContent = TIPS[this.tipIdx];
    }, 2400);
    bar.style.width = '12%';
    st.textContent = 'Menginisialisasi engine WebGL Three.js r128...';
    window.setTimeout(() => {
      try {
        onDone();
        bar.style.width = '100%';
        st.textContent = 'Pulau Arunika siap dijelajahi!';
      } catch (e: any) {
        st.textContent = 'Gagal memuat 3D: ' + (e?.message || e);
      }
      const hideLoader = () => {
        clearInterval(iv);
        const ld = document.getElementById('nl-loading');
        if (ld) {
          ld.classList.add('hidden');
          if (instant) ld.style.display = 'none';
        }
      };
      if (instant) hideLoader();
      else window.setTimeout(hideLoader, 60);
    }, 60);
  }

  private initEngine(): void {
    const host = document.getElementById('nl-canvas')!;
    this.engine = new NusantaraEngine(
      host,
      this.save,
      {
        onHudUpdate: (s) => this.updateHud(s),
        onInteractLandmark: (lm) => this.openLandmarkModal(lm),
        onTalkNpc: (name, role, dialog) => this.openNpcDialog(name, role, dialog),
        onGoalScored: () => {
          this.save.player.money += 10000;
          this.save.stats.totalEarned += 10000;
          this.toast('GOL! Tendangan indah di Lapangan Arunika (+Rp 10.000 & +3 Sosial)');
        },
        onGpsArrived: () => this.handleGpsArrival(),
        onAutosaveTick: () => this.performAutosave(),
        onToast: (m) => this.toast(m),
      },
      (p, label) => {
        const b = document.getElementById('nl-load-bar');
        const st = document.getElementById('nl-load-status');
        if (b) b.style.width = p + '%';
        if (st) st.textContent = label;
      }
    );
  }

  private wireStaticButtons(): void {
    const q = (id: string) => document.getElementById(id)!;
    q('btn-new').onclick = () => this.startNewGameFlow();
    q('btn-continue').onclick = () => this.continueLatestSave();
    q('btn-load').onclick = () => this.openSaveLoadModal('load');
    q('btn-settings').onclick = () => this.openSettingsModal();
    q('btn-controls').onclick = () => this.openControlsModal();
    q('btn-credits').onclick = () => this.openCreditsModal();
    q('btn-exit').onclick = () => this.openExitConfirm();

    q('btn-hud-phone').onclick = () => this.openSmartphone('home');
    q('btn-hud-cam').onclick = () => this.engine?.toggleCamera();
    q('btn-hud-save').onclick = () => this.quickSave();
    q('btn-hud-pause').onclick = () => this.togglePause(true);
    q('hud-prompt').onclick = () => this.engine?.triggerInteract();

    q('p-resume').onclick = () => this.togglePause(false);
    q('p-save').onclick = () => this.openSaveLoadModal('save');
    q('p-load').onclick = () => this.openSaveLoadModal('load');
    q('p-settings').onclick = () => this.openSettingsModal();
    q('p-controls').onclick = () => this.openControlsModal();
    q('p-menu').onclick = () => this.returnToTitle();
  }

  private wireJoystickAndTouch(): void {
    const wrap = document.getElementById('nl-joy-wrap')!;
    const knob = document.getElementById('nl-joy-knob')!;
    let activeId: number | null = null;
    const handleMove = (cx: number, cy: number) => {
      const r = wrap.getBoundingClientRect();
      const maxR = r.width * 0.36;
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      const cl = Math.min(d, maxR);
      const ang = Math.atan2(dy, dx);
      const ox = Math.cos(ang) * cl;
      const oy = Math.sin(ang) * cl;
      knob.style.transform = `translate(${ox}px, ${oy}px)`;
      this.engine?.setJoystick(ox / maxR, oy / maxR);
    };
    const endJoy = () => {
      activeId = null;
      knob.style.transform = 'translate(0, 0)';
      this.engine?.setJoystick(0, 0);
    };
    wrap.addEventListener('pointerdown', (e) => {
      activeId = e.pointerId;
      wrap.setPointerCapture(e.pointerId);
      handleMove(e.clientX, e.clientY);
    });
    wrap.addEventListener('pointermove', (e) => { if (activeId === e.pointerId) handleMove(e.clientX, e.clientY); });
    wrap.addEventListener('pointerup', endJoy);
    wrap.addEventListener('pointercancel', endJoy);

    const hold = (id: string, btn: 'sprint' | 'gas' | 'brake') => {
      const node = document.getElementById(id)!;
      node.addEventListener('pointerdown', () => { node.classList.add('active'); this.engine?.setTouchButton(btn, true); });
      const off = () => { node.classList.remove('active'); this.engine?.setTouchButton(btn, false); };
      node.addEventListener('pointerup', off);
      node.addEventListener('pointerleave', off);
      node.addEventListener('pointercancel', off);
    };
    hold('t-sprint', 'sprint');
    hold('t-gas', 'gas');
    hold('t-brake', 'brake');
    document.getElementById('t-jump')!.onclick = () => this.engine?.triggerJump();
    document.getElementById('t-interact')!.onclick = () => this.engine?.triggerInteract();
    document.getElementById('t-veh')!.onclick = () => this.engine?.toggleEnterVehicle();
    document.getElementById('t-exit')!.onclick = () => this.engine?.toggleEnterVehicle();
  }

  private bindGlobalKeys(): void {
    window.addEventListener('keydown', (e) => {
      const st = document.body.dataset.state;
      if (st === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        this.startNewGameFlow();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (st === 'modal') this.closeModal();
        else if (st === 'playing') this.togglePause(true);
        else if (st === 'paused') this.togglePause(false);
      } else if (e.code === 'KeyM' && st === 'playing') {
        this.openSmartphone('nusamap');
      } else if (e.code === 'Tab' && st === 'playing') {
        e.preventDefault();
        this.openSmartphone('home');
      }
    });
  }

  private refreshTitleButtons(): void {
    const latest = getLatestValidSave(this.store);
    const btnC = document.getElementById('btn-continue') as HTMLButtonElement;
    const sub = document.getElementById('btn-cont-sub')!;
    const meta = document.getElementById('nl-title-meta')!;
    if (latest) {
      btnC.disabled = false;
      sub.textContent = `Hari ${latest.data.world.day} · ${formatRp(latest.data.player.money)}`;
      meta.textContent = `Save terakhir: ${latest.data.slotName} · ${latest.data.checkpoint.name} · ${formatRp(latest.data.player.money)}`;
    } else {
      btnC.disabled = true;
      sub.textContent = 'Belum ada save';
      meta.textContent = 'Siap dimainkan · Penyimpanan LocalStorage aktif';
    }
  }

  private startNewGameFlow(): void {
    const existing = listSaveSlots(this.store);
    if (existing.length > 0 && document.body.dataset.state === 'title') {
      this.showModal((card) => {
        card.className = 'modal-card narrow';
        card.innerHTML = `
          <div class="m-head"><h2 class="m-title">MULAI PERMAINAN BARU?</h2></div>
          <p style="font-size:13px;color:var(--muted)">Data save lama Anda <b>tidak akan dihapus</b>. Anda tetap dapat memuatnya lewat Load Game kapan saja.</p>
          <div class="m-row" style="justify-content:flex-end">
            <button class="m-btn" id="ng-cancel">Batal</button>
            <button class="m-btn primary" id="ng-ok">Ya, Mulai Baru</button>
          </div>`;
        card.querySelector('#ng-cancel')!.addEventListener('click', () => this.closeModal());
        card.querySelector('#ng-ok')!.addEventListener('click', () => {
          this.save = createNewGameData('Slot Baru');
          this.engine?.applySaveState(this.save);
          this.activeOrder = null;
          this.engine?.clearGpsTarget();
          this.closeModal();
          this.enterPlayingState();
          this.openTutorialIfNeeded();
        });
      });
      return;
    }
    this.save = createNewGameData('Slot Baru');
    this.engine?.applySaveState(this.save);
    this.enterPlayingState();
    this.openTutorialIfNeeded();
  }

  private continueLatestSave(): void {
    const latest = getLatestValidSave(this.store);
    if (!latest) {
      this.toast('Belum ada data simpanan yang valid.');
      return;
    }
    this.save = latest.data;
    this.engine?.applySaveState(this.save);
    this.enterPlayingState();
    this.toast(`Melanjutkan ${latest.data.slotName} (Hari ${latest.data.world.day}).`);
  }

  private enterPlayingState(): void {
    this.modalOpen = null;
    document.body.dataset.state = 'playing';
    this.engine?.setMode('playing');
    this.applyJoystickSize();
  }

  private togglePause(pause: boolean): void {
    if (pause) {
      this.engine?.syncSaveFromTransform();
      document.getElementById('pause-meta')!.textContent = `Hari ${this.save.world.day} · ${formatClock(this.save.world.timeOfDay)}`;
      document.body.dataset.state = 'paused';
      this.engine?.setMode('paused');
    } else {
      document.body.dataset.state = 'playing';
      this.engine?.setMode('playing');
    }
  }

  private returnToTitle(): void {
    this.engine?.syncSaveFromTransform();
    this.modalOpen = null;
    document.body.dataset.state = 'title';
    this.engine?.setMode('menu');
    this.refreshTitleButtons();
  }

  private performAutosave(): void {
    const res = writeSaveSlot(this.store, 0, this.save, 'Autosave');
    if (res.ok) this.toast('Progres tersimpan otomatis (Autosave).');
    else this.toast(res.error || 'Autosave gagal.');
  }

  private quickSave(): void {
    this.engine?.syncSaveFromTransform();
    const res = writeSaveSlot(this.store, 1, this.save, this.save.slotName || 'Quick Save');
    if (res.ok) this.toast('Quick Save berhasil ke Slot 1!');
    else this.toast(res.error || 'Gagal menyimpan.');
    this.refreshTitleButtons();
  }

  private applyJoystickSize(): void {
    const wrap = document.getElementById('nl-joy-wrap');
    if (wrap) wrap.style.transform = `scale(${this.save.settings.joystickSize})`;
  }

  private toast(msg: string): void {
    const t = document.getElementById('nl-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 3200);
  }

  private showModal(builder: (card: HTMLElement) => void): void {
    const cur = document.body.dataset.state;
    if (cur === 'title' || cur === 'playing' || cur === 'paused') {
      this.prevBodyState = cur;
    }
    this.modalOpen = 'open';
    const card = document.getElementById('nl-modal-card')!;
    card.className = 'modal-card';
    card.innerHTML = '';
    builder(card);
    if (cur === 'playing') this.engine?.setMode('paused');
    document.body.dataset.state = 'modal';
  }

  private closeModal(): void {
    this.modalOpen = null;
    if (this.prevBodyState === 'title') {
      document.body.dataset.state = 'title';
      this.engine?.setMode('menu');
    } else if (this.prevBodyState === 'paused') {
      document.body.dataset.state = 'paused';
      this.engine?.setMode('paused');
    } else {
      document.body.dataset.state = 'playing';
      this.engine?.setMode('playing');
    }
    this.refreshTitleButtons();
  }

  private openTutorialIfNeeded(): void {
    if (this.save.stats.tutorialDone) return;
    this.save.stats.tutorialDone = true;
    this.showModal((card) => {
      card.className = 'modal-card narrow';
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">SELAMAT DATANG, RAKA!</h2></div>
        <p style="font-size:13px;color:var(--muted);line-height:1.6">
          Anda berada di depan <b>Rumah Raka</b> di Kota Arunika bersama motor matic NUSAJEK Anda.<br/><br/>
          • <b>HP (Smartphone)</b>: Buka NUSAJEK, NUSAWORK (15 profesi), NUSAMAP, NUSAMART, NUSAFOOD, & NUSABANK.<br/>
          • <b>E / AKSI</b>: Masuk bangunan (atap otomatis transparan), bicara dengan warga, atau mulai aktivitas kerja.<br/>
          • <b>F / NAIK</b>: Masuk & kendarai motor, mobil, truk, bus, angkot, atau perahu.<br/>
          • <b>Desa Sukamaju</b>: Kunjungi <b>Kopdes Merah Putih</b> & <b>Dapur SPPG MBG</b>.
        </p>
        <button class="m-btn primary" id="tut-ok">Mulai Petualangan</button>`;
      card.querySelector('#tut-ok')!.addEventListener('click', () => this.closeModal());
    });
  }

  private updateHud(s: HudSnapshot): void {
    this.lastHud = s;
    const setText = (id: string, txt: string) => { const n = document.getElementById(id); if (n) n.textContent = txt; };
    setText('hud-loc', s.insideBuilding ? `${s.insideBuilding}` : s.districtName);
    setText('hud-clock', `Hari ${s.day} · ${formatClock(s.clock)} · ${s.weather[0].toUpperCase() + s.weather.slice(1)}`);
    setText('hud-money', formatRp(s.money));
    const setBar = (id: string, valId: string, pct: number) => {
      const b = document.getElementById(id) as HTMLElement | null;
      const v = document.getElementById(valId);
      if (b) b.style.width = `${clamp(pct, 0, 100)}%`;
      if (v) v.textContent = String(pct);
    };
    setBar('bar-hunger', 'val-hunger', s.hunger);
    setBar('bar-thirst', 'val-thirst', s.thirst);
    setBar('bar-energy', 'val-energy', s.energy);

    // GPS bar
    const gps = document.getElementById('hud-gps')!;
    if (s.gpsName && s.gpsDistance !== null) {
      gps.style.display = 'block';
      setText('hud-gps-name', s.gpsName);
      setText('hud-gps-dist', `${s.gpsDistance} m`);
    } else {
      gps.style.display = 'none';
    }

    // Context prompt button
    const pr = document.getElementById('hud-prompt')!;
    if (s.npcPrompt && !s.inVehicle) {
      pr.style.display = 'block';
      pr.textContent = `[E] Bicara: ${s.npcPrompt}`;
    } else if (s.landmarkPrompt) {
      pr.style.display = 'block';
      pr.textContent = `[E] ${s.landmarkPrompt.name} — ${s.landmarkPrompt.actionLabel || 'Interaksi'}`;
    } else if (s.vehiclePrompt && !s.inVehicle) {
      pr.style.display = 'block';
      pr.textContent = `[F] Naik ${VEHICLES[s.vehiclePrompt].name}`;
    } else {
      pr.style.display = 'none';
    }

    // Toggle drive vs foot pad
    document.getElementById('pad-foot')!.style.display = s.inVehicle ? 'none' : 'grid';
    document.getElementById('pad-drive')!.style.display = s.inVehicle ? 'flex' : 'none';
    const spdBox = document.getElementById('hud-speed-box')!;
    spdBox.style.display = s.inVehicle ? 'block' : 'none';
    if (s.inVehicle) {
      setText('hud-speed', String(s.speedKmh));
      setText('hud-veh-sub', `KM/J · BBM ${s.fuelPct}% · DMG ${s.damagePct}%`);
    }

    this.drawMinimap(s);
  }

  private drawMinimap(s: HudSnapshot): void {
    const c = document.getElementById('nl-minimap') as HTMLCanvasElement | null;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const w = c.width, h = c.height;
    const scale = 0.31;
    const tx = (wx: number) => w / 2 + (wx - s.x) * scale;
    const tz = (wz: number) => h / 2 + (wz - s.z) * scale;

    ctx.fillStyle = '#13557a';
    ctx.fillRect(0, 0, w, h);

    // Island shoreline + land circle hint
    ctx.fillStyle = '#b9ab82';
    ctx.beginPath();
    ctx.arc(tx(0), tz(0), ISLAND_RADIUS * scale * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b6e41';
    ctx.beginPath();
    ctx.arc(tx(0), tz(0), ISLAND_RADIUS * scale * 0.87, 0, Math.PI * 2);
    ctx.fill();

    // Roads
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (const seg of ROAD_SEGMENTS) {
      ctx.moveTo(tx(seg.ax), tz(seg.az));
      ctx.lineTo(tx(seg.bx), tz(seg.bz));
    }
    ctx.stroke();

    // Landmarks
    for (const lm of LANDMARKS) {
      ctx.fillStyle = lm.id === 'kopdes_desa' ? '#ef4444' : lm.id === 'sppg_desa' ? '#2dd4bf' : lm.kind === 'spbu' ? '#fb923c' : '#f8fafc';
      ctx.fillRect(tx(lm.x) - 2, tz(lm.z) - 2, 4, 4);
    }

    // GPS beacon
    if (s.gpsName && this.activeOrder) {
      const pt = this.activeOrder.status === 'to_pickup' ? this.activeOrder.pickup : this.activeOrder.dropoff;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx(pt.x), tz(pt.z), 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player arrow
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-s.yaw + Math.PI);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5.5);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private handleGpsArrival(): void {
    if (this.activeOrder) {
      if (this.activeOrder.status === 'to_pickup') {
        this.activeOrder.status = 'to_dropoff';
        this.engine?.setGpsTarget(this.activeOrder.dropoff.x, this.activeOrder.dropoff.z, this.activeOrder.dropoffName);
        this.toast(`Berhasil mengambil ${this.activeOrder.kind === 'ride' ? this.activeOrder.customer : this.activeOrder.itemName || 'pesanan'}! Antar ke ${this.activeOrder.dropoffName}.`);
      } else if (this.activeOrder.status === 'to_dropoff') {
        const fare = this.activeOrder.fare;
        this.save.player.money += fare;
        this.save.stats.totalEarned += fare;
        this.save.ojol.trips += 1;
        this.save.ojol.totalIncome += fare;
        this.save.ojol.history.unshift({
          id: this.activeOrder.id,
          customer: this.activeOrder.customer,
          kind: this.activeOrder.kind,
          fare,
          rating: 5,
          ts: Date.now(),
        });
        this.save.player.reputation += 2;
        this.activeOrder = null;
        this.engine?.clearGpsTarget();
        this.toast(`Order NUSAJEK selesai! Bayaran +${formatRp(fare)} ★5.0`);
      }
      return;
    }
    this.engine?.clearGpsTarget();
    this.toast('Anda tiba di titik GPS!');
  }

  // ----------------------------------------------------------------
  // SAVE / LOAD, SETTINGS, CONTROLS, CREDITS, EXIT
  // ----------------------------------------------------------------
  private openSaveLoadModal(mode: 'save' | 'load'): void {
    const prev = document.body.dataset.state;
    if (prev === 'title') document.body.dataset.prevState = 'title';
    else document.body.dataset.prevState = 'playing';

    this.showModal((card) => {
      card.className = 'modal-card';
      const metas = listSaveSlots(this.store);
      const getMeta = (slot: number) => metas.find((m) => m.slot === slot);

      const slots = mode === 'load' ? [0, 1, 2, 3] : [1, 2, 3];
      const rows = slots.map((slot) => {
        const m = getMeta(slot);
        const label = slot === 0 ? 'AUTOSAVE' : `SLOT ${slot}`;
        if (!m) {
          return `<div class="m-tile">
            <div class="m-row"><h4>${label} — Kosong</h4>
              ${mode === 'save' ? `<button class="m-btn primary" data-save="${slot}">Simpan di Sini</button>` : ''}
            </div>
            <p>Belum ada data permainan.</p>
          </div>`;
        }
        const dateStr = new Date(m.updatedAt).toLocaleString('id-ID');
        return `<div class="m-tile">
          <div class="m-row">
            <h4>${label}: ${m.name}</h4>
            <span class="kv">${formatRp(m.money)}</span>
          </div>
          <p>${m.locationName} · Hari ${m.day} · ${m.jobTitle} · ${dateStr}</p>
          <div class="m-row" style="margin-top:4px">
            ${mode === 'load' ? `<button class="m-btn primary" data-load="${slot}">Muat</button>` : `<button class="m-btn primary" data-save="${slot}">Timpa Simpan</button>`}
            ${slot !== 0 ? `<button class="m-btn" data-ren="${slot}">Ganti Nama</button>` : ''}
            <button class="m-btn red" data-del="${slot}">Hapus</button>
          </div>
        </div>`;
      }).join('');

      card.innerHTML = `
        <div class="m-head">
          <h2 class="m-title">${mode === 'save' ? 'SAVE GAME' : 'LOAD GAME'}</h2>
          <button class="m-btn" id="sl-close">Tutup</button>
        </div>
        ${mode === 'save' ? `<input class="input-txt" id="sl-name" value="${this.save.slotName || 'Petualangan Raka'}" placeholder="Nama slot simpanan..." maxlength="32"/>` : ''}
        <div style="display:flex;flex-direction:column;gap:8px">${rows}</div>
        <div id="sl-msg" style="font-size:12px;color:var(--gold)"></div>`;

      card.querySelector('#sl-close')!.addEventListener('click', () => this.closeModal());
      card.querySelectorAll('[data-save]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = Number((b as HTMLElement).dataset.save);
          const nm = (card.querySelector('#sl-name') as HTMLInputElement)?.value || `Slot ${slot}`;
          this.engine?.syncSaveFromTransform();
          const res = writeSaveSlot(this.store, slot, this.save, nm);
          if (res.ok) {
            this.toast(`Berhasil menyimpan ke Slot ${slot} (${nm})!`);
            this.openSaveLoadModal('save');
          } else {
            card.querySelector('#sl-msg')!.textContent = res.error || 'Gagal menyimpan.';
          }
        });
      });
      card.querySelectorAll('[data-load]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = Number((b as HTMLElement).dataset.load);
          const data = readSaveSlot(this.store, slot);
          if (!data) {
            card.querySelector('#sl-msg')!.textContent = 'Data save rusak atau tidak ditemukan.';
            return;
          }
          this.save = data;
          this.engine?.applySaveState(this.save);
          document.body.dataset.prevState = 'playing';
          this.closeModal();
          this.enterPlayingState();
          this.toast(`Memuat ${data.slotName} (Hari ${data.world.day}).`);
        });
      });
      card.querySelectorAll('[data-ren]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = Number((b as HTMLElement).dataset.ren);
          const nm = `Arunika #${slot} H${this.save.world.day}`;
          renameSaveSlot(this.store, slot, nm);
          this.toast(`Slot ${slot} diganti menjadi "${nm}".`);
          this.openSaveLoadModal(mode);
        });
      });
      card.querySelectorAll('[data-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = Number((b as HTMLElement).dataset.del);
          deleteSaveSlot(this.store, slot);
          this.toast(`Slot ${slot} dihapus.`);
          this.openSaveLoadModal(mode);
        });
      });
    });
  }

  private openSettingsModal(): void {
    document.body.dataset.prevState = document.body.dataset.state === 'title' ? 'title' : 'playing';
    const s = this.save.settings;
    this.showModal((card) => {
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">SETTINGS</h2><button class="m-btn primary" id="st-close">Simpan & Tutup</button></div>
        <div class="m-grid-2">
          <div class="setting-row"><span>Kualitas Grafik</span><select id="s-gfx"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          <div class="setting-row"><span>Shadow Quality</span><select id="s-sh"><option value="off">Off</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          <div class="setting-row"><span>Texture Quality</span><select id="s-tex"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          <div class="setting-row"><span>FPS Limit</span><select id="s-fps"><option value="30">30 FPS</option><option value="60">60 FPS</option></select></div>
          <div class="setting-row"><span>Default Kamera</span><select id="s-cam"><option value="third">Third Person</option><option value="first">First Person</option></select></div>
          <div class="setting-row"><span>Invert Kamera</span><select id="s-inv"><option value="0">Normal</option><option value="1">Invert</option></select></div>
          <div class="setting-row"><span>Render Scale (${s.renderScale.toFixed(1)}x)</span><input type="range" id="s-rs" min="0.6" max="1.4" step="0.1" value="${s.renderScale}"/></div>
          <div class="setting-row"><span>View Distance (${s.viewDistance}m)</span><input type="range" id="s-vd" min="180" max="500" step="20" value="${s.viewDistance}"/></div>
          <div class="setting-row"><span>Music Volume</span><input type="range" id="s-mv" min="0" max="1" step="0.05" value="${s.musicVolume}"/></div>
          <div class="setting-row"><span>SFX Volume</span><input type="range" id="s-sv" min="0" max="1" step="0.05" value="${s.sfxVolume}"/></div>
          <div class="setting-row"><span>Camera Sensitivity</span><input type="range" id="s-cs" min="0.4" max="2.0" step="0.1" value="${s.cameraSensitivity}"/></div>
          <div class="setting-row"><span>Joystick Size</span><input type="range" id="s-js" min="0.8" max="1.3" step="0.05" value="${s.joystickSize}"/></div>
        </div>
        <div class="m-row" style="border-top:1px solid var(--line);padding-top:10px">
          <span style="font-size:12px;color:var(--muted)">Uji Cuaca Cepat:</span>
          <button class="m-btn" data-w="cerah">Cerah</button>
          <button class="m-btn" data-w="mendung">Mendung</button>
          <button class="m-btn" data-w="hujan">Hujan</button>
          <button class="m-btn" data-w="kabut">Kabut</button>
          <button class="m-btn" data-t="7">Pagi</button>
          <button class="m-btn" data-t="17.5">Senja</button>
          <button class="m-btn" data-t="21">Malam</button>
        </div>`;

      (card.querySelector('#s-gfx') as HTMLSelectElement).value = s.graphics;
      (card.querySelector('#s-sh') as HTMLSelectElement).value = s.shadowQuality;
      (card.querySelector('#s-tex') as HTMLSelectElement).value = s.textureQuality;
      (card.querySelector('#s-fps') as HTMLSelectElement).value = String(s.fpsLimit);
      (card.querySelector('#s-cam') as HTMLSelectElement).value = s.defaultCamera;
      (card.querySelector('#s-inv') as HTMLSelectElement).value = s.invertCamera ? '1' : '0';

      card.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => this.engine?.setWeather((b as HTMLElement).dataset.w as any)));
      card.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => this.engine?.setTimeOfDay(Number((b as HTMLElement).dataset.t))));

      card.querySelector('#st-close')!.addEventListener('click', () => {
        const next: GameSettings = {
          graphics: (card.querySelector('#s-gfx') as HTMLSelectElement).value as any,
          shadowQuality: (card.querySelector('#s-sh') as HTMLSelectElement).value as any,
          textureQuality: (card.querySelector('#s-tex') as HTMLSelectElement).value as any,
          fpsLimit: Number((card.querySelector('#s-fps') as HTMLSelectElement).value) as 30 | 60,
          defaultCamera: (card.querySelector('#s-cam') as HTMLSelectElement).value as any,
          invertCamera: (card.querySelector('#s-inv') as HTMLSelectElement).value === '1',
          renderScale: Number((card.querySelector('#s-rs') as HTMLInputElement).value),
          viewDistance: Number((card.querySelector('#s-vd') as HTMLInputElement).value),
          musicVolume: Number((card.querySelector('#s-mv') as HTMLInputElement).value),
          sfxVolume: Number((card.querySelector('#s-sv') as HTMLInputElement).value),
          cameraSensitivity: Number((card.querySelector('#s-cs') as HTMLInputElement).value),
          joystickSize: Number((card.querySelector('#s-js') as HTMLInputElement).value),
        };
        this.engine?.applySettings(next);
        this.applyJoystickSize();
        this.toast('Pengaturan diterapkan!');
        this.closeModal();
      });
    });
  }

  private openControlsModal(): void {
    document.body.dataset.prevState = document.body.dataset.state === 'title' ? 'title' : 'playing';
    this.showModal((card) => {
      card.className = 'modal-card narrow';
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">CONTROLS</h2><button class="m-btn" id="c-close">Tutup</button></div>
        <div style="font-size:13px;line-height:1.75;color:var(--muted)">
          <b>Keyboard / Desktop:</b><br/>
          W/A/S/D atau Panah: Jalan / Kemudi · Shift: Lari · Space: Lompat<br/>
          E: Interaksi Pintu/NPC/Lokasi · F: Masuk/Keluar Kendaraan<br/>
          C: Kamera (Third/First/Vehicle) · L: Lampu · H: Klakson<br/>
          Tab: Smartphone · M: Peta NUSAMAP · P/Esc: Pause<br/><br/>
          <b>Layar Sentuh Android:</b><br/>
          Joystick kiri untuk gerak, geser layar untuk putar kamera, tombol kanan untuk Lari, Lompat, Aksi, Naik/Turun, Gas, dan Rem.
        </div>`;
      card.querySelector('#c-close')!.addEventListener('click', () => this.closeModal());
    });
  }

  private openCreditsModal(): void {
    document.body.dataset.prevState = 'title';
    this.showModal((card) => {
      card.className = 'modal-card narrow';
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">CREDITS</h2><button class="m-btn" id="cr-close">Tutup</button></div>
        <p style="font-size:13px;color:var(--muted);line-height:1.6">
          <b>NUSANTARA LIFE: OPEN WORLD</b><br/>
          Simulasi kehidupan 3D open-world Indonesia dengan Three.js r128, WebGL PBR prosedural, Web Audio synthesizer, dan penyimpanan LocalStorage.<br/><br/>
          Kawasan: Kota Arunika · Desa Sukamaju · Kota Bahari · Pegunungan Lestari · Kawasan Industri.
        </p>`;
      card.querySelector('#cr-close')!.addEventListener('click', () => this.closeModal());
    });
  }

  private openExitConfirm(): void {
    document.body.dataset.prevState = 'title';
    this.showModal((card) => {
      card.className = 'modal-card narrow';
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">KELUAR PERMAINAN</h2></div>
        <p style="font-size:13px;color:var(--muted)">Semua data yang sudah disimpan tetap aman di browser Anda.</p>
        <div class="m-row" style="justify-content:flex-end">
          <button class="m-btn" id="ex-no">Kembali</button>
          <button class="m-btn primary" id="ex-yes">Simpan & Tutup</button>
        </div>`;
      card.querySelector('#ex-no')!.addEventListener('click', () => this.closeModal());
      card.querySelector('#ex-yes')!.addEventListener('click', () => {
        this.performAutosave();
        this.toast('Data tersimpan aman. Anda dapat menutup tab ini.');
        this.closeModal();
      });
    });
  }

  // ----------------------------------------------------------------
  // SMARTPHONE OS (NUSAJEK, NUSAFOOD, NUSAMART, NUSAMAP, NUSABANK, NUSAWORK)
  // ----------------------------------------------------------------
  private openSmartphone(route: AppRoute): void {
    this.phoneRoute = route;
    this.showModal((card) => {
      card.className = 'modal-card phone';
      if (route === 'home') {
        const job = getJobById(this.save.career.jobId);
        card.innerHTML = `
          <div class="m-head">
            <div>
              <div style="font-family:var(--font-mono);font-size:11px;color:var(--gold)">${formatClock(this.save.world.timeOfDay)} · Hari ${this.save.world.day}</div>
              <h2 class="m-title" style="font-size:20px">NusaPhone OS</h2>
            </div>
            <button class="m-btn" id="ph-close">✕</button>
          </div>
          <div class="phone-grid">
            <button class="app-ico" style="background:#15803d" data-app="nusajek"><span>🛵</span><span>NUSAJEK</span></button>
            <button class="app-ico" style="background:#b91c1c" data-app="nusafood"><span>🍜</span><span>NUSAFOOD</span></button>
            <button class="app-ico" style="background:#1d4ed8" data-app="nusamart"><span>🛒</span><span>NUSAMART</span></button>
            <button class="app-ico" style="background:#0f766e" data-app="nusamap"><span>🗺️</span><span>NUSAMAP</span></button>
            <button class="app-ico" style="background:#0369a1" data-app="nusabank"><span>💳</span><span>NUSABANK</span></button>
            <button class="app-ico" style="background:#b45309" data-app="nusawork"><span>💼</span><span>NUSAWORK</span></button>
          </div>
          <div class="m-tile">
            <div class="m-row"><span style="font-size:11px;color:var(--muted)">Tunai</span><span class="kv">${formatRp(this.save.player.money)}</span></div>
            <div class="m-row"><span style="font-size:11px;color:var(--muted)">Profesi</span><span style="font-size:12px;font-weight:700">${job ? `${job.title} Lv.${this.save.career.level}` : 'Belum Bekerja'}</span></div>
            <div class="m-row"><span style="font-size:11px;color:var(--muted)">Reputasi</span><span style="font-size:12px">${Math.round(this.save.player.reputation)} · Sosial ${Math.round(this.save.player.social)}</span></div>
          </div>`;
        card.querySelector('#ph-close')!.addEventListener('click', () => this.closeModal());
        card.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => this.openSmartphone((b as HTMLElement).dataset.app as AppRoute)));
      } else if (route === 'nusajek') {
        this.renderNusajek(card);
      } else if (route === 'nusafood') {
        this.renderNusafood(card);
      } else if (route === 'nusamart') {
        this.renderNusamart(card);
      } else if (route === 'nusamap') {
        this.renderNusamap(card);
      } else if (route === 'nusabank') {
        this.renderNusabank(card);
      } else if (route === 'nusawork') {
        this.renderNusawork(card);
      }
    });
  }

  private renderNusajek(card: HTMLElement): void {
    const o = this.save.ojol;
    if (o.online && !this.activeOrder) {
      this.orderSeed += 3.7;
      this.activeOrder = generateOjolOrder(this.orderSeed, this.save.player.x, this.save.player.z);
    }
    const ord = this.activeOrder;
    card.innerHTML = `
      <div class="m-head"><h2 class="m-title" style="color:#4ade80">NUSAJEK Driver</h2><button class="m-btn" id="ph-back">←</button></div>
      <div class="m-tile">
        <div class="m-row">
          <span>Status: <b style="color:${o.online ? '#4ade80' : '#94a3b8'}">${o.online ? 'ONLINE' : 'OFFLINE'}</b></span>
          <button class="m-btn ${o.online ? 'red' : 'green'}" id="nj-toggle">${o.online ? 'Matikan' : 'Mulai Online'}</button>
        </div>
        <div class="m-row" style="font-size:11px;color:var(--muted)">
          <span>Rating ★${o.rating.toFixed(1)}</span><span>${o.trips} Trip</span><span class="kv">${formatRp(o.totalIncome)}</span>
        </div>
      </div>
      ${ord ? `<div class="m-tile" style="border-color:#22c55e">
        <h4>${ord.kind === 'ride' ? 'Antar Penumpang' : ord.kind === 'food' ? 'NUSAFOOD: ' + ord.itemName : 'Kirim Paket'}</h4>
        <p>${ord.customer} · Jemput: ${ord.pickupName} → Antar: ${ord.dropoffName} (${ord.distanceM} m)</p>
        <div class="kv">Tarif: ${formatRp(ord.fare)}</div>
        <div class="m-row" style="margin-top:4px">
          ${ord.status === 'offered' ? `<button class="m-btn green" id="nj-acc">Terima Order</button><button class="m-btn red" id="nj-rej">Tolak</button>` : `<button class="m-btn primary" id="nj-go">Arahkan GPS</button><button class="m-btn green" id="nj-sim">Selesaikan Cepat</button>`}
        </div>
      </div>` : `<div class="m-tile"><p>Aktifkan status Online untuk menerima pesanan penumpang, makanan, dan paket dari warga Pulau Arunika.</p></div>`}
      <div class="m-tile" style="max-height:140px;overflow-y:auto">
        <b style="font-size:11px;color:var(--muted)">Riwayat Pesanan</b>
        ${o.history.length ? o.history.slice(0, 6).map((h) => `<div class="m-row" style="font-size:11px"><span>${h.customer} (${h.kind})</span><span class="kv">+${formatRp(h.fare)}</span></div>`).join('') : '<p>Belum ada riwayat.</p>'}
      </div>`;
    card.querySelector('#ph-back')!.addEventListener('click', () => this.openSmartphone('home'));
    card.querySelector('#nj-toggle')!.addEventListener('click', () => {
      o.online = !o.online;
      if (!o.online) this.activeOrder = null;
      this.openSmartphone('nusajek');
    });
    card.querySelector('#nj-acc')?.addEventListener('click', () => {
      if (!this.activeOrder) return;
      this.activeOrder.status = 'to_pickup';
      this.engine?.setGpsTarget(this.activeOrder.pickup.x, this.activeOrder.pickup.z, this.activeOrder.pickupName);
      this.toast(`Menuju penjemputan di ${this.activeOrder.pickupName}!`);
      this.closeModal();
    });
    card.querySelector('#nj-rej')?.addEventListener('click', () => {
      this.activeOrder = null;
      this.openSmartphone('nusajek');
    });
    card.querySelector('#nj-go')?.addEventListener('click', () => {
      if (!this.activeOrder) return;
      const pt = this.activeOrder.status === 'to_pickup' ? this.activeOrder.pickup : this.activeOrder.dropoff;
      const nm = this.activeOrder.status === 'to_pickup' ? this.activeOrder.pickupName : this.activeOrder.dropoffName;
      this.engine?.setGpsTarget(pt.x, pt.z, nm);
      this.closeModal();
    });
    card.querySelector('#nj-sim')?.addEventListener('click', () => {
      if (!this.activeOrder) return;
      this.activeOrder.status = 'to_dropoff';
      this.handleGpsArrival();
      this.openSmartphone('nusajek');
    });
  }

  private renderNusafood(card: HTMLElement): void {
    const foods = MARKET_ITEMS.filter((i) => i.category === 'pangan' || i.category === 'minuman');
    card.innerHTML = `
      <div class="m-head"><h2 class="m-title" style="color:#f87171">NUSAFOOD</h2><button class="m-btn" id="ph-back">←</button></div>
      <div class="kv">Saldo Tunai: ${formatRp(this.save.player.money)}</div>
      <div style="display:flex;flex-direction:column;gap:7px">
        ${foods.map((f) => `<div class="m-tile"><div class="m-row"><div><h4>${f.name}</h4><p>+${f.hungerRestore || 0} Lapar · +${f.thirstRestore || 0} Haus · +${f.energyRestore || 0} Energi</p></div><button class="m-btn primary" data-buy="${f.id}">${formatRp(f.basePrice)}</button></div></div>`).join('')}
      </div>`;
    card.querySelector('#ph-back')!.addEventListener('click', () => this.openSmartphone('home'));
    card.querySelectorAll('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const def = MARKET_ITEMS.find((i) => i.id === (b as HTMLElement).dataset.buy)!;
        if (this.save.player.money < def.basePrice) { this.toast('Uang tunai tidak cukup.'); return; }
        this.save.player.money -= def.basePrice;
        this.save.player.hunger = clamp(this.save.player.hunger + (def.hungerRestore || 0), 0, 100);
        this.save.player.thirst = clamp(this.save.player.thirst + (def.thirstRestore || 0), 0, 100);
        this.save.player.energy = clamp(this.save.player.energy + (def.energyRestore || 0), 0, 100);
        this.toast(`Menikmati ${def.name}! Kebutuhan tubuh pulih.`);
        this.openSmartphone('nusafood');
      });
    });
  }

  private renderNusamart(card: HTMLElement): void {
    card.innerHTML = `
      <div class="m-head"><h2 class="m-title" style="color:#60a5fa">NUSAMART & Tas</h2><button class="m-btn" id="ph-back">←</button></div>
      <div style="font-size:11px;color:var(--muted)">Inventaris Raka:</div>
      <div class="m-tile">
        ${Object.entries(this.save.inventory).filter(([, q]) => q > 0).map(([id, qty]) => {
          const d = MARKET_ITEMS.find((m) => m.id === id);
          return `<div class="m-row"><span style="font-size:12px">${d?.name || id} ×${qty}</span>${d?.hungerRestore || d?.thirstRestore ? `<button class="m-btn green" data-use="${id}">Pakai</button>` : ''}</div>`;
        }).join('') || '<p>Tas kosong.</p>'}
      </div>
      <div style="font-size:11px;color:var(--muted)">Belanja Kebutuhan:</div>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:200px;overflow-y:auto">
        ${MARKET_ITEMS.map((m) => `<div class="m-row m-tile"><span style="font-size:12px">${m.name}</span><button class="m-btn primary" data-buy="${m.id}">${formatRp(m.basePrice)}</button></div>`).join('')}
      </div>`;
    card.querySelector('#ph-back')!.addEventListener('click', () => this.openSmartphone('home'));
    card.querySelectorAll('[data-use]').forEach((b) => b.addEventListener('click', () => {
      const id = (b as HTMLElement).dataset.use!;
      const d = MARKET_ITEMS.find((m) => m.id === id)!;
      if ((this.save.inventory[id] || 0) <= 0) return;
      this.save.inventory[id] -= 1;
      this.save.player.hunger = clamp(this.save.player.hunger + (d.hungerRestore || 0), 0, 100);
      this.save.player.thirst = clamp(this.save.player.thirst + (d.thirstRestore || 0), 0, 100);
      this.save.player.energy = clamp(this.save.player.energy + (d.energyRestore || 0), 0, 100);
      this.toast(`Menggunakan ${d.name}.`);
      this.openSmartphone('nusamart');
    }));
    card.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const d = MARKET_ITEMS.find((m) => m.id === (b as HTMLElement).dataset.buy)!;
      if (this.save.player.money < d.basePrice) { this.toast('Uang tunai kurang.'); return; }
      this.save.player.money -= d.basePrice;
      this.save.inventory[d.id] = (this.save.inventory[d.id] || 0) + 1;
      this.toast(`Membeli 1 ${d.name} masuk ke tas.`);
      this.openSmartphone('nusamart');
    }));
  }

  private renderNusamap(card: HTMLElement): void {
    const toPct = (v: number) => `${clamp(50 + (v / 320) * 100, 8, 92)}%`;
    card.innerHTML = `
      <div class="m-head"><h2 class="m-title" style="color:#2dd4bf">NUSAMAP Pulau Arunika</h2><button class="m-btn" id="ph-back">←</button></div>
      <div class="map-box">
        ${DISTRICTS.map((d) => `<button class="map-pin" style="left:${toPct(d.center.x)};top:${toPct(d.center.z)};border-color:${d.color}" data-go="${d.center.x},${d.center.z},${d.name}">${d.name}</button>`).join('')}
        <button class="map-pin" style="left:${toPct(-82)};top:${toPct(-74)};background:#991b1b" data-go="-82,-64,Kopdes Merah Putih">Kopdes</button>
        <button class="map-pin" style="left:${toPct(-112)};top:${toPct(-74)};background:#0f766e" data-go="-112,-64,Dapur SPPG">SPPG</button>
        <button class="map-pin" style="left:${toPct(124)};top:${toPct(54)};background:#0369a1" data-go="116,54,Pelabuhan Bahari">Pelabuhan</button>
      </div>
      <p style="font-size:11px;color:var(--muted)">Klik titik kawasan untuk memasang GPS. Tombol di bawah untuk transportasi cepat antar kawasan:</p>
      <div class="m-row">
        ${DISTRICTS.map((d) => `<button class="m-btn" data-tp="${d.center.x},${d.center.z},${d.name}">${d.name.split(' ')[1] || d.name}</button>`).join('')}
      </div>`;
    card.querySelector('#ph-back')!.addEventListener('click', () => this.openSmartphone('home'));
    card.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      const [x, z, nm] = (b as HTMLElement).dataset.go!.split(',');
      this.engine?.setGpsTarget(Number(x), Number(z), nm);
      this.toast(`GPS diarahkan ke ${nm}.`);
      this.closeModal();
    }));
    card.querySelectorAll('[data-tp]').forEach((b) => b.addEventListener('click', () => {
      const [x, z, nm] = (b as HTMLElement).dataset.tp!.split(',');
      this.engine?.teleportTo(Number(x), Number(z) + 10, nm);
      this.closeModal();
    }));
  }

  private renderNusabank(card: HTMLElement): void {
    card.innerHTML = `
      <div class="m-head"><h2 class="m-title" style="color:#38bdf8">NUSABANK</h2><button class="m-btn" id="ph-back">←</button></div>
      <div class="m-tile">
        <div class="m-row"><span>Tunai</span><span class="kv">${formatRp(this.save.player.money)}</span></div>
        <div class="m-row"><span>Saldo Bank</span><span class="kv">${formatRp(this.save.player.bankBalance)}</span></div>
        <div class="m-row" style="margin-top:6px">
          <button class="m-btn green" id="bk-dep">Setor Rp 50.000</button>
          <button class="m-btn sky" id="bk-wd">Tarik Rp 50.000</button>
        </div>
      </div>
      <div class="m-tile">
        <b style="font-size:11px;color:var(--muted)">Harga Pasar Pulau Arunika (Live)</b>
        ${['beras', 'sayur', 'ikan'].map((id) => {
          const d = MARKET_ITEMS.find((m) => m.id === id)!;
          const e = this.save.economy[id];
          return `<div class="m-row" style="font-size:11px"><span>${d.name}</span><span class="kv">${formatRp(e?.price ?? d.basePrice)}/${d.unit}</span></div>`;
        }).join('')}
      </div>
      <div class="m-tile" style="max-height:130px;overflow-y:auto">
        <b style="font-size:11px;color:var(--muted)">Mutasi Rekening</b>
        ${this.save.bankLog.slice(0, 6).map((l) => `<div class="m-row" style="font-size:11px"><span>${l.desc}</span><span class="kv">${formatRp(l.amount)}</span></div>`).join('')}
      </div>`;
    card.querySelector('#ph-back')!.addEventListener('click', () => this.openSmartphone('home'));
    card.querySelector('#bk-dep')!.addEventListener('click', () => {
      if (this.save.player.money < 50000) { this.toast('Uang tunai kurang.'); return; }
      this.save.player.money -= 50000;
      this.save.player.bankBalance += 50000;
      this.save.bankLog.unshift({ id: String(Date.now()), ts: Date.now(), desc: 'Setor Tunai', amount: 50000 });
      this.openSmartphone('nusabank');
    });
    card.querySelector('#bk-wd')!.addEventListener('click', () => {
      if (this.save.player.bankBalance < 50000) { this.toast('Saldo rekening kurang.'); return; }
      this.save.player.bankBalance -= 50000;
      this.save.player.money += 50000;
      this.save.bankLog.unshift({ id: String(Date.now()), ts: Date.now(), desc: 'Tarik Tunai', amount: -50000 });
      this.openSmartphone('nusabank');
    });
  }

  private renderNusawork(card: HTMLElement): void {
    const cur = getJobById(this.save.career.jobId);
    if (this.interviewJob) {
      const j = this.interviewJob;
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">Wawancara: ${j.title}</h2><button class="m-btn" id="iw-back">←</button></div>
        <div class="m-tile">
          <p><b>${j.employer}</b> · Gaji dasar ${formatRp(j.baseSalary)} + bonus ${formatRp(j.bonusPerTask)}</p>
          <p style="margin-top:8px;color:var(--ink)"><b>Pertanyaan:</b> ${j.interviewQ}</p>
          ${j.interviewOptions.map((o, idx) => `<button class="m-btn" style="margin-top:6px;text-align:left;white-space:normal" data-ans="${idx}">${o.label}</button>`).join('')}
        </div>`;
      card.querySelector('#iw-back')!.addEventListener('click', () => { this.interviewJob = null; this.openSmartphone('nusawork'); });
      card.querySelectorAll('[data-ans]').forEach((b) => b.addEventListener('click', () => {
        const idx = Number((b as HTMLElement).dataset.ans);
        const res = evaluateJobInterview(j, this.save.player.reputation, idx);
        if (res.accepted) {
          this.save.career.jobId = j.id;
          this.save.career.level = 1;
          this.save.career.xp = 0;
          this.toast(res.reason);
        } else {
          this.toast(res.reason);
        }
        this.interviewJob = null;
        this.openSmartphone('nusawork');
      }));
      return;
    }

    card.innerHTML = `
      <div class="m-head"><h2 class="m-title" style="color:#fbbf24">NUSAWORK (15 Profesi)</h2><button class="m-btn" id="ph-back">←</button></div>
      ${cur ? `<div class="m-tile" style="border-color:var(--gold)">
        <div class="m-row"><h4>${cur.title} (Lv.${this.save.career.level})</h4><button class="m-btn red" id="nw-resign">Resign</button></div>
        <p>${cur.employer} · ${cur.activityHint}</p>
        <div class="m-row"><span class="kv">Shift: ${this.save.career.shiftsDone}</span><button class="m-btn green" id="nw-shift">Kerjakan Shift</button></div>
      </div>` : ''}
      <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto">
        ${JOBS.map((j) => `<div class="m-tile">
          <div class="m-row"><h4>${j.title}</h4><span class="kv">${formatRp(j.baseSalary)}</span></div>
          <p>${j.employer} · ${j.requirements}</p>
          <div class="m-row" style="margin-top:3px">
            <button class="m-btn primary" data-apply="${j.id}">${this.save.career.jobId === j.id ? 'Aktif' : 'Lamar'}</button>
            <button class="m-btn" data-gps="${j.landmarkId}">GPS Lokasi</button>
          </div>
        </div>`).join('')}
      </div>`;
    card.querySelector('#ph-back')!.addEventListener('click', () => this.openSmartphone('home'));
    card.querySelector('#nw-resign')?.addEventListener('click', () => {
      this.save.career.jobId = null;
      this.toast('Anda mengundurkan diri dari pekerjaan saat ini.');
      this.openSmartphone('nusawork');
    });
    card.querySelector('#nw-shift')?.addEventListener('click', () => {
      if (!cur) return;
      const pay = computeShiftPay(cur, this.save.career.level, 1.0);
      this.save.player.money += pay;
      this.save.stats.totalEarned += pay;
      this.save.player.energy = clamp(this.save.player.energy - 14, 0, 100);
      const promo = addCareerXp(this.save.career, 45);
      this.toast(`Shift ${cur.title} selesai! +${formatRp(pay)}${promo.promoted ? ` · PROMOSI Lv.${promo.newLevel}!` : ''}`);
      this.openSmartphone('nusawork');
    });
    card.querySelectorAll('[data-apply]').forEach((b) => b.addEventListener('click', () => {
      this.interviewJob = JOBS.find((j) => j.id === (b as HTMLElement).dataset.apply) || null;
      this.openSmartphone('nusawork');
    }));
    card.querySelectorAll('[data-gps]').forEach((b) => b.addEventListener('click', () => {
      const lm = LANDMARKS.find((l) => l.id === (b as HTMLElement).dataset.gps);
      if (lm) { this.engine?.setGpsTarget(lm.x, lm.z, lm.name); this.toast(`GPS ke ${lm.name}`); this.closeModal(); }
    }));
  }

  // ----------------------------------------------------------------
  // LANDMARK MODALS (KOPDES, SPPG, RUMAH, BENGKEL/DEALER, SPBU, ETC)
  // ----------------------------------------------------------------
  private openNpcDialog(name: string, role: string, dialog: string): void {
    this.save.player.social = clamp(this.save.player.social + 2, 0, 1000);
    this.showModal((card) => {
      card.className = 'modal-card narrow';
      card.innerHTML = `
        <div class="m-head"><div><h2 class="m-title">${name}</h2><div style="font-size:11px;color:var(--gold)">${role}</div></div><button class="m-btn" id="np-c">Tutup</button></div>
        <p style="font-size:14px;color:var(--ink);line-height:1.6">"${dialog}"</p>
        <div class="m-row"><button class="m-btn primary" id="np-chat">Sapa Ramah (+Sosial)</button></div>`;
      card.querySelector('#np-c')!.addEventListener('click', () => this.closeModal());
      card.querySelector('#np-chat')!.addEventListener('click', () => {
        this.save.player.reputation = clamp(this.save.player.reputation + 1, 0, 1000);
        this.toast(`Hubungan dengan ${name} semakin akrab (+1 Reputasi).`);
        this.closeModal();
      });
    });
  }

  private openLandmarkModal(lm: LandmarkDef): void {
    if (lm.kind === 'kopdes') return this.openKopdesModal();
    if (lm.kind === 'sppg') return this.openSppgModal();
    if (lm.kind === 'sekolah') return this.openSchoolModal();
    if (lm.kind === 'rumah' || lm.kind === 'penginapan') return this.openHomeModal(lm.name);
    if (lm.kind === 'bengkel' || lm.kind === 'mall') return this.openVehicleShopModal();
    if (lm.kind === 'spbu') {
      const vt = this.save.vehicles.active;
      const spec = VEHICLES[vt];
      this.save.vehicles.fuel[vt] = spec.fuelCap;
      this.save.player.money = Math.max(0, this.save.player.money - 15000);
      this.toast(`BBM ${spec.name} terisi penuh (-Rp 15.000).`);
      return;
    }
    if (lm.kind === 'pelabuhan' || lm.kind === 'pantai') {
      this.save.stats.fishCaught += 1;
      this.save.inventory.ikan = (this.save.inventory.ikan || 0) + 1;
      this.save.player.energy = clamp(this.save.player.energy - 6, 0, 100);
      this.toast('Mantap! Anda memancing 1 kg Ikan Laut Segar di Kota Bahari.');
      return;
    }
    if (lm.kind === 'tpi' || lm.kind === 'pasar') {
      const fish = this.save.inventory.ikan || 0;
      const rice = this.save.inventory.beras || 0;
      if (fish > 0) {
        const pay = fish * 29000;
        this.save.player.money += pay;
        this.save.inventory.ikan = 0;
        this.toast(`Menjual ${fish} kg ikan di ${lm.name}: +${formatRp(pay)}`);
      } else if (rice > 0 && lm.kind === 'pasar') {
        const pay = rice * 17500;
        this.save.player.money += pay;
        this.save.inventory.beras = 0;
        this.toast(`Menjual ${rice} kg beras di Pasar: +${formatRp(pay)}`);
      } else {
        this.openSmartphone('nusamart');
      }
      return;
    }
    if (lm.kind === 'warkop') {
      this.save.player.money = Math.max(0, this.save.player.money - 6000);
      this.save.player.thirst = clamp(this.save.player.thirst + 30, 0, 100);
      this.save.player.energy = clamp(this.save.player.energy + 35, 0, 100);
      this.save.player.social = clamp(this.save.player.social + 3, 0, 1000);
      this.engine?.setSitting(true);
      this.toast('Ngopi tubruk & nongkrong santai di Warkop Mas Bro!');
      return;
    }
    if (lm.kind === 'restoran') {
      this.save.player.money = Math.max(0, this.save.player.money - 15000);
      this.save.player.hunger = 100;
      this.save.player.thirst = clamp(this.save.player.thirst + 30, 0, 100);
      this.toast(`Makan kenyang di ${lm.name}! (-Rp 15.000)`);
      return;
    }
    if (lm.kind === 'barber') {
      this.save.player.money = Math.max(0, this.save.player.money - 15000);
      this.save.player.reputation = clamp(this.save.player.reputation + 2, 0, 1000);
      this.toast('Potong rambut rapi di Pangkas Rambut Garuda! (+2 Reputasi)');
      return;
    }
    if (lm.kind === 'stasiun' || lm.kind === 'terminal') {
      this.openSmartphone('nusamap');
      return;
    }
    // Generic job / info / balai desa modal
    if (lm.kind === 'balai') {
      this.openJournalModal();
      return;
    }
    const job = lm.jobId ? getJobById(lm.jobId) : null;
    if (job) {
      const pay = computeShiftPay(job, this.save.career.level, 1.0);
      this.save.player.money += pay;
      this.save.stats.totalEarned += pay;
      this.save.player.energy = clamp(this.save.player.energy - 10, 0, 100);
      const promo = addCareerXp(this.save.career, 40);
      this.toast(`Kerja di ${lm.name} (${job.title}) selesai! +${formatRp(pay)}${promo.promoted ? ` · PROMOSI Lv.${promo.newLevel}!` : ''}`);
    } else {
      this.toast(`Mengunjungi ${lm.name} (${lm.actionLabel || 'Lokasi Umum'}).`);
    }
  }

  private openKopdesModal(): void {
    const k = this.save.kopdes;
    this.showModal((card) => {
      card.innerHTML = `
        <div class="m-head">
          <div><h2 class="m-title" style="color:#f87171">KOPDES MERAH PUTIH</h2><div style="font-size:11px;color:var(--muted)">Desa Sukamaju · Rantai Pasok Petani, Nelayan & Warga</div></div>
          <button class="m-btn" id="kp-close">Tutup</button>
        </div>
        <div class="m-grid-3">
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Kas Koperasi</span><span class="kv">${formatRp(k.cash)}</span></div>
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Total Laba</span><span class="kv">${formatRp(k.totalProfit)}</span></div>
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Uang Raka</span><span class="kv">${formatRp(this.save.player.money)}</span></div>
        </div>
        <div class="m-grid-2">
          ${['beras', 'sayur', 'ikan', 'bumbu', 'mie_instan', 'air_mineral'].map((id) => {
            const def = MARKET_ITEMS.find((m) => m.id === id)!;
            const qty = k.stock[id] || 0;
            return `<div class="m-tile">
              <div class="m-row"><h4>${def.name}</h4><span class="kv">Stok: ${qty}</span></div>
              <p>Pasok dari petani/nelayan lokal lalu jual ke warga.</p>
              <div class="m-row">
                <button class="m-btn sky" data-kbuy="${id}">Pasok +5</button>
                <button class="m-btn green" data-ksell="${id}">Jual 5</button>
              </div>
            </div>`;
          }).join('')}
        </div>
        <div class="m-tile" style="max-height:110px;overflow-y:auto">
          <b style="font-size:11px;color:var(--muted)">Laporan Transaksi</b>
          ${k.transactions.slice(0, 6).map((t) => `<div class="m-row" style="font-size:11px"><span>${t.label} (×${t.qty})</span><span class="kv">${formatRp(t.amount)}</span></div>`).join('') || '<p>Belum ada transaksi.</p>'}
        </div>`;
      card.querySelector('#kp-close')!.addEventListener('click', () => this.closeModal());
      card.querySelectorAll('[data-kbuy]').forEach((b) => b.addEventListener('click', () => {
        const res = kopdesBuySupply(this.save, (b as HTMLElement).dataset.kbuy!, 5);
        this.toast(res.msg);
        this.openKopdesModal();
      }));
      card.querySelectorAll('[data-ksell]').forEach((b) => b.addEventListener('click', () => {
        const res = kopdesSellToCitizens(this.save, (b as HTMLElement).dataset.ksell!, 5);
        this.toast(res.msg);
        this.openKopdesModal();
      }));
    });
  }

  private openSppgModal(): void {
    const s = this.save.sppg;
    this.showModal((card) => {
      card.innerHTML = `
        <div class="m-head">
          <div><h2 class="m-title" style="color:#2dd4bf">DAPUR SPPG — MBG</h2><div style="font-size:11px;color:var(--muted)">Jadwal: ${s.scheduleLabel} · Skor: ${s.score}</div></div>
          <button class="m-btn" id="sp-close">Tutup</button>
        </div>
        <div class="m-grid-3">
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Stok Bahan</span><span style="font-size:11px">Beras ${s.ingredients.beras} · Sayur ${s.ingredients.sayur}<br/>Ikan ${s.ingredients.ikan} · Bumbu ${s.ingredients.bumbu}</span></div>
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Kotak Siap</span><span class="kv">${s.packedBoxes} Kotak</span></div>
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Terkirim Hari Ini</span><span class="kv">${s.deliveredToday}/${s.dailyTarget}</span></div>
        </div>
        <div class="m-tile">
          <h4>Mini-Game Pengolahan & Pengemasan MBG</h4>
          <p>Tahap aktif: <b>${this.cookStage === 0 ? '1. Siapkan Bahan' : this.cookStage === 1 ? '2. Masak Higienis' : '3. Kemas & Susun Kotak'}</b></p>
          <div class="m-row" style="margin-top:6px">
            <button class="m-btn sky" id="sp-restock">Pasok Bahan (-Rp 25.000)</button>
            <button class="m-btn primary" id="sp-step">${this.cookStage === 0 ? 'Cuci & Potong Bahan' : this.cookStage === 1 ? 'Masak Lauk & Nasi' : 'Kemas 3 Kotak MBG'}</button>
            <button class="m-btn green" id="sp-gps">GPS ke Sekolah</button>
          </div>
        </div>`;
      card.querySelector('#sp-close')!.addEventListener('click', () => this.closeModal());
      card.querySelector('#sp-restock')!.addEventListener('click', () => {
        if (this.save.player.money < 25000) { this.toast('Uang kurang untuk beli bahan.'); return; }
        this.save.player.money -= 25000;
        s.ingredients.beras += 6; s.ingredients.sayur += 6; s.ingredients.ikan += 6; s.ingredients.bumbu += 6;
        this.toast('Bahan dapur SPPG berhasil diisi ulang!');
        this.openSppgModal();
      });
      card.querySelector('#sp-step')!.addEventListener('click', () => {
        if (this.cookStage < 2) {
          this.cookStage += 1;
          this.openSppgModal();
        } else {
          const res = sppgCookAndPack(this.save, 3);
          this.cookStage = 0;
          this.toast(res.msg);
          this.openSppgModal();
        }
      });
      card.querySelector('#sp-gps')!.addEventListener('click', () => {
        this.engine?.setGpsTarget(-82, -104, 'SDN Sukamaju 01');
        this.toast('Antar kotak MBG ke SDN Sukamaju 01!');
        this.closeModal();
      });
    });
  }

  private openSchoolModal(): void {
    const res = sppgDeliverToSchool(this.save);
    this.toast(res.msg);
    if (!res.ok) this.openSppgModal();
  }

  private openHomeModal(title: string): void {
    this.showModal((card) => {
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">${title}</h2><button class="m-btn" id="hm-close">Tutup</button></div>
        <div class="m-row">
          <button class="m-btn primary" id="hm-sleep">Tidur & Istirahat (Energi 100%)</button>
          <button class="m-btn green" id="hm-save">Simpan Permainan</button>
        </div>
        <b style="font-size:12px;color:var(--gold)">Lemari Pakaian Raka</b>
        <div class="m-grid-3">
          ${OUTFITS.map((o) => {
            const owned = this.save.player.ownedOutfits.includes(o.id);
            const active = this.save.player.outfit === o.id;
            return `<div class="m-tile">
              <h4>${o.name}</h4><p>${o.role}</p>
              <button class="m-btn ${active ? 'green' : 'primary'}" data-outfit="${o.id}">${active ? 'Dipakai' : owned ? 'Pakai' : formatRp(o.price)}</button>
            </div>`;
          }).join('')}
        </div>`;
      card.querySelector('#hm-close')!.addEventListener('click', () => this.closeModal());
      card.querySelector('#hm-sleep')!.addEventListener('click', () => {
        this.save.player.energy = 100;
        this.save.world.day += 1;
        this.save.world.timeOfDay = 7.0;
        this.engine?.setTimeOfDay(7.0);
        this.toast(`Bangun segar! Hari ke-${this.save.world.day}, pukul 07:00.`);
        this.closeModal();
      });
      card.querySelector('#hm-save')!.addEventListener('click', () => this.openSaveLoadModal('save'));
      card.querySelectorAll('[data-outfit]').forEach((b) => b.addEventListener('click', () => {
        const id = (b as HTMLElement).dataset.outfit as OutfitId;
        const def = OUTFITS.find((o) => o.id === id)!;
        if (!this.save.player.ownedOutfits.includes(id)) {
          if (this.save.player.money < def.price) { this.toast('Uang tunai tidak cukup.'); return; }
          this.save.player.money -= def.price;
          this.save.player.ownedOutfits.push(id);
        }
        this.engine?.setOutfit(id);
        this.toast(`Raka memakai ${def.name}.`);
        this.openHomeModal(title);
      }));
    });
  }

  private openVehicleShopModal(): void {
    const vt = this.save.vehicles.active;
    this.showModal((card) => {
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">BENGKEL & SHOWROOM KENDARAAN</h2><span class="kv">${formatRp(this.save.player.money)}</span><button class="m-btn" id="vs-c">Tutup</button></div>
        <div class="m-row">
          <button class="m-btn green" id="vs-fix">Perbaiki ${VEHICLES[vt].name} (Rp 20.000)</button>
          <button class="m-btn sky" id="vs-wash">Cuci Motor/Mobil (Rp 10.000)</button>
        </div>
        <div class="m-grid-2">
          ${(Object.keys(VEHICLES) as VehicleTypeId[]).map((id) => {
            const v = VEHICLES[id];
            const owned = this.save.vehicles.owned.includes(id);
            return `<div class="m-tile">
              <div class="m-row"><h4>${v.name}</h4><span class="kv">${owned ? 'Dimiliki' : formatRp(v.price)}</span></div>
              <p>${v.description}</p>
              <button class="m-btn ${owned ? 'sky' : 'primary'}" data-vbuy="${id}">${owned ? 'Gunakan' : 'Beli'}</button>
            </div>`;
          }).join('')}
        </div>`;
      card.querySelector('#vs-c')!.addEventListener('click', () => this.closeModal());
      card.querySelector('#vs-fix')!.addEventListener('click', () => {
        this.save.player.money = Math.max(0, this.save.player.money - 20000);
        this.save.vehicles.damage[vt] = 0;
        this.toast(`${VEHICLES[vt].name} kembali mulus 100%!`);
      });
      card.querySelector('#vs-wash')!.addEventListener('click', () => {
        this.save.player.money = Math.max(0, this.save.player.money - 10000);
        this.toast(`${VEHICLES[vt].name} kinclong setelah dicuci!`);
      });
      card.querySelectorAll('[data-vbuy]').forEach((b) => b.addEventListener('click', () => {
        const id = (b as HTMLElement).dataset.vbuy as VehicleTypeId;
        const spec = VEHICLES[id];
        if (!this.save.vehicles.owned.includes(id)) {
          if (this.save.player.money < spec.price) { this.toast('Uang belum cukup untuk membeli kendaraan ini.'); return; }
          this.save.player.money -= spec.price;
          this.save.vehicles.owned.push(id);
          this.save.vehicles.fuel[id] = spec.fuelCap;
          this.toast(`Selamat! ${spec.name} kini milik Anda.`);
        }
        this.save.vehicles.active = id;
        this.engine?.refreshVehicles();
        this.openVehicleShopModal();
      }));
    });
  }

  private openJournalModal(): void {
    const st = this.save.stats;
    this.showModal((card) => {
      card.innerHTML = `
        <div class="m-head"><h2 class="m-title">BALAI DESA — JURNAL & STATISTIK</h2><button class="m-btn" id="jr-c">Tutup</button></div>
        <div class="m-grid-3">
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Jarak Jalan</span><span class="kv">${Math.round(st.distanceWalked)} m</span></div>
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Jarak Berkendara</span><span class="kv">${Math.round(st.distanceDriven)} m</span></div>
          <div class="m-tile"><span style="font-size:10px;color:var(--muted)">Total Pendapatan</span><span class="kv">${formatRp(st.totalEarned)}</span></div>
        </div>
        <div class="m-tile"><b>Jurnal Misi</b>${this.save.missions.map((m) => `<p>• ${m}</p>`).join('')}</div>
        <div class="m-tile"><b>Achievement</b>${this.save.achievements.map((a) => `<p>★ ${a}</p>`).join('')}</div>`;
      card.querySelector('#jr-c')!.addEventListener('click', () => this.closeModal());
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  (window as any).NusantaraApp = new NusantaraApp();
});
