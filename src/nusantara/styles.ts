export const GAME_CSS = `
:root {
  --bg: #0c1412;
  --panel: rgba(12, 20, 18, 0.90);
  --panel-solid: rgba(11, 18, 16, 0.96);
  --line: rgba(240, 232, 214, 0.16);
  --line-gold: rgba(235, 174, 62, 0.55);
  --ink: #f5f0e6;
  --muted: #b8c2ba;
  --gold: #eab308;
  --emerald: #16a34a;
  --teal: #0f766e;
  --sky: #0284c7;
  --red: #dc2626;
  --font-display: 'Barlow Condensed', system-ui, -apple-system, sans-serif;
  --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
html, body {
  width: 100%; height: 100vh; height: 100dvh; overflow: hidden;
  background: var(--bg); color: var(--ink); font-family: var(--font-sans);
  user-select: none; -webkit-user-select: none; touch-action: manipulation;
}
#nl-canvas { position: fixed; inset: 0; z-index: 0; width: 100%; height: 100%; }
#nl-canvas canvas { display: block; width: 100%; height: 100%; }

/* Loading Screen */
#nl-loading {
  position: fixed; inset: 0; z-index: 80; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 18px; padding: 24px;
  background: linear-gradient(155deg, #0b1918 0%, #112a27 48%, #0d161b 100%);
  transition: opacity 0.4s ease;
}
#nl-loading.hidden { opacity: 0; pointer-events: none; }
.load-bar-wrap { width: min(440px, 84vw); height: 10px; border-radius: 6px; background: rgba(255,255,255,0.12); overflow: hidden; border: 1px solid var(--line); }
.load-bar-fill { height: 100%; width: 5%; background: var(--gold); transition: width 0.22s ease; }
.load-tip { max-width: 52ch; text-align: center; font-size: 13px; color: var(--muted); line-height: 1.5; }
.load-status { font-family: var(--font-mono); font-size: 12px; color: var(--gold); }

/* Screens */
.nl-layer { position: fixed; inset: 0; z-index: 20; display: none; pointer-events: none; }
body[data-state="title"] #nl-title,
body[data-state="playing"] #nl-hud,
body[data-state="paused"] #nl-hud,
body[data-state="paused"] #nl-pause,
body[data-state="modal"] #nl-hud,
body[data-state="modal"] #nl-modal { display: flex; }

/* Main Menu over live 3D Pulau Arunika */
#nl-title {
  pointer-events: auto; align-items: center; justify-content: space-between;
  padding: clamp(18px, 4vw, 48px) clamp(20px, 5vw, 68px);
  background: linear-gradient(96deg, rgba(8,14,14,0.82) 0%, rgba(8,14,14,0.46) 44%, rgba(8,14,14,0.08) 76%, rgba(8,14,14,0.36) 100%);
}
.title-brand { max-width: 540px; display: flex; flex-direction: column; gap: 10px; }
.title-h1 { font-family: var(--font-display); font-weight: 800; font-size: clamp(36px, 6.2vw, 72px); line-height: 0.92; letter-spacing: 0.02em; text-shadow: 0 4px 18px rgba(0,0,0,0.65); }
.title-tag { font-family: var(--font-display); font-weight: 700; font-size: clamp(16px, 2.2vw, 24px); letter-spacing: 0.14em; color: var(--gold); text-transform: uppercase; }
.title-desc { font-size: clamp(12px, 1.35vw, 15px); color: #dce4de; line-height: 1.5; max-width: 48ch; }
.title-meta { font-family: var(--font-mono); font-size: 12px; color: #f3e0b0; display: flex; gap: 10px; flex-wrap: wrap; }
.title-menu { width: min(320px, 42vw); display: flex; flex-direction: column; gap: 8px; }
.t-btn {
  width: 100%; min-height: 44px; padding: 9px 18px; border-radius: 7px;
  border: 1px solid var(--line); background: rgba(12, 20, 18, 0.88); color: var(--ink);
  font-family: var(--font-display); font-size: 19px; font-weight: 700; letter-spacing: 0.06em;
  display: flex; align-items: center; justify-content: space-between; cursor: pointer;
  transition: transform 0.12s ease, background 0.12s ease, border-color 0.12s ease;
}
.t-btn:hover:not(:disabled) { background: rgba(24, 38, 34, 0.96); border-color: var(--gold); transform: translateX(-2px); }
.t-btn:disabled { background: rgba(16, 24, 22, 0.90); color: rgba(205, 214, 208, 0.48); border-color: rgba(255,255,255,0.08); cursor: not-allowed; }
.t-btn.primary { background: var(--gold); color: #12150f; border-color: #fde047; }
.t-btn.primary:hover { background: #facc15; }
.t-btn small { font-family: var(--font-sans); font-size: 11px; font-weight: 600; opacity: 0.78; letter-spacing: 0; }
.title-hint { position: fixed; bottom: 14px; left: clamp(20px, 5vw, 68px); font-size: 11px; color: rgba(240,244,238,0.75); pointer-events: none; }

/* Active HUD */
#nl-hud { flex-direction: column; justify-content: space-between; padding: 10px 12px; }
.hud-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; width: 100%; }
.hud-box { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; pointer-events: auto; }
.hud-left { min-width: 175px; display: flex; flex-direction: column; gap: 4px; }
.hud-loc { font-family: var(--font-display); font-size: 18px; font-weight: 700; line-height: 1.05; color: var(--ink); }
.hud-clock { font-family: var(--font-mono); font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
.hud-money { font-family: var(--font-mono); font-size: 14px; font-weight: 700; color: var(--gold); font-variant-numeric: tabular-nums; }
.need-row { display: grid; grid-template-columns: 38px 1fr 28px; align-items: center; gap: 5px; font-size: 10px; color: var(--muted); font-weight: 600; }
.need-track { height: 6px; border-radius: 3px; background: rgba(255,255,255,0.14); overflow: hidden; }
.need-fill { height: 100%; transition: width 0.2s linear; }
.need-val { font-family: var(--font-mono); font-size: 10px; color: var(--ink); text-align: right; font-variant-numeric: tabular-nums; }

.hud-center { display: flex; flex-direction: column; align-items: center; gap: 6px; max-width: 44vw; }
.gps-bar { background: var(--panel); border: 1px solid var(--line-gold); border-radius: 8px; padding: 5px 14px; text-align: center; pointer-events: auto; font-size: 12px; }
.gps-bar b { color: var(--gold); font-family: var(--font-display); font-size: 16px; letter-spacing: 0.04em; }
.prompt-btn {
  pointer-events: auto; background: var(--gold); color: #12150f; border: 1px solid #fde047;
  border-radius: 7px; padding: 7px 14px; font-size: 12px; font-weight: 700; cursor: pointer;
  box-shadow: 0 4px 14px rgba(0,0,0,0.45);
}

.hud-right { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; pointer-events: auto; }
.hud-utils { display: flex; gap: 5px; }
.icon-btn {
  min-width: 36px; height: 36px; padding: 0 9px; border-radius: 7px; border: 1px solid var(--line);
  background: var(--panel); color: var(--ink); font-size: 11px; font-weight: 700; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;
}
.icon-btn:hover { border-color: var(--gold); }
.icon-btn.accent { background: #14532d; border-color: #22c55e; }
#nl-minimap { width: 102px; height: 102px; border-radius: 8px; border: 1px solid var(--line); background: rgba(11,22,20,0.92); }

/* Bottom Controls (Android Touch Friendly) */
.hud-bottom { display: flex; align-items: flex-end; justify-content: space-between; width: 100%; padding-bottom: env(safe-area-inset-bottom, 0px); }
#nl-joy-wrap {
  position: relative; width: 112px; height: 112px; border-radius: 50%;
  background: rgba(12, 20, 18, 0.56); border: 2px solid rgba(255,255,255,0.22);
  pointer-events: auto; touch-action: none; display: flex; align-items: center; justify-content: center;
}
#nl-joy-knob {
  width: 46px; height: 46px; border-radius: 50%; background: rgba(234,179,8,0.85);
  border: 2px solid #fef08a; pointer-events: none; transform: translate(0, 0);
}
.action-pad { display: flex; align-items: flex-end; gap: 8px; pointer-events: auto; }
.act-grid { display: grid; grid-template-columns: repeat(2, auto); gap: 6px; }
.pad-btn {
  min-width: 52px; height: 48px; padding: 0 10px; border-radius: 10px;
  border: 1px solid rgba(255,255,255,0.24); background: rgba(12, 20, 18, 0.78);
  color: var(--ink); font-family: var(--font-display); font-size: 13px; font-weight: 700;
  letter-spacing: 0.04em; cursor: pointer; touch-action: none;
}
.pad-btn:active, .pad-btn.active { background: rgba(234,179,8,0.45); border-color: var(--gold); }
.pad-btn.gas { background: rgba(22,163,74,0.82); border-color: #4ade80; height: 68px; min-width: 60px; font-size: 15px; }
.pad-btn.brake { background: rgba(220,38,38,0.78); border-color: #f87171; height: 54px; min-width: 56px; font-size: 14px; }
.speed-pill { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 4px 9px; text-align: right; min-width: 82px; }
.speed-val { font-family: var(--font-mono); font-size: 22px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.speed-sub { font-size: 9px; color: var(--gold); font-weight: 700; }

/* Toast */
#nl-toast {
  position: fixed; top: 82px; left: 50%; transform: translateX(-50%);
  background: rgba(11,18,16,0.95); border: 1px solid var(--line-gold); color: var(--ink);
  padding: 7px 16px; border-radius: 7px; font-size: 12px; font-weight: 600;
  z-index: 60; pointer-events: none; opacity: 0; transition: opacity 0.2s ease; max-width: 88vw; text-align: center;
}
#nl-toast.show { opacity: 1; }

/* Modals (Pause, Save/Load, Settings, Smartphone, Kopdes, SPPG, Jobs) */
.modal-bg {
  pointer-events: auto; align-items: center; justify-content: center;
  padding: 14px; background: rgba(5, 10, 9, 0.72);
}
.modal-card {
  width: min(760px, 95vw); max-height: 90dvh; overflow-y: auto;
  background: var(--panel-solid); border: 1px solid var(--line); border-radius: 12px;
  padding: 16px 18px; display: flex; flex-direction: column; gap: 12px;
  box-shadow: 0 22px 60px rgba(0,0,0,0.65);
}
.modal-card.phone { width: min(410px, 94vw); border: 3px solid #334155; border-radius: 24px; padding: 14px; background: #0d1520; }
.modal-card.narrow { width: min(440px, 94vw); }
.m-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid var(--line); padding-bottom: 8px; }
.m-title { font-family: var(--font-display); font-size: 24px; font-weight: 800; letter-spacing: 0.04em; color: var(--ink); }
.m-btn {
  padding: 8px 13px; border-radius: 7px; border: 1px solid var(--line);
  background: rgba(255,255,255,0.08); color: var(--ink); font-size: 12px; font-weight: 700;
  cursor: pointer; white-space: nowrap;
}
.m-btn:hover:not(:disabled) { background: rgba(255,255,255,0.16); border-color: var(--gold); }
.m-btn:disabled { opacity: 0.42; cursor: not-allowed; }
.m-btn.primary { background: var(--gold); color: #12150f; border-color: #fde047; }
.m-btn.green { background: var(--emerald); color: #f0fdf4; border-color: #4ade80; }
.m-btn.red { background: #7f1d1d; color: #fee2e2; border-color: #ef4444; }
.m-btn.sky { background: var(--sky); color: #f0f9ff; border-color: #38bdf8; }
.m-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.m-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.m-tile { background: rgba(255,255,255,0.04); border: 1px solid var(--line); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 5px; }
.m-tile h4 { font-family: var(--font-display); font-size: 17px; font-weight: 700; color: var(--ink); line-height: 1.1; }
.m-tile p { font-size: 11px; color: var(--muted); line-height: 1.4; }
.m-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.phone-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 8px 0; }
.app-ico {
  border: 1px solid rgba(255,255,255,0.16); border-radius: 14px; padding: 14px 6px;
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  cursor: pointer; color: #fff; font-size: 11px; font-weight: 700;
}
.setting-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 12px; color: var(--muted); }
.setting-row select, .setting-row input[type="range"] { background: #14201e; color: var(--ink); border: 1px solid var(--line); border-radius: 6px; padding: 5px 8px; }
.input-txt { width: 100%; background: #0f1a18; color: var(--ink); border: 1px solid var(--line); border-radius: 6px; padding: 7px 10px; font-size: 13px; }
.map-box { position: relative; width: 100%; height: 260px; background: #0e3852; border-radius: 10px; border: 1px solid var(--line); overflow: hidden; }
.map-pin {
  position: absolute; transform: translate(-50%, -50%); background: rgba(12,20,18,0.9);
  border: 1px solid var(--gold); color: var(--ink); font-size: 9px; font-weight: 700;
  padding: 2px 5px; border-radius: 4px; cursor: pointer; white-space: nowrap;
}
.map-pin:hover { background: var(--gold); color: #000; z-index: 5; }
.kv { font-family: var(--font-mono); font-size: 12px; color: var(--gold); font-variant-numeric: tabular-nums; }
@media (max-width: 680px) {
  #nl-title { flex-direction: column; justify-content: center; gap: 16px; padding: 18px; }
  .title-menu { width: 100%; }
  .m-grid-2, .m-grid-3 { grid-template-columns: 1fr; }
  #nl-hud { padding: 8px; }
  .hud-top { gap: 6px; }
  .hud-left { min-width: 0; max-width: 162px; padding: 6px 8px; gap: 3px; }
  .hud-loc { font-size: 15px; }
  .hud-clock { font-size: 9.5px; line-height: 1.25; }
  .hud-money { font-size: 12.5px; }
  .need-row { grid-template-columns: 32px 1fr 22px; gap: 4px; font-size: 9.5px; }
  .hud-center {
    position: fixed; top: auto; bottom: 132px; left: 50%;
    transform: translateX(-50%); max-width: 92vw; z-index: 25;
  }
  .gps-bar { padding: 4px 10px; font-size: 11px; white-space: nowrap; }
  .gps-bar b { font-size: 13px; }
  .prompt-btn { padding: 6px 12px; font-size: 11.5px; white-space: nowrap; max-width: 90vw; overflow: hidden; text-overflow: ellipsis; }
  .hud-right { gap: 5px; flex-shrink: 0; }
  .hud-utils { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; }
  .icon-btn { min-width: 40px; height: 30px; padding: 0 7px; font-size: 10px; }
  #nl-minimap { width: 84px; height: 84px; }
  #nl-joy-wrap { width: 96px; height: 96px; }
  #nl-joy-knob { width: 40px; height: 40px; }
  .pad-btn { min-width: 48px; height: 44px; font-size: 12px; padding: 0 8px; }
}
`;
