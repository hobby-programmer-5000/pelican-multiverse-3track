import * as THREE from 'three';
import { mulberry32, clamp, lerp, smoothstep, smootherstep } from './utils.js';
import {
  createPainterlyToonMaterial,
  createGhibliSkyDome,
  createGhibliOcean,
  createWetAsphaltReflectorShader,
  createAstralNebulaSkyDome,
  createPortalEnergyMaterial,
} from './shaders.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

// ============================================================================
// WORLD 0: TECHNICAL BLUEPRINT CAD DRAFTING SPACE (#071422 / #133454 / #38E8FF)
// ============================================================================
function paintBlueprintBackdropCanvas() {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 1152;
  const ctx = c.getContext('2d');

  // Deep technical blueprint navy gradient
  const g = ctx.createRadialGradient(1024, 576, 80, 1024, 576, 1280);
  g.addColorStop(0, '#0C243D');
  g.addColorStop(0.58, '#08192B');
  g.addColorStop(1, '#040D17');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  // Fine minor grid (32px) + medium grid (128px)
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= c.width; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, c.height); }
  for (let y = 0; y <= c.height; y += 32) { ctx.moveTo(0, y); ctx.lineTo(c.width, y); }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 232, 255, 0.19)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x <= c.width; x += 128) { ctx.moveTo(x, 0); ctx.lineTo(x, c.height); }
  for (let y = 0; y <= c.height; y += 128) { ctx.moveTo(0, y); ctx.lineTo(c.width, y); }
  ctx.stroke();

  // Technical drafting border frame + corner crosshairs
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(42, 42, c.width - 84, c.height - 84);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(52, 52, c.width - 104, c.height - 104);

  // Top-left scale ruler (matching K0_blueprint!)
  ctx.strokeStyle = 'rgba(86, 240, 255, 0.70)';
  ctx.fillStyle = 'rgba(86, 240, 255, 0.78)';
  ctx.font = '600 18px Consolas, monospace';
  ctx.beginPath();
  ctx.moveTo(108, 122); ctx.lineTo(428, 122);
  for (let i = 0; i <= 4; i++) {
    const tx = 108 + i * 80;
    ctx.moveTo(tx, 112); ctx.lineTo(tx, 132);
  }
  ctx.stroke();
  ctx.fillText('0', 104, 102);
  ctx.fillText('250', 252, 102);
  ctx.fillText('500 mm', 392, 102);

  // Bottom-right CAD Title Block (PELICAN-BIKE ASSEMBLY)
  const bx = c.width - 420, by = c.height - 190, bw = 352, bh = 124;
  ctx.fillStyle = 'rgba(5, 16, 28, 0.85)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.beginPath();
  ctx.moveTo(bx, by + 40); ctx.lineTo(bx + bw, by + 40);
  ctx.moveTo(bx, by + 82); ctx.lineTo(bx + bw, by + 82);
  ctx.moveTo(bx + 190, by + 40); ctx.lineTo(bx + 190, by + bh);
  ctx.stroke();

  ctx.fillStyle = '#7AF3FF';
  ctx.font = '700 20px Consolas, monospace';
  ctx.fillText('PELICAN-BIKE ASSEMBLY', bx + 16, by + 27);
  ctx.font = '500 15px Consolas, monospace';
  ctx.fillStyle = 'rgba(122, 243, 255, 0.85)';
  ctx.fillText('WHEEL Ø 680 mm', bx + 16, by + 66);
  ctx.fillText('RATIO 52T / 18T', bx + 204, by + 66);
  ctx.fillText('PROJ: FIVEFOLD', bx + 16, by + 108);
  ctx.fillText('SCALE 1:1 · 16:9', bx + 204, by + 108);

  return c;
}

function createWorld0Blueprint() {
  const group = new THREE.Group();
  group.name = 'World0_BlueprintCAD';

  const sheetTex = new THREE.CanvasTexture(paintBlueprintBackdropCanvas());
  sheetTex.colorSpace = THREE.SRGBColorSpace;
  const backPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(16.0, 9.0),
    new THREE.MeshBasicMaterial({ map: sheetTex, depthWrite: false })
  );
  backPlane.position.set(0, 1.0, -3.2);
  group.add(backPlane);

  // 3D Drafting Floor Grid (reveals breathtaking 3D space when camera orbits at 3.5-5.5s!)
  const floorGrid = new THREE.GridHelper(28, 56, 0x38e8ff, 0x12395c);
  floorGrid.position.set(0, 0.0, 0);
  group.add(floorGrid);

  // Giant floating background CAD compass rings
  const ringMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.24, 1.15, 1.55), transparent: true, opacity: 0.48 });
  const compassRings = [];
  for (let i = 0; i < 3; i++) {
    const r = 1.65 + i * 0.72;
    const pts = Array.from({ length: 72 }, (_, k) => {
      const a = (k / 72) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
    });
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), ringMat);
    ring.position.set(0.05, 0.96, -1.0 - i * 0.45);
    group.add(ring);
    compassRings.push(ring);
  }

  // Luminous scrolling ground axis ticks
  const tickPts = [];
  for (let x = -12; x <= 12; x += 0.5) {
    tickPts.push(x, 0.004, -0.35, x, 0.004, 0.35);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
  const groundTicks = new THREE.LineSegments(tickGeo, ringMat);
  group.add(groundTicks);

  function update(t, state) {
    const visible = state.dim0Weight > 0.01;
    group.visible = visible;
    if (!visible) return;
    const scrollMod = ((state.travelDist % 1.0) + 1.0) % 1.0;
    floorGrid.position.x = -scrollMod * 0.5;
    groundTicks.position.x = -scrollMod * 0.5;
    compassRings[0].rotation.z = t * 0.14;
    compassRings[1].rotation.z = -t * 0.10;
    compassRings[2].rotation.z = t * 0.06;
  }

  return { group, update };
}

