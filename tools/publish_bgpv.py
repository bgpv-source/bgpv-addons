"""Puts the client app bgpv on the download page: apk/bgpv.apk + apk/bgpv.json (version for the in-app update).
Usage: python tools/publish_bgpv.py <ver> <vc> "<notes>"   (then commit + push in addon/). Never the PRO app."""
import hashlib, json, os, shutil, sys
ver, vc, notes = sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else ""
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, f"bgpv-{ver}.apk")
dst = os.path.join(root, "addon", "apk")
shutil.copyfile(src, os.path.join(dst, "bgpv.apk"))
data = open(src, "rb").read()
info = {"ver": ver, "vc": vc, "file": "bgpv.apk", "size": len(data), "sha256": hashlib.sha256(data).hexdigest(), "notes": notes}
json.dump(info, open(os.path.join(dst, "bgpv.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(info, ensure_ascii=False))
