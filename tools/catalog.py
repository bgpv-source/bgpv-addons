"""Пакетира интеграциите от custom_components/ в catalog/<domain>-<version>.zip
и обновява catalog/catalog.json (версия, адрес, SHA-256).

Пускане: python tools/catalog.py
"""
import hashlib, json, os, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = "https://raw.githubusercontent.com/bgpv-source/bgpv-addons/main/catalog/"
CAT = os.path.join(ROOT, "catalog", "catalog.json")

cat = json.load(open(CAT, encoding="utf-8"))
for it in cat["items"]:
    if it.get("kind") != "custom":
        continue
    dom = it["domain"]
    src = os.path.join(ROOT, "custom_components", dom)
    ver = json.load(open(os.path.join(src, "manifest.json"), encoding="utf-8"))["version"]
    name = f"{dom}-{ver}.zip"
    out = os.path.join(ROOT, "catalog", name)
    files = []
    for d, dirs, fs in os.walk(src):
        dirs[:] = sorted(x for x in dirs if x != "__pycache__")
        files += [os.path.join(d, f) for f in sorted(fs) if not f.endswith(".pyc")]
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in sorted(files):
            arc = dom + "/" + os.path.relpath(f, src).replace(os.sep, "/")
            zi = zipfile.ZipInfo(arc, (2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            zf.writestr(zi, open(f, "rb").read())
    it["version"] = ver
    it["url"] = RAW + name
    it["sha256"] = hashlib.sha256(open(out, "rb").read()).hexdigest()
    print(dom, ver, it["sha256"])
json.dump(cat, open(CAT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=2)
open(CAT, "a", encoding="utf-8", newline="\n").write("\n")
