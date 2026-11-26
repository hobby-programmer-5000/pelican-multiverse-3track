"""
Track 2 — Pure Blender 5.3 EEVEE Next GPU Pipeline
PELICAN // FIVEFOLD (40.0s, 30fps, 1200 frames 1..1200, 1920x1080)

Synchronized Timeline (matching Track 1 & Track 3 + audio/pelican_master.m4a):
  - Act 1 (0.0–10.0s, F1–300):
      0.0–5.5s  (F1–165):   Morph 0 — Blueprint CAD WIREFRAME Pelican + Fourier Epicycles
                            (flat long-lens ortho side-on -> 35mm 3D perspective orbit at 3.5–5.5s)
      5.5–10.0s (F166–300): Morph 1 — 2D Hand-Drawn Toon (ShaderToRGB + SOLIDIFY ink outline)
                            Sketchbook Pelican + smiling sun, cottages, sunflowers, 12fps cadence
  - Act 2 (10.0–20.0s, F301–600):
      10.0–13.5s (F301–405): Sketchbook continues toward pop-up edge
      13.5–20.0s (F406–600): Pop-up unfold -> Morph 2 — SUBSURF Sculpted Painterly 3D Ghibli Coast
                             (arched stone viaduct, terracotta houses, lanterns, cypress, ocean, 3200K sun)
  - Act 3 (20.0–30.0s, F601–900):
      20.0–24.0s (F601–720): Golden-hour coastal finale approaching rift
      24.0–30.0s (F721–900): Morph 3 — TRUE Blender REMESH (mode='BLOCKS') Voxelized Cyberpunk Pelican
                             banking 14 deg in rain alley, mirror puddles, cyan/amber neon, puddle splash at t=27.5s!
  - Act 4 (30.0–40.0s, F901–1200):
      30.0–33.5s (F901–1005): Cyber Pier acceleration & launch
      33.5–40.0s (F1006–1200): Morph 4 — TRUE Blender DECIMATE + EDGE_SPLIT Sharp-Faceted Gold-Foil & Parchment
                               Origami Pelican + Astrolabe Wheels, 60 Cranes, Sky Lanterns, 5 Colossal Portals!

CLI Usage:
  Preview (6 keyframes + 2x3 contact sheet + save pelican_track2.blend):
    blender --background --factory-startup --python build_pelican_blender53.py -- --preview
  Final (1200 frames 1080p 30fps + optional audio/pelican_master.m4a mux):
    blender --background --factory-startup --python build_pelican_blender53.py -- --final
"""
import argparse
import math
import os
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

# Ensure local module imports resolve cleanly inside Blender Python
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from pelican_materials import create_all_materials, create_five_worlds, setup_render_and_compositor
from pelican_rig_builder import create_pelican_multiverse_rig, update_pelican_rig
from worlds_builder import build_all_five_worlds, update_active_world

PROJECT_ROOT = SCRIPT_DIR.parent.parent
AUDIO_PATH = PROJECT_ROOT / "audio" / "pelican_master.m4a"
BLEND_OUT = SCRIPT_DIR / "pelican_track2.blend"
PREVIEW_DIR = SCRIPT_DIR / "preview_frames"
FINAL_FRAMES_DIR = SCRIPT_DIR / "frames"
CONTACT_SHEET_OUT = SCRIPT_DIR / "preview_contact_sheet.png"
FINAL_MP4_OUT = SCRIPT_DIR / "TRACK2_BLENDER53_1080p.mp4"

PREVIEW_KEYFRAMES = [
    (60,   "F0060 (2.0s) // MORPH 0: BLUEPRINT WIREFRAME"),
    (255,  "F0255 (8.5s) // MORPH 1: TOON SKETCHBOOK 12FPS"),
    (450,  "F0450 (15.0s) // ACT 2 POP-UP: GHIBLI COAST REVEAL"),
    (555,  "F0555 (18.5s) // MORPH 2: SCULPTED 3D GHIBLI COAST"),
    (825,  "F0825 (27.5s) // MORPH 3: REMESH VOXEL CYBER RAIN"),
    (1080, "F1080 (36.0s) // MORPH 4: DECIMATE ORIGAMI ASTRAL"),
]


