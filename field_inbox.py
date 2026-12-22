"""Field data from the phones into Tapeza – automatically, or from a ZIP.

Tapeza.exe --task prioritise --inbox fetch             download what the phones sent (locked) and import it
Tapeza.exe --task prioritise --inbox import <zip> [<run>]   import one Tapeza Field ZIP
Tapeza.exe --task prioritise --inbox list              field-only projects waiting for a Tapeza run

Each phone uploads its field data, locked with that person's own upload key, to the private inbox repository
(inbox/<person>/<time>.tpz). Here it is unlocked, matched to its run (or kept as a field-only project when it was
collected before any Tapeza run), merged into the run exactly as Field > Import phone field data does, and removed
from the inbox. Copies of everything received stay in %USERPROFILE%/Tapeza/field_inbox.

Where the data goes in a run (same as the menu command, plus the photo list):
  edits/Target_field_status.csv, field_results.csv, Design_inputs.csv, design/Existing_holes.csv,
  field/Samples.csv, field/Target_checks.csv, field/Measurements.csv, field/Photos.csv, field/photos/*.jpg,
  edits/Phone_field_points.geojson, phone_imports.json
"""
import base64, datetime as dt, glob, io, json, os, re, shutil, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
HOME = os.path.join(os.path.expanduser("~"), "Tapeza")
INBOX = os.path.join(HOME, "field_inbox")
FIELD_ONLY = os.path.join(HOME, "field_projects")

MERGES = [("edits/Target_field_status.csv", "edits/Target_field_status.csv", ["target_id"], "field status"),
          ("field_results.csv", "field_results.csv", ["target_id"], "hits and misses"),
          ("Design_inputs.csv", "Design_inputs.csv", ["target_id"], "strike and dip"),
          ("design/Existing_holes_from_phone.csv", "design/Existing_holes.csv", ["Hole ID", "Easting", "Northing"], "workings and pegs"),
          ("field/Samples.csv", "field/Samples.csv", ["sample_id"], "samples"),
          ("field/Target_checks.csv", "field/Target_checks.csv", ["id"], "target checks"),
          ("field/Measurements.csv", "field/Measurements.csv", ["id"], "measurements"),
          ("field/Photos.csv", "field/Photos.csv", ["file"], "photo records"),
          ("field/Points.csv", "field/Points.csv", ["id"], "points"),
          ("field/Survey_stations.csv", "field/Survey_stations.csv", ["station"], "survey stations")]


def log(*a):
    print(" ".join(str(x) for x in a), flush=True)


def merge_lines(run, new):
    gp = os.path.join(run, "edits", "Phone_lines_areas.geojson"); os.makedirs(os.path.dirname(gp), exist_ok=True)
    old = json.load(open(gp, encoding="utf-8")) if os.path.exists(gp) else {"type": "FeatureCollection", "name": "Field mapping", "features": []}
    byid = {f["properties"].get("id"): i for i, f in enumerate(old["features"])}
    c = 0
    for f in new.get("features", []):
        k = f.get("properties", {}).get("id")
        if k in byid:
            if old["features"][byid[k]] != f:
                old["features"][byid[k]] = f; c += 1
        else:
            byid[k] = len(old["features"]); old["features"].append(f); c += 1
    json.dump(old, open(gp, "w", encoding="utf-8"))
    return c


def _merge(dst, data, keys):
    import pandas as pd
    if not data:
        return 0
    new = pd.read_csv(io.BytesIO(data), dtype=str, keep_default_na=False, encoding="utf-8-sig")
    if new.empty:
        return 0
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if os.path.exists(dst):
        old = pd.read_csv(dst, dtype=str, keep_default_na=False, encoding="utf-8-sig")
        k = [c for c in keys if c in new.columns and c in old.columns]
        allr = pd.concat([old, new], ignore_index=True)
        out = allr.drop_duplicates(k, keep="last") if k else allr.drop_duplicates(keep="last")
        added = len(out) - len(old)
    else:
        out, added = new, len(new)
    out.to_csv(dst, index=False, encoding="utf-8-sig")
    return max(added, 0) if os.path.exists(dst) else len(new)


