"""Build the offline catalogue from Atlas Academy and Chaldea Data."""

import argparse
import json
import os
import subprocess
import tempfile
import servant_details
import mash_forms
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path


API = "https://api.atlasacademy.io"
ROOT = Path(__file__).resolve().parents[1]
TRAITS = "https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/mappings/trait.json"


def ids(traits):
    return [trait["id"] for trait in traits or []]


def servant(entry, cn_names, bond_gear, aliases):
    visions = []
    modes = set()
    colors = set()
    for np in entry["noblePhantasms"]:
        if np["card"] in (1, 2, 3, "1", "2", "3"):
            colors.add(int(np["card"]))
        for flag, mode in (("attackEnemyAll", "aoe"), ("attackEnemyOne", "single"), ("support", "support")):
            if flag in np["effectFlags"]:
                modes.add(mode)
        attacks = [f for f in np["functions"] if f["funcType"].startswith("damageNp")]
        if not attacks:
            continue
        attack = attacks[0]
        values = [attack.get(k, []) for k in ("svals", "svals2", "svals3", "svals4", "svals5")]
        if not values[0]:
            continue
        visions.append({
            "id": np["id"], "name": np["name"], "card": np["card"],
            "rank": np["strengthStatus"], "scope": "attackEnemyAll" in np["effectFlags"],
            "type": attack["funcType"], "multi": len(attacks) > 1,
            "levels": [(v or values[0])[0].get("Value", 0) / 10 for v in values],
            "special": [{k: value.get(k) for k in ("Target", "TargetList", "Correction",
                        "AndCheckIndividualityList", "OrCheckIndividualityList", "TargetRarityList")
                         if k in value} for value in values[0]],
        })
    traits = ids(entry["traits"])
    if entry.get("costumeMaterials") and 2780 not in traits:
        traits.append(2780)
    return {
        "id": entry["collectionNo"], "svtId": entry["id"], "name": cn_names.get(entry["collectionNo"], entry["name"]),
        "aliases": aliases.get(str(entry["id"]), []),
        "native": entry["name"], "class": entry["className"], "attribute": entry["attribute"],
        "rarity": entry["rarity"], "cost": entry["cost"], "atk": entry["atkMax"],
        "atkGrowth": entry["atkGrowth"], "bond": entry["bondGrowth"], "traits": sorted(set(traits)),
        "nps": visions, "npModes": sorted(modes), "npCards": sorted(colors),
        "bondGear": [bond_gear[item] for item in entry.get("bondEquips", []) if item in bond_gear],
        "face": entry.get("extraAssets", {}).get("faces", {}).get("ascension", {}).get("1"),
    }


def essence(entry):
    effects = []
    support_effects = []
    for limit in (0, 4):
        version = []
        follower = []
        for skill in entry["skills"]:
            if skill["condLimitCount"] != limit:
                continue
            for f in skill["functions"]:
                if f["funcType"] != "servantFriendshipUp" or f["funcTargetType"] != "ptFull":
                    continue
                for dest, values in [(version, f["svals"]), (follower, f.get("followerVals") or f["svals"])]:
                    for value in values:
                        groups = [ids(g) for g in f.get("script", {}).get("overwriteTvals", [])]
                        if not groups:
                            groups = [[i] for i in ids(f.get("functvals"))]
                        if value.get("Individuality"):
                            groups = [g + [value["Individuality"]] for g in (groups or [[]])]
                        dest.append({"rate": value.get("RateCount", 0), "flat": value.get("AddCount", 0),
                                     "event": value.get("EventId", 0), "groups": groups})
        effects.append(version)
        support_effects.append(follower)
    if not any(effects):
        return None
    face = entry.get("extraAssets", {}).get("faces", {}).get("equip", {}).get(str(entry["id"]))
    data = {"id": entry["collectionNo"], "name": entry["name"], "cost": entry["cost"], "effects": effects, "face": face}
    if support_effects != effects:
        data["supportEffects"] = support_effects
    return data


