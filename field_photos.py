"""Field photos and field checks next to what Tapeza predicted.

Reads a run's field data (from the phone app): field/Photos.csv (position, facing direction, target, time of every
photo), field/photos/*.jpg, field/Target_checks.csv and field/Samples.csv. Used by
  * client_view.py – photo markers on the client map and photos in each target's panel;
  * checks.py – "Field photos" pages in the Data checks report: for each visited target, the prediction on the left
    (priority, confidence, evidence, next check) and what was found with up to four photos on the right.
Tapeza.exe --task prioritise --photos <run>   writes reports/Field_photos.pdf on its own.
"""
import base64, glob, io, json, os, sys

PRI_COL = {1: "#D7263D", 2: "#F28C28", 3: "#E8C21E"}


def _read(p):
    import pandas as pd
    try:
        return pd.read_csv(p, dtype=str, keep_default_na=False, encoding="utf-8-sig") if os.path.exists(p) else None
    except Exception:
        return None


def collect(run):
    """every field photo of the run, newest last"""
    ph_dir = os.path.join(run, "field", "photos")
    out, seen = [], set()
    P = _read(os.path.join(run, "field", "Photos.csv"))
    if P is not None:
        for _, r in P.iterrows():
            f = os.path.join(ph_dir, os.path.basename(r.get("file", "")))
            if os.path.exists(f) and f not in seen:
                seen.add(f)
                out.append(dict(path=f, target=r.get("target", ""), kind=r.get("kind", ""), status=r.get("status", ""),
                                lat=_f(r.get("latitude")), lon=_f(r.get("longitude")), x=_f(r.get("easting")), y=_f(r.get("northing")),
                                heading=_f(r.get("facing_deg")), taken=r.get("taken", ""), notes=r.get("notes", ""), record=r.get("record", "")))
    for name, kind, tcol in (("Target_checks.csv", "Target check", "target_id"), ("Samples.csv", "Sample", "target_id")):
        T = _read(os.path.join(run, "field", name))
        if T is None or "photos" not in T:
            continue
        for _, r in T.iterrows():
            for ph in str(r.get("photos", "")).split(";"):
                f = os.path.join(ph_dir, os.path.basename(ph.strip()))
                if ph.strip() and os.path.exists(f) and f not in seen:
                    seen.add(f)
                    out.append(dict(path=f, target=r.get(tcol, ""), kind=kind, status=r.get("status", ""),
                                    lat=_f(r.get("latitude")), lon=_f(r.get("longitude")), x=_f(r.get("easting")), y=_f(r.get("northing")),
                                    heading=None, taken=r.get("date", ""), notes=r.get("notes", r.get("description", "")),
                                    record=r.get("sample_id", r.get("id", ""))))
    if os.path.isdir(ph_dir):                       # photos with no record row still show (no position)
        for f in sorted(glob.glob(os.path.join(ph_dir, "*.jpg"))):
            if f not in seen:
                out.append(dict(path=f, target="", kind="Photo", status="", lat=None, lon=None, x=None, y=None, heading=None,
                                taken="", notes="", record=""))
    out.sort(key=lambda d: d.get("taken") or "")
    return out


def _f(v):
    try:
        x = float(v)
        return x if x == x else None
    except Exception:
        return None


def field_checks(run):
    """latest field check per target: {target: {status, rock, alteration, notes, date}}"""
    T = _read(os.path.join(run, "field", "Target_checks.csv"))
    out = {}
    if T is not None and "target_id" in T:
        for _, r in T.sort_values("date" if "date" in T else T.columns[0]).iterrows():
            if r.get("target_id"):
                out[r["target_id"]] = {k: r.get(k, "") for k in ("status", "rock", "alteration", "quartz_vein_pct", "sulphide_pct", "minerals", "notes", "date")}
    S = _read(os.path.join(run, "edits", "Target_field_status.csv"))
    if S is not None and "target_id" in S:
        for _, r in S.iterrows():
            out.setdefault(r["target_id"], {}).setdefault("status", r.get("status", ""))
    return out


def thumb_b64(path, size=760, q=66):
    from PIL import Image
    im = Image.open(path); im.thumbnail((size, size))
    b = io.BytesIO(); im.convert("RGB").save(b, "JPEG", quality=q)
    return base64.b64encode(b.getvalue()).decode()


def caption(p):
    bits = [p.get("target") or "", p.get("kind") or "", p.get("status") or ""]
    if p.get("heading") is not None:
        bits.append(f"facing {p['heading']:.0f}°")
    if p.get("taken"):
        bits.append(str(p["taken"])[:16].replace("T", " "))
    return " · ".join(b for b in bits if b)


