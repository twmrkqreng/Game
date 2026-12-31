import { useState } from 'react';
import { Flame, Hammer, Package, Wrench, X } from 'lucide-react';
import { BUILD_ICONS, ITEMS, RECIPES } from '../game/survivalData';
import { canAfford } from '../game/survivalLogic';
import { HudSnapshot } from '../game/engine/Flight407Engine';

export type BagTab = 'craft' | 'build' | 'cook';

interface Props {
  open: boolean;
  initialTab: BagTab;
  snap: HudSnapshot;
  onClose: () => void;
  onUseItem: (name: string) => void;
  onAssignHotbar: (name: string) => void;
  onCraft: (recipeIdx: number) => void;
}

export function InventoryModal({
  open,
  initialTab,
  snap,
  onClose,
  onUseItem,
  onAssignHotbar,
  onCraft,
}: Props) {
  const [tab, setTab] = useState<BagTab>(initialTab);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  if (!open) return null;

  const owned = Object.entries(snap.inv).filter(([, v]) => v > 0);
  const activeItem =
    selectedItem && (snap.inv[selectedItem] || 0) > 0
      ? selectedItem
      : owned[0]?.[0] || null;
  const activeMeta = activeItem ? ITEMS[activeItem] : null;

  const indexedRecipes = RECIPES.map((r, idx) => ({ r, idx })).filter(
    (x) => x.r.category === tab
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-3 sm:p-6">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0a130f] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-[#e9c46a]" />
            <h2 className="font-display text-2xl font-bold tracking-wider text-[#f4f1ea] uppercase">
              Tas &amp; Kerajinan
            </h2>
            {snap.nearFire && (
              <span className="ml-2 flex items-center gap-1 rounded bg-[#e8833a]/20 px-2 py-0.5 text-[10px] font-bold text-[#f9b572]">
                <Flame className="h-3 w-3" /> Dekat Api Unggun
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Tas"
            className="cursor-pointer rounded p-1.5 text-[#b8c2ba] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body 2-column */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-white/10 md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Left: Inventory */}
          <div className="flex min-h-0 flex-col p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-bold tracking-wider text-[#b8c2ba] uppercase">
              <span>Inventaris</span>
              <span className="font-mono-num text-[#e9c46a]">{owned.length} jenis</span>
            </div>

            <div className="modal-scroll grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4 md:max-h-none md:flex-1">
              {owned.length === 0 ? (
                <div className="col-span-full py-10 text-center text-xs text-[#8f9b91]">
                  Tas masih kosong. Kumpulkan ranting, batu, atau buah di sekitar pulau.
                </div>
              ) : (
                owned.map(([name, count]) => {
                  const def = ITEMS[name];
                  const isSel = activeItem === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setSelectedItem(name)}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border p-2 text-center transition ${
                        isSel
                          ? 'border-[#e9c46a] bg-[#e9c46a]/15'
                          : 'border-white/10 bg-white/4 hover:bg-white/8'
                      }`}
                    >
                      <span className="text-xl leading-none">{def?.icon || '📦'}</span>
                      <span className="mt-1 line-clamp-1 text-[10px] font-semibold text-[#e7ede8]">
                        {name}
                      </span>
                      <span className="font-mono-num text-[10px] font-bold text-[#e9c46a]">
                        ×{count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {activeItem && activeMeta && (
              <div className="mt-3 rounded-lg border border-white/12 bg-black/35 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#f4f1ea]">
                      {activeMeta.icon} {activeItem}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#b8c2ba]">
                      {activeMeta.desc}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#e9c46a]">
                    ×{snap.inv[activeItem] || 0}
                  </span>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onUseItem(activeItem)}
                    className="flex-1 cursor-pointer rounded bg-[#e9c46a] px-3 py-1.5 text-xs font-extrabold text-[#09120e] uppercase hover:bg-[#f2d282]"
                  >
                    Pakai
                  </button>
                  <button
                    type="button"
                    onClick={() => onAssignHotbar(activeItem)}
                    className="flex-1 cursor-pointer rounded border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-bold text-[#f4f1ea] hover:bg-white/15"
                  >
                    Ke Hotbar {snap.selectedSlot + 1}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Craft / Build / Cook */}
          <div className="flex min-h-0 flex-col p-4">
            <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-lg bg-black/40 p-1">
              {(
                [
                  { id: 'craft', label: 'Rakit', icon: Wrench },
                  { id: 'build', label: 'Bangun', icon: Hammer },
                  { id: 'cook', label: 'Masak', icon: Flame },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-2 text-xs font-bold transition ${
                      active
                        ? 'bg-[#e9c46a] text-[#09120e]'
                        : 'text-[#c4cec6] hover:bg-white/8'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            {tab === 'cook' && !snap.nearFire && (
              <div className="mb-2 rounded border border-[#e8833a]/40 bg-[#e8833a]/12 px-3 py-2 text-[11px] text-[#f7be85]">
                Dekati Api Unggun yang menyala untuk memasak makanan &amp; merebus air.
              </div>
            )}

            <div className="modal-scroll flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1 md:max-h-none md:flex-1">
              {indexedRecipes.map(({ r, idx }) => {
                const afford = canAfford(snap.inv, r.cost);
                const cookBlocked = tab === 'cook' && !snap.nearFire;
                const enabled = afford && !cookBlocked;
                const icon = BUILD_ICONS[r.name] || ITEMS[r.name]?.icon || '🛠️';
                return (
                  <div
                    key={`${r.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/4 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#f4f1ea]">
                        <span>{icon}</span>
                        <span className="truncate">{r.name}</span>
                        {r.amt && r.amt > 1 && (
                          <span className="font-mono-num text-[10px] text-[#e9c46a]">
                            ×{r.amt}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px]">
                        {Object.entries(r.cost).map(([k, q]) => {
                          const have = snap.inv[k] || 0;
                          return (
                            <span
                              key={k}
                              className={have >= q ? 'text-[#92d097]' : 'text-[#e39b95]'}
                            >
                              {k} {have}/{q}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!enabled}
                      onClick={() => onCraft(idx)}
                      className={`shrink-0 rounded px-3 py-1.5 text-[11px] font-extrabold uppercase ${
                        enabled
                          ? 'cursor-pointer bg-[#e9c46a] text-[#09120e] hover:bg-[#f2d282]'
                          : 'cursor-not-allowed bg-white/8 text-[#7d8a80]'
                      }`}
                    >
                      {tab === 'build' ? 'Pasang' : tab === 'cook' ? 'Masak' : 'Rakit'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
