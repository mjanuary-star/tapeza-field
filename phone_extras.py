#!/usr/bin/env python3
"""
phone_extras.py – keeps exports/Phone_package.zip (for the Tapeza Field phone app) up to date with the latest
data checks: confidence, evidence, drill readiness, structural traps, LiDAR old workings, magnetic depth and the
structure network. Called by checks.py after every data check and by export_gis.py when the package is built.
"""
import datetime as dt, glob, io, json, os, zipfile
import numpy as np
import pandas as pd

PHONE_COLS = ["confidence", "evidence_sources", "drill_readiness", "best_next_check", "host_rock", "euler_depth_m",
              "mag3d_low_depth_m", "mag3d_high_depth_m", "lidar_workings_100m", "struct_trap", "struct_magnetite_trough",
              "struct_connected_support", "ca_class", "expected_hit_rate", "analogue_match_pct", "target_group",
              "hsi_minerals_pct", "fuzzy_pct", "fuzzy_priority", "fuzzy_vs_points", "learned_pct", "learned_raises", "learned_lowers"]


UNIT_COLS = ("unit", "UNIT", "lithology", "LITHOLOGY", "LITH", "rock", "ROCK", "name", "NAME", "DESCRIPTIO", "description", "FORMATION", "label")
CODE_COLS = ("code", "CODE", "SYMBOL", "symbol", "AGE", "age")


def geology(run, crs):
    """geological maps for the phone: the run's mapped geology (vector, clipped to the claim + 5 km) and any map images
    added with 'Tapeza - Add a map to the phone' (exports/phone_maps)"""
    import geopandas as gpd
    out = {}
    try:
        cfg = json.load(open(os.path.join(run, "run_config.json")))
        P = np.array(cfg["pts"], float)
        from shapely.geometry import box
        area = box(P[:, 0].min() - 5000, P[:, 1].min() - 5000, P[:, 0].max() + 5000, P[:, 1].max() + 5000)
    except Exception:
        area = None
    srcs = [(f, "Geological map (yours)") for f in glob.glob(os.path.join(run, "geology_map.*")) if f.lower().endswith((".gpkg", ".geojson", ".zip", ".kml", ".shp"))]
    srcs += [(os.path.join(run, n), lab) for n, lab in (("geology_bulletin.geojson", "Geological bulletin map"),
                                                       ("geology_national.geojson", "Geological map of Zimbabwe (national)"),
                                                       ("geology_macrostrat.geojson", "Macrostrat global geology")) if os.path.exists(os.path.join(run, n))]
    k = 0
    for f, lab in srcs[:3]:
        try:
            g = gpd.read_file(f)
            if g.crs is None:
                g = g.set_crs(crs)
            g = g.to_crs(crs)
            if area is not None:
                g = g[g.intersects(area)].copy(); g["geometry"] = g.geometry.intersection(area)
            g = g[~g.geometry.is_empty]
            if g.empty:
                continue
            g["geometry"] = g.geometry.simplify(8)
            uc = next((c for c in UNIT_COLS if c in g.columns), None); cc = next((c for c in CODE_COLS if c in g.columns), None)
            h = gpd.GeoDataFrame({"unit": g[uc].astype(str) if uc else "unit", "code": g[cc].astype(str) if cc else "",
                                  "source": lab, "color": g["color"].astype(str) if "color" in g else "",
                                  "age": g["age"].astype(str) if "age" in g else ""}, geometry=g.geometry, crs=crs).to_crs(4326)
            k += 1
            out[f"Geology_{k}.geojson"] = h.to_json(drop_id=True)
        except Exception as ex:
            print(f"geology for the phone skipped ({os.path.basename(f)}): {ex}")
    md = os.path.join(run, "exports", "phone_maps")
    for j in sorted(glob.glob(os.path.join(md, "*.json"))):
        try:
            m = json.load(open(j, encoding="utf-8")); img = os.path.join(md, m["image"])
            out[f"Map_{os.path.basename(j)}"] = json.dumps(m)
            out[f"Map_{m['image']}"] = open(img, "rb").read()
        except Exception as ex:
            print(f"map image skipped ({os.path.basename(j)}): {ex}")
    return out


