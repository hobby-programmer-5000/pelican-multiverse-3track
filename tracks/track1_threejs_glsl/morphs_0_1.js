import * as THREE from 'three';
import { mulberry32, clamp, lerp, RIG_SPEC } from './utils.js';

function orientSegment(mesh, x1, y1, z1, x2, y2, z2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const len = Math.max(1e-4, Math.sqrt(dx * dx + dy * dy + dz * dz));
  mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
  mesh.scale.set(1, len, 1);
  const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
}

// ============================================================================
// MORPH 0: PURE GLOWING BLUEPRINT CAD WIREFRAME PELICAN + 3D FOURIER EPICYCLES
// Zero opaque filled spheres! Pure luminous electric-cyan schematic edges,
// contour drafting ribs, amber goggles/kettle, vermilion wireframe scarf,
// rotating 3D Fourier epicycles, and CAD measurement arcs!
// ============================================================================
export function createMorph0BlueprintRig() {
  const root = new THREE.Group();
  root.name = 'Morph0_BlueprintCAD';

  const cyanBright = new THREE.LineBasicMaterial({ color: new THREE.Color(0.24, 1.25, 1.58), transparent: true, opacity: 0.96 });
  const cyanMid = new THREE.LineBasicMaterial({ color: new THREE.Color(0.14, 0.82, 1.15), transparent: true, opacity: 0.72 });
  const cyanDim = new THREE.LineBasicMaterial({ color: new THREE.Color(0.08, 0.48, 0.74), transparent: true, opacity: 0.44 });
  const amberWire = new THREE.LineBasicMaterial({ color: new THREE.Color(1.42, 0.92, 0.24), transparent: true, opacity: 0.95 });
  const scarfWire = new THREE.LineBasicMaterial({ color: new THREE.Color(1.52, 0.36, 0.20), transparent: true, opacity: 0.95 });
  const goldArcMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.45, 1.08, 1.28), transparent: true, opacity: 0.62 });

  function makeCADWire(geo, mat = cyanBright, thresholdDeg = 12) {
    return new THREE.LineSegments(new THREE.EdgesGeometry(geo, thresholdDeg), mat);
  }
  function makeCADGridWire(geo, mat = cyanMid) {
    return new THREE.LineSegments(new THREE.WireframeGeometry(geo), mat);
  }
  function makeTubeWire(p1, p2, radius = 0.015, mat = cyanBright) {
    const d = new THREE.Vector3().subVectors(p2, p1);
    const len = d.length();
    const g = new THREE.CylinderGeometry(radius, radius, len, 6, 1, true);
    const lines = makeCADWire(g, mat, 25);
    lines.position.copy(p1).add(p2).multiplyScalar(0.5);
    lines.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    return lines;
  }

  // --- BICYCLE WIREFRAME ASSEMBLY ---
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

  bikeGroup.add(makeTubeWire(seatCluster, headTop, 0.016, cyanBright));
  bikeGroup.add(makeTubeWire(bb, headBot, 0.018, cyanBright));
  bikeGroup.add(makeTubeWire(bb, seatTop, 0.016, cyanBright));
  bikeGroup.add(makeTubeWire(headBot, headTop, 0.019, cyanBright));
  bikeGroup.add(makeTubeWire(headTop, stemTop, 0.014, cyanBright));
  for (const s of [-1, 1]) {
    bikeGroup.add(makeTubeWire(bb.clone().setZ(s * 0.03), rA.clone().setZ(s * 0.05), 0.010, cyanMid));
    bikeGroup.add(makeTubeWire(seatCluster.clone().setZ(s * 0.025), rA.clone().setZ(s * 0.05), 0.009, cyanMid));
    bikeGroup.add(makeTubeWire(headBot.clone().setZ(s * 0.03), fA.clone().setZ(s * 0.05), 0.011, cyanBright));
  }

  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.96, -0.22),
    new THREE.Vector3(0.35, 1.00, -0.12),
    stemTop.clone(),
    new THREE.Vector3(0.35, 1.00, 0.12),
    new THREE.Vector3(0.24, 0.96, 0.22),
  ]);
  bikeGroup.add(makeCADGridWire(new THREE.TubeGeometry(barCurve, 18, 0.012, 6, false), cyanBright));

  const lamp = makeCADGridWire(new THREE.CylinderGeometry(0.032, 0.044, 0.09, 10, 2), cyanBright);
  lamp.rotation.z = -Math.PI / 2;
  lamp.position.set(0.45, 0.82, 0);
  bikeGroup.add(lamp);

  const saddle = makeCADGridWire(new THREE.SphereGeometry(0.11, 8, 5), cyanBright);
  saddle.scale.set(1.3, 0.35, 0.72);
  saddle.position.set(-0.26, 0.94, 0);
  bikeGroup.add(saddle);

  // Rear luggage rack + Amber wireframe Thermos Jar
  bikeGroup.add(makeTubeWire(new THREE.Vector3(-0.76, 0.72, 0.07), new THREE.Vector3(-0.28, 0.72, 0.07), 0.008, cyanMid));
  bikeGroup.add(makeTubeWire(new THREE.Vector3(-0.76, 0.72, -0.07), new THREE.Vector3(-0.28, 0.72, -0.07), 0.008, cyanMid));
  bikeGroup.add(makeTubeWire(new THREE.Vector3(-0.70, 0.72, 0.06), rA.clone().setZ(0.06), 0.007, cyanDim));
  bikeGroup.add(makeTubeWire(new THREE.Vector3(-0.70, 0.72, -0.06), rA.clone().setZ(-0.06), 0.007, cyanDim));

  const jarProfile = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.085, 0.0), new THREE.Vector2(0.09, 0.16),
    new THREE.Vector2(0.068, 0.21), new THREE.Vector2(0.055, 0.245), new THREE.Vector2(0.0, 0.245),
  ];
  const jarWire = makeCADGridWire(new THREE.LatheGeometry(jarProfile, 12), amberWire);
  jarWire.position.set(-0.56, 0.72, 0);
  bikeGroup.add(jarWire);

  const rearFender = makeCADGridWire(new THREE.TorusGeometry(RIG_SPEC.wheelRadius + 0.036, 0.012, 4, 24, Math.PI * 0.92), cyanMid);
  rearFender.position.copy(rA); rearFender.rotation.z = Math.PI * 0.32;
  bikeGroup.add(rearFender);

  const frontFender = makeCADGridWire(new THREE.TorusGeometry(RIG_SPEC.wheelRadius + 0.036, 0.012, 4, 22, Math.PI * 0.75), cyanMid);
  frontFender.position.copy(fA); frontFender.rotation.z = Math.PI * 0.25;
  bikeGroup.add(frontFender);

  function makeCADWheel() {
    const wg = new THREE.Group();
    wg.add(makeCADGridWire(new THREE.TorusGeometry(RIG_SPEC.wheelRadius, RIG_SPEC.tireTube, 6, 40), cyanBright));
    wg.add(makeCADWire(new THREE.TorusGeometry(RIG_SPEC.wheelRadius - 0.030, 0.008, 4, 36), cyanMid, 10));
    wg.add(makeCADGridWire(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 10, 1), cyanBright));
    const spokePts = [];
    for (let i = 0; i < RIG_SPEC.spokes; i++) {
      const a0 = (i / RIG_SPEC.spokes) * Math.PI * 2;
      const a1 = a0 + (i % 2 === 0 ? 0.24 : -0.24);
      const zHub = (i % 2 === 0 ? 0.036 : -0.036);
      spokePts.push(
        Math.cos(a0) * 0.028, Math.sin(a0) * 0.028, zHub,
        Math.cos(a1) * (RIG_SPEC.wheelRadius - 0.032), Math.sin(a1) * (RIG_SPEC.wheelRadius - 0.032), 0
      );
    }
    const spokeGeo = new THREE.BufferGeometry();
    spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokePts, 3));
    wg.add(new THREE.LineSegments(spokeGeo, cyanDim));
    return wg;
  }

  const rearWheel = makeCADWheel(); rearWheel.position.copy(rA); bikeGroup.add(rearWheel);
  const frontWheel = makeCADWheel(); frontWheel.position.copy(fA); bikeGroup.add(frontWheel);

  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bb);
  bikeGroup.add(crankGroup);
  crankGroup.add(makeCADWire(new THREE.TorusGeometry(0.11, 0.008, 4, 28), cyanBright, 5));
  crankGroup.add(makeCADWire(new THREE.TorusGeometry(0.085, 0.005, 4, 24), cyanMid, 5));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    crankGroup.add(makeTubeWire(new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0), 0.005, cyanMid));
  }
  crankGroup.add(makeTubeWire(new THREE.Vector3(0, 0, 0.06), new THREE.Vector3(RIG_SPEC.crankLen, 0, 0.08), 0.009, cyanBright));
  crankGroup.add(makeTubeWire(new THREE.Vector3(0, 0, -0.06), new THREE.Vector3(-RIG_SPEC.crankLen, 0, -0.08), 0.009, cyanBright));

  const chainGeo = new THREE.BufferGeometry();
  chainGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    rA.x, rA.y + 0.042, 0.04, bb.x, bb.y + 0.108, 0.04,
    rA.x, rA.y - 0.042, 0.04, bb.x, bb.y - 0.108, 0.04,
  ], 3));
  bikeGroup.add(new THREE.LineSegments(chainGeo, cyanMid));

  // --- PELICAN WIREFRAME ANATOMY (Pure CAD Ribs & Lofted Wireframe — ZERO solid fills!) ---
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const torsoPts = [
    new THREE.Vector2(0.002, -0.44), new THREE.Vector2(0.10, -0.38), new THREE.Vector2(0.19, -0.25),
    new THREE.Vector2(0.25, -0.06), new THREE.Vector2(0.26, 0.12), new THREE.Vector2(0.22, 0.27),
    new THREE.Vector2(0.14, 0.37), new THREE.Vector2(0.002, 0.42),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  torsoGeo.rotateZ(-Math.PI * 0.42);
  torsoGeo.scale(1.06, 0.90, 0.78);
  const torsoWire = makeCADGridWire(torsoGeo, cyanBright);
  torsoWire.position.set(-0.14, 1.15, 0);
  bodyGroup.add(torsoWire);

  for (let i = -2; i <= 2; i++) {
    const fGeo = new THREE.ConeGeometry(0.042, 0.28, 4, 2);
    fGeo.rotateZ(Math.PI * 0.62 + i * 0.08);
    const fWire = makeCADGridWire(fGeo, cyanMid);
    fWire.position.set(-0.56, 1.07 + i * 0.015, i * 0.036);
    bodyGroup.add(fWire);
  }

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 1.24, 0),
    new THREE.Vector3(0.18, 1.38, 0),
    new THREE.Vector3(0.16, 1.56, 0),
    new THREE.Vector3(0.10, 1.70, 0),
  ]);
  bodyGroup.add(makeCADGridWire(new THREE.TubeGeometry(neckCurve, 14, 0.095, 10, false), cyanBright));

  const headGroup = new THREE.Group();
  headGroup.position.set(0.10, 1.72, 0);
  bodyGroup.add(headGroup);

  const headWire = makeCADGridWire(new THREE.SphereGeometry(0.125, 12, 8), cyanBright);
  headWire.scale.set(1.15, 1.0, 0.88);
  headGroup.add(headWire);

  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.03, 0),
    new THREE.Vector3(0.28, -0.02, 0),
    new THREE.Vector3(0.48, -0.10, 0),
    new THREE.Vector3(0.56, -0.15, 0),
  ]);
  const upperBeakGeo = new THREE.TubeGeometry(beakCurve, 12, 0.042, 7, false);
  const ubPos = upperBeakGeo.attributes.position;
  for (let i = 0; i < ubPos.count; i++) {
    const x = ubPos.getX(i);
    const u = clamp((x - 0.08) / 0.48, 0, 1);
    const taper = lerp(1.0, 0.18, u);
    const cy = lerp(0.03, -0.15, u);
    ubPos.setY(i, cy + (ubPos.getY(i) - cy) * taper * 0.72);
    ubPos.setZ(i, ubPos.getZ(i) * taper);
  }
  headGroup.add(makeCADGridWire(upperBeakGeo, cyanBright));

  const pouchGroup = new THREE.Group();
  headGroup.add(pouchGroup);
  const pouchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, -0.04, 0),
    new THREE.Vector3(0.22, -0.18, 0),
    new THREE.Vector3(0.42, -0.19, 0),
    new THREE.Vector3(0.54, -0.15, 0),
  ]);
  const pouchGeo = new THREE.TubeGeometry(pouchCurve, 12, 0.062, 7, false);
  const pPos = pouchGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const u = clamp((x - 0.06) / 0.48, 0, 1);
    const bulge = Math.sin(u * Math.PI) * 1.25 + 0.15;
    pPos.setZ(i, pPos.getZ(i) * bulge * 0.85);
  }
  pouchGroup.add(makeCADGridWire(pouchGeo, cyanMid));

  // Warm Amber Wireframe Aviator Goggles
  const goggleBand = makeCADWire(new THREE.TorusGeometry(0.132, 0.014, 5, 18), amberWire, 10);
  goggleBand.rotation.x = Math.PI / 2;
  goggleBand.rotation.y = 0.25;
  goggleBand.position.set(0.0, 0.055, 0);
  headGroup.add(goggleBand);
  for (const s of [-1, 1]) {
    const lens = makeCADGridWire(new THREE.CylinderGeometry(0.048, 0.048, 0.028, 12, 1), amberWire);
    lens.rotation.x = Math.PI / 2;
    lens.rotation.z = -0.35 * s;
    lens.position.set(0.075, 0.06, s * 0.075);
    headGroup.add(lens);
  }

  function makeCADWing(sideSign) {
    const wg = new THREE.Group();
    wg.position.set(-0.08, 1.20, sideSign * 0.18);
    for (let i = 0; i < 7; i++) {
      const len = 0.34 + i * 0.032;
      const g = new THREE.ConeGeometry(0.055, len, 4, 3);
      g.rotateZ(Math.PI * 0.56 + i * 0.045);
      const fw = makeCADGridWire(g, i > 3 ? cyanBright : cyanMid);
      fw.position.set(-0.18 - i * 0.032, -0.02 - i * 0.022, sideSign * (0.02 + i * 0.008));
      wg.add(fw);
    }
    return wg;
  }
  const leftWing = makeCADWing(1);
  const rightWing = makeCADWing(-1);
  bodyGroup.add(leftWing, rightWing);

  // Flowing Vermilion Wireframe Scarf
  const scarfSegs = 14;
  const scarfVerts = new Float32Array((scarfSegs + 1) * 2 * 3);
  const scarfIndices = [];
  for (let i = 0; i < scarfSegs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    scarfIndices.push(a, c, b, d, a, b, a, d);
  }
  scarfIndices.push(scarfSegs * 2, scarfSegs * 2 + 1);
  const scarfGeo = new THREE.BufferGeometry();
  scarfGeo.setAttribute('position', new THREE.BufferAttribute(scarfVerts, 3));
  scarfGeo.setIndex(scarfIndices);
  bodyGroup.add(new THREE.LineSegments(scarfGeo, scarfWire));

  // 2-Bone IK Wireframe Legs + Webbed Feet
  function makeCADLeg() {
    const thigh = makeCADGridWire(new THREE.CylinderGeometry(0.026, 0.018, 1, 6, 2), cyanBright);
    const shin = makeCADGridWire(new THREE.CylinderGeometry(0.018, 0.014, 1, 6, 2), cyanBright);
    const footGeo = new THREE.ConeGeometry(0.075, 0.18, 4, 2);
    footGeo.rotateZ(-Math.PI / 2);
    const foot = makeCADGridWire(footGeo, cyanBright);
    return { thigh, shin, foot };
  }
  const leftLeg = makeCADLeg();
  const rightLeg = makeCADLeg();
  root.add(leftLeg.thigh, leftLeg.shin, leftLeg.foot, rightLeg.thigh, rightLeg.shin, rightLeg.foot);

  // --- ROTATING 3D FOURIER EPICYCLES & BLUEPRINT MEASUREMENT ARCS ---
  const cadOverlays = new THREE.Group();
  root.add(cadOverlays);

  function makeEpicycleChain(centerX, centerY, centerZ, radii, speedMult) {
    const chain = { group: new THREE.Group(), rings: [], speedMult };
    chain.group.position.set(centerX, centerY, centerZ);
    let parent = chain.group;
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      const holder = new THREE.Group();
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(
          Array.from({ length: 48 }, (_, k) => {
            const a = (k / 48) * Math.PI * 2;
            return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
          })
        ),
        i === 0 ? cyanBright : i === 1 ? amberWire : cyanMid
      );
      holder.add(ring);
      holder.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(r, 0, 0)]),
        i === 1 ? amberWire : cyanBright
      ));
      const node = makeCADWire(new THREE.OctahedronGeometry(0.018, 0), cyanBright, 1);
      node.position.set(r, 0, 0);
      holder.add(node);

      parent.add(holder);
      chain.rings.push(holder);
      const nextAnchor = new THREE.Group();
      nextAnchor.position.set(r, 0, 0);
      holder.add(nextAnchor);
      parent = nextAnchor;
    }
    return chain;
  }

  const epiFront = makeEpicycleChain(fA.x, fA.y, 0.14, [0.46, 0.18, 0.075], 1.0);
  const epiCrank = makeEpicycleChain(bb.x, bb.y, -0.14, [0.28, 0.11, 0.045], -1.6);
  const epiBeak = makeEpicycleChain(0.44, 1.66, 0.12, [0.22, 0.09, 0.04], 2.1);
  cadOverlays.add(epiFront.group, epiCrank.group, epiBeak.group);

  const measPts = [];
  for (let i = 0; i < 36; i++) {
    const a0 = -Math.PI * 0.45 + (i / 36) * Math.PI * 1.15;
    const a1 = -Math.PI * 0.45 + ((i + 0.7) / 36) * Math.PI * 1.15;
    measPts.push(
      fA.x + Math.cos(a0) * 0.56, fA.y + Math.sin(a0) * 0.56, -0.06,
      fA.x + Math.cos(a1) * 0.56, fA.y + Math.sin(a1) * 0.56, -0.06
    );
  }
  measPts.push(
    rA.x, -0.08, 0, fA.x, -0.08, 0,
    rA.x, 0.02, 0, rA.x, -0.13, 0,
    fA.x, 0.02, 0, fA.x, -0.13, 0,
    -0.98, 0.0, 0, -0.98, 1.84, 0,
    -1.04, 0.0, 0, -0.90, 0.0, 0,
    -1.04, 1.84, 0, -0.90, 1.84, 0,
    0.16, 1.94, 0, 0.68, 1.64, 0,
    0.10, 1.82, 0, 0.18, 1.98, 0,
    0.64, 1.54, 0, 0.70, 1.68, 0
  );
  const measGeo = new THREE.BufferGeometry();
  measGeo.setAttribute('position', new THREE.Float32BufferAttribute(measPts, 3));
  cadOverlays.add(new THREE.LineSegments(measGeo, goldArcMat));

  function makeCADLabel(text, x, y, z, widthM = 0.62, rotZ = 0) {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 72;
    const ctx = c.getContext('2d');
    ctx.font = '600 28px Consolas, monospace';
    ctx.fillStyle = '#58F0FF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 192, 36);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(widthM, widthM * (72 / 384)),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.rotation.z = rotZ;
    return m;
  }
  cadOverlays.add(
    makeCADLabel('Ø 680 mm  WHEELBASE 1040 mm', 0.0, -0.16, 0.02, 1.05, 0),
    makeCADLabel('BEAK 460 mm', 0.46, 1.87, 0.02, 0.56, -0.50),
    makeCADLabel('H = 1720 mm', -1.16, 0.92, 0.02, 0.54, Math.PI / 2),
    makeCADLabel('ROTATIONAL VECTOR · 52T/18T', 0.96, 0.80, 0.02, 0.85, 0)
  );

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

    leftWing.rotation.x = -pose.wingSpread * 0.55 - pose.flapAngle;
    rightWing.rotation.x = pose.wingSpread * 0.55 + pose.flapAngle;

    orientSegment(leftLeg.thigh, pose.hipX, pose.hipY, 0.11, pose.leftIK.x, pose.leftIK.y, 0.125);
    orientSegment(leftLeg.shin, pose.leftIK.x, pose.leftIK.y, 0.125, pose.leftPedal.x, pose.leftPedal.y, pose.leftPedal.z);
    leftLeg.foot.position.set(pose.leftPedal.x + 0.06, pose.leftPedal.y + 0.015, pose.leftPedal.z);

    orientSegment(rightLeg.thigh, pose.hipX, pose.hipY, -0.11, pose.rightIK.x, pose.rightIK.y, -0.125);
    orientSegment(rightLeg.shin, pose.rightIK.x, pose.rightIK.y, -0.125, pose.rightPedal.x, pose.rightPedal.y, pose.rightPedal.z);
    rightLeg.foot.position.set(pose.rightPedal.x + 0.06, pose.rightPedal.y + 0.015, pose.rightPedal.z);

    const pos = scarfGeo.attributes.position;
    for (let i = 0; i <= scarfSegs; i++) {
      const u = i / scarfSegs;
      const sx = 0.08 - u * 0.92;
      const wave = Math.sin(pose.t * 6.8 - u * 5.2) * (0.04 + u * 0.09);
      const sy = 1.44 + Math.sin(u * 2.4) * 0.08 + wave;
      const sz = Math.cos(pose.t * 4.5 - u * 4.0) * 0.06 * u;
      const halfH = lerp(0.036, 0.072, u);
      pos.setXYZ(i * 2, sx, sy + halfH, sz + 0.02);
      pos.setXYZ(i * 2 + 1, sx, sy - halfH, sz - 0.02);
    }
    pos.needsUpdate = true;

    const spinT = Math.max(0, pose.t - 0.65);
    for (const chain of [epiFront, epiCrank, epiBeak]) {
      chain.rings.forEach((r, idx) => {
        const harm = idx === 0 ? 1 : idx === 1 ? -2.5 : 4.2;
        r.rotation.z = spinT * chain.speedMult * harm * 1.45;
      });
    }
    epiFront.group.rotation.y = Math.sin(pose.t * 0.7) * 0.22;
    epiBeak.group.rotation.y = -Math.sin(pose.t * 0.9) * 0.28;
  }

  return { root, update };
}

