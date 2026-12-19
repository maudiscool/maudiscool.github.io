#!/usr/bin/env python3
"""Builds the site's media from the original drone files.

Reads media.txt, then for every line:
  photo -> media/photos/<id>.jpg       full resolution (longest side max 6144 px), metadata (incl. GPS) removed
           media/photos/<id>-1600.jpg  lighter copy for the grid
  video -> media/films/<id>-4k.mp4     8-second 4K clip (H.264, plays everywhere)
           media/films/<id>-720.mp4    small preview loop for the grid
           media/films/<id>.jpg        poster frame
and writes js/works.js (all work, the home-page picks from highlights.txt and the
Portfolio groups from categories.txt),
which the website reads.

Files that already exist are skipped; run with --force to rebuild everything,
or delete a clip's files to rebuild just that one (e.g. after changing its start time).

Usage:  python3 tools/build.py [--source "/path/to/Drone beelden"] [--force]
"""
import argparse
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
TOOLS = SITE / "tools"
BIN = TOOLS / "bin"

CLIP_SECONDS = 8.0
PHOTO_QUALITY, THUMB_PX, THUMB_QUALITY = "0.9", "1600", "0.8"
FULL_MAX_PX = "6144"  # full-size photos: longest side capped here (still well above 4K) to keep the site under 1 GB
FILM_4K = ("3840", "20000000")       # long edge, bitrate
FILM_PREVIEW = ("1280", "2500000")
HERO = ("1920", "8000000")
HERO_SOURCE = "DJI_0462.MP4"         # the film that plays behind the headline


def compile_tools():
    BIN.mkdir(exist_ok=True)
    for name in ("photo", "clip"):
        src, out = TOOLS / f"{name}.swift", BIN / name
        if out.exists() and out.stat().st_mtime > src.stat().st_mtime:
            continue
        cmd = ["swiftc", "-O", str(src), "-o", str(out)]
        if subprocess.run(cmd, capture_output=True).returncode == 0:
            continue
        # Some Command Line Tools installs ship a duplicate module map; hide it for this build.
        empty, overlay = BIN / "empty.modulemap", BIN / "overlay.yaml"
        empty.write_text("")
        overlay.write_text(json.dumps({"version": 0, "case-sensitive": "false", "roots": [{
            "name": "/Library/Developer/CommandLineTools/usr/include/swift", "type": "directory",
            "contents": [{"name": "module.modulemap", "type": "file", "external-contents": str(empty)}]}]}))
        cmd[2:2] = ["-vfsoverlay", str(overlay), "-Xcc", "-ivfsoverlay", "-Xcc", str(overlay)]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"Could not compile {src.name}:\n{r.stderr[-2000:]}")


def slug(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def duration(path):
    out = subprocess.run(["mdls", "-raw", "-name", "kMDItemDurationSeconds", str(path)],
                         capture_output=True, text=True).stdout
    try:
        return float(out)
    except ValueError:
        sys.exit(f"Cannot read the length of {path.name}")


def run(*args):
    r = subprocess.run([str(a) for a in args], capture_output=True, text=True)
    if r.returncode or "ERROR" in r.stdout:
        sys.exit(f"Failed: {' '.join(map(str, args))}\n{r.stdout}{r.stderr}")
    w, h = r.stdout.strip().splitlines()[-1].split("x")
    return int(w), int(h)


def size_of(jpg):
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(jpg)],
                         capture_output=True, text=True).stdout
    nums = re.findall(r"pixel\w+: (\d+)", out)
    return int(nums[0]), int(nums[1])


def window(src, start):
    total = duration(src)
    length = min(CLIP_SECONDS, total - 0.1)
    if start == "":
        begin = max(0.0, total / 2 - length / 2)
    else:
        begin = min(float(start), max(0.0, total - length))
    return round(begin, 2), round(length, 2)


