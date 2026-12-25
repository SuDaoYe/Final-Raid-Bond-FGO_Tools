"""Prepare concise Atlas Academy skill and Noble Phantasm summaries."""

import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode, urlsplit


PERCENT = {
    "upAtk", "downAtk", "upDefence", "downDefence", "upCommandall", "downDefencecommandall",
    "upCriticalrate", "downCriticalrate", "upCriticaldamage", "upStarweight", "downStarweight",
    "upNpdamage", "downNpdamage", "upDropnp", "upDropstar", "upCriticalpoint", "downCriticalpoint",
    "upTolerance", "downTolerance", "upToleranceSubstate", "upGrantstate", "upGainHp", "downGainHp",
    "upDamage", "upDamageIndividuality", "upDamageIndividualityActiveonly", "upDamageSpecial",
    "upDamagedropnp", "upNonresistInstantdeath", "upGrantInstantdeath", "regainNp",
}
FLAT = {"regainStar": "★", "regainHp": "", "reduceHp": "", "addMaxhp": "",
        "addDamage": "", "subSelfdamage": "", "upChagetd": "级"}
DIRECT = {"gainNp": ("NP", "宝具值增加", "%", 100), "lossNp": ("NP", "宝具值减少", "%", 100),
          "gainStar": ("★", "获得暴击星", "★", 1), "gainHp": ("HP", "生命值回复", "", 1),
          "shortenSkill": ("CD", "技能冷却缩短", "T", 1)}
TARGETS = {"self": "自身", "ptAll": "己方全体", "ptOne": "己方单体", "ptOther": "己方其他成员",
           "enemyAll": "敌方全体", "enemyOne": "敌方单体", "enemyOther": "其他敌人"}
IMAGE = re.compile(r"/(?:CN|JP)/((?:SkillIcons|BuffIcons)/[\w-]+\.png)$")


def asset(url):
    parsed = urlsplit(url or "")
    match = IMAGE.fullmatch(parsed.path)
    return match[1] if parsed.hostname == "static.atlasacademy.io" and match else ""


def clean(text):
    return " ".join((text or "").replace("[g]", "").replace("[/g]", "").split())


def summarize(entry, np=False):
    effects = []
    special = False
    detail = clean(entry.get("detail"))
    functions = entry["functions"]
    has_charge = any(f["funcType"] == "gainNp" or any(b.get("type") == "regainNp" for b in f["buffs"])
                     for f in functions)
    for func in functions:
        kind = func["funcType"]
        if kind.startswith("damageNp") and np:
            special |= kind not in {"damageNp", "damageNpPierce"}
            continue
        if kind == "hastenNpturn" and has_charge and func["funcTargetTeam"] == "enemy":
            continue
        values = func.get("svals") or [{}]
        value = values[0 if np else min(9, len(values) - 1)]
        buff = (func.get("buffs") or [{}])[0]
        buff_type = buff.get("type", "")
        label = func.get("funcPopupText") or buff.get("name", "")
        glyph, unit, scale = "◆", "", 1
        if kind in DIRECT:
            glyph, default_label, unit, scale = DIRECT[kind]
            label = label or default_label
        elif buff_type in PERCENT:
            unit, scale = "%", 100 if buff_type == "regainNp" else 10
            # Atlas includes enemy-side critical effects for some playable skills.
            if buff_type == "upCriticalrate" and not re.search(r"暴击(?:发生)?率|クリティカル発生", detail):
                continue
        elif buff_type in FLAT:
            unit = FLAT[buff_type]
        elif buff_type in {"invincible", "avoidance", "specialInvincible", "pierceInvincible", "pierceDefence", "breakAvoidance"}:
            value = {k: v for k, v in value.items() if k != "Value"}
        else:
            special = True
            continue
        if not label:
            special = True
            continue
        number = value.get("Value")
        if number is not None and (not isinstance(number, (int, float)) or abs(number) >= 100000):
            special = True
            continue
        if not 0 <= value.get("Rate", 1000) <= 1000 or func.get("functvals") or func.get("overWriteTvalsList"):
            special = True
        row = {"label": label, "icon": asset(func.get("funcPopupIcon") or buff.get("icon")), "glyph": glyph,
               "value": None if number is None else number / scale, "unit": unit,
               "turn": max(value.get("Turn", 0), 0), "count": max(value.get("Count", 0), 0),
               "target": TARGETS.get(func["funcTargetType"], func["funcTargetType"])}
        if row not in effects:
            effects.append(row)
    return {"effects": effects, "note": detail if special or not effects and not np else ""}