def layers(run, crs):
    """extra files for the phone: {name: text}"""
    import geopandas as gpd
    out = {}
    R = os.path.join(run, "results")
    try:
        cfg = json.load(open(os.path.join(run, "run_config.json")))
        P = np.array(cfg["pts"], float)
        from shapely.geometry import box
        area = box(P[:, 0].min() - 2500, P[:, 1].min() - 2500, P[:, 0].max() + 2500, P[:, 1].max() + 2500)
    except Exception:
        area = None
    p = os.path.join(R, "Structure_network.geojson")
    if os.path.exists(p):
        n = gpd.read_file(p).to_crs(crs)
        if area is not None:
            n = n[n.intersects(area)]
        n = n.assign(trough=(n.get("mag_contrast_sd", pd.Series(np.nan, index=n.index)) <= -0.5))[["source", "trough", "geometry"]]
        out["Structures.geojson"] = n.to_crs(4326).to_json(drop_id=True)
    p = os.path.join(R, "Structural_traps.geojson")
    if os.path.exists(p):
        t = gpd.read_file(p).to_crs(crs)
        if area is not None:
            t = t[t.within(area)]
        w = t.to_crs(4326)
        out["Structural_traps.csv"] = pd.DataFrame({"type": t["type"], "status": t["status"], "lat": w.geometry.y.round(7),
                                                    "lon": w.geometry.x.round(7)}).to_csv(index=False)
    p = os.path.join(R, "Lidar_old_workings.geojson")
    if os.path.exists(p):
        g = gpd.read_file(p)
        w = g.to_crs(4326)
        out["Old_workings.csv"] = pd.DataFrame({"type": g["type"], "length_m": g.get("length_m"), "lat": w.geometry.y.round(7),
                                                "lon": w.geometry.x.round(7)}).to_csv(index=False)
    return out


def survey(run):
    """the magnetic survey plan (lines and walking stations) for the phone: Survey_plan.json"""
    R = os.path.join(run, "results"); out = {}
    for mode in ("ground", "drone"):
        lp = os.path.join(R, f"Survey_plan_{mode}.csv")
        if not os.path.exists(lp):
            continue
        L = pd.read_csv(lp); js = {}
        try:
            js = json.load(open(os.path.join(R, f"Survey_plan_{mode}.json"), encoding="utf-8"))
        except Exception:
            pass
        m = {"spacing": js.get("line_spacing_m"), "bt": js.get("line_azimuth_true_deg"), "bm": js.get("line_azimuth_magnetic_deg"),
             "trend": js.get("structural_trend_deg"), "decl": js.get("declination_deg"), "trend_src": js.get("trend_source", ""), "height": js.get("flight_height_m") or js.get("height_m"),
             "made": dt.datetime.fromtimestamp(os.path.getmtime(lp)).isoformat(timespec="minutes"),
             "lines": [{"id": r.line, "kind": r.kind, "a": [round(r.start_lat, 7), round(r.start_lon, 7)], "b": [round(r.end_lat, 7), round(r.end_lon, 7)],
                        "len": float(r.length_m), "bt": float(r.bearing_true), "bm": float(r.bearing_magnetic),
                        **({"sortie": int(r.sortie)} if "sortie" in L.columns and pd.notna(r.sortie) else {})} for r in L.itertuples()]}
        sp = os.path.join(R, f"Survey_plan_{mode}_stations.csv")
        if os.path.exists(sp):
            st = {}
            for r in pd.read_csv(sp).itertuples():
                st.setdefault(r.line, []).append([r.station, round(r.lat, 7), round(r.lon, 7)])
            m["stations"] = st
        out[mode] = m
    return {"Survey_plan.json": json.dumps(out)} if out else {}


def refresh(run, crs, t=None):
    """rewrite exports/Phone_package.zip with the latest targets table and layers (if the package exists)"""
    pz = os.path.join(run, "exports", "Phone_package.zip")
    if not os.path.exists(pz):
        return False
    if t is None:
        tp = os.path.join(run, "results", "Targets_prioritised.csv")
        if not os.path.exists(tp):
            return False
        t = pd.read_csv(tp)
    with zipfile.ZipFile(pz) as z:
        files = {n: z.read(n) for n in z.namelist()}
    if "Targets_for_phone.csv" in files:
        old = pd.read_csv(io.BytesIO(files["Targets_for_phone.csv"]))
        new = t[["target_id"] + [c for c in PHONE_COLS if c in t.columns]]
        old = old[[c for c in old.columns if c not in PHONE_COLS]]
        m = old.merge(new, on="target_id", how="left")
        files["Targets_for_phone.csv"] = m.to_csv(index=False).encode("utf-8")
    for k, v in layers(run, crs).items():
        files[k] = v if isinstance(v, bytes) else v.encode("utf-8")
    for k, v in geology(run, crs).items():
        files[k] = v if isinstance(v, bytes) else v.encode("utf-8")
    for k, v in survey(run).items():           # geophysics lines and stations, for walking or checking a survey
        files[k] = v.encode("utf-8")
    try:                                       # what all phones have learned about minerals
        import mineral_library as ML
        lib = ML.shared()
        if lib["examples"]:
            files["Mineral_library.json"] = json.dumps(lib).encode("utf-8")
    except Exception as ex:
        print(f"Mineral library not added: {ex}")
    tmp = pz + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for n, b in files.items():
            z.writestr(n, b)
    os.replace(tmp, pz)
    try:                                       # send it to the phones when phone sync is set up
        import phone_sync as PS
        if PS.configured():
            PS.push(run, quiet=True)
    except Exception as ex:
        print(f"Phone sync skipped: {ex}")
    return True
