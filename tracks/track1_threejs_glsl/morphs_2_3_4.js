import * as THREE from 'three';
import { clamp, lerp, mulberry32, RIG_SPEC } from './utils.js';
import { createPainterlyToonMaterial, createInkOutlineMaterial } from './shaders.js';

// Shared helper to orient a rod/limb between two 3D points
function orientBone(mesh, x1, y1, z1, x2, y2, z2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const len = Math.max(1e-4, Math.sqrt(dx * dx + dy * dy + dz * dz));
  mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
  mesh.scale.set(1, len, 1);
  const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
}

// Variable-radius sculpted tube along a 3D CatmullRomCurve3 (avoids uniform cylinder look!)
function buildTaperedCurveGeo(curve, segs, radSegs, radiusFn) {
  const frames = curve.computeFrenetFrames(segs, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const p = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const [rx, rz] = radiusFn(u);
    for (let j = 0; j <= radSegs; j++) {
      const v = (j / radSegs) * Math.PI * 2;
      const sinV = Math.sin(v);
      const cosV = Math.cos(v);
      const vx = p.x + (N.x * cosV * rx + B.x * sinV * rz);
      const vy = p.y + (N.y * cosV * rx + B.y * sinV * rz);
      const vz = p.z + (N.z * cosV * rx + B.z * sinV * rz);
      positions.push(vx, vy, vz);
      uvs.push(u, j / radSegs);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // Outward CCW winding so custom GLSL FrontSide illuminates & ink BackSide outlines cleanly!
      indices.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// MORPH 2: SCULPTED PAINTERLY CEL-SHADED 3D GHIBLI PELICAN
// Organic LatheGeometry sculpted body + tapered S-neck + multi-tier sculpted
// layered wing feathers + sculpted curved beak/pouch + custom GLSL Gouache/Toon
// shader with warm 3200K rim light + crisp inverted-hull ink outlines!
// ============================================================================
export function createMorph2GhibliRig() {
  const root = new THREE.Group();
  root.name = 'Morph2_GhibliPainterly3D';

  const inkThinMat = createInkOutlineMaterial(0.0055, 0x221814);
  const inkMedMat = createInkOutlineMaterial(0.0085, 0x221814);

  // safe normal-extruded ink outline attachment (never inside traverse!)
  function withInk(mesh, scaleBoost = 1.055) {
    const out = new THREE.Mesh(mesh.geometry, scaleBoost > 1.09 ? inkThinMat : inkMedMat);
    mesh.add(out);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Painterly GLSL Toon Materials (warm 3200K sunlight + cool cerulean shadows + gouache brush grain)
  const matCream = createPainterlyToonMaterial({ color: 0xf6eedf, shadowColor: 0x5c7ea8, rimColor: 0xffd280, brushScale: 16, rimStrength: 0.88 });
  const matBuff = createPainterlyToonMaterial({ color: 0xe6d4b6, shadowColor: 0x617a9c, rimColor: 0xffc870, brushScale: 18, rimStrength: 0.80 });
  const matSlate = createPainterlyToonMaterial({ color: 0x455666, shadowColor: 0x263448, rimColor: 0xffbe68, brushScale: 20, rimStrength: 0.72 });
  const matBeakTop = createPainterlyToonMaterial({ color: 0xf2b552, shadowColor: 0xa66224, rimColor: 0xffe299, brushScale: 14, specStrength: 0.28, rimStrength: 0.85 });
  const matPouch = createPainterlyToonMaterial({ color: 0xe28d34, shadowColor: 0x8f491a, rimColor: 0xffcf78, brushScale: 16, rimStrength: 0.78 });
  const matScarf = createPainterlyToonMaterial({ color: 0xdc4430, shadowColor: 0x6b1d26, rimColor: 0xffa66e, brushScale: 18, rimStrength: 0.82, side: THREE.DoubleSide });
  const matLeather = createPainterlyToonMaterial({ color: 0x73492c, shadowColor: 0x36221b, rimColor: 0xffc67c, brushScale: 22, rimStrength: 0.60 });
  const matBrass = createPainterlyToonMaterial({ color: 0xd9a845, shadowColor: 0x6c4c1b, rimColor: 0xfff0b2, brushScale: 14, specStrength: 0.55, rimStrength: 0.90 });
  const matFrame = createPainterlyToonMaterial({ color: 0x354652, shadowColor: 0x1b2632, rimColor: 0xffd088, brushScale: 14, specStrength: 0.30, rimStrength: 0.65 });
  const matTire = createPainterlyToonMaterial({ color: 0x2a2724, shadowColor: 0x141416, rimColor: 0x99b8d4, brushScale: 26, rimStrength: 0.35 });
  const matLens = createPainterlyToonMaterial({ color: 0x9ad8f0, shadowColor: 0x3b6e94, rimColor: 0xffffff, specStrength: 0.75, rimStrength: 0.9 });
  const matEyeWhite = new THREE.MeshBasicMaterial({ color: 0xfffdf8 });
  const matPupil = new THREE.MeshBasicMaterial({ color: 0x1a1512 });

  const allToonMats = [matCream, matBuff, matSlate, matBeakTop, matPouch, matScarf, matLeather, matBrass, matFrame, matTire, matLens];

  // --- DETAILED VINTAGE GHIBLI DIAMOND BICYCLE ---
  const bikeGroup = new THREE.Group();
  root.add(bikeGroup);

  const rA = new THREE.Vector3(RIG_SPEC.rearAxle[0], RIG_SPEC.rearAxle[1], 0);
  const fA = new THREE.Vector3(RIG_SPEC.frontAxle[0], RIG_SPEC.frontAxle[1], 0);
  const bb = new THREE.Vector3(RIG_SPEC.bottomBracket[0], RIG_SPEC.bottomBracket[1], 0);
  const seatTop = new THREE.Vector3(RIG_SPEC.seatPostTop[0], RIG_SPEC.seatPostTop[1], 0);
  const seatCluster = new THREE.Vector3(-0.21, 0.80, 0);
  const headTop = new THREE.Vector3(RIG_SPEC.headTubeTop[0], RIG_SPEC.headTubeTop[1], 0);
  const headBot = new THREE.Vector3(RIG_SPEC.headTubeBot[0], RIG_SPEC.headTubeBot[1], 0);
  const stemTop = new THREE.Vector3(0.32, 0.99, 0);

  function addTube(p1, p2, r = 0.015, mat = matFrame) {
    const d = new THREE.Vector3().subVectors(p2, p1);
    const m = withInk(new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat), 1.14);
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    bikeGroup.add(m);
  }

  addTube(seatCluster, headTop, 0.016);
  addTube(bb, headBot, 0.018);
  addTube(bb, seatTop, 0.016);
  addTube(headBot, headTop, 0.019);
  addTube(headTop, stemTop, 0.014, matBrass);
  for (const s of [-1, 1]) {
    addTube(bb.clone().setZ(s * 0.03), rA.clone().setZ(s * 0.05), 0.010);
    addTube(seatCluster.clone().setZ(s * 0.025), rA.clone().setZ(s * 0.05), 0.009);
    addTube(headBot.clone().setZ(s * 0.03), fA.clone().setZ(s * 0.05), 0.011);
  }

  // Swept handlebars + leather grips
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 0.96, -0.23),
    new THREE.Vector3(0.35, 1.00, -0.13),
    stemTop.clone(),
    new THREE.Vector3(0.35, 1.00, 0.13),
    new THREE.Vector3(0.22, 0.96, 0.23),
  ]);
  bikeGroup.add(withInk(new THREE.Mesh(new THREE.TubeGeometry(barCurve, 22, 0.013, 8, false), matBrass), 1.12));

  // Vintage leather saddle
  const saddle = withInk(new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8), matLeather), 1.08);
  saddle.scale.set(1.38, 0.36, 0.78);
  saddle.position.set(-0.26, 0.94, 0);
  bikeGroup.add(saddle);

  // Vintage dynamo headlight (warm glowing lens for UnrealBloom!)
  const lampBody = withInk(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.044, 0.09, 12), matFrame), 1.08);
  lampBody.rotation.z = -Math.PI / 2;
  lampBody.position.set(0.44, 0.82, 0);
  bikeGroup.add(lampBody);
  const lampGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.036, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.25, 0.82) })
  );
  lampGlow.rotation.y = Math.PI / 2;
  lampGlow.position.set(0.486, 0.82, 0);
  bikeGroup.add(lampGlow);

  // Fenders
  const rearFender = withInk(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius + 0.038, 0.014, 6, 28, Math.PI * 0.90), matFrame), 1.08);
  rearFender.position.copy(rA); rearFender.rotation.z = Math.PI * 0.32;
  bikeGroup.add(rearFender);
  const frontFender = withInk(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius + 0.038, 0.014, 6, 24, Math.PI * 0.75), matFrame), 1.08);
  frontFender.position.copy(fA); frontFender.rotation.z = Math.PI * 0.25;
  bikeGroup.add(frontFender);

  // Rear luggage rack + sculpted Brass Kettle (matching K2_ghibli_coast!)
  addTube(new THREE.Vector3(-0.75, 0.72, 0.07), new THREE.Vector3(-0.27, 0.72, 0.07), 0.008);
  addTube(new THREE.Vector3(-0.75, 0.72, -0.07), new THREE.Vector3(-0.27, 0.72, -0.07), 0.008);
  addTube(new THREE.Vector3(-0.70, 0.72, 0.06), rA.clone().setZ(0.06), 0.007);
  addTube(new THREE.Vector3(-0.70, 0.72, -0.06), rA.clone().setZ(-0.06), 0.007);

  const kettleProfile = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.088, 0.0), new THREE.Vector2(0.095, 0.14),
    new THREE.Vector2(0.072, 0.20), new THREE.Vector2(0.056, 0.23), new THREE.Vector2(0.022, 0.255), new THREE.Vector2(0.0, 0.258),
  ];
  const kettle = withInk(new THREE.Mesh(new THREE.LatheGeometry(kettleProfile, 16), matBrass), 1.06);
  kettle.position.set(-0.56, 0.72, 0);
  bikeGroup.add(kettle);
  const kettleHandle = withInk(new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 6, 16, Math.PI), matBrass), 1.12);
  kettleHandle.position.set(-0.56, 0.94, 0);
  bikeGroup.add(kettleHandle);

  // 32-Spoke Vintage Wheels
  const spokeMat = new THREE.MeshBasicMaterial({ color: 0xc8c0b0 });
  function makeGhibliWheel() {
    const wg = new THREE.Group();
    wg.add(withInk(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius, RIG_SPEC.tireTube, 10, 40), matTire), 1.06));
    wg.add(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius - 0.032, 0.011, 8, 36), matBrass));
    const hub = withInk(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.09, 10), matBrass), 1.08);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    // 32 laced spokes via InstancedMesh
    const spokeGeo = new THREE.CylinderGeometry(0.0024, 0.0024, RIG_SPEC.wheelRadius - 0.048, 4);
    const spokesInst = new THREE.InstancedMesh(spokeGeo, spokeMat, RIG_SPEC.spokes);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < RIG_SPEC.spokes; i++) {
      const a = (i / RIG_SPEC.spokes) * Math.PI * 2;
      const rMid = (RIG_SPEC.wheelRadius - 0.02) * 0.5;
      dummy.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, (i % 2 === 0 ? 0.015 : -0.015));
      dummy.rotation.set(0, 0, a - Math.PI / 2 + (i % 2 === 0 ? 0.14 : -0.14));
      dummy.updateMatrix();
      spokesInst.setMatrixAt(i, dummy.matrix);
    }
    wg.add(spokesInst);
    return wg;
  }
  const rearWheel = makeGhibliWheel(); rearWheel.position.copy(rA); bikeGroup.add(rearWheel);
  const frontWheel = makeGhibliWheel(); frontWheel.position.copy(fA); bikeGroup.add(frontWheel);

  // Crankset + Chainring + Chain
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bb);
  bikeGroup.add(crankGroup);
  crankGroup.add(withInk(new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.012, 6, 28), matBrass), 1.08));
  const cArmL = withInk(new THREE.Mesh(new THREE.BoxGeometry(RIG_SPEC.crankLen, 0.022, 0.014), matFrame), 1.1);
  cArmL.position.set(RIG_SPEC.crankLen * 0.5, 0, 0.085); crankGroup.add(cArmL);
  const cArmR = withInk(new THREE.Mesh(new THREE.BoxGeometry(RIG_SPEC.crankLen, 0.022, 0.014), matFrame), 1.1);
  cArmR.position.set(-RIG_SPEC.crankLen * 0.5, 0, -0.085); crankGroup.add(cArmR);

  // --- SCULPTED ORGANIC GHIBLI PELICAN ANATOMY ---
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Organic LatheGeometry plump teardrop avian torso
  const bodyProfile = [
    new THREE.Vector2(0.001, -0.46),
    new THREE.Vector2(0.085, -0.40),
    new THREE.Vector2(0.185, -0.26),
    new THREE.Vector2(0.258, -0.06),
    new THREE.Vector2(0.278, 0.12),
    new THREE.Vector2(0.245, 0.27),
    new THREE.Vector2(0.165, 0.37),
    new THREE.Vector2(0.075, 0.42),
    new THREE.Vector2(0.001, 0.44),
  ];
  const torsoGeo = new THREE.LatheGeometry(bodyProfile, 28);
  torsoGeo.rotateZ(-Math.PI * 0.40);
  torsoGeo.scale(1.06, 0.92, 0.80);
  const torsoMesh = withInk(new THREE.Mesh(torsoGeo, matCream), 1.04);
  torsoMesh.position.set(-0.14, 1.16, 0);
  bodyGroup.add(torsoMesh);

  // Sculpted breast fluff tuft
  const chestFluff = withInk(new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), matCream), 1.05);
  chestFluff.scale.set(0.95, 1.15, 0.85);
  chestFluff.position.set(0.09, 1.24, 0);
  bodyGroup.add(chestFluff);

  // Sculpted fan of 7 overlapping curved tail feathers
  function makeSculptedFeatherGeo(len, width, thickness, droop = 0.04) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-len * 0.45, droop * 0.4, 0),
      new THREE.Vector3(-len, -droop, 0),
    ]);
    return buildTaperedCurveGeo(curve, 10, 8, (u) => {
      const w = Math.sin(Math.pow(u, 0.55) * Math.PI) * width + 0.004;
      const th = Math.sin(Math.pow(u, 0.55) * Math.PI) * thickness + 0.003;
      return [th, w];
    });
  }

  for (let i = -3; i <= 3; i++) {
    const fMesh = withInk(new THREE.Mesh(makeSculptedFeatherGeo(0.32 - Math.abs(i) * 0.02, 0.045, 0.015, 0.03), Math.abs(i) > 1 ? matBuff : matCream), 1.08);
    fMesh.position.set(-0.44, 1.09 + Math.abs(i) * 0.012, i * 0.032);
    fMesh.rotation.set(0, i * 0.12, -0.14 + Math.abs(i) * 0.04);
    bodyGroup.add(fMesh);
  }

  // Graceful sculpted S-curve neck
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 1.26, 0),
    new THREE.Vector3(0.18, 1.40, 0),
    new THREE.Vector3(0.16, 1.56, 0),
    new THREE.Vector3(0.10, 1.71, 0),
  ]);
  const neckGeo = buildTaperedCurveGeo(neckCurve, 18, 14, (u) => [lerp(0.125, 0.088, u), lerp(0.115, 0.082, u)]);
  bodyGroup.add(withInk(new THREE.Mesh(neckGeo, matCream), 1.05));

  // Head + Aviator Leather Cap + Brass Goggles + Sculpted Curved Beak & Pouch!
  const headGroup = new THREE.Group();
  headGroup.position.set(0.10, 1.73, 0);
  bodyGroup.add(headGroup);

  const cranium = withInk(new THREE.Mesh(new THREE.SphereGeometry(0.132, 20, 14), matCream), 1.05);
  cranium.scale.set(1.16, 1.02, 0.90);
  headGroup.add(cranium);

  // Cute tuft feathers at back of head
  for (let i = 0; i < 3; i++) {
    const tuft = withInk(new THREE.Mesh(makeSculptedFeatherGeo(0.11, 0.025, 0.012, -0.02), matCream), 1.1);
    tuft.position.set(-0.10, 0.07 - i * 0.03, 0);
    tuft.rotation.z = 0.25 - i * 0.18;
    headGroup.add(tuft);
  }

  // Fitted vintage leather aviator cap + earflaps
  const capGeo = new THREE.SphereGeometry(0.138, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const capMesh = withInk(new THREE.Mesh(capGeo, matLeather), 1.05);
  capMesh.scale.set(1.16, 1.04, 0.94);
  capMesh.rotation.z = 0.24;
  capMesh.position.set(-0.012, 0.014, 0);
  headGroup.add(capMesh);

  // Brass aviator goggles resting on forehead
  const goggleStrap = withInk(new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.014, 6, 20), matLeather), 1.08);
  goggleStrap.rotation.x = Math.PI / 2;
  goggleStrap.rotation.y = 0.26;
  goggleStrap.position.set(-0.005, 0.055, 0);
  headGroup.add(goggleStrap);
  for (const s of [-1, 1]) {
    const bezel = withInk(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 16), matBrass), 1.08);
    bezel.rotation.x = Math.PI / 2;
    bezel.rotation.z = -0.35 * s;
    bezel.position.set(0.078, 0.068, s * 0.068);
    headGroup.add(bezel);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.040, 12, 8), matLens);
    glass.scale.set(1, 1, 0.42);
    glass.position.set(0.088, 0.070, s * 0.075);
    glass.rotation.y = s * 0.35;
    headGroup.add(glass);
  }

  // Expressive Eyes + Blinking Eyelids
  const eyelids = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 10), matEyeWhite);
    eye.position.set(0.095, 0.025, s * 0.086);
    headGroup.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), matPupil);
    pupil.position.set(0.118, 0.025, s * 0.096);
    headGroup.add(pupil);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.033, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), matCream);
    lid.position.copy(eye.position);
    lid.rotation.x = -Math.PI * 0.5;
    headGroup.add(lid);
    eyelids.push(lid);
  }

  // Sculpted Curved Upper Pelican Beak with Hooked Tip!
  const upperBeakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.09, 0.028, 0),
    new THREE.Vector3(0.28, -0.012, 0),
    new THREE.Vector3(0.49, -0.085, 0),
    new THREE.Vector3(0.57, -0.145, 0),
  ]);
  const upperBeakGeo = buildTaperedCurveGeo(upperBeakCurve, 18, 12, (u) => {
    const rx = lerp(0.044, 0.010, Math.pow(u, 0.8));
    const rz = lerp(0.074, 0.012, Math.pow(u, 0.72));
    return [rx, rz];
  });
  headGroup.add(withInk(new THREE.Mesh(upperBeakGeo, matBeakTop), 1.06));

  // Sculpted Elastic Ochre Gular Pouch (bobs dynamically with pedal cadence!)
  const pouchGroup = new THREE.Group();
  headGroup.add(pouchGroup);
  const pouchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.07, -0.042, 0),
    new THREE.Vector3(0.22, -0.185, 0),
    new THREE.Vector3(0.41, -0.185, 0),
    new THREE.Vector3(0.54, -0.132, 0),
  ]);
  const pouchGeo = buildTaperedCurveGeo(pouchCurve, 18, 12, (u) => {
    const bulge = Math.sin(Math.pow(u, 0.72) * Math.PI);
    return [0.022 + bulge * 0.068, 0.020 + bulge * 0.068];
  });
  pouchGroup.add(withInk(new THREE.Mesh(pouchGeo, matPouch), 1.06));

  // MULTI-TIER SCULPTED LAYERED WING FEATHERS (Coverts + Secondaries + Splayed Slate Primaries!)
  function makeSculptedGhibliWing(sideSign) {
    const wg = new THREE.Group();
    wg.position.set(-0.08, 1.22, sideSign * 0.19);
    // Shoulder cap
    const shoulder = withInk(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), matCream), 1.05);
    shoulder.scale.set(1.3, 0.9, 0.55);
    wg.add(shoulder);

    // Tier 1: Upper Coverts (6 cream sculpted feathers)
    for (let i = 0; i < 6; i++) {
      const f = withInk(new THREE.Mesh(makeSculptedFeatherGeo(0.26, 0.048, 0.016, 0.03), matCream), 1.07);
      f.position.set(0.05 - i * 0.052, 0.05 - i * 0.015, sideSign * 0.032);
      f.rotation.set(0, sideSign * (-0.08 - i * 0.03), -0.05 + i * 0.04);
      wg.add(f);
    }
    // Tier 2: Secondary Feathers (7 warm buff sculpted feathers)
    for (let i = 0; i < 7; i++) {
      const f = withInk(new THREE.Mesh(makeSculptedFeatherGeo(0.36, 0.052, 0.015, 0.05), matBuff), 1.07);
      f.position.set(0.02 - i * 0.058, -0.02 - i * 0.018, sideSign * 0.022);
      f.rotation.set(0, sideSign * (-0.10 - i * 0.035), 0.04 + i * 0.05);
      wg.add(f);
    }
    // Tier 3: Primary Flight Feathers (8 splayed slate-tipped feathers)
    for (let i = 0; i < 8; i++) {
      const f = withInk(new THREE.Mesh(makeSculptedFeatherGeo(0.46 + i * 0.016, 0.048, 0.013, 0.07), matSlate), 1.07);
      f.position.set(-0.04 - i * 0.054, -0.08 - i * 0.018, sideSign * 0.010);
      f.rotation.set(0, sideSign * (-0.12 - i * 0.04), 0.12 + i * 0.055);
      wg.add(f);
    }
    return wg;
  }
  const leftWing = makeSculptedGhibliWing(1);
  const rightWing = makeSculptedGhibliWing(-1);
  bodyGroup.add(leftWing, rightWing);

  // Flowing Vermilion Cloth Scarf (neck wrap + dynamic 3D wave ribbon!)
  const collar = withInk(new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.038, 10, 20), matScarf), 1.06);
  collar.rotation.x = Math.PI * 0.46;
  collar.rotation.y = 0.25;
  collar.position.set(0.13, 1.44, 0);
  bodyGroup.add(collar);

  const scarfGeo = new THREE.PlaneGeometry(1.02, 0.19, 16, 2);
  const scarfBase = new Float32Array(scarfGeo.attributes.position.array);
  const scarfMesh = new THREE.Mesh(scarfGeo, matScarf);
  scarfMesh.position.set(-0.40, 1.48, 0.04);
  bodyGroup.add(scarfMesh);

  // 2-Bone IK Sculpted Legs & 3-Toed Webbed Feet
  function makeSculptedLeg() {
    const thigh = withInk(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.019, 1, 10), matPouch), 1.12);
    const shin = withInk(new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.015, 1, 10), matPouch), 1.12);
    const foot = new THREE.Group();
    const web = withInk(new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.19, 5), matBeakTop), 1.08);
    web.rotation.z = -Math.PI / 2;
    web.scale.set(1.0, 1.0, 0.30);
    web.position.set(0.07, 0.01, 0);
    foot.add(web);
    return { thigh, shin, foot };
  }
  const leftLeg = makeSculptedLeg();
  const rightLeg = makeSculptedLeg();
  root.add(leftLeg.thigh, leftLeg.shin, leftLeg.foot, rightLeg.thigh, rightLeg.shin, rightLeg.foot);

  function update(pose, state) {
    root.position.set(0, pose.flightY, 0);
    root.rotation.set(0, 0, pose.pitchOffset);
    root.rotation.x = pose.bankAngle;

    rearWheel.rotation.z = pose.wheelAngle;
    frontWheel.rotation.z = pose.wheelAngle;
    crankGroup.rotation.z = pose.crankAngle;

    bodyGroup.position.y = pose.cadenceBob;
    headGroup.rotation.z = pose.headNod;
    pouchGroup.rotation.z = pose.pouchBob;
    for (const lid of eyelids) {
      lid.rotation.x = lerp(-Math.PI * 0.55, 0.12, pose.blinkAmt);
    }

    // spread lifts UP and OUT away from wheels
    leftWing.rotation.x = -pose.wingSpread * 0.85 - pose.flapAngle;
    rightWing.rotation.x = pose.wingSpread * 0.85 + pose.flapAngle;
    leftWing.rotation.z = pose.wingSpread * 0.15;
    rightWing.rotation.z = pose.wingSpread * 0.15;

    // 2-Bone IK legs
    orientBone(leftLeg.thigh, pose.hipX, pose.hipY, 0.11, pose.leftIK.x, pose.leftIK.y, 0.125);
    orientBone(leftLeg.shin, pose.leftIK.x, pose.leftIK.y, 0.125, pose.leftPedal.x, pose.leftPedal.y, pose.leftPedal.z);
    leftLeg.foot.position.set(pose.leftPedal.x, pose.leftPedal.y, pose.leftPedal.z);

    orientBone(rightLeg.thigh, pose.hipX, pose.hipY, -0.11, pose.rightIK.x, pose.rightIK.y, -0.125);
    orientBone(rightLeg.shin, pose.rightIK.x, pose.rightIK.y, -0.125, pose.rightPedal.x, pose.rightPedal.y, pose.rightPedal.z);
    rightLeg.foot.position.set(pose.rightPedal.x, pose.rightPedal.y, pose.rightPedal.z);

    // Flowing scarf ribbon wave
    const pos = scarfGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = scarfBase[i * 3];
      const by = scarfBase[i * 3 + 1];
      const u = clamp((0.51 - bx) / 1.02, 0, 1);
      const wy = Math.sin(pose.t * 7.8 - u * 5.6) * (0.02 + u * 0.105);
      const wz = Math.cos(pose.t * 5.2 - u * 4.2) * (0.015 + u * 0.085);
      pos.setXYZ(i, bx, by + wy + u * 0.05, wz);
    }
    pos.needsUpdate = true;
    scarfGeo.computeVertexNormals();

    // Sync fog uniform across all custom GLSL toon materials
    const fogD = state.dim2Weight > 0.3 ? 0.011 : 0.0;
    for (const m of allToonMats) {
      m.uniforms.uFogDensity.value = fogD;
    }
  }

  return { root, update };
}

