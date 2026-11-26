// Deterministic PRNG, math utilities, shared spatial contract, and synchronized kinematics
// Zero Math.random() calls allowed anywhere in Track 1.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeOutExpoStudio(u) {
  const x = clamp(u, 0, 1);
  const p1x = 0.16, p1y = 1.0, p2x = 0.30, p2y = 1.0;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const mt = 1 - t;
    const bx = 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t;
    const dbx = 3 * mt * mt * p1x + 6 * mt * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
    if (Math.abs(dbx) < 1e-6) break;
    t = clamp(t - (bx - x) / dbx, 0, 1);
  }
  const mt = 1 - t;
  return 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t;
}

export function noise1D(x, seed = 1337) {
  const xi = Math.floor(x);
  const xf = x - xi;
  const u = xf * xf * (3 - 2 * xf);
  const h = (n) => {
    let v = (n * 374761393 + seed * 668265263) | 0;
    v = ((v ^ (v >>> 13)) * 1274126177) | 0;
    return (((v ^ (v >>> 16)) >>> 0) / 4294967296) * 2 - 1;
  };
  return lerp(h(xi), h(xi + 1), u);
}

export function hash2D(ix, iy, seed = 42) {
  let v = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  v = ((v ^ (v >>> 13)) * 1274126177) | 0;
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

// Analytical 2-Bone Inverse Kinematics in XY plane (deterministic setup)
export function solve2BoneIK(hipX, hipY, footX, footY, L1, L2, bendDir = 1) {
  const dx = footX - hipX;
  const dy = footY - hipY;
  const rawDist = Math.sqrt(dx * dx + dy * dy);
  const maxReach = L1 + L2 - 0.002;
  const minReach = Math.abs(L1 - L2) + 0.002;
  const dist = clamp(rawDist, minReach, maxReach);
  const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const angleA = Math.acos(cosA);
  const baseAngle = Math.atan2(dy, dx);
  const kneeAngle = baseAngle + bendDir * angleA;
  return {
    x: hipX + Math.cos(kneeAngle) * L1,
    y: hipY + Math.sin(kneeAngle) * L1,
    clampedDist: dist,
    rawDist,
    errorM: Math.max(0, rawDist - maxReach),
  };
}

// Shared Spatial Contract (100% locked across all 5 physically distinct Morph Rigs!)
// reach check: hip=[-0.19, 0.99], bb=[-0.08, 0.31], crank=0.175 -> lowest pedal=[-0.08, 0.135]
// Max distance = hypot(0.11, 0.855) = 0.862m. L1(0.45) + L2(0.46) = 0.91m >= 0.862 + 0.048m!
export const RIG_SPEC = {
  wheelRadius: 0.34,
  tireTube: 0.028,
  spokes: 32,
  rearAxle: [-0.52, 0.34],
  frontAxle: [0.52, 0.34],
  bottomBracket: [-0.08, 0.31],
  crankLen: 0.175,
  gearRatio: 52 / 18,
  seatPostTop: [-0.24, 0.92],
  headTubeTop: [0.34, 0.86],
  headTubeBot: [0.40, 0.62],
  handlebarGrip: [0.36, 0.99],
  hipPos: [-0.19, 0.99],
  thighLen: 0.45,
  shinLen: 0.46,
};

// Pure deterministic kinematic pose shared by ALL 5 Morph Rigs
export function computeHeroPose(t, state) {
  const wheelAngle = -(state.travelDist / RIG_SPEC.wheelRadius);
  const crankAngle = wheelAngle / RIG_SPEC.gearRatio;

  const bbX = RIG_SPEC.bottomBracket[0];
  const bbY = RIG_SPEC.bottomBracket[1];
  const cL = RIG_SPEC.crankLen;

  const leftPedal = {
    x: bbX + Math.cos(crankAngle) * cL,
    y: bbY + Math.sin(crankAngle) * cL,
    z: 0.125,
  };
  const rightPedal = {
    x: bbX + Math.cos(crankAngle + Math.PI) * cL,
    y: bbY + Math.sin(crankAngle + Math.PI) * cL,
    z: -0.125,
  };

  // Subtle body bob synced to 2x pedal cadence
  const cadenceBob = Math.sin(crankAngle * 2.0) * 0.018;
  const hipX = RIG_SPEC.hipPos[0];
  const hipY = RIG_SPEC.hipPos[1] + cadenceBob;

  // bendDir = +1 bends knee forward (+X) nicely like a cycling bird!
  const leftIK = solve2BoneIK(hipX, hipY, leftPedal.x, leftPedal.y, RIG_SPEC.thighLen, RIG_SPEC.shinLen, 1);
  const rightIK = solve2BoneIK(hipX, hipY, rightPedal.x, rightPedal.y, RIG_SPEC.thighLen, RIG_SPEC.shinLen, 1);

  // Periodic 3.2s blink (0.14s blink duration)
  const blinkPhase = ((t % 3.2) + 3.2) % 3.2;
  const blinkAmt = blinkPhase < 0.14 ? Math.sin((blinkPhase / 0.14) * Math.PI) : 0;

  // Pouch bob & head enthusiasm
  const pouchBob = Math.sin(crankAngle * 2.0 - 0.55) * 0.045;
  const headNod = Math.sin(crankAngle * 2.0 - 0.3) * 0.04;

  // Wing choreography (spread lifts UP & OUT, never clips wheels!)
  const wingSpread = state.wingSpread;
  const flapAngle = state.wingFlapAmt * Math.sin(t * 4.4) * 0.42;

  return {
    t,
    wheelAngle,
    crankAngle,
    cadenceBob,
    hipX,
    hipY,
    leftPedal,
    rightPedal,
    leftIK,
    rightIK,
    blinkAmt,
    pouchBob,
    headNod,
    wingSpread,
    flapAngle,
    bankAngle: state.bankAngle,
    flightY: state.flightY,
    pitchOffset: state.pitchOffset,
    speedScale: state.speedScale,
  };
}
