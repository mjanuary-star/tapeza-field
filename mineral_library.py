"""Shared mineral library: what every phone has learned to recognise, gathered on the laptop and sent back to all phones.

Each phone keeps examples of minerals it identified (tests, photo fingerprint, how sure: field guess / hand lens / lab).
They arrive in the phone ZIP as field/Mineral_examples.json; this module keeps one library for all projects in
~/Tapeza/library/minerals/ and puts the best of it into every Phone_package.zip as Mineral_library.json, so a mineral one
geologist confirmed helps every phone recognise it.

Usage:  python mineral_library.py summary          what is in the library
        python mineral_library.py export <file>    the library as CSV

Tapeza © 2026 Martin January.
"""
import csv
import json
import os
import sys
import zipfile

LIB = os.path.join(os.path.expanduser("~"), "Tapeza", "library", "minerals")
EXF = os.path.join(LIB, "examples.json")
RANK = {"lab": 3, "lens": 2, "field": 1}
MAX_SHARED = 900            # examples sent to phones (about 2 KB each with the photo fingerprint)


def load():
    try:
        return json.load(open(EXF, encoding="utf-8"))
    except Exception:
        return {"examples": []}


def save(lib):
    os.makedirs(LIB, exist_ok=True)
    tmp = EXF + ".tmp"
    json.dump(lib, open(tmp, "w", encoding="utf-8"))
    os.replace(tmp, EXF)


def merge_zip(z, run=None):
    """add the examples from an open phone ZIP; returns how many were new or upgraded"""
    if "field/Mineral_examples.json" not in z.namelist():
        return 0
    new = json.loads(z.read("field/Mineral_examples.json").decode("utf-8")).get("examples", [])
    lib = load()
    byid = {e["id"]: e for e in lib["examples"]}
    n = 0
    os.makedirs(os.path.join(LIB, "photos"), exist_ok=True)
    for e in new:
        e = dict(e); e.pop("src", None)
        if run:
            e.setdefault("run", os.path.basename(run))
        ph = e.get("photo") or ""
        if ph and "field/" + ph in z.namelist():                      # keep the photo with the library
            dst = os.path.join(LIB, "photos", os.path.basename(ph))
            if not os.path.exists(dst):
                open(dst, "wb").write(z.read("field/" + ph))
            e["photo_file"] = os.path.basename(ph)
        old = byid.get(e["id"])
        if old is None:
            byid[e["id"]] = e; n += 1
        elif RANK.get(e.get("conf"), 0) > RANK.get(old.get("conf"), 0) or e.get("name") != old.get("name"):
            old.update(e); n += 1                                      # confirmed later (e.g. assay) or corrected
    lib["examples"] = list(byid.values())
    save(lib)
    return n


def shared():
    """the part of the library that goes to the phones: lab-confirmed first, then newest; keeps every mineral represented"""
    ex = [e for e in load()["examples"] if e.get("name")]
    ex.sort(key=lambda e: (RANK.get(e.get("conf"), 0), e.get("time", "")), reverse=True)
    out, per = [], {}
    for e in ex:                                                       # at most 40 per mineral so common ones don't crowd out rare ones
        if per.get(e["name"], 0) >= 40:
            continue
        per[e["name"]] = per.get(e["name"], 0) + 1
        out.append({k: e.get(k) for k in ("id", "name", "conf", "props", "emb", "project", "time", "by")})
        if len(out) >= MAX_SHARED:
            break
    return {"app": "Tapeza", "made": __import__("datetime").datetime.now().isoformat(timespec="minutes"), "examples": out}


def summary():
    ex = load()["examples"]
    by = {}
    for e in ex:
        d = by.setdefault(e["name"], {"n": 0, "lab": 0, "photos": 0})
        d["n"] += 1; d["lab"] += e.get("conf") == "lab"; d["photos"] += bool(e.get("emb"))
    return by


def main():
    a = sys.argv[1:]
    if not a or a[0] == "summary":
        s = summary()
        print(f"{sum(v['n'] for v in s.values())} examples of {len(s)} minerals in {LIB}")
        for k, v in sorted(s.items(), key=lambda kv: -kv[1]["n"]):
            print(f"  {k}: {v['n']} ({v['lab']} confirmed by lab, {v['photos']} with photos)")
    elif a[0] == "export" and len(a) > 1:
        ex = load()["examples"]
        with open(a[1], "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f); w.writerow(["id", "mineral", "how_sure", "project", "target", "by", "date", "streak", "hardness", "lustre", "colours", "magnetic", "acid", "photo"])
            for e in ex:
                p = e.get("props") or {}
                w.writerow([e["id"], e["name"], e.get("conf"), e.get("project"), e.get("target"), e.get("by"), e.get("time"), p.get("str"), p.get("hard"),
                            p.get("lus"), ";".join(p.get("col") or []), p.get("mag"), p.get("acid"), e.get("photo_file", "")])
        print(f"{len(ex)} examples written to {a[1]}")
    return 0


if __name__ == "__main__":
    main()