// ============================================================================
// WORLD 1: HAND-PAINTED WATERCOLOR & INK STORYBOOK WORLD (#F5EAD6 / #2B2623 / #E04F33)
// Textured watercolor paper sky, stitched clouds, smiling sun, rolling sage hills,
// detailed hand-inked storybook cottage with terracotta roof & chimney smoke,
// sunflowers + picket fence, orange tabby cat on wooden fence!
// Physically unfolds in 3D at 13.5-16.0s!
// ============================================================================
function paintWatercolorPaperSkyCanvas() {
  const rng = mulberry32(1101);
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 1152;
  const ctx = c.getContext('2d');

  // Warm cold-pressed cream watercolor paper base (#F5EAD6 )
  const bg = ctx.createLinearGradient(0, 0, 0, c.height);
  bg.addColorStop(0, '#F7EEDB');
  bg.addColorStop(0.65, '#F5EAD6');
  bg.addColorStop(1, '#EFE0C4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  // Authentic cotton-paper granulation speckles & subtle tea-warm blooms
  for (let i = 0; i < 45; i++) {
    const x = rng() * c.width, y = rng() * c.height, r = 90 + rng() * 260;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, i % 2 === 0 ? 'rgba(235, 218, 188, 0.18)' : 'rgba(255, 250, 238, 0.22)');
    rg.addColorStop(1, 'rgba(245, 234, 214, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(130, 102, 74, 0.07)' : 'rgba(255, 252, 245, 0.14)';
    ctx.fillRect(rng() * c.width, rng() * c.height, 2 + rng() * 3, 2 + rng() * 3);
  }

  // Smiling Watercolor Sun in upper right (matching K1_sketchbook!)
  const sx = 1755, sy = 215, sr = 86;
  ctx.save();
  // Soft warm golden halo wash
  const halo = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 2.1);
  halo.addColorStop(0, 'rgba(252, 216, 104, 0.42)');
  halo.addColorStop(1, 'rgba(245, 234, 214, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(sx, sy, sr * 2.1, 0, Math.PI * 2); ctx.fill();

  // Alternating sun rays (hand-inked amber triangles/lines)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r0 = sr + 14;
    const r1 = sr + (i % 2 === 0 ? 64 : 38);
    ctx.strokeStyle = '#332820';
    ctx.lineWidth = 3.2;
    ctx.fillStyle = '#F7C94A';
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a - 0.05) * r0, sy + Math.sin(a - 0.05) * r0);
    ctx.lineTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
    ctx.lineTo(sx + Math.cos(a + 0.05) * r0, sy + Math.sin(a + 0.05) * r0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Sun disc
  const sg = ctx.createRadialGradient(sx - 18, sy - 18, 12, sx, sy, sr);
  sg.addColorStop(0, '#FFF1A6');
  sg.addColorStop(0.7, '#F9CF52');
  sg.addColorStop(1, '#E6A732');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 4; ctx.stroke();

  // Cute storybook smiling face!
  ctx.fillStyle = '#2B231E';
  ctx.beginPath(); ctx.arc(sx - 26, sy - 10, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 26, sy - 10, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(235, 118, 92, 0.45)';
  ctx.beginPath(); ctx.ellipse(sx - 44, sy + 12, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(sx + 44, sy + 12, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(sx, sy + 6, 30, 0.22 * Math.PI, 0.78 * Math.PI); ctx.stroke();
  ctx.restore();

  // Stitched Cutout Paper Clouds with subtle drop shadow (matching K1_sketchbook!)
  function drawStitchedCloud(cx, cy, sc) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    const build = () => {
      ctx.beginPath();
      ctx.moveTo(-125, 34);
      ctx.bezierCurveTo(-150, 34, -155, -8, -110, -14);
      ctx.bezierCurveTo(-102, -55, -52, -72, -16, -48);
      ctx.bezierCurveTo(10, -88, 76, -80, 92, -32);
      ctx.bezierCurveTo(138, -32, 152, 8, 128, 34);
      ctx.closePath();
    };
    ctx.shadowColor = 'rgba(92, 74, 54, 0.22)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 8;
    build();
    ctx.fillStyle = '#FCF9F2';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#B8AD9E';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  drawStitchedCloud(360, 220, 1.05);
  drawStitchedCloud(640, 145, 0.52);
  drawStitchedCloud(1170, 185, 0.85);
  drawStitchedCloud(1410, 240, 0.92);

  return c;
}

function paintWatercolorHillsAndCottageCanvas() {
  const rng = mulberry32(1108);
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 768;
  const ctx = c.getContext('2d');

  // Far rolling sage watercolor hills (kept low so sky & sun shine freely )
  const drawHillLayer = (points, fillTop, fillBot, strokeCol) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, c.height);
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      if (i === 0) ctx.lineTo(x, y);
      else {
        const [px, py] = points[i - 1];
        ctx.quadraticCurveTo((px + x) * 0.5, py, x, y);
      }
    }
    ctx.lineTo(c.width, c.height);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 260, 0, c.height);
    g.addColorStop(0, fillTop);
    g.addColorStop(1, fillBot);
    ctx.fillStyle = g;
    ctx.fill();
    // Stroke ONLY the top hill contour curve (never the left/right closing edges -> zero tile seam!)
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      if (i === 0) ctx.moveTo(x, y);
      else {
        const [px, py] = points[i - 1];
        ctx.quadraticCurveTo((px + x) * 0.5, py, x, y);
      }
    }
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3.0;
    ctx.stroke();
    ctx.restore();
  };

  drawHillLayer(
    [[0, 420], [280, 325], [620, 405], [1020, 355], [1380, 425], [1760, 335], [2048, 420]],
    '#C4D8B0', '#A4BE8E', '#58694C'
  );
  drawHillLayer(
    [[0, 500], [340, 445], [760, 495], [1180, 430], [1620, 485], [2048, 500]],
    '#CEE0A4', '#A8C276', '#3A4A30'
  );

  // Detailed Hand-Inked Storybook Cottage (positioned clearly in right third!)
  function drawStorybookCottage(cx, baseY) {
    ctx.save();
    // Fluffy sage trees behind cottage
    for (const [tx, ty, tr] of [[-120, -145, 72], [118, -135, 66], [-45, -185, 58]]) {
      ctx.fillStyle = '#9BB87C';
      ctx.beginPath(); ctx.arc(cx + tx, baseY + ty, tr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#33402A'; ctx.lineWidth = 3; ctx.stroke();
    }

    // Winding cream garden path from cottage door
    ctx.fillStyle = '#EBD9B7';
    ctx.beginPath();
    ctx.moveTo(cx - 58, baseY);
    ctx.quadraticCurveTo(cx - 125, baseY + 55, cx - 195, baseY + 125);
    ctx.lineTo(cx - 120, baseY + 125);
    ctx.quadraticCurveTo(cx - 65, baseY + 55, cx - 20, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6E5A42'; ctx.lineWidth = 2.5; ctx.stroke();

    // Stone chimney + curling watercolor smoke!
    ctx.fillStyle = '#B8AE9E';
    ctx.fillRect(cx + 42, baseY - 295, 42, 110);
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 3.5;
    ctx.strokeRect(cx + 42, baseY - 295, 42, 110);
    // Smoke puffs
    ctx.strokeStyle = 'rgba(130, 126, 120, 0.55)';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(240, 236, 228, 0.72)';
    ctx.beginPath();
    ctx.moveTo(cx + 62, baseY - 302);
    ctx.bezierCurveTo(cx + 85, baseY - 348, cx + 18, baseY - 360, cx - 50, baseY - 355);
    ctx.bezierCurveTo(cx - 10, baseY - 385, cx + 95, baseY - 372, cx + 68, baseY - 302);
    ctx.fill(); ctx.stroke();

    // Warm cream plaster cottage walls
    ctx.fillStyle = '#F6E7BE';
    ctx.fillRect(cx - 108, baseY - 155, 216, 155);
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 4;
    ctx.strokeRect(cx - 108, baseY - 155, 216, 155);

    // Gable front triangle
    ctx.fillStyle = '#F9EBC6';
    ctx.beginPath();
    ctx.moveTo(cx - 114, baseY - 150);
    ctx.lineTo(cx - 42, baseY - 262);
    ctx.lineTo(cx + 30, baseY - 150);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Scalloped Terracotta Tiled Roof!
    ctx.fillStyle = '#DC6D56';
    ctx.beginPath();
    ctx.moveTo(cx - 42, baseY - 270);
    ctx.lineTo(cx + 96, baseY - 252);
    ctx.lineTo(cx + 132, baseY - 142);
    ctx.lineTo(cx + 22, baseY - 142);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 4; ctx.stroke();
    // Roof shingle scallop rows
    ctx.strokeStyle = '#6B2B22'; ctx.lineWidth = 2.2;
    for (let row = 0; row < 5; row++) {
      const ry = baseY - 242 + row * 21;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.arc(cx - 8 + row * 8 + k * 24, ry, 12, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
    // Left gable roof overhang
    ctx.fillStyle = '#C95742';
    ctx.beginPath();
    ctx.moveTo(cx - 128, baseY - 142);
    ctx.lineTo(cx - 42, baseY - 275);
    ctx.lineTo(cx + 34, baseY - 142);
    ctx.lineTo(cx + 18, baseY - 142);
    ctx.lineTo(cx - 42, baseY - 248);
    ctx.lineTo(cx - 110, baseY - 142);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Arched wooden front door + charming shuttered windows!
    ctx.fillStyle = '#B58452';
    ctx.beginPath();
    ctx.moveTo(cx - 72, baseY);
    ctx.lineTo(cx - 72, baseY - 68);
    ctx.arc(cx - 46, baseY - 68, 26, Math.PI, 0);
    ctx.lineTo(cx - 20, baseY);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Shuttered window with warm sunlit glass
    ctx.fillStyle = '#FFF2C2';
    ctx.fillRect(cx + 26, baseY - 102, 52, 46);
    ctx.strokeRect(cx + 26, baseY - 102, 52, 46);
    ctx.fillStyle = '#A67A4B';
    ctx.fillRect(cx + 6, baseY - 102, 20, 46); ctx.strokeRect(cx + 6, baseY - 102, 20, 46);
    ctx.fillRect(cx + 78, baseY - 102, 20, 46); ctx.strokeRect(cx + 78, baseY - 102, 20, 46);
    // Window crossbars
    ctx.beginPath();
    ctx.moveTo(cx + 52, baseY - 102); ctx.lineTo(cx + 52, baseY - 56);
    ctx.moveTo(cx + 26, baseY - 79); ctx.lineTo(cx + 78, baseY - 79);
    ctx.stroke();

    // Little attic arched window
    ctx.fillStyle = '#FFF2C2';
    ctx.beginPath();
    ctx.arc(cx - 42, baseY - 196, 18, Math.PI, 0);
    ctx.lineTo(cx - 24, baseY - 172); ctx.lineTo(cx - 60, baseY - 172);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Tall Golden Sunflowers + Picket Fence beside cottage!
    for (const [fx, fh] of [[-245, 95], [-205, 132], [-162, 108]]) {
      ctx.strokeStyle = '#3B5C28'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(cx + fx, baseY + 12); ctx.lineTo(cx + fx, baseY - fh); ctx.stroke();
      // Petals
      ctx.fillStyle = '#F6C23E';
      ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 2;
      for (let p = 0; p < 12; p++) {
        const pa = (p / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(cx + fx + Math.cos(pa) * 20, baseY - fh + Math.sin(pa) * 20, 11, 5.5, pa, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#5E391F';
      ctx.beginPath(); ctx.arc(cx + fx, baseY - fh, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Picket fence posts
    ctx.fillStyle = '#EBDCC2'; ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 2.8;
    for (let i = 0; i < 8; i++) {
      const px = cx - 280 + i * 24;
      ctx.fillRect(px, baseY - 46, 12, 62);
      ctx.strokeRect(px, baseY - 46, 12, 62);
    }
    ctx.restore();
  }

  // Draw two storybook cottages spaced across the seamless 2048px tile (slightly lower so chimney smoke stays fully inside frame!)
  drawStorybookCottage(1425, 595);
  drawStorybookCottage(465, 585);

  // Foreground meadow dirt lane & tiny wildflowers + watercolor pigment speckles!
  const laneGrad = ctx.createLinearGradient(0, 620, 0, 768);
  laneGrad.addColorStop(0, '#E8D2AA');
  laneGrad.addColorStop(1, '#F5EAD6');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 620, c.width, 148);
  ctx.strokeStyle = '#6E5A42'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, 622); ctx.lineTo(c.width, 622); ctx.stroke();

  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = i % 5 === 0 ? '#F2BE36' : i % 7 === 0 ? '#D96443' : '#7A634A';
    ctx.globalAlpha = 0.55 + rng() * 0.35;
    ctx.beginPath();
    ctx.arc(rng() * c.width, 560 + rng() * 195, 2 + rng() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Rustic Wooden Fence + Adorable Orange Tabby Cat sitting on Fence Post!
  function drawFenceAndOrangeCat(fx, fy) {
    ctx.save();
    // Wooden horizontal rails
    ctx.fillStyle = '#B89B7A'; ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 4;
    ctx.fillRect(fx - 150, fy - 110, 320, 22); ctx.strokeRect(fx - 150, fy - 110, 320, 22);
    ctx.fillRect(fx - 150, fy - 52, 320, 22); ctx.strokeRect(fx - 150, fy - 52, 320, 22);
    // 3 sturdy fence posts
    for (const px of [-120, 15, 140]) {
      ctx.fillStyle = '#A88A68';
      ctx.fillRect(fx + px - 18, fy - 148, 36, 168);
      ctx.strokeRect(fx + px - 18, fy - 148, 36, 168);
    }

    // Cute Hand-Painted Orange Tabby Cat perched on middle fence post!
    const cx = fx + 15, cy = fy - 154;
    // Curled orange tail hanging down
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + 32, cy - 12); ctx.quadraticCurveTo(cx + 68, cy + 28, cx + 48, cy + 68); ctx.stroke();
    ctx.strokeStyle = '#E89242'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(cx + 32, cy - 12); ctx.quadraticCurveTo(cx + 68, cy + 28, cx + 48, cy + 68); ctx.stroke();

    // Cat plump body
    ctx.fillStyle = '#ED9B4A';
    ctx.beginPath(); ctx.ellipse(cx + 12, cy - 26, 38, 28, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 3.8; ctx.stroke();
    // Tabby stripes
    ctx.strokeStyle = '#A64D1E'; ctx.lineWidth = 3.2;
    for (let s = 0; s < 3; s++) {
      ctx.beginPath(); ctx.arc(cx + 12 + s * 10, cy - 30, 16, -2.2, -0.8); ctx.stroke();
    }
    // Cat round head + pointy ears
    ctx.fillStyle = '#F2A858';
    ctx.beginPath(); ctx.arc(cx - 10, cy - 58, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 3.8; ctx.stroke();
    for (const ex of [-24, 4]) {
      ctx.beginPath();
      ctx.moveTo(cx + ex - 8, cy - 72); ctx.lineTo(cx + ex, cy - 94); ctx.lineTo(cx + ex + 10, cy - 74);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // Cute cat face + whiskers
    ctx.fillStyle = '#2B231E';
    ctx.beginPath(); ctx.arc(cx - 18, cy - 60, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - 2, cy - 60, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#D96452';
    ctx.beginPath(); ctx.arc(cx - 10, cy - 53, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2B231E'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy - 54); ctx.lineTo(cx - 44, cy - 58);
    ctx.moveTo(cx - 26, cy - 50); ctx.lineTo(cx - 44, cy - 48);
    ctx.moveTo(cx + 6, cy - 54); ctx.lineTo(cx + 24, cy - 58);
    ctx.moveTo(cx + 6, cy - 50); ctx.lineTo(cx + 24, cy - 48);
    ctx.stroke();
    ctx.restore();
  }
  drawFenceAndOrangeCat(1720, 678);
  drawFenceAndOrangeCat(750, 678);

  return c;
}

function createWorld1Sketchbook() {
  const group = new THREE.Group();
  group.name = 'World1_WatercolorSketchbook';

  const skyTex = new THREE.CanvasTexture(paintWatercolorPaperSkyCanvas());
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false, transparent: true, opacity: 1.0, depthWrite: false });
  // Sized cleanly to match fov=29 frustum so smiling sun & all 4 stitched paper clouds are 100% visible!
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 6.08), skyMat);
  skyPlane.position.set(0.24, 1.02, -4.8);
  group.add(skyPlane);

  // Seamless scrolling village/hills/cottage/cat watercolor stage (hinged at y = -0.32 for 3D pop-up unfold!)
  const villageTex = new THREE.CanvasTexture(paintWatercolorHillsAndCottageCanvas());
  villageTex.colorSpace = THREE.SRGBColorSpace;
  villageTex.wrapS = THREE.RepeatWrapping;
  villageTex.repeat.set(1.35, 1);

  const villageMat = new THREE.MeshBasicMaterial({
    map: villageTex,
    transparent: true,
    alphaTest: 0.02,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const villageHinge = new THREE.Group();
  villageHinge.position.set(0.2, -0.24, -2.15);
  group.add(villageHinge);
  const villageGeo = new THREE.PlaneGeometry(12.8, 4.15);
  villageGeo.translate(0, 1.98, 0);
  const villageMesh = new THREE.Mesh(villageGeo, villageMat);
  villageHinge.add(villageMesh);

  // Ground watercolor cream strip
  const groundMat = new THREE.MeshBasicMaterial({ color: 0xf1e3c8, toneMapped: false, transparent: true, opacity: 1.0 });
  const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(36, 12), groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set(0, -0.02, 0.5);
  group.add(groundPlane);

  // 48 fluttering folded cream/terracotta paper scraps during the 13.5-16.0s 3D unfold!
  const rng = mulberry32(1199);
  const scrapCount = 48;
  const scrapGeo = new THREE.ConeGeometry(0.14, 0.24, 3);
  const scrapMat = new THREE.MeshBasicMaterial({ color: 0xf7eed8, toneMapped: false, side: THREE.DoubleSide });
  const scraps = new THREE.InstancedMesh(scrapGeo, scrapMat, scrapCount);
  const scrapData = Array.from({ length: scrapCount }, () => ({
    x0: (rng() - 0.5) * 6.5,
    y0: rng() * 2.2,
    z0: (rng() - 0.5) * 3.5,
    vx: (rng() - 0.35) * 2.6,
    vy: 1.0 + rng() * 2.4,
    vz: (rng() - 0.5) * 2.2,
    rx: rng() * 6, ry: rng() * 6,
  }));
  group.add(scraps);
  const dummy = new THREE.Object3D();

  function update(t, state) {
    const visible = state.dim1Weight > 0.01;
    group.visible = visible;
    if (!visible) return;

    // 12fps stepped parallax scroll in Sketchbook!
    const t12 = Math.floor(t * 12) / 12;
    // Offset calibrated so at t = 8.8s, storybook cottage, sunflowers & orange cat sit cleanly inside right half!
    villageTex.offset.x = (t12 * 0.048 - 0.14) % 1.0;

    // 3D Paper Pop-Up Unfold during 13.5-15.4s (folds swiftly out so Morph 2 & Ghibli Coast shine clearly at t=14.8s!)
    const unfold = smootherstep(13.5, 15.15, t);
    villageHinge.rotation.x = unfold * Math.PI * 0.56;
    villageMat.opacity = clamp(1.0 - smoothstep(14.3, 15.1, t), 0, 1);
    skyMat.opacity = clamp(1.0 - smoothstep(13.8, 14.6, t), 0, 1);
    groundMat.opacity = clamp(1.0 - smoothstep(13.9, 14.7, t), 0, 1);

    // Paper scraps burst outward during unfold (13.6-16.0s)
    const showScraps = t >= 13.55 && t <= 16.0;
    scraps.visible = showScraps;
    if (showScraps) {
      const u = clamp((t - 13.55) / 2.2, 0, 1);
      const sc = Math.sin(u * Math.PI);
      for (let i = 0; i < scrapCount; i++) {
        const d = scrapData[i];
        dummy.position.set(d.x0 + d.vx * u, d.y0 + d.vy * u - u * u * 1.4, d.z0 + d.vz * u);
        dummy.rotation.set(d.rx + u * 8.0, d.ry + u * 6.5, u * 5.0);
        dummy.scale.setScalar(sc * 0.95);
        dummy.updateMatrix();
        scraps.setMatrixAt(i, dummy.matrix);
      }
      scraps.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, update };
}

// ============================================================================
// WORLD 2: SUNLIT PAINTERLY 3D GHIBLI COAST
// Custom GLSL Atmospheric Sky Dome + Drifting Cumulus Clouds,
// Custom GLSL Fresnel Shimmering Ocean with Foam & Sun Sparkles,
// Cobblestone Promenade & Carved Balustrade, Arched Stone Viaduct Bridge,
// Detailed Multi-Story Coastal Houses (Tiled Roofs, Shuttered Windows, Striped Awnings,
// Timber Balconies, Glowing String Lanterns for UnrealBloomPass!),
// Swaying Cypress Trees, 300 Fluttering Cherry Blossom Petals, Distant Hot-Air Balloons!
// ============================================================================
function paintCobblestoneTexture() {
  const rng = mulberry32(2201);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5B5146';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 12, cols = 8;
  const rh = 512 / rows, cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off + 3;
      const y = r * rh + 3;
      const warm = Math.floor(rng() * 35);
      ctx.fillStyle = `rgb(${182 + warm}, ${156 + Math.floor(warm * 0.8)}, ${122 + Math.floor(warm * 0.6)})`;
      ctx.beginPath();
      ctx.roundRect(x, y, cw - 6, rh - 6, 7);
      ctx.fill();
      // Sunlit top edge highlight
      ctx.fillStyle = 'rgba(255, 240, 205, 0.25)';
      ctx.fillRect(x + 4, y + 3, cw - 14, 5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2.2);
  return tex;
}

function paintStripedAwningTexture(hexA, hexB) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? hexA : hexB;
    ctx.fillRect(i * 32, 0, 32, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWorld2GhibliCoast() {
  const group = new THREE.Group();
  group.name = 'World2_GhibliCoast3D';

  const skyDome = createGhibliSkyDome();
  group.add(skyDome);

  const ocean = createGhibliOcean();
  ocean.position.set(0, -1.55, -45);
  group.add(ocean);

  // Painterly GLSL Toon materials for coastal architecture
  const cobbleTex = paintCobblestoneTexture();
  const matCobble = createPainterlyToonMaterial({ color: 0xe2cca8, shadowColor: 0x5c6882, rimColor: 0xffd088, map: cobbleTex, mapRepeat: [32, 3.8], brushScale: 2.0, brushStrength: 0.04, rimStrength: 0.22 });
  const matStone = createPainterlyToonMaterial({ color: 0xe8d9be, shadowColor: 0x627796, rimColor: 0xffd288, brushScale: 8.0, rimStrength: 0.55 });
  const matStuccoWarm = createPainterlyToonMaterial({ color: 0xeeac74, shadowColor: 0x7c5d72, rimColor: 0xffe099, brushScale: 6.0, rimStrength: 0.50 });
  const matStuccoCream = createPainterlyToonMaterial({ color: 0xf4dfba, shadowColor: 0x727894, rimColor: 0xffe2a2, brushScale: 6.0, rimStrength: 0.50 });
  const matStuccoRose = createPainterlyToonMaterial({ color: 0xe8967c, shadowColor: 0x745472, rimColor: 0xffd28c, brushScale: 6.0, rimStrength: 0.50 });
  const matTerracotta = createPainterlyToonMaterial({ color: 0xcf563a, shadowColor: 0x5c2f3f, rimColor: 0xffba74, brushScale: 9.0, rimStrength: 0.58 });
  const matShutter = createPainterlyToonMaterial({ color: 0x3b6e56, shadowColor: 0x1d3b38, rimColor: 0x99d4a6, brushScale: 10.0, rimStrength: 0.35 });
  const matTimber = createPainterlyToonMaterial({ color: 0x6b442b, shadowColor: 0x2e1e1c, rimColor: 0xdca062, brushScale: 10.0, rimStrength: 0.40 });
  const matCypress = createPainterlyToonMaterial({ color: 0x2a5c3c, shadowColor: 0x142e2e, rimColor: 0x90d07a, brushScale: 10.0, rimStrength: 0.65 });
  const matCliff = createPainterlyToonMaterial({ color: 0xa68e72, shadowColor: 0x455c78, rimColor: 0xffce84, brushScale: 3.5, rimStrength: 0.40 });
  const matWindowWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.96, 0.55) });

  const awningRedMat = createPainterlyToonMaterial({ color: 0xffffff, map: paintStripedAwningTexture('#D64937', '#FBF3E4'), brushStrength: 0.04, rimStrength: 0.35, side: THREE.DoubleSide });
  const awningTealMat = createPainterlyToonMaterial({ color: 0xffffff, map: paintStripedAwningTexture('#2C8B96', '#FBF3E4'), brushStrength: 0.04, rimStrength: 0.35, side: THREE.DoubleSide });

  // Foreground Cobblestone Promenade Deck (y = 0.0!)
  const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(56, 2.4, 4.4), matCobble);
  roadDeck.position.set(0, -1.2, 0.15);
  roadDeck.receiveShadow = true;
  group.add(roadDeck);

  // Carved Stone Seafront Balustrade scrolling seamlessly along z = -1.78
  const balustradeStrip = new THREE.Group();
  group.add(balustradeStrip);
  const copingRail = new THREE.Mesh(new THREE.BoxGeometry(56, 0.13, 0.28), matStone);
  copingRail.position.set(0, 0.78, -1.78);
  balustradeStrip.add(copingRail);
  const baseCurb = new THREE.Mesh(new THREE.BoxGeometry(56, 0.16, 0.32), matStone);
  baseCurb.position.set(0, 0.08, -1.78);
  balustradeStrip.add(baseCurb);

  const balusterProfile = [
    new THREE.Vector2(0.06, 0.0), new THREE.Vector2(0.038, 0.14), new THREE.Vector2(0.072, 0.32),
    new THREE.Vector2(0.036, 0.52), new THREE.Vector2(0.062, 0.62),
  ];
  const balGeo = new THREE.LatheGeometry(balusterProfile, 10);
  const balInst = new THREE.InstancedMesh(balGeo, matStone, 112);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 112; i++) {
    const bx = -27.5 + i * 0.5;
    dummy.position.set(bx, 0.14, -1.78);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    balInst.setMatrixAt(i, dummy.matrix);
  }
  balustradeStrip.add(balInst);

  // Sturdy carved square stone piers every 3.5m
  const pierGeo = new THREE.BoxGeometry(0.42, 0.92, 0.42);
  const pierInst = new THREE.InstancedMesh(pierGeo, matStone, 17);
  for (let i = 0; i < 17; i++) {
    dummy.position.set(-28 + i * 3.5, 0.46, -1.78);
    dummy.updateMatrix();
    pierInst.setMatrixAt(i, dummy.matrix);
  }
  balustradeStrip.add(pierInst);

  // --- ARCHED STONE VIADUCT BRIDGE & DISTANT COASTAL CLIFF HEADLAND ---
  const viaductGroup = new THREE.Group();
  viaductGroup.position.set(-9.5, -2.2, -16.5);
  viaductGroup.rotation.y = 0.24;
  group.add(viaductGroup);

  const deckBeam = new THREE.Mesh(new THREE.BoxGeometry(24, 0.55, 1.8), matStone);
  deckBeam.position.set(0, 4.15, 0);
  viaductGroup.add(deckBeam);
  for (let i = 0; i < 7; i++) {
    const px = -10.5 + i * 3.5;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.88, 4.2, 1.55), matStone);
    col.position.set(px, 2.0, 0);
    viaductGroup.add(col);
    if (i < 6) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.34, 8, 16, Math.PI), matStone);
      arch.position.set(px + 1.75, 2.75, 0);
      viaductGroup.add(arch);
    }
  }
  // Distant sunlit cliff headland + mini hillside village silhouette on left-center horizon
  const cliff = new THREE.Mesh(new THREE.ConeGeometry(8.5, 7.2, 8), matCliff);
  cliff.scale.set(1.6, 0.72, 0.9);
  cliff.position.set(-18, 0.8, -22);
  group.add(cliff);

  // --- DETAILED MULTI-STORY COASTAL TOWN CLUSTERS (Generously spaced for open Ocean + Sky ) ---
  const townScrollGroup = new THREE.Group();
  group.add(townScrollGroup);

  const lanternColors = [
    new THREE.Color(1.9, 0.65, 0.82), // rose pink
    new THREE.Color(1.95, 1.48, 0.45), // golden amber
    new THREE.Color(0.55, 1.75, 1.65), // seafoam teal
    new THREE.Color(1.95, 0.85, 0.42), // tangerine
  ];
  const lanternMats = lanternColors.map((col) => new THREE.MeshBasicMaterial({ color: col }));

  function buildCoastalHouseCluster(xCenter, zBack, seed) {
    const rng = mulberry32(seed);
    const cg = new THREE.Group();
    cg.position.set(xCenter, -0.05, zBack);

    const wallMats = [matStuccoWarm, matStuccoCream, matStuccoRose];
    // 2 charming multi-story Mediterranean houses side-by-side
    for (let h = 0; h < 2; h++) {
      const w = 2.6 + rng() * 0.7;
      const height = 3.2 + h * 0.9 + rng() * 0.6;
      const d = 2.5;
      const hx = (h === 0 ? -1.45 : 1.55);
      const house = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), wallMats[(seed + h) % 3]);
      house.position.set(hx, height * 0.5, 0);
      cg.add(house);

      // Sloped Terracotta tiled gable roof!
      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 1.15, 4), matTerracotta);
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(1.0, 1.0, d / w);
      roof.position.set(hx, height + 0.52, 0);
      cg.add(roof);

      // Shuttered upper windows (2 stories!)
      for (let floor = 0; floor < 2; floor++) {
        for (const wx of [-0.58, 0.58]) {
          const wy = 1.65 + floor * 1.15;
          if (wy + 0.4 > height) continue;
          const win = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.68), matWindowWarm);
          win.position.set(hx + wx, wy, d * 0.5 + 0.02);
          cg.add(win);
          // Paired green wooden shutters!
          for (const side of [-1, 1]) {
            const sh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.70, 0.04), matShutter);
            sh.position.set(hx + wx + side * 0.32, wy, d * 0.5 + 0.04);
            cg.add(sh);
          }
        }
      }

      // Striped canvas shop awning + warm cafe storefront!
      const awning = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, 0.88), h === 0 ? awningRedMat : awningTealMat);
      awning.position.set(hx, 1.24, d * 0.5 + 0.36);
      awning.rotation.x = -0.52;
      cg.add(awning);

      // Timber balcony rail on 2nd story
      const balc = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.12, 0.45), matTimber);
      balc.position.set(hx, 2.24, d * 0.5 + 0.20);
      cg.add(balc);
    }

    // Swaying tall Mediterranean Cypress trees flanking the cluster!
    const cypresses = [];
    for (const [cx, cz, ch] of [[-3.3, 0.4, 4.4], [-3.85, -0.3, 3.6], [3.4, 0.2, 4.1]]) {
      const tree = new THREE.Group();
      tree.position.set(cx, 0, cz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.0, 6), matTimber);
      trunk.position.y = 0.5;
      const foliage = new THREE.Mesh(new THREE.ConeGeometry(0.48, ch, 8), matCypress);
      foliage.position.y = ch * 0.5 + 0.6;
      tree.add(trunk, foliage);
      cg.add(tree);
      cypresses.push(tree);
    }

    // Festive Catenary String of Glowing Paper Lanterns (boosted by UnrealBloomPass!)
    const stringPts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const lx = lerp(-3.1, 3.1, u);
      const sag = Math.sin(u * Math.PI) * 0.55;
      const ly = 2.65 - sag;
      const lz = 1.65;
      stringPts.push(new THREE.Vector3(lx, ly, lz));
      if (i > 0 && i < 10) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), lanternMats[i % lanternMats.length]);
        lan.scale.set(0.9, 1.15, 0.9);
        lan.position.set(lx, ly - 0.14, lz);
        cg.add(lan);
      }
    }
    const wire = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(stringPts),
      new THREE.LineBasicMaterial({ color: 0x2a2420 })
    );
    cg.add(wire);

    cg.userData.cypresses = cypresses;
    return cg;
  }

  // Space 3 clusters across a 36m scrolling loop so open ocean & viaduct alternate beautifully with coastal shops!
  // Calibrated so at t = 18.5s a lush house + awnings + lanterns + cypresses frames the RIGHT third while open ocean shines on the LEFT!
  const houseClusters = [
    buildCoastalHouseCluster(3.6, -4.6, 201),
    buildCoastalHouseCluster(16.6, -5.2, 202),
    buildCoastalHouseCluster(-10.4, -5.0, 203),
  ];
  houseClusters.forEach((hc) => townScrollGroup.add(hc));

  // --- 7 DISTANT COLORFUL HOT-AIR BALLOONS FLOATING IN THE UPPER SKY ---
  const balloons = [];
  const balloonSpecs = [
    [-11.5, 6.8, -28, 0.85, '#E2543B', '#FBEED7'],
    [-6.2, 8.2, -34, 0.65, '#3E96B8', '#F8D460'],
    [-2.0, 6.2, -24, 0.72, '#F0983B', '#FBF3E4'],
    [4.5, 9.0, -36, 0.60, '#D45A76', '#FBEED7'],
    [-16.0, 5.5, -32, 0.55, '#58A86C', '#F8E39A'],
    [9.8, 7.6, -30, 0.68, '#E6683C', '#4682B4'],
    [-8.8, 4.9, -22, 0.45, '#E8B842', '#D84E3A'],
  ];
  for (const [bx, by, bz, sc, colA, colB] of balloonSpecs) {
    const bg = new THREE.Group();
    const envMat = createPainterlyToonMaterial({ color: 0xffffff, map: paintStripedAwningTexture(colA, colB), brushStrength: 0.03, rimStrength: 0.65 });
    const env = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), envMat);
    env.scale.set(0.92, 1.18, 0.92);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), matTimber);
    basket.position.y = -1.42;
    bg.add(env, basket);
    bg.position.set(bx, by, bz);
    bg.scale.setScalar(sc);
    group.add(bg);
    balloons.push({ mesh: bg, baseY: by, baseX: bx, phase: bx * 0.7 });
  }

  // --- 300 FLUTTERING PINK CHERRY BLOSSOM PETALS (InstancedMesh) ---
  const petalCount = 300;
  const petalGeo = new THREE.CircleGeometry(0.048, 5);
  petalGeo.scale(1.35, 0.72, 1.0);
  const petalMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.08, 0.76, 0.84),
    side: THREE.DoubleSide,
  });
  const petalsInst = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
  const prng = mulberry32(2288);
  const petalData = Array.from({ length: petalCount }, () => ({
    x: (prng() - 0.5) * 14.0,
    y: 0.2 + prng() * 5.2,
    z: -3.5 + prng() * 6.5,
    spdX: 0.9 + prng() * 1.4,
    spdY: 0.25 + prng() * 0.45,
    phase: prng() * Math.PI * 2,
    scale: 0.65 + prng() * 0.75,
  }));
  group.add(petalsInst);

  function update(t, state) {
    const visible = state.dim2Weight > 0.01;
    group.visible = visible;
    if (!visible) return;

    skyDome.material.uniforms.uTime.value = t;
    ocean.material.uniforms.uTime.value = t;
    ocean.material.uniforms.uScrollX.value = state.travelDist * 0.45;

    // Seamless cobblestone & balustrade scrolling
    matCobble.uniforms.uUvOffset.value.x = (state.travelDist * 0.57) % 1.0;
    balustradeStrip.position.x = -(((state.travelDist) % 3.5) + 3.5) % 3.5;

    // Smoothly rise coastal town & promenade during 13.5-15.4s pop-up unfold!
    const rise = smootherstep(13.5, 15.2, t);
    const riseY = lerp(-4.2, 0.0, rise);

    // Scroll coastal house clusters seamlessly (calibrated so cluster #0 frames right-third at t=18.5s while ocean shines left!)
    const townPeriod = 36.0;
    const townShift = (t - 18.5) * 1.65;
    houseClusters.forEach((hc, idx) => {
      const basePos = idx === 0 ? 4.35 : idx === 1 ? 16.5 : -10.5;
      let x = ((basePos - townShift + townPeriod * 10.5) % townPeriod) - townPeriod * 0.5;
      hc.position.x = x;
      hc.position.y = -0.05 + riseY;
      // Gentle cypress sea-breeze sway!
      hc.userData.cypresses.forEach((tr, ti) => {
        tr.rotation.z = Math.sin(t * 2.1 + idx * 1.7 + ti) * 0.045;
      });
    });

    // Drift distant hot-air balloons gently
    for (const b of balloons) {
      b.mesh.position.y = b.baseY + Math.sin(t * 0.55 + b.phase) * 0.35;
      b.mesh.position.x = b.baseX + Math.cos(t * 0.22 + b.phase) * 0.45;
    }

    // Flutter 300 pink cherry blossom petals in sea breeze!
    for (let i = 0; i < petalCount; i++) {
      const p = petalData[i];
      const px = (((p.x - t * p.spdX + 210) % 14.0) - 7.0);
      const py = (((p.y - t * p.spdY + 52) % 5.2) + 0.15);
      const pz = p.z + Math.sin(t * 1.8 + p.phase) * 0.35;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(t * 2.4 + p.phase, t * 3.1 + p.phase, Math.sin(t * 2.2 + p.phase) * 1.2);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      petalsInst.setMatrixAt(i, dummy.matrix);
    }
    petalsInst.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}

