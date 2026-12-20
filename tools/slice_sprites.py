"""
Slice, chroma-key, despill, normalize, and pack the 4x3 Nano Banana
fighter sprite sheets into game-ready transparent PNGs + JS frame data.
"""
import json
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BRAIN = Path(r"C:\Users\CHONG\.gemini\antigravity\brain\478eaf8c-0350-4749-9640-fecb7de08c9d")
OUT_SPRITES = ROOT / "public" / "images" / "fighters"
OUT_PORTRAITS = ROOT / "public" / "images" / "portraits"
SCRATCH = BRAIN / "scratch"
OUT_JS = ROOT / "src" / "entitites" / "fighters" / "customSpriteData.js"

POSE_NAMES = [
    "idle", "walk1", "walk2", "crouch",
    "jump", "punch", "kick", "heavy",
    "special", "hurt", "ko", "victory",
]

CENTER_ORIGIN_POSES = {"jump", "ko"}

CHARACTERS = {
    "kaze": {
        "sheet": BRAIN / "kaze_sprite_sheet_1797740619800.jpg",
        "portrait": BRAIN / "kaze_portrait_1797740604269.jpg",
        "target_height": 88,
    },
    "mei": {
        "sheet": BRAIN / "mei_sprite_sheet_v2_1797740638484.jpg",
        "portrait": BRAIN / "mei_portrait_1797740616587.jpg",
        "target_height": 84,
    },
    "titan": {
        "sheet": BRAIN / "titan_sprite_sheet_1797740608739.jpg",
        "portrait": BRAIN / "titan_portrait_1797740625029.jpg",
        "target_height": 96,
    },
    "ashura": {
        "sheet": BRAIN / "ashura_sprite_sheet_1797740603118.jpg",
        "portrait": None,  # cropped cleanly from Ashura's high-res idle sprite
        "target_height": 91,
    },
}


def is_magenta_bg(r, g, b, strict=True):
    # Pure magenta is (255, 0, 255). JPEG artifacts shift it slightly.
    # Characters have NO magenta/pink, so high R + high B + low G is always BG.
    if strict:
        return r > 170 and b > 170 and g < 110 and (r - g) > 80 and (b - g) > 80
    # Softer threshold for semi-blended JPEG halo pixels adjacent to BG
    return r > 110 and b > 110 and g < min(r, b) - 35 and abs(r - b) < 80


