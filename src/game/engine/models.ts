import * as THREE from 'three';
import { ANIMAL_SPECS, TOOL_NAMES } from '../survivalData';
import { MaterialSet } from './textures';

const PI = Math.PI;

export const cyl = (a: number, b: number, h: number, s = 10) =>
  new THREE.CylinderGeometry(a, b, h, s);
export const cone = (r: number, h: number, s = 10) =>
  new THREE.ConeGeometry(r, h, s);
export const sm = (c: number, r = 0.82, m = 0) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

export function box(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  p.add(o);
  return o;
}

export function joint(p: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}

export interface HumanRig {
  g: THREE.Group;
  arms: Array<{ a: THREE.Group; e: THREE.Group; h: THREE.Group }>;
  legs: Array<{ a: THREE.Group; k: THREE.Group }>;
  backpackMesh: THREE.Group;
  armorMesh: THREE.Group;
  hatMesh: THREE.Group;
  hairMesh: THREE.Group;
  shadow: THREE.Mesh;
}

export function makeContactShadow(M: MaterialSet, radius = 0.6): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 18).rotateX(-PI / 2), M.contactShadow);
  m.position.y = 0.025;
  m.renderOrder = 1;
  return m;
}

// Upgraded articulated survivor / bandit character with tapered limbs, shoulders, neck, face texture, layered hair & gear
export function makeHuman(
  M: MaterialSet,
  opts: { isPlayer?: boolean; torso?: number; skin?: string; vest?: number; hat?: number; bandana?: boolean } = {},
): HumanRig {
  const g = new THREE.Group();
  const isPlayer = !!opts.isPlayer;
  const torsoM = isPlayer ? M.sootShirt : opts.torso ? sm(opts.torso, 0.88) : sm(0x5c6e3b, 0.88);
  const pantsM = isPlayer ? M.dustPants : sm(0x3f3528, 0.92);
  const skinM = opts.skin ? sm(new THREE.Color(opts.skin).getHex(), 0.7) : M.skin;

  const fc = document.createElement('canvas');
  fc.width = fc.height = 128;
  const f = fc.getContext('2d')!;
  f.fillStyle = opts.skin || '#c88d60';
  f.fillRect(0, 0, 128, 128);
  if (isPlayer) {
    f.fillStyle = 'rgba(58,47,38,0.28)';
    f.fillRect(14, 72, 30, 18);
    f.fillRect(80, 28, 26, 16);
  }
  // Eyebrows, eyes, beard shadow, nose, mouth
  f.fillStyle = '#24140c';
  f.fillRect(24, 42, 28, 6);
  f.fillRect(76, 42, 28, 6);
  f.fillStyle = '#f5f0e8';
  f.fillRect(30, 54, 16, 10);
  f.fillRect(82, 54, 16, 10);
  f.fillStyle = '#1c120d';
  f.fillRect(35, 55, 8, 9);
  f.fillRect(87, 55, 8, 9);
  f.fillStyle = '#24140c';
  f.fillRect(0, 0, 128, 18);
  if (opts.bandana) {
    f.fillStyle = '#b42222';
    f.fillRect(0, 16, 128, 18);
    f.fillRect(0, 74, 128, 54);
  } else {
    f.fillStyle = 'rgba(65,42,30,0.22)';
    f.fillRect(18, 86, 92, 42);
    f.fillStyle = '#8b4d3a';
    f.fillRect(46, 96, 36, 6);
    f.fillRect(58, 66, 12, 16);
  }
  const ft = new THREE.CanvasTexture(fc);
  ft.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.72 });

  const shadow = makeContactShadow(M, 0.56);
  g.add(shadow);

  // Pelvis / belt
  const hips = new THREE.Mesh(cyl(0.24, 0.22, 0.2, 10), pantsM);
  hips.position.y = 0.96;
  hips.scale.set(1.18, 1, 0.76);
  hips.castShadow = true;
  g.add(hips);
  const belt = new THREE.Mesh(cyl(0.25, 0.25, 0.06, 10), M.boot);
  belt.position.y = 1.03;
  belt.scale.set(1.19, 1, 0.78);
  g.add(belt);
  box(g, 0.08, 0.06, 0.04, sm(0xc9b168, 0.3, 0.8), 0, 1.03, 0.2);

  // Sculpted torso
  const torso = new THREE.Mesh(cyl(0.29, 0.23, 0.56, 12), torsoM);
  torso.position.y = 1.32;
  torso.scale.set(1.12, 1, 0.72);
  torso.castShadow = true;
  torso.receiveShadow = true;
  g.add(torso);

  // Shoulders cap
  const shL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), torsoM);
  shL.position.set(-0.34, 1.54, 0);
  shL.castShadow = true;
  const shR = shL.clone();
  shR.position.x = 0.34;
  g.add(shL, shR);

  // Tactical vest / armor upgrade
  const armorMesh = new THREE.Group();
  const vest = new THREE.Mesh(cyl(0.305, 0.265, 0.42, 10), opts.vest ? sm(opts.vest, 0.5, 0.3) : M.armor);
  vest.position.y = 1.34;
  vest.scale.set(1.14, 1, 0.78);
  vest.castShadow = true;
  armorMesh.add(vest);
  box(armorMesh, 0.46, 0.14, 0.09, sm(0x232820, 0.7, 0.2), 0, 1.34, 0.21);
  armorMesh.visible = !isPlayer;
  g.add(armorMesh);

  // Survival backpack upgrade
  const backpackMesh = new THREE.Group();
  box(backpackMesh, 0.4, 0.5, 0.22, M.pack, 0, 1.32, -0.25);
  box(backpackMesh, 0.34, 0.16, 0.1, sm(0x693818, 0.85), 0, 1.18, -0.37);
  const bedroll = new THREE.Mesh(cyl(0.08, 0.08, 0.38, 8).rotateZ(PI / 2), sm(0x526444, 0.92));
  bedroll.position.set(0, 1.62, -0.25);
  backpackMesh.add(bedroll);
  backpackMesh.visible = !isPlayer;
  g.add(backpackMesh);

  // Neck + rounded head
  const neck = new THREE.Mesh(cyl(0.075, 0.09, 0.14, 8), skinM);
  neck.position.y = 1.62;
  g.add(neck);
  box(g, 0.33, 0.35, 0.32, [skinM, skinM, skinM, skinM, faceMat, skinM], 0, 1.82);

  // Layered hair
  const hairMesh = new THREE.Group();
  box(hairMesh, 0.35, 0.12, 0.34, M.hair, 0, 1.99, 0);
  box(hairMesh, 0.35, 0.2, 0.1, M.hair, 0, 1.9, -0.14);
  [
    [0, 2.04, 0.04, 0.16, 0.07, 0.22, 0.2],
    [-0.12, 2.03, 0.07, 0.11, 0.08, 0.16, -0.28],
    [0.11, 2.02, 0.09, 0.13, 0.07, 0.15, 0.24],
  ].forEach(([x, y, z, w, h, d, r]) => {
    box(hairMesh, w, h, d, M.hair, x, y, z).rotation.z = r;
  });
  hairMesh.visible = isPlayer;
  g.add(hairMesh);

  // Jungle hat upgrade
  const hatMesh = new THREE.Group();
  const hatM = sm(opts.hat || 0xa08652, 0.88);
  const brim = new THREE.Mesh(cyl(0.36, 0.39, 0.045, 14), hatM);
  brim.position.y = 2.0;
  brim.castShadow = true;
  const crown = new THREE.Mesh(cyl(0.19, 0.22, 0.16, 12), hatM);
  crown.position.y = 2.09;
  crown.castShadow = true;
  const band = new THREE.Mesh(cyl(0.222, 0.225, 0.04, 12), sm(0x3a2a1c, 0.8));
  band.position.y = 2.035;
  hatMesh.add(brim, crown, band);
  hatMesh.visible = !isPlayer;
  g.add(hatMesh);

  // Tapered articulated arms
  const arms = [-1, 1].map((s) => {
    const a = joint(g, s * 0.36, 1.53, 0);
    const upper = new THREE.Mesh(cyl(0.075, 0.065, 0.32, 8), torsoM);
    upper.position.y = -0.16;
    upper.castShadow = true;
    a.add(upper);
    const e = joint(a, 0, -0.32, 0);
    const fore = new THREE.Mesh(cyl(0.06, 0.052, 0.3, 8), skinM);
    fore.position.y = -0.15;
    fore.castShadow = true;
    e.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), skinM);
    hand.position.y = -0.31;
    e.add(hand);
    return { a, e, h: joint(e, 0, -0.32, 0) };
  });

  // Tapered articulated legs + boots
  const legs = [-1, 1].map((s) => {
    const a = joint(g, s * 0.145, 0.92, 0);
    const thigh = new THREE.Mesh(cyl(0.1, 0.082, 0.44, 8), pantsM);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    a.add(thigh);
    const k = joint(a, 0, -0.44, 0);
    const shin = new THREE.Mesh(cyl(0.08, 0.068, 0.4, 8), pantsM);
    shin.position.y = -0.2;
    shin.castShadow = true;
    k.add(shin);
    box(k, 0.16, 0.12, 0.3, M.boot, 0, -0.42, 0.055);
    return { a, k };
  });

  return { g, arms, legs, backpackMesh, armorMesh, hatMesh, hairMesh, shadow };
}

