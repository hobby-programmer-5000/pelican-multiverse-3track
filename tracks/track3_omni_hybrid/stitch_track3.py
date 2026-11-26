#!/usr/bin/env python3
"""
Stitches the four 10s Track 3 transition clips into a 40.00s 1920x1080@30fps master.
Trims 1 frame at internal seams so shared boundary keyframes do not double-hold.
Optionally muxes a shared soundtrack (audio/pelican_master.m4a) when present.
"""
import json
from pathlib import Path
import shutil
import subprocess
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = Path(__file__).resolve().parent
CLIPS_DIR = OUT_DIR / "clips"
MASTER_AUDIO = PROJECT_ROOT / "audio" / "pelican_master.m4a"
FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
FFPROBE = shutil.which("ffprobe") or "ffprobe"

CLIPS = [
    "clip1_blueprint_to_sketch.mp4",
    "clip2_sketch_to_coast.mp4",
    "clip3_coast_to_cyber.mp4",
    "clip4_cyber_to_origami.mp4",
]


def probe_duration(path: Path) -> float:
    cmd = [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)]
    data = json.loads(subprocess.check_output(cmd, text=True))
    return float(data["format"]["duration"])


def main():
    clip_paths = [CLIPS_DIR / c for c in CLIPS]
    for p in clip_paths:
        if not p.exists():
            print(f"Missing clip: {p}", file=sys.stderr)
            sys.exit(1)

    durations = [probe_duration(p) for p in clip_paths]
    filter_parts = []
    for i, dur in enumerate(durations):
        trim_start = 0.0 if i == 0 else (1.0 / 30.0)
        eff_dur = max(0.5, dur - trim_start)
        pts_scale = 10.0 / eff_dur
        filter_parts.append(
            f"[{i}:v]trim=start={trim_start:.5f},setpts=(PTS-STARTPTS)*{pts_scale:.6f},"
            f"fps=30,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p,"
            f"trim=duration=10.000,setpts=PTS-STARTPTS[v{i}]"
        )
    concat_in = "".join(f"[v{i}]" for i in range(4))
    filter_parts.append(f"{concat_in}concat=n=4:v=1:a=0[vout]")

    out_master = OUT_DIR / "TRACK3_OMNI_HYBRID_1080p.mp4"
    cmd = [FFMPEG, "-y"]
    for p in clip_paths:
        cmd += ["-i", str(p)]

    if MASTER_AUDIO.exists():
        cmd += [
            "-i", str(MASTER_AUDIO),
            "-filter_complex", ";".join(filter_parts),
            "-map", "[vout]", "-map", "4:a:0",
            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
            "-c:a", "copy", "-movflags", "+faststart", "-t", "40.000", str(out_master),
        ]
    else:
        cmd += [
            "-filter_complex", ";".join(filter_parts),
            "-map", "[vout]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", "-t", "40.000", str(out_master),
        ]

    subprocess.run(cmd, check=True)
    print(f"Saved: {out_master}")


if __name__ == "__main__":
    main()