// ============================================================================
// MORPH 1: 2D HAND-DRAWN WATERCOLOR / INK SKETCHBOOK CUTOUT RIG (12fps CADENCE!)
// High-resolution procedural 2D Canvas-painted illustration sprites with genuine
// hand-inked wobbly Bezier contours, black pen cross-hatching, and translucent
// cream/ochre/vermilion watercolor pigment bleed!
// ============================================================================
function drawWobblyPath(ctx, pts, closed, rng, strokeStyle = '#2B231E', lineWidth = 4.2) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    const jitter = pass === 0 ? 1.8 : 2.8;
    ctx.globalAlpha = pass === 0 ? 0.94 : 0.42;
    ctx.lineWidth = pass === 0 ? lineWidth : lineWidth * 0.55;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const jx = (rng() - 0.5) * jitter;
      const jy = (rng() - 0.5) * jitter;
      if (i === 0) ctx.moveTo(p[0] + jx, p[1] + jy);
      else ctx.lineTo(p[0] + jx, p[1] + jy);
    }
    if (closed) ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function fillWatercolorBlob(ctx, buildPath, baseHex, edgeHex, rng) {
  ctx.save();
  buildPath(ctx);
  ctx.clip();
  ctx.fillStyle = baseHex;
  ctx.globalAlpha = 0.90;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let i = 0; i < 18; i++) {
    const cx = rng() * ctx.canvas.width;
    const cy = rng() * ctx.canvas.height;
    const rad = 30 + rng() * 140;
    const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    g.addColorStop(0, i % 2 === 0 ? baseHex : edgeHex);
    g.addColorStop(1, 'rgba(245, 234, 214, 0)');
    ctx.globalAlpha = 0.18 + rng() * 0.14;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
  }
  buildPath(ctx);
  ctx.strokeStyle = edgeHex;
  ctx.globalAlpha = 0.44;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();
}

