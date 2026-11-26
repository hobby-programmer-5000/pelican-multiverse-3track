import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import {
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutExpoStudio,
  noise1D,
  computeHeroPose,
  RIG_SPEC,
} from './utils.js';
import { createMorph0BlueprintRig, createMorph1SketchbookRig } from './morphs_0_1.js';
import { createMorph2GhibliRig, createMorph3VoxelRig, createMorph4OrigamiRig } from './morphs_2_3_4.js';
import { createFiveWorlds } from './worlds.js';

const WIDTH = 1920;
const HEIGHT = 1080;
const DURATION = 40.0;
const FPS = 30;
const TOTAL_FRAMES = 1200;

const MORPH_LABELS = [
  { tag: 'ACT 01 // BLUEPRINT CAD', sub: 'MORPH 0 · FOURIER EPICYCLE WIREFRAME', accent: '#38E8FF', isLight: false },
  { tag: 'ACT 01 // WATERCOLOR SKETCHBOOK', sub: 'MORPH 1 · 12FPS HAND-INKED CUTOUT', accent: '#E04F33', isLight: true },
  { tag: 'ACT 02 // GHIBLI COAST 3D', sub: 'MORPH 2 · GLSL PAINTERLY GOUACHE CEL', accent: '#E68A3E', isLight: false },
  { tag: 'ACT 03 // VOXEL CYBER RAIN', sub: 'MORPH 3 · INSTANCED VOXEL · REFLECTOR', accent: '#00F0FF', isLight: false },
  { tag: 'ACT 04 // ASTRAL ORIGAMI', sub: 'MORPH 4 · GOLD-FOIL FACETS · ASTROLABE', accent: '#F7C948', isLight: false },
];

const params = new URLSearchParams(window.location.search);
const FILM_MODE = params.get('film') === '1';

// Composite output canvas (1920x1080) + internal WebGL2 canvas + split & ASCII scratch canvases
const outCanvas = document.getElementById('outputCanvas');
outCanvas.width = WIDTH;
outCanvas.height = HEIGHT;
const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });

const glCanvas = document.createElement('canvas');
glCanvas.width = WIDTH;
glCanvas.height = HEIGHT;

const splitCanvas = document.createElement('canvas');
splitCanvas.width = WIDTH;
splitCanvas.height = HEIGHT;
const splitCtx = splitCanvas.getContext('2d');

const asciiSampleCanvas = document.createElement('canvas');
asciiSampleCanvas.width = 160;
asciiSampleCanvas.height = 90;
const asciiCtx = asciiSampleCanvas.getContext('2d', { willReadFrequently: true });

// WebGL2 Renderer with AgX Tone Mapping
const renderer = new THREE.WebGLRenderer({
  canvas: glCanvas,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
// Persistent FogExp2 (never swap null <-> FogExp2; set density=0 to disable!)
const sceneFog = new THREE.FogExp2(0x071422, 0.0);
scene.fog = sceneFog;

const camera = new THREE.PerspectiveCamera(36, WIDTH / HEIGHT, 0.1, 160);

// Multisampled HalfFloat EffectComposer -> RenderPass -> UnrealBloomPass -> OutputPass!
const rt = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
  type: THREE.HalfFloatType,
  samples: 4,
});
const composer = new EffectComposer(renderer, rt);
composer.setSize(WIDTH, HEIGHT);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(WIDTH, HEIGHT), 0.55, 0.48, 0.68);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

// 4-Light Studio Rig (explicit deterministic coordinates in every dimension branch )
const hemiLight = new THREE.HemisphereLight(0x88ccff, 0x223344, 0.9);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
keyLight.position.set(6, 9, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 30;
keyLight.shadow.camera.left = -6;
keyLight.shadow.camera.right = 6;
keyLight.shadow.camera.top = 6;
keyLight.shadow.camera.bottom = -2;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x66ddff, 1.8);
rimLight.position.set(-5, 5, -5.5);
scene.add(rimLight);

const energyLight = new THREE.PointLight(0xffc857, 0.0, 12.0, 1.5);
scene.add(energyLight);

// ============================================================================
// BUILD 5 PHYSICALLY DISTINCT CHARACTER MORPH RIGS + 5 CUSTOM-SHADED WORLDS
// ============================================================================
const morphs = [
  createMorph0BlueprintRig(),
  createMorph1SketchbookRig(),
  createMorph2GhibliRig(),
  createMorph3VoxelRig(),
  createMorph4OrigamiRig(),
];
morphs.forEach((m) => scene.add(m.root));

const worlds = createFiveWorlds(scene);