def import_zip(zpath, run):
    """merge one Tapeza Field ZIP into a run folder; returns {what: count}"""
    n = {}
    with zipfile.ZipFile(zpath) as z:
        names = set(z.namelist())
        rd = lambda p: z.read(p) if p in names else None
        for src, dst, keys, label in MERGES:
            c = _merge(os.path.join(run, *dst.split("/")), rd(src), keys)
            if c:
                n[label] = c
        ph = 0
        for nm in names:
            if nm.startswith("field/photos/") and not nm.endswith("/"):
                d = os.path.join(run, "field", "photos"); os.makedirs(d, exist_ok=True)
                p = os.path.join(d, os.path.basename(nm))
                if not os.path.exists(p):
                    open(p, "wb").write(z.read(nm)); ph += 1
        if ph:
            n["photos"] = ph
        if "edits/Phone_field_points.geojson" in names:
            new = json.loads(z.read("edits/Phone_field_points.geojson").decode("utf-8"))
            gp = os.path.join(run, "edits", "Phone_field_points.geojson"); os.makedirs(os.path.dirname(gp), exist_ok=True)
            old = json.load(open(gp, encoding="utf-8")) if os.path.exists(gp) else {"type": "FeatureCollection", "name": "Phone field points", "features": []}
            seen = {(f["properties"].get("name"), f["properties"].get("date")) for f in old["features"]}
            for f in new.get("features", []):
                if (f["properties"].get("name"), f["properties"].get("date")) not in seen:
                    old["features"].append(f)
            json.dump(old, open(gp, "w", encoding="utf-8"))
        try:                                                   # minerals the phone learned -> shared library for all phones
            import mineral_library as ML
            k = ML.merge_zip(z, run)
            if k:
                n["mineral examples"] = k
        except Exception as ex:
            log(f"Mineral examples not added to the library: {ex}")
        if "edits/Phone_lines_areas.geojson" in names:           # lines and areas drawn on the phone (an edited shape replaces the old one)
            c = merge_lines(run, json.loads(z.read("edits/Phone_lines_areas.geojson").decode("utf-8")))
            if c:
                n["lines and areas"] = c
        meta = json.loads(z.read("tapeza_field.json")) if "tapeza_field.json" in names else {}
    if n.get("measurements") or n.get("strike and dip"):
        try:                                     # proper (vector) means of all readings for the drill design
            import structural as STR
            STR.update_design_inputs(run)
        except Exception as ex:
            log(f"Design_inputs.csv not refreshed: {ex}")
    lp = os.path.join(run, "phone_imports.json")
    hist = json.load(open(lp, encoding="utf-8")) if os.path.exists(lp) else []
    hist.append({"file": os.path.basename(zpath), "imported": dt.datetime.now().isoformat(timespec="seconds"),
                 "by": meta.get("by", ""), "exported": meta.get("exported", ""), "counts": n})
    json.dump(hist, open(lp, "w", encoding="utf-8"), indent=1)
    return n


def runs_by_id():
    out = {}
    for d in glob.glob(os.path.join(HOME, "*")):
        if os.path.isfile(os.path.join(d, "run_config.json")):
            out[os.path.basename(d)] = d
    return out


def find_run(meta):
    """the run a phone ZIP belongs to: by run folder name (project id), else the newest run with the same title"""
    R = runs_by_id()
    pid = str(meta.get("project_id") or "")
    if pid in R:
        return R[pid]
    title = str(meta.get("project") or "").strip().lower()
    best = None
    for d in R.values():
        try:
            t = json.load(open(os.path.join(d, "run_config.json"), encoding="utf-8")).get("title", "")
        except Exception:
            continue
        if t.strip().lower() == title and (best is None or os.path.getmtime(d) > os.path.getmtime(best)):
            best = d
    return best


def field_only_folder(meta):
    slug = re.sub(r"[^A-Za-z0-9]+", "_", str(meta.get("project") or "field")).strip("_")[:40] or "field"
    d = os.path.join(FIELD_ONLY, f"{slug}_{str(meta.get('project_id', ''))[-6:]}")
    os.makedirs(d, exist_ok=True)
    return d