export function buildToolModel(n: number, M: MaterialSet, flameMat: THREE.MeshBasicMaterial): THREE.Group {
  const g = new THREE.Group();
  if (n === 1) {
    box(g, 0.052, 0.8, 0.052, M.kayu, 0, 0.24);
    const hd = joint(g, 0, 0.56, 0);
    const w = box(hd, 0.068, 0.22, 0.33, M.batu, 0, 0, 0.13);
    const p = w.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) > 0) {
        p.setX(i, p.getX(i) * 0.08);
        p.setY(i, p.getY(i) * 1.45);
      }
    }
    w.geometry.computeVertexNormals();
    [-0.075, 0, 0.075].forEach((y) => box(hd, 0.095, 0.026, 0.095, sm(0xd8c28a), 0, y, 0));
    g.userData.hd = hd;
  }
  if (n === 2) {
    box(g, 0.044, 1.68, 0.044, M.kayu, 0, 0.38);
    const tip = new THREE.Mesh(cone(0.072, 0.3, 6), M.batu);
    tip.position.y = 1.34;
    g.add(tip);
    box(g, 0.085, 0.04, 0.085, sm(0xd2bc84), 0, 1.18, 0);
  }
  if (n === 3) {
    const rod = new THREE.Mesh(cyl(0.016, 0.032, 1.85, 6), M.bambu);
    rod.position.y = 0.72;
    g.add(rod);
  }
  if (n === 4) {
    box(g, 0.065, 0.62, 0.065, M.kayu, 0, 0.22);
    const wrap = new THREE.Mesh(cyl(0.08, 0.07, 0.16, 8), sm(0x3a2a1a));
    wrap.position.y = 0.5;
    g.add(wrap);
    const fl = new THREE.Mesh(cone(0.11, 0.32, 8), flameMat);
    fl.position.y = 0.68;
    g.add(fl);
  }
  if (n === 5) {
    box(g, 0.18, 0.12, 0.14, sm(0xb0622c), 0, 0.06);
  }
  if (n === 6) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.03, 6, 18, 2.4), M.kayu);
    arc.rotation.set(0, -PI / 2, -1.2);
    arc.position.set(0, 0.12, -0.28);
    g.add(arc);
    box(g, 0.008, 0.96, 0.008, sm(0xeeeeee), 0, 0.12, -0.1);
  }
  if (n === 7) {
    const grip = box(g, 0.058, 0.18, 0.08, M.kayu, 0, 0.02, -0.06);
    grip.rotation.x = 0.35;
    box(g, 0.065, 0.075, 0.22, sm(0x3a4044, 0.35, 0.85), 0, 0.14, 0.02);
    const drum = new THREE.Mesh(cyl(0.052, 0.052, 0.11, 10).rotateX(PI / 2), sm(0x2a2f33, 0.3, 0.88));
    drum.position.set(0, 0.14, 0.02);
    g.add(drum);
    const barrel = new THREE.Mesh(cyl(0.026, 0.028, 0.36, 10).rotateX(PI / 2), sm(0x525a5f, 0.25, 0.92));
    barrel.position.set(0, 0.16, 0.25);
    g.add(barrel);
    const muz = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe066 }),
    );
    muz.position.set(0, 0.16, 0.45);
    muz.visible = false;
    g.add(muz);
    g.userData.muz = muz;
  }
  return g;
}

