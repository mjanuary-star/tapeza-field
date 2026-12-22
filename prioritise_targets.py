#!/usr/bin/env python3
"""
Prioritise and explain targets from Tapeza_GEE_targeting_v5.js.

Input : <deposit>_Targets_coordinates.csv (Earth Engine export)
Output: Targets_prioritised.csv  and  Targets_prioritised.md (report table + explanations)

Priority points (the model of the run sets which signals, settings and structures earn points –
see deposit_models.py; the gold weights are shown):
  Score rank      top third +3 · middle third +2 · bottom third +1
  Main signal     sericite / chlorite / carbonate / silica +2 · ferric gossan +1 · other 0
  Structure       proximity >= 0.6 +2 · >= 0.4 +1
  Host rock       mafic or mixed/contact +1
  Position        inside claim +2 · within 1 km +1
  Deposit fit     best-fit gold or gold_bif (clear) +1 · weak 0 · iron ore with gold_bif runner-up 0
                  · another model -1
  Machine learning (only if ml_prospectivity.py ran and its confidence is moderate or good):
                  ML percentile >= 95 +2 · >= 90 +1; below 50 is noted as "ML disagrees"
  BIF setting     BIF x structure >= 0.6 +2 · >= 0.4 +1 (banded iron formation cut by a shear or fold)
  Optional ground data (--geochem, --mag):
  Primary element (e.g. Au) within --radius   top 10% of samples +2 · top 25% +1
  Pathfinder (As, Sb, W, Bi, Te)               top 10% +1
  Magnetics (top 10 % of the search area)      strong gradient +1; lineament on a linear magnetic low +1,
                                               on a linear high (probable dyke) −1; strong analytic signal
                                               over BIF/ultramafic-hosted models +1
  Known past producer (--known)                within 1 km +1 (brownfield); within 3 km noted
  Regional geology (USGS Africa 1:5M, built in) on Karoo or Kalahari cover more than 5 km from basement −1
  Geological map (--geomap, e.g. BGS/ZGS      mapped host unit for the model +1; within 250 m of a mapped fault +1;
  digital 1:100k or 1:1M GeoPackage)           on a mapped dolerite dyke −1; granite away from greenstone −1 (gold);
                                               within 3 km of the granite–greenstone contact +1 (pegmatites)
  Priority 1 >= 8 · Priority 2 = 5-7 · Priority 3 <= 4
Usage: python3 prioritise_targets.py <csv> <out_dir> [--sample]
"""
import sys, os, argparse, math
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ALTERATION = {"Sericite_AlOH": "sericite (Al–OH) alteration", "Chlorite_MgOH": "chlorite–carbonate (Mg–OH) alteration",
              "Carbonate": "carbonate alteration", "Silica_TIR": "silicification (thermal quartz index)"}
NAMES = dict(ALTERATION, Ferric_gossan="ferric iron (possible gossan)", Ferrous="ferrous iron",
             Structure="proximity to a lineament")
import deposit_models as DM
DEPOSITS = {k: (m["title"], m["ore"], m["gangue"], m["pathfinders"]) for k, m in DM.MODELS.items()}


RUN_DEPOSIT = ["gold"]          # set from --deposit
HAS_P1 = [True]
THRESH = [8, 5]        # points for Priority 1 / 2; raised when most targets would be Priority 1


def likely_deposit(r, sig, bifx, lith, known_note):
    """Likely deposit type, why it was chosen, and its associated minerals."""
    bf = str(r.get("best_fit_model", "gold")); ru = str(r.get("runner_up_model", ""))
    conf = str(r.get("best_fit_confidence", "")); margin = f(r.get("best_fit_margin"), 0)
    pick = bf
    run = RUN_DEPOSIT[0]
    if DM.is_gold(run) and bf == "iron_ore" and (ru in ("gold", "gold_bif") or (bifx is not None and bifx >= 0.4)):
        pick = "gold_bif"            # iron formation crossed by structure: test for gold before calling it iron ore
    if run == "chrome_pgm":
        pick = "chrome_pgm"                # chrome tribute/exploration: always assessed as chromite
    elif DM.is_gold(run) and pick not in ("gold", "gold_bif"):
        # A gold exploration run: the satellite style hint cannot override the commodity being explored for.
        pick = "gold_bif" if (bifx is not None and bifx >= 0.4) else "gold"
    elif run in DM.MODELS and pick not in DM.family(run):
        pick = run                         # the commodity being explored for decides; the best fit is a style hint
    name, ore, gangue, pf = DEPOSITS.get(pick, DEPOSITS.get(run, DEPOSITS["gold"]))
    zf = f(r.get(f"fitz_{bf}"), float("nan"))
    why = [f"surface signature stands out most under the {bf.replace('_', ' ')} model "
           f"(+{zf:.1f} SD above the search-area background; {margin:.2f} SD ahead of {ru.replace('_', ' ')}, {conf})"
           if np.isfinite(zf) else f"best-fit model {bf.replace('_', ' ')} ({conf})"]
    if pick != bf and pick == "gold_bif" and bf == "iron_ore":
        why.append("iron formation cut by a lineament, so it is treated as a BIF-hosted gold target before iron ore")
    elif pick != bf:
        nm0 = name.split(' (')[0]
        nm0 = nm0[0].lower() + nm0[1:] if len(nm0) > 1 and nm0[1].islower() else nm0
        why.append(f"assessed as {nm0} because this is a {DM.label(run)} exploration run; "
                   f"the {bf.replace('_', ' ')} hint is a surface-mineralogy style indication only and is not diagnostic")
    why.append(f"strongest surface signal: {NAMES.get(sig, sig)}")
    why.append(f"rock setting: {lith}")
    if f(r.get("Structure"), 0) >= 0.4:
        why.append(DM.get(pick)["structure"][3])
    if bifx is not None and bifx >= 0.4 and DM.get(pick)["bif"]:
        why.append("iron formation crossed by structure")
    if known_note:
        why.append(known_note)
    try:
        import zim_geology as ZG
        la_, lo_ = f(r.get("Latitude"), None), f(r.get("Longitude"), None)
        if la_ is not None and lo_ is not None:
            cn = ZG.commodity_notes(la_, lo_, pick)
            ds = ZG.find(la_, lo_)
            if cn:
                why.append(f"district: {cn[0][0]}, where this deposit type is known (report Section 6)")
            elif ds:
                why.append(f"district: {ds[0]['name']}")
    except Exception:
        pass
    tr, tn = str(r.get("lineament_trend") or ""), str(r.get("trend_note") or "")
    if tr and tr != "mixed" and tr != "nan":
        import zim_geology as ZG
        if tr.split()[0] in ZG.YOUNG_DYKE_TRENDS and DM.get(pick)["structure"][0] > 0:
            why.append(f"local lineament trend {tr}: {tn} – check on the ground that it is a mineralised shear and not a "
                       "barren younger dyke (dykes form ridges or magnetic highs; shears form lows and alteration)")
        else:
            why.append(f"local lineament trend {tr}: {tn}")
    an = DM.get(pick).get("analogues")
    if an:
        why.append(f"Zimbabwean analogues: {an}")
    if conf != "clear" and ru in DEPOSITS:
        why.append(f"alternative to keep open: {DEPOSITS[ru][0]}")
    return name, "; ".join(why), f"Ore: {ore}. Gangue/alteration: {gangue}.", pf


