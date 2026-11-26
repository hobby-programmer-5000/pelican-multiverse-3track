import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const TRACK_DIR = path.join(ROOT, 'tracks', 'track1_threejs_glsl');
const AUDIO_PATH = path.join(ROOT, 'audio', 'pelican_master.m4a');

const IS_PREVIEW = process.argv.includes('--preview') && !process.argv.includes('--final');
const MODE = IS_PREVIEW ? 'preview' : 'final';

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const DURATION = 40.0;
const TOTAL_FRAMES = Math.round(DURATION * FPS); // 1200 frames (0..1199)

// 10 Synchronized Keyframe Timestamps across all 4 Acts & 5 Morphs
const KEYFRAME_TIMES = [2.0, 6.2, 8.8, 14.8, 18.5, 24.6, 27.6, 33.8, 36.5, 39.2];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No local Chrome/Chromium executable found. Set CHROME_PATH.');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'tracks/track1_threejs_glsl/index.html' : urlPath.replace(/^\/+/, '');
      const full = path.join(ROOT, rel);
      if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end(`Not found: ${rel}`);
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function buildContactSheet(stillPaths, outSheetPath) {
  // Build crisp 2x5 contact sheet (2400x540 -> each tile 480x270) via FFmpeg filter_complex!
  const inputs = stillPaths.flatMap((p) => ['-i', p]);
  const filters = [];
  for (let i = 0; i < stillPaths.length; i++) {
    filters.push(`[${i}:v]scale=480:270:flags=lanczos[v${i}]`);
  }
  const stackInputs = stillPaths.map((_, i) => `[v${i}]`).join('');
  filters.push(`${stackInputs}xstack=inputs=10:layout=0_0|480_0|960_0|1440_0|1920_0|0_270|480_270|960_270|1440_270|1920_270[out]`);

  const res = spawnSync(
    'ffmpeg',
    ['-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', outSheetPath],
    { encoding: 'utf-8' }
  );
  if (res.status !== 0) {
    throw new Error(`FFmpeg contact sheet failed: ${res.stderr?.slice(-400)}`);
  }
}

async function computeMeanAbsDiffRGB(page, b64A, b64B) {
  return page.evaluate(
    async ([a, b]) => {
      const loadImg = (src) =>
        new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = rej;
          im.src = 'data:image/png;base64,' + src;
        });
      const [imA, imB] = await Promise.all([loadImg(a), loadImg(b)]);
      const cA = document.createElement('canvas'); cA.width = imA.width; cA.height = imA.height;
      const cB = document.createElement('canvas'); cB.width = imB.width; cB.height = imB.height;
      const ctxA = cA.getContext('2d'); ctxA.drawImage(imA, 0, 0);
      const ctxB = cB.getContext('2d'); ctxB.drawImage(imB, 0, 0);
      const dA = ctxA.getImageData(0, 0, imA.width, imA.height).data;
      const dB = ctxB.getImageData(0, 0, imB.width, imB.height).data;
      let sum = 0;
      const nPix = imA.width * imA.height;
      for (let i = 0; i < dA.length; i += 4) {
        sum += Math.abs(dA[i] - dB[i]) + Math.abs(dA[i + 1] - dB[i + 1]) + Math.abs(dA[i + 2] - dB[i + 2]);
      }
      return sum / (nPix * 3);
    },
    [b64A, b64B]
  );
}