// ============================================================================
// WORLD 3: VOXEL CYBERPUNK RAIN ALLEY
// Real THREE.Reflector mirror-reflective wet asphalt floor (custom rippled shader!),
// Towering layered cyberpunk buildings with detailed window grids,
// Glowing #00F0FF & #F5A623 vertical neon billboards (UnrealBloomPass!),
// Falling rain streaks, volumetric light beams, cyan splash burst at t=27.5s,
// AND glowing luminous cyber-gold takeoff pier at 30.5-34.5s!
// ============================================================================
function paintBuildingWindowTexture(seed) {
  const rng = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0D1624';
  ctx.fillRect(0, 0, 256, 512);
  // Concrete architectural horizontal bands
  ctx.fillStyle = '#152336';
  for (let y = 0; y < 512; y += 32) ctx.fillRect(0, y, 256, 4);
  // Detailed lit window grid!
  for (let row = 0; row < 28; row++) {
    for (let col = 0; col < 10; col++) {
      const r = rng();
      if (r > 0.62) {
        ctx.fillStyle = r > 0.90 ? '#3DF2FF' : r > 0.78 ? '#FFB94E' : '#264463';
        ctx.fillRect(10 + col * 24, 8 + row * 18, 14, 10);
      } else {
        ctx.fillStyle = '#080E18';
        ctx.fillRect(10 + col * 24, 8 + row * 18, 14, 10);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintNeonBillboardCanvas(textLines, primaryHex, vertical = true) {
  const c = document.createElement('canvas');
  c.width = vertical ? 256 : 512;
  c.height = vertical ? 640 : 224;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#050B14';
  ctx.fillRect(0, 0, c.width, c.height);

  // Double glowing neon tube frame
  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);

  // Crisp futuristic cyber glyphs / kanji-inspired graphic strokes
  ctx.fillStyle = primaryHex;
  ctx.strokeStyle = primaryHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (vertical) {
    ctx.font = '900 76px "Segoe UI", Consolas, sans-serif';
    textLines.forEach((ch, idx) => {
      const y = 108 + idx * 108;
      ctx.fillText(ch, c.width * 0.5, y);
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.55;
      ctx.fillText(ch, c.width * 0.5, y);
      ctx.globalAlpha = 1;
      ctx.fillStyle = primaryHex;
    });
  } else {
    ctx.font = '900 72px Consolas, monospace';
    ctx.fillText(textLines[0] || 'NEO-05', c.width * 0.5, c.height * 0.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = 0.5;
    ctx.fillText(textLines[0] || 'NEO-05', c.width * 0.5, c.height * 0.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWorld3CyberRain() {
  const group = new THREE.Group();
  group.name = 'World3_VoxelCyberRain';

  // REAL THREE.Reflector WET ASPHALT MIRROR FLOOR (custom rippled shader!)
  const reflectorShader = createWetAsphaltReflectorShader();
  const wetRoadReflector = new Reflector(new THREE.PlaneGeometry(46, 18), {
    clipBias: 0.004,
    textureWidth: 1024,
    textureHeight: 512,
    color: 0x162436,
    shader: reflectorShader,
    multisample: 2,
  });
  wetRoadReflector.rotation.x = -Math.PI / 2;
  wetRoadReflector.position.set(0, 0.0, -1.5);
  group.add(wetRoadReflector);

  // Towering Layered Cyberpunk Alley Buildings (back corridor wall + distant skyline)
  const alleyScroll = new THREE.Group();
  group.add(alleyScroll);

  const bldgMats = [301, 302, 303, 304].map((s) => {
    const tex = paintBuildingWindowTexture(s);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0x5886a8),
      emissiveIntensity: 0.72,
      roughness: 0.45,
      metalness: 0.55,
    });
  });

  // HDR emissive neon billboard materials (crisp readable glyphs + clean Bloom & Reflector reflections!)
  const neonSigns = [
    { tex: paintNeonBillboardCanvas(['電', '脳', '飛', '行', '03'], '#00F0FF', true), col: new THREE.Color(0.18, 1.52, 1.92), w: 1.15, h: 3.15 },
    { tex: paintNeonBillboardCanvas(['鳥', '便', '光', '速', '5X'], '#F5A623', true), col: new THREE.Color(1.75, 1.08, 0.24), w: 1.15, h: 3.15 },
    { tex: paintNeonBillboardCanvas(['CYBER-05'], '#00F0FF', false), col: new THREE.Color(0.18, 1.58, 1.96), w: 2.35, h: 1.02 },
    { tex: paintNeonBillboardCanvas(['NEO-DOCK'], '#F5A623', false), col: new THREE.Color(1.75, 1.12, 0.24), w: 2.35, h: 1.02 },
  ].map((s) => ({
    ...s,
    mat: new THREE.MeshBasicMaterial({ map: s.tex, color: s.col, side: THREE.DoubleSide }),
  }));

  const rng = mulberry32(3307);
  const bldgSpacing = 3.8;
  const bldgCount = 12;
  const bldgSlots = [];
  for (let i = 0; i < bldgCount; i++) {
    const slot = new THREE.Group();
    const w = 2.6 + rng() * 1.1;
    const h = 7.0 + rng() * 6.5;
    const d = 3.2 + rng() * 1.4;
    // Leave generous rain-alley depth so hero & sky mist stay super readable!
    const zPos = -5.0 - (i % 3) * 1.35;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bldgMats[i % bldgMats.length]);
    tower.position.set(0, h * 0.5, zPos);
    slot.add(tower);

    // Architectural ledge + glowing neon trim tube along shopfront
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.22, d + 0.5), new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.4, metalness: 0.7 }));
    ledge.position.set(0, 2.35, zPos + 0.25);
    slot.add(ledge);

    const trimGlow = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.1, 0.06, 0.08),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? new THREE.Color(0.15, 2.1, 2.5) : new THREE.Color(2.3, 1.4, 0.28) })
    );
    trimGlow.position.set(0, 2.24, zPos + d * 0.5 + 0.45);
    slot.add(trimGlow);

    // Glowing Vertical / Horizontal Neon Billboard projecting out into the rain alley!
    const ns = neonSigns[i % neonSigns.length];
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(ns.w, ns.h), ns.mat);
    signMesh.position.set((i % 2 === 0 ? 0.55 : -0.55), 3.1 + (i % 3) * 1.05, zPos + d * 0.5 + 0.55);
    signMesh.rotation.y = (i % 2 === 0 ? -0.18 : 0.18);
    slot.add(signMesh);

    const baseX = (i - bldgCount * 0.5) * bldgSpacing;
    slot.position.x = baseX;
    alleyScroll.add(slot);
    bldgSlots.push({ slot, baseX });
  }

  // Distant skyscraper silhouette row across the misty alley
  const farSkyline = new THREE.Group();
  group.add(farSkyline);
  for (let i = 0; i < 10; i++) {
    const h = 11 + (i * 3.7) % 10;
    const farB = new THREE.Mesh(new THREE.BoxGeometry(3.4, h, 3.0), bldgMats[(i + 1) % bldgMats.length]);
    farB.position.set(-18 + i * 4.2, h * 0.5, -14.5 - (i % 2) * 2.5);
    farSkyline.add(farB);
  }

  // Volumetric Angled Light Beams cutting down through the rainy alley!
  const volBeamMatCyan = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.10, 0.72, 0.95),
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const volBeamMatAmber = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.95, 0.58, 0.14),
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const volBeams = [];
  for (let i = 0; i < 6; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.45, 9.5, 16, 1, true), i % 2 === 0 ? volBeamMatCyan : volBeamMatAmber);
    cone.position.set(-10 + i * 4.2, 4.4, -3.4 - (i % 2) * 1.2);
    cone.rotation.z = -0.26;
    group.add(cone);
    volBeams.push(cone);
  }

  // 700 Falling Slanting Rain Streaks (InstancedMesh)
  const rainCount = 700;
  const rainGeo = new THREE.BoxGeometry(0.008, 0.56, 0.008);
  const rainMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.72, 1.05, 1.35),
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  const rainRng = mulberry32(3344);
  const rainData = Array.from({ length: rainCount }, () => ({
    x: (rainRng() - 0.5) * 16.0,
    y: rainRng() * 8.5,
    z: -5.5 + rainRng() * 9.0,
    spd: 9.5 + rainRng() * 5.0,
  }));
  group.add(rainInst);

  // --- EXPLOSIVE CYAN WATER SPLASH BURST AT t = 27.5s! ---
  const splashCount = 190;
  const splashGeo = new THREE.BoxGeometry(0.030, 0.030, 0.030); // Crisp voxel-styled glowing droplets!
  const splashMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.48, 1.85), // Vivid cyan glow without whiteout!
    transparent: true,
    opacity: 0.88,
  });
  const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
  const sRng = mulberry32(2750);
  const splashData = Array.from({ length: splashCount }, (_, idx) => {
    const fromRear = idx < 120;
    const ang = -Math.PI * 0.65 + (sRng() - 0.5) * 1.15;
    const spd = 2.2 + sRng() * 4.6;
    return {
      ox: fromRear ? -0.52 : 0.48,
      oz: (sRng() - 0.5) * 0.24,
      vx: -Math.abs(Math.cos(ang) * spd) - 0.8,
      vy: 1.4 + sRng() * 3.8,
      vz: (sRng() - 0.5) * 2.4,
      sc: 0.45 + sRng() * 1.05,
    };
  });
  group.add(splashInst);

  // Expanding glowing cyan puddle impact ripple rings!
  const rippleRings = [];
  for (let i = 0; i < 3; i++) {
    const rm = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 36),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.2, 2.7), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    rm.rotation.x = -Math.PI / 2;
    rm.position.set(i === 0 ? -0.52 : 0.48, 0.012, 0);
    group.add(rm);
    rippleRings.push(rm);
  }

  // --- GLOWING LUMINOUS TAKEOFF PIER (Active 30.5-34.5s leading into Act 4 launch!) ---
  const pierGroup = new THREE.Group();
  group.add(pierGroup);
  const pierDeck = new THREE.Mesh(
    new THREE.BoxGeometry(14.0, 0.35, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x121e2e, roughness: 0.28, metalness: 0.78 })
  );
  pierDeck.position.set(0, -0.18, 0);
  pierGroup.add(pierDeck);
  const pierEdgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.25, 1.65, 0.45) }); // Cyber-gold launch strips!
  const pierCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 2.25, 2.65) });
  for (const zEdge of [-1.45, 1.45]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.06, 0.08), pierEdgeMat);
    strip.position.set(0, 0.02, zEdge);
    pierGroup.add(strip);
    for (let k = -6; k <= 6; k += 2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), new THREE.MeshStandardMaterial({ color: 0x1b293c, metalness: 0.8, roughness: 0.3 }));
      post.position.set(k, 0.36, zEdge);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), k >= 2 ? pierEdgeMat : pierCyanMat);
      cap.position.set(k, 0.78, zEdge);
      pierGroup.add(post, cap);
    }
  }
  const dummy = new THREE.Object3D();

  function update(t, state) {
    const visible = state.dim3Weight > 0.01 || (t >= 31.5 && t <= 35.2);
    group.visible = visible;
    if (!visible) return;

    // Update Reflector wet-asphalt shader uniforms
    wetRoadReflector.material.uniforms.uTime.value = t;
    wetRoadReflector.material.uniforms.uScrollX.value = state.travelDist * 1.15;

    // Open alley buildings cleanly BEFORE pier takeoff (30.2-32.5s) so deep Astral Nebula shines at t=33.8s!
    const alleyOpen = 1.0 - smoothstep(30.2, 32.5, t);
    alleyScroll.visible = alleyOpen > 0.01;
    farSkyline.visible = alleyOpen > 0.01;
    farSkyline.position.y = lerp(-16.0, 0.0, alleyOpen);
    volBeams.forEach((vb) => { vb.visible = alleyOpen > 0.05; });
    wetRoadReflector.visible = state.dim3Weight > 0.05 && t < 32.8;

    const span = bldgCount * bldgSpacing;
    const shift = state.travelDist * 1.35;
    bldgSlots.forEach(({ slot, baseX }) => {
      slot.position.x = (((baseX - shift + span * 10.5) % span) - span * 0.5);
      slot.position.y = lerp(-12.0, 0.0, alleyOpen);
    });

    // Rain streaks fall & slant dynamically in wind!
    rainInst.visible = t < 34.4;
    if (rainInst.visible) {
      for (let i = 0; i < rainCount; i++) {
        const rd = rainData[i];
        const rx = (((rd.x - t * 3.8 + 160) % 16.0) - 8.0);
        const ry = (((rd.y - t * rd.spd + 850) % 8.5));
        dummy.position.set(rx, ry, rd.z);
        dummy.rotation.set(0, 0, -0.22);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rainInst.setMatrixAt(i, dummy.matrix);
      }
      rainInst.instanceMatrix.needsUpdate = true;
    }

    // Explosive cyan splash burst at t = 27.5s! (Peak arc right at t = 27.6s!)
    const dtSplash = t - 27.42;
    const splashActive = dtSplash >= 0 && dtSplash <= 1.25;
    splashInst.visible = splashActive;
    rippleRings.forEach((rm, idx) => {
      const rt = dtSplash - idx * 0.05;
      rm.visible = splashActive && rt > 0 && rt < 0.85;
      if (rm.visible) {
        const s = 0.6 + rt * 7.5;
        rm.scale.set(s, s, 1);
        rm.material.opacity = clamp((1.0 - rt / 0.85) * 0.9, 0, 0.9);
      }
    });
    if (splashActive) {
      const fade = clamp(1.0 - dtSplash / 1.25, 0, 1);
      splashMat.opacity = fade;
      for (let i = 0; i < splashCount; i++) {
        const d = splashData[i];
        const x = d.ox + d.vx * dtSplash;
        const y = Math.max(0.02, 0.04 + d.vy * dtSplash - 4.8 * dtSplash * dtSplash);
        const z = d.oz + d.vz * dtSplash;
        dummy.position.set(x, y, z);
        dummy.rotation.set(dtSplash * 6, dtSplash * 5, dtSplash * 4);
        dummy.scale.setScalar(d.sc * fade);
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;
    }

    // Luminous Takeoff Pier slides smoothly under wheels at 30.8-34.8s, falling behind as pelican lifts off!
    const pierActive = t >= 30.6 && t <= 35.0;
    pierGroup.visible = pierActive;
    if (pierActive) {
      const enter = smoothstep(30.6, 32.4, t);
      const leave = smoothstep(33.2, 35.0, t);
      // Pier end sits right under the takeoff point at t=33.4s, then sweeps back and downward!
      pierGroup.position.set(lerp(12.0, -2.5, enter) - leave * 14.0, -leave * 2.5, 0);
    }
  }

  return { group, update };
}