LOOK_FOR = {   # what the ground check must confirm, by dominant spectral signal
    "Sericite_AlOH": "bleached quartz–sericite(–pyrite) schist, limonite boxwork after pyrite, quartz veinlets",
    "Chlorite_MgOH": "chlorite–carbonate schist, ankerite, fuchsite (green mica) and quartz–carbonate veins",
    "Carbonate": "ankerite / ferroan carbonate alteration (powder reacts weakly to dilute HCl) rather than calcrete (fizzes strongly)",
    "Ferric_gossan": "a true gossan (cellular boxwork, jarosite, goethite after sulphides) rather than ferricrete or laterite",
    "Ferrous": "fresh mafic rock with disseminated sulphide or magnetite; check for shearing",
    "Silica_TIR": "quartz veins, quartz reefs or silicified shear zones rather than loose quartz sand",
    "Structure": "a real shear or fault (foliation, mylonite, veining, old workings) rather than a road, fence or drainage line",
    "BIF_proxy": "banded iron formation with chert, sulphide replacement or cross-cutting quartz veins",
    "BIF_x_structure": "banded iron formation cut by a shear, with sulphide replacement or quartz veining at the intersection",
}
FALSE_POS = {"Ferric_gossan": "ferricrete, laterite, red soil or termite mounds",
             "Ferrous": "unaltered mafic rock",
             "Structure": "a road, fence line or drainage line mapped as a lineament",
             "Sericite_AlOH": "weathering clays in the soil profile",
             "Chlorite_MgOH": "unaltered mafic rock or vegetation residue",
             "Carbonate": "calcrete",
             "Silica_TIR": "quartz-rich soil or granite sand"}


def ordn(v):
    n = int(round(v))
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def f(x, d=0.0):
    try:
        return float(x)
    except (TypeError, ValueError):
        return d


