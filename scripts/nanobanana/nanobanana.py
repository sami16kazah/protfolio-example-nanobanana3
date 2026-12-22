#!/usr/bin/env python3
"""
Nano Banana 3 generator for the multilayer portfolio.

  python3 scripts/nanobanana/nanobanana.py all                       # generate missing images + process
  python3 scripts/nanobanana/nanobanana.py generate --only hero      # one chamber (or hero/twin, comma-separated)
  python3 scripts/nanobanana/nanobanana.py generate --only hero/twin --force
  python3 scripts/nanobanana/nanobanana.py process                   # key, cut, encode, write the manifest (no API calls)

Image kinds per chamber (scenes.json): depth layers, a blueprint "twin" of the plate, a depth map ("relief"),
a 3 x 3 object sheet cut into single sprites ("atlas"), isometric platforms ("slabs"), and your own photos split
into a person-free plate and a mask over the original pixels (optionally extended to a wide scene, "outpaint").

Reads GEMINI_API_KEY from the environment or from app/.env.local (git-ignored). Raw output is cached in
app/.nanobanana/raw, so re-processing never costs API calls. Requires Python 3.9+, Pillow, numpy.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, ThreadPoolExecutor, wait
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

APP = Path(__file__).resolve().parents[2]
SPEC = Path(__file__).resolve().parent / "scenes.json"
RAW = APP / ".nanobanana" / "raw"
OUT = APP / "public" / "assets" / "2027"
API = "https://generativelanguage.googleapis.com/v1beta"
SIZES = {"lg": 2048, "sm": 1280}


# --------------------------------------------------------------------------- API

def api_key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    env_file = APP / ".env.local"
    if not key and env_file.exists():
        for line in env_file.read_text().splitlines():
            if line.startswith("GEMINI_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"').strip("'")
    if not key:
        sys.exit("GEMINI_API_KEY missing: add it to app/.env.local or export it.")
    return key


def request(method: str, path: str, key: str, body: dict | None = None, timeout: int = 600) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"{API}/{path}",
        data=data,
        method=method,
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.loads(res.read())


def resolve_model(key: str, wanted: str) -> str:
    """Use the requested model if the key can see it; otherwise fall back to the newest Nano Banana."""
    try:
        listing = request("GET", "models?pageSize=1000", key)
    except urllib.error.HTTPError as err:
        sys.exit(f"Could not list models ({err.code}): {err.read().decode()[:300]}")
    names = [m["name"].split("/", 1)[1] for m in listing.get("models", [])]
    for candidate in (wanted, "gemini-nano-banana-3", "gemini-3-pro-image", "gemini-3-pro-image-preview"):
        if candidate in names:
            return candidate
    sys.exit(f"No Nano Banana image model available to this key. Saw: {', '.join(n for n in names if 'image' in n)}")


def generate_image(key: str, model: str, prompt: str, spec: dict, reference: Path | None, aspect: str | None = None) -> bytes:
    parts: list[dict] = [{"text": prompt}]
    if reference is not None:
        # A ~1K JPEG carries the palette and composition just as well and keeps requests small.
        ref = Image.open(reference).convert("RGB")
        ref.thumbnail((1376, 1376), Image.LANCZOS)
        buf = io.BytesIO()
        ref.save(buf, "JPEG", quality=90)
        parts.append({"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}})
    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": aspect or spec["aspectRatio"], "imageSize": spec["imageSize"]},
        },
    }
    delay = 8.0
    for attempt in range(1, 7):
        try:
            data = request("POST", f"models/{model}:generateContent", key, body)
            candidates = data.get("candidates") or []
            content_parts = (candidates[0].get("content") or {}).get("parts", []) if candidates else []
            images = [p for p in content_parts if ("inlineData" in p or "inline_data" in p) and not p.get("thought")]
            if not images:
                reason = candidates[0].get("finishReason") if candidates else data.get("promptFeedback")
                raise RuntimeError(f"no image in response (reason: {reason})")
            inline = images[-1].get("inlineData") or images[-1].get("inline_data")
            return base64.b64decode(inline["data"])
        except urllib.error.HTTPError as err:
            msg = err.read().decode()[:600]
            if err.code == 429 and "limit: 0" in msg:
                sys.exit(
                    "Quota for this model is 0 on the key's project (free tier). "
                    "Enable billing for the project at https://aistudio.google.com/apikey and retry."
                )
            if err.code not in (429, 500, 502, 503, 504) or attempt == 6:
                raise RuntimeError(f"HTTP {err.code}: {msg}") from None
        except (urllib.error.URLError, TimeoutError, RuntimeError) as err:
            if attempt == 6:
                raise
            print(f"    retry {attempt} after error: {err}", flush=True)
        time.sleep(delay)
        delay = min(delay * 1.8, 90)
    raise RuntimeError("unreachable")


def build_prompt(spec: dict, layer: dict) -> str:
    if layer["blend"] == "opaque":
        return f"{layer['prompt']}\n\n{spec['style']}"
    key_kind = "black" if layer["blend"] == "add" else layer.get("key", "green")
    return "\n\n".join([spec["layerPreamble"], f"Layer content: {layer['prompt']}", spec["keyInstructions"][key_kind], spec["style"]])


def raw_path(chamber: dict, layer: dict) -> Path:
    return RAW / f"{chamber['id']}-{layer['id']}.png"


def photo_raw(photo: dict, kind: str) -> Path:
    return RAW / f"photo-{photo['id']}-{kind}.png"


def outpaint_geometry(chamber: dict, photo: dict) -> dict:
    """Where the original photo sits inside the 16:9 picture that Nano Banana extends."""
    pw, ph = Image.open(APP / photo["src"]).size
    top, bottom = (round(v * ph) for v in chamber["outpaint"]["window"])
    height = bottom - top
    width = round(height * 16 / 9)
    subject = np.asarray(chroma_key(Image.open(photo_raw(photo, "subject")).convert("RGB").resize((pw, ph)), "green").getchannel("A"))
    cols = np.where((subject > 128).sum(0) > 4)[0]
    person_x = (cols.min() + cols.max()) / 2
    return {"top": top, "height": height, "width": width, "left": round(chamber["outpaint"]["personAt"] * width - person_x), "photo": (pw, ph)}


def outpaint_canvas(chamber: dict, photo: dict) -> Path:
    g = outpaint_geometry(chamber, photo)
    plate = fit_to(Image.open(photo_raw(photo, "plate")).convert("RGB"), g["photo"])
    canvas = Image.new("RGB", (g["width"], g["height"]), (128, 128, 128))
    canvas.paste(plate, (g["left"], -g["top"]))
    target = RAW / f"{chamber['id']}-canvas.png"
    canvas.save(target)
    return target


def outpaint_compose(chamber: dict, photo: dict) -> None:
    """Keep the real photo where it exists (feathered seam) and place the original-pixel cut-out on the same canvas."""
    g = outpaint_geometry(chamber, photo)
    size = (2048, 1152)
    k = size[0] / g["width"]
    wide = fit_to(Image.open(RAW / f"{chamber['id']}-wide.png").convert("RGB"), size)
    plate = fit_to(Image.open(photo_raw(photo, "plate")).convert("RGB"), g["photo"])
    placed = (round(g["photo"][0] * k), round(g["photo"][1] * k))
    offset = (round(g["left"] * k), round(-g["top"] * k))
    # The photo continues past the generated frame, so the final crop can slide right over real pixels.
    slide = round((chamber["outpaint"]["personAt"] - chamber["outpaint"].get("frameAt", chamber["outpaint"]["personAt"])) * size[0])
    slide = max(0, min(slide, offset[0] + placed[0] - size[0]))
    full = (size[0] + slide, size[1])
    real, base = Image.new("RGB", full), Image.new("RGB", full)
    real.paste(plate.resize(placed, Image.LANCZOS), offset)
    base.paste(wide, (0, 0))
    ramp = np.clip((np.arange(full[0]) - offset[0] - 12) / 150.0, 0, 1)
    mask = Image.fromarray((np.tile(ramp, (full[1], 1)) * 255).astype(np.uint8))
    Image.composite(real, base, mask).crop((slide, 0, *full)).save(RAW / f"{chamber['id']}-back.png")
    offset = (offset[0] - slide, offset[1])

    original = Image.open(APP / photo["src"]).convert("RGB")
    edited = fit_to(Image.open(photo_raw(photo, "subject")).convert("RGB"), original.size)
    alpha = chroma_key(edited, "green").getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.0))
    person = original.convert("RGBA")
    person.putalpha(alpha)
    person = person.resize(placed, Image.LANCZOS)
    box = person.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    shadow = Image.new("L", size, 0)
    cx, foot = offset[0] + (box[0] + box[2]) // 2, offset[1] + box[3]
    half = round((box[2] - box[0]) * 0.75)
    ImageDraw.Draw(shadow).ellipse((cx - half, foot - 12, cx + half, foot + 10), fill=150)
    layer.paste((6, 8, 16, 255), (0, 0), shadow.filter(ImageFilter.GaussianBlur(9)))
    layer.alpha_composite(person, dest=(max(0, offset[0]), 0), source=(max(0, -offset[0]), -offset[1]))
    layer.save(RAW / f"{chamber['id']}-subject.png")


def build_jobs(spec: dict) -> list[dict]:
    """Every image as a job with the files it needs first, so independent images generate in parallel."""
    jobs: list[dict] = []
    photos = {ph["id"]: ph for ph in spec.get("photos", [])}

    def add(name: str, target: Path, prompt: str, ref: Path | None = None, aspect: str | None = None, **extra) -> None:
        jobs.append({"name": name, "target": target, "prompt": prompt, "ref": ref, "aspect": aspect, **extra})

    for photo in photos.values():
        for kind in ("plate", "subject"):
            add(f"photo-{photo['id']}/{kind}", photo_raw(photo, kind), spec["photoPrompts"][kind], APP / photo["src"], photo["aspectRatio"])
    for ch in spec["chambers"]:
        cid = ch["id"]
        back = RAW / f"{cid}-back.png"
        if ch.get("outpaint"):
            photo = photos[ch["fromPhoto"]]
            add(f"{cid}/wide", RAW / f"{cid}-wide.png", ch["outpaint"]["prompt"], RAW / f"{cid}-canvas.png",
                needs=[photo_raw(photo, "plate"), photo_raw(photo, "subject")],
                before=lambda ch=ch, photo=photo: outpaint_canvas(ch, photo), after=lambda ch=ch, photo=photo: outpaint_compose(ch, photo))
        for layer in ch["layers"]:
            add(f"{cid}/{layer['id']}", raw_path(ch, layer), build_prompt(spec, layer), None if layer["blend"] == "opaque" else back)
        if ch.get("twin"):
            add(f"{cid}/twin", RAW / f"{cid}-twin.png", spec["twinPrompt"], back)
        if ch.get("relief"):
            add(f"{cid}/relief", RAW / f"{cid}-relief.png", spec["reliefPrompt"], back)
        if ch.get("atlas"):
            kind = ch["atlas"].get("key", "magenta")
            add(f"{cid}/atlas", RAW / f"{cid}-atlas.png", "\n\n".join([spec["atlasPreamble"], ch["atlas"]["prompt"], spec["keyInstructions"][kind]]), back, "1:1")
        slabs = ch.get("slabs", [])
        for i, slab in enumerate(slabs):
            first = RAW / f"{cid}-slab-{slabs[0]['id']}.png"
            prompt = [spec["slabPreamble"], slab["prompt"], *([spec["slabMatch"]] if i else []), spec["keyInstructions"]["magenta"]]
            add(f"{cid}/slab-{slab['id']}", RAW / f"{cid}-slab-{slab['id']}.png", "\n\n".join(prompt), first if i else back, "3:2")
    return jobs


def cmd_generate(spec: dict, only: str | None, force: bool, model_arg: str | None, workers: int) -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    wanted = [o.strip() for o in (only or "").split(",") if o.strip()]
    hit = lambda name: not wanted or any(name == o or name.startswith(o + "/") for o in wanted)
    todo = [j for j in build_jobs(spec) if (force and wanted and hit(j["name"])) or (hit(j["name"]) and not j["target"].exists())]
    if not todo:
        print("Nothing to generate.")
        return
    key = api_key()
    model = resolve_model(key, model_arg or spec["model"])
    print(f"Model: {model} · {len(todo)} image(s) at {spec['imageSize']}")
    pending_targets = {j["target"] for j in todo} | ({RAW / f"{c['id']}-back.png" for c in spec["chambers"] if c.get("outpaint")} if any("after" in j for j in todo) else set())
    errors: list[str] = []

    def run(job: dict) -> dict:
        if job.get("before"):
            job["before"]()
        t0 = time.time()
        png = generate_image(key, model, job["prompt"], spec, job["ref"], job["aspect"])
        Image.open(io.BytesIO(png)).convert("RGB").save(job["target"], "PNG")
        if job.get("after"):
            job["after"]()
        print(f"  ✓ {job['name']} ({time.time() - t0:.0f}s)", flush=True)
        return job

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        running: dict = {}
        while todo or running:
            for job in list(todo):
                needs = [*job.get("needs", []), *([job["ref"]] if job["ref"] is not None and not job.get("before") else [])]
                if len(running) < workers and not any(n in pending_targets for n in needs) and all(n.exists() for n in needs):
                    running[pool.submit(run, job)] = job
                    todo.remove(job)
            if not running:
                errors += [f"{j['name']}: a file it depends on is missing" for j in todo]
                break
            done, _ = wait(running, return_when=FIRST_COMPLETED)
            for fut in done:
                job = running.pop(fut)
                pending_targets.discard(job["target"])
                if job.get("after"):
                    pending_targets.discard(RAW / f"{job['name'].split('/')[0]}-back.png")
                if fut.exception():
                    errors.append(f"{job['name']}: {fut.exception()}")
                    print(f"  ✗ {job['name']}: {fut.exception()}", flush=True)
    if errors:
        sys.exit("Some images failed:\n" + "\n".join(errors))


# --------------------------------------------------------------------------- processing

def _dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    out = mask.copy()
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            out = np.maximum(out, np.roll(np.roll(mask, dy, 0), dx, 1))
    return out


def chroma_key(img: Image.Image, kind: str) -> Image.Image:
    rgb = np.asarray(img.convert("RGB")).astype(np.float32) / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    if kind == "magenta":
        keyness = np.minimum(r, b) - g
    else:
        keyness = g - np.maximum(r, b)

    # Sample the key colour from the border, where the plate is guaranteed to be background.
    border = np.concatenate([rgb[:12].reshape(-1, 3), rgb[-12:].reshape(-1, 3), rgb[:, :12].reshape(-1, 3), rgb[:, -12:].reshape(-1, 3)])
    border_keyness = (np.minimum(border[:, 0], border[:, 2]) - border[:, 1]) if kind == "magenta" else (border[:, 1] - np.maximum(border[:, 0], border[:, 2]))
    bg = border[border_keyness > 0.25]
    key_rgb = np.median(bg, axis=0) if len(bg) else (np.array([1.0, 0.0, 1.0]) if kind == "magenta" else np.array([0.0, 1.0, 0.0]))
    key_level = float(np.median(border_keyness[border_keyness > 0.25])) if len(bg) else 1.0

    hi, lo = key_level * 0.62, key_level * 0.18
    alpha = 1.0 - np.clip((keyness - lo) / max(hi - lo, 1e-3), 0.0, 1.0)

    # Un-mix the key colour from partially transparent edge pixels.
    a = np.clip(alpha, 1e-3, 1.0)[..., None]
    unmixed = np.clip((rgb - (1.0 - a) * key_rgb) / a, 0.0, 1.0)
    rgb = np.where(alpha[..., None] < 0.999, unmixed, rgb)

    # Despill around the silhouette only, so real colours inside the subject survive.
    band = _dilate((alpha < 0.98).astype(np.float32), 3) > 0
    if kind == "magenta":
        spill = np.clip(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1] - 0.03, 0.0, 1.0) * band
        rgb[..., 0] -= spill
        rgb[..., 2] -= spill
    else:
        spill = np.clip(rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2]) - 0.02, 0.0, 1.0) * band
        rgb[..., 1] -= spill

    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.fromarray((rgb * 255).astype(np.uint8)).convert("RGBA")
    out.putalpha(alpha_img)
    return out


def resized(img: Image.Image, width: int) -> Image.Image:
    if img.width <= width:
        return img
    return img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)


def fit_to(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Cover-resize so a model output lines up with the original photo's frame."""
    w, h = size
    scale = max(w / img.width, h / img.height)
    img = img.resize((max(w, round(img.width * scale)), max(h, round(img.height * scale))), Image.LANCZOS)
    left, top = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((left, top, left + w, top + h))