def stamp_versions():
    """Give css/js links a ?v=<fingerprint> so browsers never mix old and new files."""
    import hashlib
    assets = ["css/style.css", "css/prints.css", "js/main.js", "js/works.js", "js/globe.js"]
    digest = hashlib.sha1(b"".join((SITE / a).read_bytes() for a in assets)).hexdigest()[:8]
    for page in SITE.glob("*.html"):
        html = page.read_text()
        for a in assets:
            html = re.sub(re.escape(a) + r'(\?v=[0-9a-f]+)?"', f'{a}?v={digest}"', html)
        page.write_text(html)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default=str(SITE.parent))
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    source = Path(args.source)

    compile_tools()
    photos_dir, films_dir = SITE / "media" / "photos", SITE / "media" / "films"
    photos_dir.mkdir(parents=True, exist_ok=True)
    films_dir.mkdir(parents=True, exist_ok=True)

    def needed(*files):
        return args.force or not all(f.exists() for f in files)

    def require(src):
        # The original is only needed when its web copies still have to be made.
        if not src.exists():
            sys.exit(f"Missing original: {src}")

    works, used = [], set()
    lines = [l for l in (SITE / "media.txt").read_text().splitlines() if l.strip() and not l.startswith("#")]
    for n, line in enumerate(lines, 1):
        kind, file, gallery, title, place, year, start, alt = [p.strip() for p in line.split("|")]
        src = source / file
        base = slug(title)
        ident, i = base, 2
        while ident in used:
            ident, i = f"{base}-{i}", i + 1
        used.add(ident)
        print(f"[{n}/{len(lines)}] {kind:5} {ident}", flush=True)
        item = {"type": kind, "id": ident, "gallery": gallery, "title": title,
                "place": place, "year": year, "alt": alt}

        if kind == "photo":
            full, thumb = photos_dir / f"{ident}.jpg", photos_dir / f"{ident}-1600.jpg"
            if needed(full, thumb):
                require(src)
                run(BIN / "photo", src, full, FULL_MAX_PX, PHOTO_QUALITY)
                run(BIN / "photo", src, thumb, THUMB_PX, THUMB_QUALITY)
            item["w"], item["h"] = size_of(full)
            item["src"], item["thumb"] = f"media/photos/{full.name}", f"media/photos/{thumb.name}"
        elif kind == "video":
            big, small, poster = (films_dir / f"{ident}-4k.mp4", films_dir / f"{ident}-720.mp4",
                                  films_dir / f"{ident}.jpg")
            if needed(big, small, poster):
                require(src)
                begin, length = window(src, start)
                run(BIN / "clip", src, big, begin, length, *FILM_4K)
                run(BIN / "clip", src, small, begin, length, *FILM_PREVIEW, poster)
            item["w"], item["h"] = size_of(poster)
            item["src"], item["preview"], item["poster"] = (
                f"media/films/{big.name}", f"media/films/{small.name}", f"media/films/{poster.name}")
        else:
            sys.exit(f"Unknown type '{kind}' on line: {line}")
        works.append(item)

    hero_src = source / HERO_SOURCE
    hero, hero_small, hero_poster = SITE / "media" / "hero.mp4", SITE / "media" / "hero-720.mp4", SITE / "media" / "hero.jpg"
    if needed(hero, hero_small, hero_poster):
        print("hero film", flush=True)
        begin, length = window(hero_src, "")
        run(BIN / "clip", hero_src, hero, begin, length, *HERO, hero_poster)
        run(BIN / "clip", hero_src, hero_small, begin, length, *FILM_PREVIEW)

    coords = {}
    for l in (SITE / "places.txt").read_text().splitlines():
        if l.strip() and not l.startswith("#"):
            name, lat, lon = [p.strip() for p in l.split("|")]
            coords[name] = (float(lat), float(lon))
    missing = sorted({w["place"] for w in works} - coords.keys())
    if missing:
        sys.exit("places.txt has no coordinates for: " + "; ".join(missing))
    for w in works:
        w["lat"], w["lon"] = coords[w["place"]]

    ids = {w["id"] for w in works}
    highlights = [l.strip() for l in (SITE / "highlights.txt").read_text().splitlines()
                  if l.strip() and not l.startswith("#")]
    unknown = [h for h in highlights if h not in ids]
    if unknown:
        sys.exit(f"highlights.txt names items that don't exist: {', '.join(unknown)}")

    # Groups for the Portfolio page, from categories.txt
    categories, current = [], None
    for l in (SITE / "categories.txt").read_text().splitlines():
        l = l.strip()
        if not l or l.startswith("#"):
            continue
        if l.startswith("[") and l.endswith("]"):
            current = {"name": l[1:-1].strip(), "ids": []}
            categories.append(current)
        elif current is None:
            sys.exit(f"categories.txt: '{l}' comes before the first [group] line")
        else:
            current["ids"].append(l)
    group_of = {}
    for c in categories:
        for i in c["ids"]:
            if i not in ids:
                sys.exit(f"categories.txt names an item that doesn't exist: {i}")
            if i in group_of:
                sys.exit(f"categories.txt has {i} in two groups: {group_of[i]} and {c['name']}")
            group_of[i] = c["name"]
    loose = [w["id"] for w in works if w["id"] not in group_of]
    if loose:
        print("Not in any group yet (shown under 'More'): " + ", ".join(loose))
        categories.append({"name": "More", "ids": loose})
    for w in works:
        w["category"] = group_of.get(w["id"], "More")

    (SITE / "js" / "works.js").write_text(
        "// Generated by tools/build.py from media.txt, highlights.txt and categories.txt. Edit those, not this file.\n"
        "window.WORKS = " + json.dumps(works, ensure_ascii=False, indent=1) + ";\n"
        "window.HIGHLIGHTS = " + json.dumps(highlights) + ";\n"
        "window.CATEGORIES = " + json.dumps(categories, ensure_ascii=False) + ";\n")
    stamp_versions()
    print(f"Done: {sum(w['type'] == 'photo' for w in works)} photos, "
          f"{sum(w['type'] == 'video' for w in works)} films.")


if __name__ == "__main__":
    main()
