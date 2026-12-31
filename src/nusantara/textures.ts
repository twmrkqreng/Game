import { getTHREE } from './threeGlobal';

export interface TextureBundle {
  asphaltMap: any;
  asphaltRough: any;
  asphaltNormal: any;
  sidewalkMap: any;
  sidewalkNormal: any;
  curbRedWhite: any;
  grassMap: any;
  grassNormal: any;
  sandMap: any;
  sawahMap: any;
  wallPlaster: any;
  wallPlasterNormal: any;
  wallBrick: any;
  wallBrickNormal: any;
  wallConcrete: any;
  roofTile: any;
  roofTileNormal: any;
  roofZinc: any;
  woodPlank: any;
  woodNormal: any;
  tileFloor: any;
  industrialMetal: any;
  glassFacade: any;
  rockMap: any;
  rockNormal: any;
  faceTex: any;
  plateTex: any;
  speedoTex: any;
  shadowDisc: any;
  makeSign: (title: string, subtitle: string, bg: string, fg: string, accent?: string) => any;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finishTex(THREE: any, canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true, aniso = 4): any {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = Math.min(8, Math.max(1, aniso));
  tex.needsUpdate = true;
  return tex;
}

function seededNoise(n: number): number {
  const x = Math.sin(n * 91.3458 + 47.13) * 43758.5453;
  return x - Math.floor(x);
}

/** Sobel height-canvas -> tangent-space normal-map canvas for crisp PBR depth in Three.js r128. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.0): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [outC, outCtx] = makeCanvas(w, h);
  const dst = outCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const l = sample(x - 1, y);
      const bl = sample(x - 1, y + 1);
      const t = sample(x, y - 1);
      const b = sample(x, y + 1);
      const tr = sample(x + 1, y - 1);
      const r = sample(x + 1, y);
      const br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dst, 0, 0);
  return outC;
}

export function createProceduralTextures(renderer: any, quality: 'low' | 'medium' | 'high' = 'medium'): TextureBundle {
  const THREE = getTHREE();
  const sz = quality === 'high' ? 512 : quality === 'medium' ? 256 : 128;
  const aniso = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const created: any[] = [];
  const track = (t: any) => { created.push(t); return t; };

  // 1. Seamless clean ASPHALT (NO baked stripes — lane markings are real 3D geometry so intersections stay spotless!)
  const [ac, ax] = makeCanvas(sz, sz);
  const [arc, arx] = makeCanvas(sz, sz);
  const [ahc, ahx] = makeCanvas(sz, sz);
  ax.fillStyle = '#2d3036';
  ax.fillRect(0, 0, sz, sz);
  arx.fillStyle = '#cfcfcf';
  arx.fillRect(0, 0, sz, sz);
  ahx.fillStyle = '#808080';
  ahx.fillRect(0, 0, sz, sz);

  // Subtle aggregate mineral speckles
  for (let i = 0; i < sz * 26; i++) {
    const px = seededNoise(i * 1.37) * sz;
    const py = seededNoise(i * 2.71 + 9) * sz;
    const n = seededNoise(i * 4.13);
    const v = 32 + Math.floor(n * 38);
    ax.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ax.fillRect(px, py, 2, 2);
    const rv = 160 + Math.floor(n * 82);
    arx.fillStyle = `rgb(${rv},${rv},${rv})`;
    arx.fillRect(px, py, 2, 2);
    const hv = 95 + Math.floor(n * 66);
    ahx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ahx.fillRect(px, py, 2, 2);
  }
  // Subtle micro-patches of darker weathered bitumen
  for (let p = 0; p < 10; p++) {
    const px = seededNoise(p * 11.3) * sz;
    const py = seededNoise(p * 7.7) * sz;
    const rad = sz * (0.06 + seededNoise(p * 3.9) * 0.12);
    const g = ax.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(22,24,28,0.28)');
    g.addColorStop(1, 'rgba(22,24,28,0)');
    ax.fillStyle = g;
    ax.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  const asphaltNormalC = heightToNormalCanvas(ahc, 1.8);

  // 2. Sidewalk paving block + normal
  const [sc, sx] = makeCanvas(sz, sz);
  const [shc, shx] = makeCanvas(sz, sz);
  sx.fillStyle = '#73746e';
  sx.fillRect(0, 0, sz, sz);
  shx.fillStyle = '#383838';
  shx.fillRect(0, 0, sz, sz);
  const step = sz / 8;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const shade = 132 + Math.floor((seededNoise(x * 13 + y * 31) - 0.5) * 28);
      sx.fillStyle = `rgb(${shade},${shade - 2},${shade - 7})`;
      const ox = (y % 2) * (step * 0.5);
      const rx = (x * step + ox) % sz;
      sx.fillRect(rx + 1.5, y * step + 1.5, step - 3, step - 3);
      shx.fillStyle = `rgb(${180 + Math.floor(seededNoise(x * 7 + y) * 35)},${180},${180})`;
      shx.fillRect(rx + 2, y * step + 2, step - 4, step - 4);
    }
  }
  const sidewalkNormalC = heightToNormalCanvas(shc, 2.2);

  // 2b. Indonesian Kanstin (black-and-white / red-and-white curb)
  const [kbc, kbx] = makeCanvas(256, 64);
  for (let i = 0; i < 4; i++) {
    kbx.fillStyle = i % 2 === 0 ? '#e5e7eb' : '#1f2937';
    kbx.fillRect(i * 64, 0, 64, 64);
    kbx.fillStyle = 'rgba(0,0,0,0.16)';
    kbx.fillRect(i * 64, 48, 64, 16);
  }

  // 3. Tropical grass + normal
  const [gc, gx] = makeCanvas(sz, sz);
  const [ghc, ghx] = makeCanvas(sz, sz);
  gx.fillStyle = '#3c5f2b';
  gx.fillRect(0, 0, sz, sz);
  ghx.fillStyle = '#787878';
  ghx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < sz * 32; i++) {
    const px = seededNoise(i * 2.13) * sz;
    const py = seededNoise(i * 3.71 + 4) * sz;
    const g = 72 + Math.floor(seededNoise(i * 5.17) * 58);
    const r = Math.floor(g * 0.64 + seededNoise(i * 1.91) * 20);
    const b = Math.floor(g * 0.34);
    gx.fillStyle = `rgb(${r},${g},${b})`;
    gx.fillRect(px, py, 2 + (i % 3), 2 + (i % 2));
    const hv = 85 + Math.floor(seededNoise(i * 7.3) * 95);
    ghx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ghx.fillRect(px, py, 2, 2);
  }
  const grassNormalC = heightToNormalCanvas(ghc, 1.9);

  // 4. Beach sand
  const [sdc, sdx] = makeCanvas(sz, sz);
  sdx.fillStyle = '#d4be8e';
  sdx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < sz * 18; i++) {
    const px = seededNoise(i * 3.3) * sz;
    const py = seededNoise(i * 1.7) * sz;
    const v = 186 + Math.floor(seededNoise(i * 6.1) * 44);
    sdx.fillStyle = `rgb(${v},${Math.floor(v * 0.9)},${Math.floor(v * 0.66)})`;
    sdx.fillRect(px, py, 2, 2);
  }

  // 5. Rice paddy (sawah) rows + shallow water sheen
  const [swc, swx] = makeCanvas(sz, sz);
  swx.fillStyle = '#365428';
  swx.fillRect(0, 0, sz, sz);
  for (let y = 0; y < sz; y += Math.max(4, Math.floor(sz / 18))) {
    swx.fillStyle = 'rgba(72,126,118,0.48)';
    swx.fillRect(0, y + 1, sz, sz / 36);
    swx.fillStyle = 'rgba(116,162,48,0.9)';
    swx.fillRect(0, y, sz, sz / 50);
  }

  // 6. Plaster wall (warm cream + subtle stucco normal + humidity stain)
  const [wc, wx] = makeCanvas(sz, sz);
  const [whc, whx] = makeCanvas(sz, sz);
  wx.fillStyle = '#dcd4c5';
  wx.fillRect(0, 0, sz, sz);
  whx.fillStyle = '#808080';
  whx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < sz * 10; i++) {
    const px = seededNoise(i * 4.4) * sz;
    const py = seededNoise(i * 2.9) * sz;
    const alpha = 0.04 + seededNoise(i) * 0.06;
    wx.fillStyle = seededNoise(i * 9.1) > 0.5 ? `rgba(110,98,82,${alpha})` : `rgba(255,250,240,${alpha})`;
    wx.fillRect(px, py, sz * 0.05, sz * 0.04);
    const hv = 112 + Math.floor(seededNoise(i * 5.2) * 32);
    whx.fillStyle = `rgb(${hv},${hv},${hv})`;
    whx.fillRect(px, py, 3, 3);
  }
  const wGrad = wx.createLinearGradient(0, sz * 0.72, 0, sz);
  wGrad.addColorStop(0, 'rgba(62,56,42,0)');
  wGrad.addColorStop(1, 'rgba(54,50,38,0.32)');
  wx.fillStyle = wGrad;
  wx.fillRect(0, sz * 0.72, sz, sz * 0.28);
  const wallPlasterNormalC = heightToNormalCanvas(whc, 1.4);

  // 7. Exposed brick + normal
  const [bc, bx] = makeCanvas(sz, sz);
  const [bhc, bhx] = makeCanvas(sz, sz);
  bx.fillStyle = '#b4a99c';
  bx.fillRect(0, 0, sz, sz);
  bhx.fillStyle = '#383838';
  bhx.fillRect(0, 0, sz, sz);
  const bh = sz / 12;
  const bw = sz / 6;
  for (let r = 0; r < 12; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c < 7; c++) {
      const red = 138 + Math.floor(seededNoise(r * 13 + c * 7) * 44);
      const grn = 68 + Math.floor(seededNoise(r * 5 + c * 11) * 24);
      const blu = 48 + Math.floor(seededNoise(r * 3 + c * 17) * 18);
      bx.fillStyle = `rgb(${red},${grn},${blu})`;
      bx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      bhx.fillStyle = '#d4d4d4';
      bhx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  const wallBrickNormalC = heightToNormalCanvas(bhc, 2.8);

  // 8. Architectural concrete
  const [cc, cx] = makeCanvas(sz, sz);
  cx.fillStyle = '#a4a7a8';
  cx.fillRect(0, 0, sz, sz);
  for (let y = 0; y < 4; y++) {
    cx.strokeStyle = 'rgba(65,68,70,0.32)';
    cx.lineWidth = 2;
    cx.strokeRect(0, y * (sz / 4), sz, sz / 4);
  }
  for (let i = 0; i < sz * 8; i++) {
    const v = 134 + Math.floor(seededNoise(i * 3.1) * 42);
    cx.fillStyle = `rgba(${v},${v},${v},0.24)`;
    cx.fillRect(seededNoise(i * 2.3) * sz, seededNoise(i * 5.7) * sz, 5, 5);
  }

  // 9. Terracotta clay roof tiles (genteng) + normal
  const [rc, rx] = makeCanvas(sz, sz);
  const [rhc, rhx] = makeCanvas(sz, sz);
  rx.fillStyle = '#7e3622';
  rx.fillRect(0, 0, sz, sz);
  rhx.fillStyle = '#404040';
  rhx.fillRect(0, 0, sz, sz);
  const rows = 10, cols = 10;
  const tw = sz / cols, th = sz / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = seededNoise(r * 19 + c * 7);
      const rr = 136 + Math.floor(shade * 54);
      const gg = 56 + Math.floor(shade * 26);
      const bb = 32 + Math.floor(shade * 16);
      const g = rx.createLinearGradient(c * tw, r * th, (c + 1) * tw, r * th);
      g.addColorStop(0, `rgb(${Math.max(40, rr - 34)},${Math.max(20, gg - 18)},${Math.max(10, bb - 10)})`);
      g.addColorStop(0.5, `rgb(${rr + 12},${gg + 8},${bb + 6})`);
      g.addColorStop(1, `rgb(${Math.max(40, rr - 38)},${Math.max(20, gg - 20)},${Math.max(10, bb - 12)})`);
      rx.fillStyle = g;
      rx.fillRect(c * tw, r * th, tw - 0.5, th - 1.5);
      rx.fillStyle = 'rgba(20,10,6,0.34)';
      rx.fillRect(c * tw, (r + 1) * th - 2, tw, 2);

      const hg = rhx.createLinearGradient(c * tw, r * th, (c + 1) * tw, r * th);
      hg.addColorStop(0, '#505050');
      hg.addColorStop(0.5, '#f0f0f0');
      hg.addColorStop(1, '#505050');
      rhx.fillStyle = hg;
      rhx.fillRect(c * tw, r * th, tw - 1, th - 2);
    }
  }
  const roofTileNormalC = heightToNormalCanvas(rhc, 3.0);

  // 10. Corrugated zinc roof (seng)
  const [zc, zx] = makeCanvas(sz, sz);
  for (let x = 0; x < sz; x += 2) {
    const wave = 0.5 + 0.5 * Math.sin((x / sz) * Math.PI * 26);
    const v = 104 + Math.floor(wave * 66);
    zx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    zx.fillRect(x, 0, 2, sz);
  }
  zx.fillStyle = 'rgba(128,66,34,0.22)';
  zx.fillRect(sz * 0.14, 0, sz * 0.08, sz);
  zx.fillRect(sz * 0.68, sz * 0.25, sz * 0.1, sz * 0.75);

  // 11. Teak wood planks + normal
  const [wdc, wdx] = makeCanvas(sz, sz);
  const [wdhc, wdhx] = makeCanvas(sz, sz);
  const planks = 6;
  const ph = sz / planks;
  wdhx.fillStyle = '#c8c8c8';
  wdhx.fillRect(0, 0, sz, sz);
  for (let p = 0; p < planks; p++) {
    const baseR = 112 + Math.floor(seededNoise(p * 13) * 34);
    const baseG = 72 + Math.floor(seededNoise(p * 7) * 24);
    const baseB = 40 + Math.floor(seededNoise(p * 19) * 14);
    wdx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    wdx.fillRect(0, p * ph, sz, ph - 1.5);
    wdx.strokeStyle = 'rgba(42,24,12,0.28)';
    for (let g = 0; g < 6; g++) {
      wdx.beginPath();
      const gy = p * ph + (g + 0.5) * (ph / 6);
      wdx.moveTo(0, gy);
      wdx.lineTo(sz, gy + (seededNoise(p * 3 + g) - 0.5) * 4);
      wdx.stroke();
    }
    wdx.fillStyle = 'rgba(26,16,8,0.55)';
    wdx.fillRect(0, (p + 1) * ph - 1.5, sz, 1.5);
    wdhx.fillStyle = '#303030';
    wdhx.fillRect(0, (p + 1) * ph - 2, sz, 2);
  }
  const woodNormalC = heightToNormalCanvas(wdhc, 2.2);

  // 12. Interior ceramic tile floor
  const [tc, tx] = makeCanvas(sz, sz);
  tx.fillStyle = '#ddd7ca';
  tx.fillRect(0, 0, sz, sz);
  const tstep = sz / 4;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const s = (x + y) % 2 === 0 ? 228 : 216;
      tx.fillStyle = `rgb(${s},${s - 4},${s - 12})`;
      tx.fillRect(x * tstep + 2, y * tstep + 2, tstep - 4, tstep - 4);
    }
  }

  // 13. Industrial metal cladding
  const [mc, mx] = makeCanvas(sz, sz);
  for (let x = 0; x < sz; x += 2) {
    const w = Math.sin((x / sz) * Math.PI * 18) > 0 ? 112 : 92;
    mx.fillStyle = `rgb(${w},${w + 8},${w + 14})`;
    mx.fillRect(x, 0, 2, sz);
  }

  // 14. Skyscraper glass curtain wall
  const [glc, glx] = makeCanvas(sz, sz);
  const glg = glx.createLinearGradient(0, 0, 0, sz);
  glg.addColorStop(0, '#447ba6');
  glg.addColorStop(0.5, '#2b5475');
  glg.addColorStop(1, '#1a3145');
  glx.fillStyle = glg;
  glx.fillRect(0, 0, sz, sz);
  const wCols = 6, wRows = 10;
  for (let r = 0; r < wRows; r++) {
    for (let c = 0; c < wCols; c++) {
      const lit = seededNoise(r * 17 + c * 31) > 0.72;
      glx.fillStyle = lit ? 'rgba(255,228,162,0.58)' : 'rgba(130,192,230,0.24)';
      glx.fillRect(c * (sz / wCols) + 3, r * (sz / wRows) + 3, sz / wCols - 6, sz / wRows - 6);
    }
  }
  glx.strokeStyle = '#141e27';
  glx.lineWidth = Math.max(1, sz / 140);
  for (let r = 0; r <= wRows; r++) { glx.beginPath(); glx.moveTo(0, r * (sz / wRows)); glx.lineTo(sz, r * (sz / wRows)); glx.stroke(); }
  for (let c = 0; c <= wCols; c++) { glx.beginPath(); glx.moveTo(c * (sz / wCols), 0); glx.lineTo(c * (sz / wCols), sz); glx.stroke(); }

  // 15. Mountain rock + normal
  const [rkc, rkx] = makeCanvas(sz, sz);
  const [rkhc, rkhx] = makeCanvas(sz, sz);
  rkx.fillStyle = '#5e5a54';
  rkx.fillRect(0, 0, sz, sz);
  rkhx.fillStyle = '#787878';
  rkhx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < sz * 14; i++) {
    const px = seededNoise(i * 4.2) * sz;
    const py = seededNoise(i * 2.1) * sz;
    const v = 64 + Math.floor(seededNoise(i * 6.7) * 58);
    rkx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    rkx.fillRect(px, py, 6, 4);
    rkhx.fillStyle = `rgb(${v + 40},${v + 40},${v + 40})`;
    rkhx.fillRect(px, py, 6, 4);
  }
  const rockNormalC = heightToNormalCanvas(rkhc, 2.5);

  // 16. Soft realistic human face texture (warm Indonesian skin tone)
  const [fc, fx] = makeCanvas(256, 256);
  fx.fillStyle = '#c89268';
  fx.fillRect(0, 0, 256, 256);
  // Subtle forehead & cheek warm highlights
  const cheekL = fx.createRadialGradient(84, 150, 4, 84, 150, 34);
  cheekL.addColorStop(0, 'rgba(218,125,95,0.22)');
  cheekL.addColorStop(1, 'rgba(218,125,95,0)');
  fx.fillStyle = cheekL;
  fx.fillRect(40, 110, 90, 80);
  const cheekR = fx.createRadialGradient(172, 150, 4, 172, 150, 34);
  cheekR.addColorStop(0, 'rgba(218,125,95,0.22)');
  cheekR.addColorStop(1, 'rgba(218,125,95,0)');
  fx.fillStyle = cheekR;
  fx.fillRect(126, 110, 90, 80);
  // Eyebrows
  fx.fillStyle = '#241812';
  fx.fillRect(66, 98, 40, 8);
  fx.fillRect(150, 98, 40, 8);
  // Eyes
  for (const ex of [86, 170]) {
    fx.fillStyle = '#f8fafc';
    fx.beginPath();
    fx.ellipse(ex, 122, 15, 9, 0, 0, Math.PI * 2);
    fx.fill();
    fx.fillStyle = '#2b1b12';
    fx.beginPath();
    fx.arc(ex, 122, 7.5, 0, Math.PI * 2);
    fx.fill();
    fx.fillStyle = '#0f0a08';
    fx.beginPath();
    fx.arc(ex, 122, 3.6, 0, Math.PI * 2);
    fx.fill();
    fx.fillStyle = '#ffffff';
    fx.beginPath();
    fx.arc(ex + 2.5, 119.5, 2, 0, Math.PI * 2);
    fx.fill();
  }
  // Subtle nose bridge shadow
  fx.fillStyle = 'rgba(130,82,50,0.22)';
  fx.beginPath();
  fx.ellipse(128, 156, 10, 14, 0, 0, Math.PI * 2);
  fx.fill();
  // Mouth
  fx.strokeStyle = '#7c4434';
  fx.lineWidth = 4;
  fx.beginPath();
  fx.moveTo(106, 184);
  fx.quadraticCurveTo(128, 194, 150, 184);
  fx.stroke();
  const faceTex = track(new THREE.CanvasTexture(fc));
  faceTex.encoding = THREE.sRGBEncoding;

  // 17. Indonesian vehicle license plate texture (black plate white text)
  const [plc, plx] = makeCanvas(256, 80);
  plx.fillStyle = '#111827';
  plx.fillRect(0, 0, 256, 80);
  plx.strokeStyle = '#e5e7eb';
  plx.lineWidth = 5;
  plx.strokeRect(5, 5, 246, 70);
  plx.fillStyle = '#f8fafc';
  plx.font = 'bold 36px monospace';
  plx.textAlign = 'center';
  plx.textBaseline = 'middle';
  plx.fillText('A 1842 NRK', 128, 36);
  plx.font = 'bold 14px monospace';
  plx.fillText('08 · 29', 128, 62);
  const plateTex = track(new THREE.CanvasTexture(plc));
  plateTex.encoding = THREE.sRGBEncoding;

  // 17b. Motorcycle instrument cluster / speedometer dial
  const [spc, spx] = makeCanvas(256, 128);
  spx.fillStyle = '#090d16';
  spx.fillRect(0, 0, 256, 128);
  spx.strokeStyle = '#334155';
  spx.lineWidth = 4;
  spx.strokeRect(4, 4, 248, 120);
  // Analog arc speedometer
  spx.beginPath();
  spx.arc(82, 72, 46, Math.PI * 0.85, Math.PI * 2.15);
  spx.strokeStyle = '#1e293b';
  spx.lineWidth = 10;
  spx.stroke();
  spx.beginPath();
  spx.arc(82, 72, 46, Math.PI * 0.85, Math.PI * 1.55);
  spx.strokeStyle = '#22d3ee';
  spx.lineWidth = 6;
  spx.stroke();
  spx.fillStyle = '#f8fafc';
  spx.font = 'bold 26px monospace';
  spx.textAlign = 'center';
  spx.fillText('00', 82, 74);
  spx.font = '600 10px sans-serif';
  spx.fillStyle = '#94a3b8';
  spx.fillText('km/h', 82, 92);
  // Fuel & indicator lamps
  spx.fillStyle = '#0f172a';
  spx.fillRect(146, 28, 92, 72);
  spx.fillStyle = '#22c55e';
  spx.beginPath(); spx.arc(162, 44, 5, 0, Math.PI * 2); spx.fill();
  spx.fillStyle = '#facc15';
  spx.fillRect(156, 62, 68, 10);
  spx.fillStyle = '#e2e8f0';
  spx.font = 'bold 11px sans-serif';
  spx.fillText('FUEL FULL', 190, 88);
  const speedoTex = track(new THREE.CanvasTexture(spc));
  speedoTex.encoding = THREE.sRGBEncoding;

  // 18. Soft contact shadow disc
  const [shdc, shdx] = makeCanvas(128, 128);
  const shdg = shdx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shdg.addColorStop(0, 'rgba(0,0,0,0.52)');
  shdg.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  shdg.addColorStop(1, 'rgba(0,0,0,0)');
  shdx.fillStyle = shdg;
  shdx.fillRect(0, 0, 128, 128);
  const shadowDisc = track(new THREE.CanvasTexture(shdc));

  const makeSign = (title: string, subtitle: string, bg: string, fg: string, accent = '#f59e0b') => {
    const [c, ctx] = makeCanvas(512, 160);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 148, 512, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 22, 496, 120);
    ctx.fillStyle = fg;
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 68, 468);
    ctx.font = '600 24px sans-serif';
    ctx.globalAlpha = 0.88;
    ctx.fillText(subtitle, 256, 114, 468);
    const t = track(new THREE.CanvasTexture(c));
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(4, aniso);
    return t;
  };

  return {
    asphaltMap: track(finishTex(THREE, ac, 2, 2, true, aniso)),
    asphaltRough: track(finishTex(THREE, arc, 2, 2, false, aniso)),
    asphaltNormal: track(finishTex(THREE, asphaltNormalC, 2, 2, false, aniso)),
    sidewalkMap: track(finishTex(THREE, sc, 2, 4, true, aniso)),
    sidewalkNormal: track(finishTex(THREE, sidewalkNormalC, 2, 4, false, aniso)),
    curbRedWhite: track(finishTex(THREE, kbc, 4, 1, true, aniso)),
    grassMap: track(finishTex(THREE, gc, 28, 28, true, aniso)),
    grassNormal: track(finishTex(THREE, grassNormalC, 28, 28, false, aniso)),
    sandMap: track(finishTex(THREE, sdc, 10, 10, true, aniso)),
    sawahMap: track(finishTex(THREE, swc, 3, 3, true, aniso)),
    wallPlaster: track(finishTex(THREE, wc, 2, 1, true, aniso)),
    wallPlasterNormal: track(finishTex(THREE, wallPlasterNormalC, 2, 1, false, aniso)),
    wallBrick: track(finishTex(THREE, bc, 2, 2, true, aniso)),
    wallBrickNormal: track(finishTex(THREE, wallBrickNormalC, 2, 2, false, aniso)),
    wallConcrete: track(finishTex(THREE, cc, 2, 2, true, aniso)),
    roofTile: track(finishTex(THREE, rc, 3, 2, true, aniso)),
    roofTileNormal: track(finishTex(THREE, roofTileNormalC, 3, 2, false, aniso)),
    roofZinc: track(finishTex(THREE, zc, 2, 2, true, aniso)),
    woodPlank: track(finishTex(THREE, wdc, 2, 2, true, aniso)),
    woodNormal: track(finishTex(THREE, woodNormalC, 2, 2, false, aniso)),
    tileFloor: track(finishTex(THREE, tc, 3, 3, true, aniso)),
    industrialMetal: track(finishTex(THREE, mc, 3, 2, true, aniso)),
    glassFacade: track(finishTex(THREE, glc, 2, 3, true, aniso)),
    rockMap: track(finishTex(THREE, rkc, 3, 3, true, aniso)),
    rockNormal: track(finishTex(THREE, rockNormalC, 3, 3, false, aniso)),
    faceTex,
    plateTex,
    speedoTex,
    shadowDisc,
    makeSign,
    dispose: () => {
      created.forEach((t) => {
        try { t.dispose(); } catch {}
      });
    },
  };
}
