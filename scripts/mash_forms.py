"""Build Mash battle forms from the regional Atlas servant records."""

import json
import sys
from pathlib import Path

import servant_details


# Active skill groups and story variants checked against the Mooncell Mash entry.
FORMS = [
    ("base", "通常灵基（第一部后期）", "", [236000, 2000, 133000], [800104]),
    ("base-early", "通常灵基（第一部前期）", "", [1000, 2000, 133000], [800101]),
    ("base-initial", "通常灵基（序章初始）", "", [1000, 2000], []),
    ("ortenaus", "奥特瑙斯", "800140", [459550, 460250, 457000], [800105]),
    ("ortenaus-upgraded", "奥特瑙斯（改建型）", "800150", [744450, 460250, 2162350], [800106]),
    ("paladin", "圣骑士", "800190", [2476450, 2550, 133550], [800107, 800108]),
    ("paladin-sword", "圣骑士 · 圣剑装填", "800190", [2476450, 2477450, 133550], [800108]),
]


def build(entry, sword_skill, damage_nps):
    cards = entry["extraAssets"]["faces"]
    costumes = entry["profile"]["costume"]
    adds = entry["ascensionAdd"]
    skills = {s["id"]: s for s in [*entry["skills"], {**sword_skill, "num": 2}]}
    nps = {n["id"]: n for n in entry["noblePhantasms"]}
    journey = next(s for s in entry["extraPassive"] if s["id"] == 962097)
    effect = next(f for f in journey["functions"] if f["funcType"] == "servantFriendshipUp")
    rate = effect["svals"][0]["RateCount"]
    fields = [t["id"] for t in effect["funcquestTvals"]]
    forms = []
    for key, name, costume, active, special in FORMS:
        if costume and costume not in costumes:
            continue
        costume_id = str(costumes[costume]["id"]) if costume else ""
        traits = adds["individuality"]["costume"].get(costume) or entry["traits"]
        selected_nps = [nps[n] for n in special if n in nps]
        details = servant_details.record({**entry, "skills": [skills[s] for s in active if s in skills],
                                          "noblePhantasms": selected_nps})
        # Preserve the form's normal/conditional order instead of global NP priority.
        rank = {n["name"]: i for i, n in enumerate(selected_nps)}
        details["nps"].sort(key=lambda np: rank[np["name"]])
        step = {"base-initial": 0, "base-early": 2}.get(key)
        skin = cards["costume"].get(costume) if costume else cards["ascension"].get(str(step + 1 if step is not None else 4))
        limit = next((l for l in entry["limits"] if l["limitCount"] == step), {})
        forms.append({"form": key, "formName": name,
                      "cost": adds["overwriteCost"]["costume"].get(costume_id, entry["cost"]),
                      "atk": adds["overwriteAtkMax"]["costume"].get(costume_id, limit.get("atkMax", entry["atkMax"])),
                      "rarity": adds["overwriteRarity"]["costume"].get(costume_id, limit.get("rarity", entry["rarity"])),
                      "attribute": adds["attribute"]["costume"].get(costume, entry["attribute"]),
                      "traits": sorted(t["id"] for t in traits), "face": skin,
                      "nps": [np for np in damage_nps if np["id"] in special],
                      "npModes": sorted({"aoe" if "attackEnemyAll" in n["effectFlags"] else "support" for n in selected_nps}),
                      "npCards": sorted({int(n["card"]) for n in selected_nps}),
                      "bondPassive": {"name": "占星的旅途", "rate": rate, "fields": fields},
                      "details": details})
    return forms


def read_js(path):
    return json.loads(path.read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";"))


def refresh(root, cache):
    target = root / "data" / "catalog.js"
    data = read_js(target)
    for region, info in data["regions"].items():
        mash = next(s for s in info["servants"] if s["id"] == 1)
        entry = json.loads((cache / (region + ".json")).read_text(encoding="utf-8"))
        sword = json.loads((cache / ("cond" + region)).read_text(encoding="utf-8"))
        mash["forms"] = build(entry, sword, mash["nps"])
        for quest in info["quests"]:
            phase = cache / f"{region}-{quest['id']}-{quest['phase']}.json"
            if phase.exists():
                details = json.loads(phase.read_text(encoding="utf-8"))
                quest["fields"] = sorted({t["id"] for k in ("individuality", "phaseIndividuality") for t in details[k]})
            quest["mashForm"] = "paladin" if 4000801 <= quest["id"] <= 4000848 else ""
    temp = target.with_suffix(".tmp")
    temp.write_text("globalThis.FGO_CATALOG = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    temp.replace(target)


if __name__ == "__main__":
    refresh(Path(__file__).resolve().parents[1], Path(sys.argv[1]))