// Reusable background colors (zero per-frame allocations)
const BG_COLORS = [
  new THREE.Color(0x071422), // 0: Blueprint Navy
  new THREE.Color(0xf5ead6), // 1: Watercolor Cream Paper
  new THREE.Color(0x3b8ed0), // 2: Ghibli Coastal Sky
  new THREE.Color(0x09111e), // 3: Cyberpunk Night Alley
  new THREE.Color(0x08091a), // 4: Astral Indigo Cosmos
];
const scratchBg = new THREE.Color();

// ============================================================================
// STRICT SYNCHRONIZED 40.0s TIMELINE CONTRACT (Matches Track 2 & Track 3!)
// ============================================================================
function computeTimelineState(tRaw) {
  const t = ((tRaw % DURATION) + DURATION) % DURATION;

  // Seamless loop wrap blend at 39.35-39.98s back to Blueprint CAD (keeps t=39.2s pure Astral Resolve!)
  const loopBlend = smoothstep(39.35, 39.98, t);

  // Dimension world visibility weights
  const dim0Weight = clamp((1 - smoothstep(5.5, 7.5, t)) + loopBlend, 0, 1);
  const dim1Weight = clamp(smoothstep(5.5, 7.5, t) * (1 - smoothstep(14.5, 16.0, t)), 0, 1);
  const dim2Weight = clamp(smoothstep(13.5, 15.8, t) * (1 - smoothstep(24.0, 24.5, t)), 0, 1);
  const dim3Weight = clamp(smoothstep(24.0, 24.45, t) * (1 - smoothstep(33.2, 34.4, t)), 0, 1);
  const dim4Weight = clamp(smoothstep(32.8, 34.2, t) * (1 - loopBlend), 0, 1);

  // Active physically distinct Morph Rig index (0..4)
  let activeMorph = 0;
  if (t >= 39.65) activeMorph = 0;
  else if (t >= 33.35) activeMorph = 4;
  else if (t >= 24.30) activeMorph = 3;
  else if (t >= 14.35) activeMorph = 2;
  else if (t >= 7.50) activeMorph = 1;
  else activeMorph = 0;

  // Torn-Paper Wipe across Act 1 (5.5-7.5s, centered right through pelican at t=6.2s!)
  const isTornWipe = t >= 5.5 && t <= 7.5;
  const wipeU = clamp((t - 5.5) / 2.0, 0, 1);
  // Power 0.66 places u=0.35 (t=6.2s) squarely at 0.50 (exact horizontal center of pelican!)
  const tornWipeProgress = smootherstep(0, 1, Math.pow(wipeU, 0.66));

  // Neon Glitch + Luminance-Sampled ASCII Matrix transition (23.5-26.0s, peaking cleanly around 24.5-24.6s!)
  const asciiStrength =
    t >= 23.5 && t <= 26.0
      ? smoothstep(23.5, 24.45, t) * (1 - smoothstep(24.75, 26.0, t))
      : 0;

  // Transition shutter flash pulses aligned to score_timing.json!
  const shutterFlash =
    (t >= 24.30 && t <= 24.58 ? Math.sin(((t - 24.30) / 0.28) * Math.PI) * 0.55 : 0) +
    (t >= 33.25 && t <= 33.55 ? Math.sin(((t - 33.25) / 0.30) * Math.PI) * 0.45 : 0);

  // Continuous deterministic travel distance (pedals softly during 0-1s establishing beat!)
  const pedalRamp = smoothstep(0.4, 1.4, t);
  const travelDist = Math.max(0, t - 0.6) * 2.55 * (0.35 + 0.65 * pedalRamp) + (t > 16.0 ? (t - 16.0) * 0.55 : 0);

  // Dramatic 14-degree banking turn in Cyber Rain Alley (peaking right at t=27.5-28.4s!)
  const cyberBank = smoothstep(26.2, 27.45, t) * (1 - smoothstep(29.0, 30.4, t));
  const bankAngle = cyberBank * (14.0 * Math.PI / 180); // Exact 14 deg banking!

  // Pier Takeoff & Astral Flight Arc (33.0-39.8s, soaring airborne at 33.8s & 36.5s!)
  const liftoff = easeOutExpoStudio(clamp((t - 33.0) / 2.4, 0, 1));
  const landBack = smoothstep(39.25, 39.96, t);
  const flightY = liftoff * (1 - landBack) * (1.72 + Math.sin(Math.max(0, t - 33.0) * 1.45) * 0.20);
  // Upward nose-up launch pitch during pier takeoff (t=33.0-35.0s)!
  const launchPitch = liftoff * (1 - smoothstep(34.2, 35.8, t)) * 0.24;
  const resolvePitch = -landBack * (1 - smoothstep(39.7, 40.0, t)) * 0.14;
  const pitchOffset = launchPitch + resolvePitch;

  // Wing spread: tucked in Act 1-2, spread for balance on 14 deg cyber bank, full majestic flight in Act 4!
  const wingSpread = clamp(cyberBank * 0.88 + liftoff * (1 - landBack) * 1.0, 0, 1);
  const wingFlapAmt = liftoff * (1 - landBack);

  return {
    t,
    activeMorph,
    dim0Weight,
    dim1Weight,
    dim2Weight,
    dim3Weight,
    dim4Weight,
    loopBlend,
    isTornWipe,
    tornWipeProgress,
    asciiStrength,
    shutterFlash,
    travelDist,
    speedScale: 1 + dim2Weight * 0.25 + dim3Weight * 0.65 + dim4Weight * 0.5,
    bankAngle,
    flightY,
    pitchOffset,
    wingSpread,
    wingFlapAmt,
  };
}

