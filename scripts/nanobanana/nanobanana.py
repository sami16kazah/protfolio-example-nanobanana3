#!/usr/bin/env python3
"""
Nano Banana 3 multilayer generator for the 2027 portfolio design.

  python3 scripts/nanobanana/nanobanana.py all              # generate missing layers + process
  python3 scripts/nanobanana/nanobanana.py generate         # only call the Gemini API
  python3 scripts/nanobanana/nanobanana.py photos           # split your own photos into plate + person layers
  python3 scripts/nanobanana/nanobanana.py process          # only key/resize/encode + manifest
  python3 scripts/nanobanana/nanobanana.py all --only hero  # one chamber (or hero/mid for one layer)
  python3 scripts/nanobanana/nanobanana.py all --force      # regenerate even if cached

Reads GEMINI_API_KEY from the environment or from app/.env.local (git-ignored).
Raw model output is cached in app/.nanobanana/raw so re-processing never costs API calls.
Each chamber's background plate is generated first and then passed to Nano Banana 3 as a
reference image for every depth layer, so all layers share light, palette and perspective.
Requires: Python 3.9+, Pillow, numpy.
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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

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


def generate_chamber(key: str, model: str, spec: dict, chamber: dict, only_layer: str | None, force: bool) -> None:
    layers = chamber["layers"]
    back = next(l for l in layers if l["blend"] == "opaque")
    ordered = [back] + [l for l in layers if l is not back]
    for layer in ordered:
        target = raw_path(chamber, layer)
        wanted = only_layer is None or only_layer == layer["id"]
        if target.exists() and not (force and wanted):
            continue
        if not wanted and layer is not back:
            continue
        reference = None if layer is back else raw_path(chamber, back)
        if reference is not None and not reference.exists():
            raise RuntimeError(f"{chamber['id']}: background plate missing, cannot generate {layer['id']}")
        t0 = time.time()
        print(f"  ▸ {chamber['id']}/{layer['id']} …", flush=True)
        png = generate_image(key, model, build_prompt(spec, layer), spec, reference)
        Image.open(io.BytesIO(png)).convert("RGB").save(target, "PNG")
        print(f"  ✓ {chamber['id']}/{layer['id']} ({time.time() - t0:.0f}s)", flush=True)


def cmd_generate(spec: dict, only: str | None, force: bool, model_arg: str | None, workers: int) -> None:
    key = api_key()
    model = resolve_model(key, model_arg or spec["model"])
    print(f"Model: {model}")
    RAW.mkdir(parents=True, exist_ok=True)
    only_chamber, _, only_layer = (only or "").partition("/")
    # Chambers built from your own photos ("fromPhoto") have nothing to generate here.
    chambers = [c for c in spec["chambers"] if c.get("layers") and (not only_chamber or c["id"] == only_chamber)]
    if not chambers:
        sys.exit(f"Unknown chamber: {only_chamber}")
    errors: list[str] = []

    def run(chamber: dict) -> None:
        try:
            generate_chamber(key, model, spec, chamber, only_layer or None, force)
        except Exception as err:  # keep other chambers going
            errors.append(f"{chamber['id']}: {err}")
            print(f"  ✗ {chamber['id']}: {err}", flush=True)

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        list(pool.map(run, chambers))
    if errors:
        sys.exit("Some layers failed:\n" + "\n".join(errors))


def photo_raw(photo: dict, kind: str) -> Path:
    return RAW / f"photo-{photo['id']}-{kind}.png"


def cmd_generate_photos(spec: dict, only: str | None, force: bool, model_arg: str | None) -> None:
    """Your own photos -> a person-free background plate + a chroma-keyed person mask."""
    key = api_key()
    model = resolve_model(key, model_arg or spec["model"])
    RAW.mkdir(parents=True, exist_ok=True)
    only_id, _, only_kind = (only or "").partition("/")
    for photo in spec.get("photos", []):
        if only_id and photo["id"] != only_id:
            continue
        for kind in ("plate", "subject"):
            target = photo_raw(photo, kind)
            if only_kind and kind != only_kind:
                continue
            if target.exists() and not force:
                continue
            t0 = time.time()
            print(f"  ▸ photo {photo['id']}/{kind} …", flush=True)
            png = generate_image(key, model, spec["photoPrompts"][kind], spec, APP / photo["src"], photo["aspectRatio"])
            Image.open(io.BytesIO(png)).convert("RGB").save(target, "PNG")
            print(f"  ✓ photo {photo['id']}/{kind} ({time.time() - t0:.0f}s)", flush=True)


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


def cmd_process(spec: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"model": spec["model"], "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"), "chambers": []}
    cmd_process_photos(spec, manifest)
    photos = {ph["id"]: ph for ph in manifest.get("photos", [])}
    for chamber in spec["chambers"]:
        entry = {"id": chamber["id"], "fog": chamber["fog"], "accent": chamber["accent"], "layers": []}
        if chamber.get("fromPhoto"):
            # A whole chamber from one of your photos: the person-free plate far back, you in front of it.
            # Both share aspect and overscan, so at rest they line up exactly like the original photo.
            ph = photos.get(chamber["fromPhoto"])
            if ph:
                # You stand between the plate (30) and the chamber's word (16.5), so the type stays readable.
                for lid, blend, depth, key in (("back", "opaque", 30, "plate"), ("subject", "key", 20, "subject")):
                    entry["layers"].append({"id": lid, "blend": blend, "depth": depth, "drift": 0, "wave": 0, "aspect": ph["aspect"],
                                            "overscan": 1.24, "files": {"lg": ph["files"][key], "sm": ph["files"][key]}})
            manifest["chambers"].append(entry)
            continue
        for layer in chamber["layers"]:
            src = raw_path(chamber, layer)
            if not src.exists():
                print(f"  · skip {chamber['id']}/{layer['id']} (not generated yet)")
                continue
            img = Image.open(src)
            if layer["blend"] == "key":
                img = chroma_key(img, layer.get("key", "green"))
            else:
                img = img.convert("RGB")
            files = {}
            for size, width in SIZES.items():
                name = f"{chamber['id']}-{layer['id']}-{size}.webp"
                resized(img, width).save(OUT / name, "WEBP", quality=84 if layer["blend"] != "opaque" else 80, method=6)
                files[size] = name
            entry["layers"].append({
                "id": layer["id"],
                "blend": layer["blend"],
                "depth": layer["depth"],
                "drift": layer.get("drift", 0),
                "wave": layer.get("wave", 0),
                "aspect": round(img.width / img.height, 4),
                **({"overscan": layer["overscan"]} if "overscan" in layer else {}),
                **({"exposure": layer["exposure"]} if "exposure" in layer else {}),
                "files": files,
            })
            print(f"  ✓ processed {chamber['id']}/{layer['id']}")
        manifest["chambers"].append(entry)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"Manifest → {OUT / 'manifest.json'}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["generate", "photos", "process", "all"])
    parser.add_argument("--only", help="chamber id, or chamber/layer (e.g. hero/mid); for photos: photo id or id/plate|subject")
    parser.add_argument("--force", action="store_true", help="regenerate even if a cached raw image exists")
    parser.add_argument("--model", help="override the model id (default from scenes.json)")
    parser.add_argument("--workers", type=int, default=3, help="chambers generated in parallel")
    args = parser.parse_args()
    spec = json.loads(SPEC.read_text())
    if args.command in ("generate", "all"):
        cmd_generate(spec, args.only, args.force, args.model, args.workers)
    if args.command in ("photos", "all"):
        cmd_generate_photos(spec, args.only if args.command == "photos" else None, args.force and args.command == "photos", args.model)
    if args.command in ("process", "all"):
        cmd_process(spec)


if __name__ == "__main__":
    main()