def assess(r, n, i, ground=None):
    pts, why = 0, []
    third = (i + 1) / n
    s = f(r.get("mean_score"))
    lab = "score"
    if COMBINED[0] and np.isfinite(f(r.get("score_combined"), np.nan)):
        s = f(r.get("score_combined")); lab = "combined score (satellite + magnetics)"
    if third <= 1 / 3:
        pts += 3; why.append(f"{lab} {s:.2f}, in the top third of targets")
    elif third <= 2 / 3:
        pts += 2; why.append(f"{lab} {s:.2f}, middle third")
    else:
        pts += 1; why.append(f"{lab} {s:.2f}, lower third")
    me = f(r.get("mag_evidence"), np.nan)
    if COMBINED[0] and np.isfinite(me):
        if str(r.get("target_tier", "")) == "magnetic-led":
            why.append(f"picked by the magnetics: {r.get('main_signal')} (magnetic evidence {me:.2f}; no satellite "
                       "target within 60 m)")
        elif me >= 0.75:
            why.append(f"magnetic evidence strong ({me:.2f}, top quarter of the claim): raised in the ranking")
        elif me <= 0.25:
            why.append(f"magnetic evidence weak ({me:.2f}, bottom quarter of the claim): lowered in the ranking")
    elif COMBINED[0]:
        why.append("no magnetic coverage at this target: satellite score only")
    sig = str(r.get("main_signal", ""))
    run = RUN_DEPOSIT[0]
    M = DM.get(run)
    chrome = run in ("chrome_pgm", "nickel")
    if sig.startswith(("magnetic", "strong magnetic")) and sig not in M["signals"]:
        structural_ = M["structure"][0] > 0
        sp, sw = ((2, f"{sig} – the setting of shear-hosted, structurally controlled mineralisation")
                  if structural_ and ("contact" in sig or "low" in sig) else
                  (2, f"{sig} – a magnetic host unit") if sig.startswith("strong") and (M.get("bif") or run in (
                      "chrome_pgm", "nickel", "iron_ore", "kimberlite")) else (1, sig))
    else:
        sp, sw = M["signals"].get(sig, (0, f"{NAMES.get(sig, sig)}, not a typical {M['label']} signature"))
    pts += sp; why.append(f"dominated by {sw}")
    st = f(r.get("Structure"))
    s_on, s_near, s_away, w_on, w_away = M["structure"]
    if st >= 0.6:
        pts += s_on; why.append("on or next to a mapped lineament" if s_on > 0 else w_on)
    elif st >= 0.4:
        pts += s_near
        why.append("within a few hundred metres of a lineament" +
                   (f" ({w_on.split(' – ', 1)[1]})" if s_near < 0 and " – " in w_on else ""))
    else:
        pts += s_away
        if s_away:
            why.append(w_away)
    lith = str(r.get("lithology_proxy", ""))
    hp, hw = M["hosts"].get(lith, (0, f"{lith} setting"))
    pts += hp; why.append(f"rock setting: {hw}")
    inside = str(r.get("in_claim", "")).lower() in ("true", "1", "yes")
    dist = f(r.get("dist_to_claim_m"), 1e9)
    if inside:
        pts += 2; why.append("inside the claim")
    elif dist <= 1000:
        pts += 1; why.append(f"{dist:,.0f} m outside the claim")
    else:
        why.append(f"{dist:,.0f} m from the claim (ground status to check)")
    bifx = f(r.get("BIF_x_structure"), None) if "BIF_x_structure" in r else None
    if chrome:
        bifx = None
    if M["bif"] and bifx is not None and bifx >= 0.6:
        pts += 2; why.append("banded iron formation cut by a lineament (setting for " +
                             ("BIF-hosted gold)" if DM.is_gold(run) else "enriched iron ore)"))
    elif M["bif"] and bifx is not None and bifx >= 0.4:
        pts += 1; why.append("iron formation near a lineament (possible " +
                             ("BIF-hosted gold setting)" if DM.is_gold(run) else "enrichment setting)"))
    mlp = f(r.get("ml_percentile"), None) if "ml_percentile" in r else None
    mlc = str(r.get("ml_confidence", ""))
    if mlp is not None and np.isfinite(mlp):
        if mlc in ("moderate", "good"):
            if mlp >= 95:
                pts += 2; why.append(f"machine-learning model trained on known deposits rates it top 5% ({ordn(mlp)} percentile)")
            elif mlp >= 90:
                pts += 1; why.append(f"machine-learning model rates it top 10% ({ordn(mlp)} percentile)")
            elif mlp < 50:
                why.append(f"machine-learning model disagrees ({ordn(mlp)} percentile): treat with caution")
        else:
            why.append(f"machine-learning percentile {ordn(mlp)} (low-confidence model, no points)")
    bf, conf = str(r.get("best_fit_model", "")), str(r.get("best_fit_confidence", ""))
    ru = str(r.get("runner_up_model", ""))
    fam = DM.family(run) if run in DM.MODELS else [run]
    gname = {k: ("orogenic gold" if k == "gold" else "ultramafic nickel" if (k == "nickel" and run == "chrome_pgm")
                 else "chromite" if k == "chrome_pgm" else DM.label(k)) for k in fam}
    if bf in gname and conf == "clear":
        pts += 1; why.append(f"best fit to the {gname[bf]} model (clear)")
    elif bf in gname:
        why.append(f"best fit to the {gname[bf]} model ({conf})")
    elif bf == "iron_ore" and ru in gname and DM.is_gold(run):
        why.append(f"fits iron ore, with {gname[ru]} next: iron formation, check it for BIF-hosted gold")
    else:
        if conf == "clear" and not DM.is_gold(run):
            pts -= 1
        why.append(f"surface signature resembles {bf.replace('_', ' ')} ({conf}; style hint only)")
    if GEOMAP[0] is not None:                     # supplied digital geological map
        try:
            import geomap as GMd
            info = GMd.at_point(GEOMAP[0], f(r.get("X_UTM35S")), f(r.get("Y_UTM35S")))
            gp_, gw_ = GMd.score(run, info, structural=M["structure"][0] > 0)
            pts += gp_; why += gw_
        except Exception as ex:
            why.append(f"geological map not used here ({ex})")
    try:                                          # regional age geology: basement or younger cover?
        import africa_geology as AG
        ai = AG.at(f(r.get("X_UTM35S")), f(r.get("Y_UTM35S")), CRS_RUN[0])
        ap_, aw_ = AG.score(run, ai)
        pts += ap_; why += aw_
    except Exception:
        pass
    gpts, gwhy = GEO_PTS.get(r.get("target_id"), (0, []))     # geological context (2.9.8e research update)
    pts += gpts; why += gwhy
    geo = "none"                                  # geochemistry status at this target
    if ground:
        gp, gw = ground_points(r, ground)
        pts += gp; why += gw
        txt = " ".join(gw)
        if "no geochemical samples" in txt:
            geo = "no_samples"
        elif "of samples)" in txt:
            geo = "anomalous"
        elif "none anomalous" in txt:
            geo = "not_anomalous"
    pr = 1 if pts >= THRESH[0] else 2 if pts >= THRESH[1] else 3
    fp = FALSE_POS.get(sig, M["false_pos"])
    if run == "dimension_stone":
        fp = M["false_pos"]
    elif DM.is_gold(run) and (bf == "iron_ore" or (bifx is not None and bifx >= 0.4)):
        fp = "barren iron formation (BIF ridge with no sulphide or alteration)"
    kn = next((w for w in why if "past producer" in w or "recorded mine" in w), "")
    dep, dwhy, mins, pf = likely_deposit(r, sig, bifx, lith, kn)
    step, action = next_actions(r, pr, sig, bifx, geo, fp, dep, pf)
    text = (f"{r['target_id']} is Priority {pr} ({pts} points): " + "; ".join(why) +
            f". Likely deposit: {dep}. Most likely false positive: {fp}. Next action: {step}")
    return pts, pr, text, fp, action, step, dep, dwhy, mins, pf


GEO_PTS = {}                # target_id -> (points, reasons) from geo_context.py


