#!/usr/bin/env python3
"""
Parallel two-frame keyframe interpolation batch runner using Gemini Omni 1.2 Flash
via the official google-genai Interactions API.
Requires GEMINI_API_KEY in the environment.
"""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import mimetypes
import os
from pathlib import Path
import re
import sys
import time
from google import genai
from google.genai import types

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(line_buffering=True)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_JOBS = Path(__file__).resolve().parent / "jobs.example.json"
MODEL = "gemini-omni-1.2-flash"
TIMEOUT_MS = 900_000


def make_client():
    return genai.Client(http_options=types.HttpOptions(api_version="v1beta", timeout=TIMEOUT_MS))


def resolve_path(p: str) -> Path:
    path = Path(p)
    return path if path.is_absolute() else (PROJECT_ROOT / path)


def upload_and_wait(client, local_path: Path):
    mime = mimetypes.guess_type(str(local_path))[0] or "image/jpeg"
    print(f"[Upload] Uploading {local_path.name} ({mime})...", flush=True)
    f = client.files.upload(file=str(local_path), config={"mime_type": mime})
    for _ in range(60):
        info = client.files.get(name=f.name)
        state = getattr(info.state, "name", str(info.state))
        if state == "ACTIVE":
            return info.uri, mime
        if state == "FAILED":
            raise RuntimeError(f"Upload failed: {local_path}")
        time.sleep(2)
    raise TimeoutError(f"Timed out waiting for upload: {local_path}")


def extract_file_name(uri: str):
    m = re.search(r"(files/[a-zA-Z0-9_\-]+)", uri or "")
    return m.group(1) if m else None


def run_one_job(job, uploaded_map):
    out_path = resolve_path(job["output"])
    clip_name = out_path.name
    if out_path.exists() and out_path.stat().st_size > 500_000:
        print(f"[Skip] {clip_name} already exists", flush=True)
        return {"clip": clip_name, "status": "SKIPPED"}

    out_path.parent.mkdir(parents=True, exist_ok=True)
    f1_uri, f1_mime = uploaded_map[str(resolve_path(job["first_frame"]))]
    f2_uri, f2_mime = uploaded_map[str(resolve_path(job["last_frame"]))]

    input_parts = [
        {"type": "image", "uri": f1_uri, "mime_type": f1_mime},
        {"type": "image", "uri": f2_uri, "mime_type": f2_mime},
        {"type": "text", "text": job["prompt"]},
    ]
    response_format = {
        "type": "video",
        "delivery": "uri",
        "aspect_ratio": job.get("aspect_ratio", "16:9"),
        "duration": f"{int(job.get('duration', 10))}s",
        "resolution": job.get("resolution", "1080p"),
    }

    client = make_client()
    t0 = time.time()
    print(f"[{clip_name}] Calling {MODEL}...", flush=True)
    interaction = client.interactions.create(
        model=MODEL,
        input=input_parts,
        response_format=response_format,
        api_version="v1beta",
        timeout=900.0,
    )
    out_vid = getattr(interaction, "output_video", None)
    if not out_vid:
        raise RuntimeError(f"No output_video in response for {clip_name}")

    if getattr(out_vid, "uri", None):
        fname = extract_file_name(out_vid.uri)
        if fname:
            for _ in range(90):
                info = client.files.get(name=fname)
                st = getattr(info.state, "name", str(info.state))
                if st == "ACTIVE":
                    break
                if st == "FAILED":
                    raise RuntimeError(f"Output video failed for {clip_name}")
                time.sleep(3)
        data = client.files.download(file=fname or out_vid.uri)
        out_path.write_bytes(data)
    elif getattr(out_vid, "data", None):
        out_path.write_bytes(base64.b64decode(out_vid.data))
    else:
        raise RuntimeError(f"Empty video payload for {clip_name}")

    elapsed = time.time() - t0
    print(f"[{clip_name}] Saved ({out_path.stat().st_size:,} bytes) in {elapsed:.1f}s", flush=True)
    return {"clip": clip_name, "status": "SUCCESS", "elapsed_s": round(elapsed, 1)}


def main():
    ap = argparse.ArgumentParser(description="Run parallel Omni 1.2 Flash two-frame transitions")
    ap.add_argument("--jobs", default=str(DEFAULT_JOBS), help="Path to jobs JSON")
    ap.add_argument("--workers", type=int, default=4, help="Parallel worker count")
    args = ap.parse_args()

    if not os.environ.get("GEMINI_API_KEY"):
        print("Error: GEMINI_API_KEY environment variable is not set.", file=sys.stderr)
        sys.exit(1)

    with open(args.jobs, "r", encoding="utf-8") as f:
        jobs = json.load(f)

    unique_imgs = []
    for j in jobs:
        for key in ("first_frame", "last_frame"):
            rp = str(resolve_path(j[key]))
            if rp not in unique_imgs:
                unique_imgs.append(rp)

    up_client = make_client()
    uploaded_map = {p: upload_and_wait(up_client, Path(p)) for p in unique_imgs}

    results = []
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(run_one_job, j, uploaded_map) for j in jobs]
        for fut in as_completed(futs):
            results.append(fut.result())

    for r in sorted(results, key=lambda x: x["clip"]):
        print(json.dumps(r))


if __name__ == "__main__":
    main()