# ------------------------------------------------------------------ report pages
def report_pages(pdf, run, plt, max_targets=24):
    """add 'Field photos' pages to an open PdfPages; returns a one-line summary or None"""
    import pandas as pd, textwrap
    from PIL import Image
    photos = collect(run)
    chk = field_checks(run)
    if not photos and not chk:
        return None
    tp = os.path.join(run, "results", "Targets_prioritised.csv")
    T = pd.read_csv(tp) if os.path.exists(tp) else pd.DataFrame(columns=["target_id"])
    byT = {}
    for p in photos:
        byT.setdefault(p.get("target") or "", []).append(p)
    tids = [t for t in T["target_id"].astype(str) if t in byT or t in chk]
    T = T.set_index(T["target_id"].astype(str))
    tids.sort(key=lambda t: (int(T.loc[t, "priority"]) if "priority" in T and pd.notna(T.loc[t, "priority"]) else 9, t))
    tids = tids[:max_targets]
    loose = byT.get("", [])
    per_page, i = 3, 0
    pages = [tids[k:k + per_page] for k in range(0, len(tids), per_page)] or [[]]
    for pg_i, group in enumerate(pages):
        fig = plt.figure(figsize=(8.27, 11.69))
        fig.text(0.08, 0.955, "Field photos and checks" + (" (continued)" if pg_i else ""), fontsize=15, weight="bold", color="#1F3864")
        if pg_i == 0:
            fig.text(0.08, 0.935, f"{len(photos)} photo(s) at {len([t for t in byT if t])} target(s); {len(chk)} target(s) checked in the field. "
                     "Left: what Tapeza predicted. Right: what was found.", fontsize=8.5, color="#555555")
        top = 0.90
        for t in group:
            h = 0.285
            r = T.loc[t] if t in T.index else {}
            pri = int(r["priority"]) if hasattr(r, "get") and pd.notna(r.get("priority", None)) else None
            fig.text(0.08, top, f"{t}", fontsize=12, weight="bold", color=PRI_COL.get(pri, "#1F3864"))
            fig.text(0.16, top, f"Priority {pri}" if pri else "", fontsize=9, color="#333333")
            pred = []
            for lab, col in (("Points", "points"), ("Confidence", "confidence"), ("Readiness", "drill_readiness"),
                             ("Deposit", "likely_deposit"), ("Evidence", "evidence_sources"), ("Next check", "best_next_check")):
                v = r.get(col, "") if hasattr(r, "get") else ""
                if pd.notna(v) and str(v).strip():
                    pred.append(f"{lab}: {v}")
            txt = "\n".join(textwrap.fill(x, 46) for x in pred)
            fig.text(0.08, top - 0.02, "Predicted", fontsize=8.5, weight="bold", color="#1F3864")
            fig.text(0.08, top - 0.035, txt, fontsize=7.4, va="top", color="#222222")
            c = chk.get(t, {})
            found = [x for x in [c.get("status"), c.get("rock"), c.get("alteration") and f"alteration: {c['alteration']}",
                                 c.get("quartz_vein_pct") and f"quartz veins {c['quartz_vein_pct']}%", c.get("sulphide_pct") and f"sulphides {c['sulphide_pct']}%",
                                 c.get("minerals") and f"minerals: {c['minerals']}", c.get("notes")] if x]
            fig.text(0.50, top - 0.02, "Found in the field", fontsize=8.5, weight="bold", color="#1F3864")
            ftxt = textwrap.fill("; ".join(found), 52) if found else "No field check recorded yet."
            fig.text(0.50, top - 0.035, ftxt, fontsize=7.4, va="top")
            off = 0.011 * (ftxt.count("\n") + 1)
            ps = byT.get(t, [])[-4:]
            for k, p in enumerate(ps[:2 if off > 0.02 else 4]):
                ax = fig.add_axes([0.50 + (k % 2) * 0.215, top - 0.155 - off + 0.011 - (k // 2) * 0.115, 0.205, 0.11])
                try:
                    im = Image.open(p["path"]); im.thumbnail((700, 700)); ax.imshow(im)
                except Exception:
                    pass
                ax.set_xticks([]); ax.set_yticks([])
                for s in ax.spines.values():
                    s.set_color("#D9DEE8")
            if not ps:
                fig.text(0.50, top - 0.10, "No photos.", fontsize=7.4, color="#888888")
            fig.add_artist(plt.Line2D([0.08, 0.92], [top - h + 0.012, top - h + 0.012], color="#D9DEE8", lw=0.6, transform=fig.transFigure))
            top -= h
        if pg_i == len(pages) - 1 and loose:
            fig.text(0.08, max(top, 0.08), f"{len(loose)} more photo(s) not linked to a target are in field\\photos.", fontsize=8, color="#555555")
        pdf.savefig(fig); plt.close(fig)
    return f"{len(photos)} field photo(s) at {len([t for t in byT if t])} target(s), {len(chk)} target(s) checked – see 'Field photos and checks'."


def main():
    a = sys.argv[1:]
    if not a:
        print(__doc__); return 1
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages
    os.makedirs(os.path.join(a[0], "reports"), exist_ok=True)
    out = os.path.join(a[0], "reports", "Field_photos.pdf")
    with PdfPages(out) as pdf:
        s = report_pages(pdf, a[0], plt)
    print(s or "No field photos or checks in this run."); print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