export function createHeldTools(
  M: MaterialSet,
  heroRightHand: THREE.Group,
  fppGroup: THREE.Group,
  flameMat: THREE.MeshBasicMaterial,
): Array<[THREE.Group, THREE.Group]> {
  return TOOL_NAMES.map((_, n) => {
    const a = buildToolModel(n, M, flameMat);
    const b = buildToolModel(n, M, flameMat);
    a.rotation.x = PI / 2;
    if (n === 7) {
      b.position.set(-0.03, 0.05, -0.12);
    } else if (n === 1) {
      b.rotation.x = -0.45;
      b.position.set(0, 0.02, -0.08);
      if (b.userData.hd) b.userData.hd.rotation.y = PI;
    } else {
      b.rotation.x = -0.55;
      b.position.z = -0.06;
    }
    heroRightHand.add(a);
    fppGroup.add(b);
    return [a, b];
  });
}

// Swept airliner wing & engine pod builders
function makeSweptWingShape(span: number, rootC: number, tipC: number, sweepBack: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(span, -sweepBack);
  s.lineTo(span, -sweepBack - tipC);
  s.lineTo(0, -rootC);
  s.closePath();
  return s;
}

export function buildWingMesh(
  span: number,
  rootC: number,
  tipC: number,
  sweepBack: number,
  thickness: number,
  mat: THREE.Material,
  flipX: boolean,
): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(makeSweptWingShape(span, rootC, tipC, sweepBack), {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  geo.rotateX(-PI / 2);
  if (flipX) geo.scale(-1, 1, 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildEnginePod(matBody: THREE.Material, matDark: THREE.Material): THREE.Group {
  const pod = new THREE.Group();
  box(pod, 0.16, 0.46, 0.95, matDark, 0, 0.38, 0.12);
  const cowl = new THREE.Mesh(cyl(0.44, 0.4, 1.95, 16).rotateX(PI / 2), matBody);
  cowl.castShadow = true;
  pod.add(cowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 8, 18), matDark);
  rim.position.z = 0.96;
  pod.add(rim);
  const fan = new THREE.Mesh(cyl(0.36, 0.36, 0.12, 14).rotateX(PI / 2), matDark);
  fan.position.z = 0.86;
  pod.add(fan);
  const ex = new THREE.Mesh(cyl(0.28, 0.36, 0.52, 14).rotateX(PI / 2), matDark);
  ex.position.z = -1.12;
  pod.add(ex);
  return pod;
}

export function buildPlaneModel(M: MaterialSet): THREE.Group {
  const g = new THREE.Group();
  const bodyM = M.metal;
  const wingM = sm(0xdce3e6, 0.35, 0.52);
  const stripeM = sm(0xc02b24, 0.42, 0.25);
  const glassM = sm(0x143142, 0.1, 0.9);
  const darkM = sm(0x2d3337, 0.42, 0.78);

  const fus = new THREE.Mesh(cyl(0.96, 0.96, 9.2, 18).rotateX(PI / 2), bodyM);
  fus.castShadow = true;
  g.add(fus);
  const nose = new THREE.Mesh(cyl(0.24, 0.96, 2.8, 18).rotateX(PI / 2), bodyM);
  nose.position.z = 6.0;
  nose.castShadow = true;
  g.add(nose);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), darkM);
  tip.position.z = 7.42;
  g.add(tip);
  const cock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.64, 0.82, 0.95, 14, 1, false, -PI * 0.38, PI * 0.76).rotateX(PI / 2),
    glassM,
  );
  cock.position.set(0, 0.28, 5.15);
  g.add(cock);
  const tailCone = new THREE.Mesh(cyl(0.28, 0.96, 4.0, 18).rotateX(PI / 2), bodyM);
  tailCone.position.set(0, 0.22, -6.6);
  tailCone.castShadow = true;
  g.add(tailCone);
  box(g, 1.95, 0.2, 9.1, stripeM, 0, 0.04, 0);
  for (let z = -3.6; z <= 3.8; z += 0.95) {
    box(g, 1.96, 0.2, 0.34, glassM, 0, 0.32, z);
  }
  const wingR = buildWingMesh(7.6, 3.0, 1.0, 2.8, 0.16, wingM, true);
  wingR.position.set(-0.6, -0.22, 1.55);
  wingR.rotation.z = -0.045;
  const wingL = buildWingMesh(7.6, 3.0, 1.0, 2.8, 0.16, wingM, false);
  wingL.position.set(0.6, -0.22, 1.55);
  wingL.rotation.z = 0.045;
  g.add(wingR, wingL);
  box(g, 0.12, 1.05, 0.72, stripeM, -8.15, 0.58, -1.75).rotation.z = 0.22;
  box(g, 0.12, 1.05, 0.72, stripeM, 8.15, 0.58, -1.75).rotation.z = -0.22;

  const finS = new THREE.Shape();
  finS.moveTo(0, 0);
  finS.lineTo(2.4, 0);
  finS.lineTo(0.35, 3.25);
  finS.lineTo(-0.6, 3.25);
  finS.closePath();
  const finG = new THREE.ExtrudeGeometry(finS, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  finG.rotateY(PI / 2);
  finG.translate(-0.08, 0.55, -6.2);
  const fin = new THREE.Mesh(finG, stripeM);
  fin.castShadow = true;
  g.add(fin);

  const stabR = buildWingMesh(3.4, 1.3, 0.55, 1.2, 0.1, wingM, true);
  stabR.position.set(-0.25, 0.55, -6.9);
  const stabL = buildWingMesh(3.4, 1.3, 0.55, 1.2, 0.1, wingM, false);
  stabL.position.set(0.25, 0.55, -6.9);
  g.add(stabR, stabL);

  const engR = buildEnginePod(bodyM, darkM);
  engR.position.set(-3.1, -0.88, 0.35);
  const engL = buildEnginePod(bodyM, darkM);
  engL.position.set(3.1, -0.88, 0.35);
  g.add(engR, engL);

  const firePoint = new THREE.Object3D();
  firePoint.position.set(-3.1, -0.88, -1.05);
  const firePoint2 = new THREE.Object3D();
  firePoint2.position.set(-3.1, -0.88, 0.15);
  g.add(firePoint, firePoint2);
  g.userData.firePoint = firePoint;
  g.userData.firePoint2 = firePoint2;
  return g;
}

