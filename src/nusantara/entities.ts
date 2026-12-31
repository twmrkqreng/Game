import { getTHREE } from './threeGlobal';
import { OutfitId, OUTFITS, VehicleSpec, VehicleTypeId, VEHICLES } from './types';

export type RiderPose = 'motor' | 'car' | 'boat';

export interface CharacterRig {
  group: any;
  body: any;
  head: any;
  torso: any;
  armL: any;
  armR: any;
  forearmL: any;
  forearmR: any;
  legL: any;
  legR: any;
  shinL: any;
  shinR: any;
  hat: any;
  hair: any;
  carryProp: any;
  backpack: any;
  shadow: any;
  shirtMat: any;
  pantsMat: any;
  accentMat: any;
  hatMat: any;
  setOutfit: (id: OutfitId) => void;
  animate: (
    t: number,
    speed: number,
    sprinting: boolean,
    grounded: boolean,
    driving: boolean,
    sitting: boolean,
    carrying: boolean,
    riderPose?: RiderPose,
    steerInput?: number
  ) => void;
}

/** Smooth sculpted human figure with two-segment limbs, rounded torso, face texture & riding poses. */
export function createCharacter(shadowDisc: any, outfitId: OutfitId = 'kasual', isPlayer = false, faceTex?: any): CharacterRig {
  const THREE = getTHREE();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9936a, roughness: 0.62, metalness: 0.02 });
  const faceMat = faceTex
    ? new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58, metalness: 0.02 })
    : skinMat;
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.82, metalness: 0.08 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.72, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.85, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.74, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.02 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5, metalness: 0.12 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55, metalness: 0.2 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.18, metalness: 0.22 });

  // Soft grounded contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({ map: shadowDisc, transparent: true, opacity: 0.52, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Two-segment articulated leg (hip -> thigh -> knee -> shin -> sculpted sneaker)
  const makeLeg = (x: number) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.9, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.072, 0.43, 12), pantsMat);
    thigh.position.y = -0.215;
    thigh.castShadow = isPlayer;
    hip.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), pantsMat);
    knee.position.y = -0.42;
    hip.add(knee);

    const shinPiv = new THREE.Group();
    shinPiv.position.set(0, -0.42, 0);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.4, 12), pantsMat);
    calf.position.y = -0.2;
    calf.castShadow = isPlayer;
    shinPiv.add(calf);

    const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 6), skinMat);
    ankle.position.y = -0.4;
    shinPiv.add(ankle);

    // Sculpted sneaker (upper + toe cap + sole)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.45, 0.045);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.24), soleMat);
    sole.position.y = -0.02;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.065, 0.19), shoeMat);
    upper.position.set(0, 0.02, -0.015);
    upper.castShadow = isPlayer;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.053, 10, 8), shoeMat);
    toe.scale.set(1, 0.68, 1.35);
    toe.position.set(0, 0.016, 0.075);
    shoeGroup.add(sole, upper, toe);
    shinPiv.add(shoeGroup);

    hip.add(shinPiv);
    return { hip, shinPiv };
  };
  const lLeg = makeLeg(-0.11);
  const rLeg = makeLeg(0.11);
  const legL = lLeg.hip;
  const legR = rLeg.hip;
  const shinL = lLeg.shinPiv;
  const shinR = rLeg.shinPiv;
  body.add(legL, legR);

  // Pelvis / hips
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.17, 0.18, 14), pantsMat);
  pelvis.scale.set(1.08, 1, 0.72);
  pelvis.position.set(0, 0.94, 0);
  pelvis.castShadow = isPlayer;
  body.add(pelvis);

  // Sculpted torso (waist -> chest -> shoulders -> belt -> collar)
  const torso = new THREE.Group();
  torso.position.set(0, 1.0, 0);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.165, 0.24, 14), shirtMat);
  waist.scale.set(1.06, 1, 0.72);
  waist.position.y = 0.12;
  waist.castShadow = isPlayer;
  torso.add(waist);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.19, 0.34, 16), shirtMat);
  chest.scale.set(1.1, 1, 0.72);
  chest.position.y = 0.38;
  chest.castShadow = isPlayer;
  torso.add(chest);

  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), shirtMat);
  shoulderCap.scale.set(1.06, 0.40, 0.65);
  shoulderCap.position.y = 0.50;
  torso.add(shoulderCap);

  // Jacket accent chest stripe + collar + belt
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.21, 0.09, 16), accentMat);
  stripe.scale.set(1.11, 1, 0.735);
  stripe.position.y = 0.37;
  torso.add(stripe);

  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.5, 0.02), buckleMat);
  zipper.position.set(0, 0.28, 0.155);
  torso.add(zipper);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.075, 12), shirtMat);
  collar.position.y = 0.57;
  torso.add(collar);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.178, 0.055, 14), beltMat);
  belt.scale.set(1.07, 1, 0.74);
  belt.position.y = 0.02;
  torso.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.046, 0.025), buckleMat);
  buckle.position.set(0, 0.02, 0.132);
  torso.add(buckle);

  // Delivery/travel backpack (sleek rounded profile)
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.31, -0.18);
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.13), new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: 0.72 }));
  const packTop = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.28, 10), new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: 0.72 }));
  packTop.rotation.z = Math.PI / 2;
  packTop.position.y = 0.18;
  const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.02), accentMat);
  packStripe.position.set(0, -0.04, -0.068);
  backpack.add(packBody, packTop, packStripe);
  backpack.visible = isPlayer;
  torso.add(backpack);
  body.add(torso);

  // Two-segment articulated arms (shoulder -> upper arm -> elbow -> forearm -> hand + fingers)
  const makeArm = (x: number) => {
    const sh = new THREE.Group();
    sh.position.set(x, 1.46, 0);

    const shBall = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), shirtMat);
    sh.add(shBall);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.27, 10), shirtMat);
    upper.position.y = -0.135;
    upper.castShadow = isPlayer;
    sh.add(upper);

    // Sleeve cuff ring for tailored shirt-to-forearm transition
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.061, 0.036, 10), accentMat);
    cuff.position.y = -0.255;
    sh.add(cuff);

    const elbowPiv = new THREE.Group();
    elbowPiv.position.set(0, -0.27, 0);
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), skinMat);
    elbowPiv.add(elbowBall);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.037, 0.24, 10), skinMat);
    forearm.position.y = -0.12;
    forearm.castShadow = isPlayer;
    elbowPiv.add(forearm);

    if (x < 0) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.025, 10), beltMat);
      watch.position.y = -0.21;
      elbowPiv.add(watch);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), skinMat);
    hand.scale.set(0.8, 1.15, 0.94);
    hand.position.y = -0.255;
    elbowPiv.add(hand);

    sh.add(elbowPiv);
    return { sh, elbowPiv };
  };
  const lArm = makeArm(-0.232);
  const rArm = makeArm(0.232);
  const armL = lArm.sh;
  const armR = rArm.sh;
  const forearmL = lArm.elbowPiv;
  const forearmR = rArm.elbowPiv;
  body.add(armL, armR);

  // Neck + Sculpted Head + Face + Ears + Nose + Layered Hair + Helmet/Visor
  const head = new THREE.Group();
  head.position.set(0, 1.59, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 10), skinMat);
  neck.position.y = 0.03;
  head.add(neck);

  // Rounded cranium/jaw
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), skinMat);
  skull.scale.set(0.92, 1.1, 0.98);
  skull.position.y = 0.165;
  skull.castShadow = isPlayer;
  head.add(skull);

  // Front face patch carrying crisp faceTex (brows, irises, lips)
  const facePlane = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 16, 12, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.24, Math.PI * 0.56),
    faceMat
  );
  facePlane.rotation.y = Math.PI / 2;
  facePlane.scale.set(0.93, 1.09, 0.99);
  facePlane.position.set(0, 0.165, 0);
  head.add(facePlane);

  // Sculpted nose & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.052, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.155, 0.135);
  head.add(nose);
  for (const sx of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), skinMat);
    ear.scale.set(0.45, 0.95, 0.72);
    ear.position.set(sx, 0.162, -0.008);
    head.add(ear);
  }

  // Natural layered hair cap (hidden when wearing helmet)
  const hair = new THREE.Group();
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
  hairTop.scale.set(0.94, 1.05, 1.03);
  hairTop.position.set(0, 0.18, -0.01);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.126, 12, 10), hairMat);
  hairBack.scale.set(0.92, 0.85, 0.72);
  hairBack.position.set(0, 0.155, -0.055);
  hair.add(hairTop, hairBack);
  head.add(hair);

  // Glossy full/half-face Indonesian motorcycle helmet + dark tinted visor
  const hat = new THREE.Group();
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.168, 20, 14), hatMat);
  helmet.position.set(0, 0.19, -0.005);
  helmet.scale.set(0.98, 0.96, 1.08);
  helmet.castShadow = isPlayer;
  hat.add(helmet);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.03, 18), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 }));
  brim.scale.set(0.97, 1, 1.06);
  brim.position.set(0, 0.135, -0.005);
  hat.add(brim);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.162, 16, 8, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.36, Math.PI * 0.24),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.82, transparent: true, opacity: 0.78 })
  );
  visor.rotation.y = Math.PI / 2;
  visor.position.set(0, 0.19, 0.025);
  hat.add(visor);
  head.add(hat);
  body.add(head);

  // Carry box prop
  const carryProp = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.3, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xc28a4f, roughness: 0.82 })
  );
  carryProp.position.set(0, 1.18, 0.36);
  carryProp.visible = false;
  carryProp.castShadow = isPlayer;
  body.add(carryProp);

  let outfitHasHat = false;
  const setOutfit = (id: OutfitId) => {
    const def = OUTFITS.find((o) => o.id === id) || OUTFITS[0];
    shirtMat.color.setHex(def.shirt);
    pantsMat.color.setHex(def.pants);
    accentMat.color.setHex(def.accent);
    if (def.hat !== undefined) {
      outfitHasHat = true;
      hat.visible = true;
      hair.visible = false;
      hatMat.color.setHex(def.hat);
    } else {
      outfitHasHat = false;
      hat.visible = false;
      hair.visible = true;
    }
  };
  setOutfit(outfitId);

  const animate = (
    t: number,
    speed: number,
    sprinting: boolean,
    grounded: boolean,
    driving: boolean,
    sitting: boolean,
    carrying: boolean,
    riderPose: RiderPose = 'motor',
    steerInput = 0
  ) => {
    carryProp.visible = carrying && !driving;
    shadow.visible = !driving;

    if (driving) {
      if (riderPose === 'motor') {
        // Authentic motorcycle riding posture: seated upright-forward, hands firmly on handlebars, knees angled out around fairing, feet on pegs
        body.position.set(0, -0.02, 0);
        torso.rotation.set(0.24, 0, -steerInput * 0.06);
        head.rotation.set(-0.14, steerInput * 0.14, 0);
        legL.rotation.set(-1.18, 0.18, 0.18);
        legR.rotation.set(-1.18, -0.18, -0.18);
        shinL.rotation.x = 1.25;
        shinR.rotation.x = 1.25;
        armL.rotation.set(-1.12, 0.08 + steerInput * 0.14, 0.06);
        armR.rotation.set(-1.12, -0.08 + steerInput * 0.14, -0.06);
        forearmL.rotation.x = -0.35;
        forearmR.rotation.x = -0.35;
        hat.visible = true;
        hair.visible = false;
        return;
      }
      if (riderPose === 'boat') {
        body.position.set(0, -0.22, 0);
        torso.rotation.set(0.06, 0, 0);
        head.rotation.set(0, steerInput * 0.15, 0);
        legL.rotation.set(-1.35, 0.1, 0.06);
        legR.rotation.set(-1.35, -0.1, -0.06);
        shinL.rotation.x = 1.1;
        shinR.rotation.x = 1.1;
        armL.rotation.set(-0.65, 0.1, 0.18);
        armR.rotation.set(-0.85, -0.12, -0.15);
        forearmL.rotation.x = -0.4;
        forearmR.rotation.x = -0.35;
        hat.visible = outfitHasHat;
        hair.visible = !outfitHasHat;
        return;
      }
      // Car / Truck / Bus / Angkot seated driver holding steering wheel
      body.position.set(0, -0.32, 0);
      torso.rotation.set(0.05, 0, 0);
      head.rotation.set(0, steerInput * 0.18, 0);
      legL.rotation.set(-1.42, 0.08, 0.05);
      legR.rotation.set(-1.42, -0.08, -0.05);
      shinL.rotation.x = 1.25;
      shinR.rotation.x = 1.25;
      armL.rotation.set(-0.98, -0.08, 0.12);
      armR.rotation.set(-0.98, 0.08, -0.12);
      forearmL.rotation.x = -0.36;
      forearmR.rotation.x = -0.36;
      hat.visible = false; // No bulky helmet inside a car cabin
      hair.visible = true;
      return;
    }

    // Normal on-foot / sitting
    hat.visible = outfitHasHat;
    hair.visible = !outfitHasHat;
    if (sitting) {
      body.position.set(0, -0.34, 0);
      torso.rotation.set(0, 0, 0);
      head.rotation.set(0, Math.sin(t * 0.7) * 0.05, 0);
      legL.rotation.set(-1.45, 0, 0.04);
      legR.rotation.set(-1.45, 0, -0.04);
      shinL.rotation.x = 1.38;
      shinR.rotation.x = 1.38;
      armL.rotation.set(-0.25, 0, 0.08);
      armR.rotation.set(-0.25, 0, -0.08);
      forearmL.rotation.x = -0.35;
      forearmR.rotation.x = -0.35;
      return;
    }

    const moveAmt = Math.min(1, speed / 5.2);
    const freq = sprinting ? 12.5 : 8.2;
    const phase = t * freq;
    const swing = Math.sin(phase) * (sprinting ? 0.82 : 0.52) * moveAmt;
    const breath = Math.sin(t * 2.1) * 0.012 * (1 - moveAmt);

    body.position.set(0, Math.abs(Math.sin(phase)) * 0.045 * moveAmt + breath, 0);
    torso.rotation.set(moveAmt * (sprinting ? 0.16 : 0.05), Math.sin(phase) * 0.06 * moveAmt, 0);
    head.rotation.set(0, Math.sin(t * 0.9) * 0.04 * (1 - moveAmt), 0);

    if (grounded) {
      legL.rotation.set(swing, 0, 0);
      legR.rotation.set(-swing, 0, 0);
      shinL.rotation.x = Math.max(0, Math.sin(phase - 0.65)) * (sprinting ? 1.05 : 0.55) * moveAmt;
      shinR.rotation.x = Math.max(0, Math.sin(phase + Math.PI - 0.65)) * (sprinting ? 1.05 : 0.55) * moveAmt;
    } else {
      legL.rotation.set(-0.32, 0, 0);
      legR.rotation.set(0.24, 0, 0);
      shinL.rotation.x = 0.45;
      shinR.rotation.x = 0.32;
    }

    if (carrying) {
      armL.rotation.set(-0.95, 0.18, 0.08);
      armR.rotation.set(-0.95, -0.18, -0.08);
      forearmL.rotation.x = -0.58;
      forearmR.rotation.x = -0.58;
    } else {
      armL.rotation.set(grounded ? -swing * 0.82 : -0.6, 0, 0.06);
      armR.rotation.set(grounded ? swing * 0.82 : -0.6, 0, -0.06);
      forearmL.rotation.x = grounded ? -0.12 - Math.max(0, -swing) * 0.65 : -0.45;
      forearmR.rotation.x = grounded ? -0.12 - Math.max(0, swing) * 0.65 : -0.45;
    }
  };

  return {
    group, body, head, torso, armL, armR, forearmL, forearmR, legL, legR, shinL, shinR,
    hat, hair, carryProp, backpack, shadow, shirtMat, pantsMat, accentMat, hatMat, setOutfit, animate,
  };
}