// ============================================================================
// DETERMINISTIC LIGHTING, FOG, AND BLOOM SETUP (& deterministic setup)
// ============================================================================
function applyEnvironment(state, forceDim = -1) {
  const dim = forceDim >= 0 ? forceDim : state.activeMorph;
  const { flightY } = state;

  // Explicit deterministic reset of every light & fog property in EVERY branch!
  rimLight.position.set(-5, 5.0, -5.5);
  energyLight.position.set(0.85, 0.86 + flightY, 0.35);

  if (dim === 0) {
    scratchBg.copy(BG_COLORS[0]);
    scene.background = scratchBg;
    sceneFog.color.setHex(0x071422);
    sceneFog.density = 0.0;

    hemiLight.color.setHex(0x38e8ff); hemiLight.groundColor.setHex(0x071422); hemiLight.intensity = 1.0;
    keyLight.color.setHex(0x88f2ff); keyLight.intensity = 1.5; keyLight.position.set(6, 9, 7);
    rimLight.color.setHex(0x38e8ff); rimLight.intensity = 1.8;
    energyLight.intensity = 0.0;

    bloomPass.strength = 0.38;
    bloomPass.radius = 0.40;
    bloomPass.threshold = 0.78;
    renderer.toneMappingExposure = 1.04;
  } else if (dim === 1) {
    scratchBg.copy(BG_COLORS[1]);
    scene.background = scratchBg;
    sceneFog.color.setHex(0xf5ead6);
    sceneFog.density = 0.0;

    hemiLight.color.setHex(0xfff9ee); hemiLight.groundColor.setHex(0xf5ead6); hemiLight.intensity = 1.5;
    keyLight.color.setHex(0xfff7e6); keyLight.intensity = 1.6; keyLight.position.set(6, 9, 7);
    rimLight.color.setHex(0xf5ead6); rimLight.intensity = 0.4;
    energyLight.intensity = 0.0;

    bloomPass.strength = 0.0;
    bloomPass.radius = 0.2;
    bloomPass.threshold = 1.0;
    renderer.toneMappingExposure = 1.0;
  } else if (dim === 2) {
    scratchBg.copy(BG_COLORS[2]);
    scene.background = scratchBg;
    sceneFog.color.setHex(0x9bcff0);
    sceneFog.density = 0.003;

    // 3200K warm coastal sun + 7500K cerulean sky bounce!
    hemiLight.color.setHex(0x8ac9ff); hemiLight.groundColor.setHex(0xe8c89e); hemiLight.intensity = 1.15;
    keyLight.color.setHex(0xffd699); keyLight.intensity = 2.4; keyLight.position.set(7, 8, 6);
    rimLight.color.setHex(0xffc978); rimLight.intensity = 1.4;
    energyLight.intensity = 0.2;

    // High threshold 1.24 so ONLY sun core, ocean sparkles & glowing string lanterns bloom softly (ZERO milky veil!)
    bloomPass.strength = 0.28;
    bloomPass.radius = 0.35;
    bloomPass.threshold = 1.24;
    renderer.toneMappingExposure = 1.04;
  } else if (dim === 3) {
    scratchBg.copy(BG_COLORS[3]);
    scene.background = scratchBg;
    sceneFog.color.setHex(0x07101c);
    sceneFog.density = 0.032;

    // 4-Light Cyberpunk Rain Rig (cool blue key + electric cyan rim + amber puddle bounce + bright headlight!)
    hemiLight.color.setHex(0x2d4a6e); hemiLight.groundColor.setHex(0xf5a623); hemiLight.intensity = 1.15;
    keyLight.color.setHex(0xc4eeff); keyLight.intensity = 2.0; keyLight.position.set(4.5, 7.5, 5.5);
    rimLight.color.setHex(0x00f0ff); rimLight.intensity = 3.2; rimLight.position.set(-4.5, 4.5, -5.0);
    energyLight.color.setHex(0xffb84d); energyLight.intensity = 4.6; energyLight.position.set(0.95, 0.86 + flightY, 0.35);

    bloomPass.strength = 0.48;
    bloomPass.radius = 0.45;
    bloomPass.threshold = 0.86;
    renderer.toneMappingExposure = 1.06;
  } else {
    scratchBg.copy(BG_COLORS[4]);
    scene.background = scratchBg;
    sceneFog.color.setHex(0x07081a);
    sceneFog.density = 0.005;

    // Astral Gold-Foil & Royal Violet Rim Lighting!
    hemiLight.color.setHex(0x8874ee); hemiLight.groundColor.setHex(0x24154a); hemiLight.intensity = 1.25;
    keyLight.color.setHex(0xffe092); keyLight.intensity = 2.65; keyLight.position.set(5, 9, 7);
    rimLight.color.setHex(0xf7c948); rimLight.intensity = 2.8; rimLight.position.set(-5, 6, -4.5);
    energyLight.color.setHex(0xf7c948); energyLight.intensity = 3.8; energyLight.position.set(0.7, 1.3 + flightY, 1.2);

    // Crisp cosmic bloom so deep purple starlight stays velvety dark while astrolabe & 5 portals glow!
    bloomPass.strength = 0.40;
    bloomPass.radius = 0.44;
    bloomPass.threshold = 0.98;
    renderer.toneMappingExposure = 1.04;
  }
}

