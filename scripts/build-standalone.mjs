import fs from 'fs';
import path from 'path';
import esbuild from 'esbuild';

const root = process.cwd();
const distAssets = path.join(root, 'dist', 'assets');

// 1. Grab compiled Tailwind v4 CSS + custom CSS from dist/assets (or fallback to existing inline <style> in index.html)
const cssFiles = fs.existsSync(distAssets)
  ? fs
      .readdirSync(distAssets)
      .filter((f) => f.endsWith('.css'))
      .sort()
  : [];

let cssBundle = '';
if (cssFiles.length) {
  cssBundle = cssFiles
    .map((f) => fs.readFileSync(path.join(distAssets, f), 'utf8'))
    .join('\n')
    .replace(/<\/style>/gi, '<\\/style>');
} else if (fs.existsSync(path.join(root, 'index.html'))) {
  const existing = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const m = existing.match(/<style>([\s\S]*?)<\/style>/);
  if (m) cssBundle = m[1];
}
if (!cssBundle) {
  throw new Error('No compiled CSS found in dist/assets or index.html.');
}

// Always inject the latest TITLE_MENU_CSS block from src/index.css into the standalone bundle
const srcCss = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');
const menuBlock = srcCss.match(/\/\* TITLE_MENU_CSS_START \*\/[\s\S]*?\/\* TITLE_MENU_CSS_END \*\//);
if (menuBlock) {
  cssBundle = cssBundle.replace(/\/\* TITLE_MENU_CSS_START \*\/[\s\S]*?\/\* TITLE_MENU_CSS_END \*\//, '');
  cssBundle += '\n' + menuBlock[0];
}

// 2. Custom esbuild plugin: map `three` -> window.THREE (r128), `peerjs` -> window.Peer,
//    `RoomEnvironment` -> inline r128 studio box scene, and transform Three r152+ APIs to r128.
const r128CompatPlugin = {
  name: 'three-r128-standalone',
  setup(build) {
    // Strip CSS import inside main.tsx (already embedded in <style>)
    build.onResolve({ filter: /\.css$/ }, (args) => ({
      path: args.path,
      namespace: 'empty-css',
    }));
    build.onLoad({ filter: /.*/, namespace: 'empty-css' }, () => ({
      contents: '',
      loader: 'js',
    }));

    // Map `three` -> global window.THREE (from Cloudflare cdnjs r128)
    build.onResolve({ filter: /^three$/ }, () => ({
      path: 'three-global',
      namespace: 'three-global',
    }));
    build.onLoad({ filter: /.*/, namespace: 'three-global' }, () => ({
      contents: 'module.exports = window.THREE;',
      loader: 'js',
    }));

    // Map `RoomEnvironment` -> lightweight procedural r128 studio box scene
    build.onResolve({ filter: /RoomEnvironment/ }, () => ({
      path: 'room-env-r128',
      namespace: 'room-env-r128',
    }));
    build.onLoad({ filter: /.*/, namespace: 'room-env-r128' }, () => ({
      contents: `
        const THREE = window.THREE;
        export class RoomEnvironment extends THREE.Scene {
          constructor() {
            super();
            const g = new THREE.BoxGeometry(1, 1, 1);
            const roomMat = new THREE.MeshBasicMaterial({ color: 0x3b484e, side: THREE.BackSide });
            const room = new THREE.Mesh(g, roomMat);
            room.scale.set(16, 12, 16);
            room.position.y = 4;
            this.add(room);

            const skyPanel = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x7692a6 }));
            skyPanel.scale.set(12, 0.2, 12);
            skyPanel.position.set(0, 9.2, 0);
            this.add(skyPanel);

            const sunPanel = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xbfa978 }));
            sunPanel.scale.set(4, 4, 0.2);
            sunPanel.position.set(5, 6, -6);
            this.add(sunPanel);

            const warmPanel = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x5c503a }));
            warmPanel.scale.set(12, 0.2, 12);
            warmPanel.position.set(0, -1.6, 0);
            this.add(warmPanel);
          }
        }
      `,
      loader: 'js',
    }));

    // Map `peerjs` -> global window.Peer (from Cloudflare cdnjs)
    build.onResolve({ filter: /^peerjs$/ }, () => ({
      path: 'peerjs-global',
      namespace: 'peerjs-global',
    }));
    build.onLoad({ filter: /.*/, namespace: 'peerjs-global' }, () => ({
      contents: `
        export const Peer = window.Peer;
        export default window.Peer;
      `,
      loader: 'js',
    }));

    // Patch Three.js r152+ APIs to r128 inside src/game/
    build.onLoad({ filter: /src[\\/]game[\\/].*\.ts$/ }, async (args) => {
      let src = await fs.promises.readFile(args.path, 'utf8');
      src = src
        .replace(/outputColorSpace\s*=\s*THREE\.SRGBColorSpace/g, 'outputEncoding = THREE.sRGBEncoding')
        .replace(/toneMappingExposure\s*=\s*[\d.]+/g, 'toneMappingExposure = 0.78')
        .replace(/\.colorSpace\s*=\s*THREE\.SRGBColorSpace/g, '.encoding = THREE.sRGBEncoding')
        .replace(/\.colorSpace\s*=\s*THREE\.NoColorSpace/g, '.encoding = THREE.LinearEncoding')
        .replace(/#include <colorspace_fragment>/g, '#include <encodings_fragment>')
        .replace(/(\w+)\.computeBoundingSphere\(\)/g, '($1.computeBoundingSphere ? $1.computeBoundingSphere() : ($1.frustumCulled = false))');
      return {
        contents: src,
        loader: 'ts',
        resolveDir: path.dirname(args.path),
      };
    });
  },
};

// 3. Bundle entire React + TypeScript game engine into a single minified IIFE script
const result = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'main.tsx')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: ['es2019'],
  minify: true,
  legalComments: 'none',
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [r128CompatPlugin],
});

