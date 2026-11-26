#!/usr/bin/env python3
"""
Composes a zero-crop 2x2 1920x1080@30fps synchronized comparison video from all three tracks:
  - Top-Left     : Track 1 (Three.js + Custom GLSL)
  - Top-Right    : Track 2 (Blender 5.3 EEVEE Next)
  - Bottom-Left  : Track 3 (Gemini Nano Banana 2.1 + Omni 1.2 Flash)
  - Bottom-Right : Synchronized 30fps live dimension timeline dashboard
"""
from pathlib import Path
import shutil
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFont

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FFMPEG = shutil.which("ffmpeg") or "ffmpeg"

TRACK1 = PROJECT_ROOT / "tracks/track1_threejs_glsl/TRACK1_THREEJS_GLSL_1080p.mp4"
TRACK2 = PROJECT_ROOT / "tracks/track2_blender53/TRACK2_BLENDER53_1080p.mp4"
TRACK3 = PROJECT_ROOT / "tracks/track3_omni_hybrid/TRACK3_OMNI_HYBRID_1080p.mp4"
MASTER_AUDIO = PROJECT_ROOT / "audio/pelican_master.m4a"
OUT_DIR = Path(__file__).resolve().parent
DASH_MP4 = OUT_DIR / "_dashboard_960x540.mp4"
OUT_MP4 = OUT_DIR / "PELICAN_3TRACK_COMPARISON_1080p.mp4"

W, H = 960, 540
FPS = 30
TOTAL_FRAMES = 1200

DIMENSIONS = [
    (0.0, 6.0, "DIM 0 · BLUEPRINT CAD", "#38BDF8", "Luminous Cyan Wireframe + Drafting Grid"),
    (6.0, 15.0, "DIM 1 · WATERCOLOR SKETCH", "#FB923C", "Hand-Inked Paper Cutout / Toon Sketchbook"),
    (15.0, 25.0, "DIM 2 · GHIBLI 3D COAST", "#34D399", "Painterly Gouache 3D + Sparkling Ocean"),
    (25.0, 34.5, "DIM 3 · CYBER RAIN NIGHT", "#22D3EE", "Voxel / Photoreal Wet Feathers + Mirror Asphalt"),
    (34.5, 40.01, "DIM 4 · GOLD ORIGAMI ASTRAL", "#FBBF24", "Faceted Gold-Foil Origami + Starlit Nebula"),
]


def load_font(size: int, bold: bool = False):
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def hex_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def active_dim(t: float):
    for i, (s, e, name, col, desc) in enumerate(DIMENSIONS):
        if s <= t < e:
            return i, name, col, desc
    return 4, DIMENSIONS[-1][2], DIMENSIONS[-1][3], DIMENSIONS[-1][4]


def render_dashboard_video():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    f_title = load_font(24, bold=True)
    f_sub = load_font(15, bold=False)
    f_dim = load_font(22, bold=True)
    f_lbl = load_font(14, bold=True)
    f_mono = load_font(14, bold=False)
    f_small = load_font(12, bold=False)

    cmd = [
        FFMPEG, "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(DASH_MP4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    rows_data = [
        ("TOP-LEFT", "TRACK 1 · Three.js + GLSL", "5 Morph Rigs + Reflector + Bloom", "$0.00", "#38BDF8"),
        ("TOP-RIGHT", "TRACK 2 · Blender 5.3 EEVEE", "Wire/Toon/Subsurf/Voxel/Origami", "$0.00", "#A78BFA"),
        ("BOT-LEFT", "TRACK 3 · Nano Banana + Omni", "5 Keyframes + 4x 10s I2V Morphs", "~$4.41", "#F472B6"),
    ]

    for fi in range(TOTAL_FRAMES):
        t = fi / FPS
        dim_idx, dim_name, dim_hex, dim_desc = active_dim(t)
        accent = hex_rgb(dim_hex)
        beat_pulse = max(0.0, 1.0 - ((t * 2.0) % 1.0) * 2.4)

        img = Image.new("RGB", (W, H), (11, 14, 22))
        d = ImageDraw.Draw(img)
        d.rectangle([0, 0, W, 5], fill=accent)
        for gx in range(40, W, 80):
            d.line([(gx, 6), (gx, H)], fill=(18, 23, 35), width=1)
        for gy in range(40, H, 60):
            d.line([(0, gy), (W, gy)], fill=(18, 23, 35), width=1)

        d.text((34, 24), "PELICAN MULTIVERSE · 3-TRACK SHOWDOWN", fill=(242, 247, 255), font=f_title)
        d.text((34, 56), "Synchronized 40.0s | 1920x1080 @ 30fps | 120 BPM | Shared Soundtrack", fill=(148, 163, 184), font=f_sub)

        d.rounded_rectangle([740, 24, 926, 62], radius=8, fill=(22, 29, 45), outline=accent, width=2)
        dot_r = int(5 + 3 * beat_pulse)
        d.ellipse([758 - dot_r, 43 - dot_r, 758 + dot_r, 43 + dot_r], fill=accent)
        d.text((776, 33), f"{t:05.2f}s / 40.00s", fill=(240, 248, 255), font=f_lbl)

        d.rounded_rectangle([34, 92, 926, 174], radius=12, fill=(20, 26, 40), outline=accent, width=2)
        d.text((54, 104), "ACTIVE DIMENSION & CHARACTER MEDIUM", fill=accent, font=f_small)
        d.text((54, 122), dim_name, fill=(255, 255, 255), font=f_dim)
        d.text((54, 150), dim_desc, fill=(196, 210, 228), font=f_mono)

        bar_x0, bar_x1, bar_y0, bar_y1 = 34, 926, 194, 224
        bar_w = bar_x1 - bar_x0
        for idx, (s, e, _, col, _) in enumerate(DIMENSIONS):
            x0 = bar_x0 + int((s / 40.0) * bar_w)
            x1 = bar_x0 + int((min(e, 40.0) / 40.0) * bar_w) - 3
            c_rgb = hex_rgb(col)
            fill_c = c_rgb if idx == dim_idx else tuple(int(v * 0.28) for v in c_rgb)
            d.rounded_rectangle([x0, bar_y0, x1, bar_y1], radius=5, fill=fill_c)
            d.text((x0 + 8, bar_y0 + 7), f"D{idx}", fill=(10, 14, 22) if idx == dim_idx else (210, 220, 235), font=f_lbl)

        px = bar_x0 + int((t / 40.0) * bar_w)
        d.line([(px, bar_y0 - 6), (px, bar_y1 + 6)], fill=(255, 255, 255), width=3)
        d.polygon([(px - 6, bar_y0 - 10), (px + 6, bar_y0 - 10), (px, bar_y0 - 2)], fill=(255, 255, 255))

        y_card = 250
        for pos_tag, title, tech, cost, hex_c in rows_data:
            c_rgb = hex_rgb(hex_c)
            d.rounded_rectangle([34, y_card, 926, y_card + 74], radius=10, fill=(18, 24, 37), outline=(42, 54, 78), width=1)
            d.rectangle([34, y_card + 10, 40, y_card + 64], fill=c_rgb)
            d.rounded_rectangle([54, y_card + 14, 152, y_card + 38], radius=5, fill=tuple(int(v * 0.22) for v in c_rgb), outline=c_rgb, width=1)
            d.text((64, y_card + 18), pos_tag, fill=c_rgb, font=f_small)
            d.text((168, y_card + 12), title, fill=(245, 250, 255), font=f_lbl)
            d.text((168, y_card + 38), tech, fill=(168, 184, 206), font=f_mono)
            d.rounded_rectangle([806, y_card + 18, 908, y_card + 56], radius=8, fill=(28, 36, 54), outline=c_rgb, width=1)
            d.text((828, y_card + 28), cost, fill=(255, 255, 255), font=f_lbl)
            y_card += 86

        d.text((34, 508), "Synchronized 5-Dimension Timeline · Both World & Pelican Morph Across Dimensions", fill=(116, 134, 160), font=f_small)
        proc.stdin.write(img.tobytes())

    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("Dashboard video encoding failed.")