function drawCrossHatch(ctx, buildClip, x0, y0, w, h, spacing, angleRad, alpha = 0.36) {
  ctx.save();
  buildClip(ctx);
  ctx.clip();
  ctx.translate(x0 + w * 0.5, y0 + h * 0.5);
  ctx.rotate(angleRad);
  ctx.strokeStyle = '#2B231E';
  ctx.lineWidth = 1.65;
  ctx.globalAlpha = alpha;
  const diag = Math.hypot(w, h);
  ctx.beginPath();
  for (let x = -diag * 0.6; x <= diag * 0.6; x += spacing) {
    ctx.moveTo(x, -diag * 0.6);
    ctx.lineTo(x + 4, diag * 0.6);
  }
  ctx.stroke();
  ctx.restore();
}

function makeSpritePlane(canvas, worldW, worldH, pivotOffsetX = 0, pivotOffsetY = 0) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.02,
    toneMapped: false, // preserves crisp warm watercolor cream!
    side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(worldW, worldH);
  geo.translate(pivotOffsetX, pivotOffsetY, 0);
  return { mesh: new THREE.Mesh(geo, mat), mat, tex };
}

function paintWatercolorWheelCanvas(seed) {
  const rng = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, rOuter = 224, rInner = 196;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2, true);
  ctx.fillStyle = '#4B4138';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#241D18';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#D8C9B0'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, rInner - 5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#241D18'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(cx, cy, rInner - 10, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const a2 = a + (i % 2 === 0 ? 0.14 : -0.14);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
    ctx.quadraticCurveTo(
      cx + Math.cos((a + a2) * 0.5) * 100 + (rng() - 0.5) * 4,
      cy + Math.sin((a + a2) * 0.5) * 100 + (rng() - 0.5) * 4,
      cx + Math.cos(a2) * (rInner - 10),
      cy + Math.sin(a2) * (rInner - 10)
    );
    ctx.stroke();
  }

  ctx.fillStyle = '#C99B4A';
  ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#241D18'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#F5EAD6';
  ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return c;
}