def record(entry):
    by_slot = {}
    for skill in entry["skills"]:
        slot = skill.get("num", 0)
        if slot in (1, 2, 3):
            by_slot.setdefault(slot, []).append(skill)
    skills = []
    for slot, options in sorted(by_slot.items()):
        skill = max(options, key=lambda s: (s.get("priority", 0), s.get("strengthStatus", 0), s["id"]))
        cooldown = skill.get("coolDown") or []
        skills.append({"slot": slot, "name": skill["name"], "icon": asset(skill.get("icon")),
                       "cooldown": cooldown[-1] if cooldown else None, **summarize(skill)})
    nps = []
    for np in entry["noblePhantasms"]:
        if not np.get("detail"):
            continue
        attack = next((f for f in np["functions"] if f["funcType"].startswith("damageNp")), None)
        values = [v.get("Value", 0) / 10 for v in (attack or {}).get("svals", [])[:5]]
        flags = np["effectFlags"]
        mode = "全体" if "attackEnemyAll" in flags else "单体" if attack else "辅助"
        nps.append({"priority": np.get("priority", 0), "strength": np["strengthStatus"], "name": np["name"],
                    "card": np["card"], "mode": mode, "rank": np["rank"], "values": values, **summarize(np, np=True)})
    nps.sort(key=lambda np: (-np["priority"], -np["strength"]))
    return {"skills": skills, "nps": nps}


def write(data, root):
    target = Path(root) / "data" / "servant-details.js"
    tmp = target.with_suffix(".tmp")
    tmp.write_text("globalThis.FGO_SERVANT_DETAILS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
                   encoding="utf-8")
    tmp.replace(target)


def sync_icons(root):
    data = json.loads((root / "data" / "servant-details.js").read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";"))
    needed = {item["icon"] for group in data.values() for record in group.values()
              for entry in record["skills"] + record["nps"] for item in [entry, *entry["effects"]]
              if item.get("icon") and IMAGE.fullmatch("/JP/" + item["icon"])}
    signature = b"\x89PNG\r\n\x1a\n"

    def valid(path):
        if not path.exists():
            return False
        with path.open("rb") as contents:
            return contents.read(8) == signature

    def download(path):
        target = root / "data" / "detail-icons" / path
        if valid(target):
            return path
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(".download")
        for region in ("JP", "CN"):
            result = subprocess.run(["curl.exe" if os.name == "nt" else "curl", "-fsSL", "--max-time", "10",
                                     f"https://static.atlasacademy.io/{region}/{path}", "-o", str(tmp)],
                                    capture_output=True)
            if result.returncode == 0 and valid(tmp):
                tmp.replace(target)
                return path
        tmp.unlink(missing_ok=True)
        return None

    with ThreadPoolExecutor(max_workers=16) as pool:
        local = {path: True for path in pool.map(download, sorted(needed)) if path}
    manifest = root / "data" / "detail-icons.js"
    manifest.write_text("globalThis.FGO_DETAIL_ICONS = " + json.dumps(local, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{len(local)}/{len(needed)} icons available offline")


def sync_mooncell(root):
    data = json.loads((root / "data" / "servant-details.js").read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";"))
    numbers = sorted({int(i) for region in data.values() for i in region})

    def lookup(batch):
        params = urlencode({"action": "query", "redirects": 1, "format": "json", "formatversion": 2,
                            "titles": "|".join(f"从者{i}" for i in batch)})
        result = subprocess.check_output(["curl.exe" if os.name == "nt" else "curl", "-fsSL",
                                          "--retry", "2", "--max-time", "15", f"https://fgo.wiki/api.php?{params}"])
        query = json.loads(result)["query"]
        existing = {p["title"] for p in query["pages"] if "missing" not in p}
        redirects = {r["from"]: r["to"] for r in query.get("redirects", [])}
        found = {}
        for number in batch:
            alias = f"从者{number}"
            title = redirects.get(alias, alias)
            if title in existing:
                found[number] = title
        return found

    with ThreadPoolExecutor(max_workers=5) as pool:
        found = {}
        for batch in pool.map(lookup, [numbers[i:i + 45] for i in range(0, len(numbers), 45)]):
            found.update(batch)
    target = root / "data" / "mooncell-servants.js"
    tmp = target.with_suffix(".tmp")
    tmp.write_text("globalThis.FGO_MOONCELL_TITLES = " + json.dumps(found, ensure_ascii=False, separators=(",", ":")) + ";\n",
                   encoding="utf-8")
    tmp.replace(target)
    print(f"{len(found)}/{len(numbers)} Mooncell servant pages found")


if __name__ == "__main__":
    actions = {"--sync-icons": sync_icons, "--sync-mooncell": sync_mooncell}
    if len(sys.argv) != 2 or sys.argv[1] not in actions:
        raise SystemExit("Usage: python scripts/servant_details.py --sync-icons|--sync-mooncell")
    actions[sys.argv[1]](Path(__file__).resolve().parents[1])
