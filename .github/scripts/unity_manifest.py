"""Menyesuaikan unity/Packages/manifest.json dengan versi paket bawaan editor Unity di image Docker.

Dipanggil oleh workflow build-game.yml. Input: file teks berisi baris "nama versi" untuk setiap
paket di folder BuiltInPackages editor. Paket bawaan (URP, uGUI, modul) harus memakai versi
yang persis sama dengan editornya.
"""
import json
import sys

listing, manifest_path = sys.argv[1], sys.argv[2]
builtin = {}
with open(listing, encoding="utf-8") as f:
    for line in f:
        parts = line.split()
        if len(parts) == 2:
            builtin[parts[0]] = parts[1]

with open(manifest_path, encoding="utf-8") as f:
    manifest = json.load(f)
deps = manifest["dependencies"]

for name in list(deps):
    if name in builtin:
        deps[name] = builtin[name]
    elif name.startswith("com.unity.modules.") or name in ("com.unity.render-pipelines.universal", "com.unity.ugui"):
        print(f"Paket {name} tidak ada di editor ini, dilewati")
        del deps[name]

if "com.unity.render-pipelines.universal" not in deps:
    sys.exit("URP tidak ditemukan di editor Unity ini; build dibatalkan.")

with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)
print(json.dumps(manifest, indent=2))
