import { useRef, useState } from 'react';
import {
  Backpack,
  CloudRain,
  CloudSun,
  Crosshair,
  Droplets,
  Eye,
  Flame,
  Heart,
  MessageSquare,
  Pause,
  RotateCw,
  Settings,
  ShieldAlert,
  Sun,
  Thermometer,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import { HudSnapshot } from '../game/engine/Flight407Engine';

interface Props {
  snap: HudSnapshot;
  onSetTool: (slot: number) => void;
  onOpenBag: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onCycleGfx: () => void;
  onToggleView: () => void;
  onToggleSprint: () => void;
  onJump: () => void;
  onAction: () => void;
  onJoystick: (x: number, y: number) => void;
  onSetPulling: (v: boolean) => void;
  onRotatePlace: () => void;
  onCancelPlace: () => void;
  onSendChat: (msg: string) => void;
}

function VitalBar({
  icon,
  val,
  max = 100,
  color,
  capPct,
  label,
}: {
  icon: React.ReactNode;
  val: number;
  max?: number;
  color: string;
  capPct?: number;
  label: string;
}) {
  const pct = Math.max(0, Math.min(100, (val / max) * 100));
  return (
    <div className="flex items-center gap-1.5" aria-label={label}>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center opacity-90">{icon}</span>
      <div className="relative h-2 w-24 overflow-hidden rounded-full bg-black/55 sm:w-28">
        <div
          className="h-full rounded-full transition-[width] duration-150"
          style={{ width: `${pct}%`, background: color }}
        />
        {capPct !== undefined && capPct > 0 && (
          <div
            className="absolute inset-y-0 right-0 bg-[#5d2624]/85"
            style={{ width: `${capPct}%` }}
            title="Stamina terbatas oleh infeksi"
          />
        )}
      </div>
      <span className="w-7 text-right font-mono-num text-[10px] font-semibold text-[#e6ece7]">
        {Math.round(val)}
      </span>
    </div>
  );
}

export function HudOverlay({
  snap,
  onSetTool,
  onOpenBag,
  onOpenSettings,
  onPause,
  onCycleGfx,
  onToggleView,
  onToggleSprint,
  onJump,
  onAction,
  onJoystick,
  onSetPulling,
  onRotatePlace,
  onCancelPlace,
  onSendChat,
}: Props) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyActive = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  if (snap.screen !== 'playing') return null;

  const tempNorm = Math.max(0, Math.min(100, ((snap.temp - 32) / 7) * 100));
  const tempColor =
    snap.temp < 35 ? '#5cb8ff' : snap.temp < 36.2 ? '#9fd3e8' : snap.temp > 37.8 ? '#f07144' : '#e9c46a';

  const statusTags = [
    snap.bleed && { key: 'bleed', label: 'Pendarahan', cls: 'bg-[#8f2424] text-[#ffd4d1]' },
    snap.inf && { key: 'inf', label: 'Infeksi', cls: 'bg-[#6b2f61] text-[#f5d2f0]' },
    snap.pois && { key: 'pois', label: 'Keracunan', cls: 'bg-[#366425] text-[#d6f5c7]' },
    snap.limp && { key: 'limp', label: 'Pincang', cls: 'bg-[#7d5220] text-[#ffe1b8]' },
    snap.cold && { key: 'cold', label: 'Kedinginan', cls: 'bg-[#1e5378] text-[#cdeaff]' },
  ].filter(Boolean) as Array<{ key: string; label: string; cls: string }>;

  const scale = Math.max(0.8, Math.min(1.3, snap.settings.scale || 1));

  const updateJoy = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onJoystick(dx / maxR, dy / maxR);
  };

  const resetJoy = () => {
    joyActive.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  const WeatherIcon =
    snap.weatherId === 'cerah'
      ? Sun
      : snap.weatherId === 'mendung'
        ? CloudSun
        : CloudRain;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Top-Left Vitals & Environment */}
      <div className="pointer-events-auto absolute top-3 left-3 flex flex-col gap-1.5">
        <div className="rounded-lg border border-white/12 bg-[#09120e]/82 px-3 py-2 shadow-lg">
          <div className="mb-1.5 flex items-center justify-between gap-3 border-b border-white/10 pb-1">
            <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#e9c46a]">
              HARI {snap.day} · {snap.clockText}
            </span>
            <span className="flex items-center gap-1 text-[10px] font-semibold text-[#cfd7d0]">
              <WeatherIcon className="h-3.5 w-3.5 text-[#9fd3e8]" />
              {snap.weatherLabel}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <VitalBar
              icon={<Heart className="h-3.5 w-3.5 text-[#e25a52]" />}
              val={snap.hp}
              color="#d94e45"
              label="Kesehatan"
            />
            <VitalBar
              icon={<Utensils className="h-3.5 w-3.5 text-[#e6a04c]" />}
              val={snap.food}
              color="#d98936"
              label="Lapar"
            />
            <VitalBar
              icon={<Droplets className="h-3.5 w-3.5 text-[#4ea8de]" />}
              val={snap.water}
              color="#3d9cd6"
              label="Haus"
            />
            <VitalBar
              icon={<Zap className="h-3.5 w-3.5 text-[#e9c46a]" />}
              val={snap.sta}
              color="#d6b44d"
              capPct={snap.inf ? 40 : 0}
              label="Stamina"
            />
            <div className="flex items-center gap-1.5" aria-label="Suhu Tubuh">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                <Thermometer className="h-3.5 w-3.5" style={{ color: tempColor }} />
              </span>
              <div className="relative h-2 w-24 overflow-hidden rounded-full bg-black/55 sm:w-28">
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{ width: `${tempNorm}%`, background: tempColor }}
                />
              </div>
              <span
                className="w-10 text-right font-mono-num text-[10px] font-semibold"
                style={{ color: tempColor }}
              >
                {snap.temp.toFixed(1)}°C
              </span>
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold tracking-wide text-[#b9c5bc]">
            <span className="text-[#9fd0a3]">
              {snap.zone === 'base' ? 'ZONA: PULAU UTAMA' : 'ZONA: EKSPEDISI'}
            </span>
            {snap.nearFire && (
              <span className="flex items-center gap-0.5 text-[#f6a65a]">
                <Flame className="h-3 w-3" /> Hangat
              </span>
            )}
            {snap.underRoof && <span className="text-[#d7dec7]">· Berteduh</span>}
            {snap.swimming && <span className="text-[#6ec2f0]">· Berenang</span>}
          </div>
        </div>

        {statusTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {statusTags.map((s) => (
              <span
                key={s.key}
                className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase shadow ${s.cls}`}
              >
                <ShieldAlert className="h-3 w-3" />
                {s.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Top-Center Compass (2-track: cardinals top, landmarks bottom) */}
      <div className="pointer-events-none absolute top-3 left-1/2 hidden -translate-x-1/2 sm:block">
        <div className="relative h-9 w-80 overflow-hidden rounded-md border border-white/14 bg-[#09120e]/84 md:w-96">
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#e9c46a]/55" />
          {snap.compass
            .filter((m) => m.dist === undefined)
            .map((m) => (
              <div
                key={m.id}
                className="absolute top-0.5 flex -translate-x-1/2 items-center justify-center whitespace-nowrap"
                style={{ left: `${m.leftPct}%` }}
              >
                <span className="font-mono-num text-[10px] font-extrabold text-[#f4f1ea]">
                  {m.label}
                </span>
              </div>
            ))}
          {(() => {
            const placed: number[] = [];
            return snap.compass
              .filter((m) => m.dist !== undefined)
              .sort((a, b) => (a.dist ?? 999) - (b.dist ?? 999))
              .filter((m) => {
                if (placed.some((px) => Math.abs(px - m.leftPct) < 16)) return false;
                placed.push(m.leftPct);
                return true;
              })
              .map((m) => (
                <div
                  key={m.id}
                  className="absolute bottom-0.5 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap"
                  style={{ left: `${m.leftPct}%` }}
                >
                  <span className="font-mono-num text-[9px] font-bold text-[#e9c46a]">
                    {m.label}
                  </span>
                  <span className="font-mono-num text-[8px] text-[#b9c5bc]">
                    {Math.round(m.dist ?? 0)}m
                  </span>
                </div>
              ));
          })()}
        </div>
      </div>

      {/* Top-Right Utility Controls */}
      <div className="pointer-events-auto absolute top-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onCycleGfx}
          title="Ubah kualitas grafis"
          className="cursor-pointer rounded-md border border-white/14 bg-[#09120e]/84 px-2.5 py-2 font-mono-num text-[10px] font-bold text-[#e9c46a] hover:bg-[#14231c]"
        >
          {snap.settings.gfx}
        </button>
        <button
          type="button"
          onClick={onOpenBag}
          aria-label="Buka Tas"
          title="Tas & Crafting (I)"
          className="flex cursor-pointer items-center gap-1 rounded-md border border-white/14 bg-[#09120e]/84 px-2.5 py-2 text-[11px] font-bold text-[#f4f1ea] hover:bg-[#14231c]"
        >
          <Backpack className="h-3.5 w-3.5 text-[#e9c46a]" />
          <span className="hidden sm:inline">Tas</span>
        </button>
        {snap.mpActive && (
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            aria-label="Chat"
            className="cursor-pointer rounded-md border border-[#4ea8de]/40 bg-[#09120e]/84 p-2 text-[#8acbf0] hover:bg-[#14231c]"
          >
            <MessageSquare className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Pengaturan"
          className="cursor-pointer rounded-md border border-white/14 bg-[#09120e]/84 p-2 text-[#d7dfd9] hover:bg-[#14231c]"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onPause}
          aria-label="Jeda"
          className="cursor-pointer rounded-md border border-white/14 bg-[#09120e]/84 p-2 text-[#d7dfd9] hover:bg-[#14231c]"
        >
          <Pause className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Extraction progress bar */}
      {snap.extractActive && (
        <div className="pointer-events-none absolute top-14 left-1/2 w-64 -translate-x-1/2 rounded-lg border border-[#5fa967]/50 bg-[#09140f]/90 p-2.5 text-center shadow-xl">
          <div className="text-[11px] font-extrabold tracking-widest text-[#9ce2a3] uppercase">
            Ekstraksi Mercusuar · {Math.ceil(snap.extractSec)}d
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/60">
            <div
              className="h-full rounded-full bg-[#5fa967]"
              style={{ width: `${Math.min(100, snap.extractPct)}%` }}
            />
          </div>
        </div>
      )}

      {/* Center Reticle & Contextual Target */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        {snap.targetLabel ? (
          <Crosshair className="h-5 w-5 text-[#e9c46a]/90" />
        ) : (
          <div className="h-1.5 w-1.5 rounded-full bg-white/70 ring-1 ring-black/60" />
        )}
        {snap.targetLabel && (
          <div className="mt-2 rounded border border-[#e9c46a]/40 bg-[#09120e]/86 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-[#f4f1ea] shadow">
            {snap.targetLabel}
          </div>
        )}
      </div>

      {/* Transient feedback message */}
      {snap.message && (
        <div className="pointer-events-none fixed inset-x-0 top-44 flex justify-center px-4 sm:inset-x-auto sm:top-auto sm:bottom-24 sm:left-1/2 sm:-translate-x-1/2 sm:px-0">
          <div className="max-w-xs rounded border border-white/15 bg-[#09120e]/88 px-3.5 py-1.5 text-center text-[11px] font-semibold text-[#f4f1ea] shadow-lg sm:max-w-sm sm:text-xs">
            {snap.message}
          </div>
        </div>
      )}

      {/* Log feed (desktop top-right below buttons) */}
      {snap.logs.length > 0 && (
        <div className="pointer-events-none absolute top-14 right-3 hidden max-w-[230px] flex-col items-end gap-1 md:flex">
          {snap.logs.slice(-3).map((l, i) => (
            <div
              key={`${i}-${l}`}
              className="rounded bg-[#09120e]/74 px-2 py-0.5 text-right text-[10px] text-[#cfd8d0]"
            >
              {l}
            </div>
          ))}
        </div>
      )}

      {/* Fishing Minigame */}
      {snap.fishingActive && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 flex w-64 -translate-x-1/2 flex-col gap-2 rounded-xl border border-[#4ea8de]/45 bg-[#091418]/92 p-3 shadow-2xl">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#9fd7f8]">
            <span>MEMANCING</span>
            <span className="font-mono-num">{Math.round(snap.fishingPg)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/60">
            <div className="h-full bg-[#5fa967]" style={{ width: `${snap.fishingPg}%` }} />
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#c7d3db]">
            <span>Tegangan Senar</span>
            <span className="font-mono-num">{Math.round(snap.fishingTen)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/60">
            <div
              className="h-full"
              style={{
                width: `${snap.fishingTen}%`,
                background: snap.fishingTen > 78 ? '#d94e45' : '#e9c46a',
              }}
            />
          </div>
          <button
            type="button"
            onPointerDown={() => onSetPulling(true)}
            onPointerUp={() => onSetPulling(false)}
            onPointerLeave={() => onSetPulling(false)}
            onPointerCancel={() => onSetPulling(false)}
            className="mt-1 cursor-pointer rounded-lg bg-[#4ea8de] py-2 text-xs font-extrabold tracking-wider text-[#061116] uppercase active:bg-[#76c3f0]"
          >
            Tahan untuk Tarik
          </button>
        </div>
      )}

      {/* Building Placement Toolbar */}
      {snap.placingName && (
        <div className="pointer-events-auto absolute bottom-20 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[#e9c46a]/55 bg-[#0a1410]/92 px-3 py-2 shadow-xl">
          <span className="text-xs font-bold text-[#e9c46a]">{snap.placingName}</span>
          <button
            type="button"
            onClick={onRotatePlace}
            className="flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Putar 90° (R)
          </button>
          <button
            type="button"
            onClick={onCancelPlace}
            className="flex cursor-pointer items-center gap-1 rounded border border-[#d94e45]/50 bg-[#d94e45]/20 px-2.5 py-1 text-[11px] font-bold text-[#ffb9b3] hover:bg-[#d94e45]/35"
          >
            <X className="h-3.5 w-3.5" />
            Batal
          </button>
        </div>
      )}

      {/* Bottom-Center Hotbar */}
      <div className="pointer-events-auto absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-white/12 bg-[#09120e]/88 p-1 shadow-lg">
        {snap.hotbar.map((slot, i) => {
          const active = snap.selectedSlot === i;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSetTool(i)}
              title={slot.item || `Slot ${i + 1}`}
              className={`relative flex h-10 w-10 cursor-pointer flex-col items-center justify-center rounded-md border transition sm:h-12 sm:w-12 ${
                active
                  ? 'border-[#e9c46a] bg-[#e9c46a]/18'
                  : 'border-white/10 bg-black/30 hover:bg-white/10'
              }`}
            >
              <span className="absolute top-0.5 left-1 font-mono-num text-[9px] text-[#9aa89d]">
                {i + 1}
              </span>
              <span className="text-lg leading-none">{slot.icon || ''}</span>
              {slot.item && slot.count > 1 && (
                <span className="absolute right-1 bottom-0.5 font-mono-num text-[9px] font-bold text-[#f4f1ea]">
                  {slot.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom-Left Touch Virtual Joystick */}
      <div
        ref={joyRef}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          joyActive.current = e.pointerId;
          updateJoy(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (joyActive.current === e.pointerId) updateJoy(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (joyActive.current === e.pointerId) resetJoy();
        }}
        onPointerCancel={resetJoy}
        className="pointer-events-auto absolute bottom-20 left-3 flex h-20 w-20 touch-none items-center justify-center rounded-full border border-white/20 bg-[#09120e]/60 md:hidden"
        style={{ transform: `scale(${scale})`, transformOrigin: 'bottom left' }}
      >
        <div
          className="h-9 w-9 rounded-full border border-[#e9c46a]/70 bg-[#e9c46a]/32"
          style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
        />
      </div>

      {/* Bottom-Right Action Cluster */}
      <div
        className="pointer-events-auto absolute right-3 bottom-20 flex flex-col items-end gap-1.5 sm:right-4 sm:bottom-4 sm:gap-2"
        style={{ transform: `scale(${scale})`, transformOrigin: 'bottom right' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleView}
            title="Kamera TPP/FPP (V)"
            className="flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-[#09120e]/82 px-2.5 py-2 text-[10px] font-bold text-[#e6ece7] hover:bg-[#14231c]"
          >
            <Eye className="h-3.5 w-3.5 text-[#e9c46a]" />
            {snap.firstPerson ? 'FPP' : 'TPP'}
          </button>
          <button
            type="button"
            onClick={onToggleSprint}
            className={`cursor-pointer rounded-md border px-2.5 py-2 text-[10px] font-bold uppercase ${
              snap.sprinting
                ? 'border-[#e9c46a] bg-[#e9c46a]/25 text-[#f7e1a1]'
                : 'border-white/15 bg-[#09120e]/82 text-[#d7dfd9]'
            }`}
          >
            Lari
          </button>
          <button
            type="button"
            onClick={onJump}
            className="cursor-pointer rounded-md border border-white/15 bg-[#09120e]/82 px-2.5 py-2 text-[10px] font-bold text-[#f4f1ea] uppercase active:bg-white/20"
          >
            Lompat
          </button>
        </div>
        <button
          type="button"
          onClick={onAction}
          className="cursor-pointer rounded-lg border border-[#e9c46a]/65 bg-[#e9c46a] px-5 py-2.5 text-xs font-extrabold tracking-widest text-[#09120e] uppercase shadow-lg active:bg-[#d8b357]"
        >
          {snap.actionLabel || 'AKSI'}
        </button>
      </div>

      {/* MP Quick Chat Box */}
      {chatOpen && snap.mpActive && (
        <div className="pointer-events-auto absolute top-14 right-3 w-64 rounded-lg border border-[#4ea8de]/40 bg-[#09120e]/94 p-2.5 shadow-xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              onSendChat(chatText.trim());
              setChatText('');
              setChatOpen(false);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={chatText}
              maxLength={36}
              placeholder="Ketik pesan..."
              onChange={(e) => setChatText(e.target.value)}
              className="survival-input flex-1 rounded border border-white/15 bg-black/50 px-2 py-1.5 text-xs text-white outline-none focus:border-[#4ea8de]"
            />
            <button
              type="submit"
              className="cursor-pointer rounded bg-[#4ea8de] px-2.5 py-1 text-xs font-bold text-[#07100c]"
            >
              Kirim
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