const jsBundle = result.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

// 4. Assemble completely standalone index.html
const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
    <title>FLIGHT 407: Island Survival</title>
    <meta name="description" content="Remastered 3D open-world tropical survival game with dynamic weather, wildlife, crafting, base building, expedition island, lighthouse extraction, and body temperature mechanics." />
    <meta property="og:title" content="FLIGHT 407: Island Survival" />
    <meta property="og:description" content="Remastered 3D open-world tropical survival game with dynamic weather, wildlife, crafting, base building, expedition island, and lighthouse extraction." />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#0a120e" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <style>${cssBundle}</style>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js"></script>
  </head>
  <body>
    <div id="root"></div>
    <script>
      if (!window.THREE) {
        document.getElementById('root').innerHTML =
          '<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#07100c;color:#f4f1ea;padding:24px;font-family:system-ui,sans-serif;text-align:center">' +
          '<div style="max-width:420px;border:1px solid rgba(233,196,106,.45);border-radius:12px;padding:24px;background:#0c1511">' +
          '<h1 style="margin:0 0 8px;color:#e9c46a;font-size:24px;letter-spacing:2px">FLIGHT 407</h1>' +
          '<p style="margin:0;color:#cfd7d0;font-size:14px;line-height:1.5">Gagal memuat Three.js r128 dari Cloudflare CDN. Pastikan perangkat terhubung ke internet lalu muat ulang halaman.</p>' +
          '</div></div>';
      } else {
        // Ensure PeerJS CDN global is available cleanly even if loaded offline/blocked
        window.Peer = window.Peer || undefined;
      }
    </script>
    <script>${jsBundle}</script>
    <noscript>Aktifkan JavaScript untuk memainkan FLIGHT 407: Island Survival.</noscript>
  </body>
</html>
`;

const outPath = path.join(root, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Generated standalone ${outPath} (${kb} KB) — Three.js r128 + PeerJS 1.5.4 via cdnjs.cloudflare.com`);
