import * as THREE from 'three';
import { ZoneId, cl, lerp, smoothstep } from '../terrainMath';

const R = (a = 1, b = 0) => b + Math.random() * (a - b);

const SKY_KEYS: Array<[number, number, number, number, number, number, number, number]> = [
  // [hour, skyHorizon, skyZenith, sunColor, sunI, hemiI, fogDensity, nightFlag]
  [0, 0x0a1220, 0x03060f, 0x7d98c8, 0.2, 0.16, 0.025, 1],
  [4.8, 0x151e34, 0x050a18, 0x8ca0c8, 0.26, 0.2, 0.023, 1],
  [6.0, 0xeba16c, 0x3b5882, 0xffb478, 1.15, 0.54, 0.017, 0],
  [7.8, 0xbbe0e5, 0x3e88cc, 0xfff0cc, 2.05, 0.86, 0.011, 0],
  [12.2, 0x9ed0eb, 0x2c78c8, 0xffffff, 2.35, 0.94, 0.0085, 0],
  [16.2, 0xe8bc80, 0x3d7fb8, 0xffc278, 1.92, 0.72, 0.011, 0],
  [18.1, 0xd9683f, 0x2d3258, 0xff7830, 1.2, 0.48, 0.016, 0],
  [19.5, 0x242a44, 0x090f20, 0x7f8fba, 0.36, 0.25, 0.023, 0.8],
  [21.0, 0x0a1220, 0x03060f, 0x7d98c8, 0.2, 0.16, 0.025, 1],
  [24, 0x0a1220, 0x03060f, 0x7d98c8, 0.2, 0.16, 0.025, 1],
];

export class SkyAtmosphere {
  public readonly group = new THREE.Group();
  private readonly domeMat: THREE.ShaderMaterial;
  private readonly sunDisc: THREE.Mesh;
  private readonly sunDiscMat: THREE.MeshBasicMaterial;
  private readonly moonDisc: THREE.Mesh;
  private readonly moonDiscMat: THREE.MeshBasicMaterial;
  private readonly starMat: THREE.PointsMaterial;
  private readonly cloudMat: THREE.MeshBasicMaterial;
  private readonly clouds: THREE.Group[] = [];
  private readonly rainPoints: THREE.Points;
  private readonly rainPos: Float32Array;
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.PointsMaterial;
  private readonly rainCount = 720;

  private readonly _skyH = new THREE.Color();
  private readonly _skyZ = new THREE.Color();
  private readonly _sunC = new THREE.Color();
  private readonly _cloudC = new THREE.Color();
  private readonly _stormH = new THREE.Color(0x4a565c);
  private readonly _stormZ = new THREE.Color(0x283137);
  private readonly _brightCloud = new THREE.Color(0xfcfdff);
  private readonly _duskCloud = new THREE.Color(0xffb485);
  private readonly _stormCloud = new THREE.Color(0x525d63);
  private readonly _expSkyH = new THREE.Color(0x90a292);
  private readonly _expSkyZ = new THREE.Color(0x54675c);