// ============================================================================
// CINEMATIC MULTI-ACT CAMERA CHOREOGRAPHY (Hero >= 240px across all 40s!)
// ============================================================================
function updateCamera(t, state) {
  let camX = 0, camY = 0.96, camZ = 6.8;
  let lookX = 0, lookY = 0.96, lookZ = 0;
  let fov = 34;

  if (t < 5.5) {
    // Act 1A (0.0-3.5s flat 2D ortho blueprint -> 3.5-5.5s orbit into 35mm 3D perspective!)
    const push = smoothstep(1.0, 3.4, t);
    const orbit = smootherstep(3.5, 5.5, t);
    fov = lerp(22, 35, orbit);
    const dist = lerp(lerp(7.35, 6.85, push), 4.75, orbit);
    const azim = lerp(0.0, 0.46, orbit);
    camX = Math.sin(azim) * dist;
    camZ = Math.cos(azim) * dist;
    camY = lerp(0.98, 1.42, orbit);
    lookX = 0.0;
    lookY = 0.96;
  } else if (t < 7.5) {
    // Torn-Paper Wipe (5.5-7.5s): settle gracefully toward planar storybook framing for Morph 1!
    const u = smootherstep(5.5, 7.5, t);
    fov = lerp(35, 29, u);
    camX = lerp(2.10, 0.12, u);
    camY = lerp(1.42, 0.98, u);
    camZ = lerp(4.26, 5.65, u);
    lookX = lerp(0.0, 0.22, u);
    lookY = 0.98;
  } else if (t < 13.5) {
    // Act 1B & early Act 2 (7.5-13.5s): Warm planar watercolor storybook tracking!
    const sway = Math.sin((t - 7.5) * 0.65) * 0.10;
    fov = 29;
    camX = 0.12 + sway;
    camY = 0.98;
    camZ = 5.65;
    lookX = 0.24; // slight right lead room so cottage, sunflowers, smiling sun & cat shine in right third!
    lookY = 0.98;
  } else if (t < 23.5) {
    // Act 2 (13.5-16.0s pop-up unfold -> 16.0-23.5s lush Ghibli coastal tracking!)
    const unfold = smootherstep(13.5, 16.0, t);
    const track = smoothstep(16.0, 23.4, t);
    fov = lerp(29, 38, unfold);
    camX = lerp(0.12, 1.15, unfold) - track * 0.40;
    camY = lerp(0.98, 1.46, unfold) + Math.sin(t * 0.85) * 0.04;
    camZ = lerp(5.65, 4.35, unfold) - track * 0.16;
    lookX = lerp(0.24, 0.14, unfold);
    lookY = lerp(0.98, 1.02, unfold);
  } else if (t < 32.8) {
    // Act 3 (23.5-26.0s cyber glitch drop -> 26.0-32.8s dramatic low-angle 24mm rain chase!)
    const drop = smootherstep(23.5, 25.4, t);
    const shakeX = noise1D(t * 9.5, 17) * 0.024 * drop;
    const shakeY = noise1D(t * 9.5, 43) * 0.018 * drop;
    fov = lerp(37, 45, drop); // Wide dramatic 24mm cyberpunk lens!
    camX = lerp(0.83, 1.38, drop) + shakeX;
    camY = lerp(1.28, 0.84, drop) + shakeY;
    camZ = lerp(4.00, 3.68, drop);
    lookX = 0.08;
    lookY = 0.96;
  } else {
    // Act 4 (32.8-35.4s Pier Takeoff -> 35.4-39.3s Astral 5-Portal Crane -> 39.35-40.0s Loop Lock!)
    // Use easeOutExpoStudio synced to liftoff so camera tracks the launching Origami Pelican cleanly with ZERO top clip!
    const lift = easeOutExpoStudio(clamp((t - 32.8) / 2.4, 0, 1));
    const crane = smoothstep(35.2, 38.8, t);
    const loopBack = smootherstep(39.35, 39.98, t);

    const baseCamX = lerp(1.38, 0.42, lift) - crane * 0.55;
    const baseCamY = lerp(0.84, 2.38, lift) + crane * 0.32;
    const baseCamZ = lerp(3.68, 5.25, lift) + crane * 0.35;
    const baseLookX = lerp(0.08, 1.15, lift) + crane * 0.25;
    const baseLookY = 1.02 + state.flightY * 0.90;
    const baseLookZ = lerp(0.0, -1.15, lift);
    const baseFov = lerp(45, 42, lift);

    camX = lerp(baseCamX, 0.0, loopBack);
    camY = lerp(baseCamY, 0.98, loopBack);
    camZ = lerp(baseCamZ, 7.35, loopBack);
    lookX = lerp(baseLookX, 0.0, loopBack);
    lookY = lerp(baseLookY, 0.96, loopBack);
    lookZ = lerp(baseLookZ, 0.0, loopBack);
    fov = lerp(baseFov, 22, loopBack);
  }

  camera.fov = fov;
  camera.position.set(camX, camY, camZ);
  camera.lookAt(lookX, lookY, lookZ);
  camera.updateProjectionMatrix();
}