def enemies(phase):
    return [{"wave": stage["wave"], "enemies": [
        {"name": e["svt"]["name"], "hp": e["hp"], "class": e["svt"]["className"],
         "attribute": e["svt"]["attribute"], "traits": ids(e["traits"]), "rarity": e["svt"].get("rarity", 0)}
        for e in stage["enemies"]]} for stage in phase.get("stages", []) if stage["enemies"]]


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--cache", type=Path)
    options = args.parse_args()
    temp = tempfile.TemporaryDirectory() if options.cache is None else None
    cache = options.cache or Path(temp.name)
    cache.mkdir(parents=True, exist_ok=True)
    aliases = json.loads((ROOT / "data" / "servant-aliases.json").read_text(encoding="utf-8"))

    def read(name, url):
        path = cache / name
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            tmp = path.with_suffix(".download")
            subprocess.run(["curl.exe" if os.name == "nt" else "curl", "-fsSL",
                            "--retry", "2", "--max-time", "90", url, "-o", str(tmp)], check=True)
            data = json.loads(tmp.read_text(encoding="utf-8"))
            tmp.replace(path)
            return data

    refs = {
        "cn-servants": API + "/export/CN/nice_servant.json", "jpnice": API + "/export/JP/nice_servant.json",
        "cncei": API + "/export/CN/nice_equip.json", "jpces": API + "/export/JP/nice_equip.json",
        "raidcn": API + "/nice/CN/war/407", "raidjp": API + "/nice/JP/war/407",
        "fuyuki": API + "/nice/CN/war/100", "role": API + "/export/JP/NiceClass.json",
        "classrelation": API + "/export/JP/NiceClassRelation.json",
        "attr": API + "/export/JP/NiceAttributeRelation.json", "traitMap": TRAITS,
        **{f"mash{r}": f"{API}/nice/{r}/servant/1?lore=true" for r in ("CN", "JP")},
        **{f"mashSword{r}": f"{API}/nice/{r}/skill/2477450" for r in ("CN", "JP")},
    }
    with ThreadPoolExecutor(max_workers=12) as pool:
        tasks = {key: pool.submit(read, key + ".raw", url) for key, url in refs.items()}
        raw = {key: task.result() for key, task in tasks.items()}
        regions = {}
        detail_regions = {}
        cn_names = {s["collectionNo"]: s["name"] for s in raw["cn-servants"]}
        cn_ces = {c["collectionNo"]: c["name"] for c in raw["cncei"]}
        all_traits = {}
        for region, servant_key, ce_key in [("CN", "cn-servants", "cncei"), ("JP", "jpnice", "jpces")]:
            bond_gear = {
                item["id"]: {"id": item["collectionNo"], "name": cn_ces.get(item["collectionNo"], item["name"]),
                             "face": item.get("extraAssets", {}).get("faces", {}).get("equip", {}).get(str(item["id"]))}
                for item in raw[ce_key] if item.get("bondEquipOwner")
            }
            roster = []
            detail_regions[region] = {}
            for entry in raw[servant_key]:
                if entry["type"] in ("normal", "heroine") and entry["collectionNo"] > 0:
                    row = servant(entry, cn_names, bond_gear, aliases)
                    if row["id"] == 1:
                        row["forms"] = mash_forms.build(raw[f"mash{region}"], raw[f"mashSword{region}"], row["nps"])
                    roster.append(row)
                    detail_regions[region][entry["collectionNo"]] = servant_details.record(entry)
                    for tag in entry["traits"]:
                        all_traits[tag["id"]] = tag["name"]
            ces = []
            for entry in raw[ce_key]:
                equip = essence(entry)
                if equip:
                    equip["name"] = cn_ces.get(equip["id"], equip["name"])
                    ces.append(equip)
            regions[region] = {"servants": sorted(roster, key=lambda s: s["id"]), "ces": ces}

        raid_names = {q["id"]: q["name"] for spot in raw["raidcn"]["spots"] for q in spot["quests"]}
        free_ids = [93000001, 93000002, 93000003, 93000008]
        phase_ids = {(q, 1) for q in raid_names if 4000801 <= q <= 4000848 or 4000751 <= q <= 4000758}
        phase_ids.update((q["id"], max(q["phases"])) for s in raw["fuyuki"]["spots"]
                         for q in s["quests"] if q["id"] in free_ids)
        phases = {(region, q, p): pool.submit(read, f"{region}-{q}-{p}.raw", f"{API}/nice/{region}/quest/{q}/{p}")
                  for q, p in sorted(phase_ids) for region in regions}
        for region, info in regions.items():
            quests = []
            for q, p in sorted(phase_ids):
                try:
                    phase = phases[region, q, p].result()
                except (ValueError, subprocess.CalledProcessError) as err:
                    print(f"Skipped {region} {q}/{p}: {err}")
                    continue
                waves = enemies(phase)
                quests.append({
                    "id": q, "phase": p, "name": raid_names.get(q, phase["name"]) if region == "CN" else phase["name"],
                    "ap": phase["consume"], "bond": phase["bond"], "grand": phase["extraDetail"].get("isUseGrandBoard") == 1,
                    "raid": "raid" in phase["flags"], "event": next((g["groupId"] for g in phase["groups"] if g["type"] == "eventQuest"), 0),
                    "opens": phase["openedAt"], "waves": waves,
                    "fields": sorted({t["id"] for k in ("individuality", "phaseIndividuality") for t in phase[k]}),
                    "mashForm": "paladin" if 4000801 <= q <= 4000848 else "",
                })
            info["quests"] = quests
    trait_names = {key: translations.get("CN") or translations.get("JP") or translations.get("NA")
                   for key, translations in raw["traitMap"].items()}
    trait_names.update({str(k): v for k, v in all_traits.items() if str(k) not in trait_names and v != "unknown"})
    ce_trait_ids = {abs(i) for region in regions.values() for ce in region["ces"]
                    for effects in ce["effects"] for effect in effects for group in effect["groups"] for i in group}
    for info in regions.values():
        for entry in info["servants"]:
            if entry["svtId"] in ce_trait_ids:
                trait_names.setdefault(str(entry["svtId"]), entry["name"])
    data = {
        "updated": datetime.now(timezone.utc).date().isoformat(), "regions": regions, "traitNames": trait_names,
        "classAttack": {c["className"]: c["attackRate"] for c in raw["role"]},
        "relations": raw["classrelation"], "attributes": raw["attr"],
    }
    target = ROOT / "data" / "catalog.js"
    target.parent.mkdir(exist_ok=True)
    tmp = target.with_suffix(".tmp")
    tmp.write_text("globalThis.FGO_CATALOG = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    tmp.replace(target)
    servant_details.write(detail_regions, ROOT)
    for region, info in regions.items():
        print(f"{region}: {len(info['servants'])} servants, {len(info['ces'])} bond CEs, {len(info['quests'])} quest phases")


if __name__ == "__main__":
    main()
