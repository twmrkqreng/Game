import { useState } from 'react';
import {
  BookOpen,
  Compass,
  Play,
  RefreshCw,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { DifficultyId, DIFFICULTY, SURVIVAL_TIPS } from '../game/survivalData';
import { HudSnapshot } from '../game/engine/Flight407Engine';

export type TitleView = 'main' | 'solo' | 'mp' | 'guide';

interface Props {
  snap: HudSnapshot;
  onStartSolo: (diff: DifficultyId) => void;
  onContinueSave: () => void;
  onUpdateName: (name: string) => void;
  onMpHost: (title: string, isPub: boolean, diff: DifficultyId) => void;
  onMpJoinCode: (code: string) => void;
  onMpJoinTarget: (targetId: string) => void;
  onMpScan: () => void;
  onMpEnterHost: () => void;
  onToMenu: () => void;
  onRespawn: () => void;
}

export function TitleScreen({
  snap,
  onStartSolo,
  onContinueSave,
  onUpdateName,
  onMpHost,
  onMpJoinCode,
  onMpJoinTarget,
  onMpScan,
  onMpEnterHost,
  onToMenu,
  onRespawn,
}: Props) {
  const [view, setView] = useState<TitleView>('main');
  const [selectedDiff, setSelectedDiff] = useState<DifficultyId>(snap.settings.diff);
  const [roomTitle, setRoomTitle] = useState(`Ekspedisi ${snap.playerName}`);
  const [isPub, setIsPub] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [nameInput, setNameInput] = useState(snap.playerName);

  if (snap.screen === 'dead') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080d0b]/82 p-6">
        <div className="w-full max-w-md rounded-xl border border-[#d94e45]/45 bg-[#0c1411] p-7 text-center shadow-2xl">
          <div className="font-display text-5xl font-bold tracking-[0.14em] text-[#e05b52]">
            GUGUR
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#cfd7d0]">
            {snap.deadText || 'Kamu tidak berhasil bertahan di pulau terpencil ini.'}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onRespawn}
              className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e9c46a] px-4 py-3 text-xs font-extrabold tracking-widest text-[#09120e] uppercase hover:bg-[#f1d183]"
            >
              <RotateCcw className="h-4 w-4" />
              Mulai Ulang
            </button>
            <button
              type="button"
              onClick={() => {
                setView('main');
                onToMenu();
              }}
              className="flex-1 cursor-pointer rounded-lg border border-white/20 bg-white/5 px-4 py-3 text-xs font-bold tracking-widest text-[#f4f1ea] uppercase hover:bg-white/10"
            >
              Menu Utama
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (snap.screen !== 'title') return null;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden">
      {/* Asymmetric scrims keep right/center 3D island flyover bright and uncluttered */}
      <div className="title-scrim pointer-events-none absolute inset-0" />
      <div className="title-bottom-scrim pointer-events-none absolute inset-x-0 bottom-0 h-32" />

      {/* Top minimal distress line */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-10">
        <div className="flex items-center gap-3 font-mono-num text-[11px] tracking-[0.22em] text-[#e9c46a]/90 uppercase">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#e9c46a]" />
          MAYDAY · 08°24′S 116°08′E
        </div>
        <div className="hidden items-center gap-2 font-mono-num text-[11px] tracking-widest text-[#c6d0c8] sm:flex">
          <span>OPEN WORLD 3D</span>
          <span className="text-white/30">·</span>
          <span>PULAU TROPIS &amp; EKSPEDISI</span>
        </div>
      </div>

      {/* Main left-anchored content area */}
      <div className="relative z-10 flex flex-1 items-center px-6 py-6 sm:px-10">
        {view === 'main' && (
          <div className="flex w-full max-w-md flex-col items-start">
            {/* Bespoke SVG title lockup */}
            <svg
              viewBox="0 0 420 112"
              className="w-[300px] sm:w-[400px]"
              aria-label="Flight 407 Island Survival"
            >
              <g fill="none" stroke="#e9c46a" strokeWidth="2.2" opacity="0.9">
                <path d="M4 18 L18 4 L96 4" />
                <path d="M4 94 L18 108 L180 108" />
                <line x1="210" y1="22" x2="395" y2="22" strokeWidth="1" opacity="0.4" />
              </g>
              <g fill="#e9c46a" transform="translate(362, 6) scale(0.85)">
                <path d="M18 1 L22 10 L35 16 L35 20 L22 17 L21 26 L26 29 L26 32 L18 30 L10 32 L10 29 L15 26 L14 17 L1 20 L1 16 L14 10 Z" />
              </g>
              <text
                x="14"
                y="68"
                fill="#f4f1ea"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="800"
                fontSize="66"
                letterSpacing="5"
              >
                FLIGHT 407
              </text>
              <text
                x="16"
                y="94"
                fill="#e9c46a"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="600"
                fontSize="21"
                letterSpacing="6.5"
              >
                ISLAND SURVIVAL
              </text>
            </svg>

            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#d3dbd4]">
              Bertahan hidup dari bangkai pesawat di kepulauan tropis liar. Kelola suhu tubuh,
              luka, perburuan, bangun markas modular, dan berlayar menuju mercusuar ekstraksi.
            </p>

            <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={() => onStartSolo(selectedDiff)}
                className="flex cursor-pointer items-center justify-center gap-2.5 rounded-lg bg-[#e9c46a] px-6 py-3.5 text-sm font-extrabold tracking-[0.14em] text-[#09120e] uppercase shadow-lg transition hover:bg-[#f3d485]"
              >
                <Play className="h-4 w-4 fill-current" />
                Mulai Bertahan
              </button>

              {snap.hasSave && (
                <button
                  type="button"
                  onClick={onContinueSave}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#e9c46a]/45 bg-[#0e1a14]/90 px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#e9c46a] uppercase transition hover:bg-[#172a20]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Lanjutkan Save
                </button>
              )}

              <div className="mt-1 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setView('solo')}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-white/15 bg-[#0a130f]/82 px-2 py-2.5 text-[11px] font-semibold text-[#e6ece7] hover:border-[#e9c46a]/40 hover:bg-[#13221a]"
                >
                  <Compass className="h-4 w-4 text-[#e9c46a]" />
                  <span>Solo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('mp');
                    onMpScan();
                  }}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-white/15 bg-[#0a130f]/82 px-2 py-2.5 text-[11px] font-semibold text-[#e6ece7] hover:border-[#e9c46a]/40 hover:bg-[#13221a]"
                >
                  <Users className="h-4 w-4 text-[#4ea8de]" />
                  <span>Mabar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView('guide')}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-white/15 bg-[#0a130f]/82 px-2 py-2.5 text-[11px] font-semibold text-[#e6ece7] hover:border-[#e9c46a]/40 hover:bg-[#13221a]"
                >
                  <BookOpen className="h-4 w-4 text-[#6cb874]" />
                  <span>Panduan</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'solo' && (
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#09120e]/92 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#e9c46a] uppercase">
                Mode Solo
              </h2>
              <button
                type="button"
                onClick={() => setView('main')}
                className="cursor-pointer rounded p-1 text-[#b8c2ba] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <label className="mt-4 block text-xs font-semibold tracking-wider text-[#b8c2ba] uppercase">
              Nama Penyintas
            </label>
            <input
              type="text"
              value={nameInput}
              maxLength={14}
              onChange={(e) => {
                setNameInput(e.target.value);
                onUpdateName(e.target.value);
              }}
              className="survival-input mt-1.5 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-[#f4f1ea] outline-none focus:border-[#e9c46a]/60"
            />

            <div className="mt-4 text-xs font-semibold tracking-wider text-[#b8c2ba] uppercase">
              Tingkat Kesulitan
            </div>
            <div className="mt-2 flex flex-col gap-2">
              {(Object.keys(DIFFICULTY) as DifficultyId[]).map((id) => {
                const active = selectedDiff === id;
                const p = DIFFICULTY[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedDiff(id)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition ${
                      active
                        ? 'border-[#e9c46a] bg-[#e9c46a]/15 text-[#f4f1ea]'
                        : 'border-white/12 bg-white/5 text-[#c8d1c9] hover:bg-white/10'
                    }`}
                  >
                    <span className="text-sm font-bold">{p.label}</span>
                    <span className="font-mono-num text-[11px] text-[#b8c2ba]">
                      Bandit {p.banditCount} · Drain {p.drain}×
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-start="true"
              onClick={() => onStartSolo(selectedDiff)}
              className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e9c46a] px-4 py-3 text-xs font-extrabold tracking-widest text-[#09120e] uppercase hover:bg-[#f3d485]"
            >
              <Play className="h-4 w-4 fill-current" />
              Mulai Permainan Baru
            </button>
          </div>
        )}

        {view === 'mp' && (
          <div className="modal-scroll max-h-[84vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/15 bg-[#09120e]/94 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#4ea8de] uppercase">
                Multiplayer P2P (PeerJS)
              </h2>
              <button
                type="button"
                onClick={() => setView('main')}
                className="cursor-pointer rounded p-1 text-[#b8c2ba] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 rounded-lg border border-[#e9c46a]/28 bg-[#e9c46a]/10 px-3 py-2 text-[11px] leading-relaxed text-[#e8d5a1]">
              Koneksi P2P menggunakan PeerJS membutuhkan akses internet dan server signaling publik
              yang aktif. Dalam mode offline/terisolasi, gunakan Mode Solo.
            </p>

            {snap.mpStatus && (
              <div className="mt-3 rounded border border-white/12 bg-black/40 px-3 py-2 font-mono-num text-[11px] text-[#c7d4cb]">
                {snap.mpStatus}
              </div>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[11px] font-semibold tracking-wider text-[#b8c2ba] uppercase">
                  Nama Kamu
                </label>
                <input
                  type="text"
                  value={nameInput}
                  maxLength={14}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    onUpdateName(e.target.value);
                  }}
                  className="survival-input mt-1 w-full rounded border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white outline-none focus:border-[#4ea8de]"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold tracking-wider text-[#b8c2ba] uppercase">
                  Judul Room
                </label>
                <input
                  type="text"
                  value={roomTitle}
                  maxLength={20}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  className="survival-input mt-1 w-full rounded border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white outline-none focus:border-[#4ea8de]"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPub(!isPub)}
                className={`cursor-pointer rounded border px-3 py-1.5 text-[11px] font-bold ${
                  isPub
                    ? 'border-[#5fa967]/60 bg-[#5fa967]/20 text-[#9ce2a3]'
                    : 'border-white/20 bg-white/5 text-[#cfd7d0]'
                }`}
              >
                {isPub ? 'Room Publik' : 'Room Privat'}
              </button>
              <button
                type="button"
                onClick={() => onMpHost(roomTitle, isPub, selectedDiff)}
                className="flex-1 cursor-pointer rounded bg-[#4ea8de] px-3 py-1.5 text-xs font-extrabold text-[#07100c] uppercase hover:bg-[#6db8e6]"
              >
                Buat Room
              </button>
              {snap.mpHostRoom && (
                <button
                  type="button"
                  onClick={onMpEnterHost}
                  className="cursor-pointer rounded bg-[#e9c46a] px-3 py-1.5 text-xs font-extrabold text-[#09120e] uppercase"
                >
                  Masuk ({snap.mpHostRoom.code})
                </button>
              )}
            </div>

            <div className="mt-4 flex gap-2">
              <input
                type="text"
                placeholder="Kode Room (mis. AB12)"
                value={joinCode}
                maxLength={8}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="survival-input flex-1 rounded border border-white/15 bg-black/40 px-3 py-2 font-mono-num text-xs uppercase text-white outline-none focus:border-[#4ea8de]"
              />
              <button
                type="button"
                onClick={() => joinCode.trim() && onMpJoinCode(joinCode.trim())}
                className="cursor-pointer rounded border border-[#4ea8de]/60 bg-[#4ea8de]/20 px-4 py-2 text-xs font-bold text-[#93cff4] uppercase hover:bg-[#4ea8de]/30"
              >
                Gabung
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-[#b8c2ba] uppercase">
                Room Publik Terdeteksi
              </span>
              <button
                type="button"
                onClick={onMpScan}
                className="flex cursor-pointer items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-[11px] text-[#cfd7d0] hover:bg-white/10"
              >
                <RefreshCw className="h-3 w-3" />
                Pindai
              </button>
            </div>
            <div className="mt-2 flex flex-col gap-1.5">
              {snap.mpRooms.length === 0 ? (
                <div className="rounded border border-white/10 bg-black/30 px-3 py-3 text-center text-xs text-[#9ca89e]">
                  Belum ada room publik ditemukan.
                </div>
              ) : (
                snap.mpRooms.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => onMpJoinTarget(r.code)}
                    className="flex cursor-pointer items-center justify-between rounded border border-white/12 bg-white/5 px-3 py-2 text-left text-xs hover:bg-white/10"
                  >
                    <div>
                      <div className="font-bold text-[#f4f1ea]">{r.title}</div>
                      <div className="font-mono-num text-[10px] text-[#a9b4ab]">
                        {r.code} · {r.diff}
                      </div>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#e9c46a]">
                      {r.cnt}/{r.max}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {view === 'guide' && (
          <div className="modal-scroll max-h-[84vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/15 bg-[#09120e]/94 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#6cb874] uppercase">
                Panduan Survival
              </h2>
              <button
                type="button"
                onClick={() => setView('main')}
                className="cursor-pointer rounded p-1 text-[#b8c2ba] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#cfd7d0]">
              <div className="rounded border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-[#e9c46a]">Kontrol Utama</div>
                <p className="mt-1">
                  PC: <span className="font-mono-num">WASD / Panah</span> bergerak,{' '}
                  <span className="font-mono-num">Shift</span> lari,{' '}
                  <span className="font-mono-num">Spasi</span> lompat,{' '}
                  <span className="font-mono-num">E / Klik</span> interaksi &amp; serang,{' '}
                  <span className="font-mono-num">I</span> tas,{' '}
                  <span className="font-mono-num">V</span> kamera TPP/FPP,{' '}
                  <span className="font-mono-num">R</span> putar bangunan,{' '}
                  <span className="font-mono-num">1–6</span> hotbar,{' '}
                  <span className="font-mono-num">Esc</span> jeda.
                </p>
              </div>
              <div className="rounded border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-[#4ea8de]">Lokasi Penting Pulau</div>
                <p className="mt-1">
                  Bangkai Pesawat Flight 407 &amp; Kargo Suplai · Air Terjun Utara · Gua Rahasia
                  (Tebing Barat) · Reruntuhan Kuno (Timur Laut) · Perahu Rusak (Pantai Timur) ·
                  Pulau Ekspedisi &amp; Mercusuar Ekstraksi.
                </p>
              </div>
              <div className="rounded border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-[#e8833a]">Suhu Tubuh &amp; Status Luka</div>
                <p className="mt-1">
                  Malam hari, hujan, dan berenang menurunkan suhu tubuh. Berlindung di bawah atap
                  atau nyalakan api unggun untuk menghangatkan diri. Obati pendarahan sebelum
                  menjadi infeksi yang membatasi stamina maksimal.
                </p>
              </div>
              <div className="rounded border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-[#6cb874]">Tips Cepat</div>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {SURVIVAL_TIPS.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom subtle hint */}
      <div className="relative z-10 flex items-center justify-between px-6 pb-5 font-mono-num text-[11px] text-[#b4bfb6] sm:px-10">
        <span>SAVE LOKAL · AUTO-ADAPTIF GRAFIS</span>
        <span className="hidden sm:inline">KONTROL KEYBOARD &amp; SENTUH ANDROID</span>
      </div>
    </div>
  );
}