export interface BeastEntity {
  g: THREE.Group;
  legs: THREE.Group[];
  head: THREE.Group | null;
  segs: THREE.Group[] | null;
  tail: THREE.Group | null;
  k: string;
  hp: number;
  dir: number;
  t: number;
  sp: number;
  flee: number;
  angry: number;
  cd: number;
  hissCd: number;
  dead: number;
  step: number;
}

export function buildAnimalModel(k: string, M: MaterialSet): BeastEntity {
  const g = new THREE.Group();
  const spec = ANIMAL_SPECS[k];
  const m = sm(spec.c, 0.84);
  const ivory = sm(0xeee6cc, 0.55);
  const dark = sm(0x16221a, 0.85);
  const comb = sm(0xd01818, 0.6);
  const horn = sm(0x6a5030, 0.72);
  const stripe = sm(0xc4b53a, 0.75);

  const legs: THREE.Group[] = [];
  let head: THREE.Group | null = null;
  let segs: THREE.Group[] | null = null;
  let tail: THREE.Group | null = null;

  g.add(makeContactShadow(M, spec.r * 0.85));

  const addLeg = (x: number, y: number, z: number, l: number, w: number) => {
    const j = joint(g, x, y, z);
    const legMesh = new THREE.Mesh(cyl(w * 0.55, w * 0.42, l, 7), m);
    legMesh.position.y = -l / 2;
    legMesh.castShadow = true;
    j.add(legMesh);
    legs.push(j);
  };

  if (k === 'rusa') {
    const body = new THREE.Mesh(cyl(0.24, 0.25, 1.05, 10).rotateX(PI / 2), m);
    body.position.y = 0.98;
    body.castShadow = true;
    g.add(body);
    head = joint(g, 0, 1.08, 0.5);
    const nk = new THREE.Mesh(cyl(0.09, 0.12, 0.58, 8), m);
    nk.position.set(0, 0.24, 0.06);
    nk.rotation.x = 0.22;
    head.add(nk);
    box(head, 0.22, 0.22, 0.4, m, 0, 0.56, 0.19);
    box(head, 0.08, 0.07, 0.06, dark, 0, 0.52, 0.4);
    [-1, 1].forEach((a) => {
      box(head!, 0.035, 0.46, 0.035, horn, a * 0.1, 0.88, 0.1).rotation.z = -a * 0.2;
      box(head!, 0.2, 0.035, 0.035, horn, a * 0.2, 0.98, 0.1).rotation.z = a * 0.25;
      box(head!, 0.06, 0.12, 0.04, m, a * 0.15, 0.68, 0.08).rotation.z = -a * 0.6;
    });
    [-0.16, 0.16].forEach((x) => [0.42, -0.42].forEach((z) => addLeg(x, 0.82, z, 0.82, 0.1)));
  }
  if (k === 'babi') {
    const body = new THREE.Mesh(cyl(0.32, 0.34, 1.05, 10).rotateX(PI / 2), m);
    body.position.y = 0.68;
    body.scale.set(1.05, 0.94, 1);
    body.castShadow = true;
    g.add(body);
    head = joint(g, 0, 0.72, 0.52);
    box(head, 0.46, 0.42, 0.44, m, 0, 0, 0.18);
    box(head, 0.24, 0.17, 0.2, horn, 0, -0.08, 0.48);
    [-1, 1].forEach((a) => {
      box(head!, 0.04, 0.18, 0.04, ivory, a * 0.15, -0.06, 0.53).rotation.x = 0.35;
      box(head!, 0.1, 0.15, 0.05, m, a * 0.17, 0.26, 0.1);
    });
    [-0.22, 0.22].forEach((x) => [0.36, -0.36].forEach((z) => addLeg(x, 0.46, z, 0.46, 0.14)));
  }
  if (k === 'ayam') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), m);
    body.scale.set(0.85, 0.8, 1.15);
    body.position.y = 0.38;
    body.castShadow = true;
    g.add(body);
    box(g, 0.08, 0.32, 0.22, dark, 0, 0.54, -0.22).rotation.x = -0.35;
    head = joint(g, 0, 0.48, 0.16);
    box(head, 0.14, 0.17, 0.14, m, 0, 0.1);
    box(head, 0.04, 0.09, 0.12, comb, 0, 0.23);
    box(head, 0.06, 0.05, 0.1, ivory, 0, 0.09, 0.11);
    [-0.07, 0.07].forEach((x) => addLeg(x, 0.3, 0, 0.3, 0.045));
  }
  if (k === 'kelinci') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), m);
    body.scale.set(0.85, 0.72, 1.18);
    body.position.y = 0.22;
    body.castShadow = true;
    g.add(body);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), ivory);
    puff.position.set(0, 0.22, -0.23);
    g.add(puff);
    head = joint(g, 0, 0.28, 0.2);
    box(head, 0.2, 0.18, 0.22, m, 0, 0.04, 0.06);
    [-1, 1].forEach((s) => {
      box(head!, 0.055, 0.28, 0.045, m, s * 0.065, 0.24, -0.01).rotation.x = -0.22;
    });
    [-0.1, 0.1].forEach((x) => [0.12, -0.12].forEach((z) => addLeg(x, 0.16, z, 0.16, 0.065)));
  }
  if (k === 'biawak') {
    const body = new THREE.Mesh(cyl(0.14, 0.18, 1.02, 8).rotateX(PI / 2), m);
    body.position.y = 0.26;
    body.scale.set(1.25, 0.62, 1);
    body.castShadow = true;
    g.add(body);
    head = joint(g, 0, 0.26, 0.54);
    box(head, 0.25, 0.15, 0.38, m, 0, 0.02, 0.16);
    box(head, 0.09, 0.03, 0.24, comb, 0, -0.02, 0.32);
    tail = joint(g, 0, 0.24, -0.5);
    box(tail, 0.2, 0.13, 0.62, m, 0, -0.02, -0.3);
    box(tail, 0.11, 0.08, 0.56, m, 0, -0.05, -0.8);
    [-0.22, 0.22].forEach((x) =>
      [0.34, -0.34].forEach((z) => {
        const j = joint(g, x, 0.22, z);
        box(j, 0.2, 0.08, 0.09, m, x > 0 ? 0.08 : -0.08, -0.1, 0);
        legs.push(j);
      }),
    );
  }
  if (k === 'ular') {
    segs = [];
    for (let i = 0; i < 6; i++) {
      const sz = joint(g, 0, 0.08, -i * 0.22 + 0.45);
      const rad = 0.085 * (1 - i * 0.11);
      box(sz, rad * 2, rad * 1.4, 0.25, i % 2 ? stripe : m, 0, 0, 0);
      if (i === 0) {
        head = sz;
        box(sz, 0.16, 0.11, 0.22, m, 0, 0.02, 0.08);
        box(sz, 0.03, 0.02, 0.16, comb, 0, 0, 0.22);
      }
      segs.push(sz);
    }
  }
  if (k === 'kepiting') {
    const shell = new THREE.Mesh(cyl(0.22, 0.24, 0.13, 8), m);
    shell.position.y = 0.18;
    shell.scale.set(1.15, 1, 0.78);
    shell.castShadow = true;
    g.add(shell);
    [-1, 1].forEach((a) => {
      box(g, 0.04, 0.12, 0.04, dark, a * 0.09, 0.3, 0.14);
      box(g, 0.16, 0.11, 0.2, m, a * 0.32, 0.19, 0.22);
      [-0.1, 0, 0.1].forEach((z) => {
        const j = joint(g, a * 0.22, 0.18, z);
        box(j, 0.26, 0.04, 0.04, m, a * 0.13, -0.05);
        legs.push(j);
      });
    });
  }

  return {
    g,
    legs,
    head,
    segs,
    tail,
    k,
    hp: spec.hp,
    dir: 0,
    t: 0,
    sp: 0,
    flee: 0,
    angry: 0,
    cd: 0,
    hissCd: 0,
    dead: 0,
    step: 0,
  };
}