// ============================================================================
// JAGGED TORN-PAPER WIPE COMPOSITOR (Act 1: Morph 0 Left <-> Morph 1 Right!)
// ============================================================================
function drawTornPaperComposite(progress) {
  const seamX = lerp(WIDTH + 90, -90, progress);
  const steps = 54;
  const seamPts = [];
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * HEIGHT;
    const jag = noise1D(i * 1.55, 709) * 32 + noise1D(i * 4.4, 313) * 14 + noise1D(i * 9.1, 101) * 5;
    seamPts.push([seamX + jag, y]);
  }

  outCtx.save();
  outCtx.beginPath();
  outCtx.moveTo(WIDTH, 0);
  outCtx.lineTo(seamPts[0][0], 0);
  for (let i = 1; i <= steps; i++) outCtx.lineTo(seamPts[i][0], seamPts[i][1]);
  outCtx.lineTo(WIDTH, HEIGHT);
  outCtx.closePath();

  // Soft realistic torn-paper drop shadow onto the Blueprint side
  outCtx.save();
  outCtx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  outCtx.shadowBlur = 24;
  outCtx.shadowOffsetX = -12;
  outCtx.strokeStyle = '#FFFDF6';
  outCtx.lineWidth = 22;
  outCtx.stroke();
  outCtx.restore();

  // Clip right side to Watercolor Sketchbook (Pass B!)
  outCtx.clip();
  outCtx.drawImage(splitCanvas, 0, 0);
  outCtx.restore();

  // Fibrous ragged white-cream torn paper deckle highlight along seam
  outCtx.save();
  outCtx.beginPath();
  outCtx.moveTo(seamPts[0][0], seamPts[0][1]);
  for (let i = 1; i <= steps; i++) outCtx.lineTo(seamPts[i][0], seamPts[i][1]);
  outCtx.strokeStyle = 'rgba(255, 251, 240, 0.96)';
  outCtx.lineWidth = 9;
  outCtx.lineJoin = 'round';
  outCtx.stroke();
  outCtx.strokeStyle = 'rgba(222, 206, 178, 0.65)';
  outCtx.lineWidth = 3;
  outCtx.stroke();
  outCtx.restore();
}

