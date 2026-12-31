import { useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { HudOverlay } from './components/HudOverlay';
import { BagTab, InventoryModal } from './components/InventoryModal';
import {
  ConfirmModal,
  PauseModal,
  SettingsModal,
} from './components/PauseSettingsModals';
import { StashModal } from './components/StashModal';
import { TitleScreen } from './components/TitleScreen';
import { Flight407Engine, HudSnapshot } from './game/engine/Flight407Engine';
import { RECIPES } from './game/survivalData';

function Flight407App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Flight407Engine | null>(null);

  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [bagTab, setBagTab] = useState<BagTab>('craft');
  const [stashOpen, setStashOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    text: string;
    onYes: () => void;
  } | null>(null);

  // Mount Three.js engine exactly once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new Flight407Engine(el, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;

    engine.onOpenBag = () => {
      setBagTab('craft');
      setStashOpen(false);
      setSettingsOpen(false);
      setBagOpen((v) => !v);
    };
    engine.onOpenCook = () => {
      setBagTab('cook');
      setStashOpen(false);
      setSettingsOpen(false);
      setBagOpen(true);
    };
    engine.onOpenStash = () => {
      setBagOpen(false);
      setSettingsOpen(false);
      setStashOpen(true);
    };
    engine.onConfirm = (text, onYes) => {
      setConfirmState({ text, onYes });
    };

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startDirectPlay();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep engine modal flag in sync with React overlays
  useEffect(() => {
    const anyModal = bagOpen || stashOpen || settingsOpen || confirmState !== null;
    engineRef.current?.setModalOpen(anyModal);
  }, [bagOpen, stashOpen, settingsOpen, confirmState]);

  // Ensure Escape closes any open React modal before engine pauses
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (confirmState !== null) {
          e.stopPropagation();
          setConfirmState(null);
        } else if (settingsOpen) {
          e.stopPropagation();
          setSettingsOpen(false);
        } else if (bagOpen) {
          e.stopPropagation();
          setBagOpen(false);
        } else if (stashOpen) {
          e.stopPropagation();
          setStashOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [bagOpen, stashOpen, settingsOpen, confirmState]);

  const closeAllModals = () => {
    setBagOpen(false);
    setStashOpen(false);
    setSettingsOpen(false);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07100c]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="game-canvas-wrap fixed inset-0 z-0" />

      {snap && (
        <>
          <CutsceneOverlay
            snap={snap}
            onSkip={() => engineRef.current?.skipCutscene()}
          />

          <TitleScreen
            snap={snap}
            onStartSolo={(diff) => {
              closeAllModals();
              engineRef.current?.startNewSolo(diff);
            }}
            onContinueSave={() => {
              closeAllModals();
              engineRef.current?.continueSave();
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onUpdateName={(name) => engineRef.current?.setPlayerName(name)}
            onMpHost={(title, isPub, diff) =>
              engineRef.current?.mpHost(title, isPub, diff)
            }
            onMpJoinCode={(code) => engineRef.current?.mpJoinCode(code)}
            onMpJoinTarget={(id) => engineRef.current?.mpJoinTarget(id)}
            onMpScan={() => engineRef.current?.mpScan()}
            onMpEnterHost={() => engineRef.current?.mpEnterHost()}
            onToMenu={() => {
              closeAllModals();
              engineRef.current?.toMenu();
            }}
            onRespawn={() => {
              closeAllModals();
              engineRef.current?.startNewSolo(snap.settings.diff);
            }}
          />

          <HudOverlay
            snap={snap}
            onSetTool={(slot) => engineRef.current?.setTool(slot)}
            onOpenBag={() => {
              setBagTab('craft');
              setStashOpen(false);
              setSettingsOpen(false);
              setBagOpen(true);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onPause={() => {
              closeAllModals();
              engineRef.current?.pause();
            }}
            onCycleGfx={() => engineRef.current?.cycleGfx()}
            onToggleView={() => engineRef.current?.toggleView()}
            onToggleSprint={() => engineRef.current?.toggleSprint()}
            onJump={() => engineRef.current?.jump()}
            onAction={() => engineRef.current?.triggerAction()}
            onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
            onSetPulling={(v) => engineRef.current?.setPulling(v)}
            onRotatePlace={() => engineRef.current?.rotatePlace()}
            onCancelPlace={() => engineRef.current?.cancelPlace()}
            onSendChat={(msg) => engineRef.current?.mpSendChat(msg)}
          />

          <InventoryModal
            key={bagOpen ? `bag-${bagTab}` : 'bag-closed'}
            open={bagOpen}
            initialTab={bagTab}
            snap={snap}
            onClose={() => setBagOpen(false)}
            onUseItem={(name) => engineRef.current?.useItem(name)}
            onAssignHotbar={(name) => engineRef.current?.assignHotbar(name)}
            onCraft={(idx) => {
              engineRef.current?.craftRecipe(idx);
              if (RECIPES[idx]?.category === 'build') {
                setBagOpen(false);
              }
            }}
          />

          <StashModal
            open={stashOpen}
            snap={snap}
            onClose={() => setStashOpen(false)}
            onPut={(item, stack) => engineRef.current?.stashPut(item, stack)}
            onTake={(item, stack) => engineRef.current?.stashTake(item, stack)}
            onPutAll={() => engineRef.current?.stashPutAll()}
            onTakeAll={() => engineRef.current?.stashTakeAll()}
          />

          <PauseModal
            snap={snap}
            onResume={() => engineRef.current?.resume()}
            onOpenSettings={() => setSettingsOpen(true)}
            onSave={() => engineRef.current?.saveGame()}
            onToMenu={() => {
              closeAllModals();
              engineRef.current?.toMenu();
            }}
          />

          <SettingsModal
            open={settingsOpen}
            settings={snap.settings}
            onClose={() => setSettingsOpen(false)}
            onChange={(patch) => engineRef.current?.updateSettings(patch)}
            onResetSave={() =>
              setConfirmState({
                text: 'Hapus seluruh data save lokal dan mulai dari awal?',
                onYes: () => {
                  engineRef.current?.resetSave();
                  setSettingsOpen(false);
                },
              })
            }
          />

          <ConfirmModal
            text={confirmState?.text || null}
            onCancel={() => setConfirmState(null)}
            onConfirm={() => {
              const fn = confirmState?.onYes;
              setConfirmState(null);
              fn?.();
            }}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Flight407App />
    </ErrorBoundary>
  );
}
