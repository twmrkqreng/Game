import { getTHREE } from './threeGlobal';
import { TextureBundle } from './textures';
import { getGroundHeight, hash2D, isOnRoad, ROAD_SEGMENTS } from './core';
import { ISLAND_RADIUS, LandmarkDef, LANDMARKS, WATER_LEVEL } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  tag?: string;
}

export interface EnterableInterior {
  id: string;
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  roofGroup: any;
  interiorLights: any[];
  doorZ: number;
  doorX: number;
  floorY: number;
}

export interface WorldRefs {
  waterMesh: any;
  waterUniforms: any;
  streetLampBulbs: any[];
  streetLampLights: any[];
  trafficLightHeads: { r: any; y: any; g: any }[];
  windTrees: any[];
  footballMesh: any;
  footballVel: { x: number; y: number; z: number };
  trainMesh: any;
  colliders: ColliderBox[];
  interiors: EnterableInterior[];
  asphaltMat: any;
  grassInst: any;
  markerMesh: any;
  markerRing: any;
  cloudsGroup: any;
  smokeParticles: any[];
}

export function buildPulauArunika(scene: any, tex: TextureBundle, graphics: 'low' | 'medium' | 'high'): WorldRefs {
  const THREE = getTHREE();
  const colliders: ColliderBox[] = [];
  const interiors: EnterableInterior[] = [];
  const streetLampBulbs: any[] = [];
  const streetLampLights: any[] = [];
  const trafficLightHeads: { r: any; y: any; g: any }[] = [];
  const windTrees: any[] = [];
  const smokeParticles: any[] = [];

  // ----------------------------------------------------------------
  // 1. SCULPTED TERRAIN (vertex-colored tropical biome blending)
  // ----------------------------------------------------------------
  const segs = graphics === 'high' ? 120 : graphics === 'medium' ? 92 : 68;
  const terrainGeo = new THREE.PlaneGeometry(460, 460, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getGroundHeight(x, z);
    pos.setY(i, y);

    if (y < WATER_LEVEL - 0.1) {
      cTmp.setHex(0x6e6a56); // seabed
    } else if (y < 0.25 && x > 86) {
      cTmp.setHex(0xe0cfa2); // sandy beach Kota Bahari
    } else if (x < -56 && z < -46 && x > -142 && z > -130) {
      cTmp.setHex(0x88aa62); // lush Desa Sukamaju
    } else if (y > 4.2) {
      cTmp.setHex(0x526d42); // mountain forest
    } else if (Math.hypot(x - 20, z - 112) < 46) {
      cTmp.setHex(0x7c7b72); // industrial soil/concrete pad
    } else if (Math.hypot(x, z) < 58) {
      cTmp.setHex(0x6f8b5b); // urban park grass
    } else {
      cTmp.setHex(0x64884d); // tropical grass
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tex.grassMap,
    normalMap: tex.grassNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ----------------------------------------------------------------
  // 2. REALISTIC ANIMATED OCEAN WATER SHADER
  // ----------------------------------------------------------------
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uDeepColor: { value: new THREE.Color(0x0b4b6b) },
    uShallowColor: { value: new THREE.Color(0x1f8fa8) },
    uSkyColor: { value: new THREE.Color(0x8dc2e0) },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.09 + uTime * 1.4) * 0.11 + cos(p.z * 0.08 + uTime * 1.1) * 0.09;
        p.y += w;
        vWave = w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 n = normalize(vec3(vWave * 0.9, 1.0, vWave * 0.7));
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        float dist = length(vWorldPos.xz);
        float shore = smoothstep(235.0, 145.0, dist);
        vec3 base = mix(uDeepColor, uShallowColor, shore * 0.75 + (vWave + 0.2) * 0.25);
        vec3 col = mix(base, uSkyColor, fresnel * 0.65);
        vec3 halfV = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(n, halfV), 0.0), 64.0) * 0.9;
        col += vec3(1.0, 0.95, 0.85) * spec;
        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });
  const waterGeo = new THREE.PlaneGeometry(1100, 1100, 48, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  scene.add(waterMesh);

  // ----------------------------------------------------------------
  // 3. SEAMLESS ASPHALT ROAD NETWORK, BUNDARAN, 3D MARKINGS, KANSTIN, GUARDRAILS & POLES
  // ----------------------------------------------------------------
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xd9dde2,
    map: tex.asphaltMap,
    roughnessMap: tex.asphaltRough,
    normalMap: tex.asphaltNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.92,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.94,
    metalness: 0.02,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.sidewalkMap,
    normalMap: tex.sidewalkNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.88,
    metalness: 0.02,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.curbRedWhite,
    roughness: 0.78,
    metalness: 0.06,
  });
  const markYellowMat = new THREE.MeshBasicMaterial({ color: 0xefc242, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const markWhiteMat = new THREE.MeshBasicMaterial({ color: 0xeef2f6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const drainMat = new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.9 });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.38, metalness: 0.65 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.72, metalness: 0.25 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x16181c, transparent: true, opacity: 0.72 });
  const bulbMatOff = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0x000000, emissiveIntensity: 0 });

  // Collect all unique road intersection hubs so lane markings & curbs stop cleanly outside junctions
  const nodeMap = new Map<string, { x: number; z: number; maxW: number; count: number }>();
  for (const s of ROAD_SEGMENTS) {
    for (const [nx, nz] of [[s.ax, s.az], [s.bx, s.bz]]) {
      const key = `${Math.round(nx / 4)}_${Math.round(nz / 4)}`;
      const cur = nodeMap.get(key);
      if (cur) { cur.count += 1; cur.maxW = Math.max(cur.maxW, s.width); }
      else nodeMap.set(key, { x: nx, z: nz, maxW: s.width, count: 1 });
    }
  }
  // Major internal grid intersections
  const majorNodes = [[0, 0, 12.5], [0, -32, 9.5], [0, 32, 9.5], [34, 0, 9.5], [-34, 0, 9.5], [-34, -32, 9.0], [34, -32, 9.0], [-34, 32, 9.0], [34, 32, 9.0]];
  const isNearJunction = (x: number, z: number, pad = 1.5): boolean => {
    for (const [jx, jz, jr] of majorNodes) {
      if (Math.hypot(x - jx, z - jz) < jr * 0.65 + pad) return true;
    }
    for (const n of nodeMap.values()) {
      if (n.count >= 2 && Math.hypot(x - n.x, z - n.z) < n.maxW * 0.56 + pad) return true;
    }
    return false;
  };
  const blocksOtherRoad = (sx: number, sz: number, skipIdx: number, margin = 0.7): boolean => {
    for (let j = 0; j < ROAD_SEGMENTS.length; j++) {
      if (j === skipIdx) continue;
      const o = ROAD_SEGMENTS[j];
      const ovx = o.bx - o.ax, ovz = o.bz - o.az;
      const ot = Math.max(0, Math.min(1, ((sx - o.ax) * ovx + (sz - o.az) * ovz) / (ovx * ovx + ovz * ovz)));
      if (Math.hypot(sx - (o.ax + ot * ovx), sz - (o.az + ot * ovz)) < o.width * 0.5 + margin) return true;
    }
    return false;
  };

  // Seamless textured asphalt junction aprons flush with road slabs
  for (const [jx, jz, jr] of majorNodes) {
    const jy = Math.max(WATER_LEVEL + 0.38, getGroundHeight(jx, jz)) + 0.03;
    const rad = jx === 0 && jz === 0 ? 11.4 : jr * 0.68;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.15, 0.14, 28), asphaltMat);
    disc.position.set(jx, jy, jz);
    disc.receiveShadow = true;
    scene.add(disc);
  }
  for (const n of nodeMap.values()) {
    if (n.count >= 2 && Math.hypot(n.x, n.z) > 6) {
      const jy = Math.max(WATER_LEVEL + 0.38, getGroundHeight(n.x, n.z)) + 0.028;
      const rad = n.maxW * 0.58;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.12, 0.14, 20), asphaltMat);
      disc.position.set(n.x, jy, n.z);
      disc.receiveShadow = true;
      scene.add(disc);
    }
  }

  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
    const angle = Math.atan2(s.bx - s.ax, s.bz - s.az);
    const segSteps = Math.max(1, Math.ceil(len / 8));
    const stepLen = len / segSteps;
    const fx = (s.bx - s.ax) / Math.max(1, len);
    const fz = (s.bz - s.az) / Math.max(1, len);
    const nx = Math.cos(angle);
    const nz = -Math.sin(angle);
    const isMountain = s.ax < -45 && s.bz > 42;
    const isCoastalBridge = s.ax >= 100 && s.bz >= 44 && s.bx > 120;

    let prevPoleTop: any = null;
    for (let k = 0; k < segSteps; k++) {
      const t0 = k / segSteps;
      const t1 = (k + 1) / segSteps;
      const tm = (t0 + t1) * 0.5;
      const mx = s.ax + (s.bx - s.ax) * tm;
      const mz = s.az + (s.bz - s.az) * tm;
      const h0 = getGroundHeight(s.ax + (s.bx - s.ax) * t0, s.az + (s.bz - s.az) * t0);
      const h1 = getGroundHeight(s.ax + (s.bx - s.ax) * t1, s.az + (s.bz - s.az) * t1);
      const my = Math.max(WATER_LEVEL + 0.38, (h0 + h1) * 0.5) + 0.08 + (isCoastalBridge ? 0.45 : 0);
      const slope = Math.atan2(h0 - h1, stepLen);

      // Asphalt surface slab (YXZ Euler order so slope pitches cleanly along road length!)
      const rg = new THREE.BoxGeometry(s.width, 0.14, stepLen + 0.55);
      const rm = new THREE.Mesh(rg, asphaltMat);
      rm.position.set(mx, my - 0.05, mz);
      rm.rotation.order = 'YXZ';
      rm.rotation.y = angle;
      rm.rotation.x = slope;
      rm.receiveShadow = true;
      scene.add(rm);

      // Bridge concrete deck sides & piers along coastal Kota Bahari connector
      if (isCoastalBridge) {
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, stepLen + 0.3), curbMat);
        railL.position.set(mx + nx * (s.width * 0.5 + 0.12), my + 0.32, mz + nz * (s.width * 0.5 + 0.12));
        railL.rotation.order = 'YXZ';
        railL.rotation.y = angle;
        railL.rotation.x = slope;
        const railR = railL.clone();
        railR.position.set(mx - nx * (s.width * 0.5 + 0.12), my + 0.32, mz - nz * (s.width * 0.5 + 0.12));
        scene.add(railL, railR);
      }

      // Crisp 3D dashed yellow center line & solid white shoulder edges (strictly cleared across intersections!)
      const markY = my + 0.038;
      if (!isNearJunction(mx, mz, 2.1) && !blocksOtherRoad(mx, mz, i, 0.6)) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, Math.min(3.6, stepLen * 0.5)), markYellowMat);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = angle;
        dash.rotation.x = -Math.PI / 2 - slope;
        dash.position.set(mx, markY, mz);
        scene.add(dash);
      }
      const spanCheck = (cx: number, cz: number, halfL: number, padOther: number, padJunc: number): boolean => {
        for (const f of [-halfL, 0, halfL]) {
          const px = cx + fx * f;
          const pz = cz + fz * f;
          if (blocksOtherRoad(px, pz, i, padOther) || isNearJunction(px, pz, padJunc)) return false;
        }
        return true;
      };
      for (const side of [1, -1]) {
        const ex = mx + nx * side * (s.width * 0.44);
        const ez = mz + nz * side * (s.width * 0.44);
        const edgeLen = stepLen * 0.86;
        if (spanCheck(ex, ez, edgeLen * 0.52, 0.75, 2.3)) {
          const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.18, edgeLen), markWhiteMat);
          edge.rotation.order = 'YXZ';
          edge.rotation.y = angle;
          edge.rotation.x = -Math.PI / 2 - slope;
          edge.position.set(ex, markY, ez);
          scene.add(edge);
        }
      }

      // Concrete sidewalks + Indonesian kanstin curb + drainage gutter in Kota & Desa
      if (Math.hypot(mx, mz) < 62 || (mx < -60 && mz < -50)) {
        for (const side of [1, -1]) {
          const sx = mx + nx * side * (s.width * 0.5 + 0.95);
          const sz = mz + nz * side * (s.width * 0.5 + 0.95);
          if (spanCheck(sx, sz, stepLen * 0.48, 0.9, 1.4) && Math.hypot(mx, mz) > 10.5) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, stepLen + 0.08), curbMat);
            curb.position.set(mx + nx * side * (s.width * 0.5 + 0.13), my + 0.04, mz + nz * side * (s.width * 0.5 + 0.13));
            curb.rotation.order = 'YXZ';
            curb.rotation.y = angle;
            curb.rotation.x = slope;
            scene.add(curb);

            const drain = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, stepLen * 0.94), drainMat);
            drain.position.set(mx + nx * side * (s.width * 0.5 - 0.18), my + 0.01, mz + nz * side * (s.width * 0.5 - 0.18));
            drain.rotation.order = 'YXZ';
            drain.rotation.y = angle;
            drain.rotation.x = slope;
            scene.add(drain);

            const sw = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.2, stepLen + 0.06), sidewalkMat);
            sw.position.set(sx, my + 0.04, sz);
            sw.rotation.order = 'YXZ';
            sw.rotation.y = angle;
            sw.rotation.x = slope;
            sw.receiveShadow = true;
            scene.add(sw);
          }
        }
      }

      // Highway steel guardrails along winding Pegunungan Lestari mountain road
      if (isMountain && k % 1 === 0) {
        for (const side of [1, -1]) {
          const gx = mx + nx * side * (s.width * 0.5 + 0.3);
          const gz = mz + nz * side * (s.width * 0.5 + 0.3);
          if (!blocksOtherRoad(gx, gz, i, 0.5)) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, stepLen * 0.96), guardMat);
            rail.position.set(gx, my + 0.55, gz);
            rail.rotation.order = 'YXZ';
            rail.rotation.y = angle;
            rail.rotation.x = slope;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 6), poleMat);
            post.position.set(gx, my + 0.28, gz);
            scene.add(rail, post);
          }
        }
      }

      // Utility pole + street lamp + sagging power cables (never placed inside intersections!)
      if (k % 2 === 0 && Math.hypot(mx, mz) < 135 && Math.hypot(mx, mz) > 13) {
        const px = mx + nx * (s.width * 0.5 + 1.45);
        const pz = mz + nz * (s.width * 0.5 + 1.45);
        if (!blocksOtherRoad(px, pz, i, 1.4) && !isNearJunction(px, pz, 1.2)) {
          const py = Math.max(WATER_LEVEL + 0.3, getGroundHeight(px, pz));

          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.6, 8), poleMat);
          pole.position.set(px, py + 3.3, pz);
          scene.add(pole);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), poleMat);
          arm.position.set(px - nx * 0.72, py + 6.3, pz - nz * 0.72);
          arm.rotation.y = angle;
          scene.add(arm);

          const bulbMat = bulbMatOff.clone();
          const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.24), bulbMat);
          bulb.position.set(px - nx * 1.42, py + 6.15, pz - nz * 1.42);
          scene.add(bulb);
          streetLampBulbs.push(bulbMat);

          if (streetLampLights.length < 4 && Math.hypot(mx, mz) < 42) {
            const pl = new THREE.PointLight(0xffd27f, 0, 22, 1.8);
            pl.position.set(px - nx * 1.42, py + 5.7, pz - nz * 1.42);
            scene.add(pl);
            streetLampLights.push(pl);
          }

          const topPt = new THREE.Vector3(px, py + 6.45, pz);
          if (prevPoleTop && prevPoleTop.distanceTo(topPt) < 42) {
            const mid = prevPoleTop.clone().lerp(topPt, 0.5);
            mid.y -= 0.78;
            const curve = new THREE.QuadraticBezierCurve3(prevPoleTop, mid, topPt);
            const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(8)), wireMat);
            scene.add(wire);
          }
          prevPoleTop = topPt;
        }
      }
    }
  }

  // BUNDARAN ARUNIKA (refined tiered Indonesian roundabout monument at 0,0)
  const bY = Math.max(WATER_LEVEL + 0.36, getGroundHeight(0, 0)) + 0.14;
  const bCurb = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.42, 32), curbMat);
  bCurb.position.set(0, bY + 0.1, 0);
  const bLawn = new THREE.Mesh(new THREE.CylinderGeometry(5.15, 5.15, 0.46, 28), new THREE.MeshStandardMaterial({ color: 0x2f6829, roughness: 0.95 }));
  bLawn.position.set(0, bY + 0.12, 0);
  const bPoolRim = new THREE.Mesh(new THREE.CylinderGeometry(3.48, 3.62, 0.58, 28), new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.62 }));
  bPoolRim.position.set(0, bY + 0.18, 0);
  const bPool = new THREE.Mesh(new THREE.CylinderGeometry(3.12, 3.12, 0.62, 24), new THREE.MeshStandardMaterial({ color: 0x157ca3, roughness: 0.12, metalness: 0.32 }));
  bPool.position.set(0, bY + 0.19, 0);
  const bTier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 0.55, 16), new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.58 }));
  bTier1.position.set(0, bY + 0.72, 0);
  const bPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 1.45, 12), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.52 }));
  bPedestal.position.set(0, bY + 1.55, 0);
  const bGoldMat = new THREE.MeshStandardMaterial({ color: 0xd4a028, roughness: 0.28, metalness: 0.82 });
  const bWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const bRing = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.12, 10, 28), bGoldMat);
  bRing.rotation.x = Math.PI / 2;
  bRing.position.set(0, bY + 2.35, 0);
  const bPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 3.6, 10), bWhiteMat);
  bPillar.position.set(0, bY + 3.85, 0);
  for (let a = 0; a < 4; a++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.52), bGoldMat);
    const ang = (a / 4) * Math.PI * 2 + Math.PI / 4;
    fin.position.set(Math.cos(ang) * 0.42, bY + 3.2, Math.sin(ang) * 0.42);
    fin.rotation.y = -ang;
    fin.rotation.z = -0.14;
    scene.add(fin);
  }
  const bLotus = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), bGoldMat);
  bLotus.position.set(0, bY + 5.85, 0);
  scene.add(bCurb, bLawn, bPoolRim, bPool, bTier1, bPedestal, bRing, bPillar, bLotus);
  colliders.push({ minX: -5.4, maxX: 5.4, minZ: -5.4, maxZ: 5.4, maxY: 6.5 });

  // Zebra crossings & Traffic lights around major junctions
  const zebraMat = markWhiteMat;
  for (const [cx, cz] of [[0, -32], [0, 32], [34, 0], [-34, 0]]) {
    const cy = getGroundHeight(cx, cz) + 0.13;
    for (let s = -2; s <= 2; s++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.2), zebraMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(cx + s * 1.15, cy, cz + 5.6);
      scene.add(strip);
    }
  }
  // Traffic lights guarding Bundaran Arunika approaches
  for (const [lx, lz] of [[8.8, 8.8], [-8.8, -8.8]]) {
    const cy = getGroundHeight(lx, lz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.9, 8), poleMat);
    post.position.set(lx, cy + 2.45, lz);
    scene.add(post);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 0.32), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 }));
    box.position.set(lx, cy + 4.45, lz);
    scene.add(box);
    const r = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    const y = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), new THREE.MeshBasicMaterial({ color: 0x4b3b06 }));
    const g = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), new THREE.MeshBasicMaterial({ color: 0x052e16 }));
    r.position.set(lx, cy + 4.77, lz + 0.17);
    y.position.set(lx, cy + 4.45, lz + 0.17);
    g.position.set(lx, cy + 4.13, lz + 0.17);
    scene.add(r, y, g);
    trafficLightHeads.push({ r, y, g });
  }

  // Indonesian green highway direction signs around Bundaran Arunika
  const addDirSign = (x: number, z: number, ry: number, title: string, sub: string) => {
    const sy = getGroundHeight(x, z);
    const sg = new THREE.Group();
    sg.position.set(x, sy, z);
    sg.rotation.y = ry;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.8, 8), poleMat);
    p1.position.set(0, 1.9, 0);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.05, 0.14),
      new THREE.MeshStandardMaterial({ map: tex.makeSign(title, sub, '#15803d', '#ffffff', '#f8fafc'), roughness: 0.42 })
    );
    board.position.set(0, 3.65, 0);
    sg.add(p1, board);
    scene.add(sg);
  };
  addDirSign(-9.5, -10.5, 0.6, '← DESA SUKAMAJU', 'Kopdes · SPPG MBG · Sawah');
  addDirSign(10.5, 9.5, -0.6, 'KOTA BAHARI →', 'Pelabuhan · Pantai · TPI');
  addDirSign(9.5, 42, 0, '↓ KAWASAN INDUSTRI', 'Pabrik · Gudang Logistik');
  addDirSign(-42, 24, 0.9, '↙ PEGUNUNGAN LESTARI', 'Kebun Teh · Wisata Alam');

  // ----------------------------------------------------------------
  // 4. SHARED ARCHITECTURAL PBR MATERIALS (with Sobel Normal Maps)
  // ----------------------------------------------------------------
  const matPlaster = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.wallPlaster, normalMap: tex.wallPlasterNormal, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.86 });
  const matBrick = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.wallBrick, normalMap: tex.wallBrickNormal, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.88 });
  const matConcrete = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.wallConcrete, roughness: 0.8 });
  const matRoofTile = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.roofTile, normalMap: tex.roofTileNormal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.7, side: THREE.DoubleSide });
  const matRoofZinc = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.roofZinc, roughness: 0.46, metalness: 0.58, side: THREE.DoubleSide });
  const matWood = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.woodPlank, normalMap: tex.woodNormal, normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.78 });
  const matTileFloor = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.tileFloor, roughness: 0.3, metalness: 0.08 });
  const matIndustrial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.industrialMetal, roughness: 0.46, metalness: 0.58 });
  const matGlass = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.glassFacade, roughness: 0.14, metalness: 0.78 });
  const matWin = new THREE.MeshStandardMaterial({ color: 0x3b607a, roughness: 0.1, metalness: 0.8 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.72, metalness: 0.22 });
  const matRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.56 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68 });
  const matTeal = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.58 });

  const addBoxSign = (parent: any, title: string, subtitle: string, bg: string, fg: string, accent: string, w: number, h: number, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.24),
      new THREE.MeshStandardMaterial({ map: tex.makeSign(title, subtitle, bg, fg, accent), roughness: 0.45 })
    );
    m.position.set(x, y, z);
    m.rotation.y = ry;
    parent.add(m);
  };

  // Helper: Enterable building with real doorway, interior furniture, lights & auto-transparent roof
  const buildEnterableBuilding = (lm: LandmarkDef, wallMat: any, roofColor: 'tile' | 'zinc' | 'flat', signBg: string, signAccent: string, signTitle: string, signSub: string) => {
    const w = lm.w || 14;
    const d = lm.d || 11;
    const h = roofColor === 'flat' ? 4.8 : Math.min(7.2, lm.h || 4.8);
    const by = getGroundHeight(lm.x, lm.z);
    const grp = new THREE.Group();
    grp.position.set(lm.x, by, lm.z);

    // Interior floor raised slightly to prevent Z-fighting
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), matTileFloor);
    floor.position.y = 0.11;
    floor.receiveShadow = true;
    grp.add(floor);

    const wallT = 0.36;
    // Back wall
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
    back.position.set(0, h / 2, -d / 2 + wallT / 2);
    back.castShadow = true; back.receiveShadow = true;
    grp.add(back);
    colliders.push({ minX: lm.x - w / 2, maxX: lm.x + w / 2, minZ: lm.z - d / 2, maxZ: lm.z - d / 2 + wallT, maxY: h });

    // Left wall
    const left = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
    left.position.set(-w / 2 + wallT / 2, h / 2, 0);
    left.castShadow = true; left.receiveShadow = true;
    grp.add(left);
    colliders.push({ minX: lm.x - w / 2, maxX: lm.x - w / 2 + wallT, minZ: lm.z - d / 2, maxZ: lm.z + d / 2, maxY: h });

    // Right wall
    const right = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
    right.position.set(w / 2 - wallT / 2, h / 2, 0);
    right.castShadow = true; right.receiveShadow = true;
    grp.add(right);
    colliders.push({ minX: lm.x + w / 2 - wallT, maxX: lm.x + w / 2, minZ: lm.z - d / 2, maxZ: lm.z + d / 2, maxY: h });

    // Front wall with wide open doorway (3.4m wide) so player can walk inside seamlessly
    const doorW = 3.4;
    const wingW = (w - doorW) / 2;
    const fL = new THREE.Mesh(new THREE.BoxGeometry(wingW, h, wallT), wallMat);
    fL.position.set(-w / 2 + wingW / 2, h / 2, d / 2 - wallT / 2);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(wingW, h, wallT), wallMat);
    fR.position.set(w / 2 - wingW / 2, h / 2, d / 2 - wallT / 2);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, Math.max(0.8, h - 2.9), wallT), wallMat);
    lintel.position.set(0, 2.9 + Math.max(0.8, h - 2.9) / 2, d / 2 - wallT / 2);
    fL.castShadow = true; fR.castShadow = true;
    grp.add(fL, fR, lintel);
    colliders.push({ minX: lm.x - w / 2, maxX: lm.x - doorW / 2, minZ: lm.z + d / 2 - wallT, maxZ: lm.z + d / 2, maxY: h });
    colliders.push({ minX: lm.x + doorW / 2, maxX: lm.x + w / 2, minZ: lm.z + d / 2 - wallT, maxZ: lm.z + d / 2, maxY: h });

    // Door frame + front windows
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.9, 0.44), matWood);
    frameL.position.set(-doorW / 2, 1.45, d / 2 - wallT / 2);
    const frameR = frameL.clone(); frameR.position.x = doorW / 2;
    grp.add(frameL, frameR);
    for (const wx of [-w / 2 + wingW / 2, w / 2 - wingW / 2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.4, wingW * 0.65), 1.4, 0.42), matWin);
      win.position.set(wx, 2.0, d / 2 - wallT / 2);
      grp.add(win);
    }

    // Porch awning + sign board mounted neatly above awning fascia (never clipping into pitched roof!)
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.16, 1.8), new THREE.MeshStandardMaterial({ color: signAccent, roughness: 0.6 }));
    awning.position.set(0, 3.15, d / 2 + 0.85);
    awning.rotation.x = 0.16;
    grp.add(awning);
    const signY = roofColor === 'flat' ? Math.min(h - 0.55, 4.35) : 3.62;
    const signZ = roofColor === 'flat' ? d / 2 + 0.28 : d / 2 + 1.56;
    addBoxSign(grp, signTitle, signSub, signBg, '#ffffff', signAccent, Math.min(6.4, w * 0.62), 1.05, 0, signY, signZ);

    // Interior furniture tailored to building kind
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 0.85), matWood);
    desk.position.set(-w * 0.22, 0.6, -d * 0.22);
    grp.add(desk);
    const register = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.4), matDark);
    register.position.set(-w * 0.22, 1.25, -d * 0.22);
    grp.add(register);

    if (lm.kind === 'kopdes' || lm.kind === 'minimarket' || lm.kind === 'gudang') {
      const shelfMat = lm.kind === 'kopdes' ? matRed : matIndustrial;
      for (const sx of [w * 0.22, w * 0.04]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 3.6), shelfMat);
        shelf.position.set(sx, 1.15, -d * 0.12);
        grp.add(shelf);
        // Colorful stocked goods crates
        for (let row = 0; row < 2; row++) {
          const item = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.38, 0.9),
            new THREE.MeshStandardMaterial({ color: row === 0 ? 0xe5a93b : 0x16a34a, roughness: 0.7 })
          );
          item.position.set(sx, 0.85 + row * 0.75, -d * 0.12 + (row - 0.5) * 1.1);
          grp.add(item);
        }
      }
    } else if (lm.kind === 'sppg') {
      // Stainless steel prep tables + stove + stacked MBG meal boxes
      const steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.82 });
      const stove = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.92, 1.1), steel);
      stove.position.set(0, 0.58, -d * 0.3);
      const table = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.88, 1.2), steel);
      table.position.set(w * 0.2, 0.56, 0.6);
      grp.add(stove, table);
      for (let b = 0; b < 5; b++) {
        const mb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.32), matTeal);
        mb.position.set(w * 0.12 + b * 0.45, 1.12, 0.6);
        grp.add(mb);
      }
    } else if (lm.kind === 'rumah') {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 2.8), matWhite);
      bed.position.set(-w * 0.26, 0.44, -d * 0.18);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.25, 1.8), matTeal);
      blanket.position.set(-w * 0.26, 0.68, -d * 0.18 + 0.4);
      const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 0.7), matWood);
      wardrobe.position.set(w * 0.3, 1.15, -d * 0.36);
      const table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 1.2), matWood);
      table.position.set(w * 0.18, 0.5, 1.5);
      // Living sofa + coffee table + wall TV
      const sofa = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 0.95), matTeal);
      sofa.position.set(w * 0.22, 0.5, 3.0);
      const tvStand = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 0.55), matWood);
      tvStand.position.set(w * 0.22, 0.4, 0.15);
      const tv = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.08), matDark);
      tv.position.set(w * 0.22, 1.1, 0.15);
      grp.add(bed, blanket, wardrobe, table, sofa, tvStand, tv);
    } else if (lm.kind === 'sekolah') {
      const board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 0.12), new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.7 }));
      board.position.set(0, 2.1, -d / 2 + 0.45);
      grp.add(board);
      for (let r = -1; r <= 1; r++) {
        for (const cx of [-2.8, 2.6]) {
          const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.9), matWood);
          tbl.position.set(cx, 0.48, r * 2.1);
          const chair = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.52, 0.6), matTeal);
          chair.position.set(cx, 0.36, r * 2.1 + 0.8);
          grp.add(tbl, chair);
        }
      }
    } else if (lm.kind === 'puskesmas') {
      const examBed = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.78, 2.4), matWhite);
      examBed.position.set(w * 0.24, 0.5, -d * 0.15);
      const medCab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.0, 0.65), matWhite);
      medCab.position.set(w * 0.24, 1.1, -d * 0.42);
      const waitBench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.52, 0.7), matTeal);
      waitBench.position.set(-w * 0.22, 0.36, 1.8);
      grp.add(examBed, medCab, waitBench);
    } else if (lm.kind === 'restoran' || lm.kind === 'balai' || lm.kind === 'kantor') {
      for (let r = -1; r <= 1; r++) {
        for (const cx of [-2.8, 2.6]) {
          const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.9), matWood);
          tbl.position.set(cx, 0.48, r * 2.1);
          grp.add(tbl);
        }
      }
      if (lm.kind === 'kantor') {
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.08), matDark);
        mon.position.set(-w * 0.22 + 0.7, 1.32, -d * 0.22);
        grp.add(mon);
      }
    } else if (lm.kind === 'bengkel') {
      const lift = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 4.2), matRed);
      lift.position.set(w * 0.16, 0.24, -0.5);
      const toolBox = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.6), matRed);
      toolBox.position.set(-w * 0.32, 0.68, -d * 0.25);
      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12), matDark);
        tire.position.set(w * 0.35, 0.36 + t * 0.29, 2.2);
        grp.add(tire);
      }
      grp.add(lift, toolBox);
    }

    // Interior ceiling light (visible & bright, low cost)
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.35), new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
    bulb.position.set(0, h - 0.18, 0);
    grp.add(bulb);
    const interiorLights: any[] = [];
    if (['rumah_raka', 'kopdes_desa', 'sppg_desa', 'minimarket_kota', 'restoran_kota', 'bengkel_kota'].includes(lm.id)) {
      const il = new THREE.PointLight(0xfff1cc, 0.85, 20, 1.5);
      il.position.set(lm.x, by + h - 0.6, lm.z);
      scene.add(il);
      interiorLights.push(il);
    }

    // Roof group (automatically hidden/transparent when Raka enters!)
    const roofGroup = new THREE.Group();
    if (roofColor === 'tile') {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 3.2, 4), matRoofTile);
      roof.position.y = h + 1.55;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.castShadow = true;
      roofGroup.add(roof);
    } else if (roofColor === 'zinc') {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.28, d + 0.8), matRoofZinc);
      roof.position.y = h + 0.14;
      roof.rotation.z = 0.05;
      roofGroup.add(roof);
    } else {
      // Multi-story tower glass facade right above ground floor lobby (Menara Arunika)
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, h * 2.55, d - 0.3), matGlass);
      upper.position.y = 4.6 + h * 1.28;
      upper.castShadow = true;
      roofGroup.add(upper);
      // Sleek architectural concrete cornice band & vertical corner fins
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5), matConcrete);
      band.position.y = 4.8;
      roofGroup.add(band);
      for (const fx of [-w / 2 + 0.35, w / 2 - 0.35]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.75, h * 2.6, d + 0.2), matConcrete);
        fin.position.set(fx, 4.6 + h * 1.3, 0);
        roofGroup.add(fin);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6), matConcrete);
      cap.position.y = 4.6 + h * 2.55 + 0.3;
      roofGroup.add(cap);
    }
    grp.add(roofGroup);
    scene.add(grp);

    interiors.push({
      id: lm.id,
      name: lm.name,
      bounds: { minX: lm.x - w / 2, maxX: lm.x + w / 2, minZ: lm.z - d / 2, maxZ: lm.z + d / 2 },
      roofGroup,
      interiorLights,
      doorX: lm.x,
      doorZ: lm.z + d / 2,
      floorY: by + 0.22,
    });
  };

  // ----------------------------------------------------------------
  // 5. BUILD ALL 30 LANDMARKS ACROSS PULAU ARUNIKA
  // ----------------------------------------------------------------
  let footballMesh: any = null;
  const footballVel = { x: 0, y: 0, z: 0 };
  let trainMesh: any = null;

  for (const lm of LANDMARKS) {
    const by = getGroundHeight(lm.x, lm.z);
    if (lm.enterable) {
      if (lm.kind === 'rumah') buildEnterableBuilding(lm, matPlaster, 'tile', '#334155', '#d97706', 'RUMAH RAKA', 'Hunian Pribadi · Kota Arunika');
      else if (lm.kind === 'minimarket') buildEnterableBuilding(lm, matWhite, 'zinc', '#1d4ed8', '#ef4444', 'ARUNIKA MART', 'Minimarket 24 Jam');
      else if (lm.kind === 'kopdes') buildEnterableBuilding(lm, matPlaster, 'tile', '#b91c1c', '#f8fafc', 'KOPDES MERAH PUTIH', 'Koperasi Desa Sukamaju');
      else if (lm.kind === 'sppg') buildEnterableBuilding(lm, matWhite, 'zinc', '#0f766e', '#facc15', 'DAPUR SPPG MBG', 'Makan Bergizi Gratis');
      else if (lm.kind === 'sekolah') buildEnterableBuilding(lm, matPlaster, 'tile', '#1e3a8a', '#f59e0b', 'SDN SUKAMAJU 01', 'Titik Distribusi MBG');
      else if (lm.kind === 'puskesmas') buildEnterableBuilding(lm, matWhite, 'tile', '#15803d', '#f8fafc', 'PUSKESMAS', 'Layanan Kesehatan Desa');
      else if (lm.kind === 'balai') buildEnterableBuilding(lm, matBrick, 'tile', '#7c2d12', '#f59e0b', 'BALAI DESA', 'Informasi & Kegiatan Warga');
      else if (lm.kind === 'restoran') buildEnterableBuilding(lm, matPlaster, 'tile', '#c2410c', '#facc15', lm.name.toUpperCase(), 'Kuliner Nusantara');
      else if (lm.kind === 'bengkel') buildEnterableBuilding(lm, matIndustrial, 'zinc', '#991b1b', '#facc15', 'BENGKEL MAJU JAYA', 'Servis & Cuci Kendaraan');
      else if (lm.kind === 'gudang') buildEnterableBuilding(lm, matIndustrial, 'zinc', '#334155', '#f97316', 'GUDANG LOGISTIK', 'Pusat Distribusi Arunika');
      else if (lm.kind === 'kantor') buildEnterableBuilding(lm, matConcrete, 'flat', '#0f172a', '#0ea5e9', lm.name.toUpperCase(), 'Perkantoran & Lowongan');
      continue;
    }

    const g = new THREE.Group();
    g.position.set(lm.x, by, lm.z);

    if (lm.kind === 'spbu') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 12), matConcrete);
      pad.position.y = 0.1; pad.receiveShadow = true; g.add(pad);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.85, 10), matRed);
      canopy.position.y = 5.1; canopy.castShadow = true; g.add(canopy);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.28, 10.2), matWhite);
      fascia.position.y = 5.58; g.add(fascia);
      for (const px of [-5.5, 5.5]) {
        for (const pz of [-3.2, 3.2]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.0, 10), matWhite);
          col.position.set(px, 2.5, pz); g.add(col);
        }
      }
      for (const fx of [-2.8, 2.8]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.7), matRed);
        pump.position.set(fx, 1.15, 0); g.add(pump);
      }
      addBoxSign(g, 'SPBU ARUNIKA', 'Pertalite · Pertamax · Solar', '#b91c1c', '#ffffff', '#0ea5e9', 9.5, 1.4, 0, 6.2, 5.1);
    } else if (lm.kind === 'mall') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(26, 10.5, 18), matConcrete);
      body.position.y = 5.25; body.castShadow = true; body.receiveShadow = true; g.add(body);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(18, 7.2, 0.4), matGlass);
      glass.position.set(0, 5.0, 9.05); g.add(glass);
      addBoxSign(g, 'ARUNIKA PLAZA', 'Pusat Perbelanjaan & Hiburan', '#1e293b', '#f8fafc', '#f59e0b', 14, 2.1, 0, 10.2, 9.2);
      colliders.push({ minX: lm.x - 13, maxX: lm.x + 13, minZ: lm.z - 9, maxZ: lm.z + 9, maxY: 11 });
    } else if (lm.kind === 'apartemen' || lm.kind === 'penginapan') {
      const h = lm.h || 14;
      const body = new THREE.Mesh(new THREE.BoxGeometry(lm.w || 16, h, lm.d || 13), lm.kind === 'apartemen' ? matGlass : matPlaster);
      body.position.y = h / 2; body.castShadow = true; g.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry((lm.w || 16) + 0.6, 0.5, (lm.d || 13) + 0.6), lm.kind === 'apartemen' ? matConcrete : matRoofTile);
      roof.position.y = h + 0.25; g.add(roof);
      addBoxSign(g, lm.name.toUpperCase(), lm.kind === 'apartemen' ? 'Hunian Vertikal' : 'Penginapan Pantai', '#0f172a', '#ffffff', '#38bdf8', 9.5, 1.5, 0, 4.6, (lm.d || 13) / 2 + 0.2);
      colliders.push({ minX: lm.x - (lm.w || 16) / 2, maxX: lm.x + (lm.w || 16) / 2, minZ: lm.z - (lm.d || 13) / 2, maxZ: lm.z + (lm.d || 13) / 2, maxY: h });
    } else if (lm.kind === 'terminal') {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(24, 0.28, 14), matConcrete);
      plat.position.y = 0.14; g.add(plat);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(24, 0.55, 12), matRoofZinc);
      roof.position.y = 5.4; roof.castShadow = true; g.add(roof);
      for (const px of [-9, -3, 3, 9]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.2, 8), matDark);
        col.position.set(px, 2.7, -3.5); g.add(col);
      }
      addBoxSign(g, 'TERMINAL ARUNIKA', 'Bus TransArunika · Angkot', '#0369a1', '#ffffff', '#facc15', 12, 1.7, 0, 6.2, 6.1);
    } else if (lm.kind === 'stasiun') {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(22, 0.65, 9), matConcrete);
      plat.position.y = 0.32; g.add(plat);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.45, 7), matRoofZinc);
      roof.position.y = 4.9; g.add(roof);
      addBoxSign(g, 'STASIUN ARUNIKA', 'Kereta Antar Kawasan', '#1e3a8a', '#ffffff', '#f97316', 11, 1.5, 0, 5.5, 3.6);
      // Rail track alongside station + animated commuter train
      const trackBed = new THREE.Mesh(new THREE.BoxGeometry(110, 0.25, 2.8), matConcrete);
      trackBed.position.set(0, 0.12, -5.2); g.add(trackBed);
      trainMesh = new THREE.Group();
      for (let c = -1; c <= 1; c++) {
        const car = new THREE.Mesh(new THREE.BoxGeometry(11, 2.7, 2.4), c === 0 ? matWhite : new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 }));
        car.position.set(c * 11.8, 1.65, -5.2);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.05, 0.55, 2.45), matWin);
        stripe.position.set(c * 11.8, 2.0, -5.2);
        trainMesh.add(car, stripe);
      }
      g.add(trainMesh);
    } else if (lm.kind === 'masjid') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(13, 5.2, 13), matWhite);
      base.position.y = 2.6; base.castShadow = true; g.add(base);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.3, metalness: 0.4 }));
      dome.position.y = 5.2; g.add(dome);
      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 13.5, 10), matWhite);
      minaret.position.set(7.4, 6.75, 5.6); g.add(minaret);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.2, 10), matTeal);
      cap.position.set(7.4, 14.5, 5.6); g.add(cap);
      addBoxSign(g, 'MASJID AL-IKHLAS', 'Desa Sukamaju', '#065f46', '#ffffff', '#facc15', 7, 1.2, 0, 5.3, 6.7);
      colliders.push({ minX: lm.x - 6.5, maxX: lm.x + 6.5, minZ: lm.z - 6.5, maxZ: lm.z + 6.5, maxY: 6 });
    } else if (lm.kind === 'pasar' || lm.kind === 'tpi') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.25, 12), matConcrete);
      pad.position.y = 0.12; g.add(pad);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(19, 0.4, 13), matRoofZinc);
      roof.position.y = 4.6; roof.castShadow = true; g.add(roof);
      for (const sx of [-7.5, 0, 7.5]) {
        const stall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 2.0), matWood);
        stall.position.set(sx, 0.65, 0); g.add(stall);
      }
      addBoxSign(g, lm.name.toUpperCase(), lm.kind === 'tpi' ? 'Ikan Segar Hasil Laut' : 'Hasil Tani & Sayur Lokal', lm.kind === 'tpi' ? '#0369a1' : '#166534', '#ffffff', '#facc15', 11, 1.5, 0, 5.3, 6.5);
    } else if (lm.kind === 'pelabuhan') {
      // Wooden pier extending into the eastern ocean
      const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.45, 7.2), matWood);
      deck.position.set(14, WATER_LEVEL + 1.3, 0); deck.receiveShadow = true; g.add(deck);
      for (let px = 2; px <= 26; px += 6) {
        for (const pz of [-3.0, 3.0]) {
          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 5.2, 8), matDark);
          piling.position.set(px, WATER_LEVEL - 0.9, pz); g.add(piling);
        }
      }
      addBoxSign(g, 'PELABUHAN BAHARI', 'Dermaga Nelayan & Perahu', '#0c4a6e', '#ffffff', '#38bdf8', 8.5, 1.4, 2, WATER_LEVEL + 4.4, 3.8);
    } else if (lm.kind === 'pabrik') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(26, 8.6, 16), matIndustrial);
      hall.position.y = 4.3; hall.castShadow = true; g.add(hall);
      for (const cx of [-8, 6]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 18, 12), matConcrete);
        stack.position.set(cx, 9, -5); g.add(stack);
        // Factory smoke puffs
        for (let s = 0; s < 3; s++) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + s * 0.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.42 }));
          puff.position.set(cx, 19 + s * 2.2, -5);
          puff.userData = { baseX: lm.x + cx, baseY: by + 18.8, baseZ: lm.z - 5, phase: s * 2.1 + cx };
          scene.add(puff);
          smokeParticles.push(puff);
        }
      }
      addBoxSign(g, 'PABRIK NUSANTARA PANGAN', 'Produksi & Distribusi', '#7c2d12', '#ffffff', '#f59e0b', 13, 1.8, 0, 7.6, 8.2);
      colliders.push({ minX: lm.x - 13, maxX: lm.x + 13, minZ: lm.z - 8, maxZ: lm.z + 8, maxY: 9 });
    } else if (lm.kind === 'warkop' || lm.kind === 'barber') {
      const hut = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.1, 5.4), lm.kind === 'warkop' ? matWood : matWhite);
      hut.position.y = 1.55; hut.castShadow = true; g.add(hut);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.8, 4), lm.kind === 'warkop' ? matRoofZinc : matRoofTile);
      roof.rotation.y = Math.PI / 4; roof.position.y = 3.9; g.add(roof);
      addBoxSign(g, lm.name.toUpperCase(), lm.kind === 'warkop' ? 'Kopi Tubruk · Indomie · WiFi' : 'Potong Rambut Rapi', lm.kind === 'warkop' ? '#78350f' : '#1e3a8a', '#ffffff', '#facc15', 6.4, 1.1, 0, 3.3, 2.85);
      colliders.push({ minX: lm.x - 3.6, maxX: lm.x + 3.6, minZ: lm.z - 2.7, maxZ: lm.z + 2.7, maxY: 4 });
    } else if (lm.kind === 'wisata') {
      // Wooden viewing gazebo in Pegunungan Lestari
      const deck = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 9), matWood);
      deck.position.y = 0.2; g.add(deck);
      for (const px of [-3.8, 3.8]) for (const pz of [-3.8, 3.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 8), matWood);
        post.position.set(px, 2.0, pz); g.add(post);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.4, 2.6, 4), matRoofTile);
      roof.rotation.y = Math.PI / 4; roof.position.y = 5.0; g.add(roof);
      addBoxSign(g, 'PUNCAK LESTARI', 'Wisata Alam & Kebun Teh', '#14532d', '#ffffff', '#facc15', 7, 1.2, 0, 3.5, 4.6);
    } else if (lm.kind === 'lapangan') {
      const pitch = new THREE.Mesh(new THREE.PlaneGeometry(26, 18), new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.9 }));
      pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.08; g.add(pitch);
      const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const midLine = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 17.4), lineMat);
      midLine.rotation.x = -Math.PI / 2; midLine.position.y = 0.1; g.add(midLine);
      for (const gx of [-12.5, 12.5]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 4.4), matWhite);
        bar.position.set(gx, 2.1, 0); g.add(bar);
        for (const gz of [-2.2, 2.2]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 0.18), matWhite);
          post.position.set(gx, 1.05, gz); g.add(post);
        }
      }
      footballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), matWhite);
      footballMesh.position.set(lm.x, by + 0.4, lm.z);
      footballMesh.castShadow = true;
      scene.add(footballMesh);
    } else if (lm.kind === 'pantai') {
      // Beach umbrellas & bamboo chairs
      for (const ox of [-5, 4]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), matWood);
        pole.position.set(ox, 1.25, 0); g.add(pole);
        const umb = new THREE.Mesh(new THREE.ConeGeometry(2.4, 0.85, 8), new THREE.MeshStandardMaterial({ color: ox < 0 ? 0xe11d48 : 0x0284c7, roughness: 0.7 }));
        umb.position.set(ox, 2.6, 0); g.add(umb);
      }
    }

    scene.add(g);
  }

  // ----------------------------------------------------------------
  // 5b. INDONESIAN STREET PROPS, GAPURA ARCHES, WARUNG TENDA & POS KAMLING
  // ----------------------------------------------------------------
  const addGapura = (x: number, z: number, ry: number, title: string, sub: string) => {
    const gy = getGroundHeight(x, z);
    const gg = new THREE.Group();
    gg.position.set(x, gy, z);
    gg.rotation.y = ry;
    for (const px of [-5.2, 5.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 5.4, 1.05), matBrick);
      pillar.position.set(px, 2.7, 0);
      pillar.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.0, 4), matRoofTile);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(px, 5.85, 0);
      gg.add(pillar, cap);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.9, 0.75), matRed);
    beam.position.set(0, 5.1, 0);
    gg.add(beam);
    addBoxSign(gg, title, sub, '#991b1b', '#ffffff', '#facc15', 7.4, 1.15, 0, 5.1, 0.42);
    addBoxSign(gg, title, sub, '#991b1b', '#ffffff', '#facc15', 7.4, 1.15, 0, 5.1, -0.42, Math.PI);
    scene.add(gg);
  };
  addGapura(-65, -48, Math.atan2(-62, -32), 'DESA SUKAMAJU', 'Gotong Royong · Kopdes Merah Putih');
  addGapura(84, 24, Math.atan2(40, 48), 'KOTA BAHARI', 'Pantai · Pelabuhan · Kuliner Laut');

  const safePropPos = (x: number, z: number): boolean => {
    if (getGroundHeight(x, z) < WATER_LEVEL + 0.35) return false;
    if (isOnRoad(x, z, 2.3)) return false;
    for (const lm of LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) < 7.5) return false;
    }
    return true;
  };

  const tarpBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.78 });
  const tarpOrange = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78 });
  const addWarungCart = (x: number, z: number, ry: number, title: string, orange: boolean) => {
    if (!safePropPos(x, z)) return;
    const gy = getGroundHeight(x, z);
    const wg = new THREE.Group();
    wg.position.set(x, gy, z);
    wg.rotation.y = ry;
    const cart = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 1.0), matWood);
    cart.position.set(0, 0.72, 0);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.6), orange ? tarpOrange : tarpBlue);
    canopy.position.set(0, 2.35, 0.2);
    for (const px of [-1.45, 1.45]) for (const pz of [-0.9, 1.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 6), matDark);
      pole.position.set(px, 1.18, pz);
      wg.add(pole);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.45), matWood);
    bench.position.set(0, 0.21, 1.05);
    addBoxSign(wg, title, 'Pecel · Bakso · Es Teh', orange ? '#c2410c' : '#0369a1', '#ffffff', '#facc15', 1.9, 0.52, 0, 1.55, 0.54);
    wg.add(cart, canopy, bench);
    scene.add(wg);
  };
  addWarungCart(-10.5, -20.5, 0.2, 'BAKSO ARUNIKA', true);
  addWarungCart(12, -14, -0.35, 'PECEL LELE MAS TONO', false);
  addWarungCart(-76, -80, 0.1, 'ANGKRINGAN DESA', true);
  addWarungCart(92, 54, -0.5, 'ES KELAPA BAHARI', false);

  const addPosKamling = (x: number, z: number, ry: number) => {
    if (!safePropPos(x, z)) return;
    const gy = getGroundHeight(x, z);
    const pg = new THREE.Group();
    pg.position.set(x, gy, z);
    pg.rotation.y = ry;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, 2.8), matWood);
    deck.position.y = 0.18;
    for (const px of [-1.2, 1.2]) for (const pz of [-1.2, 1.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.5, 6), matWood);
      post.position.set(px, 1.4, pz);
      pg.add(post);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.15, 4), matRoofTile);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.15;
    // Flagpole with Merah Putih
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.4, 6), poleMat);
    fp.position.set(1.55, 2.2, 1.2);
    const fRed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.03), matRed);
    fRed.position.set(2.02, 4.18, 1.2);
    const fWhite = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.03), matWhite);
    fWhite.position.set(2.02, 3.86, 1.2);
    pg.add(deck, roof, fp, fRed, fWhite);
    scene.add(pg);
  };
  addPosKamling(-14, -27, 0);
  addPosKamling(-68, -74, 0.4);

  // Roadside planters & benches along Kota Arunika sidewalks
  for (const [bx, bz, ry] of [[-7, -14, 0], [8, -10, Math.PI], [-8, 14, 0], [10, 12, Math.PI], [-26, -7, 0]]) {
    if (!safePropPos(bx, bz)) continue;
    const gy = getGroundHeight(bx, bz);
    const pot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.48, 0.95), matConcrete);
    pot.position.set(bx, gy + 0.24, bz);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x2f6828, roughness: 0.9 }));
    bush.position.set(bx, gy + 0.72, bz);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.44, 0.56), matWood);
    bench.position.set(bx + Math.cos(ry) * 1.5, gy + 0.22, bz + Math.sin(ry) * 1.5);
    bench.rotation.y = ry;
    scene.add(pot, bush, bench);
  }

  // ----------------------------------------------------------------
  // 6. SAWAH TERRACES (DESA SUKAMAJU) & TEA PLANTATION (PEGUNUNGAN)
  // ----------------------------------------------------------------
  const sawahMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.sawahMap, roughness: 0.32, metalness: 0.12 });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const sx = -142 + c * 18;
      const sz = -44 + r * 14;
      const sy = getGroundHeight(sx, sz) + 0.06;
      const field = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.18, 11.5), sawahMat);
      field.position.set(sx, sy, sz);
      field.receiveShadow = true;
      scene.add(field);
    }
  }

  // ----------------------------------------------------------------
  // 7. TROPICAL TREES (InstancedMesh-style composite palms, banyans & pines)
  // ----------------------------------------------------------------
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x523924, roughness: 0.94, envMapIntensity: 0.2 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x204d21, roughness: 0.95, metalness: 0, envMapIntensity: 0.18 });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x2f6828, roughness: 0.92, metalness: 0, envMapIntensity: 0.2 });
  const palmPositions: { x: number; z: number; s: number }[] = [];

  const treeCount = graphics === 'high' ? 140 : graphics === 'medium' ? 98 : 64;
  for (let i = 0; i < treeCount; i++) {
    const a = hash2D(i, 3.1) * Math.PI * 2;
    const rad = 36 + hash2D(i, 9.7) * 124;
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    const ty = getGroundHeight(tx, tz);
    if (ty < 0.22) continue;
    // Skip landmarks & roads
    let bad = false;
    for (const lm of LANDMARKS) {
      if (Math.hypot(tx - lm.x, tz - lm.z) < 16) { bad = true; break; }
    }
    if (bad) continue;
    for (const seg of ROAD_SEGMENTS) {
      const vx = seg.bx - seg.ax, vz = seg.bz - seg.az;
      const t = Math.max(0, Math.min(1, ((tx - seg.ax) * vx + (tz - seg.az) * vz) / (vx * vx + vz * vz)));
      if (Math.hypot(tx - (seg.ax + t * vx), tz - (seg.az + t * vz)) < seg.width * 0.68 + 2.4) { bad = true; break; }
    }
    if (bad) continue;

    const sc = 0.85 + hash2D(i, 17.3) * 0.55;
    const tree = new THREE.Group();
    tree.position.set(tx, ty, tz);

    if (tx > 68 || (tz < -30 && hash2D(i, 4.4) > 0.45)) {
      // Coconut palm
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.28 * sc, 6.8 * sc, 6), trunkMat);
      trunk.position.y = 3.4 * sc;
      trunk.rotation.z = (hash2D(i, 2.2) - 0.5) * 0.22;
      tree.add(trunk);
      const crown = new THREE.Group();
      crown.position.set(Math.sin(trunk.rotation.z) * -3.4 * sc, 6.6 * sc, 0);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55 * sc, 3.2 * sc, 4), leafBright);
        frond.rotation.z = Math.PI * 0.58;
        frond.rotation.y = (f / 5) * Math.PI * 2;
        frond.position.set(Math.cos(frond.rotation.y) * 1.15 * sc, -0.2, -Math.sin(frond.rotation.y) * 1.15 * sc);
        crown.add(frond);
      }
      tree.add(crown);
      palmPositions.push({ x: tx, z: tz, s: sc });
    } else if (ty > 2.2) {
      // Highland pine
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * sc, 0.34 * sc, 4.2 * sc, 6), trunkMat);
      trunk.position.y = 2.1 * sc;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.6 * sc, 4.8 * sc, 7), leafDark);
      c1.position.y = 4.6 * sc;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.9 * sc, 4.0 * sc, 7), leafBright);
      c2.position.y = 7.0 * sc;
      tree.add(trunk, c1, c2);
    } else {
      // Multi-cluster tropical banyan / shade tree
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.44 * sc, 3.8 * sc, 7), trunkMat);
      trunk.position.y = 1.9 * sc;
      const f1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.15 * sc, 1), leafDark);
      f1.position.set(0, 4.65 * sc, 0);
      f1.scale.set(1.22, 0.72, 1.15);
      const f2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55 * sc, 1), leafBright);
      f2.position.set(1.15 * sc, 5.05 * sc, 0.65 * sc);
      f2.scale.set(1.1, 0.78, 1.0);
      const f3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 * sc, 1), leafDark);
      f3.position.set(-1.1 * sc, 4.8 * sc, -0.55 * sc);
      f3.scale.set(1.05, 0.74, 1.05);
      tree.add(trunk, f1, f2, f3);
    }
    scene.add(tree);
    windTrees.push(tree);
  }

  // Instanced grass tufts strictly excluded from roads, Bundaran & building pads (matte, zero white specular glare)
  const grassCount = graphics === 'high' ? 680 : graphics === 'medium' ? 400 : 200;
  const gGeo = new THREE.ConeGeometry(0.11, 0.30, 3);
  gGeo.translate(0, 0.15, 0);
  const grassInst = new THREE.InstancedMesh(gGeo, new THREE.MeshStandardMaterial({ color: 0x3b6e2c, roughness: 1, metalness: 0, envMapIntensity: 0.12 }), grassCount);
  const dm = new THREE.Object3D();
  let placed = 0;
  for (let i = 0; i < grassCount * 4 && placed < grassCount; i++) {
    const a = hash2D(i * 1.7, 21.3) * Math.PI * 2;
    const rad = 14 + hash2D(i, 33.1) * 145;
    const gx = Math.cos(a) * rad;
    const gz = Math.sin(a) * rad;
    const gy = getGroundHeight(gx, gz);
    if (gy < 0.28 || gx > 98) continue;
    if (isOnRoad(gx, gz, 2.1)) continue;
    let insideLm = false;
    for (let j = 0; j < LANDMARKS.length; j++) {
      const lm = LANDMARKS[j];
      if (Math.abs(gx - lm.x) < (lm.w || 14) * 0.6 + 1.5 && Math.abs(gz - lm.z) < (lm.d || 12) * 0.6 + 1.5) {
        insideLm = true;
        break;
      }
    }
    if (insideLm) continue;
    dm.position.set(gx, gy, gz);
    dm.rotation.set(0, hash2D(i, 7.1) * Math.PI * 2, 0);
    const sc = 0.65 + hash2D(i, 5.5) * 0.85;
    dm.scale.set(sc, sc, sc);
    dm.updateMatrix();
    grassInst.setMatrixAt(placed++, dm.matrix);
  }
  grassInst.count = placed;
  grassInst.instanceMatrix.needsUpdate = true;
  grassInst.frustumCulled = false;
  scene.add(grassInst);

  // ----------------------------------------------------------------
  // 8. CLOUDS & GPS WAYPOINT MARKER
  // ----------------------------------------------------------------
  // Drifting wispy clouds are rendered seamlessly by the atmospheric sky dome shader in engine.ts
  const cloudsGroup = new THREE.Group();
  scene.add(cloudsGroup);

  const markerMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 2.6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92 })
  );
  markerMesh.rotation.x = Math.PI;
  markerMesh.visible = false;
  scene.add(markerMesh);

  const markerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.6, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  markerRing.rotation.x = -Math.PI / 2;
  markerRing.visible = false;
  scene.add(markerRing);

  return {
    waterMesh,
    waterUniforms,
    streetLampBulbs,
    streetLampLights,
    trafficLightHeads,
    windTrees,
    footballMesh,
    footballVel,
    trainMesh,
    colliders,
    interiors,
    asphaltMat,
    grassInst,
    markerMesh,
    markerRing,
    cloudsGroup,
    smokeParticles,
  };
}