def area_from_points(folder, buffer_m=300):
    """a claim-like area around the field points (convex hull + buffer), saved as a boundary file for New claim"""
    gp = os.path.join(folder, "edits", "Phone_field_points.geojson")
    if not os.path.exists(gp):
        return None
    from pyproj import Transformer
    from shapely.geometry import MultiPoint, mapping
    pts = [f["geometry"]["coordinates"] for f in json.load(open(gp, encoding="utf-8"))["features"] if f.get("geometry")]
    gl = os.path.join(folder, "edits", "Phone_lines_areas.geojson")
    if os.path.exists(gl):
        for f in json.load(open(gl, encoding="utf-8")).get("features", []):
            g = f.get("geometry") or {}
            pts += g.get("coordinates", []) if g.get("type") == "LineString" else (g.get("coordinates") or [[]])[0]
    if not pts:
        return None
    lon0 = sum(p[0] for p in pts) / len(pts); lat0 = sum(p[1] for p in pts) / len(pts)
    epsg = (32700 if lat0 < 0 else 32600) + int((lon0 + 180) // 6) + 1
    T = Transformer.from_crs(4326, epsg, always_xy=True); B = Transformer.from_crs(epsg, 4326, always_xy=True)
    xy = [T.transform(*p[:2]) for p in pts]
    poly = MultiPoint(xy).convex_hull.buffer(buffer_m).simplify(20)
    ring = [B.transform(x, y) for x, y in poly.exterior.coords]
    name = os.path.basename(folder)
    out = os.path.join(HOME, "claims", f"{name}_field_area.geojson"); os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump({"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"name": name, "utm_epsg": epsg,
               "source": f"field points + {buffer_m} m"}, "geometry": {"type": "Polygon", "coordinates": [[list(p) for p in ring]]}}]},
              open(out, "w", encoding="utf-8"))
    return out


def receive(zpath, who=""):
    """route one ZIP to its run, or keep it as a field-only project"""
    with zipfile.ZipFile(zpath) as z:
        meta = json.loads(z.read("tapeza_field.json")) if "tapeza_field.json" in z.namelist() else {}
    run = None if meta.get("field_only") else find_run(meta)
    if run:
        n = import_zip(zpath, run)
        log(f"{meta.get('project', '?')} ({who or meta.get('by', 'field team')}): " + (", ".join(f"{v} {k}" for k, v in n.items()) or "nothing new")
            + f" -> {os.path.basename(run)}")
        return run, n, False
    f = field_only_folder(meta)
    n = import_zip(zpath, f)
    json.dump({"project": meta.get("project"), "project_id": meta.get("project_id"), "by": who or meta.get("by", ""),
               "updated": dt.datetime.now().isoformat(timespec="seconds")}, open(os.path.join(f, "field_project.json"), "w", encoding="utf-8"), indent=1)
    area_from_points(f)
    log(f"Field-only project {meta.get('project', '?')}: " + (", ".join(f"{v} {k}" for k, v in n.items()) or "nothing new")
        + " – start a Tapeza run on it from Tapeza Basic › Field projects")
    return f, n, True


def field_projects():
    out = []
    for d in sorted(glob.glob(os.path.join(FIELD_ONLY, "*"))):
        try:
            m = json.load(open(os.path.join(d, "field_project.json"), encoding="utf-8"))
        except Exception:
            continue
        m["folder"] = d
        m["area"] = os.path.join(HOME, "claims", f"{os.path.basename(d)}_field_area.geojson")
        out.append(m)
    return out


def copy_field_into_run(field_folder, run):
    """after a Tapeza run on a field-only project, bring its field data into the run"""
    n = 0
    for src, dst, keys, label in MERGES:
        p = os.path.join(field_folder, *dst.split("/"))
        if os.path.exists(p):
            n += _merge(os.path.join(run, *dst.split("/")), open(p, "rb").read(), keys)
    for p in glob.glob(os.path.join(field_folder, "field", "photos", "*")):
        d = os.path.join(run, "field", "photos"); os.makedirs(d, exist_ok=True); shutil.copy2(p, d)
    gp = os.path.join(field_folder, "edits", "Phone_field_points.geojson")
    if os.path.exists(gp):
        os.makedirs(os.path.join(run, "edits"), exist_ok=True); shutil.copy2(gp, os.path.join(run, "edits", "Phone_field_points.geojson"))
    gl = os.path.join(field_folder, "edits", "Phone_lines_areas.geojson")
    if os.path.exists(gl):
        n += merge_lines(run, json.load(open(gl, encoding="utf-8")))
    json.dump({"run": run, "joined": dt.datetime.now().isoformat(timespec="seconds")}, open(os.path.join(field_folder, "joined_run.json"), "w"))
    return n


# ------------------------------------------------------------------ automatic: the phones' inbox on GitHub
CMDS = []        # what instructions from the administrator's phone did on the last fetch


