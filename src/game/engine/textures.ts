import * as THREE from 'three';

export interface MaterialSet {
  tanah: THREE.MeshStandardMaterial;
  pasir: THREE.MeshStandardMaterial;
  batu: THREE.MeshStandardMaterial;
  tebing: THREE.MeshStandardMaterial;
  kayu: THREE.MeshStandardMaterial;
  papan: THREE.MeshStandardMaterial;
  daun: THREE.MeshStandardMaterial;
  daunCard: THREE.MeshStandardMaterial;
  pinus: THREE.MeshStandardMaterial;
  rumput: THREE.MeshStandardMaterial;
  rumbia: THREE.MeshStandardMaterial;
  bambu: THREE.MeshStandardMaterial;
  air: THREE.MeshPhysicalMaterial;
  laut: THREE.MeshPhysicalMaterial;
  metal: THREE.MeshStandardMaterial;
  karat: THREE.MeshStandardMaterial;
  beton: THREE.MeshStandardMaterial;
  lumut: THREE.MeshStandardMaterial;
  sootShirt: THREE.MeshStandardMaterial;
  dustPants: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  pack: THREE.MeshStandardMaterial;
  armor: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

interface TexOpts {
  rx?: number;
  ry?: number;
  n?: number;
  r?: number;
  al?: number;
  line?: number;
  plank?: boolean;
  rivet?: boolean;
  striata?: boolean;
  moss?: boolean;
  bs?: number;
  ro?: number;
  met?: number;
  side?: THREE.Side;
  vc?: boolean;
}

function makeSeededRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createMaterials(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): MaterialSet {
  const disposables: Array<{ dispose: () => void }> = [];
  const aniso = isSoftwareGl ? 1 : Math.min(8, Math.max(1, maxAnisotropy));

  const makeMat = (
    base: string,
    marks: string[],
    seed: number,
    o: TexOpts = {},
  ): THREE.MeshStandardMaterial => {
    const size = isSoftwareGl ? 256 : 512;
    const c = document.createElement('canvas');
    const b = document.createElement('canvas');
    c.width = c.height = b.width = b.height = size;
    const g = c.getContext('2d')!;
    const h = b.getContext('2d')!;
    const sr = makeSeededRand(seed);

    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    h.fillStyle = '#808080';
    h.fillRect(0, 0, size, size);

    const scale = size / 512;
    const count = Math.round((o.n || 2000) * (isSoftwareGl ? 0.55 : 1));
    for (let i = 0; i < count; i++) {
      const x = sr() * size;
      const y = sr() * size;
      const r = (sr() * (o.r || 7) + 1) * scale;
      const v = Math.floor(sr() * 200 + 40);
      g.fillStyle = g.strokeStyle = marks[i % marks.length];
      h.fillStyle = h.strokeStyle = `rgb(${v},${v},${v})`;

      for (const k of [g, h]) {
        k.globalAlpha = o.al ?? 0.58;
        k.beginPath();
        if (o.line === 1) {
          k.lineWidth = Math.max(1, r * 0.55);
          k.moveTo(x, y);
          k.lineTo(x + (sr() - 0.5) * 4 * scale, y + r * 7);
          k.stroke();
        } else if (o.line === 2) {
          k.lineWidth = Math.max(1, r * 0.55);
          k.moveTo(x, y);
          k.lineTo(x + r * 2.2, y + r * 4.5);
          k.stroke();
        } else if (o.plank) {
          const py = (i % 16) * (size / 16);
          k.fillRect(0, py, size, size / 16 - 2 * scale);
        } else if (o.striata) {
          k.ellipse(x, y, r * 3.8, r * 0.55, (sr() - 0.5) * 0.16, 0, Math.PI * 2);
          k.fill();
        } else {
          k.ellipse(x, y, r, r * 0.68, sr() * Math.PI, 0, Math.PI * 2);
          k.fill();
        }
      }
    }

    if (o.moss) {
      g.globalAlpha = 0.35;
      for (let i = 0; i < 42; i++) {
        g.fillStyle = i % 2 === 0 ? '#3f5a2d' : '#557238';
        g.beginPath();
        g.ellipse(
          sr() * size,
          sr() * size,
          (12 + sr() * 26) * scale,
          (8 + sr() * 18) * scale,
          sr() * Math.PI,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }

    if (o.plank) {
      g.globalAlpha = 0.9;
      h.globalAlpha = 0.9;
      g.strokeStyle = '#2a1b0e';
      g.lineWidth = 3 * scale;
      h.strokeStyle = '#181818';
      h.lineWidth = 4 * scale;
      for (let y = 0; y < size; y += size / 8) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(size, y);
        g.stroke();
        h.beginPath();
        h.moveTo(0, y);
        h.lineTo(size, y);
        h.stroke();
      }
      // Subtle wood nail rivets
      g.fillStyle = '#2b241d';
      for (let y = size / 16; y < size; y += size / 8) {
        for (const nx of [size * 0.12, size * 0.88]) {
          g.beginPath();
          g.arc(nx, y, 2.5 * scale, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    if (o.rivet) {
      g.globalAlpha = 0.85;
      h.globalAlpha = 0.95;
      g.fillStyle = '#363c40';
      h.fillStyle = '#e0e0e0';
      const step = size / 8;
      for (let x = step / 4; x < size; x += step) {
        for (let y = step / 4; y < size; y += step) {
          g.beginPath();
          g.arc(x, y, 3.5 * scale, 0, Math.PI * 2);
          g.fill();
          h.beginPath();
          h.arc(x, y, 3.5 * scale, 0, Math.PI * 2);
          h.fill();
        }
      }
    }

    g.globalAlpha = 1;
    h.globalAlpha = 1;

    const mapTex = new THREE.CanvasTexture(c);
    const bumpTex = new THREE.CanvasTexture(b);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    bumpTex.colorSpace = THREE.NoColorSpace;
    for (const tx of [mapTex, bumpTex]) {
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      tx.repeat.set(o.rx || 1, o.ry || o.rx || 1);
      tx.anisotropy = aniso;
    }
    disposables.push(mapTex, bumpTex);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mapTex,
      bumpMap: bumpTex,
      bumpScale: o.bs ?? 0.09,
      roughnessMap: bumpTex,
      roughness: o.ro ?? 0.9,
      metalness: o.met ?? 0,
      side: o.side ?? THREE.FrontSide,
      vertexColors: !!o.vc,
    });
    disposables.push(mat);
    return mat;
  };

  // Water texture with crisp organic caustic pattern
  const makeWaterTex = (base: string, marks: string[], rx: number, ry: number, seed: number) => {
    const size = isSoftwareGl ? 256 : 512;
    const c = document.createElement('canvas');
    const b = document.createElement('canvas');
    c.width = c.height = b.width = b.height = size;
    const g = c.getContext('2d')!;
    const h = b.getContext('2d')!;
    const sr = makeSeededRand(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    h.fillStyle = '#808080';
    h.fillRect(0, 0, size, size);
    const scale = size / 512;
    for (let i = 0; i < 900; i++) {
      const x = sr() * size;
      const y = sr() * size;
      const rw = (8 + sr() * 20) * scale;
      const rh = (3 + sr() * 7) * scale;
      g.fillStyle = marks[i % marks.length];
      g.globalAlpha = 0.28;
      g.beginPath();
      g.ellipse(x, y, rw, rh, (sr() - 0.5) * 0.4, 0, Math.PI * 2);
      g.fill();
      const v = Math.floor(110 + sr() * 140);
      h.fillStyle = `rgb(${v},${v},${v})`;
      h.globalAlpha = 0.45;
      h.beginPath();
      h.ellipse(x, y, rw, rh, (sr() - 0.5) * 0.4, 0, Math.PI * 2);
      h.fill();
    }
    const mapTex = new THREE.CanvasTexture(c);
    const bumpTex = new THREE.CanvasTexture(b);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    bumpTex.colorSpace = THREE.NoColorSpace;
    for (const tx of [mapTex, bumpTex]) {
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      tx.repeat.set(rx, ry);
      tx.anisotropy = aniso;
    }
    disposables.push(mapTex, bumpTex);
    return { mapTex, bumpTex };
  };

  // Soft radial contact shadow disc texture
  const cs = document.createElement('canvas');
  cs.width = cs.height = 128;
  const cg = cs.getContext('2d')!;
  const grad = cg.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6,12,8,0.68)');
  grad.addColorStop(0.55, 'rgba(6,12,8,0.28)');
  grad.addColorStop(1, 'rgba(6,12,8,0)');
  cg.fillStyle = grad;
  cg.fillRect(0, 0, 128, 128);
  const csTex = new THREE.CanvasTexture(cs);
  csTex.colorSpace = THREE.SRGBColorSpace;
  const contactShadow = new THREE.MeshBasicMaterial({
    map: csTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(csTex, contactShadow);

  const riverTex = makeWaterTex('#1f8fa8', ['#5fd7e6', '#166378', '#cef7ff', '#2ea8bc'], 2, 34, 401);
  const oceanTex = makeWaterTex('#126282', ['#1c82a4', '#0b4a64', '#5ac0d6', '#19799c'], 18, 18, 502);

  const air = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: riverTex.mapTex,
    bumpMap: riverTex.bumpTex,
    bumpScale: 0.08,
    transparent: true,
    opacity: 0.68,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const laut = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: oceanTex.mapTex,
    bumpMap: oceanTex.bumpTex,
    bumpScale: 0.14,
    transparent: true,
    opacity: 0.88,
    roughness: 0.09,
    metalness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  disposables.push(air, laut);

  const simpleMat = (hex: number, roughness = 0.8, metalness = 0) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    disposables.push(m);
    return m;
  };

  return {
    tanah: makeMat('#d6dcbf', ['#b8c69a', '#e6e4c8', '#9eb07f', '#c8c09c'], 101, {
      rx: 68,
      n: 4200,
      r: 3.2,
      al: 0.34,
      vc: true,
      bs: 0.09,
      ro: 0.94,
    }),
    pasir: makeMat('#dcc792', ['#c9b074', '#ead9ae', '#ba9d62'], 102, {
      rx: 22,
      n: 2200,
      r: 4,
      bs: 0.07,
      ro: 0.92,
    }),
    batu: makeMat('#767b73', ['#555952', '#9b9e93', '#4b6137', '#b4b2a8'], 103, {
      bs: 0.18,
      n: 2100,
      moss: true,
      ro: 0.86,
    }),
    tebing: makeMat('#626058', ['#4a473f', '#817c70', '#4f5e39'], 104, {
      striata: true,
      moss: true,
      bs: 0.22,
      n: 1600,
      rx: 2,
      ry: 2,
      ro: 0.92,
    }),
    kayu: makeMat('#6d4b2d', ['#3d2917', '#8f6942', '#50361e'], 105, {
      line: 1,
      bs: 0.14,
      ro: 0.88,
    }),
    papan: makeMat('#8d663e', ['#694828', '#aa8154', '#583b21'], 106, {
      plank: true,
      bs: 0.12,
      n: 36,
      ro: 0.8,
    }),
    daun: makeMat('#31722e', ['#1e4f1c', '#529b3a', '#75b03f'], 107, {
      line: 2,
      side: THREE.DoubleSide,
      ro: 0.68,
    }),
    daunCard: makeMat('#2b6928', ['#194617', '#4b8f34', '#6ba338'], 108, {
      line: 2,
      side: THREE.DoubleSide,
      ro: 0.72,
    }),
    pinus: makeMat('#1f5032', ['#133520', '#377346', '#102e1f'], 109, {
      line: 2,
      ro: 0.76,
    }),
    rumput: makeMat('#4c852e', ['#32631c', '#69a23a', '#87b248'], 110, {
      line: 1,
      side: THREE.DoubleSide,
      ro: 0.78,
    }),
    rumbia: makeMat('#9c7f40', ['#7c612a', '#c2a45c', '#654d21'], 111, {
      line: 1,
      bs: 0.11,
      ro: 0.9,
    }),
    bambu: makeMat('#8ea93c', ['#6b8627', '#bcd06c'], 112, {
      line: 1,
      ry: 3,
      ro: 0.56,
    }),
    air,
    laut,
    metal: makeMat('#d4dade', ['#b4bec2', '#e8eeef', '#8e979a', '#c5cdd0'], 113, {
      rivet: true,
      n: 600,
      r: 8,
      ro: 0.34,
      met: 0.72,
      bs: 0.08,
    }),
    karat: makeMat('#7d6150', ['#9b5b38', '#524036', '#69706d'], 114, {
      rivet: true,
      n: 1300,
      r: 8,
      ro: 0.76,
      met: 0.42,
      bs: 0.14,
    }),
    beton: makeMat('#8c8f88', ['#6d7069', '#a7a9a2', '#526347'], 115, {
      n: 1500,
      r: 7,
      moss: true,
      bs: 0.14,
      ro: 0.92,
    }),
    lumut: makeMat('#586a44', ['#445435', '#748260', '#3d4c32'], 116, {
      n: 1200,
      r: 8,
      moss: true,
      bs: 0.16,
      ro: 0.94,
    }),
    sootShirt: makeMat('#8d979c', ['#6b7377', '#a9b3b8', '#4a4640', '#38332d'], 117, {
      n: 800,
      r: 10,
      ro: 0.94,
    }),
    dustPants: makeMat('#4c4337', ['#363026', '#6c5d48', '#2b251e'], 118, {
      n: 750,
      r: 9,
      ro: 0.95,
    }),
    skin: simpleMat(0xc88d60, 0.72, 0),
    boot: simpleMat(0x281b12, 0.78, 0.05),
    hair: simpleMat(0x1f1712, 0.9, 0),
    pack: simpleMat(0x884c28, 0.85, 0),
    armor: simpleMat(0x3a4332, 0.55, 0.25),
    contactShadow,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