async function run() {
  const { server, port } = await startServer();

  // Isolate preview vs final still directories and clean before render!
  const stillsDir = path.join(TRACK_DIR, `stills_${MODE}`);
  fs.rmSync(stillsDir, { recursive: true, force: true });
  fs.mkdirSync(stillsDir, { recursive: true });

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });

  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  const consoleErrors = [];
  const consoleWarnings = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (m) => {
    if (m.type() === 'error') {
      consoleErrors.push(m.text());
      console.error('[CONSOLE ERROR]', m.text());
    } else if (m.type() === 'warning') {
      consoleWarnings.push(m.text());
    }
  });
  page.on('pageerror', (e) => {
    pageErrors.push(String(e));
    console.error('[PAGE ERROR]', e);
  });
  page.on('requestfailed', (r) => {
    failedRequests.push(`${r.url()} -> ${r.failure()?.errorText}`);
    console.error('[REQ FAILED]', r.url(), r.failure()?.errorText);
  });

  await page.goto(`http://127.0.0.1:${port}/tracks/track1_threejs_glsl/index.html?film=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.renderAt === 'function', null, { timeout: 20000 });

  const t0 = Date.now();
  const stillPaths = [];
  const telemetry = [];
  const savedKeyB64 = new Map();

  if (IS_PREVIEW) {
    console.log(`[TRACK 1 PREVIEW] Rendering ${KEYFRAME_TIMES.length} keyframes at ${WIDTH}x${HEIGHT}...`);
    for (let i = 0; i < KEYFRAME_TIMES.length; i++) {
      const t = KEYFRAME_TIMES[i];
      const tel = await page.evaluate((sec) => window.renderAt(sec), t);
      const b64 = await page.evaluate(() => document.getElementById('outputCanvas').toDataURL('image/png').slice(22));
      const filePath = path.join(stillsDir, `kf_${String(i).padStart(2, '0')}_t${t.toFixed(1)}s.png`);
      fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
      stillPaths.push(filePath);
      savedKeyB64.set(t, b64);
      telemetry.push(tel);
      console.log(`  [KF ${i + 1}/10] t=${t.toFixed(1)}s | Morph=${tel.activeMorph} | HeroW=${tel.heroPixelWidth}px | Bank=${tel.bankDeg}deg | FlightY=${tel.flightY}m`);
    }

    // Seek Consistency Spot Check (pixel MAE < 0.01)
    const seekChecks = [];
    for (const t of [36.5, 18.5, 6.2, 27.6, 2.0]) {
      await page.evaluate((sec) => window.renderAt(sec), t);
      const b64 = await page.evaluate(() => document.getElementById('outputCanvas').toDataURL('image/png').slice(22));
      const mae = await computeMeanAbsDiffRGB(page, savedKeyB64.get(t), b64);
      seekChecks.push({ t, mae: Number(mae.toFixed(6)), pass: mae < 0.01 });
    }

    const sheetPath = path.join(TRACK_DIR, 'preview_contact_sheet_2x5.png');
    buildContactSheet(stillPaths, sheetPath);

    const elapsed = Number(((Date.now() - t0) / 1000).toFixed(2));
    const report = {
      mode: 'preview',
      elapsedSec: elapsed,
      contactSheet: sheetPath,
      stillsDir,
      runtime: { consoleErrors, consoleWarnings, pageErrors, failedRequests },
      seekDeterminism: seekChecks,
      telemetry,
    };
    fs.writeFileSync(path.join(TRACK_DIR, 'preview_report.json'), JSON.stringify(report, null, 2), 'utf-8');
    console.log(`[TRACK 1 PREVIEW DONE] ${elapsed}s | Errors=${consoleErrors.length + pageErrors.length + failedRequests.length} | SeekAllPass=${seekChecks.every((x) => x.pass)} | Sheet=${sheetPath}`);
  } else {
    // FULL 1200-FRAME FINAL RENDER (1920x1080 @ 30fps) + Audio Mux!
    const videoOnlyPath = path.join(TRACK_DIR, 'track1_video_only_1080p.mp4');
    const finalMp4Path = path.join(TRACK_DIR, 'TRACK1_THREEJS_GLSL_1080p.mp4');

    const ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'png',
        '-framerate', String(FPS),
        '-i', '-',
        '-c:v', 'libx264',
        '-profile:v', 'high',
        '-pix_fmt', 'yuv420p',
        '-crf', '16',
        '-preset', 'medium',
        '-r', String(FPS),
        videoOnlyPath,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );
    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });

    const keyFrameMap = new Map(KEYFRAME_TIMES.map((sec, idx) => [Math.min(TOTAL_FRAMES - 1, Math.round(sec * FPS)), { idx, sec }]));
    const orderedStillPaths = new Array(KEYFRAME_TIMES.length);

    console.log(`[TRACK 1 FINAL] Rendering ${TOTAL_FRAMES} frames (${WIDTH}x${HEIGHT} @ ${FPS}fps)...`);
    for (let f = 0; f < TOTAL_FRAMES; f++) {
      const t = f / FPS;
      const tel = await page.evaluate((sec) => window.renderAt(sec), t);
      const b64 = await page.evaluate(() => document.getElementById('outputCanvas').toDataURL('image/png').slice(22));
      const pngBuf = Buffer.from(b64, 'base64');

      if (keyFrameMap.has(f)) {
        const { idx, sec } = keyFrameMap.get(f);
        const fp = path.join(stillsDir, `kf_${String(idx).padStart(2, '0')}_t${sec.toFixed(1)}s.png`);
        fs.writeFileSync(fp, pngBuf);
        orderedStillPaths[idx] = fp;
        savedKeyB64.set(f, b64);
      }
      if (f % 15 === 0 || keyFrameMap.has(f)) {
        telemetry.push({ frame: f, ...tel });
      }
      if (!ff.stdin.write(pngBuf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if ((f + 1) % 100 === 0 || f === TOTAL_FRAMES - 1) {
        const el = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`  [FRAME ${f + 1}/${TOTAL_FRAMES}] (${el}s) Morph=${tel.activeMorph} HeroW=${tel.heroPixelWidth}px`);
      }
    }

    ff.stdin.end();
    await new Promise((resolve, reject) => {
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${ffErr.slice(-400)}`))));
    });

    // Seek Consistency Check (MAE < 0.01)
    const seekChecks = [];
    for (const [f, origB64] of [...savedKeyB64.entries()].reverse().slice(0, 5)) {
      const t = f / FPS;
      await page.evaluate((sec) => window.renderAt(sec), t);
      const b64 = await page.evaluate(() => document.getElementById('outputCanvas').toDataURL('image/png').slice(22));
      const mae = await computeMeanAbsDiffRGB(page, origB64, b64);
      seekChecks.push({ frame: f, t: Number(t.toFixed(4)), mae: Number(mae.toFixed(6)), pass: mae < 0.01 });
    }

    // Mux with mastered audio when audio/pelican_master.m4a is present
    if (fs.existsSync(AUDIO_PATH)) {
      const mux = spawnSync(
        'ffmpeg',
        ['-y', '-i', videoOnlyPath, '-i', AUDIO_PATH, '-c:v', 'copy', '-c:a', 'copy', '-movflags', '+faststart', '-shortest', finalMp4Path],
        { encoding: 'utf-8' }
      );
      if (mux.status !== 0) {
        throw new Error(`FFmpeg audio mux failed: ${mux.stderr?.slice(-400)}`);
      }
    } else {
      fs.copyFileSync(videoOnlyPath, finalMp4Path);
    }

    const sheetPath = path.join(TRACK_DIR, 'final_contact_sheet_2x5.png');
    buildContactSheet(orderedStillPaths.filter(Boolean), sheetPath);

    const elapsed = Number(((Date.now() - t0) / 1000).toFixed(2));
    const report = {
      mode: 'final',
      elapsedSec: elapsed,
      outputMp4: finalMp4Path,
      contactSheet: sheetPath,
      stillsDir,
      runtime: { consoleErrors, consoleWarnings, pageErrors, failedRequests },
      seekDeterminism: seekChecks,
      telemetry,
    };
    fs.writeFileSync(path.join(TRACK_DIR, 'final_report.json'), JSON.stringify(report, null, 2), 'utf-8');
    console.log(`[TRACK 1 FINAL DONE] ${elapsed}s | Output=${finalMp4Path} | Errors=${consoleErrors.length + pageErrors.length + failedRequests.length} | SeekAllPass=${seekChecks.every((x) => x.pass)}`);
  }

  await browser.close();
  server.close();

  if (consoleErrors.length + pageErrors.length + failedRequests.length > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('[TRACK 1 FATAL]', err);
  process.exit(1);
});
