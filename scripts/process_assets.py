import glob
import os
from collections import deque
from PIL import Image

ARTIFACT_DIR = r"C:\Users\1\.gemini\antigravity\brain\97a5c574-946f-402f-bdb3-f4f6906c78f9"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "assets")

os.makedirs(os.path.join(OUT_DIR, "monsters"), exist_ok=True)
os.makedirs(os.path.join(OUT_DIR, "equip"), exist_ok=True)

def find_latest(prefix):
    files = sorted(glob.glob(os.path.join(ARTIFACT_DIR, f"{prefix}_*.jpg")))
    if not files:
        raise FileNotFoundError(f"Missing generated file for {prefix}")
    return files[-1]

def remove_white_bg_floodfill(img, threshold=236):
    """Flood-fill near-white background from all borders to transparent, preserving internal whites."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q = deque()

    def is_bg(r, g, b):
        return r >= threshold and g >= threshold and b >= threshold

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, _ = px[nx, ny]
                    if is_bg(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Soften 1px anti-aliased fringe adjacent to transparent pixels
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= 220 and g >= 220 and b >= 220:
                # Check if touching transparent pixel
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    px[x, y] = (r, g, b, 0)

    return rgba

def center_on_square(rgba, target_size):
    bbox = rgba.getbbox()
    if not bbox:
        return rgba.resize((target_size, target_size), Image.LANCZOS)
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    pad = int(target_size * 0.90)
    scale = min(pad / cw, pad / ch)
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    resized = cropped.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas

def split_horizontal_sheet(img, expected_count=5):
    """Split a horizontal 5-item sprite sheet by finding vertical white gaps."""
    w, h = img.size
    rgb = img.convert("RGB")
    px = rgb.load()
    col_ink = []
    for x in range(w):
        ink = 0
        for y in range(0, h, 2):
            r, g, b = px[x, y]
            if r < 235 or g < 235 or b < 235:
                ink += 1
        col_ink.append(ink > 2)

    segments = []
    in_seg = False
    start = 0
    for x, has in enumerate(col_ink):
        if has and not in_seg:
            in_seg = True
            start = x
        elif not has and in_seg:
            if x - start > 20:  # ignore tiny specks
                segments.append((max(0, start - 6), min(w, x + 6)))
            in_seg = False
    if in_seg and w - start > 20:
        segments.append((max(0, start - 6), w))

    # Merge tiny adjacent fragments if > expected_count, or fallback to equal columns
    while len(segments) > expected_count:
        # merge closest pair
        min_gap = 10**9
        min_idx = 0
        for i in range(len(segments) - 1):
            gap = segments[i + 1][0] - segments[i][1]
            if gap < min_gap:
                min_gap = gap
                min_idx = i
        merged = (segments[min_idx][0], segments[min_idx + 1][1])
        segments[min_idx : min_idx + 2] = [merged]

    if len(segments) != expected_count:
        print(f"  WARN: found {len(segments)} segments, using equal {expected_count}-split")
        step = w / expected_count
        segments = [(int(i * step), int((i + 1) * step)) for i in range(expected_count)]

    return [img.crop((x0, 0, x1, h)) for (x0, x1) in segments]

# 1. Backgrounds
for name, max_w in [("bg_map", 720), ("bg_battle", 960)]:
    src = find_latest(name)
    im = Image.open(src).convert("RGB")
    ratio = max_w / im.width
    im = im.resize((max_w, int(im.height * ratio)), Image.LANCZOS)
    out_path = os.path.join(OUT_DIR, f"{name}.jpg")
    im.save(out_path, quality=88, optimize=True)
    print(f"Saved {out_path} ({im.size})")

# 2. Heroes
for name in ["hero_male", "hero_female"]:
    src = find_latest(name)
    im = Image.open(src)
    rgba = remove_white_bg_floodfill(im)
    final = center_on_square(rgba, 512)
    out_path = os.path.join(OUT_DIR, f"{name}.png")
    final.save(out_path, optimize=True)
    print(f"Saved {out_path} ({final.size})")

# 3. Monsters (10)
MONSTER_GROUPS = [
    ("monsters_1", ["slime", "goblin", "skeleton", "zombie", "orc"]),
    ("monsters_2", ["bat", "wizard", "werewolf", "demon_lord", "bone_dragon"]),
]
for sheet_name, ids in MONSTER_GROUPS:
    src = find_latest(sheet_name)
    cells = split_horizontal_sheet(Image.open(src), len(ids))
    for mid, cell in zip(ids, cells):
        rgba = remove_white_bg_floodfill(cell)
        final = center_on_square(rgba, 320)
        out_path = os.path.join(OUT_DIR, "monsters", f"{mid}.png")
        final.save(out_path, optimize=True)
        print(f"Saved monster {mid}.png")

# 4. Equipment (30)
EQUIP_GROUPS = [
    ("weapons_1", ["w_wood_sword", "w_iron_blade", "w_hunter_bow", "w_steel_katana", "w_emerald_staff"]),
    ("weapons_2", ["w_frost_lance", "w_crimson_axe", "w_thunder_blade", "w_starlight_wand", "w_excalibur"]),
    ("armors_1", ["a_cloth_tunic", "a_leather_vest", "a_bronze_mail", "a_iron_plate", "a_ranger_cloak"]),
    ("armors_2", ["a_knight_armor", "a_dragon_scale", "a_shadow_robe", "a_holy_aegis", "a_celestial_plate"]),
    ("accessories_1", ["x_lucky_clover", "x_copper_ring", "x_feather_charm", "x_sapphire_orb", "x_guardian_bell"]),
    ("accessories_2", ["x_ruby_pendant", "x_moon_crest", "x_phoenix_wing", "x_chrono_compass", "x_crown_wisdom"]),
]
for sheet_name, ids in EQUIP_GROUPS:
    src = find_latest(sheet_name)
    cells = split_horizontal_sheet(Image.open(src), len(ids))
    for eid, cell in zip(ids, cells):
        rgba = remove_white_bg_floodfill(cell)
        final = center_on_square(rgba, 256)
        out_path = os.path.join(OUT_DIR, "equip", f"{eid}.png")
        final.save(out_path, optimize=True)
        print(f"Saved equip {eid}.png")

print("ALL ASSETS PROCESSED SUCCESSFULLY!")
