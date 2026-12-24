"""Copy matched BBchannel icons and fill missing icons from Atlas Academy."""

import argparse
import json
import os
import shutil
import subprocess
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
PNG = b"\x89PNG\r\n\x1a\n"


def png(path):
    if not path.is_file():
        return False
    with path.open("rb") as handle:
        return handle.read(8) == PNG


def bb_servants(root):
    by_id = defaultdict(list)
    if not root:
        return by_id
    for name in ("servant_info_CH.json", "servant_info_JP.json"):
        path = root / name
        if not path.is_file():
            continue
        for key, record in json.loads(path.read_text(encoding="utf-8-sig")).items():
            if str(record.get("SN", "")).isdigit() and Path(key).name == key:
                pair = (key, root / "assets" / "servantface" / (key + "_1.png"))
                if pair not in by_id[int(record["SN"])] and png(pair[1]):
                    by_id[int(record["SN"])].append(pair)
    return by_id


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bbchannel", type=Path)
    args = parser.parse_args()
    catalog = json.loads((ROOT / "data" / "catalog.js").read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";"))
    images = ROOT / "data" / "icons"
    previous = ROOT / "data" / "icons.js"
    saved = json.loads(previous.read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";")) if previous.exists() else {}
    bb = bb_servants(args.bbchannel)
    # The first candidate is CN when the same collection number exists in both regions.
    entries = defaultdict(list)
    for data in catalog["regions"].values():
        for kind, key in [("servant", "servants"), ("ce", "ces")]:
            for entry in data[key]:
                entries[kind, entry["id"]].append(entry)

    for kind in ("servant", "ce"):
        (images / kind).mkdir(parents=True, exist_ok=True)

    def sync(item):
        (kind, collection), candidates = item
        key = f"{kind}/{collection}"
        target = images / f"{key}.png"
        tmp = target.with_suffix(".download")
        atlas_faces = list(dict.fromkeys(c["face"] for c in candidates if c.get("face")))
        if kind == "servant":
            primary = candidates[0]
            choices = bb[primary["svtId"]]
            local = next((p for name, p in choices if name == primary["name"]),
                         choices[0][1] if len(choices) == 1 else None)
        else:
            equipped = {910: "迦勒底午茶时光_0.png"}.get(collection)
            local = args.bbchannel / "assets" / "assist" / "equip_check" / equipped if args.bbchannel and equipped else None
        if local and png(local):
            shutil.copyfile(local, tmp)
            tmp.replace(target)
            return key, "BBchannel"
        if png(target) and key in saved:
            return key, saved[key]
        for url in atlas_faces:
            parsed = urlsplit(url)
            if parsed.scheme != "https" or parsed.hostname != "static.atlasacademy.io" or "/Faces/" not in parsed.path:
                continue
            result = subprocess.run(["curl.exe" if os.name == "nt" else "curl", "-fsSL",
                                     "--max-time", "15", url, "-o", str(tmp)], capture_output=True)
            if result.returncode == 0 and png(tmp):
                tmp.replace(target)
                return key, "Atlas Academy"
        tmp.unlink(missing_ok=True)
        return key, None

    with ThreadPoolExecutor(max_workers=12) as pool:
        results = dict(pool.map(sync, entries.items()))
    manifest = {key: value for key, value in results.items() if value}
    tmp = previous.with_suffix(".tmp")
    tmp.write_text("globalThis.FGO_ICON_SOURCES = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n",
                   encoding="utf-8")
    tmp.replace(previous)
    print(dict(Counter(f"{key.split('/')[0]} / {source or 'missing'}" for key, source in results.items())))


if __name__ == "__main__":
    main()