def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def lerp(a, b, u):
    return a + (b - a) * u


def smoothstep(e0, e1, x):
    u = clamp((x - e0) / max(1e-6, e1 - e0), 0.0, 1.0)
    return u * u * (3.0 - 2.0 * u)


def smootherstep(e0, e1, x):
    u = clamp((x - e0) / max(1e-6, e1 - e0), 0.0, 1.0)
    return u * u * u * (u * (u * 6.0 - 15.0) + 10.0)


def ease_out_back(u):
    u = clamp(u, 0.0, 1.0)
    c1 = 1.70158
    c3 = c1 + 1.0
    return 1.0 + c3 * ((u - 1.0) ** 3) + c1 * ((u - 1.0) ** 2)


def clear_factory_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_camera(scene):
    cam_data = bpy.data.cameras.new("Pelican_HeroCam")
    cam_data.clip_start = 0.05
    cam_data.clip_end = 250.0
    cam_data.sensor_width = 36.0
    cam_obj = bpy.data.objects.new("Pelican_HeroCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def aim_camera(cam_obj, pos: Vector, target: Vector, lens_mm: float):
    cam_obj.location = pos
    direction = target - pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam_obj.data.lens = lens_mm


def compute_state(frame: int):
    """Pure deterministic state machine for any frame 1..1200 (t in [0.0, 40.0))."""
    t = (frame - 1) / 30.0

    # Active Dimension & Genuine Blender Morph Switch
    if t < 5.5:
        active_dim = 0
        active_morph = 0
    elif t < 13.5:
        active_dim = 1
        active_morph = 1
    elif t < 24.0:
        active_dim = 2
        # Brief character pop-in right as coast unfolds (13.5..14.0 -> Morph 2 fully active by 14.0s, well before F450!)
        active_morph = 2 if t >= 13.9 else 1
    elif t < 33.5:
        active_dim = 3
        active_morph = 3
    else:
        active_dim = 4
        active_morph = 4

    # 12fps stepped animation cadence ONLY in Morph 1 Sketchbook!
    if active_dim == 1:
        t_anim = math.floor(t * 12.0) / 12.0
    else:
        t_anim = t

    # Continuous travel distance integral (pedals gently at 0-1s, lively in Coast/Cyber/Astral)
    if t_anim < 1.0:
        travel_dist = t_anim * 1.1
    else:
        travel_dist = 1.1 + (t_anim - 1.0) * 2.55 + (max(0.0, t_anim - 14.0) * 0.45) + (max(0.0, t_anim - 24.0) * 0.55)

    # Pop-up unfold progress for Ghibli Coast (13.5 -> 15.0s, springs to 1.0 right at F450!)
    popup_u = clamp((t - 13.5) / 1.42, 0.0, 1.0)
    popup_progress = ease_out_back(popup_u) if t >= 13.5 else 0.02

    # Cyber Rain banking 14 deg around t = 26.2..29.2s (peaking right at t = 27.5s / F825!)
    bank_u = smoothstep(26.0, 27.2, t) * (1.0 - smoothstep(28.4, 29.8, t))
    bank_rad = bank_u * math.radians(14.0)

    # Cyber Puddle Splash active around t = 26.9..28.5s (peaking dramatically at t = 27.5s / F825!)
    splash_t = (t - 26.85) if (26.85 <= t <= 28.6) else -1.0
    pier_mode = (30.0 <= t < 33.5)

    # Astral Origami Airborne Takeoff Arc (lifts off at 33.5s, soars at Z~2.1m through portals, descends gently at 39.2..40s)
    liftoff = smootherstep(33.2, 35.0, t)
    land_back = smootherstep(38.6, 39.95, t)
    air_u = liftoff * (1.0 - land_back)
    flight_z = air_u * (1.95 + math.sin((t - 33.5) * 1.35) * 0.16)
    pitch_rad = (
        smootherstep(33.1, 34.0, t) * (1.0 - smootherstep(34.5, 35.6, t)) * math.radians(14.0)
        + air_u * math.radians(4.5)
        - land_back * math.radians(8.0)
    )

    wing_spread = clamp(bank_u * 0.65 + air_u * 1.0, 0.0, 1.0)
    wing_flap_amt = air_u

    return {
        "t": t,
        "t_anim": t_anim,
        "active_dim": active_dim,
        "active_morph": active_morph,
        "travel_dist": travel_dist,
        "popup_progress": popup_progress,
        "bank_rad": bank_rad,
        "splash_t": splash_t,
        "pier_mode": pier_mode,
        "flight_z": flight_z,
        "pitch_rad": pitch_rad,
        "wing_spread": wing_spread,
        "wing_flap_amt": wing_flap_amt,
    }


def compute_camera(st: dict):
    """
    Cinematic multi-act camera choreography (Blender Z-up, camera sits on -Y looking toward +Y):
    Hero pelican + bicycle spans X in [-0.9..+0.9], Z in [0.0..1.9] (plus flight_z).
    Always keeps hero richly framed at >= 35% of screen width with breathtaking world vistas!
    """
    t = st["t"]
    fz = st["flight_z"]

    if t < 5.5:
        # Act 1a Blueprint: 0–3.5s flat quasi-ortho long lens (88mm) side-on -> 3.5–5.5s smooth 35mm 3D orbit!
        push = smoothstep(0.8, 3.4, t)
        orbit = smootherstep(3.5, 5.45, t)
        lens = lerp(86.0, 36.0, orbit)
        dist = lerp(lerp(8.2, 7.6, push), 4.1, orbit)
        azim = lerp(0.0, math.radians(28.0), orbit)
        cam_x = math.sin(azim) * dist
        cam_y = -math.cos(azim) * dist
        cam_z = lerp(1.02, 1.48, orbit)
        target = Vector((0.02, 0.0, 0.96))

    elif t < 13.5:
        # Act 1b Sketchbook: warm planar storybook side-tracking angle showing cottage, sunflowers & smiling sun!
        settle = smoothstep(5.5, 6.8, t)
        sway = math.sin((t - 5.5) * 0.65) * 0.12
        lens = lerp(36.0, 42.0, settle)
        cam_x = lerp(1.6, 0.28 + sway, settle)
        cam_y = lerp(-4.1, -4.65, settle)
        cam_z = lerp(1.48, 1.18, settle)
        target = Vector((0.18, 0.25, 1.05))

    elif t < 24.0:
        # Act 2 Ghibli Coast:
        #   13.5–16.5s (F450 at 15.0s!): Sweeping elevated coastal crane reveal showing viaduct, harbor town, glowing lanterns & wide sparkling turquoise ocean!
        #   16.5–24.0s (F555 at 18.5s!): Hero golden-hour 3/4 beauty tracking shot with lanterns, striped awnings, cherry petals & glittering ocean bay!
        reveal = smootherstep(13.5, 15.2, t)
        hero_push = smootherstep(16.0, 19.5, t)
        cam_x = lerp(0.45, -1.05, reveal) + hero_push * 1.45
        cam_y = lerp(-4.65, -5.15, reveal) + hero_push * 1.25
        cam_z = lerp(1.20, 1.92, reveal) - hero_push * 0.42 + math.sin(t * 0.75) * 0.04
        lens = lerp(42.0, 35.0, reveal) + hero_push * 5.0
        target = Vector((0.35 - hero_push * 0.15, 0.45, 1.02))

    elif t < 33.5:
        # Act 3 Cyberpunk Rain Alley (24mm dramatic low-angle chase, banking & wet puddle reflections at F825 = 27.5s!)
        u = smootherstep(24.0, 25.4, t)
        pier_u = smootherstep(30.0, 32.8, t)
        shake_x = math.sin(t * 17.3) * 0.014
        shake_z = math.cos(t * 21.1) * 0.012
        cam_x = lerp(1.05, 1.45, u) + pier_u * 0.45 + shake_x
        cam_y = lerp(-3.85, -3.15, u) - pier_u * 0.40
        cam_z = lerp(1.30, 0.74, u) + pier_u * 0.28 + shake_z
        lens = lerp(38.0, 26.0, u)  # dramatic wide cyberpunk cinema lens!
        target = Vector((0.12, 0.15, 0.92))

    else:
        # Act 4 Astral Origami Universe (33.5–40.0s, F1080 = 36.0s):
        # Majestic heroic crane angle soaring with origami wings, golden astrolabe wheels, 60 cranes & 5 aligned portals!
        lift_u = smootherstep(33.5, 35.6, t)
        loop_u = smootherstep(38.8, 39.98, t)
        bx = lerp(1.90, -1.35, lift_u)  # slightly behind-and-side 3/4 view looking ahead toward the 5 aligned portals!
        by = lerp(-3.55, -4.35, lift_u)
        bz = lerp(1.02, 2.55 + math.sin((t - 33.5) * 0.9) * 0.10, lift_u)
        cam_x = lerp(bx, 0.0, loop_u)
        cam_y = lerp(by, -8.2, loop_u)
        cam_z = lerp(bz, 1.02, loop_u)
        lens = lerp(lerp(26.0, 34.0, lift_u), 86.0, loop_u)
        target = Vector((lerp(0.65, 0.0, loop_u), lerp(0.55, 0.0, loop_u), lerp(0.95 + fz * 0.94, 0.96, loop_u)))

    return Vector((cam_x, cam_y, cam_z)), target, lens


def tune_look_and_glare(scene, glare_node, active_dim: int):
    """Per-dimension exposure, EEVEE Next raytracing/volumetric gating & Compositor Glare tuning."""
    eevee = scene.eevee
    # Enable screen-space raytracing only in reflective 3D worlds (Dim 2 Coast, Dim 3 Cyber, Dim 4 Gold Origami)
    # and volumetric shadows only in Dim 3 Cyber Mist for identical visuals at ~2x render speed!
    eevee.use_raytracing = active_dim in (2, 3, 4)
    eevee.use_volumetric_shadows = (active_dim == 3)
    scene.render.use_compositing = (active_dim != 1)

    if active_dim == 0:
        # Blueprint CAD: crisp luminous cyan wireframe Fog Glow!
        scene.view_settings.look = "AgX - Punchy"
        scene.view_settings.exposure = 0.10
        glare_node.inputs["Threshold"].default_value = 0.80
        glare_node.inputs["Strength"].default_value = 0.62
        glare_node.inputs["Size"].default_value = 0.62
    elif active_dim == 1:
        # Hand-Drawn Sketchbook: clean crisp paper & ink (minimal glare so paper never washes out!)
        scene.view_settings.look = "AgX - Medium High Contrast"
        scene.view_settings.exposure = 0.05
        glare_node.inputs["Threshold"].default_value = 2.50
        glare_node.inputs["Strength"].default_value = 0.12
        glare_node.inputs["Size"].default_value = 0.40
    elif active_dim == 2:
        # Sunlit Ghibli Coast: lush golden-hour bloom on water sparkles & lanterns!
        scene.view_settings.look = "AgX - Punchy"
        scene.view_settings.exposure = -0.15
        glare_node.inputs["Threshold"].default_value = 1.25
        glare_node.inputs["Strength"].default_value = 0.34
        glare_node.inputs["Size"].default_value = 0.60
    elif active_dim == 3:
        # Voxel Cyberpunk Rain Alley: vivid atmospheric neon Fog Glow!
        scene.view_settings.look = "AgX - Punchy"
        scene.view_settings.exposure = 0.12
        glare_node.inputs["Threshold"].default_value = 0.90
        glare_node.inputs["Strength"].default_value = 0.68
        glare_node.inputs["Size"].default_value = 0.72
    else:
        # Astral Origami Universe: radiant cosmic golden-violet bloom!
        scene.view_settings.look = "AgX - Punchy"
        scene.view_settings.exposure = 0.10
        glare_node.inputs["Threshold"].default_value = 0.85
        glare_node.inputs["Strength"].default_value = 0.64
        glare_node.inputs["Size"].default_value = 0.70


_LAST_APPLIED_DIM = None


def apply_frame(scene, cam_obj, rig, worlds_geo, world_dbs, glare_node, frame: int):
    global _LAST_APPLIED_DIM
    scene.frame_set(frame)
    st = compute_state(frame)
    d = st["active_dim"]

    if _LAST_APPLIED_DIM != d:
        scene.world = world_dbs[d]
        tune_look_and_glare(scene, glare_node, d)
        _LAST_APPLIED_DIM = d

    update_pelican_rig(
        rig,
        active_morph=st["active_morph"],
        t_anim=st["t_anim"],
        travel_dist=st["travel_dist"],
        flight_z=st["flight_z"],
        pitch_rad=st["pitch_rad"],
        bank_rad=st["bank_rad"],
        wing_spread=st["wing_spread"],
        wing_flap_amt=st["wing_flap_amt"],
    )
    update_active_world(
        worlds_geo,
        active_dim=d,
        t=st["t"],
        t_anim=st["t_anim"],
        travel_dist=st["travel_dist"],
        popup_progress=st["popup_progress"],
        splash_t=st["splash_t"],
        pier_mode=st["pier_mode"],
    )
    cam_pos, cam_target, cam_lens = compute_camera(st)
    aim_camera(cam_obj, cam_pos, cam_target, cam_lens)
    bpy.context.view_layer.update()
    return st


def build_contact_sheet_via_system_python(frame_paths_and_labels, out_path: Path):
    """Assemble crisp labeled 2x3 contact sheet using system Python's Pillow."""
    py_code = r"""
import sys, json
from PIL import Image, ImageDraw, ImageFont

items = json.loads(sys.argv[1])
out_path = sys.argv[2]

tw, th = 960, 540
banner_h = 44
cols, rows = 3, 2
sheet = Image.new("RGB", (cols * tw, rows * (th + banner_h)), (14, 18, 26))
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 20)
except Exception:
    font = ImageFont.load_default()

for idx, (fpath, label) in enumerate(items):
    r, c = divmod(idx, cols)
    x0 = c * tw
    y0 = r * (th + banner_h)
    im = Image.open(fpath).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
    sheet.paste(im, (x0, y0 + banner_h))
    draw.rectangle([x0, y0, x0 + tw - 1, y0 + banner_h - 1], fill=(18, 24, 36))
    draw.rectangle([x0, y0, x0 + 6, y0 + banner_h - 1], fill=(56, 232, 255))
    draw.text((x0 + 18, y0 + 12), label, fill=(242, 248, 255), font=font)

sheet.save(out_path, optimize=True)
print("CONTACT SHEET SAVED:", out_path, sheet.size)
"""
    import json
    payload = json.dumps([[str(p), lbl] for p, lbl in frame_paths_and_labels])
    res = subprocess.run(["python", "-c", py_code, payload, str(out_path)], capture_output=True, text=True)
    print(res.stdout.strip())
    if res.returncode != 0:
        print("CONTACT SHEET ERROR:", res.stderr)
        raise RuntimeError(f"Contact sheet generation failed: {res.stderr}")


def encode_and_mux_final():
    """Encode 1200 rendered PNG frames at 30fps H.264, muxing audio/pelican_master.m4a if present."""
    import shutil
    ffmpeg_bin = shutil.which("ffmpeg") or "ffmpeg"
    cmd = [
        ffmpeg_bin, "-y",
        "-framerate", "30",
        "-start_number", "1",
        "-i", str(FINAL_FRAMES_DIR / "frame_%04d.png"),
    ]
    if AUDIO_PATH.exists():
        cmd += ["-i", str(AUDIO_PATH), "-map", "0:v:0", "-map", "1:a:0", "-c:a", "copy", "-shortest"]
    cmd += [
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "17",
        "-pix_fmt", "yuv420p",
        "-r", "30",
        "-movflags", "+faststart",
        str(FINAL_MP4_OUT),
    ]
    print("[TRACK 2] Encoding & muxing final 1080p MP4:", " ".join(cmd))
    subprocess.run(cmd, check=True)
    print(f"[TRACK 2] FINAL MASTER READY: {FINAL_MP4_OUT} ({FINAL_MP4_OUT.stat().st_size:,} bytes)")


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    ap = argparse.ArgumentParser(description="Track 2 Pure Blender 5.3 EEVEE Next Pipeline")
    ap.add_argument("--preview", action="store_true", help="Render 6 keyframe stills + 2x3 contact sheet + save .blend")
    ap.add_argument("--final", action="store_true", help="Render all 1200 frames + encode & mux with master audio")
    ap.add_argument("--samples", type=int, default=20, help="EEVEE TAA render samples (default 20)")
    ap.add_argument("--start", type=int, default=1, help="Start frame for --final (default 1)")
    ap.add_argument("--end", type=int, default=1200, help="End frame for --final (default 1200)")
    ap.add_argument("--force", action="store_true", help="Re-render existing frames in --final")
    return ap.parse_args(argv)


def main():
    args = parse_args()
    if not args.preview and not args.final:
        args.preview = True

    t0 = time.time()
    print(f"[TRACK 2] Initializing Pure Blender {bpy.app.version_string} EEVEE Next Pipeline...")
    clear_factory_scene()
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 1200

    glare_node = setup_render_and_compositor(scene, samples=args.samples)
    cam_obj = create_camera(scene)
    mats = create_all_materials()
    world_dbs = create_five_worlds()
    rig = create_pelican_multiverse_rig(mats)
    worlds_geo = build_all_five_worlds(mats)

    print(f"[TRACK 2] Scene built in {time.time() - t0:.2f}s (5 Genuine Blender Morphs + 5 3D Worlds + Compositor Glare)")

    # Save pelican_track2.blend positioned cleanly on Hero Ghibli Coast frame 555!
    apply_frame(scene, cam_obj, rig, worlds_geo, world_dbs, glare_node, 555)
    BLEND_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))
    print(f"[TRACK 2] Saved Blender project: {BLEND_OUT} ({BLEND_OUT.stat().st_size:,} bytes)")

    if args.preview:
        PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
        rendered = []
        for fnum, label in PREVIEW_KEYFRAMES:
            ft0 = time.time()
            out_png = PREVIEW_DIR / f"frame_{fnum:04d}.png"
            apply_frame(scene, cam_obj, rig, worlds_geo, world_dbs, glare_node, fnum)
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
            print(f"  [PREVIEW] Frame {fnum:04d} rendered in {time.time() - ft0:.2f}s -> {out_png.name}")
            rendered.append((out_png, label))
        build_contact_sheet_via_system_python(rendered, CONTACT_SHEET_OUT)
        print(f"[TRACK 2] Preview complete in {time.time() - t0:.1f}s -> {CONTACT_SHEET_OUT}")

    if args.final:
        FINAL_FRAMES_DIR.mkdir(parents=True, exist_ok=True)
        f_start = max(1, args.start)
        f_end = min(1200, args.end)
        render_t0 = time.time()
        done_count = 0
        for fnum in range(f_start, f_end + 1):
            out_png = FINAL_FRAMES_DIR / f"frame_{fnum:04d}.png"
            if (not args.force) and out_png.exists() and out_png.stat().st_size > 15000:
                continue
            apply_frame(scene, cam_obj, rig, worlds_geo, world_dbs, glare_node, fnum)
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
            done_count += 1
            if done_count % 10 == 0 or fnum == f_end:
                el = time.time() - render_t0
                rate = done_count / max(0.01, el)
                rem = (f_end - fnum) / max(0.01, rate)
                print(f"  [FINAL] Frame {fnum:04d}/{f_end} | {rate:.2f} fps | elapsed {el:.1f}s | ETA {rem:.0f}s", flush=True)
        if f_start == 1 and f_end == 1200:
            encode_and_mux_final()


if __name__ == "__main__":
    main()