export interface VehicleRig {
  group: any;
  bodyGroup: any;
  spec: VehicleSpec;
  wheels: any[];
  steerPivots: any[];
  handlebarPivot: any | null;
  seatOffset: { x: number; y: number; z: number };
  riderPose: RiderPose;
  headLightMat: any;
  tailLightMat: any;
  spotLight: any;
  setLights: (on: boolean) => void;
}

export function createVehicleMesh(type: VehicleTypeId, shadowDisc: any, isTraffic = false, plateTex?: any, speedoTex?: any): VehicleRig {
  const THREE = getTHREE();
  const spec = VEHICLES[type];
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const wheels: any[] = [];
  const steerPivots: any[] = [];
  let handlebarPivot: any = null;
  let seatOffset = { x: 0, y: 0.45, z: -0.18 };
  let riderPose: RiderPose = 'car';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: type === 'perahu' ? 0.58 : 0.22,
    metalness: type === 'perahu' ? 0.08 : 0.62,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.3,
    metalness: 0.36,
  });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.68, metalness: 0.2 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x242830, roughness: 0.85, metalness: 0.05 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1f2228, roughness: 0.8, metalness: 0.04 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.2, metalness: 0.88 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.45 });
  const mirrorGlassMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.05, metalness: 0.95 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2f536e,
    roughness: 0.06,
    metalness: 0.65,
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
  });
  const headLightMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.14, metalness: 0.2 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x330000, emissiveIntensity: 0.45, roughness: 0.2 });
  const plateMat = plateTex
    ? new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.2 })
    : darkTrim;

  // Soft contact shadow directly under root (stays flat on road during lean/suspension)
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.45, spec.length * 1.24),
    new THREE.MeshBasicMaterial({ map: shadowDisc, transparent: true, opacity: 0.56, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  group.add(sh);

  const addWheel = (x: number, y: number, z: number, r = 0.36, w = 0.24, steerable = false) => {
    const steer = new THREE.Group();
    steer.position.set(x, y, z);
    const spin = new THREE.Group();

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = !isTraffic;
    spin.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.018, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);

    // Brake disc & stationary red caliper
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.46, r * 0.46, w * 0.4, 14), rimMat);
    disc.rotation.z = Math.PI / 2;
    spin.add(disc);
    if (!isTraffic) {
      const cal = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, r * 0.22, r * 0.22), caliperMat);
      cal.position.set(x >= 0 ? w * 0.14 : -w * 0.14, r * 0.28, -r * 0.22);
      steer.add(cal);
    }

    // 5-spoke detail on wheels
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.028, r * 0.14, r * 1.12), darkTrim);
      sp.rotation.x = (s / 5) * Math.PI;
      spin.add(sp);
    }

    steer.add(spin);
    bodyGroup.add(steer);
    wheels.push(spin);
    if (steerable) steerPivots.push(steer);
  };

  if (spec.category === 'motor') {
    riderPose = 'motor';
    const wr = type === 'sport' ? 0.32 : 0.28;
    const fz = spec.length * 0.36;
    const rz = -spec.length * 0.36;
    addWheel(0, wr, fz, wr, 0.13, true);
    addWheel(0, wr, rz, wr, 0.15, false);

    // Floorboard / underbone frame
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, spec.length * 0.56), darkTrim);
    floor.position.set(0, 0.32, 0.02);
    floor.castShadow = !isTraffic;
    bodyGroup.add(floor);

    // Curved front leg shield / sport fairing
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.58, 10), bodyMat);
    cowl.scale.set(1.05, 1, 0.9);
    cowl.position.set(0, 0.64, spec.length * 0.22);
    cowl.rotation.x = -0.22;
    cowl.castShadow = !isTraffic;
    bodyGroup.add(cowl);

    // Sculpted side body panels tapering to tail
    const sideBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.78, 10), bodyMat);
    sideBody.rotation.x = Math.PI / 2 - 0.14;
    sideBody.scale.set(1.12, 1, 0.85);
    sideBody.position.set(0, 0.6, -0.28);
    sideBody.castShadow = !isTraffic;
    bodyGroup.add(sideBody);

    // Padded contoured seat (Raka sits right here!)
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.74), seatMat);
    seat.position.set(0, 0.72, -0.2);
    const seatBack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10), seatMat);
    seatBack.scale.set(1, 1, 0.65);
    seatBack.position.set(0, 0.72, -0.56);
    bodyGroup.add(seat, seatBack);

    // Exact driver seat anchor on motorcycle so Raka sits solidly on the seat with hands gripping handlebar!
    seatOffset = { x: 0, y: -0.06, z: -0.1 };

    // Front fender
    const fender = new THREE.Mesh(new THREE.CylinderGeometry(wr + 0.04, wr + 0.04, 0.16, 12, 1, true, 0, Math.PI), bodyMat);
    fender.rotation.z = Math.PI / 2;
    fender.rotation.y = Math.PI / 2;
    fender.position.set(0, wr, fz);
    bodyGroup.add(fender);

    // Steerable front fork + handlebar + mirrors + headlamp + speedometer
    handlebarPivot = new THREE.Group();
    handlebarPivot.position.set(0, 1.04, fz - 0.26);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 10), rimMat);
    bar.rotation.z = Math.PI / 2;
    handlebarPivot.add(bar);
    for (const sx of [-0.36, 0.36]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 10), tireMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.x = sx;
      handlebarPivot.add(grip);
      // Brake levers
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.025), rimMat);
      lever.position.set(sx * 0.82, -0.015, 0.055);
      handlebarPivot.add(lever);
      // Mirror stalks + reflective lens
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), rimMat);
      stalk.position.set(sx * 0.72, 0.1, 0.02);
      stalk.rotation.z = sx > 0 ? -0.35 : 0.35;
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.058, 0.022), darkTrim);
      mir.position.set(sx * 0.85, 0.18, 0.02);
      const mirGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.084, 0.044), mirrorGlassMat);
      mirGlass.rotation.y = Math.PI;
      mirGlass.position.set(sx * 0.85, 0.18, 0.007);
      handlebarPivot.add(stalk, mir, mirGlass);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.12), darkTrim);
    dash.position.set(0, 0.02, 0.08);
    handlebarPivot.add(dash);
    if (speedoTex) {
      const dialMat = new THREE.MeshStandardMaterial({
        map: speedoTex,
        emissiveMap: speedoTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.72,
        roughness: 0.2,
      });
      const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.11), dialMat);
      dial.position.set(0, 0.082, 0.045);
      dial.rotation.order = 'YXZ';
      dial.rotation.y = Math.PI;
      dial.rotation.x = -Math.PI * 0.28;
      handlebarPivot.add(dial);
    }

    for (const sx of [-0.09, 0.09]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.68, 8), rimMat);
      fork.position.set(sx, -0.34, 0.07);
      fork.rotation.x = 0.24;
      handlebarPivot.add(fork);
    }
    if (type === 'sport') {
      const scr = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.05), glassMat);
      scr.position.set(0, 0.12, 0.22);
      scr.rotation.x = -0.55;
      handlebarPivot.add(scr);
    }
    bodyGroup.add(handlebarPivot);

    // Rear swingarm, shock spring & rider footrest pegs
    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.48), darkTrim);
    swingarm.position.set(0, wr + 0.02, rz * 0.62);
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8), caliperMat);
    shock.position.set(-0.14, wr + 0.2, rz * 0.72);
    shock.rotation.x = 0.32;
    bodyGroup.add(swingarm, shock);
    for (const sx of [-0.25, 0.25]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), darkTrim);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(sx, 0.34, -0.05);
      bodyGroup.add(peg);
    }

    // Ojol delivery rear box & stripe on matic
    if (type === 'matic') {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.34), darkTrim);
      rack.position.set(0, 0.75, -0.82);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.36), accentMat);
      box.position.set(0, 0.96, -0.84);
      const boxBand = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.08, 0.37), bodyMat);
      boxBand.position.set(0, 0.96, -0.84);
      bodyGroup.add(rack, box, boxBand);
    }

    // Headlight, taillight, exhaust & rear license plate
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.07), headLightMat);
    hl.position.set(0, 0.78, fz + 0.05);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.06), tailLightMat);
    tl.position.set(0, 0.68, rz - 0.06);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.02), plateMat);
    plate.position.set(0, 0.5, rz - 0.16);
    plate.rotation.x = 0.2;
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.7, 10), rimMat);
    exh.rotation.x = Math.PI / 2 - 0.18;
    exh.position.set(0.24, 0.36, -0.45);
    bodyGroup.add(hl, tl, plate, exh);
  } else if (spec.category === 'laut') {
    riderPose = 'boat';
    seatOffset = { x: 0, y: 0.18, z: -0.6 };

    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, spec.length * 0.84), bodyMat);
    hull.position.set(0, 0.24, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.66, 1.45, 4), bodyMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.3, spec.length * 0.52);
    bodyGroup.add(bow);
    const stern = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.7, 4), bodyMat);
    stern.rotation.x = -Math.PI / 2;
    stern.rotation.y = Math.PI / 4;
    stern.position.set(0, 0.3, -spec.length * 0.45);
    bodyGroup.add(stern);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, spec.length * 0.72), accentMat);
    deck.position.set(0, 0.56, -0.15);
    bodyGroup.add(deck);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 2.2), new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.72 }));
    canopy.position.set(0, 1.72, -0.35);
    bodyGroup.add(canopy);
    for (const sx of [-0.5, 0.5]) {
      for (const sz of [-1.2, 0.55]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.18, 6), darkTrim);
        p.position.set(sx, 1.14, sz);
        bodyGroup.add(p);
      }
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.42), seatMat);
    bench.position.set(0, 0.7, -0.6);
    bodyGroup.add(bench);
    // Outriggers (cadik)
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.08, 0.1), darkTrim);
    cross1.position.set(0, 0.48, 0.9);
    const cross2 = cross1.clone(); cross2.position.z = -1.1;
    const floatL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 10), accentMat);
    floatL.rotation.x = Math.PI / 2; floatL.position.set(-1.6, 0.12, -0.1);
    const floatR = floatL.clone(); floatR.position.x = 1.6;
    bodyGroup.add(cross1, cross2, floatL, floatR);
    sh.visible = false;
  } else {
    riderPose = 'car';
    const wr = type === 'truk' || type === 'bus' ? 0.48 : 0.36;
    const wx = spec.width * 0.46;
    const wz = spec.length * 0.31;
    addWheel(-wx, wr, wz, wr, 0.25, true);
    addWheel(wx, wr, wz, wr, 0.25, true);
    addWheel(-wx, wr, -wz, wr, 0.25, false);
    addWheel(wx, wr, -wz, wr, 0.25, false);

    // Lower underbody frame
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.96, 0.36, spec.length * 0.94), darkTrim);
    chassis.position.set(0, wr + 0.04, 0);
    chassis.castShadow = !isTraffic;
    bodyGroup.add(chassis);

    // Interior helper: visible driver seat (right-hand drive Indonesia!) + dashboard + steering wheel
    const addCabinInterior = (sx: number, sy: number, sz: number, dashZ: number) => {
      const drvSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.46), seatMat);
      drvSeat.position.set(sx, sy + 0.26, sz);
      const drvBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.12), seatMat);
      drvBack.position.set(sx, sy + 0.68, sz - 0.2);
      const passSeat = drvSeat.clone();
      passSeat.position.x = -sx;
      const passBack = drvBack.clone();
      passBack.position.x = -sx;
      const dash = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.84, 0.26, 0.42), interiorMat);
      dash.position.set(0, sy + 0.52, dashZ);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), darkTrim);
      wheel.position.set(sx, sy + 0.66, dashZ - 0.18);
      wheel.rotation.x = 0.55;
      bodyGroup.add(drvSeat, drvBack, passSeat, passBack, dash, wheel);
      seatOffset = { x: sx, y: sy - 0.22, z: sz - 0.04 };
    };

    if (type === 'pickup') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(spec.width, 0.66, spec.length * 0.44), bodyMat);
      cab.position.set(0, wr + 0.52, spec.length * 0.22);
      cab.castShadow = !isTraffic;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.92, 0.12, spec.length * 0.3), bodyMat);
      roof.position.set(0, wr + 1.48, spec.length * 0.14);
      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.9, 0.58, spec.length * 0.32), glassMat);
      cabGlass.position.set(0, wr + 1.14, spec.length * 0.15);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(spec.width, 0.54, spec.length * 0.48), bodyMat);
      bed.position.set(0, wr + 0.5, -spec.length * 0.24);
      const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, 0.12, spec.length * 0.44), darkTrim);
      bedFloor.position.set(0, wr + 0.34, -spec.length * 0.24);
      bodyGroup.add(cab, roof, cabGlass, bed, bedFloor);
      addCabinInterior(0.42, wr + 0.48, spec.length * 0.1, spec.length * 0.28);
    } else if (type === 'truk') {
      const cabLower = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.92, 0.92, 1.85), bodyMat);
      cabLower.position.set(0, wr + 0.64, spec.length * 0.33);
      const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.9, 0.14, 1.65), bodyMat);
      cabRoof.position.set(0, wr + 1.82, spec.length * 0.31);
      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, 0.68, 1.5), glassMat);
      cabGlass.position.set(0, wr + 1.42, spec.length * 0.32);
      const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 1.02, 2.2, spec.length * 0.66), accentMat);
      cargoBox.position.set(0, wr + 1.38, -spec.length * 0.14);
      cargoBox.castShadow = !isTraffic;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 1.04, 0.26, spec.length * 0.66), bodyMat);
      stripe.position.set(0, wr + 0.88, -spec.length * 0.14);
      bodyGroup.add(cabLower, cabRoof, cabGlass, cargoBox, stripe);
      addCabinInterior(0.5, wr + 0.72, spec.length * 0.28, spec.length * 0.44);
    } else if (type === 'bus') {
      const lower = new THREE.Mesh(new THREE.BoxGeometry(spec.width, 1.15, spec.length * 0.96), bodyMat);
      lower.position.set(0, wr + 0.72, 0);
      lower.castShadow = !isTraffic;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.98, 0.24, spec.length * 0.94), accentMat);
      roof.position.set(0, wr + 2.46, 0);
      const glassHull = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.97, 1.02, spec.length * 0.92), glassMat);
      glassHull.position.set(0, wr + 1.82, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.04, 0.2, spec.length * 0.96), accentMat);
      stripe.position.set(0, wr + 0.88, 0);
      bodyGroup.add(lower, roof, glassHull, stripe);
      addCabinInterior(0.62, wr + 0.95, spec.length * 0.34, spec.length * 0.46);
    } else {
      // MPV, Sedan, Angkot with clear transparent glass & pillars
      const lower = new THREE.Mesh(new THREE.BoxGeometry(spec.width, 0.62, spec.length * 0.96), bodyMat);
      lower.position.set(0, wr + 0.42, 0);
      lower.castShadow = !isTraffic;

      const hood = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.94, 0.16, spec.length * 0.34), bodyMat);
      hood.position.set(0, wr + 0.76, spec.length * 0.3);
      hood.rotation.x = 0.09;

      const cabinLen = type === 'sedan' ? spec.length * 0.5 : spec.length * 0.72;
      const cabinZ = type === 'sedan' ? -0.18 : -0.12;
      const cabinH = type === 'sedan' ? 0.54 : type === 'angkot' ? 0.82 : 0.72;

      const glassBox = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, cabinH, cabinLen), glassMat);
      glassBox.position.set(0, wr + 0.72 + cabinH * 0.5, cabinZ);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, 0.11, cabinLen * 0.94), bodyMat);
      roof.position.set(0, wr + 0.72 + cabinH + 0.05, cabinZ);
      roof.castShadow = !isTraffic;

      // Slim pillars (A/B/C) for realistic car silhouette
      for (const px of [-spec.width * 0.42, spec.width * 0.42]) {
        for (const pz of [cabinZ + cabinLen * 0.46, cabinZ, cabinZ - cabinLen * 0.46]) {
          const pil = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabinH, 0.09), darkTrim);
          pil.position.set(px, wr + 0.72 + cabinH * 0.5, pz);
          bodyGroup.add(pil);
        }
      }
      bodyGroup.add(lower, hood, glassBox, roof);
      addCabinInterior(0.4, wr + 0.38, cabinZ + 0.18, cabinZ + cabinLen * 0.42);

      if (type === 'angkot') {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.04, 0.16, spec.length * 0.94), accentMat);
        stripe.position.set(0, wr + 0.52, 0);
        const roofRack = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.72, 0.08, spec.length * 0.5), darkTrim);
        roofRack.position.set(0, wr + 0.72 + cabinH + 0.14, -0.2);
        bodyGroup.add(stripe, roofRack);
      }
      if (type === 'sedan') {
        const spoiler = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.86, 0.06, 0.24), accentMat);
        spoiler.position.set(0, wr + 0.86, -spec.length * 0.44);
        bodyGroup.add(spoiler);
      }
    }

    // Wheel arches, bumpers, grille, headlights, taillights, mirrors & Indonesian license plates
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 1.01, 0.24, 0.22), darkTrim);
    bumperF.position.set(0, wr + 0.16, spec.length * 0.48);
    const bumperR = bumperF.clone(); bumperR.position.z = -spec.length * 0.48;
    const grill = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.52, 0.22, 0.08), darkTrim);
    grill.position.set(0, wr + 0.4, spec.length * 0.485);
    const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.04), plateMat);
    plateF.position.set(0, wr + 0.16, spec.length * 0.595);
    const plateR = plateF.clone(); plateR.position.z = -spec.length * 0.595;
    bodyGroup.add(bumperF, bumperR, grill, plateF, plateR);

    for (const sx of [-spec.width * 0.36, spec.width * 0.36]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headLightMat);
      hl.position.set(sx, wr + 0.48, spec.length * 0.485);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), tailLightMat);
      tl.position.set(sx, wr + 0.52, -spec.length * 0.485);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), darkTrim);
      mir.position.set(sx > 0 ? spec.width * 0.53 : -spec.width * 0.53, wr + 0.94, spec.length * 0.22);
      const mirGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.09), mirrorGlassMat);
      mirGlass.rotation.y = Math.PI;
      mirGlass.position.set(mir.position.x, wr + 0.94, spec.length * 0.22 - 0.042);
      // Side door handle accent
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.16), darkTrim);
      handle.position.set(sx > 0 ? spec.width * 0.505 : -spec.width * 0.505, wr + 0.58, 0.1);
      bodyGroup.add(hl, tl, mir, mirGlass, handle);
    }
  }

  // Forward headlight illumination on player vehicles
  let spotLight: any = null;
  if (!isTraffic) {
    spotLight = new THREE.SpotLight(0xfff1c9, 0, 36, Math.PI / 5.0, 0.55, 1.35);
    spotLight.position.set(0, 0.95, spec.length * 0.45);
    spotLight.target.position.set(0, 0.15, 18);
    bodyGroup.add(spotLight);
    bodyGroup.add(spotLight.target);
  }

  const setLights = (on: boolean) => {
    headLightMat.emissive.setHex(on ? 0xffeaa0 : 0x000000);
    headLightMat.emissiveIntensity = on ? 1.85 : 0;
    tailLightMat.emissiveIntensity = on ? 1.65 : 0.4;
    if (spotLight) spotLight.intensity = on ? 1.9 : 0;
  };

  return { group, bodyGroup, spec, wheels, steerPivots, handlebarPivot, seatOffset, riderPose, headLightMat, tailLightMat, spotLight, setLights };
}
