"""Create a standalone FGO planning skill bundle and optionally install it."""

import argparse
from pathlib import Path
from shutil import copyfile
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
NAME = "fgo-bond-planner"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install-dir", type=Path, help="Codex skills directory")
    args = parser.parse_args()
    source = ROOT / NAME
    files = {"SKILL.md": source / "SKILL.md", "references/commands.md": source / "references/commands.md",
             "scripts/fgo.cjs": source / "scripts/fgo.cjs", "engine.js": ROOT / "engine.js",
             "data/catalog.js": ROOT / "data" / "catalog.js"}
    dest = ROOT / f"{NAME}.zip"
    temp = dest.with_suffix(".tmp")
    with ZipFile(temp, "w", compression=ZIP_DEFLATED) as bundle:
        for relative, original in files.items():
            bundle.write(original, f"{NAME}/{relative}")
    temp.replace(dest)
    print(dest)
    if args.install_dir:
        folder = args.install_dir / NAME
        for relative, original in files.items():
            output = folder / relative
            output.parent.mkdir(parents=True, exist_ok=True)
            temp = output.with_name(output.name + ".tmp")
            copyfile(original, temp)
            temp.replace(output)
        print(folder)


if __name__ == "__main__":
    main()
