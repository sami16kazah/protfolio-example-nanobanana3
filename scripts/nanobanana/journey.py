#!/usr/bin/env python3
"""
The one-shot journey: seven pictures, each painted by Nano Banana 3 around the next one.

  python3 scripts/nanobanana/journey.py generate                    # missing images only
  python3 scripts/nanobanana/journey.py generate --only city --force
  python3 scripts/nanobanana/journey.py process                     # encode + write journey.json (no API calls)

The chain is generated from the inside out. The innermost scene is a real photograph; it is placed on an empty
canvas and the model paints a room around it, that room is placed on the next canvas, and so on up to orbit.
Because every picture is placed at a known rectangle ("portal"), the site can fly through all of them in one move.
"""
from __future__ import annotations

import argparse
import io
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nanobanana import APP, RAW as LAYER_RAW, api_key, chroma_key, fit_to, generate_image, resolve_model  # noqa: E402

SPEC = Path(__file__).resolve().parent / "journey.json"
RAW = APP / ".nanobanana" / "journey"
OUT = APP / "public" / "assets" / "2027" / "journey"
CANVAS = (1376, 768)


def portal_box(scene: dict, size: tuple[int, int]) -> tuple[int, int, int, int]:
    p, (w, h) = scene.get("draftPortal", scene["portal"]), size
    pw, ph = p["w"] * w, p["w"] * h
    return round(p["x"] * w - pw / 2), round(p["y"] * h - ph / 2), round(p["x"] * w + pw / 2), round(p["y"] * h + ph / 2)


def plate_path(scene: dict) -> Path:
    return LAYER_RAW / f"{scene['from']}-back.png" if scene.get("from") else RAW / f"{scene['id']}.png"


def canvas_for(scene: dict, inner: dict) -> Path:
    x0, y0, x1, y1 = portal_box(scene, CANVAS)
    canvas = Image.new("RGB", CANVAS, (128, 128, 128))
    picture = Image.open(plate_path(inner)).convert("RGB").resize((x1 - x0, y1 - y0), Image.LANCZOS)
    if scene["portal"].get("soft"):
        mask = Image.new("L", picture.size, 0)
        ImageDraw.Draw(mask).ellipse((picture.width * 0.06, picture.height * 0.08, picture.width * 0.94, picture.height * 0.92), fill=255)
        canvas.paste(picture, (x0, y0), mask.filter(ImageFilter.GaussianBlur(picture.height * 0.09)))
    else:
        canvas.paste(picture, (x0, y0))
    target = RAW / f"{scene['id']}-canvas.png"
    canvas.save(target)
    return target