// ============================================================================
// NEON GLITCH + LIVE LUMINANCE-SAMPLED ASCII MATRIX PASS (Act 3: 23.5-26.0s!)
// Keeps the glowing voxel pelican & neon alley dramatically visible underneath!
// ============================================================================
const ASCII_RAMP = ' .:-=+*#%@';
function drawCyberGlitchAsciiOverlay(strength, t) {
  if (strength <= 0.02) return;

  // 1) Subtle horizontal cyber RGB-glitch slices
  const sliceCount = 7;
  for (let i = 0; i < sliceCount; i++) {
    const sy = Math.floor(((noise1D(i * 3.7 + t * 14, 88) * 0.5 + 0.5)) * (HEIGHT - 90));
    const sh = 18 + Math.floor(Math.abs(noise1D(i * 7.1 + t * 11, 19)) * 54);
    const shiftX = noise1D(i * 5.3 + t * 18, 53) * 42 * strength;
    outCtx.save();
    outCtx.globalAlpha = strength * 0.55;
    outCtx.drawImage(glCanvas, 0, sy, WIDTH, sh, shiftX, sy, WIDTH, sh);
    outCtx.restore();
  }

  // 2) Live luminance-sampled Cyan/Amber monospace ASCII matrix (translucent so 3D scene glows through!)
  asciiCtx.drawImage(glCanvas, 0, 0, 160, 90);
  const img = asciiCtx.getImageData(0, 0, 160, 90).data;

  outCtx.save();
  // Subtle dark matrix veil so glowing voxel pelican + cyan rims shine dramatically through ASCII glyphs!
  outCtx.fillStyle = `rgba(5, 11, 20, ${clamp(strength * 0.26, 0, 0.30)})`;
  outCtx.fillRect(0, 0, WIDTH, HEIGHT);

  outCtx.globalAlpha = clamp(strength * 0.82, 0, 0.82);
  outCtx.font = '700 13px Consolas, monospace';
  outCtx.textBaseline = 'top';
  const cellW = WIDTH / 160;
  const cellH = HEIGHT / 90;

  for (let y = 0; y < 90; y++) {
    for (let x = 0; x < 160; x++) {
      const idx = (y * 160 + x) * 4;
      const r = img[idx], g = img[idx + 1], b = img[idx + 2];
      const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const lum = Math.pow(clamp(rawLum * 1.45, 0, 1), 0.72);
      const charIdx = Math.min(ASCII_RAMP.length - 1, Math.floor(lum * ASCII_RAMP.length));
      if (charIdx <= 1) continue;
      outCtx.fillStyle = r > b + 28 ? '#FFB43B' : '#2AF5FF';
      outCtx.fillText(ASCII_RAMP[charIdx], x * cellW, y * cellH);
    }
  }
  outCtx.restore();
}