def remove_magenta(img):
    """Flood-fill background from corners + remove magenta holes + despill edges."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Pass 1: mark all clear magenta background pixels (outer + enclosed loops like between legs)
    bg = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if is_magenta_bg(r, g, b, strict=True):
                bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not bg[y][x]:
                r, g, b, a = px[x, y]
                if is_magenta_bg(r, g, b, strict=True):
                    bg[y][x] = True
                    q.append((x, y))

    # Also seed any strongly pure magenta pixels inside loops (between legs/arms)
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b, a = px[x, y]
                if r > 205 and b > 205 and g < 70:
                    bg[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                r, g, b, a = px[nx, ny]
                if is_magenta_bg(r, g, b, strict=False):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Apply transparency
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # Pass 2: despill 1-2px border around transparent pixels (removes JPEG magenta fringe)
    for _ in range(2):
        to_clear = []
        to_despill = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                adj_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj_bg = True
                        break
                if not adj_bg:
                    continue
                # If pixel still has strong magenta tint, remove it; mild tint -> neutralize
                magenta_excess = min(r, b) - g
                if magenta_excess > 45 and abs(r - b) < 90:
                    to_clear.append((x, y))
                elif magenta_excess > 18 and abs(r - b) < 90:
                    # Pull R and B down toward G / dark outline
                    cap = g + 12
                    nr = min(r, cap)
                    nb = min(b, cap)
                    to_despill.append((x, y, (nr, g, nb, a)))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, col in to_despill:
            px[x, y] = col

    return rgba


def find_components(rgba):
    """Find connected components of opaque pixels (8-connected) to isolate the 12 sprites cleanly."""
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    comps = []

    for y in range(h):
        for x in range(w):
            if visited[y][x] or px[x, y][3] == 0:
                continue
            q = deque([(x, y)])
            visited[y][x] = True
            minx = maxx = x
            miny = maxy = y
            count = 0
            while q:
                cx, cy = q.popleft()
                count += 1
                if cx < minx: minx = cx
                if cx > maxx: maxx = cx
                if cy < miny: miny = cy
                if cy > maxy: maxy = cy
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny][3] > 0:
                            visited[ny][nx] = True
                            q.append((nx, ny))
            if count >= 40:  # ignore tiny stray speckles
                comps.append((minx, miny, maxx + 1, maxy + 1, count))
    return comps


def slice_4x3(rgba):
    """Group connected components into their 4x3 grid slots without clipping."""
    w, h = rgba.size
    comps = find_components(rgba)
    cell_w = w / 4.0
    cell_h = h / 3.0

    # Assign each component to the grid cell containing its center
    buckets = [[[] for _ in range(4)] for _ in range(3)]
    for box in comps:
        x0, y0, x1, y1, count = box
        cx = (x0 + x1) / 2.0
        cy = (y0 + y1) / 2.0
        col = max(0, min(3, int(cx / cell_w)))
        row = max(0, min(2, int(cy / cell_h)))
        buckets[row][col].append(box)

    sprites = {}
    for row in range(3):
        for col in range(4):
            pose = POSE_NAMES[row * 4 + col]
            group = buckets[row][col]
            if not group:
                raise RuntimeError(f"Missing sprite in cell ({row}, {col}) [{pose}]")
            x0 = min(b[0] for b in group)
            y0 = min(b[1] for b in group)
            x1 = max(b[2] for b in group)
            y1 = max(b[3] for b in group)
            sprites[pose] = rgba.crop((x0, y0, x1, y1))
    return sprites


def foot_centroid_x(img):
    """Horizontal center of the bottom 20% of opaque pixels (the planted feet)."""
    w, h = img.size
    px = img.load()
    y_start = int(h * 0.80)
    xs = []
    for y in range(y_start, h):
        for x in range(w):
            if px[x, y][3] > 128:
                xs.append(x)
    if not xs:
        return w // 2
    return int(round(sum(xs) / len(xs)))


def trim_alpha(img, threshold=96):
    """Clean alpha edges to crisp pixel-art binary alpha and trim empty borders."""
    px = img.load()
    w, h = img.size
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < threshold:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, 255)
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
    return img.crop((minx, miny, maxx + 1, maxy + 1))


def make_ashura_portrait(idle_highres):
    """Create a crisp 96x96 head-and-shoulders portrait from Ashura's high-res sprite."""
    w, h = idle_highres.size
    # Upper 52% covers head, headband, shoulders, prayer beads
    side = int(h * 0.50)
    cx = int(w * 0.52)
    x0 = max(0, cx - side // 2)
    y0 = 0
    crop = idle_highres.crop((x0, y0, min(w, x0 + side), min(h, y0 + side)))
    bg = Image.new("RGBA", (side, side), (16, 16, 28, 255))
    bg.alpha_composite(crop, ((side - crop.width) // 2, 4))
    out = bg.convert("RGB").resize((96, 96), Image.LANCZOS)
    return out.quantize(colors=64, method=Image.Quantize.MEDIANCUT).convert("RGB")


def process_character(name, cfg):
    print(f"Processing {name}...")
    raw = Image.open(cfg["sheet"])
    clean = remove_magenta(raw)
    poses = slice_4x3(clean)

    # Save portrait
    OUT_PORTRAITS.mkdir(parents=True, exist_ok=True)
    if cfg["portrait"]:
        p = Image.open(cfg["portrait"]).convert("RGB").resize((96, 96), Image.LANCZOS)
        p = p.quantize(colors=64, method=Image.Quantize.MEDIANCUT).convert("RGB")
        p.save(OUT_PORTRAITS / f"{name}.png", optimize=True)
    else:
        p = make_ashura_portrait(poses["idle"])
        p.save(OUT_PORTRAITS / f"{name}.png", optimize=True)

    # Scale all poses uniformly so idle matches target_height
    idle_h = poses["idle"].height
    scale = cfg["target_height"] / float(idle_h)

    scaled = {}
    for pose, img in poses.items():
        nw = max(1, int(round(img.width * scale)))
        nh = max(1, int(round(img.height * scale)))
        resized = img.resize((nw, nh), Image.LANCZOS)
        scaled[pose] = trim_alpha(resized, threshold=110)

    # Pack into a horizontal strip (2px padding between frames so hurtShake never bleeds)
    pad = 4
    total_w = sum(im.width + pad for im in scaled.values()) + pad
    max_h = max(im.height for im in scaled.values()) + pad * 2
    sheet = Image.new("RGBA", (total_w, max_h), (0, 0, 0, 0))

    meta = {}
    cursor_x = pad
    for pose in POSE_NAMES:
        im = scaled[pose]
        y = max_h - pad - im.height
        sheet.paste(im, (cursor_x, y))
        ox = im.width // 2 if pose in CENTER_ORIGIN_POSES else foot_centroid_x(im)
        oy = im.height - 2
        meta[pose] = [[cursor_x, y, im.width, im.height], [ox, oy]]
        cursor_x += im.width + pad

    OUT_SPRITES.mkdir(parents=True, exist_ok=True)
    out_path = OUT_SPRITES / f"{name}.png"
    sheet.save(out_path, optimize=True)
    print(f"  -> {out_path.relative_to(ROOT)} ({sheet.width}x{sheet.height}), idle={meta['idle'][0][2]}x{meta['idle'][0][3]}")
    return sheet, meta


def main():
    SCRATCH.mkdir(parents=True, exist_ok=True)
    all_meta = {}
    previews = []

    for name, cfg in CHARACTERS.items():
        sheet, meta = process_character(name, cfg)
        all_meta[name] = meta
        bg = Image.new("RGBA", sheet.size, (32, 36, 56, 255))
        bg.alpha_composite(sheet)
        previews.append((name, bg))

    # Build combined preview strip so we can inspect all 4 characters visually
    max_w = max(im.width for _, im in previews)
    total_h = sum(im.height + 8 for _, im in previews)
    combined = Image.new("RGBA", (max_w, total_h), (18, 20, 32, 255))
    y = 0
    for _, im in previews:
        combined.paste(im, (0, y))
        y += im.height + 8
    combined.save(SCRATCH / "custom_fighters_preview.png")

    # Emit JS module with exact sprite rectangles & foot anchors
    js = (
        "// Auto-generated by tools/slice_sprites.py — do not edit by hand.\n"
        f"export const customSpriteData = {json.dumps(all_meta, indent=2)};\n"
    )
    OUT_JS.write_text(js, encoding="utf-8")
    print(f"Wrote {OUT_JS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