def geology_points(t, run_dir, crs):
    """Points from geological context for greenstone gold (research: Mhlanga 2002 Bubi belt – structure (fold axes,
    shears) and the granite–greenstone contact were significant predictors; Muavhi & Mavhungu 2020 Giyani – structures
    in granite/gneiss largely barren; Zoheir 2019, Siziba 2025 – gold where lineaments are dense and intersect).
    +1 greenstone within 1 km of the granite contact, +1 two or more lineament crossings within 250 m (not in granite),
    -1 target hosted in granite or gneiss."""
    GEO_PTS.clear()
    if not DM.is_gold(RUN_DEPOSIT[0]):
        return
    import geo_context as GC
    import rasterio
    from rasterio.transform import rowcol
    p = os.path.join(run_dir, "Geology_context_30m.tif")
    GC.run(run_dir, crs)
    if not os.path.exists(p):
        return
    with rasterio.open(p) as s:
        A = {d: s.read(i + 1) for i, d in enumerate(s.descriptions)}; T = s.transform
    for _, r in t.iterrows():
        rr, cc = rowcol(T, f(r.get("X_UTM35S")), f(r.get("Y_UTM35S")))
        if not (0 <= rr < s.height and 0 <= cc < s.width):
            continue
        val = lambda k: float(np.nanmax(A[k][max(rr - 1, 0):rr + 2, max(cc - 1, 0):cc + 2])) if k in A else np.nan
        g, gr, cd, li = val("greenstone"), val("granite_gneiss"), val("contact_dist_m"), val("lin_intersections_250m")
        pts, why = 0, []
        if g >= 0.5 and np.isfinite(cd) and cd <= 1000:
            pts += 1; why.append(f"greenstone {cd:.0f} m from the granite–greenstone contact")
        if gr >= 0.5 and g < 0.5:
            pts -= 1; why.append("hosted in granite/gneiss on the published map (structures there are often barren)")
        elif np.isfinite(li) and li >= 2:
            pts += 1; why.append(f"{li:.0f} lineament crossings within 250 m")
        if pts or why:
            GEO_PTS[r.get("target_id")] = (pts, why)


DRONE_MAG = [False]
COMBINED = [False]          # magnetics already in the target score (mag_score.py): no second gradient/host point


def next_actions(r, pr, sig, bifx, geo, fp, dep="", pf="As, Sb"):
    """Staged exploration plan for one target: (next step, full staged plan)."""
    x, y = f(r.get("X_UTM35S")), f(r.get("Y_UTM35S"))
    area = max(f(r.get("area_m2"), 900), 100)
    side = math.sqrt(area)
    run = RUN_DEPOSIT[0]
    M = DM.get(run)
    key = "BIF_x_structure" if (bifx is not None and bifx >= 0.4 and M["bif"]) else sig
    look = M.get("look_for", {}).get(key)
    if not look:
        look = (LOOK_FOR.get(key, "alteration, veining and shearing") if DM.is_gold(run) or key in ("Structure", "BIF_x_structure")
                else f"the host rock and minerals of the model ({M['ore']}), and what causes the {NAMES.get(sig, sig)} signal")
    gold = DM.is_gold(run)
    if run == "chrome_pgm":
        return _chrome_actions(x, y, area, side, pr, geo, fp)
    elems = pf.split(" (")[0]
    suite = f"Au fire assay plus {elems} by ICP or pXRF" if gold else M["assay"]
    small = area < 5000                                             # under 0.5 ha: infill the claim-wide grid instead
    ext = int(math.ceil((side + 50) / 25.0) * 25)                   # zone plus 25 m each side
    lines, per = ext // 25 + 1, ext // 10 + 1
    if run == "dimension_stone":
        s1 = (f"Ground check at X {x:,.0f}, Y {y:,.0f} (zone about {area:,.0f} m², {side:,.0f} m across): map 1:1 000, "
              f"look for {look}; measure joint sets and their spacing, note veins, xenoliths, colour changes and "
              f"weathering depth; collect fist-sized fresh samples for polished slabs. Rule out: {fp}.")
        s2 = ("Ground-penetrating radar or seismic refraction lines across the outcrop to estimate fracture spacing and "
              "overburden; 2–4 short NQ/HQ core holes to check colour and soundness at depth.")
        s3 = "Test pit or small test quarry to extract trial blocks; send blocks for polishing and ASTM physical tests."
        s4 = f"Proceed to a quarry plan only if {M['gate3']}."
    else:
        s1 = (f"Ground check at X {x:,.0f}, Y {y:,.0f} (zone about {area:,.0f} m², {side:,.0f} m across): map 1:1 000, "
              f"look for {look}; measure strike and dip of foliation, contacts and veins; note old pits and workings; take 5–10 rock "
              f"chips for {suite}. Rule out: {fp}.")
        if geo == "anomalous":
            s2 = "Geochemistry already anomalous here: skip new soils and go straight to trenching."
        elif geo == "not_anomalous":
            s2 = ("Existing samples are not anomalous: re-check the sample density and depth (transported cover?) and confirm "
                  "with rock chips before downgrading the target.")
        elif "of little use" in M["soil"] or M["soil"].startswith("mapping"):
            s2 = f"Soils: {M['soil']}. Map the target at 1:500 and pit or trench any mineralised unit found."
        else:
            soil = "Au + " + elems if gold else M["soil"]
            s2 = ((f"Soil sampling: the zone ({area:,.0f} m²) is covered by the claim-wide soil grid; add 2–3 infill lines "
                   f"12.5 m apart across it, samples every 5–10 m (about {max(10, int(3 * (side + 40) / 7.5))} samples), "
                   f"B-horizon, sieved to −180 µm, "
                   if small else
                   f"Soil sampling if the ground check confirms the model: {lines} lines 25 m apart across strike, "
                   f"samples every 10 m over {ext} m × {ext} m (about {lines * per} samples), B-horizon, sieved to −180 µm, ")
                  + f"{soil}. Where soils are thin or transported, sample termite mounds (they "
                  f"bring up material from depth). Cultivated fields are sampled too: dig below the plough layer (30–50 cm), "
                  f"ideally after harvest and with the landholder's consent.")
        if gold:
            s3 = ("Trench or pit across the soil/rock anomaly at right angles to strike, channel-sample every 1 m; "
                  + ("site the trench on the drone-magnetic contact or low that carries the structure (25 m lines already "
                     "flown), and add ground magnetics at 10 m only where the drone grid is too coarse to place it"
                     if DRONE_MAG[0] else "run ground magnetics at 10 m line spacing to trace the structure")
                  + (" and the iron formation" if key.startswith("BIF") else "")
                  + "; add IP (and optionally VLF-EM over conductive shears) if sulphides are seen.")
            s4 = ("Scout drilling (2–3 RC or diamond holes, about 60 m, inclined −60° beneath the best trench intercept) only "
                  "if trench channels return a mineable-looking grade, for example ≥1 g/t Au over ≥2 m.")
        else:
            s3 = ("Trench or pit across the anomaly at right angles to strike, channel-sample every 1 m; geophysics: "
                  f"{M['geophysics']}.")
            s4 = f"Scout drilling ({M['drill']}) only if {M['gate3']}."
    if pr == 1:
        plan = [s1, s2, s3, s4]
    elif pr == 2:
        plan = [s1 + (" Visit after the Priority 1 targets." if HAS_P1[0] else ""), s2,
                s3 + " Only if the soils or rock chips are anomalous."]
    else:
        plan = ["Desktop check on Google Earth and the hillshade for roads, dumps, tailings or ferricrete that explain the "
                "anomaly; visit only if higher-ranked targets confirm the deposit model or it lies on the same structure.",
                s1]
    step = plan[0] if geo != "anomalous" or pr == 3 else (s1.split(";")[0] + "; then trench (geochemistry already anomalous).")
    return step, " | ".join(f"Step {i + 1}: {t}" for i, t in enumerate(plan))