// ============================================================================
// SUBTLE SWISS EDITORIAL HUD (Clean safe margins, <= 6 words, non-intrusive!)
// ============================================================================
function drawEditorialHUD(t, state) {
  const meta = MORPH_LABELS[state.activeMorph];
  const padX = 56, padY = 46;
  outCtx.save();

  // Top-left Swiss issue badge
  outCtx.fillStyle = meta.isLight ? 'rgba(43, 35, 30, 0.86)' : 'rgba(6, 14, 26, 0.72)';
  outCtx.fillRect(padX, padY, 412, 58);
  outCtx.fillStyle = meta.accent;
  outCtx.fillRect(padX, padY, 6, 58);

  outCtx.font = '700 19px Consolas, "Courier New", monospace';
  outCtx.fillStyle = '#FFFFFF';
  outCtx.fillText(meta.tag, padX + 18, padY + 25);

  outCtx.font = '500 12px Consolas, "Courier New", monospace';
  outCtx.fillStyle = meta.accent;
  outCtx.fillText(meta.sub, padX + 18, padY + 46);

  // Opening title (0.25-3.4s, <= 6 words inside center safe zone!)
  if (t >= 0.25 && t <= 3.5) {
    const a = smoothstep(0.25, 0.75, t) * (1 - smoothstep(2.6, 3.5, t));
    outCtx.globalAlpha = a;
    outCtx.textAlign = 'center';
    outCtx.font = '700 42px "Segoe UI", Arial, sans-serif';
    outCtx.fillStyle = '#E8FAFF';
    outCtx.fillText('PELICAN // FIVEFOLD', WIDTH * 0.5, 122);
    outCtx.font = '500 16px Consolas, monospace';
    outCtx.fillStyle = '#38E8FF';
    outCtx.fillText('FIVE MORPHS · FIVE WORLDS · 120 BPM', WIDTH * 0.5, 154);
    outCtx.textAlign = 'left';
    outCtx.globalAlpha = 1;
  }

  // Live Fourier harmonic formula in Blueprint Act 1A
  if (state.dim0Weight > 0.4 && t < 6.8) {
    outCtx.globalAlpha = clamp(state.dim0Weight, 0, 1);
    const N = Math.min(18, Math.max(3, Math.floor(3 + t * 3.2)));
    outCtx.font = '600 17px Consolas, monospace';
    outCtx.fillStyle = '#58F0FF';
    outCtx.fillText(`f(t) = Σ c_k · e^(i·k·ω·t)   N = ${N}   ω = 120 BPM`, padX, HEIGHT - 58);
    outCtx.globalAlpha = 1;
  }

  // Minimal timeline progress bar at bottom
  const barW = WIDTH - 112;
  const barY = HEIGHT - 28;
  outCtx.fillStyle = meta.isLight ? 'rgba(43, 35, 30, 0.18)' : 'rgba(255, 255, 255, 0.16)';
  outCtx.fillRect(padX, barY, barW, 4);
  outCtx.fillStyle = meta.accent;
  outCtx.fillRect(padX, barY, barW * (t / DURATION), 4);

  // Subtle dimensional transition shutter flash
  if (state.shutterFlash > 0.01) {
    outCtx.fillStyle = `rgba(175, 248, 255, ${clamp(state.shutterFlash * 0.42, 0, 0.42)})`;
    outCtx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  outCtx.restore();
}

// Show ONLY the active physically distinct morph rig (zero double-exposed plastic overlap!)
function setVisibleMorph(morphIndex, pose, state, scalePop = 1.0) {
  for (let i = 0; i < morphs.length; i++) {
    const active = i === morphIndex;
    morphs[i].root.visible = active;
    if (active) {
      morphs[i].root.scale.setScalar(scalePop);
      morphs[i].update(pose, state);
    }
  }
}

// Measure hero bounding box in 1080p pixels for QA telemetry (excludes volumetric headlight cone!)
const boxCorner = new THREE.Vector3();
function measureHeroScreenBox(activeRoot) {
  const b = new THREE.Box3();
  const childBox = new THREE.Box3();
  activeRoot.traverse((obj) => {
    if (obj.isMesh && obj.visible && obj.name !== 'ExcludeFromHeroBounds') {
      childBox.setFromObject(obj);
      b.union(childBox);
    }
  });
  if (b.isEmpty()) b.setFromObject(activeRoot);
  if (b.isEmpty()) return { pixelWidth: 0, pixelHeight: 0 };
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const x of [b.min.x, b.max.x]) {
    for (const y of [b.min.y, b.max.y]) {
      for (const z of [b.min.z, b.max.z]) {
        boxCorner.set(x, y, z).project(camera);
        const sx = (boxCorner.x * 0.5 + 0.5) * WIDTH;
        const sy = (-boxCorner.y * 0.5 + 0.5) * HEIGHT;
        if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
      }
    }
  }
  return { pixelWidth: Math.max(0, maxX - minX), pixelHeight: Math.max(0, maxY - minY) };
}

let lastTelemetry = null;