def best_shift(original: np.ndarray, edited: np.ndarray, mask: np.ndarray, radius: int = 6) -> tuple[int, int]:
    """Small translation search (at 1/4 scale) so the AI mask sits exactly on the original pixels."""
    def small(a: np.ndarray) -> np.ndarray:
        img = Image.fromarray(a)
        return np.asarray(img.resize((img.width // 4, img.height // 4), Image.BILINEAR)).astype(np.float32)
    o, e, m = small(original).mean(-1), small(edited).mean(-1), small((mask * 255).astype(np.uint8)) / 255.0
    best, best_err = (0, 0), float("inf")
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            shifted_e = np.roll(np.roll(e, dy, 0), dx, 1)
            shifted_m = np.roll(np.roll(m, dy, 0), dx, 1)
            weight = shifted_m > 0.9
            if weight.sum() < 50:
                continue
            err = float(np.abs(o[weight] - shifted_e[weight]).mean())
            if err < best_err:
                best, best_err = (dy * 4, dx * 4), err
    return best


def cmd_process_photos(spec: dict, manifest: dict) -> None:
    out_dir = OUT / "photos"
    out_dir.mkdir(parents=True, exist_ok=True)
    entries = []
    for photo in spec.get("photos", []):
        plate_src, subject_src = photo_raw(photo, "plate"), photo_raw(photo, "subject")
        if not (plate_src.exists() and subject_src.exists()):
            print(f"  · skip photo {photo['id']} (not generated yet)")
            continue
        original = Image.open(APP / photo["src"]).convert("RGB")
        size = original.size
        plate = fit_to(Image.open(plate_src).convert("RGB"), size)
        edited = fit_to(Image.open(subject_src).convert("RGB"), size)

        # The person layer keeps the ORIGINAL photo pixels; the model only provides the mask.
        alpha = np.asarray(chroma_key(edited, "green").getchannel("A")).astype(np.float32) / 255.0
        dy, dx = best_shift(np.asarray(original), np.asarray(edited), alpha)
        alpha = np.roll(np.roll(alpha, dy, 0), dx, 1)
        alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
        subject = original.convert("RGBA")
        subject.putalpha(alpha_img)

        files = {"plate": f"photos/{photo['id']}-plate.webp", "subject": f"photos/{photo['id']}-subject.webp"}
        plate.save(OUT / files["plate"], "WEBP", quality=82, method=6)
        subject.save(OUT / files["subject"], "WEBP", quality=86, method=6)
        entries.append({"id": photo["id"], "title": photo.get("title", ""), "src": photo["src"].replace("public", "", 1),
                        "aspect": round(size[0] / size[1], 4), "files": files, "maskShift": [dy, dx]})
        print(f"  ✓ processed photo {photo['id']} (mask shift {dy},{dx})")
    manifest["photos"] = entries


def save_sizes(img: Image.Image, stem: str, quality: int) -> dict:
    files = {}
    for size, width in SIZES.items():
        name = f"{stem}-{size}.webp"
        resized(img, width).save(OUT / name, "WEBP", quality=quality, method=6)
        files[size] = name
    return files


def process_layer(cid: str, layer: dict, src: Path) -> dict:
    img = Image.open(src)
    if layer["blend"] == "key":
        img = img if img.mode == "RGBA" else chroma_key(img, layer.get("key", "green"))
    else:
        img = img.convert("RGB")
    files = save_sizes(img, f"{cid}-{layer['id']}", 80 if layer["blend"] == "opaque" else 84)
    extra = {k: layer[k] for k in ("overscan", "exposure", "flow") if k in layer}
    return {"id": layer["id"], "blend": layer["blend"], "depth": layer["depth"], "drift": layer.get("drift", 0),
            "wave": layer.get("wave", 0), "aspect": round(img.width / img.height, 4), **extra, "files": files}


def process_twin(cid: str) -> dict:
    return save_sizes(Image.open(RAW / f"{cid}-twin.png").convert("RGB"), f"{cid}-twin", 78)


def process_relief(cid: str) -> str:
    """Depth map: small, normalised and softened, because the shader only needs smooth relief."""
    d = np.asarray(Image.open(RAW / f"{cid}-relief.png").convert("L").resize((640, 360), Image.LANCZOS)).astype(np.float32)
    lo, hi = np.percentile(d, 1), np.percentile(d, 99)
    out = Image.fromarray((np.clip((d - lo) / max(hi - lo, 1), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
    name = f"{cid}-relief.webp"
    out.save(OUT / name, "WEBP", quality=88, method=6)
    return name


def components(alpha: np.ndarray, step: int = 6) -> list[tuple[int, int, int, int]]:
    """Bounding boxes of separate objects (flood fill on a reduced mask, small gaps closed)."""
    h, w = alpha.shape[0] // step, alpha.shape[1] // step
    small = _dilate((alpha[: h * step, : w * step].reshape(h, step, w, step).max((1, 3)) > 40).astype(np.float32), 1) > 0
    seen = np.zeros_like(small)
    boxes = []
    for y0, x0 in zip(*np.nonzero(small)):
        if seen[y0, x0]:
            continue
        stack, ys, xs = [(y0, x0)], [], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            ys.append(y); xs.append(x)
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and small[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(ys) > 40:
            boxes.append((min(xs) * step, min(ys) * step, (max(xs) + 1) * step, (max(ys) + 1) * step))
    return boxes


def process_atlas(cid: str, kind: str) -> list[dict]:
    """Cut the 3 x 3 sheet into single objects, in reading order."""
    img = chroma_key(Image.open(RAW / f"{cid}-atlas.png"), kind)
    cell = img.width / 3
    cells: dict[int, list] = {}
    for box in components(np.asarray(img.getchannel("A"))):
        cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        cells.setdefault(int(cy // cell) * 3 + int(cx // cell), []).append(box)
    sprites = []
    for idx in sorted(cells):
        bs = cells[idx]
        box = (max(0, min(b[0] for b in bs) - 6), max(0, min(b[1] for b in bs) - 6), min(img.width, max(b[2] for b in bs) + 6), min(img.height, max(b[3] for b in bs) + 6))
        cut = img.crop(box)
        name = f"{cid}-obj-{idx + 1}.webp"
        cut.save(OUT / name, "WEBP", quality=86, method=6)
        sprites.append({"id": idx + 1, "file": name, "aspect": round(cut.width / cut.height, 4)})
    return sprites


def process_slab(cid: str, slab_id: str) -> dict:
    img = chroma_key(Image.open(RAW / f"{cid}-slab-{slab_id}.png"), "magenta")
    cut = img.crop(img.getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox())
    name = f"{cid}-slab-{slab_id}.webp"
    resized(cut, 1100).save(OUT / name, "WEBP", quality=88, method=6)
    return {"id": slab_id, "file": name, "aspect": round(cut.width / cut.height, 4)}


def cmd_process(spec: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"model": spec["model"], "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"), "chambers": []}
    with ProcessPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) // 2)) as pool:
        plans = []
        for ch in spec["chambers"]:
            cid = ch["id"]
            layers = list(ch["layers"])
            if ch.get("outpaint"):
                # You (original pixels) stand on the embankment, just in front of the wide plate.
                layers = [{"id": "back", "blend": "opaque", "depth": 30, "overscan": 1.22}, {"id": "subject", "blend": "key", "depth": 26, "overscan": 1.22, "exposure": 0.92}]
            have = lambda name: (RAW / f"{cid}-{name}.png").exists()
            missing = [n for n in [*(l["id"] for l in layers), *(["twin"] if ch.get("twin") else []), *(["relief"] if ch.get("relief") else []), *(["atlas"] if ch.get("atlas") else []), *(f"slab-{x['id']}" for x in ch.get("slabs", []))] if not have(n)]
            if missing:
                print(f"  · {cid}: not generated yet: {', '.join(missing)}")
            plans.append((ch, {
                "layers": [pool.submit(process_layer, cid, l, RAW / f"{cid}-{l['id']}.png") for l in layers if have(l["id"])],
                "twin": pool.submit(process_twin, cid) if ch.get("twin") and have("twin") else None,
                "relief": pool.submit(process_relief, cid) if ch.get("relief") and have("relief") else None,
                "objects": pool.submit(process_atlas, cid, ch["atlas"].get("key", "magenta")) if ch.get("atlas") and have("atlas") else None,
                "slabs": [pool.submit(process_slab, cid, x["id"]) for x in ch.get("slabs", []) if have(f"slab-{x['id']}")],
            }))
        cmd_process_photos(spec, manifest)
        for ch, f in plans:
            entry = {"id": ch["id"], "fog": ch["fog"], "accent": ch["accent"], "layers": [x.result() for x in f["layers"]]}
            if f["twin"]:
                entry["twin"] = {"files": f["twin"].result(), "build": ch.get("build", "radial")}
            if f["relief"]:
                entry["relief"] = {"file": f["relief"].result(), "strength": ch["relief"]}
            if f["objects"]:
                entry["objects"] = f["objects"].result()
            if f["slabs"]:
                entry["slabs"] = [x.result() for x in f["slabs"]]
            if ch.get("twinkle"):
                entry["twinkle"] = ch["twinkle"]
            manifest["chambers"].append(entry)
            print(f"  ✓ {ch['id']}: {', '.join(k for k in entry if k not in ('id', 'fog', 'accent'))}")
    text = json.dumps(manifest, indent=2)
    (OUT / "manifest.json").write_text(text)
    for old in OUT.rglob("*.webp"):
        if f'"{old.relative_to(OUT).as_posix()}"' not in text:
            old.unlink()
            print(f"  · removed unused {old.name}")
    print(f"Manifest → {OUT / 'manifest.json'}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["generate", "process", "all"])
    parser.add_argument("--only", help="comma-separated chamber or chamber/image, e.g. hero,contact/mid,photo-pier/plate")
    parser.add_argument("--force", action="store_true", help="with --only: regenerate even if a cached raw image exists")
    parser.add_argument("--model", help="override the model id (default from scenes.json)")
    parser.add_argument("--workers", type=int, default=5, help="images generated in parallel")
    args = parser.parse_args()
    spec = json.loads(SPEC.read_text())
    if args.command in ("generate", "all"):
        cmd_generate(spec, args.only, args.force, args.model, args.workers)
    if args.command in ("process", "all"):
        cmd_process(spec)


if __name__ == "__main__":
    main()