# ---------------------------------------------------------------- ground data (optional)
def prepare_ground(a):
    """Load geochemistry, magnetics and known producers; return None if none is given."""
    if not a.geochem and not a.mag and not a.known:
        return None
    import ground_data as gd
    known = None
    if a.known:
        try:
            parts = []
            for kp in a.known.split(";"):
                kg, _ = gd.load_geochem(kp, a.crs); parts.append(kg)
            known = pd.concat(parts, ignore_index=True) if len(parts) > 1 else parts[0]
            if a.known_commodity and "Commodity" in known:
                keep = known["Commodity"].astype(str).str.contains(a.known_commodity, case=False, regex=True, na=False)
                known = known[keep].reset_index(drop=True)
            prec = pd.to_numeric(known.get("location_precision_m", pd.Series(dtype=float)), errors="coerce").median()
            known.attrs["half_prec"] = float(prec / 2) if np.isfinite(prec) else 0.0
            print(f"Known deposits: {len(known)} records")
        except Exception as ex:
            print(f"Known deposits not read: {ex}")
    g, elems = gd.load_geochem(a.geochem, a.crs) if a.geochem else (None, [])
    mag = gd.load_mag(a.mag, a.crs, gd.run_bounds(os.path.dirname(os.path.abspath(a.csv)))) if a.mag else None
    DRONE_MAG[0] = bool(mag is not None and a.mag and os.path.basename(a.mag).startswith("Drone_mag"))
    pick = lambda pref: [e for e in elems if e.split("_")[0].lower() == pref.lower()]
    primary = pick(a.primary)
    paths = [e for p_ in a.pathfinders.split(",") for e in pick(p_.strip())]
    thr = {e: (float(np.nanpercentile(g[e], 75)), float(np.nanpercentile(g[e], 90))) for e in primary + paths} if g is not None else {}
    gthr = mag["thr"]["grad"] if mag is not None else None      # top 10 % of the search area, not the whole grid
    print(f"Ground data: {0 if g is None else len(g)} samples, primary {primary}, pathfinders {paths}, "
          f"magnetics {'yes' if mag is not None else 'no'}")
    return dict(g=g, primary=primary, paths=paths, thr=thr, mag=mag, gthr=gthr, radius=a.radius, gd=gd, known=known)


