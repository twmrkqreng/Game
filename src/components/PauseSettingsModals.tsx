import { Pause, Play, Save, Settings, Trash2, X } from 'lucide-react';
import { DifficultyId, DIFFICULTY, GfxQuality } from '../game/survivalData';
import { GameSettings, HudSnapshot } from '../game/engine/Flight407Engine';

export function PauseModal({
  snap,
  onResume,
  onOpenSettings,
  onSave,
  onToMenu,
}: {
  snap: HudSnapshot;
  onResume: () => void;
  onOpenSettings: () => void;
  onSave: () => void;
  onToMenu: () => void;
}) {
  if (snap.screen !== 'paused') return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-5">
      <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#0a130f] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pause className="h-5 w-5 text-[#e9c46a]" />
            <h2 className="font-display text-2xl font-bold tracking-wider text-[#f4f1ea] uppercase">
              Permainan Dijeda
            </h2>
          </div>
          <span className="font-mono-num text-xs text-[#e9c46a]">HARI {snap.day}</span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-black/35 p-3 text-center">
          <div>
            <div className="text-[10px] text-[#9aa89d] uppercase">Tebang</div>
            <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">
              Lv.{snap.skills.tebang}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#9aa89d] uppercase">Meramu</div>
            <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">
              Lv.{snap.skills.ramu}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#9aa89d] uppercase">Lari</div>
            <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">
              Lv.{snap.skills.lari}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e9c46a] py-2.5 text-xs font-extrabold tracking-widest text-[#09120e] uppercase hover:bg-[#f2d282]"
          >
            <Play className="h-4 w-4 fill-current" />
            Lanjutkan
          </button>
          <button
            type="button"
            onClick={onSave}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#5fa967]/45 bg-[#5fa967]/15 py-2.5 text-xs font-bold tracking-wider text-[#9ce2a3] uppercase hover:bg-[#5fa967]/25"
          >
            <Save className="h-4 w-4" />
            Simpan Permainan
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/6 py-2.5 text-xs font-bold tracking-wider text-[#f4f1ea] uppercase hover:bg-white/12"
          >
            <Settings className="h-4 w-4 text-[#e9c46a]" />
            Pengaturan
          </button>
          <button
            type="button"
            onClick={onToMenu}
            className="mt-1 cursor-pointer rounded-lg border border-[#d94e45]/35 bg-[#d94e45]/12 py-2 text-xs font-bold tracking-wider text-[#f5b0aa] uppercase hover:bg-[#d94e45]/25"
          >
            Keluar ke Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onChange,
  onResetSave,
}: {
  open: boolean;
  settings: GameSettings;
  onClose: () => void;
  onChange: (patch: Partial<GameSettings>) => void;
  onResetSave: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4">
      <div className="modal-scroll max-h-[86vh] w-full max-w-md overflow-y-auto rounded-xl border border-white/15 bg-[#0a130f] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold tracking-wider text-[#e9c46a] uppercase">
            Pengaturan
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pengaturan"
            className="cursor-pointer rounded p-1 text-[#b8c2ba] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div>
            <div className="mb-1.5 font-bold tracking-wider text-[#b8c2ba] uppercase">
              Kualitas Grafis
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['LOW', 'MED', 'HIGH'] as GfxQuality[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onChange({ gfx: g })}
                  className={`cursor-pointer rounded border py-2 font-mono-num text-xs font-bold ${
                    settings.gfx === g
                      ? 'border-[#e9c46a] bg-[#e9c46a]/20 text-[#e9c46a]'
                      : 'border-white/15 bg-white/5 text-[#cfd7d0]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 font-bold tracking-wider text-[#b8c2ba] uppercase">
              Tingkat Kesulitan
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(DIFFICULTY) as DifficultyId[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChange({ diff: d })}
                  className={`cursor-pointer rounded border py-2 text-[11px] font-bold capitalize ${
                    settings.diff === d
                      ? 'border-[#e9c46a] bg-[#e9c46a]/20 text-[#e9c46a]'
                      : 'border-white/15 bg-white/5 text-[#cfd7d0]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[#cfd7d0]">
              <span>Sensitivitas Kamera</span>
              <span className="font-mono-num text-[#e9c46a]">{settings.sens.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.2"
              step="0.1"
              value={settings.sens}
              onChange={(e) => onChange({ sens: parseFloat(e.target.value) })}
              className="survival-range w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[#cfd7d0]">
              <span>Skala Tombol Sentuh</span>
              <span className="font-mono-num text-[#e9c46a]">
                {Math.round(settings.scale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.8"
              max="1.3"
              step="0.05"
              value={settings.scale}
              onChange={(e) => onChange({ scale: parseFloat(e.target.value) })}
              className="survival-range w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[#cfd7d0]">
              <span>Volume Efek Suara (SFX)</span>
              <span className="font-mono-num text-[#e9c46a]">
                {Math.round(settings.sfx * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfx}
              onChange={(e) => onChange({ sfx: parseFloat(e.target.value) })}
              className="survival-range w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[#cfd7d0]">
              <span>Volume Suara Alam &amp; Musik</span>
              <span className="font-mono-num text-[#e9c46a]">
                {Math.round(settings.amb * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.amb}
              onChange={(e) => onChange({ amb: parseFloat(e.target.value) })}
              className="survival-range w-full"
            />
          </div>

          <button
            type="button"
            onClick={onResetSave}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#d94e45]/45 bg-[#d94e45]/15 py-2.5 text-xs font-bold text-[#ffb8b2] uppercase hover:bg-[#d94e45]/25"
          >
            <Trash2 className="h-4 w-4" />
            Hapus Data Save
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  text,
  onConfirm,
  onCancel,
}: {
  text: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!text) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-sm rounded-xl border border-[#e9c46a]/40 bg-[#0b1510] p-5 shadow-2xl">
        <p className="text-sm leading-relaxed text-[#f4f1ea]">{text}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-md border border-white/20 bg-white/6 px-4 py-2 text-xs font-bold text-[#cfd7d0] hover:bg-white/12"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer rounded-md bg-[#e9c46a] px-4 py-2 text-xs font-extrabold text-[#09120e] uppercase hover:bg-[#f2d282]"
          >
            Ya, Lanjutkan
          </button>
        </div>
      </div>
    </div>
  );
}