// ============================================================================
// WORLD 4: ASTRAL ORIGAMI UNIVERSE
// Custom GLSL Starlight & Violet-Indigo Nebula Sky Dome,
// 120 Folded Origami Cranes gliding in formation with flapping wings,
// 48 Glowing Floating Sky Lanterns (UnrealBloomPass!),
// 5 Colossal Luminous Dimensional Portal Rings aligned in majestic depth!
// ============================================================================
function createWorld4AstralOrigami() {
  const group = new THREE.Group();
  group.name = 'World4_AstralOrigami';

  const nebulaSky = createAstralNebulaSkyDome();
  group.add(nebulaSky);

  // --- 120 FOLDED ORIGAMI CRANES GLIDING IN FORMATION (Body + Articulated Flapping Wings!) ---
  const craneCount = 120;
  const craneBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf9eed2,
    emissive: new THREE.Color(0x6e4a12),
    emissiveIntensity: 0.55,
    roughness: 0.45,
    metalness: 0.35,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const craneWingMat = new THREE.MeshStandardMaterial({
    color: 0xfad35c,
    emissive: new THREE.Color(0x885610),
    emissiveIntensity: 0.65,
    roughness: 0.32,
    metalness: 0.68,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  // Origami crane diamond body + pointed beak/tail geometry
  const bodyGeo = new THREE.ConeGeometry(0.08, 0.42, 4);
  bodyGeo.rotateZ(-Math.PI / 2);
  // Folded triangular crane wing geometry (pivoted at inner root edge!)
  const wingGeoL = new THREE.BufferGeometry();
  wingGeoL.setAttribute('position', new THREE.Float32BufferAttribute([
    0.12, 0.0, 0.0,   -0.14, 0.0, 0.0,   -0.02, 0.04, 0.34,
  ], 3));
  wingGeoL.computeVertexNormals();

  const wingGeoR = new THREE.BufferGeometry();
  wingGeoR.setAttribute('position', new THREE.Float32BufferAttribute([
    0.12, 0.0, 0.0,   -0.02, 0.04, -0.34,  -0.14, 0.0, 0.0,
  ], 3));
  wingGeoR.computeVertexNormals();

  const craneBodies = new THREE.InstancedMesh(bodyGeo, craneBodyMat, craneCount);
  const craneWingsL = new THREE.InstancedMesh(wingGeoL, craneWingMat, craneCount);
  const craneWingsR = new THREE.InstancedMesh(wingGeoR, craneWingMat, craneCount);
  group.add(craneBodies, craneWingsL, craneWingsR);

  const cRng = mulberry32(4404);
  const craneData = Array.from({ length: craneCount }, (_, i) => {
    // Sweeping V-ribbon stream swirling around the pelican and heading straight through the 5 portals!
    const u = i / craneCount;
    return {
      x: lerp(-12, 16, u) + (cRng() - 0.5) * 3.5,
      y: 0.8 + Math.sin(u * Math.PI * 2) * 2.4 + (cRng() - 0.5) * 3.6,
      z: -6.5 + cRng() * 11.0,
      spd: 1.4 + cRng() * 1.4,
      phase: cRng() * Math.PI * 2,
      scale: 0.55 + cRng() * 0.72,
    };
  });

  // --- 48 GLOWING FLOATING SKY LANTERNS (Crisp golden paper glow for UnrealBloomPass!) ---
  const lanternCount = 48;
  const lanternBodyGeo = new THREE.CylinderGeometry(0.20, 0.13, 0.34, 7);
  const lanternShellMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.32, 0.84, 0.24),
  });
  const lanternCoreGeo = new THREE.SphereGeometry(0.075, 6, 6);
  const lanternCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.85, 1.32, 0.44),
  });
  const lanternShells = new THREE.InstancedMesh(lanternBodyGeo, lanternShellMat, lanternCount);
  const lanternCores = new THREE.InstancedMesh(lanternCoreGeo, lanternCoreMat, lanternCount);
  group.add(lanternShells, lanternCores);

  const lRng = mulberry32(4419);
  const lanternData = Array.from({ length: lanternCount }, () => ({
    x: (lRng() - 0.5) * 24.0,
    y: -1.5 + lRng() * 10.5,
    z: -14.0 + lRng() * 16.0,
    spdY: 0.25 + lRng() * 0.35,
    phase: lRng() * Math.PI * 2,
    sc: 0.55 + lRng() * 0.85,
  }));

  // --- 5 COLOSSAL LUMINOUS DIMENSIONAL PORTAL RINGS ALIGNED IN MAJESTIC DEPTH ---
  const portals = [];
  const goldFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf7c948,
    metalness: 0.88,
    roughness: 0.22,
    emissive: new THREE.Color(0x8c6014),
    emissiveIntensity: 0.75,
    flatShading: true,
  });
  const portalGlowRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.48, 1.06, 0.32),
  });

  // Positioned cleanly in sweeping depth ahead (+X, receding into -Z) just like K4_astral_origami!
  const portalConfigs = [
    { x: 4.8,  y: 2.35, z: -1.8, r: 2.85, rotY: -0.78 },
    { x: 9.2,  y: 2.55, z: -5.4, r: 3.35, rotY: -0.72 },
    { x: 14.0, y: 2.75, z: -9.6, r: 3.85, rotY: -0.66 },
    { x: 19.4, y: 2.95, z: -14.4, r: 4.35, rotY: -0.60 },
    { x: 25.4, y: 3.15, z: -19.8, r: 4.90, rotY: -0.54 },
  ];

  portalConfigs.forEach((cfg, idx) => {
    const pg = new THREE.Group();
    pg.position.set(cfg.x, cfg.y, cfg.z);
    pg.rotation.y = cfg.rotY;

    const energyMat = createPortalEnergyMaterial();
    energyMat.uniforms.uPhase.value = idx * 1.15;
    const energyDisc = new THREE.Mesh(new THREE.PlaneGeometry(cfg.r * 2.3, cfg.r * 2.3), energyMat);
    pg.add(energyDisc);

    // Outer metallic astrolabe portal frame + inner luminous bloom ring
    const outerFrame = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, 0.09, 6, 42), goldFrameMat);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(cfg.r * 0.88, 0.036, 6, 48), portalGlowRingMat);
    pg.add(outerFrame, glowRing);

    // Celestial compass spikes around each portal ring
    const runeRing = new THREE.Group();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), k % 3 === 0 ? portalGlowRingMat : goldFrameMat);
      spike.position.set(Math.cos(a) * (cfg.r + 0.14), Math.sin(a) * (cfg.r + 0.14), 0);
      runeRing.add(spike);
    }
    pg.add(runeRing);

    group.add(pg);
    portals.push({ group: pg, energyMat, runeRing, cfg });
  });

  // --- 260 GOLDEN STARDUST TRAIL PARTICLES ---
  const dustCount = 260;
  const dustGeo = new THREE.OctahedronGeometry(0.032, 0);
  const dustMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.75, 0.72) });
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
  const dRng = mulberry32(4488);
  const dustData = Array.from({ length: dustCount }, () => ({
    u: dRng(),
    oy: (dRng() - 0.5) * 1.6,
    oz: (dRng() - 0.5) * 1.8,
    phase: dRng() * Math.PI * 2,
    sc: 0.4 + dRng() * 0.9,
  }));
  group.add(dustInst);

  const dummy = new THREE.Object3D();
  const wingDummy = new THREE.Object3D();

  function update(t, state) {
    const visible = state.dim4Weight > 0.01;
    group.visible = visible;
    if (!visible) return;

    nebulaSky.material.uniforms.uTime.value = t;

    // Electric-cyan blueprint loop resonance awakening gently at 38.8-40.0s!
    const cyanRes = smoothstep(38.7, 39.85, t);
    const portalApproach = smoothstep(33.2, 39.4, t);

    portals.forEach((p, idx) => {
      p.energyMat.uniforms.uTime.value = t;
      p.energyMat.uniforms.uCyanBlend.value = cyanRes;
      p.runeRing.rotation.z = t * (idx % 2 === 0 ? 0.35 : -0.28);
      // Portals glide steadily toward the soaring pelican so at 36.5s all 5 align heroically & at 39.2s pelican glides through!
      const shiftX = portalApproach * 7.5;
      p.group.position.x = p.cfg.x - shiftX + 3.2;
      p.group.position.y = p.cfg.y + Math.sin(t * 0.9 + idx) * 0.14;
    });

    // Update 120 folded origami cranes with synchronized flapping wings!
    for (let i = 0; i < craneCount; i++) {
      const cd = craneData[i];
      const cx = (((cd.x + t * cd.spd + 280) % 28.0) - 12.0);
      const cy = cd.y + Math.sin(t * 1.4 + cd.phase) * 0.45 + state.flightY * 0.45;
      const cz = cd.z + Math.cos(t * 0.9 + cd.phase) * 0.4;
      const bank = Math.sin(t * 1.2 + cd.phase) * 0.18;
      const flap = Math.sin(t * 6.8 + cd.phase) * 0.62;

      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(bank, -0.22, Math.cos(t * 1.4 + cd.phase) * 0.14);
      dummy.scale.setScalar(cd.scale);
      dummy.updateMatrix();
      craneBodies.setMatrixAt(i, dummy.matrix);

      wingDummy.position.set(cx, cy, cz);
      wingDummy.rotation.set(bank + flap, -0.22, 0);
      wingDummy.scale.setScalar(cd.scale);
      wingDummy.updateMatrix();
      craneWingsL.setMatrixAt(i, wingDummy.matrix);

      wingDummy.rotation.set(bank - flap, -0.22, 0);
      wingDummy.updateMatrix();
      craneWingsR.setMatrixAt(i, wingDummy.matrix);
    }
    craneBodies.instanceMatrix.needsUpdate = true;
    craneWingsL.instanceMatrix.needsUpdate = true;
    craneWingsR.instanceMatrix.needsUpdate = true;

    // Float 48 glowing sky lanterns gently upward
    for (let i = 0; i < lanternCount; i++) {
      const ld = lanternData[i];
      const ly = (((ld.y + t * ld.spdY + 120) % 10.5) - 1.2) + state.flightY * 0.3;
      const lx = ld.x + Math.sin(t * 0.7 + ld.phase) * 0.45;
      dummy.position.set(lx, ly, ld.z);
      dummy.rotation.set(0, t * 0.4 + ld.phase, Math.sin(t * 0.9 + ld.phase) * 0.08);
      dummy.scale.setScalar(ld.sc);
      dummy.updateMatrix();
      lanternShells.setMatrixAt(i, dummy.matrix);
      dummy.position.y -= 0.06 * ld.sc;
      dummy.updateMatrix();
      lanternCores.setMatrixAt(i, dummy.matrix);
    }
    lanternShells.instanceMatrix.needsUpdate = true;
    lanternCores.instanceMatrix.needsUpdate = true;

    // Golden stardust wake behind the soaring pelican!
    for (let i = 0; i < dustCount; i++) {
      const dd = dustData[i];
      const age = (dd.u + t * 0.42) % 1.0;
      const dx = 0.2 - age * 8.5;
      const dy = state.flightY + 1.05 + dd.oy * age + Math.sin(t * 2.5 + dd.phase) * 0.25;
      const dz = dd.oz * age;
      dummy.position.set(dx, dy, dz);
      dummy.rotation.set(t * 3 + dd.phase, t * 2, 0);
      dummy.scale.setScalar(dd.sc * (1.0 - age));
      dummy.updateMatrix();
      dustInst.setMatrixAt(i, dummy.matrix);
    }
    dustInst.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}

// ============================================================================
// COMBINED 5-WORLD ORCHESTRATOR
// ============================================================================
export function createFiveWorlds(scene) {
  const w0 = createWorld0Blueprint();
  const w1 = createWorld1Sketchbook();
  const w2 = createWorld2GhibliCoast();
  const w3 = createWorld3CyberRain();
  const w4 = createWorld4AstralOrigami();

  scene.add(w0.group, w1.group, w2.group, w3.group, w4.group);

  return {
    update(t, state) {
      w0.update(t, state);
      w1.update(t, state);
      w2.update(t, state);
      w3.update(t, state);
      w4.update(t, state);
    },
  };
}