def cmd_generate(spec: dict, only: str | None, force: bool, kinds: str) -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    wanted = [o.strip() for o in (only or "").split(",") if o.strip()]
    key = api_key()
    model = resolve_model(key, spec["model"])
    print("Model:", model, flush=True)

    def make(name: str, target: Path, prompt: str, ref: Path | None, aspect: str | None = None) -> None:
        if target.exists() and not (force and name in wanted):
            return
        if wanted and name not in wanted:
            return
        t0 = time.time()
        png = generate_image(key, model, prompt, spec, ref, aspect)
        Image.open(io.BytesIO(png)).convert("RGB").save(target, "PNG")
        print(f"  ✓ {name} ({time.time() - t0:.0f}s)", flush=True)

    scenes = spec["scenes"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = []
        for i in range(len(scenes) - 1, -1, -1):
            scene = scenes[i]
            sid = scene["id"]
            if not scene.get("from") and "plates" in kinds and not (plate_path(scene).exists() and not force):
                # A scene can be retouched: the first picture is a draft, the second pass edits it.
                draft = RAW / f"{sid}-draft.png" if scene.get("retouch") else plate_path(scene)
                make(sid if not scene.get("retouch") else f"{sid}/draft", draft, f"{spec['keep']}\n\n{scene['prompt']}\n\n{spec['style']}", canvas_for(scene, scenes[i + 1]))
                if scene.get("retouch"):
                    make(sid, plate_path(scene), scene["retouch"], draft)
            if not plate_path(scene).exists():
                continue
            if "relief" in kinds:
                jobs.append(pool.submit(make, f"{sid}/relief", RAW / f"{sid}-relief.png", spec["reliefPrompt"], plate_path(scene)))
            if "fronts" in kinds:
                for f in scene.get("fronts", []):
                    prompt = "\n\n".join([spec["frontPreamble"], f["prompt"], spec["keys"][f["key"]], spec["style"]])
                    jobs.append(pool.submit(make, f"{sid}/{f['id']}", RAW / f"{sid}-{f['id']}.png", prompt, plate_path(scene), f["aspect"]))
        failed = [str(j.exception()) for j in jobs if j.exception()]
    if failed:
        sys.exit("Some images failed:\n" + "\n".join(failed))


# --------------------------------------------------------------------------- processing

def save_webp(img: Image.Image, name: str, quality: int) -> str:
    img.save(OUT / name, "WEBP", quality=quality, method=6)
    return f"journey/{name}"


def horizon(img: Image.Image) -> tuple[Image.Image, float, dict]:
    """The Earth's outline: fit one circle through the bright atmosphere line, and find where the sun comes up."""
    a = np.asarray(img.convert("RGB").resize((1376, 774), Image.LANCZOS)).astype(np.float32) / 255
    h, w = a.shape[:2]
    lum = a.sum(2) / 3
    top, bottom = int(h * 0.36), int(h * 0.62)
    blue = np.clip(a[..., 2] - 0.35 * a[..., 0], 0, 1)
    xs = np.arange(int(w * 0.10), int(w * 0.80), 4)
    # The atmosphere line is the first strong rise in blue when coming down from space.
    grad = np.diff(np.asarray(Image.fromarray((blue * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32), axis=0)
    ys = np.array([top + int(np.argmax(grad[top:bottom, x])) for x in xs]) + 1.0
    keep = np.ones(len(xs), bool)
    for _ in range(12):
        m = np.c_[2 * xs[keep], 2 * ys[keep], np.ones(keep.sum())]
        cx, cy, c = np.linalg.lstsq(m, xs[keep] ** 2 + ys[keep] ** 2, rcond=None)[0]
        r = np.sqrt(c + cx**2 + cy**2)
        err = np.abs(np.hypot(xs - cx, ys - cy) - r)
        keep = err < max(1.6, np.percentile(err[keep], 80))
    yy, xx = np.mgrid[0:h, 0:w]
    inside = np.clip((r - np.hypot(xx - cx, yy - cy)) / 2.2 + 0.5, 0, 1)
    glow = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)
    sy, sx = np.unravel_index(int(np.argmax(glow)), glow.shape)
    limb = (cy - np.sqrt(r**2 - (w / 2 - cx) ** 2)) / h
    print(f"  horizon: centre height {limb:.3f}, fit on {keep.sum()}/{len(xs)} columns, sun at {sx / w:.3f}, {sy / h:.3f}")
    return Image.fromarray((inside * 255).astype(np.uint8)), float(limb), {"x": round(sx / w, 4), "y": round(sy / h, 4)}


def cut_front(path: Path, kind: str) -> Image.Image:
    img = Image.open(path).convert("RGB")
    if kind != "black":
        return chroma_key(img, kind)
    # Clouds on black: brightness is opacity, and the colour is what remains at full brightness.
    a = np.asarray(img).astype(np.float32) / 255
    alpha = np.clip((a.max(2) - 0.045) / 0.80, 0, 1)
    rgb = np.clip(a / np.clip(a.max(2, keepdims=True), 0.05, 1), 0, 1)
    return Image.fromarray((np.dstack([rgb, alpha]) * 255).astype(np.uint8))


def cmd_process(spec: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    keep: set[str] = set()
    scenes = []
    for scene in spec["scenes"]:
        sid = scene["id"]
        plate = Image.open(plate_path(scene)).convert("RGB")
        entry: dict = {"id": sid, "tone": scene["tone"], "accent": scene["accent"], "files": {}, "depth0": 0.4, "fronts": []}
        for size, width, quality in (("xs", 640, 62), ("sm", 1280, 78), ("lg", 2048, 80)):
            img = fit_to(plate, (width, round(width * 9 / 16)))
            if width > plate.width:
                img = img.filter(ImageFilter.UnsharpMask(1.4, 60, 2))
            entry["files"][size] = save_webp(img, f"{sid}-{size}.webp", quality)
        relief = (LAYER_RAW / f"{scene['from']}-relief.png") if scene.get("from") else RAW / f"{sid}-relief.png"
        if relief.exists():
            r = fit_to(Image.open(relief).convert("L"), (768, 432)).filter(ImageFilter.GaussianBlur(1.1))
            entry["relief"] = save_webp(r.convert("RGB"), f"{sid}-relief.webp", 86)
            if scene.get("portal"):
                x0, y0, x1, y1 = portal_box({"portal": scene["portal"]}, r.size)
                ring = np.asarray(r).astype(np.float32)
                g = 6  # the frame just around the portal is the plane that must not move
                edge = np.concatenate([ring[max(0, y0 - g):y0, x0:x1].ravel(), ring[y1:y1 + g, x0:x1].ravel(), ring[y0:y1, max(0, x0 - g):x0].ravel(), ring[y0:y1, x1:x1 + g].ravel()])
                entry["depth0"] = round(float(np.median(edge)) / 255, 3)
        if scene.get("portal"):
            entry["portal"] = scene["portal"]
        if sid == "orbit":
            matte, entry["limb"], entry["sun"] = horizon(plate)
            entry["matte"] = save_webp(matte.convert("RGB"), "orbit-matte.webp", 92)
        for f in scene.get("fronts", []):
            raw = RAW / f"{sid}-{f['id']}.png"
            if not raw.exists():
                continue
            cut = cut_front(raw, f["key"])
            if f.get("clear"):  # an area the page needs for text
                x0, y0, x1, y1 = (round(v * k) for v, k in zip(f["clear"], (cut.width, cut.height) * 2))
                cut.paste((0, 0, 0, 0), (x0, y0, x1, y1))
            if f["aspect"] == "1:1":
                cut = cut.crop(cut.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
                cut.thumbnail((900, 900), Image.LANCZOS)
            else:
                cut = cut.resize((1376, 774), Image.LANCZOS)
            entry["fronts"].append({"id": f["id"], "file": save_webp(cut, f"{sid}-{f['id']}.webp", 80), "aspect": round(cut.width / cut.height, 4), "kind": "object" if f["aspect"] == "1:1" else "frame"})
        if scene.get("from"):
            person = Image.open(LAYER_RAW / f"{scene['from']}-subject.png").convert("RGBA").resize((1600, 900), Image.LANCZOS)
            entry["fronts"].append({"id": "subject", "file": save_webp(person, f"{sid}-subject.webp", 86), "aspect": 1.7778, "kind": "subject"})
        keep |= {Path(v).name for v in [*entry["files"].values(), entry.get("relief"), entry.get("matte"), *[f["file"] for f in entry["fronts"]]] if v}
        scenes.append(entry)
        print(f"  {sid}: portal plane depth {entry['depth0']}, {len(entry['fronts'])} foreground layer(s)")
    # The isometric platforms and the split personal photos come from the layer generator (nanobanana.py).
    layers = json.loads((OUT.parent / "manifest.json").read_text())
    (OUT / "journey.json").write_text(json.dumps({"scenes": scenes, "slabs": layers["slabs"], "photos": layers["photos"]}, indent=1, ensure_ascii=False) + "\n")
    for old in OUT.glob("*.webp"):
        if old.name not in keep:
            old.unlink()
    print(f"journey.json written, {sum(f.stat().st_size for f in OUT.iterdir()) / 1e6:.1f} MB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["generate", "process", "all"])
    ap.add_argument("--only")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--kinds", default="plates,relief,fronts")
    a = ap.parse_args()
    data = json.loads(SPEC.read_text())
    if a.cmd in ("generate", "all"):
        cmd_generate(data, a.only, a.force, a.kinds)
    if a.cmd in ("process", "all"):
        cmd_process(data)