// ============================================================================
// PURE DETERMINISTIC FRAME RENDERER: window.renderAt(t)
// ============================================================================
export function renderAt(tSec) {
  const state = computeTimelineState(tSec);
  const pose = computeHeroPose(state.t, state);

  // Always clear 2D composite canvas every frame!
  outCtx.clearRect(0, 0, WIDTH, HEIGHT);
  updateCamera(state.t, state);

  if (state.isTornWipe) {
    // PASS A: Pure Blueprint CAD (Morph 0 + World 0 with UnrealBloomPass!)
    const s0 = { ...state, dim0Weight: 1, dim1Weight: 0, dim2Weight: 0, dim3Weight: 0, dim4Weight: 0 };
    applyEnvironment(s0, 0);
    setVisibleMorph(0, pose, s0, 1.0);
    worlds.update(state.t, s0);
    scene.updateMatrixWorld(true);
    composer.render();
    outCtx.drawImage(glCanvas, 0, 0);

    // PASS B: Pure 2D Hand-Drawn Watercolor Sketchbook (Morph 1 + World 1, toneMapped:false direct render!)
    const s1 = { ...state, dim0Weight: 0, dim1Weight: 1, dim2Weight: 0, dim3Weight: 0, dim4Weight: 0 };
    applyEnvironment(s1, 1);
    setVisibleMorph(1, pose, s1, 1.0);
    worlds.update(state.t, s1);
    scene.updateMatrixWorld(true);
    renderer.render(scene, camera);
    splitCtx.clearRect(0, 0, WIDTH, HEIGHT);
    splitCtx.drawImage(glCanvas, 0, 0);

    // Composite jagged torn-paper wipe transforming character across the seam!
    drawTornPaperComposite(state.tornWipeProgress);
  } else {
    applyEnvironment(state, state.activeMorph);

    // Snappy crisp pop-up scale bounce right when Morph 2 emerges at 14.35-14.80s
    let popScale = 1.0;
    if (state.activeMorph === 2 && state.t >= 14.35 && state.t <= 14.80) {
      const u = clamp((state.t - 14.35) / 0.45, 0, 1);
      popScale = lerp(0.84, 1.0, easeOutExpoStudio(u));
    }

    setVisibleMorph(state.activeMorph, pose, state, popScale);
    worlds.update(state.t, state);
    scene.updateMatrixWorld(true);

    // Pure Sketchbook (Morph 1 without 3D world 2 overlapping) bypasses AgX OutputPass so #F5EAD6 stays bright cream!
    if (state.activeMorph === 1 && state.dim2Weight < 0.02) {
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
    outCtx.drawImage(glCanvas, 0, 0);
  }

  // Live luminance-sampled Cyber Glitch + ASCII Matrix transition (23.5-26.0s)
  if (state.asciiStrength > 0.02) {
    drawCyberGlitchAsciiOverlay(state.asciiStrength, state.t);
  }

  // Subtle Editorial HUD & transition flash
  drawEditorialHUD(state.t, state);

  // Measure QA telemetry
  const activeRoot = morphs[state.activeMorph].root;
  const box = measureHeroScreenBox(activeRoot);
  lastTelemetry = {
    t: Number(state.t.toFixed(4)),
    activeMorph: state.activeMorph,
    heroPixelWidth: Number(box.pixelWidth.toFixed(1)),
    heroPixelHeight: Number(box.pixelHeight.toFixed(1)),
    wheelBottomY: Number((state.flightY + RIG_SPEC.rearAxle[1] - RIG_SPEC.wheelRadius).toFixed(5)),
    ikErrorLeftM: Number(pose.leftIK.errorM.toFixed(5)),
    ikErrorRightM: Number(pose.rightIK.errorM.toFixed(5)),
    bankDeg: Number((state.bankAngle * 180 / Math.PI).toFixed(2)),
    flightY: Number(state.flightY.toFixed(4)),
  };
  return lastTelemetry;
}

window.renderAt = renderAt;
window.getTelemetry = () => lastTelemetry;
window.FILM_META = { width: WIDTH, height: HEIGHT, duration: DURATION, fps: FPS, totalFrames: TOTAL_FRAMES };

// Interactive scrub mode when opened in browser without ?film=1
const uiBar = document.getElementById('interactiveUI');
if (FILM_MODE) {
  if (uiBar) uiBar.style.display = 'none';
  renderAt(0);
} else {
  let playing = true;
  let curT = 0;
  let lastWall = performance.now();
  const playBtn = document.getElementById('playBtn');
  const scrubber = document.getElementById('scrubber');
  const timeLabel = document.getElementById('timeLabel');

  if (playBtn) {
    playBtn.onclick = () => {
      playing = !playing;
      playBtn.textContent = playing ? 'Pause' : 'Play';
      lastWall = performance.now();
    };
  }
  if (scrubber) {
    scrubber.oninput = (e) => {
      curT = parseFloat(e.target.value);
      renderAt(curT);
      if (timeLabel) timeLabel.textContent = `${curT.toFixed(2)}s / ${DURATION.toFixed(0)}s`;
    };
  }
  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.onclick = () => {
      curT = parseFloat(btn.getAttribute('data-jump'));
      playing = false;
      if (playBtn) playBtn.textContent = 'Play';
      renderAt(curT);
      if (scrubber) scrubber.value = curT.toFixed(2);
      if (timeLabel) timeLabel.textContent = `${curT.toFixed(2)}s / ${DURATION.toFixed(0)}s`;
    };
  });

  function loop(now) {
    const dt = Math.min(0.05, (now - lastWall) / 1000);
    lastWall = now;
    if (playing) {
      curT = (curT + dt) % DURATION;
      renderAt(curT);
      if (scrubber) scrubber.value = curT.toFixed(2);
      if (timeLabel) timeLabel.textContent = `${curT.toFixed(2)}s / ${DURATION.toFixed(0)}s`;
    }
    requestAnimationFrame(loop);
  }
  renderAt(0);
  requestAnimationFrame(loop);
}
