import { HudSnapshot } from '../game/engine/Flight407Engine';

interface Props {
  snap: HudSnapshot;
  onSkip: () => void;
}

export function CutsceneOverlay({ snap, onSkip }: Props) {
  const { cutscene, overlays } = snap;
  const eyePct = Math.max(0, Math.min(50, cutscene.eye * 50));

  return (
    <>
      {/* Status & atmosphere vignettes (pure CSS radial gradients, no blur over WebGL) */}
      {overlays.poison > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle, rgba(20,60,20,0) 42%, rgba(56,120,38,0.58) 100%)',
            opacity: overlays.poison,
          }}
        />
      )}
      {overlays.fever > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle, rgba(160,60,20,0) 40%, rgba(190,65,24,0.55) 100%)',
            opacity: overlays.fever,
          }}
        />
      )}
      {overlays.blood > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle, rgba(120,0,0,0) 46%, rgba(170,18,18,0.62) 100%)',
            opacity: overlays.blood,
          }}
        />
      )}
      {overlays.frost > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle, rgba(90,170,220,0) 44%, rgba(120,195,240,0.48) 100%)',
            opacity: overlays.frost,
          }}
        />
      )}
      {overlays.smokeHaze > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 bg-[#1a1814]"
          style={{ opacity: overlays.smokeHaze * 0.45 }}
        />
      )}
      {overlays.hitFlash > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 bg-[#c92a2a]"
          style={{ opacity: overlays.hitFlash * 0.42 }}
        />
      )}
      {overlays.boltFlash > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 bg-[#eaf4ff]"
          style={{ opacity: overlays.boltFlash * 0.72 }}
        />
      )}

      {/* Fade scrim */}
      {cutscene.fade > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-30 bg-[#050806]"
          style={{ opacity: Math.min(1, cutscene.fade) }}
        />
      )}

      {/* Eyelid bars during waking / sleep transition */}
      {eyePct > 0.5 && (
        <>
          <div
            className="pointer-events-none fixed inset-x-0 top-0 z-30 bg-[#040605]"
            style={{ height: `${eyePct}%` }}
          />
          <div
            className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-[#040605]"
            style={{ height: `${eyePct}%` }}
          />
        </>
      )}

      {/* Cutscene narration */}
      {cutscene.narr && (
        <div className="pointer-events-none fixed inset-x-0 bottom-14 z-40 flex justify-center px-6">
          <div className="max-w-2xl rounded-lg border border-white/15 bg-[#070e0b]/88 px-5 py-3 text-center text-sm font-medium tracking-wide text-[#f4f1ea] shadow-lg sm:text-base">
            {cutscene.narr}
          </div>
        </div>
      )}

      {/* Skip intro button */}
      {cutscene.skipVisible && (
        <button
          type="button"
          onClick={onSkip}
          className="fixed top-5 right-5 z-40 cursor-pointer rounded-md border border-[#e9c46a]/45 bg-[#0a1410]/88 px-4 py-2 text-xs font-bold tracking-widest text-[#e9c46a] uppercase hover:bg-[#16261f]"
        >
          Lewati Intro
        </button>
      )}
    </>
  );
}