def ground_points(r, G):
    pts, why = 0, []
    x, y = f(r.get("X_UTM35S")), f(r.get("Y_UTM35S"))
    if G["g"] is not None and (G["primary"] or G["paths"]):
        from shapely.geometry import Point
        near = G["g"][G["g"].distance(Point(x, y)) <= G["radius"]]
        if len(near) == 0:
            why.append(f"no geochemical samples within {G['radius']:.0f} m")
        else:
            best = None
            for e in G["primary"]:
                mx = near[e].max()
                if np.isfinite(mx) and mx >= G["thr"][e][1]:
                    pts += 2; best = f"{e} up to {mx:g} (top 10% of samples)"; break
                if np.isfinite(mx) and mx >= G["thr"][e][0]:
                    pts += 1; best = f"{e} up to {mx:g} (top 25% of samples)"; break
            why.append(f"{best} within {G['radius']:.0f} m" if best else
                       f"{len(near)} samples within {G['radius']:.0f} m, none anomalous in {', '.join(G['primary']) or 'the primary element'}")
            for e in G["paths"]:
                mx = near[e].max()
                if np.isfinite(mx) and mx >= G["thr"][e][1]:
                    pts += 1; why.append(f"pathfinder {e} up to {mx:g} (top 10%)"); break
    if G.get("known") is not None and len(G["known"]):
        K = G["known"]
        d = np.hypot(K.geometry.x - x, K.geometry.y - y)
        pr = pd.to_numeric(K["location_precision_m"], errors="coerce") if "location_precision_m" in K else pd.Series(0, index=K.index)
        pr = pr.fillna(0).values
        precise = pr <= 1000                      # only well-located records earn points
        def describe(j):
            k = K.iloc[j]; bits = []
            for col, unit in (("Commodity", ""), ("Production_kg_Au", " kg Au"), ("Grade_gpt", " g/t"), ("Status", "")):
                if col in K and pd.notna(k.get(col)) and str(k.get(col)) != "":
                    v = k[col]; bits.append(f"{v:g}{unit}" if isinstance(v, (int, float, np.floating)) else f"{v}{unit}")
            loc = f"location ±{pr[j] / 2:.0f} m" if pr[j] else ""
            return f"{k.get('Name', 'recorded deposit')} ({', '.join(bits + ([loc] if loc else []))})"
        dv = d.values
        if precise.any():
            j = int(np.argmin(np.where(precise, dv, np.inf))); dm = dv[j]
            if dm <= 1000:
                pts += 1; why.append(f"within {dm:,.0f} m of past producer {describe(j)}: brownfield ground")
            elif dm <= 3000:
                why.append(f"{dm / 1000:.1f} km from past producer {describe(j)}")
        if (~precise).any():
            j = int(np.argmin(np.where(~precise, dv, np.inf))); dm = dv[j]
            if dm <= 5000:
                why.append(f"about {dm / 1000:.1f} km from recorded mine {describe(j)} (approximate location, no points)")
    if G["mag"] is not None:
        M_, gd_ = G["mag"], G["gd"]
        dep = RUN_DEPOSIT[0]
        Mo = DM.get(dep)
        gv = gd_.sample_grid(M_, x, y, "grad")
        av = gd_.sample_grid(M_, x, y, "asig")
        # 1  structure: dyke or shear? (needs the lineament strike measured at the target)
        tr = str(r.get("lineament_trend") or "")
        strike = np.nan
        if "(" in tr and "°" in tr:
            try:
                strike = float(tr.split("(")[1].split("°")[0])
            except ValueError:
                pass
        c = gd_.strike_contrast(M_, x, y, strike) if np.isfinite(strike) else np.nan
        structural = Mo["structure"][0] > 0
        hosts_mag = bool(Mo.get("bif")) or dep in ("chrome_pgm", "nickel", "iron_ore")
        import zim_geology as ZG
        young = tr.split(" ")[0] in ZG.YOUNG_DYKE_TRENDS
        dyke = False
        if np.isfinite(c) and c >= 0.8:
            if structural and (young or not hosts_mag):
                pts -= 1; dyke = True
                why.append(f"the lineament is a linear magnetic high (+{c:.1f} SD)" +
                           (" on a younger-dyke trend" if young else "") +
                           ": probably a dyke rather than a mineralised shear (−1)")
            elif young:
                dyke = True
                why.append(f"the lineament is a linear magnetic high (+{c:.1f} SD) on a younger-dyke trend: probably a "
                           "dyke, not the host unit")
            else:
                why.append(f"the lineament is a linear magnetic high (+{c:.1f} SD): a dyke, or a magnetic host unit "
                           "(BIF, ultramafic) – map which")
        elif np.isfinite(c) and c <= -0.8:
            if structural:
                pts += 1
                why.append(f"the lineament is a linear magnetic low ({c:.1f} SD): a fault or shear, possibly with "
                           "magnetite destroyed by alteration (+1)")
            else:
                why.append(f"the lineament is a linear magnetic low ({c:.1f} SD): a fault or shear")
        elif np.isfinite(gv) and gv >= G["gthr"]:
            if COMBINED[0]:
                why.append("on a strong magnetic gradient, top 10 % of the search area (possible contact or shear) – "
                           "already counted in the combined score")
            else:
                pts += 1; why.append("on a strong magnetic gradient, top 10 % of the search area (possible contact or shear) (+1)")
        elif np.isfinite(gv):
            why.append("not on a strong magnetic gradient")
        # 2  host rock: strong magnetic source under the target
        rv = gd_.sample_grid(M_, x, y, "resid")
        if hosts_mag and not dyke and np.isfinite(av) and av >= M_["thr"]["asig"] and np.isfinite(rv) and rv > 0:
            pts += 0 if COMBINED[0] else 1
            why.append("over a strong magnetic source (analytic signal, top 10 %): " +
                       ("iron formation, komatiite or serpentinite likely" if dep not in ("iron_ore",) else
                        "magnetite-rich iron formation likely") + (" – already counted in the combined score"
                                                                  if COMBINED[0] else " (+1)"))
    return pts, why


GEOMAP = [None]
CRS_RUN = ["EPSG:32735"]


def lineament_trends(t, run_dir, radius=450.0, min_pts=8):
    """Strike of the lineament pixels around each target (local principal axis), classed into the craton's
    regional trends (Ranganai et al., 2015). Returns (trend, note) per target; empty strings when unknown."""
    out = [("", "")] * len(t)
    p = os.path.join(run_dir, "Lineament_points.geojson")
    if not os.path.exists(p):
        return out
    try:
        import json
        import zim_geology as ZG
        P = np.array([ft["geometry"]["coordinates"][:2] for ft in json.load(open(p))["features"]
                      if ft.get("geometry") and ft["geometry"].get("type") == "Point"], float)
        if len(P) < min_pts:
            return out
        res = []
        for _, r in t.iterrows():
            x, y = f(r.get("X_UTM35S"), np.nan), f(r.get("Y_UTM35S"), np.nan)
            got = ("mixed", "") if np.isfinite(x) else ("", "")
            for rad in (200.0, 300.0, radius):          # nearest clear direction wins
                if not np.isfinite(x) or not np.isfinite(y):
                    break
                q = P[(P[:, 0] - x) ** 2 + (P[:, 1] - y) ** 2 <= rad ** 2]
                if len(q) < min_pts:
                    continue
                w, v = np.linalg.eigh(np.cov((q - q.mean(0)).T))
                if w[0] <= 0 or w[1] / w[0] < 3.0:
                    continue
                ax = v[:, 1]
                strike = (np.degrees(np.arctan2(ax[0], ax[1])) + 180.0) % 180.0
                name, note = ZG.trend_class(strike)
                got = (f"{name} ({strike:03.0f}°)", note)
                break
            res.append(got)
        return res
    except Exception:
        return out