function paintWatercolorBikeFrameCanvas() {
  const rng = mulberry32(4102);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 768;
  const ctx = c.getContext('2d');
  const toPx = (wx, wy) => [((wx + 1.05) / 2.10) * 1024, (1.0 - (wy + 0.08) / 1.58) * 768];

  const drawInkTube = (p1, p2, w = 13, fill = '#5C4D40') => {
    const a = toPx(p1[0], p1[1]);
    const b = toPx(p2[0], p2[1]);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = w + 6;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = '#9E8C78'; ctx.lineWidth = w * 0.25;
    ctx.beginPath(); ctx.moveTo(a[0], a[1] - 2); ctx.lineTo(b[0], b[1] - 2); ctx.stroke();
    ctx.restore();
  };

  const drawFender = (axle, r, startA, endA) => {
    const p = toPx(axle[0], axle[1]);
    const pxR = (r / 2.10) * 1024;
    ctx.save();
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(p[0], p[1], pxR, startA, endA); ctx.stroke();
    ctx.strokeStyle = '#4B3F35'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(p[0], p[1], pxR, startA, endA); ctx.stroke();
    ctx.restore();
  };
  drawFender(RIG_SPEC.rearAxle, 0.375, Math.PI * 0.92, Math.PI * 1.78);
  drawFender(RIG_SPEC.frontAxle, 0.375, Math.PI * 1.18, Math.PI * 1.88);

  drawInkTube([-0.78, 0.72], [-0.26, 0.72], 7, '#4B4036');
  drawInkTube([-0.72, 0.72], RIG_SPEC.rearAxle, 6, '#4B4036');

  // Hand-Inked Brass Kettle on Rear Rack
  const kp = toPx(-0.56, 0.73);
  ctx.save();
  const buildKettle = (cx) => {
    cx.beginPath();
    cx.moveTo(kp[0] - 34, kp[1]);
    cx.lineTo(kp[0] - 32, kp[1] - 78);
    cx.quadraticCurveTo(kp[0], kp[1] - 96, kp[0] + 32, kp[1] - 78);
    cx.lineTo(kp[0] + 34, kp[1]);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildKettle, '#D9AF52', '#8E6723', rng);
  drawCrossHatch(ctx, buildKettle, kp[0] - 34, kp[1] - 90, 26, 90, 7, 0.55, 0.32);
  buildKettle(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(kp[0] - 32, kp[1] - 42);
  ctx.quadraticCurveTo(kp[0] - 58, kp[1] - 52, kp[0] - 60, kp[1] - 78);
  ctx.lineWidth = 9; ctx.strokeStyle = '#261F1A'; ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = '#D9AF52'; ctx.stroke();
  ctx.beginPath();
  ctx.arc(kp[0], kp[1] - 88, 22, Math.PI, 0);
  ctx.lineWidth = 4.5; ctx.strokeStyle = '#261F1A'; ctx.stroke();
  ctx.restore();

  drawInkTube(RIG_SPEC.rearAxle, RIG_SPEC.bottomBracket, 9, '#57493D');
  drawInkTube(RIG_SPEC.rearAxle, [-0.21, 0.80], 8, '#57493D');
  drawInkTube(RIG_SPEC.bottomBracket, RIG_SPEC.seatPostTop, 12, '#625144');
  drawInkTube(RIG_SPEC.bottomBracket, RIG_SPEC.headTubeBot, 13, '#625144');
  drawInkTube([-0.21, 0.80], RIG_SPEC.headTubeTop, 12, '#625144');
  drawInkTube(RIG_SPEC.headTubeBot, RIG_SPEC.headTubeTop, 14, '#514338');
  drawInkTube(RIG_SPEC.headTubeBot, RIG_SPEC.frontAxle, 10, '#57493D');
  drawInkTube(RIG_SPEC.headTubeTop, [0.33, 0.99], 10, '#57493D');
  drawInkTube([0.33, 0.99], [0.22, 0.97], 9, '#3A3028');

  const rP = toPx(RIG_SPEC.rearAxle[0], RIG_SPEC.rearAxle[1]);
  const bP = toPx(RIG_SPEC.bottomBracket[0], RIG_SPEC.bottomBracket[1]);
  ctx.save();
  ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 4; ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(rP[0], rP[1] - 18); ctx.lineTo(bP[0], bP[1] - 44);
  ctx.moveTo(rP[0], rP[1] + 18); ctx.lineTo(bP[0], bP[1] + 44);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#B8A890';
  ctx.beginPath(); ctx.arc(bP[0], bP[1], 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#F5EAD6';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(bP[0] + Math.cos(a) * 26, bP[1] + Math.sin(a) * 26, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  const sp = toPx(-0.26, 0.94);
  ctx.save();
  ctx.fillStyle = '#7A4B2E';
  ctx.beginPath(); ctx.ellipse(sp[0], sp[1], 46, 16, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.restore();

  const lp = toPx(0.44, 0.82);
  ctx.save();
  ctx.fillStyle = '#82776B';
  ctx.beginPath(); ctx.ellipse(lp[0], lp[1], 24, 18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#FFF7D6';
  ctx.beginPath(); ctx.ellipse(lp[0] + 16, lp[1], 9, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();

  return c;
}

function paintWatercolorBodyCanvas() {
  const rng = mulberry32(4109);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 768;
  const ctx = c.getContext('2d');

  const buildBody = (cx) => {
    cx.beginPath();
    cx.moveTo(210, 415);
    cx.lineTo(282, 370);
    cx.lineTo(252, 336);
    cx.quadraticCurveTo(360, 290, 505, 225);
    cx.quadraticCurveTo(615, 195, 678, 255);
    cx.quadraticCurveTo(732, 340, 682, 435);
    cx.quadraticCurveTo(560, 540, 390, 512);
    cx.quadraticCurveTo(280, 488, 210, 415);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildBody, '#FAF1E0', '#D9BE96', rng);
  drawCrossHatch(ctx, buildBody, 250, 400, 420, 150, 8, -0.45, 0.28);
  buildBody(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5.5; ctx.lineJoin = 'round'; ctx.stroke();

  const buildWing = (cx) => {
    cx.beginPath();
    cx.moveTo(420, 315);
    cx.quadraticCurveTo(560, 295, 765, 368);
    cx.quadraticCurveTo(800, 398, 760, 428);
    cx.quadraticCurveTo(705, 456, 650, 436);
    cx.quadraticCurveTo(598, 476, 545, 444);
    cx.quadraticCurveTo(485, 480, 435, 442);
    cx.quadraticCurveTo(370, 462, 358, 395);
    cx.quadraticCurveTo(368, 332, 420, 315);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildWing, '#F6EBD6', '#C8A97E', rng);
  drawCrossHatch(ctx, buildWing, 360, 395, 420, 90, 7, 0.52, 0.34);
  buildWing(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();

  ctx.save();
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 3.2;
  for (const [x1, y1, x2, y2] of [
    [418, 370, 470, 418], [468, 365, 528, 422], [525, 366, 588, 424],
    [584, 370, 646, 420], [642, 374, 704, 416], [696, 376, 756, 408],
  ]) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) * 0.5 + 8, y2 + 12, x2, y2); ctx.stroke();
  }
  ctx.restore();

  const buildCollar = (cx) => {
    cx.beginPath(); cx.ellipse(598, 224, 92, 44, 0.25, 0, Math.PI * 2);
  };
  fillWatercolorBlob(ctx, buildCollar, '#E04F33', '#9E2B19', rng);
  drawCrossHatch(ctx, buildCollar, 520, 215, 160, 55, 7, 0.35, 0.30);
  buildCollar(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4.5; ctx.stroke();
  return c;
}

function paintWatercolorHeadCanvas(isBlinking = false) {
  const rng = mulberry32(4117);
  const c = document.createElement('canvas');
  c.width = 768; c.height = 768;
  const ctx = c.getContext('2d');

  const buildHead = (cx) => {
    cx.beginPath();
    cx.moveTo(222, 625);
    cx.quadraticCurveTo(212, 475, 225, 345);
    cx.quadraticCurveTo(235, 205, 338, 200);
    cx.quadraticCurveTo(435, 205, 442, 305);
    cx.quadraticCurveTo(418, 410, 348, 488);
    cx.quadraticCurveTo(338, 565, 345, 625);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildHead, '#FAF2E1', '#D9BF96', rng);
  buildHead(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();

  const buildPouch = (cx) => {
    cx.beginPath();
    cx.moveTo(352, 336);
    cx.quadraticCurveTo(465, 515, 610, 468);
    cx.quadraticCurveTo(685, 442, 728, 378);
    cx.quadraticCurveTo(560, 370, 352, 336);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildPouch, '#F0A84A', '#C96F24', rng);
  drawCrossHatch(ctx, buildPouch, 380, 380, 290, 120, 8, -0.55, 0.25);
  buildPouch(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();

  const buildUpperBeak = (cx) => {
    cx.beginPath();
    cx.moveTo(382, 272);
    cx.quadraticCurveTo(548, 305, 738, 366);
    cx.quadraticCurveTo(752, 378, 734, 392);
    cx.quadraticCurveTo(558, 362, 355, 336);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildUpperBeak, '#F6C66A', '#D6892E', rng);
  buildUpperBeak(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();

  ctx.beginPath(); ctx.moveTo(348, 326); ctx.quadraticCurveTo(390, 348, 438, 340);
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4; ctx.stroke();

  ctx.save();
  if (!isBlinking) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.ellipse(362, 278, 22, 26, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#231C18';
    ctx.beginPath(); ctx.arc(370, 276, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(374, 271, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(342, 282); ctx.quadraticCurveTo(364, 294, 384, 278); ctx.stroke();
  }
  ctx.restore();

  const buildCap = (cx) => {
    cx.beginPath();
    cx.moveTo(222, 325);
    cx.quadraticCurveTo(188, 232, 268, 174);
    cx.quadraticCurveTo(368, 146, 422, 218);
    cx.quadraticCurveTo(362, 224, 315, 252);
    cx.quadraticCurveTo(286, 305, 256, 336);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, buildCap, '#9E7348', '#603E22', rng);
  drawCrossHatch(ctx, buildCap, 200, 170, 130, 160, 8, 0.4, 0.30);
  buildCap(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();

  drawWobblyPath(ctx, [[226, 322], [176, 334], [142, 318]], false, rng, '#5E3D22', 8);
  drawWobblyPath(ctx, [[226, 322], [176, 334], [142, 318]], false, rng, '#261F1A', 3);

  ctx.save();
  ctx.fillStyle = '#C99646';
  ctx.beginPath(); ctx.ellipse(358, 198, 44, 32, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.fillStyle = '#DCECF5';
  ctx.beginPath(); ctx.ellipse(362, 198, 28, 20, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.ellipse(354, 190, 9, 5, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return c;
}

function paintWatercolorLegSegment(isShinWithFoot = false) {
  const rng = mulberry32(isShinWithFoot ? 4125 : 4122);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  if (!isShinWithFoot) {
    const build = (cx) => {
      cx.beginPath(); cx.moveTo(106, 30); cx.lineTo(150, 30); cx.lineTo(142, 480); cx.lineTo(114, 480); cx.closePath();
    };
    fillWatercolorBlob(ctx, build, '#E8A44E', '#B56B24', rng);
    build(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 6; ctx.stroke();
  } else {
    const build = (cx) => {
      cx.beginPath();
      cx.moveTo(112, 24); cx.lineTo(144, 24); cx.lineTo(140, 420);
      cx.lineTo(242, 456);
      cx.quadraticCurveTo(212, 476, 178, 486);
      cx.quadraticCurveTo(138, 496, 94, 478);
      cx.lineTo(112, 420); cx.closePath();
    };
    fillWatercolorBlob(ctx, build, '#E8A44E', '#B56B24', rng);
    build(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(136, 434); ctx.lineTo(222, 458); ctx.moveTo(130, 444); ctx.lineTo(188, 480);
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4; ctx.stroke();
  }
  return c;
}

function paintWatercolorScarfCanvas() {
  const rng = mulberry32(4133);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const ctx = c.getContext('2d');
  const build = (cx) => {
    cx.beginPath();
    cx.moveTo(490, 56);
    cx.quadraticCurveTo(260, 44, 42, 34);
    cx.lineTo(68, 72); cx.lineTo(28, 96); cx.lineTo(68, 122); cx.lineTo(36, 154);
    cx.quadraticCurveTo(260, 140, 490, 134);
    cx.closePath();
  };
  fillWatercolorBlob(ctx, build, '#E25034', '#A12615', rng);
  drawCrossHatch(ctx, build, 80, 95, 390, 60, 9, 0.35, 0.28);
  build(ctx); ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 5; ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = '#E04F33'; ctx.globalAlpha = 0.65;
    ctx.beginPath(); ctx.arc(10 + rng() * 55, 25 + rng() * 140, 2 + rng() * 4.5, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}

export function createMorph1SketchbookRig() {
  const root = new THREE.Group();
  root.name = 'Morph1_WatercolorSketchbook';

  const rearWheelSpr = makeSpritePlane(paintWatercolorWheelCanvas(501), 0.78, 0.78);
  rearWheelSpr.mesh.position.set(RIG_SPEC.rearAxle[0], RIG_SPEC.rearAxle[1], -0.025);
  root.add(rearWheelSpr.mesh);

  const frontWheelSpr = makeSpritePlane(paintWatercolorWheelCanvas(502), 0.78, 0.78);
  frontWheelSpr.mesh.position.set(RIG_SPEC.frontAxle[0], RIG_SPEC.frontAxle[1], -0.015);
  root.add(frontWheelSpr.mesh);

  const frameSpr = makeSpritePlane(paintWatercolorBikeFrameCanvas(), 2.10, 1.58, 0.0, 0.71);
  root.add(frameSpr.mesh);

  function makeInkedCrank(zOff) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(28, 48); ctx.lineTo(196, 48); ctx.stroke();
    ctx.strokeStyle = '#9D8E7E'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(28, 48); ctx.lineTo(196, 48); ctx.stroke();
    ctx.fillStyle = '#3B322C'; ctx.fillRect(184, 30, 56, 36);
    ctx.strokeStyle = '#261F1A'; ctx.lineWidth = 4; ctx.strokeRect(184, 30, 56, 36);
    const spr = makeSpritePlane(c, 0.26, 0.095, 0.095, 0);
    spr.mesh.position.set(RIG_SPEC.bottomBracket[0], RIG_SPEC.bottomBracket[1], zOff);
    return spr.mesh;
  }
  const farCrank = makeInkedCrank(-0.045);
  const nearCrank = makeInkedCrank(0.068);
  root.add(farCrank, nearCrank);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const bodySpr = makeSpritePlane(paintWatercolorBodyCanvas(), 1.36, 1.02, 0, 0);
  bodySpr.mesh.position.set(-0.08, 1.15, 0.024);
  bodyGroup.add(bodySpr.mesh);

  const headOpenTex = new THREE.CanvasTexture(paintWatercolorHeadCanvas(false));
  headOpenTex.colorSpace = THREE.SRGBColorSpace;
  const headBlinkTex = new THREE.CanvasTexture(paintWatercolorHeadCanvas(true));
  headBlinkTex.colorSpace = THREE.SRGBColorSpace;
  const headMat = new THREE.MeshBasicMaterial({
    map: headOpenTex,
    transparent: true,
    alphaTest: 0.02,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const headGeo = new THREE.PlaneGeometry(0.90, 0.90);
  headGeo.translate(0.14, 0.20, 0);
  const headMesh = new THREE.Mesh(headGeo, headMat);
  // Placed cleanly at z=0.015 right behind the vermilion scarf neck-wrap on bodySpr (z=0.024)!
  headMesh.position.set(0.05, 1.34, 0.015);
  bodyGroup.add(headMesh);

  const scarfTex = new THREE.CanvasTexture(paintWatercolorScarfCanvas());
  scarfTex.colorSpace = THREE.SRGBColorSpace;
  const scarfGeo = new THREE.PlaneGeometry(0.95, 0.25, 14, 2);
  const scarfBasePos = new Float32Array(scarfGeo.attributes.position.array);
  const scarfMesh = new THREE.Mesh(
    scarfGeo,
    new THREE.MeshBasicMaterial({
      map: scarfTex,
      transparent: true,
      alphaTest: 0.02,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
  );
  scarfMesh.position.set(-0.42, 1.40, 0.036);
  bodyGroup.add(scarfMesh);

  const thighCanvas = paintWatercolorLegSegment(false);
  const shinCanvas = paintWatercolorLegSegment(true);
  function make2DLeg(zThigh, zShin) {
    const thigh = makeSpritePlane(thighCanvas, 0.14, RIG_SPEC.thighLen + 0.04, 0, -(RIG_SPEC.thighLen) * 0.5);
    const shin = makeSpritePlane(shinCanvas, 0.24, RIG_SPEC.shinLen + 0.08, 0.02, -(RIG_SPEC.shinLen) * 0.5);
    thigh.mesh.position.z = zThigh;
    shin.mesh.position.z = zShin;
    return { thigh: thigh.mesh, shin: shin.mesh, zThigh, zShin };
  }
  const farLeg = make2DLeg(-0.052, -0.056);
  const nearLeg = make2DLeg(0.045, 0.055);
  root.add(farLeg.thigh, farLeg.shin, nearLeg.thigh, nearLeg.shin);

  function place2DBone(mesh, x1, y1, x2, y2, z) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    mesh.position.set(x1, y1, z);
    mesh.rotation.z = ang + Math.PI * 0.5;
  }

  function update(pose, state) {
    const t12 = Math.floor(pose.t * 12) / 12;
    const boilStep = Math.floor(pose.t * 12);
    const boilX = (((boilStep * 1103515245 + 12345) & 255) / 255 - 0.5) * 0.008;
    const boilY = (((boilStep * 1664525 + 1013904223) & 255) / 255 - 0.5) * 0.008;

    root.position.set(boilX, pose.flightY + boilY, 0);
    root.rotation.set(0, 0, pose.pitchOffset + boilX * 0.4);

    rearWheelSpr.mesh.rotation.z = pose.wheelAngle;
    frontWheelSpr.mesh.rotation.z = pose.wheelAngle;

    nearCrank.rotation.z = pose.crankAngle;
    farCrank.rotation.z = pose.crankAngle + Math.PI;

    bodyGroup.position.y = pose.cadenceBob;
    headMesh.rotation.z = pose.headNod + pose.pouchBob * 0.4;
    headMat.map = pose.blinkAmt > 0.35 ? headBlinkTex : headOpenTex;

    place2DBone(nearLeg.thigh, pose.hipX, pose.hipY, pose.leftIK.x, pose.leftIK.y, nearLeg.zThigh);
    place2DBone(nearLeg.shin, pose.leftIK.x, pose.leftIK.y, pose.leftPedal.x, pose.leftPedal.y, nearLeg.zShin);
    place2DBone(farLeg.thigh, pose.hipX, pose.hipY, pose.rightIK.x, pose.rightIK.y, farLeg.zThigh);
    place2DBone(farLeg.shin, pose.rightIK.x, pose.rightIK.y, pose.rightPedal.x, pose.rightPedal.y, farLeg.zShin);

    const sPos = scarfGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const bx = scarfBasePos[i * 3];
      const by = scarfBasePos[i * 3 + 1];
      const u = clamp((0.475 - bx) / 0.95, 0, 1);
      const wave = Math.sin(t12 * 7.2 - u * 5.0) * (0.02 + u * 0.095);
      sPos.setXYZ(i, bx, by + wave + u * 0.06, Math.sin(t12 * 5.0 - u * 4.0) * 0.02 * u);
    }
    sPos.needsUpdate = true;
  }

  return { root, update };
}
