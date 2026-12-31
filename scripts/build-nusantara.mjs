import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const res = await esbuild.build({
  entryPoints: ['src/nusantara/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2019'],
  write: false,
});

const jsBundle = res.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>NUSANTARA LIFE: OPEN WORLD</title>
  <meta name="description" content="Game simulasi kehidupan open-world 3D realistis Indonesia di Pulau Arunika. Jadilah driver ojol NUSAJEK, kelola Kopdes Merah Putih, olah MBG di Dapur SPPG, beli kendaraan, dan jalani kehidupan sehari-hari." />
  <meta property="og:title" content="NUSANTARA LIFE: OPEN WORLD" />
  <meta property="og:description" content="Simulasi kehidupan open-world 3D Pulau Arunika dengan Three.js r128, 5 kawasan terhubung, 10 kendaraan, 15 profesi, Kopdes Merah Putih, dan Dapur SPPG." />
  <meta name="theme-color" content="#0c1412" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
</head>
<body data-state="title">
  <div id="nl-fallback" style="display:none;position:fixed;inset:0;align-items:center;justify-content:center;background:#0c1412;color:#f5f0e6;font-family:sans-serif;text-align:center;padding:24px;">
    <div>
      <h1>NUSANTARA LIFE: OPEN WORLD</h1>
      <p>Browser gagal memuat Three.js r128 atau WebGL. Pastikan koneksi internet aktif dan WebGL diaktifkan.</p>
    </div>
  </div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    if (typeof THREE === 'undefined') {
      document.getElementById('nl-fallback').style.display = 'flex';
    }
  </script>
  <script>${jsBundle}</script>
</body>
</html>
`;

fs.writeFileSync(path.resolve('index.html'), html, 'utf8');
console.log('Built standalone index.html:', Math.round(html.length / 1024), 'KB');