def main():
    try:
        import wincred; wincred.patch_builtin()
    except Exception:
        pass
    extra = {"--nasa": "nasa_fetch", "--scorecard": "scorecard", "--blindtest": "blind_test", "--checks": "checks",
             "--deep": "deep_context", "--lidar": "lidar",
             "--mag3d": "mag3d", "--claim": "claim_import",
             "--viewer": "client_view", "--wizard": "wizard", "--basic": "basic_home", "--sync": "phone_sync", "--inbox": "field_inbox", "--macrostrat": "macrostrat",
             "--photos": "field_photos", "--phonemap": "phone_map", "--survey": "survey_plan", "--structural": "structural", "--minerals": "mineral_library", "--assistant": "assistant", "--messages": "messages"}
    if len(sys.argv) > 1 and sys.argv[1] in extra:      # Tapeza.exe --task prioritise --nasa|--scorecard|… <args>
        import importlib
        mod = importlib.import_module(extra[sys.argv[1]])
        sys.argv = [mod.__file__] + sys.argv[2:]
        if mod.__name__ == "scorecard":
            return mod.main(sys.argv[1] if len(sys.argv) > 1 else None)
        return mod.main()
    ap = argparse.ArgumentParser(); ap.add_argument("csv"); ap.add_argument("out_dir"); ap.add_argument("--sample", action="store_true")
    ap.add_argument("--geochem", help="CSV of soil/rock samples (see ground_data.py)")
    ap.add_argument("--mag", help="magnetic grid (GeoTIFF, GXF or ER Mapper); regional or ground")
    ap.add_argument("--primary", default="Au", help="main commodity element column prefix, e.g. Au, Li, Cu, Ni")
    ap.add_argument("--pathfinders", default="As,Sb,W,Bi,Te", help="pathfinder element prefixes")
    ap.add_argument("--radius", type=float, default=250, help="search radius around each target (m)")
    ap.add_argument("--crs", default="EPSG:32735")
    ap.add_argument("--known", help="CSV(s) of known deposits, separated by ';' (+1 within 1 km if located to <=1 km; noted otherwise)")
    ap.add_argument("--known-commodity", default=None, help="regular expression on the Commodity column, e.g. 'Gold|Au'")
    ap.add_argument("--geomap", default=None, help="digital geological map (GeoPackage, GeoJSON, zipped shapefile); "
                                                   "default: geology_map.* in the run folder")
    ap.add_argument("--deposit", default=None, help="deposit model of the run (gold, gold_bif, lithium …); default from the CSV name")
    a = ap.parse_args()
    CRS_RUN[0] = a.crs
    G = prepare_ground(a)
    try:
        import geomap as GMd
        gpath = a.geomap or GMd.find_in(os.path.dirname(os.path.abspath(a.csv)))
        if gpath:
            GEOMAP[0] = GMd.load(gpath, a.crs)
            if GEOMAP[0] is not None:
                n_f = 0 if GEOMAP[0]["faults"] is None else len(GEOMAP[0]["faults"])
                print(f"Geological map: {len(GEOMAP[0]['poly'])} polygons, {n_f} faults ({GEOMAP[0]['source']})")
    except Exception as ex:
        print(f"Geological map not read: {ex}")
    t = pd.read_csv(a.csv)
    COMBINED[0] = "score_combined" in t.columns and t["score_combined"].notna().any()
    t = t.sort_values("score_combined" if COMBINED[0] else "mean_score", ascending=False).reset_index(drop=True)
    if COMBINED[0]:
        print("Targets ranked on the combined score (satellite + magnetics)")
    dep_run = a.deposit or os.path.basename(a.csv).split("_Targets")[0]
    RUN_DEPOSIT[0] = dep_run if dep_run in DEPOSITS else "gold"
    t["lineament_trend"], t["trend_note"] = zip(*lineament_trends(t, os.path.dirname(os.path.abspath(a.csv))))
    try:
        geology_points(t, os.path.dirname(os.path.abspath(a.csv)), a.crs)
        if GEO_PTS:
            print(f"Geological context points for {len(GEO_PTS)} targets (contact, lineament crossings, granite host)")
    except Exception as ex:
        print(f"Geological context points not used: {ex}")
    pre = [assess(r, len(t), i, G) for i, r in t.iterrows()]          # first pass: does any Priority 1 exist?
    HAS_P1[0] = any(x[1] == 1 for x in pre)
    pts_all = sorted((x[0] for x in pre), reverse=True)
    n_p1 = sum(1 for x in pre if x[1] == 1)
    if len(pre) >= 8 and n_p1 > 0.4 * len(pre):
        # most targets reach Priority 1 (typical when all lie on the claim): make the priorities relative,
        # so Priority 1 is about the best quarter, Priority 2 the next third and Priority 3 the rest
        k1 = max(3, round(0.25 * len(pre))); k2 = max(k1 + 1, round(0.6 * len(pre)))
        THRESH[0] = max(THRESH[0], pts_all[k1 - 1]); THRESH[1] = max(THRESH[1], min(THRESH[0] - 1, pts_all[k2 - 1]))
        if pts_all[k1 - 1] == pts_all[0]:            # all tied at the top: keep the tie in Priority 1
            THRESH[1] = min(THRESH[1], THRESH[0] - 1)
        print(f"{n_p1} of {len(pre)} targets reached Priority 1 – priorities made relative: "
              f"P1 ≥ {THRESH[0]} points, P2 ≥ {THRESH[1]} points")
    res = [assess(r, len(t), i, G) for i, r in t.iterrows()]
    (t["points"], t["priority"], t["explanation"], t["likely_false_positive"], t["action"], t["next_step"],
     t["likely_deposit"], t["deposit_reason"], t["associated_minerals"], t["pathfinder_elements"]) = zip(*res)
    if "target_tier" in t:                      # second-order zones (claim's top 20–40 %): Priority 3, same visit
        so = t["target_tier"].astype(str) == "second-order"
        t.loc[so, "priority"] = 3
        t.loc[so, "explanation"] = [
            f"{r.target_id}: second-order zone – just below the claim's target cut (claim top 20–40 % or search-area "
            "top 15 %); check it on the same field visit as the primary targets. " + str(r.explanation).split(": ", 1)[-1]
            for _, r in t[so].iterrows()]
        if so.any():
            print(f"{int(so.sum())} second-order zone(s) set to Priority 3")
    t = t.sort_values(["priority", "points", "score_combined" if COMBINED[0] else "mean_score"],
                      ascending=[True, False, False]).reset_index(drop=True)
    t["field_order"] = range(1, len(t) + 1)
    t["field_rank"] = [chr(65 + i) if i < 26 else f"Z{i - 25}" for i in range(len(t))]   # A, B, C … in field order
    os.makedirs(a.out_dir, exist_ok=True)
    t.to_csv(os.path.join(a.out_dir, "Targets_prioritised.csv"), index=False)
    head = "**SAMPLE – SYNTHETIC DATA, NOT RESULTS**\n\n" if a.sample else ""
    md = [head + "| Order | Target | Priority | X (UTM 35S) | Y (UTM 35S) | Latitude | Longitude | Score | Main signal | Lithology | Best fit | In claim / distance |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for _, r in t.iterrows():
        inside = str(r.get("in_claim", "")).lower() in ("true", "1", "yes")
        md.append(f"| {r.field_order} | {r.target_id} | P{r.priority} | {f(r.X_UTM35S):,.1f} | {f(r.Y_UTM35S):,.1f} | "
                  f"{f(r.Latitude):.6f} | {f(r.Longitude):.6f} | {f(r.mean_score):.2f} | {NAMES.get(r.main_signal, r.main_signal)} | "
                  f"{r.lithology_proxy} | {str(r.best_fit_model).replace('_', ' ')} ({r.best_fit_confidence}) | "
                  f"{'inside' if inside else f'{f(r.dist_to_claim_m):,.0f} m'} |")
    md.append("")
    for _, r in t.iterrows():
        e = r.explanation.split(": ", 1)[1]; md.append(f"- **{r.target_id} – Priority {r.priority}.** {e[0].upper() + e[1:]}")
    md += ["", "## Next exploration actions (in field order)", ""]
    for _, r in t.iterrows():
        md.append(f"### {r.target_id} – Priority {r.priority}")
        md.append(f"**Likely deposit:** {r.likely_deposit}. **Why:** {r.deposit_reason}. "
                  f"**Associated minerals:** {r.associated_minerals} **Pathfinders:** {r.pathfinder_elements}.")
        md.append("")
        md += [f"{i + 1}. {st.split(': ', 1)[1]}" for i, st in enumerate(str(r.action).split(" | "))]
        md.append("")
    open(os.path.join(a.out_dir, "Targets_prioritised.md"), "w", encoding="utf-8").write("\n".join(md))
    print(t[["field_order", "target_id", "priority", "points", "mean_score"]].to_string(index=False))
    try:                                          # data checks: datum, hidden targets, deposit style, spacing, lab assays
        import checks as CK
        t = CK.run_all(os.path.dirname(os.path.abspath(a.csv)), a.crs, RUN_DEPOSIT[0], t)
        t.to_csv(os.path.join(a.out_dir, "Targets_prioritised.csv"), index=False)
    except Exception as ex:
        print(f"Data checks not run: {ex}")
    try:                                          # analogue search (known-mine fingerprint), information only
        import analogue as AN
        run_dir = os.path.dirname(os.path.abspath(a.csv))
        ar = AN.run(run_dir, a.crs, RUN_DEPOSIT[0])
        if ar and ar.get("targets"):
            m = {r["target_id"]: r for r in ar["targets"]}
            t["analogue_match_pct"] = [m.get(i, {}).get("analogue_match_pct") for i in t.target_id]
            t["closest_analogue"] = [m.get(i, {}).get("closest_analogue", "") for i in t.target_id]
            t.to_csv(os.path.join(a.out_dir, "Targets_prioritised.csv"), index=False)
    except Exception as ex:
        print(f"Analogue search not run: {ex}")



def _chrome_actions(x, y, area, side, pr, geo, fp):
    """Staged plan for a chromite target (podiform / komatiitic-sill-hosted or eluvial)."""
    s1 = (f"Ground check at X {x:,.0f}, Y {y:,.0f} (zone about {area:,.0f} m², {side:,.0f} m across): map 1:500–1:1 000; "
          "confirm ultramafic host (serpentinite, talc–carbonate rock, dunite/peridotite) and look for chromitite pods, "
          "lenses, bands or disseminations, old chrome pits and eluvial chromite (black, heavy, weakly magnetic grains in "
          "soil); measure the attitude of layering and contacts; take grab samples for XRF (Cr2O3, FeO/Fe2O3 for the "
          "Cr:Fe ratio, SiO2, MgO, Al2O3) and Pt+Pd fire assay if a Great Dyke affinity is suspected. "
          f"Rule out: {fp if 'chrom' in fp.lower() else 'magnetite-rich serpentinite or mafic rock without chromite'}.")
    s2 = ("Loam and pit sampling across the ultramafic body on a 10 m × 10 m to 20 m × 10 m grid; pan or heavy-liquid "
          "concentrates to count chromite grains, and pXRF/XRF Cr–Ni–Co on the fine fraction. Ground gravity (chromitite "
          "is about 4.0–4.5 g/cm³ against about 2.6–2.8 g/cm³ for serpentinite) and ground magnetics to outline dense pods "
          "and the ultramafic contacts. Cultivated fields are sampled below the plough layer with the landholder's consent.")
    if geo == "anomalous":
        s2 = "Geochemistry already anomalous here: go straight to pitting and trenching across the anomaly."
    s3 = ("Pits and trenches across the gravity/geochemical anomaly to expose chromitite; channel-sample through each "
          "chromitite body; measure thickness, attitude and continuity; bulk-density samples.")
    s4 = ("Shallow diamond drilling (2–4 holes beneath the best exposure) only if trenches expose chromitite with about "
          "38–40 % Cr2O3 or more and a Cr:Fe ratio of about 2.5 or more over a mineable width; confirm the grade "
          "specification with the offtaker (e.g. the tribute contract holder) before drilling. Eluvial chromite can be "
          "evaluated by pitting and bulk sampling instead.")
    if pr == 1:
        plan = [s1, s2, s3, s4]
    elif pr == 2:
        plan = [s1 + (" Visit after the Priority 1 targets." if HAS_P1[0] else ""), s2, s3 + " Only if loam or grab samples are anomalous."]
    else:
        plan = ["Desktop check on recent imagery for dumps, roads or old workings that explain the anomaly.", s1]
    return plan[0], " | ".join(f"Step {i + 1}: {t}" for i, t in enumerate(plan))


if __name__ == "__main__":
    main()