  private curFog = 0.011;
  private curSunI = 2.0;
  private curHemiI = 0.85;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    // Custom atmospheric gradient sky dome
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3e88cc) },
        horizonColor: { value: new THREE.Color(0xbbe0e5) },
        sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
        sunColor: { value: new THREE.Color(0xfff0cc) },
        sunGlow: { value: 0.45 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float sunGlow;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(vWorldPos.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.52));
          float sunDot = max(dot(normalize(vWorldPos), sunDir), 0.0);
          col += sunColor * (pow(sunDot, 10.0) * 0.28 + pow(sunDot, 96.0) * 0.7) * sunGlow;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(265, 24, 16), this.domeMat);
    dome.frustumCulled = false;
    this.group.add(dome);

    // Starfield
    const starN = 320;
    const starPos = new Float32Array(starN * 3);
    for (let i = 0; i < starN; i++) {
      const th = R(Math.PI * 2);
      const ph = R(Math.PI * 0.45, 0.04);
      const r = 235;
      starPos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      starPos[i * 3 + 1] = Math.cos(ph) * r;
      starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xfff6dd,
      size: 1.9,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, this.starMat);
    stars.frustumCulled = false;
    this.group.add(stars);

    // Sun & Moon discs
    this.sunDiscMat = new THREE.MeshBasicMaterial({
      color: 0xfff2bd,
      transparent: true,
      opacity: 0.9,
      fog: false,
      depthWrite: false,
    });
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(7.5, 14, 12), this.sunDiscMat);
    this.group.add(this.sunDisc);

    this.moonDiscMat = new THREE.MeshBasicMaterial({
      color: 0xddeaff,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(5.2, 14, 12), this.moonDiscMat);
    this.group.add(this.moonDisc);

    // Layered drifting clouds
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.52,
      fog: false,
      depthWrite: false,
    });
    const puffGeo = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 24; i++) {
      const cg = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let j = 0; j < puffs; j++) {
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        const s = R(15, 7);
        m.scale.set(s * R(2.1, 1.3), s * R(0.42, 0.25), s * R(1.6, 1.0));
        m.position.set((j - 1) * 11 + R(5, -5), R(2.5, -1.5), R(6, -6));
        cg.add(m);
      }
      cg.position.set(R(280, -140), R(84, 58), R(280, -140));
      cg.userData = { spd: R(2.4, 0.9) };
      this.group.add(cg);
      this.clouds.push(cg);
    }

    // Rain particle volume
    this.rainPos = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPos[i * 3] = R(22, -22);
      this.rainPos[i * 3 + 1] = R(16, 0);
      this.rainPos[i * 3 + 2] = R(22, -22);
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.PointsMaterial({
      color: 0xcce2f2,
      size: 0.085,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(this.rainGeo, this.rainMat);
    this.rainPoints.frustumCulled = false;
    this.rainPoints.visible = false;
    scene.add(this.rainPoints);
  }

  public update(
    dt: number,
    now: number,
    scene: THREE.Scene,
    sun: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    params: {
      px: number;
      py: number;
      pz: number;
      clock: number;
      zone: ZoneId;
      overcastAmt: number;
      rainAmt: number;
      windAmt: number;
      lightningAmt: number;
      quality: 'LOW' | 'MED' | 'HIGH';
    },
  ): void {
    this.group.position.set(params.px, 0, params.pz);
    for (const cg of this.clouds) {
      cg.position.x += cg.userData.spd * (0.65 + params.windAmt * 2.8) * dt;
      if (cg.position.x > 160) cg.position.x = -160;
    }

    // Rain volume follows player
    const activeRain = params.zone === 'base' && params.rainAmt > 0.02;
    this.rainPoints.visible = activeRain;
    if (activeRain) {
      this.rainPoints.position.set(params.px, params.py, params.pz);
      const cap = params.quality === 'LOW' ? 0.45 : params.quality === 'MED' ? 0.78 : 1;
      const drawCount = Math.floor(this.rainCount * cap * cl(params.rainAmt * 1.08, 0, 1));
      this.rainGeo.setDrawRange(0, drawCount);
      this.rainMat.opacity = cl(params.rainAmt * 0.76, 0, 0.76);
      this.rainMat.size = 0.065 + params.rainAmt * 0.04;
      const fallSpd = 12 + params.rainAmt * 12;
      const windDrift = (1.5 + params.windAmt * 7.5) * dt;
      for (let i = 0; i < drawCount * 3; i += 3) {
        this.rainPos[i] += windDrift;
        this.rainPos[i + 1] -= dt * fallSpd;
        if (this.rainPos[i + 1] < 0) {
          this.rainPos[i + 1] += 16;
          this.rainPos[i] = R(22, -22);
          this.rainPos[i + 2] = R(22, -22);
        }
        if (this.rainPos[i] > 22) this.rainPos[i] -= 44;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }

    const fog = scene.fog as THREE.FogExp2;
    if (params.zone === 'exp') {
      (scene.background as THREE.Color).lerp(this._expSkyH, Math.min(1, dt * 2));
      fog.color.copy(scene.background as THREE.Color);
      fog.density = 0.015;
      this.domeMat.uniforms.horizonColor.value.copy(this._expSkyH);
      this.domeMat.uniforms.topColor.value.copy(this._expSkyZ);
      this.domeMat.uniforms.sunGlow.value = 0.2;
      sun.color.setHex(0xeed4a8);
      sun.intensity = 1.65;
      hemi.intensity = 0.72;
      this.starMat.opacity = 0;
      this.sunDiscMat.opacity = 0.35;
      this.moonDiscMat.opacity = 0;
      this.cloudMat.opacity = 0.42;
      sun.position.set(params.px + 30, 38, params.pz + 22);
      sun.target.position.set(params.px, 0, params.pz);
      return;
    }

    let i = 0;
    while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] < params.clock) i++;
    const a = SKY_KEYS[i];
    const b = SKY_KEYS[i + 1];
    const k = cl((params.clock - a[0]) / (b[0] - a[0]), 0, 1);
    this._skyH.setHex(a[1]).lerp(new THREE.Color(b[1]), k);
    this._skyZ.setHex(a[2]).lerp(new THREE.Color(b[2]), k);
    this._sunC.setHex(a[3]).lerp(new THREE.Color(b[3]), k);
    let targetSunI = lerp(a[4], b[4], k);
    let targetHemiI = lerp(a[5], b[5], k);
    let targetFog = lerp(a[6], b[6], k);

    const dayFactor = smoothstep(5.2, 7.5, params.clock) * (1 - smoothstep(17.8, 20.0, params.clock));
    if (params.overcastAmt > 0.01) {
      this._skyH.lerp(this._stormH, params.overcastAmt * (dayFactor ? 0.8 : 0.48));
      this._skyZ.lerp(this._stormZ, params.overcastAmt * (dayFactor ? 0.82 : 0.5));
      targetSunI *= lerp(1, 0.24, params.overcastAmt);
      targetHemiI *= lerp(1, 0.6, params.overcastAmt);
      targetFog += params.overcastAmt * 0.0075 + params.rainAmt * 0.0095;
    }
    if (params.lightningAmt > 0.01) {
      this._skyH.lerp(new THREE.Color(0xcde2ff), params.lightningAmt * 0.55);
      targetSunI += params.lightningAmt * 1.6;
    }

    const smk = Math.min(1, dt * 2.4);
    (scene.background as THREE.Color).lerp(this._skyH, smk);
    fog.color.copy(scene.background as THREE.Color);
    this.curFog = lerp(this.curFog, targetFog, smk);
    fog.density = this.curFog;

    this.domeMat.uniforms.horizonColor.value.lerp(this._skyH, smk);
    this.domeMat.uniforms.topColor.value.lerp(this._skyZ, smk);
    this.domeMat.uniforms.sunColor.value.lerp(this._sunC, smk);
    this.domeMat.uniforms.sunGlow.value = lerp(0.85, 0.08, params.overcastAmt) * dayFactor;

    sun.color.lerp(this._sunC, smk);
    this.curSunI = lerp(this.curSunI, targetSunI, smk);
    sun.intensity = this.curSunI;
    this.curHemiI = lerp(this.curHemiI, targetHemiI, smk);
    hemi.intensity = this.curHemiI;

    const sunAng = ((params.clock - 5.8) / 12.6) * Math.PI;
    const sunOn = params.clock >= 5.4 && params.clock <= 18.8;
    const sx = Math.cos(sunAng) * 165;
    const sy = Math.sin(sunAng) * 155;
    const sz = -105;
    this.sunDisc.position.set(sx, Math.max(-25, sy), sz);
    this.sunDiscMat.color.copy(this._sunC);
    this.sunDiscMat.opacity = sunOn ? cl(Math.sin(sunAng) * 1.3, 0, 0.96) * (1 - params.overcastAmt * 0.9) : 0;
    this.domeMat.uniforms.sunDir.value.set(sx, Math.max(4, sy), sz).normalize();

    const moonAng = (((params.clock + 12) % 24) - 5.8) / 12.6 * Math.PI;
    this.moonDisc.position.set(Math.cos(moonAng) * 155, Math.max(-25, Math.sin(moonAng) * 145), -110);
    const nightAmt = 1 - dayFactor;
    this.moonDiscMat.opacity = cl(nightAmt * (1 - params.overcastAmt * 0.85), 0, 0.92);

    if (sunOn) {
      sun.position.set(params.px + Math.cos(sunAng) * 48, Math.max(14, Math.sin(sunAng) * 56), params.pz + 24);
    } else {
      sun.position.set(params.px + Math.cos(moonAng) * 38, Math.max(16, Math.sin(moonAng) * 46), params.pz - 22);
    }
    sun.target.position.set(params.px, 0, params.pz);

    this.starMat.opacity = cl(nightAmt * (1 - params.overcastAmt * 0.95) * (0.82 + Math.sin(now * 1.8) * 0.12), 0, 0.92);

    const sunsetAmt = cl(1 - Math.abs(params.clock - 18.0) / 1.4, 0, 1) + cl(1 - Math.abs(params.clock - 6.2) / 1.2, 0, 1);
    this._cloudC
      .copy(this._brightCloud)
      .lerp(this._duskCloud, cl(sunsetAmt, 0, 1) * 0.78)
      .lerp(this._stormCloud, params.overcastAmt)
      .multiplyScalar(lerp(0.28, 1, dayFactor));
    this.cloudMat.color.copy(this._cloudC);
    this.cloudMat.opacity = lerp(0.32, 0.84, params.overcastAmt);
  }
}