def make_badge_png(text: str, accent_hex: str, out_path: Path):
    w, h = 440, 38
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = hex_rgb(accent_hex)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=8, fill=(10, 14, 24, 205), outline=c + (240,), width=2)
    d.ellipse([12, 13, 24, 25], fill=c + (255,))
    d.text((34, 9), text, fill=(245, 250, 255, 255), font=load_font(15, bold=True))
    img.save(out_path)


def main():
    for lbl, p in [("Track 1", TRACK1), ("Track 2", TRACK2), ("Track 3", TRACK3)]:
        if not p.exists():
            print(f"Missing {lbl}: {p}", file=sys.stderr)
            sys.exit(1)

    render_dashboard_video()
    b1, b2, b3 = OUT_DIR / "_badge1.png", OUT_DIR / "_badge2.png", OUT_DIR / "_badge3.png"
    make_badge_png("TRACK 1 · THREE.JS + GLSL ($0)", "#38BDF8", b1)
    make_badge_png("TRACK 2 · BLENDER 5.3 EEVEE ($0)", "#A78BFA", b2)
    make_badge_png("TRACK 3 · NANO BANANA 2.1 + OMNI 1.2 FLASH", "#F472B6", b3)

    fc = (
        "[0:v]fps=30,scale=960:540:flags=lanczos,setsar=1,trim=duration=40,setpts=PTS-STARTPTS[v0s];"
        "[1:v]fps=30,scale=960:540:flags=lanczos,setsar=1,trim=duration=40,setpts=PTS-STARTPTS[v1s];"
        "[2:v]fps=30,scale=960:540:flags=lanczos,setsar=1,trim=duration=40,setpts=PTS-STARTPTS[v2s];"
        "[3:v]fps=30,scale=960:540:flags=lanczos,setsar=1,trim=duration=40,setpts=PTS-STARTPTS[v3s];"
        "[v0s][4:v]overlay=14:14[v0];"
        "[v1s][5:v]overlay=14:14[v1];"
        "[v2s][6:v]overlay=14:14[v2];"
        "[v0][v1]hstack=inputs=2[top];"
        "[v2][v3s]hstack=inputs=2[bot];"
        "[top][bot]vstack=inputs=2,"
        "drawbox=x=959:y=0:w=2:h=1080:color=0x334155@0.95:t=fill,"
        "drawbox=x=0:y=539:w=1920:h=2:color=0x334155@0.95:t=fill,"
        "format=yuv420p[outv]"
    )

    cmd = [
        FFMPEG, "-y",
        "-i", str(TRACK1), "-i", str(TRACK2), "-i", str(TRACK3), "-i", str(DASH_MP4),
        "-i", str(b1), "-i", str(b2), "-i", str(b3),
    ]
    if MASTER_AUDIO.exists():
        cmd += ["-i", str(MASTER_AUDIO), "-filter_complex", fc, "-map", "[outv]", "-map", "7:a:0", "-c:a", "copy"]
    else:
        cmd += ["-filter_complex", fc, "-map", "[outv]", "-map", "0:a?", "-c:a", "copy"]

    cmd += [
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", "-t", "40.000", str(OUT_MP4),
    ]
    subprocess.run(cmd, check=True)
    print(f"Saved comparison master: {OUT_MP4}")


if __name__ == "__main__":
    main()