// ============================================================================
// MORPH 3: TRUE VOXELIZED CYBERPUNK PELICAN (InstancedMesh Crisp 3D Voxels!)
// Genuine voxelized 3D blocks + blazing #00F0FF cyber visor & holographic HUD
// + glowing #00F0FF neon carbon wheel rims + volumetric amber headlight beam!
// ============================================================================
export function createMorph3VoxelRig() {
  const root = new THREE.Group();
  root.name = 'Morph3_VoxelCyberpunk';

  const VS = 0.044; // 4.4cm crisp visible 3D voxel size!
  const voxelGeo = new THREE.BoxGeometry(VS * 0.92, VS * 0.92, VS * 0.92);

  // Satin metallic wet-rain PBR material for solid voxels
  const voxelStdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.28,
  });

  // Blazing HDR emissive voxel material for cyan cyber visor & glowing strips (UnrealBloomPass!)
  const voxelGlowCyanMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.08, 1.55, 1.95),
  });
  const voxelGlowAmberMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.85, 1.15, 0.22),
  });

  // Helper: deduplicate integer voxel grid & instantiate crisp InstancedMesh
  function buildVoxelMesh(voxels, material = voxelStdMat, useColors = true) {
    const map = new Map();
    for (const v of voxels) {
      const key = `${v[0]},${v[1]},${v[2]}`;
      map.set(key, v);
    }
    const list = Array.from(map.values());
    const inst = new THREE.InstancedMesh(voxelGeo, material, Math.max(1, list.length));
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    list.forEach((v, idx) => {
      dummy.position.set(v[0] * VS, v[1] * VS, v[2] * VS);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      if (useColors) {
        col.setHex(v[3] ?? 0xd4dde6);
        inst.setColorAt(idx, col);
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    if (useColors && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  }

  // --- VOXELIZED PELICAN TORSO + NECK + HEAD + BEAK + CYBER VISOR ---
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyVoxels = [];
  const rng = mulberry32(3091);

  // 1) Plump avian torso voxels (ellipsoidal shell centered around [-0.14, 1.15, 0])
  for (let ix = -11; ix <= 6; ix++) {
    for (let iy = 21; iy <= 32; iy++) {
      for (let iz = -5; iz <= 5; iz++) {
        const wx = ix * VS, wy = iy * VS, wz = iz * VS;
        const dx = (wx + 0.14) / 0.36;
        const dy = (wy - 1.16) / 0.24;
        const dz = wz / 0.20;
        const d2 = dx * dx + dy * dy + dz * dz;
        // Hollow shell (keep surface voxels for crisp speed & silhouette)
        if (d2 <= 1.0 && d2 >= 0.45) {
          const isBack = wy > 1.24 || wx < -0.26;
          const shade = isBack ? (rng() > 0.4 ? 0x526478 : 0x3b4c5e) : (rng() > 0.35 ? 0xd2dbe6 : 0xb4c2d0);
          bodyVoxels.push([ix, iy, iz, shade]);
        }
      }
    }
  }
  // Tail feather voxels
  for (let ix = -15; ix <= -10; ix++) {
    for (let iz = -2; iz <= 2; iz++) {
      const iy = Math.round(24.5 + (ix + 10) * 0.25);
      bodyVoxels.push([ix, iy, iz, Math.abs(iz) === 2 ? 0x2c3b4c : 0x607488]);
    }
  }
  // Graceful S-curve neck voxels
  const neckPts = [
    [0.06, 1.24], [0.12, 1.32], [0.17, 1.40], [0.18, 1.49], [0.15, 1.58], [0.11, 1.66],
  ];
  for (const [nx, ny] of neckPts) {
    const cx = Math.round(nx / VS), cy = Math.round(ny / VS);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (dx * dx + dz * dz <= 4) {
            bodyVoxels.push([cx + dx, cy + dy, dz, dy === 0 ? 0xd8e0ea : 0xbfc9d6]);
          }
        }
      }
    }
  }
  bodyGroup.add(buildVoxelMesh(bodyVoxels));

  // Head + Beak + Pouch + Blazing #00F0FF Cyber Visor Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0.10, 1.72, 0);
  bodyGroup.add(headGroup);

  const headVoxels = [];
  const visorGlowVoxels = [];

  // Voxel Cranium + Cyber Helmet Band
  for (let ix = -3; ix <= 3; ix++) {
    for (let iy = -2; iy <= 3; iy++) {
      for (let iz = -3; iz <= 3; iz++) {
        const d2 = (ix / 3.2) ** 2 + (iy / 2.8) ** 2 + (iz / 2.6) ** 2;
        if (d2 <= 1.0 && d2 >= 0.32) {
          const isBand = iy === 1 && ix <= 1;
          headVoxels.push([ix, iy, iz, isBand ? 0x1e2938 : 0xdce4ee]);
        }
      }
    }
  }
  // Curved Voxel Upper Beak + Hanging Ochre-Gold Gular Pouch!
  for (let ix = 3; ix <= 14; ix++) {
    const u = (ix - 3) / 11;
    const topY = Math.round(lerp(1.0, -2.8, u));
    const pouchBotY = Math.round(topY - Math.sin(u * Math.PI) * 3.6 - 0.5);
    const halfZ = Math.max(0, Math.round(lerp(2.0, 0.3, u)));
    for (let iz = -halfZ; iz <= halfZ; iz++) {
      headVoxels.push([ix, topY, iz, ix > 12 ? 0xd07c28 : 0xeda63e]);
      if (u < 0.92 && Math.abs(iz) <= Math.max(0, halfZ - 0)) {
        for (let iy = pouchBotY; iy < topY; iy++) {
          if (iy === pouchBotY || Math.abs(iz) === halfZ) {
            headVoxels.push([ix, iy, iz, 0xd8832c]);
          }
        }
      }
    }
  }
  // Blazing #00F0FF Cyber Visor wrap + floating holographic HUD reticle pixels!
  for (let iz = -3; iz <= 3; iz++) {
    visorGlowVoxels.push([3, 1, iz]);
    visorGlowVoxels.push([2, 1, iz === 0 ? 3 : iz]);
  }
  // Floating cyber holo-HUD wing bits beside visor
  visorGlowVoxels.push([5, 2, 3], [6, 2, 3], [5, 0, 3], [5, 2, -3], [6, 2, -3]);

  headGroup.add(buildVoxelMesh(headVoxels));
  headGroup.add(buildVoxelMesh(visorGlowVoxels, voxelGlowCyanMat, false));

  // --- ARTICULATED VOXEL WINGS (Left & Right — Spreads dramatically on 14 deg cyber bank!) ---
  function makeVoxelWing(sideSign) {
    const wg = new THREE.Group();
    wg.position.set(-0.08, 1.22, sideSign * 0.21);
    const wVoxels = [];
    const wGlow = [];
    for (let ix = -11; ix <= 2; ix++) {
      const span = 1 - Math.abs((ix + 4) / 8.5);
      const maxH = Math.max(1, Math.round(span * 4.0));
      for (let iy = -maxH; iy <= 1; iy++) {
        const iz = sideSign * (iy > -1 ? 1 : 0);
        const isTip = ix <= -7 || iy === -maxH;
        wVoxels.push([ix, iy, iz, isTip ? 0x263547 : (iy >= 0 ? 0xd2dce6 : 0x73869c)]);
        if (ix === -10 && iy === 0) wGlow.push([ix - 1, iy, iz]); // tiny cyan feather tip LED!
      }
    }
    wg.add(buildVoxelMesh(wVoxels));
    wg.add(buildVoxelMesh(wGlow, voxelGlowCyanMat, false));
    return wg;
  }
  const leftWing = makeVoxelWing(1);
  const rightWing = makeVoxelWing(-1);
  bodyGroup.add(leftWing, rightWing);

  // --- DYNAMIC VOXEL VERMILION SCARF (12 articulated voxel ribbon blocks!) ---
  const scarfSegs = 12;
  const scarfUnitGeo = new THREE.BoxGeometry(0.088, 0.085, 0.044);
  const scarfUnitMat = new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.42, metalness: 0.12 });
  const scarfBlocks = [];
  for (let i = 0; i < scarfSegs; i++) {
    const b = new THREE.Mesh(scarfUnitGeo, scarfUnitMat);
    bodyGroup.add(b);
    scarfBlocks.push(b);
  }
  // Voxel scarf neck collar
  const collarVox = [];
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const r2 = dx * dx + dz * dz;
      if (r2 >= 4 && r2 <= 10) collarVox.push([Math.round(0.13 / VS) + dx, Math.round(1.44 / VS), dz, 0xe03a2c]);
    }
  }
  bodyGroup.add(buildVoxelMesh(collarVox));

  // --- VOXELIZED CYBERPUNK CARBON BICYCLE WITH BLAZING #00F0FF NEON RIMS ---
  const bikeGroup = new THREE.Group();
  root.add(bikeGroup);

  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x182230, roughness: 0.35, metalness: 0.72 });
  const neonRimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 1.52, 1.95) }); // Vivid saturated cyan for Bloom & Reflector!
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.65, metalness: 0.20 });

  const rA = new THREE.Vector3(RIG_SPEC.rearAxle[0], RIG_SPEC.rearAxle[1], 0);
  const fA = new THREE.Vector3(RIG_SPEC.frontAxle[0], RIG_SPEC.frontAxle[1], 0);
  const bb = new THREE.Vector3(RIG_SPEC.bottomBracket[0], RIG_SPEC.bottomBracket[1], 0);
  const seatTop = new THREE.Vector3(RIG_SPEC.seatPostTop[0], RIG_SPEC.seatPostTop[1], 0);
  const seatCluster = new THREE.Vector3(-0.21, 0.80, 0);
  const headTop = new THREE.Vector3(RIG_SPEC.headTubeTop[0], RIG_SPEC.headTubeTop[1], 0);
  const headBot = new THREE.Vector3(RIG_SPEC.headTubeBot[0], RIG_SPEC.headTubeBot[1], 0);
  const stemTop = new THREE.Vector3(0.32, 0.99, 0);

  // Chunky rectangular cyber-carbon diamond frame tubes
  function addCyberBar(p1, p2, thick = 0.036, mat = carbonMat) {
    const d = new THREE.Vector3().subVectors(p2, p1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(thick, d.length(), thick), mat);
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    bikeGroup.add(m);
  }
  addCyberBar(seatCluster, headTop, 0.036);
  addCyberBar(bb, headBot, 0.042);
  addCyberBar(bb, seatTop, 0.036);
  addCyberBar(headBot, headTop, 0.042);
  addCyberBar(headTop, stemTop, 0.032);
  addCyberBar(new THREE.Vector3(0.30, 0.98, -0.22), new THREE.Vector3(0.30, 0.98, 0.22), 0.028);
  for (const s of [-1, 1]) {
    addCyberBar(bb.clone().setZ(s * 0.035), rA.clone().setZ(s * 0.055), 0.022);
    addCyberBar(seatCluster.clone().setZ(s * 0.03), rA.clone().setZ(s * 0.055), 0.020);
    addCyberBar(headBot.clone().setZ(s * 0.035), fA.clone().setZ(s * 0.055), 0.026);
  }
  // Glowing cyan frame accent strips!
  addCyberBar(seatCluster.clone().add(new THREE.Vector3(0.05, 0.022, 0)), headTop.clone().add(new THREE.Vector3(-0.04, 0.022, 0)), 0.010, neonRimMat);

  // Voxelized Brass Reactor Kettle on Rear Rack
  const kettleVox = [];
  const kettleGlow = [];
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = 0; dy <= 5; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dz) <= 3) {
          if (dy === 2 && Math.abs(dz) === 2) kettleGlow.push([Math.round(-0.56 / VS) + dx, Math.round(0.74 / VS) + dy, dz]);
          else kettleVox.push([Math.round(-0.56 / VS) + dx, Math.round(0.74 / VS) + dy, dz, dy === 5 ? 0xd9a845 : 0x99732c]);
        }
      }
    }
  }
  bikeGroup.add(buildVoxelMesh(kettleVox));
  bikeGroup.add(buildVoxelMesh(kettleGlow, voxelGlowAmberMat, false));

  // Glowing Amber Cyber Headlight + Additive Volumetric Light Cone!
  const headLamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.07), carbonMat);
  headLamp.position.set(0.43, 0.83, 0);
  bikeGroup.add(headLamp);
  const headBulb = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.045, 0.055), voxelGlowAmberMat);
  headBulb.position.set(0.475, 0.83, 0);
  bikeGroup.add(headBulb);

  const beamConeGeo = new THREE.ConeGeometry(0.68, 3.6, 20, 1, true);
  beamConeGeo.rotateZ(Math.PI / 2);
  beamConeGeo.translate(1.80, 0, 0);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNorm = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        float fadeLen = pow(1.0 - vUv.y, 1.65);
        float edgeSoft = pow(abs(dot(vNorm, vView)), 0.85);
        vec3 col = vec3(1.15, 0.78, 0.28) * fadeLen * edgeSoft * 0.42;
        gl_FragColor = vec4(col, fadeLen * edgeSoft * 0.42);
      }
    `,
  });
  const headBeam = new THREE.Mesh(beamConeGeo, beamMat);
  headBeam.name = 'ExcludeFromHeroBounds';
  headBeam.position.set(0.48, 0.83, 0);
  headBeam.rotation.z = -0.14;
  bikeGroup.add(headBeam);

  // Cyber Wheels with Blazing #00F0FF Neon Carbon Rims!
  function makeCyberWheel() {
    const wg = new THREE.Group();
    // Chunky matte carbon tire
    wg.add(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius, 0.032, 8, 32), tireMat));
    // Twin blazing HDR cyan LED rim rings (side-visible & Reflector-visible!)
    for (const zSide of [-0.022, 0.022]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius - 0.032, 0.014, 6, 36), neonRimMat);
      rim.position.z = zSide;
      wg.add(rim);
    }
    // Inner glowing hub ring
    wg.add(new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.010, 6, 16), neonRimMat));
    // 16 carbon voxel-blade spokes
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.012, RIG_SPEC.wheelRadius - 0.055, 0.010), carbonMat);
      const rMid = (RIG_SPEC.wheelRadius - 0.01) * 0.5;
      sp.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, 0);
      sp.rotation.z = a - Math.PI / 2;
      wg.add(sp);
    }
    return wg;
  }
  const rearWheel = makeCyberWheel(); rearWheel.position.copy(rA); bikeGroup.add(rearWheel);
  const frontWheel = makeCyberWheel(); frontWheel.position.copy(fA); bikeGroup.add(frontWheel);

  // Crankset
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bb);
  bikeGroup.add(crankGroup);
  crankGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 6, 16), carbonMat));
  const cL = new THREE.Mesh(new THREE.BoxGeometry(RIG_SPEC.crankLen, 0.026, 0.018), carbonMat);
  cL.position.set(RIG_SPEC.crankLen * 0.5, 0, 0.09); crankGroup.add(cL);
  const cR = new THREE.Mesh(new THREE.BoxGeometry(RIG_SPEC.crankLen, 0.026, 0.018), carbonMat);
  cR.position.set(-RIG_SPEC.crankLen * 0.5, 0, -0.09); crankGroup.add(cR);

  // Articulated Voxel Legs + Voxel Webbed Feet
  function makeVoxelLeg() {
    const legMat = new THREE.MeshStandardMaterial({ color: 0xd98a34, roughness: 0.38, metalness: 0.25 });
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.048, 1, 0.048), legMat);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.038, 1, 0.038), legMat);
    const foot = new THREE.Group();
    const fBlock1 = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.032, 0.11), legMat);
    fBlock1.position.set(0.06, 0.015, 0);
    const fGlow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.12), neonRimMat);
    fGlow.position.set(0.02, -0.012, 0);
    foot.add(fBlock1, fGlow);
    return { thigh, shin, foot };
  }
  const leftLeg = makeVoxelLeg();
  const rightLeg = makeVoxelLeg();
  root.add(leftLeg.thigh, leftLeg.shin, leftLeg.foot, rightLeg.thigh, rightLeg.shin, rightLeg.foot);

  function update(pose, state) {
    root.position.set(0, pose.flightY, 0);
    root.rotation.set(0, 0, pose.pitchOffset);
    root.rotation.x = pose.bankAngle; // Dramatic 14 deg cyber bank!

    rearWheel.rotation.z = pose.wheelAngle;
    frontWheel.rotation.z = pose.wheelAngle;
    crankGroup.rotation.z = pose.crankAngle;

    bodyGroup.position.y = pose.cadenceBob;
    headGroup.rotation.z = pose.headNod;

    // voxel wings spread cleanly UP & OUT during banking!
    leftWing.rotation.x = -pose.wingSpread * 0.92 - pose.flapAngle;
    rightWing.rotation.x = pose.wingSpread * 0.92 + pose.flapAngle;

    // 2-Bone IK voxel legs
    orientBone(leftLeg.thigh, pose.hipX, pose.hipY, 0.11, pose.leftIK.x, pose.leftIK.y, 0.125);
    orientBone(leftLeg.shin, pose.leftIK.x, pose.leftIK.y, 0.125, pose.leftPedal.x, pose.leftPedal.y, pose.leftPedal.z);
    leftLeg.foot.position.set(pose.leftPedal.x, pose.leftPedal.y, pose.leftPedal.z);

    orientBone(rightLeg.thigh, pose.hipX, pose.hipY, -0.11, pose.rightIK.x, pose.rightIK.y, -0.125);
    orientBone(rightLeg.shin, pose.rightIK.x, pose.rightIK.y, -0.125, pose.rightPedal.x, pose.rightPedal.y, pose.rightPedal.z);
    rightLeg.foot.position.set(pose.rightPedal.x, pose.rightPedal.y, pose.rightPedal.z);

    // Dynamic waving voxel scarf segments
    for (let i = 0; i < scarfSegs; i++) {
      const u = (i + 1) / scarfSegs;
      const sx = 0.06 - u * 0.98;
      const sy = 1.46 + Math.sin(pose.t * 9.5 - u * 6.0) * (0.03 + u * 0.11) + u * 0.06;
      const sz = Math.cos(pose.t * 6.8 - u * 4.5) * 0.08 * u;
      scarfBlocks[i].position.set(sx, sy, sz);
      scarfBlocks[i].rotation.z = Math.cos(pose.t * 9.5 - u * 6.0) * 0.35;
    }
  }

  return { root, update };
}

// ============================================================================
// MORPH 4: SHARP-FACETED GOLD-FOIL & PARCHMENT ORIGAMI PELICAN + ASTROLABE WHEELS
// Crisp flatShading: true folded-paper origami polygons, hammered gold-foil
// creases & beak, monumental accordion-pleated wings, concentric rotating
// golden Astrolabe wheels!
// ============================================================================
function createHammeredFoilBumpTexture() {
  const rng = mulberry32(4901);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rng() * 256, y = rng() * 256, r = 4 + rng() * 14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = Math.floor(95 + rng() * 85);
    g.addColorStop(0, `rgb(${v},${v},${v})`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createMorph4OrigamiRig() {
  const root = new THREE.Group();
  root.name = 'Morph4_OrigamiGoldFoil';

  const foilBump = createHammeredFoilBumpTexture();

  // Sharp-faceted Origami Materials (flatShading: true EVERYWHERE!)
  const matParchment = new THREE.MeshStandardMaterial({
    color: 0xf7edd8,
    roughness: 0.72,
    metalness: 0.06,
    flatShading: true,
    bumpMap: foilBump,
    bumpScale: 0.008,
    side: THREE.DoubleSide,
  });
  const matParchmentWarm = new THREE.MeshStandardMaterial({
    color: 0xe6d3b0,
    roughness: 0.65,
    metalness: 0.14,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matGoldFoil = new THREE.MeshStandardMaterial({
    color: 0xf9cd4c,
    roughness: 0.24,
    metalness: 0.88,
    emissive: new THREE.Color(0x523408),
    emissiveIntensity: 0.55,
    flatShading: true,
    bumpMap: foilBump,
    bumpScale: 0.018,
    side: THREE.DoubleSide,
  });
  const matGoldGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.48, 1.12, 0.34), // Rich glowing gold for crisp Bloom!
    side: THREE.DoubleSide,
  });
  const matCrimsonFold = new THREE.MeshStandardMaterial({
    color: 0xd93c2c,
    roughness: 0.52,
    metalness: 0.15,
    emissive: new THREE.Color(0x3a0b08),
    emissiveIntensity: 0.35,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const creaseLineMat = new THREE.LineBasicMaterial({
    color: 0x997028,
    transparent: true,
    opacity: 0.58,
  });

  // safe crease attachment (never inside traverse!)
  function addCreases(mesh, angle = 14) {
    const edges = new THREE.EdgesGeometry(mesh.geometry, angle);
    mesh.add(new THREE.LineSegments(edges, creaseLineMat));
    return mesh;
  }

  // --- SHARP-FACETED ORIGAMI PELICAN BODY ---
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Faceted polygonal folded-paper torso (6-sided angular origami lathe!)
  const torsoProfile = [
    new THREE.Vector2(0.001, -0.50),
    new THREE.Vector2(0.11, -0.34),
    new THREE.Vector2(0.25, -0.08),
    new THREE.Vector2(0.29, 0.14),
    new THREE.Vector2(0.19, 0.34),
    new THREE.Vector2(0.001, 0.44),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 6);
  torsoGeo.rotateZ(-Math.PI * 0.42);
  torsoGeo.scale(1.12, 0.92, 0.78);
  const torsoMesh = addCreases(new THREE.Mesh(torsoGeo, matParchment));
  torsoMesh.position.set(-0.12, 1.18, 0);
  bodyGroup.add(torsoMesh);

  // Gold-foil folded belly/chest diamond keel overlay
  const keelGeo = new THREE.OctahedronGeometry(0.23, 0);
  keelGeo.scale(1.45, 0.78, 0.65);
  const keelMesh = addCreases(new THREE.Mesh(keelGeo, matGoldFoil));
  keelMesh.position.set(-0.04, 1.07, 0);
  keelMesh.rotation.z = 0.25;
  bodyGroup.add(keelMesh);

  // Sharp pleated origami tail fan (5 razor-faceted triangular paper folds)
  for (let i = -2; i <= 2; i++) {
    const tGeo = new THREE.ConeGeometry(0.068, 0.38, 3);
    tGeo.rotateZ(Math.PI * 0.58 + i * 0.07);
    const tMesh = addCreases(new THREE.Mesh(tGeo, Math.abs(i) === 1 ? matGoldFoil : matParchment));
    tMesh.position.set(-0.56, 1.06 + Math.abs(i) * 0.01, i * 0.045);
    bodyGroup.add(tMesh);
  }

  // Angular faceted origami neck prisms
  const neckSeg1 = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, 0.30, 5), matParchment));
  neckSeg1.position.set(0.11, 1.38, 0); neckSeg1.rotation.z = -0.34;
  bodyGroup.add(neckSeg1);

  const neckSeg2 = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.28, 5), matParchmentWarm));
  neckSeg2.position.set(0.15, 1.60, 0); neckSeg2.rotation.z = 0.22;
  bodyGroup.add(neckSeg2);

  // Sharp Faceted Origami Head + Hammered Gold-Foil Beak, Pouch & Goggles
  const headGroup = new THREE.Group();
  headGroup.position.set(0.11, 1.75, 0);
  bodyGroup.add(headGroup);

  const headPoly = addCreases(new THREE.Mesh(new THREE.IcosahedronGeometry(0.135, 0), matParchment));
  headPoly.scale.set(1.20, 0.98, 0.85);
  headGroup.add(headPoly);

  // Sharp origami head crest feathers
  const crest = addCreases(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 3), matParchment));
  crest.rotation.z = 1.15;
  crest.position.set(-0.12, 0.08, 0);
  headGroup.add(crest);

  // Hammered Gold-Foil Folded Upper Beak (sharp 4-sided pyramid prism!)
  const upperBeak = addCreases(new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.56, 4), matGoldFoil));
  upperBeak.rotation.z = -Math.PI * 0.58;
  upperBeak.scale.set(0.75, 1.0, 1.08);
  upperBeak.position.set(0.34, -0.03, 0);
  headGroup.add(upperBeak);

  // Hammered Gold-Foil Folded Triangular Gular Pouch
  const pouchGroup = new THREE.Group();
  headGroup.add(pouchGroup);
  const lowerPouch = addCreases(new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), matGoldFoil));
  lowerPouch.scale.set(1.85, 0.62, 0.58);
  lowerPouch.rotation.z = 0.12;
  lowerPouch.position.set(0.28, -0.11, 0);
  pouchGroup.add(lowerPouch);

  // Folded Gold-Foil Aviator Goggles with Glowing Lenses
  for (const s of [-1, 1]) {
    const gog = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.034, 6), matGoldFoil));
    gog.rotation.x = Math.PI / 2;
    gog.rotation.z = -0.32 * s;
    gog.position.set(0.072, 0.068, s * 0.072);
    headGroup.add(gog);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 6), matGoldGlow);
    lens.position.set(0.084, 0.070, s * 0.090);
    lens.rotation.y = s * 0.35;
    headGroup.add(lens);
  }

  // --- MONUMENTAL ACCORDION-PLEATED GOLD-FOIL & PARCHMENT ORIGAMI WINGS! ---
  // Swept gracefully BACKWARD (-X), UPWARD (+Y), and OUTWARD (±Z) like K4_astral_origami!
  function makeOrigamiWing(sideSign) {
    const rootPivot = new THREE.Group();
    rootPivot.position.set(-0.08, 1.24, sideSign * 0.18);

    const innerGroup = new THREE.Group();
    rootPivot.add(innerGroup);

    // Swept hammered gold-foil inner wing shoulder triangle (flat-faceted!)
    const innerFoilGeo = new THREE.BufferGeometry();
    const s = sideSign;
    innerFoilGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      // Upper front gold facet
      0.16, 0.04, 0.0,   -0.28, 0.08, s * 0.58,   -0.36, -0.02, 0.0,
      // Lower trailing gold facet
      0.16, 0.04, 0.0,   -0.36, -0.02, 0.0,       -0.28, 0.02, s * 0.58,
      // Mid gold accordion ridge
      -0.14, 0.08, s * 0.25,  -0.58, 0.14, s * 0.62,  -0.44, -0.04, s * 0.24,
    ], 3));
    innerFoilGeo.computeVertexNormals();
    innerGroup.add(addCreases(new THREE.Mesh(innerFoilGeo, matGoldFoil), 5));

    // Accordion-pleated hammered gold-foil secondary wing pleats sweeping backward!
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      const len = 0.50 + u * 0.24;
      const pleatGeo = new THREE.ConeGeometry(0.082, len, 3);
      pleatGeo.rotateZ(Math.PI * 0.56); // Points cleanly BACKWARD (-X) & slightly UP (+Y)!
      pleatGeo.scale(1.0, 0.24, 1.0);
      const pleat = addCreases(new THREE.Mesh(pleatGeo, i % 2 === 0 ? matGoldFoil : matParchmentWarm), 12);
      pleat.position.set(-0.22 - u * 0.16, 0.04 + u * 0.14, s * (0.14 + u * 0.42));
      pleat.rotation.y = s * (-0.36 + u * 0.18);
      pleat.rotation.z = 0.18 + u * 0.16;
      innerGroup.add(pleat);
    }

    // Outer Wingtip Hinge: 8 razor-sharp splayed ivory parchment primary feathers sweeping back & up!
    const tipGroup = new THREE.Group();
    tipGroup.position.set(-0.28, 0.14, s * 0.54);
    innerGroup.add(tipGroup);

    for (let i = 0; i < 8; i++) {
      const fanU = i / 7;
      const len = 0.68 + Math.sin(fanU * Math.PI * 0.85) * 0.34;
      const bladeGeo = new THREE.ConeGeometry(0.070, len, 3);
      bladeGeo.rotateZ(Math.PI * 0.54); // Sweeps dramatically BACKWARD (-X)!
      bladeGeo.scale(1.0, 0.20, 1.0);
      const blade = addCreases(new THREE.Mesh(bladeGeo, i < 2 ? matGoldFoil : matParchment), 12);
      blade.position.set(-0.24 - fanU * 0.28, 0.18 - fanU * 0.26, s * (0.18 + (1 - fanU) * 0.32));
      blade.rotation.y = s * (-0.42 + fanU * 0.52);
      blade.rotation.z = 0.34 - fanU * 0.58;
      tipGroup.add(blade);
    }

    return { rootPivot, tipGroup };
  }
  const leftWing = makeOrigamiWing(1);
  const rightWing = makeOrigamiWing(-1);
  bodyGroup.add(leftWing.rootPivot, rightWing.rootPivot);

  // Folded Zig-Zag Pleated Crimson Origami Scarf!
  const scarfSegs = 12;
  const scarfGeo = new THREE.PlaneGeometry(1.12, 0.21, scarfSegs, 2);
  const scarfBase = new Float32Array(scarfGeo.attributes.position.array);
  const scarfMesh = new THREE.Mesh(scarfGeo, matCrimsonFold);
  scarfMesh.position.set(-0.44, 1.50, 0.04);
  bodyGroup.add(scarfMesh);

  // --- GOLDEN ORIGAMI BICYCLE + CONCENTRIC ROTATING ASTROLABE WHEELS ---
  const bikeGroup = new THREE.Group();
  root.add(bikeGroup);

  const rA = new THREE.Vector3(RIG_SPEC.rearAxle[0], RIG_SPEC.rearAxle[1], 0);
  const fA = new THREE.Vector3(RIG_SPEC.frontAxle[0], RIG_SPEC.frontAxle[1], 0);
  const bb = new THREE.Vector3(RIG_SPEC.bottomBracket[0], RIG_SPEC.bottomBracket[1], 0);
  const seatTop = new THREE.Vector3(RIG_SPEC.seatPostTop[0], RIG_SPEC.seatPostTop[1], 0);
  const seatCluster = new THREE.Vector3(-0.21, 0.80, 0);
  const headTop = new THREE.Vector3(RIG_SPEC.headTubeTop[0], RIG_SPEC.headTubeTop[1], 0);
  const headBot = new THREE.Vector3(RIG_SPEC.headTubeBot[0], RIG_SPEC.headTubeBot[1], 0);
  const stemTop = new THREE.Vector3(0.32, 0.99, 0);

  function addGoldTube(p1, p2, r = 0.019) {
    const d = new THREE.Vector3().subVectors(p2, p1);
    const m = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 4), matGoldFoil));
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    bikeGroup.add(m);
  }
  addGoldTube(seatCluster, headTop, 0.020);
  addGoldTube(bb, headBot, 0.022);
  addGoldTube(bb, seatTop, 0.020);
  addGoldTube(headBot, headTop, 0.024);
  addGoldTube(headTop, stemTop, 0.018);
  addGoldTube(new THREE.Vector3(0.28, 0.98, -0.22), new THREE.Vector3(0.28, 0.98, 0.22), 0.016);
  for (const s of [-1, 1]) {
    addGoldTube(bb.clone().setZ(s * 0.03), rA.clone().setZ(s * 0.05), 0.013);
    addGoldTube(seatCluster.clone().setZ(s * 0.025), rA.clone().setZ(s * 0.05), 0.012);
    addGoldTube(headBot.clone().setZ(s * 0.03), fA.clone().setZ(s * 0.05), 0.015);
  }

  // Folded Golden Origami Kettle on Rear Rack
  const goldKettle = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.23, 6), matGoldFoil));
  goldKettle.position.set(-0.56, 0.84, 0);
  bikeGroup.add(goldKettle);

  // Glowing Golden Headlight Star Crystal
  const goldLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), matGoldGlow);
  goldLamp.position.set(0.45, 0.83, 0);
  bikeGroup.add(goldLamp);

  // CONCENTRIC ROTATING GOLDEN ASTROLABE WHEELS!
  function makeAstrolabeWheel() {
    const outer = new THREE.Group();
    // Outer tire rim (glowing gold core + faceted foil ring!)
    outer.add(addCreases(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius, 0.024, 5, 32), matGoldFoil)));
    outer.add(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius - 0.026, 0.008, 4, 36), matGoldGlow));

    // Degree tick spikes around outer astrolabe ring
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.006, i % 3 === 0 ? 0.042 : 0.022, 0.010), i % 3 === 0 ? matGoldGlow : matGoldFoil);
      const rTick = RIG_SPEC.wheelRadius - 0.045;
      tick.position.set(Math.cos(a) * rTick, Math.sin(a) * rTick, 0);
      tick.rotation.z = a - Math.PI / 2;
      outer.add(tick);
    }

    // Mid counter-rotating celestial ecliptic ring!
    const midRing = new THREE.Group();
    midRing.add(addCreases(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius * 0.68, 0.014, 4, 24), matGoldFoil)));
    midRing.add(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius * 0.64, 0.005, 4, 24), matGoldGlow));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.010, RIG_SPEC.wheelRadius * 0.66, 0.008), matGoldFoil);
      bar.position.set(Math.cos(a) * RIG_SPEC.wheelRadius * 0.33, Math.sin(a) * RIG_SPEC.wheelRadius * 0.33, 0);
      bar.rotation.z = a - Math.PI / 2;
      midRing.add(bar);
    }
    outer.add(midRing);

    // Inner counter-rotating solar astrolabe ring + star hub!
    const innerRing = new THREE.Group();
    innerRing.add(new THREE.Mesh(new THREE.TorusGeometry(RIG_SPEC.wheelRadius * 0.36, 0.011, 4, 18), matGoldGlow));
    innerRing.add(addCreases(new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), matGoldFoil)));
    outer.add(innerRing);

    return { outer, midRing, innerRing };
  }
  const rearAstro = makeAstrolabeWheel(); rearAstro.outer.position.copy(rA); bikeGroup.add(rearAstro.outer);
  const frontAstro = makeAstrolabeWheel(); frontAstro.outer.position.copy(fA); bikeGroup.add(frontAstro.outer);

  // Golden Crankset
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bb);
  bikeGroup.add(crankGroup);
  crankGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 4, 12), matGoldFoil));

  // Faceted Golden Origami 2-Bone IK Legs & Triangular Webbed Feet
  function makeOrigamiLeg() {
    const thigh = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 1, 4), matGoldFoil));
    const shin = addCreases(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 1, 4), matGoldFoil));
    const foot = addCreases(new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.21, 3), matGoldFoil));
    foot.geometry.rotateZ(-Math.PI / 2);
    foot.scale.set(1.0, 0.35, 1.0);
    return { thigh, shin, foot };
  }
  const leftLeg = makeOrigamiLeg();
  const rightLeg = makeOrigamiLeg();
  root.add(leftLeg.thigh, leftLeg.shin, leftLeg.foot, rightLeg.thigh, rightLeg.shin, rightLeg.foot);

  function update(pose, state) {
    root.position.set(0, pose.flightY, 0);
    root.rotation.set(0, 0, pose.pitchOffset);
    root.rotation.x = pose.bankAngle;

    // Concentric counter-rotating Astrolabe wheels!
    rearAstro.outer.rotation.z = pose.wheelAngle;
    rearAstro.midRing.rotation.z = -pose.wheelAngle * 1.45;
    rearAstro.midRing.rotation.y = Math.sin(pose.t * 1.6) * 0.24;
    rearAstro.innerRing.rotation.z = pose.wheelAngle * 2.2;

    frontAstro.outer.rotation.z = pose.wheelAngle;
    frontAstro.midRing.rotation.z = -pose.wheelAngle * 1.45;
    frontAstro.midRing.rotation.y = -Math.sin(pose.t * 1.6) * 0.24;
    frontAstro.innerRing.rotation.z = pose.wheelAngle * 2.2;

    crankGroup.rotation.z = pose.crankAngle;
    bodyGroup.position.y = pose.cadenceBob;
    headGroup.rotation.z = pose.headNod;
    pouchGroup.rotation.z = pose.pouchBob;

    // Majestic flapping spread origami wings with outer wingtip phase lag!
    const spread = Math.max(0.75, pose.wingSpread);
    const flapMain = Math.sin(pose.t * 3.8) * 0.26;
    const flapTip = Math.sin(pose.t * 3.8 - 0.65) * 0.28;
    // spread lifts UP (+Y) & OUT (±Z), sweeping back gracefully!
    leftWing.rootPivot.rotation.x = -0.22 - spread * 0.18 - flapMain;
    rightWing.rootPivot.rotation.x = 0.22 + spread * 0.18 + flapMain;
    leftWing.tipGroup.rotation.x = -0.10 - flapTip;
    rightWing.tipGroup.rotation.x = 0.10 + flapTip;

    // 2-Bone IK faceted golden legs
    orientBone(leftLeg.thigh, pose.hipX, pose.hipY, 0.11, pose.leftIK.x, pose.leftIK.y, 0.125);
    orientBone(leftLeg.shin, pose.leftIK.x, pose.leftIK.y, 0.125, pose.leftPedal.x, pose.leftPedal.y, pose.leftPedal.z);
    leftLeg.foot.position.set(pose.leftPedal.x + 0.06, pose.leftPedal.y + 0.015, pose.leftPedal.z);

    orientBone(rightLeg.thigh, pose.hipX, pose.hipY, -0.11, pose.rightIK.x, pose.rightIK.y, -0.125);
    orientBone(rightLeg.shin, pose.rightIK.x, pose.rightIK.y, -0.125, pose.rightPedal.x, pose.rightPedal.y, pose.rightPedal.z);
    rightLeg.foot.position.set(pose.rightPedal.x + 0.06, pose.rightPedal.y + 0.015, pose.rightPedal.z);

    // Sharp pleated crimson paper scarf wave
    const sPos = scarfGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const bx = scarfBase[i * 3];
      const by = scarfBase[i * 3 + 1];
      const u = clamp((0.56 - bx) / 1.12, 0, 1);
      const zig = (Math.floor(u * 12) % 2 === 0 ? 0.025 : -0.025);
      const wy = Math.sin(pose.t * 6.2 - u * 4.8) * (0.03 + u * 0.12) + zig;
      const wz = Math.cos(pose.t * 4.6 - u * 4.0) * 0.09 * u;
      sPos.setXYZ(i, bx, by + wy + u * 0.08, wz);
    }
    sPos.needsUpdate = true;
    scarfGeo.computeVertexNormals();
  }

  return { root, update };
}