def fetch(quiet=False):
    import phone_sync as PS
    CMDS.clear()
    c = PS.config()
    if not (c.get("inbox_repo") and PS.secret_get(PS.T_TOKEN)):
        if not quiet:
            log("Automatic field data is not set up (Tapeza - Phone sync setup › inbox repository).")
        return []
    repo, tok = c["inbox_repo"], PS.secret_get(PS.T_TOKEN)
    keys = {u["id"]: u for u in c.get("users", [])}
    up = PS.upload_keys()
    code, top = PS.gh("GET", f"/repos/{repo}/contents/inbox", tok)
    if code == 404:
        if not quiet:
            log("Nothing received yet.")
        return []
    if code != 200:
        log(f"Could not read the inbox ({code} {top.get('message', '') if isinstance(top, dict) else ''})."); return []
    got = []
    for d in top:
        if d.get("type") != "dir":
            continue
        uid = d["name"]
        c2, files = PS.gh("GET", f"/repos/{repo}/contents/inbox/{uid}", tok)
        if c2 != 200:
            continue
        for f in sorted(files, key=lambda x: x["name"]):
            if not f["name"].endswith(".tpz"):
                continue
            raw, sha = PS.get_file(repo, f"inbox/{uid}/{f['name']}", tok)
            if raw is None:
                continue
            k = up.get(uid)
            try:
                data = PS.unlock_key(raw, base64.b64decode(k)) if k else None
            except ValueError:
                data = None
            os.makedirs(os.path.join(INBOX, "received"), exist_ok=True)
            who = keys.get(uid, {}).get("name", uid if uid != PS.ADMIN else "you")
            if f["name"].startswith("cmd_"):                  # an instruction from the administrator's own phone (an invitation)
                if uid == PS.ADMIN and data is not None:
                    cmd = {}
                    try:
                        cmd = json.loads(data.decode("utf-8"))
                        if cmd.get("cmd") == "invite":
                            c = PS.config()
                            PS.add_invited(c, cmd.get("name") or "Field user", cmd.get("phone", ""), cmd.get("email", ""), pw=cmd["pw"], by="phone")
                            PS.save_config(c); PS.rebuild_lists(c)
                            CMDS.append(f"invited {cmd.get('name')} from your phone")
                    except Exception as ex:
                        log(f"Invitation from your phone not completed: {ex}")
                        CMDS.append(f"invitation for {cmd.get('name', '?')} not completed: {ex}")
                else:
                    log(f"Ignored an instruction file from {who}: only the administrator's phone may send them")
                PS.gh("DELETE", f"/repos/{repo}/contents/inbox/{uid}/{f['name']}", tok, {"message": "Done by Tapeza", "sha": sha})
                continue
            if data is None:
                bad = os.path.join(INBOX, "not_unlocked"); os.makedirs(bad, exist_ok=True)
                open(os.path.join(bad, f"{uid}_{f['name']}"), "wb").write(raw)
                log(f"{f['name']} from {who} could not be unlocked (removed person or old key) – kept in {bad}")
            else:
                zp = os.path.join(INBOX, "received", f"{dt.datetime.now():%Y%m%d_%H%M%S}_{re.sub(r'[^A-Za-z0-9]+', '_', who)}.zip")
                open(zp, "wb").write(data)
                try:
                    got.append((who,) + receive(zp, who))
                except Exception as ex:
                    log(f"{f['name']} from {who}: not imported ({ex}); kept as {zp}"); continue
            PS.gh("DELETE", f"/repos/{repo}/contents/inbox/{uid}/{f['name']}", tok, {"message": "Received by Tapeza", "sha": sha})
    if not got and not quiet:
        log("Nothing new from the phones.")
    return got


def main():
    a = sys.argv[1:]
    if not a or a[0] == "fetch":
        got = fetch()
        try:
            import client_view as CV
            for _, run, n, fo in got:
                if not fo and os.path.exists(os.path.join(run, "results", "Targets_prioritised.csv")):
                    CV.build(run)
        except Exception as ex:
            log(f"client map not refreshed: {ex}")
        return 0
    if a[0] == "import" and len(a) > 1:
        if len(a) > 2:
            log(import_zip(a[1], a[2]))
        else:
            receive(a[1])
        return 0
    if a[0] == "join" and len(a) > 2:
        log(f"Field data joined to the run: {copy_field_into_run(a[1], a[2])} rows"); return 0
    if a[0] == "list":
        for p in field_projects():
            log(f"{p['project']}  ({p.get('by', '')}, {p['updated']})  area: {p['area']}")
        return 0
    log(__doc__); return 1


if __name__ == "__main__":
    sys.exit(main())
