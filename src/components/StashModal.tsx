import { useState } from 'react';
import { ArrowLeft, ArrowRight, Box, X } from 'lucide-react';
import { ITEMS } from '../game/survivalData';
import { HudSnapshot } from '../game/engine/Flight407Engine';

interface Props {
  open: boolean;
  snap: HudSnapshot;
  onClose: () => void;
  onPut: (item: string, fullStack: boolean) => void;
  onTake: (item: string, fullStack: boolean) => void;
  onPutAll: () => void;
  onTakeAll: () => void;
}

export function StashModal({
  open,
  snap,
  onClose,
  onPut,
  onTake,
  onPutAll,
  onTakeAll,
}: Props) {
  const [fullStack, setFullStack] = useState(false);

  if (!open) return null;

  const invEntries = Object.entries(snap.inv).filter(([, v]) => v > 0);
  const stashEntries = Object.entries(snap.stash).filter(([, v]) => v > 0);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-3 sm:p-6">
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0a130f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Box className="h-5 w-5 text-[#e9c46a]" />
            <h2 className="font-display text-2xl font-bold tracking-wider text-[#f4f1ea] uppercase">
              Peti Markas
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFullStack((v) => !v)}
              className="cursor-pointer rounded border border-[#e9c46a]/45 bg-[#e9c46a]/15 px-2.5 py-1 font-mono-num text-[11px] font-bold text-[#e9c46a]"
            >
              Mode: {fullStack ? 'Stack' : '1×'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Peti"
              className="cursor-pointer rounded p-1 text-[#b8c2ba] hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-white/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {/* Player Bag */}
          <div className="flex min-h-0 flex-col p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-[#b8c2ba] uppercase">
                Tas Kamu
              </span>
              <button
                type="button"
                onClick={onPutAll}
                className="cursor-pointer rounded border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-bold text-[#e9c46a] hover:bg-white/15"
              >
                Simpan Semua
              </button>
            </div>
            <div className="modal-scroll flex max-h-60 flex-col gap-1 overflow-y-auto pr-1 sm:max-h-none sm:flex-1">
              {invEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#88948a]">Tas kosong.</div>
              ) : (
                invEntries.map(([name, qty]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onPut(name, fullStack)}
                    className="flex cursor-pointer items-center justify-between rounded border border-white/10 bg-white/4 px-3 py-2 text-left text-xs hover:border-[#e9c46a]/45 hover:bg-white/8"
                  >
                    <span className="truncate font-semibold text-[#f4f1ea]">
                      {ITEMS[name]?.icon || '📦'} {name}
                    </span>
                    <span className="flex items-center gap-1.5 font-mono-num text-[#e9c46a]">
                      ×{qty}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Stash */}
          <div className="flex min-h-0 flex-col p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-[#b8c2ba] uppercase">
                Isi Peti Markas
              </span>
              <button
                type="button"
                onClick={onTakeAll}
                className="cursor-pointer rounded border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-bold text-[#9ce2a3] hover:bg-white/15"
              >
                Ambil Semua
              </button>
            </div>
            <div className="modal-scroll flex max-h-60 flex-col gap-1 overflow-y-auto pr-1 sm:max-h-none sm:flex-1">
              {stashEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#88948a]">Peti kosong.</div>
              ) : (
                stashEntries.map(([name, qty]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onTake(name, fullStack)}
                    className="flex cursor-pointer items-center justify-between rounded border border-white/10 bg-white/4 px-3 py-2 text-left text-xs hover:border-[#5fa967]/50 hover:bg-white/8"
                  >
                    <span className="flex items-center gap-1.5 font-mono-num text-[#9ce2a3]">
                      <ArrowLeft className="h-3.5 w-3.5" />
                      ×{qty}
                    </span>
                    <span className="truncate font-semibold text-[#f4f1ea]">
                      {ITEMS[name]?.icon || '📦'} {name}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
