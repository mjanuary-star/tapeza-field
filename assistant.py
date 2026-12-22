"""Tapeza Assistant - answers messages from the field teams, from Tapeza's own data only.

Rules it keeps:
  * Every answer comes from a file in a Tapeza run (targets, drill design, field checks, reports), from the
    Tapeza Field guide, or from an answer the administrator gave earlier - and it names that source.
  * Nothing general or unverified: if the data does not answer the question, it says so and leaves it for the administrator.
  * Requests (fuel, transport, money, approvals, new work) are never answered or promised - they are logged for the administrator.
  * It learns by re-reading the runs every time (new runs, imported field data) and from the administrator's own replies:
    a question the administrator answered before gets that answer again, quoted with its date.
Run once:  Tapeza.exe --task prioritise --assistant      (the start screen also runs it every few minutes)
"""
import csv, datetime as dt, glob, json, os, re, subprocess, sys

import phone_sync as PS
import messages as MS

ME = "assistant"
NAME = "Tapeza Assistant (automatic)"
STATE = os.path.join(PS.HOME, "messages", "assistant.json")
STOP = set("a an the is are was were be to of in on at for and or i we you it this that what which who how when where do does did "
           "can could should would will there their my our your me us please hi hello sir madam ok okay thanks thank any some "
           "about with from by have has had get got not no yes so if then than just also".split())

GUIDE = [  # the Tapeza Field guide - the same text the phone shows
    (("record", "recording", "form", "capture", "log"), "At a target, tap Record here: say what you found (status first), add photos, minerals seen and structural readings."),
    (("send", "upload", "sync", "laptop", "submit", "offline", "signal", "network"), "What you record goes to the administrator by itself whenever you have signal. Nothing is lost offline."),
    (("photo", "photos", "picture", "camera"), "Photos are added inside the record form (Record here › Photos); they travel with the record."),
    (("identify", "mineral", "minerals", "rock"), "In the record form, 'Identify a mineral' scores what you see (colour, hardness, streak, magnetism, acid, photo) against the mineral key."),
    (("strike", "dip", "stereonet", "structure", "structural", "measurement", "measurements"), "Structural readings go in the record form; Projects › Stereonet shows them and the mean plane."),
    (("layer", "layers", "geology", "map", "satellite"), "On the map, Layers adds geology maps, satellite images and your own maps."),
    (("walk", "navigate", "find", "arrow", "direction"), "Targets › tap a target: the arrow and distance guide you to it, without signal."),
    (("field", "new"), "No project for an area? Projects › start a field project, walk the ground and send it back; the administrator runs Tapeza on it."),
    (("reports", "report", "pdf"), "Reports the administrator sends open from the Reports button on the map; after the first download they open offline."),
]
REQUEST = re.compile(r"\b(fuel|diesel|petrol|transport|vehicle|car|money|cash|pay|payment|allowance|advance|approve|approval|permission|"
                     r"buy|purchase|order|equipment|leave|off\s+day|accommodation|food|airtime|data\s+bundle|salary|contract)\b", re.I)


# ------------------------------------------------------------------ state
def state():
    try:
        return json.load(open(STATE, encoding="utf-8"))
    except Exception:
        return {"answered": {}, "escalated": [], "log": []}


def save_state(s):
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    s["log"] = s.get("log", [])[-300:]
    json.dump(s, open(STATE, "w", encoding="utf-8"), indent=1)


def settings(c=None):
    c = c or PS.config()
    return {"on": False, "since": "", "team": True, "private": True, "background": False} | c.get("assistant", {})


# ------------------------------------------------------------------ what Tapeza knows about a run (read fresh every time)
def _rows(path):
    try:
        with open(path, encoding="utf-8-sig", newline="") as f:
            return list(csv.DictReader(f))
    except Exception:
        return []


def _first(run, *pats):
    for p in pats:
        h = sorted(glob.glob(os.path.join(run, p), recursive=True), key=os.path.getmtime)
        if h:
            return h[-1]
    return None


def _when(path):
    return dt.datetime.fromtimestamp(os.path.getmtime(path)).strftime("%d %b %Y") if path and os.path.exists(path) else ""


def _f(v, nd=0):
    try:
        x = float(v)
        return f"{x:.{nd}f}" if nd else f"{round(x):,}"
    except Exception:
        return str(v or "").strip()


def knowledge(run):
    K = {"run": run, "name": os.path.basename(os.path.normpath(run)), "files": {}}
    tp = _first(run, "results/Targets_prioritised.csv")
    K["targets"] = {r["target_id"].upper(): r for r in _rows(tp)} if tp else {}
    K["files"]["targets"] = tp
    for key, pats in [("collars", ["**/Drill_collars.csv"]), ("checks", ["field/Target_checks.csv"]),
                      ("status", ["edits/Target_field_status.csv"]), ("results", ["field_results.csv"]),
                      ("design_inputs", ["Design_inputs.csv", "results/Design_inputs.csv"]), ("samples", ["field/Samples.csv"])]:
        p = _first(run, *pats); K["files"][key] = p; K[key] = _rows(p) if p else []
    return K


def _tid(r):
    return str(r.get("target_id") or r.get("target") or "").strip().upper()


def _norm_tid(t):
    m = re.match(r"T\s*0*(\d+)$", t.strip().upper())
    return f"T{int(m.group(1)):02d}" if m else t.strip().upper()


def _lookup(K, tid):
    T = K["targets"]
    for cand in (tid, _norm_tid(tid), tid.replace("T0", "T")):
        if cand in T:
            return cand
    n = re.sub(r"\D", "", tid)
    return next((k for k in T if re.sub(r"\D", "", k).lstrip("0") == n.lstrip("0")), None)


def _src(K, *keys):
    out = []
    for k in keys:
        p = K["files"].get(k)
        if p:
            out.append(f"{os.path.relpath(p, K['run'])} ({_when(p)})")
    return f"Source: {K['name']} › " + "; ".join(out) if out else ""


def checked(K):
    """targets that have a field result: {tid: text}"""
    done = {}
    for r in K["status"]:
        if r.get("status") or r.get("result"):
            done[_tid(r)] = " ".join(x for x in (r.get("status"), r.get("result"), r.get("date")) if x)
    for r in K["results"]:
        if _tid(r):
            done[_tid(r)] = " ".join(str(r.get(k, "")) for k in ("result", "hit", "date") if r.get(k)) or "result recorded"
    for r in K["checks"]:
        if _tid(r):
            done[_tid(r)] = " ".join(x for x in (r.get("status"), r.get("date")) if x)
    return done


def target_card(K, tid, want):
    r = K["targets"][tid]; parts = [f"{tid} ({K['name']})"]; used = ["targets"]
    pr = r.get("priority"); fo = r.get("field_order")
    if want & {"all", "priority"}:
        parts.append(f"Priority {pr}" + (f", field order {fo}" if fo else "") + (f", rank {r.get('rank')}" if r.get("rank") else ""))
    if want & {"all", "where"}:
        xk = next((k for k in r if k.startswith("X_UTM")), None); yk = next((k for k in r if k.startswith("Y_UTM")), None)
        parts.append(f"Position {_f(r.get('Latitude'), 6)}, {_f(r.get('Longitude'), 6)}"
                     + (f" (UTM {xk[5:]}: {_f(r[xk])} E, {_f(r[yk])} N)" if xk and yk else ""))
    if want & {"all", "geology"}:
        g = [f"likely deposit: {r['likely_deposit']}" if r.get("likely_deposit") else "", f"host rock: {r['host_rock']}" if r.get("host_rock") else "",
             f"confidence: {r['confidence']}" if r.get("confidence") else "",
             f"magnetic source depth (Euler) about {_f(r['euler_depth_m'])} m" if r.get("euler_depth_m") else ""]
        g = [x for x in g if x]
        if g:
            parts.append("; ".join(g).capitalize())
        if want == {"geology"} and r.get("explanation"):
            parts.append(r["explanation"][:400])
    if want & {"all", "next"}:
        nx = r.get("best_next_check") or r.get("next_step") or r.get("action")
        if nx:
            parts.append(f"Next check: {nx}")
        if r.get("drill_readiness"):
            parts.append(f"Drill readiness: {r['drill_readiness']}")
    if want & {"all", "drill"}:
        holes = [h for h in K["collars"] if _tid(h) == tid]
        if holes:
            used.append("collars")
            for h in holes[:4]:
                parts.append(f"Hole {h.get('HOLEID', '?')}: collar {_f(h.get('EAST'))} E {_f(h.get('NORTH'))} N, azimuth {_f(h.get('AZIMUTH'))}°, "
                             f"dip {_f(h.get('DIP'))}°, length {_f(h.get('LENGTH'))} m" + (f" ({h['purpose']})" if h.get("purpose") else ""))
        elif "drill" in want:
            parts.append("No drill design in this run for this target yet.")
        di = [d for d in K["design_inputs"] if _tid(d) == tid]
        if di and (want & {"drill", "all"}):
            used.append("design_inputs"); d = di[0]
            parts.append(f"Field orientation used: strike {d.get('strike')}, dip {d.get('dip')} towards {d.get('dip_direction')}"
                         + (f" – {d['source']}" if d.get("source") else ""))
    if want & {"all", "field"}:
        ch = [x for x in K["checks"] if _tid(x) == tid]
        if ch:
            used.append("checks"); x = ch[-1]
            parts.append("Field check " + ", ".join(f"{k.replace('_', ' ')}: {x[k]}" for k in
                                                    ("status", "rock", "alteration", "quartz_vein_pct", "sulphide_pct", "notes", "date") if x.get(k)))
        st = [x for x in K["status"] if _tid(x) == tid]
        if st:
            used.append("status"); parts.append("Field status: " + ", ".join(f"{k}: {v}" for k, v in st[-1].items() if v and k != "target_id"))
        if not ch and not st and "field" in want:
            parts.append("No field check recorded for it yet.")
    return "\n".join(parts), _src(K, *used)


# ------------------------------------------------------------------ learning from the administrator's own answers
def _words(t):
    return {w for w in re.findall(r"[a-z0-9]+", t.lower()) if w not in STOP and len(w) > 1}


def learned_pairs():
    """questions the assistant left for the administrator, each with the administrator's next reply in that conversation"""
    st = state(); pairs = []
    for f in glob.glob(os.path.join(MS.STORE, "*.json")):
        if f.endswith("assistant.json"):
            continue
        tid = os.path.basename(f)[:-5]
        msgs = MS.ordered(MS._cache(tid)); waiting = []
        for m in msgs:
            if m.get("from") == PS.ADMIN:
                if waiting and m.get("text"):            # the waiting question this reply is about: most words in common, else the latest
                    aw = _words(m["text"])
                    q = max(reversed(waiting), key=lambda x: len(_words(x["text"]) & aw))
                    pairs.append({"thread": tid, "q": q["text"], "a": m["text"], "at": m.get("at", "")[:10], "project": q.get("project", "")})
                    waiting.remove(q)
            elif m.get("from") != ME and st["answered"].get(f"{tid}/{m['file']}") == "left for Martin" and not REQUEST.search(m.get("text", "")) \
                    and m.get("kind") != "request":
                waiting.append(m)
    return pairs


def recall(text, project_titles):
    w = _words(text); best = None
    if len(w) < 2:
        return None
    for p in learned_pairs():
        if p["project"] and project_titles and p["project"] not in project_titles:
            continue
        pw = _words(p["q"]); j = len(w & pw) / max(1, len(w | pw))
        tids = set(re.findall(r"\bt\d+\b", text.lower())); ptids = set(re.findall(r"\bt\d+\b", p["q"].lower()))
        if tids != ptids:                       # a question about another target is a different question
            continue
        if j >= 0.5 and (not best or j > best[0]):
            best = (j, p)
    return best[1] if best else None


# ------------------------------------------------------------------ answering
def projects_for(t, c):
    """the runs a conversation is about"""
    P = c.get("projects", {})
    if t["id"].startswith("p-"):
        return [p for p in P.values() if f"p-{p.get('code')}" == t["id"] and p.get("folder") and os.path.isdir(p["folder"])]
    uid = t["id"][2:]
    return [p for rid, p in P.items() if uid in c.get("assign", {}).get(rid, []) and p.get("folder") and os.path.isdir(p["folder"])]


DIRECTIONS = re.compile(r"\b(direction|directions|how (do|can|should) (i|we) (get|go|drive|reach)|route|way to|road to|roads? (to|into)|"
                        r"drive to|get there|get to|navigate|access (road|track|route))", re.I)
TOUR = re.compile(r"\b(shortest|quickest|fastest|best)\b.*\b(route|way|order|path)\b.*\btargets?\b|\b(plan|order|sequence|cover|visit)\b.*\btargets\b|"
                  r"\btargets\b.*\b(in (one|a) day|shortest|order|plan)", re.I)
EXTRA = {}          # what goes with the reply besides its text (the route line for the phone's map)


def answer(text, kind, t, c, pos=None):
    """-> (reply, grounded?) ; grounded False means it is left for the administrator"""
    low = text.lower(); projs = projects_for(t, c); EXTRA.clear()
    titles = [p.get("title", "") for p in projs]
    if TOUR.search(text) and projs:
        return tour_answer(text, pos, projs)
    if DIRECTIONS.search(text) and projs:
        return directions_answer(text, pos, projs)
    if kind == "request" or REQUEST.search(text):
        return ("This is a request, so I have not answered it: I've marked it for Martin to decide. "
                "I can only give facts from the Tapeza data (targets, drill design, field checks, reports)."), False
    if projs and len(projs) > 1:                      # a project named in the message narrows it down
        named = [p for p in projs if p.get("title") and p["title"].lower() in low]
        projs = named or sorted(projs, key=lambda p: p.get("updated", ""), reverse=True)
    Ks = []
    for p in projs:
        K = knowledge(p["folder"]); K["name"] = p.get("title") or K["name"]; Ks.append(K)
    want = set()
    for k, pat in [("where", r"\b(where|coord|coordinates|gps|location|position|utm|lat|long)"),
                   ("drill", r"\b(drill|hole|collar|azimuth|inclination|depth|metres|meters|rc|diamond)"),
                   ("field", r"\b(find|found|check|checked|visited|result|hit|miss|status|sample)"),
                   ("geology", r"\b(why|deposit|rock|host|geolog|explain|evidence|confidence|mineral)"),
                   ("next", r"\b(next|what (should|do) (i|we) do|action)"), ("priority", r"\b(priority|rank|order)")]:
        if re.search(pat, low):
            want.add(k)
    tids = [m.upper().replace(" ", "") for m in re.findall(r"\bt\s?\d{1,3}\b", text, re.I)]
    out, srcs = [], []
    if tids:
        for tid in tids[:4]:
            hit = [(K, _lookup(K, tid)) for K in Ks]; hit = [(K, x) for K, x in hit if x]
            if not hit:
                out.append(f"{tid}: not in {' or '.join(titles) or 'your projects'}.")
                continue
            K, x = hit[0]; body, s = target_card(K, x, want or {"all"}); out.append(body); srcs.append(s)
        if out:
            return "\n\n".join(out) + "\n\n" + "\n".join(dict.fromkeys(s for s in srcs if s)), True
    if Ks and re.search(r"\b(best|top|first|start|which targets|priorit|most promising|where should)", low):
        K = Ks[0]; done = checked(K)
        def num(v):
            try:
                return float(v)
            except Exception:
                return 999.0
        rows = sorted(K["targets"].values(), key=lambda r: (num(r.get("priority") or 9), num(r.get("field_order") or r.get("rank"))))
        lines = [f"{r['target_id']} – Priority {r.get('priority')}" + (f", {r['likely_deposit']}" if r.get("likely_deposit") else "")
                 + (f" (checked: {done[r['target_id'].upper()]})" if r["target_id"].upper() in done else " (not checked yet)") for r in rows[:6]]
        return (f"Targets in field order for {K['name']}:\n" + "\n".join(lines) + "\n\n" + _src(K, "targets", "checks")), True
    if Ks and re.search(r"\b(how many|progress|remaining|left|done so far|summary|status of the project)", low):
        K = Ks[0]; done = checked(K); T = K["targets"]
        p1 = [k for k, r in T.items() if str(r.get("priority")) in ("1", "1.0")]
        hits = [k for k, v in done.items() if "hit" in v.lower() and "miss" not in v.lower()]
        return (f"{K['name']}: {len(T)} targets, {len(p1)} Priority 1. Field results for {len(done)}"
                + (f" ({', '.join(sorted(done))})" if done else "") + f"; hits: {len(hits)}"
                + f". Priority 1 not checked yet: {', '.join(sorted(set(p1) - set(done))) or 'none'}."
                + (f" Samples recorded: {len(K['samples'])}." if K["samples"] else "") + "\n\n" + _src(K, "targets", "checks", "status")), True
    if re.search(r"\breports?\b", low) and projs:
        L = []
        for p in projs:
            R = p.get("reports", [])
            L.append(f"{p['title']}: " + (", ".join(r["title"] for r in R) + f" (sent {p.get('reports_at', '')[:10]})" if R else "no reports sent yet"))
        return "\n".join(L) + "\nOpen them from the Reports button on the map.\n\nSource: the project list Tapeza sends to the phones", True
    rec = recall(text, titles)
    if rec:
        return (f"Martin answered this question on {rec['at']}:\n“{rec['a']}”\n\nSource: earlier answer in Tapeza messages "
                "(if your situation is different, reply and Martin will see it)."), True
    g = [(len(set(k) & _words(text)), a) for k, a in GUIDE]; g = [x for x in g if x[0]]
    if g and re.search(r"\b(how|where|can i|what do i|app|button|phone)\b", low):
        return "From the Tapeza Field guide:\n" + "\n".join(a for _, a in sorted(g, reverse=True)[:2]), True
    if re.fullmatch(r"\W*(hi|hello|good (morning|afternoon|evening)|thanks?|thank you|ok|okay|noted)\W*\w*\W*", low):
        return "", True
    return ("I can't answer that from the Tapeza data, so I've left it for Martin. "
            "I can tell you about a target (e.g. 'T14 coordinates', 'T14 drill holes', 'T14 field check'), "
            "which targets to do first, progress so far, and the reports."), False


def directions_answer(text, pos, projs):
    low = text.lower()
    named = [p for p in projs if p.get("title") and p["title"].lower() in low]
    p = (named or sorted(projs, key=lambda p: p.get("updated", ""), reverse=True))[0]
    notes = recall(text, [p.get("title", "")])
    note = f"\n\nMartin's note on access ({notes['at']}): “{notes['a']}”" if notes else ""
    if not pos:
        return ("To give you directions I need to know where you are: tap 📍 under the message box (it sends your position with the "
                "message) and ask again." + note), True
    K = knowledge(p["folder"]); dest = None; dname = f"the {p.get('title', '')} claim"
    m = re.search(r"\bt\s?\d{1,3}\b", text, re.I)
    if m:
        tid = _lookup(K, m.group(0).replace(" ", "").upper())
        if tid:
            r = K["targets"][tid]
            try:
                dest = (float(r["Latitude"]), float(r["Longitude"])); dname = f"{tid} ({p.get('title', '')})"
            except Exception:
                dest = None
    try:
        import directions as DI
        out = DI.directions((pos[0], pos[1]), p["folder"], dest, dname)
    except Exception as ex:
        return (f"I could not work out a road route: {ex}. I've left this for Martin." + note), False
    EXTRA["route"] = out["route"]
    return out["text"] + note, True


def tour(start, pts, back=True):
    """shortest order through pts (lat, lon) from start: nearest neighbour, then 2-opt and or-opt"""
    import directions as DI
    allp = [start] + pts; n = len(pts)
    D = [[DI.hav(a, b) for b in allp] for a in allp]
    left = set(range(1, n + 1)); cur = 0; t = []
    while left:
        j = min(left, key=lambda j: D[cur][j]); t.append(j); left.discard(j); cur = j
    L = lambda t: D[0][t[0]] + sum(D[t[i - 1]][t[i]] for i in range(1, len(t))) + (D[t[-1]][0] if back else 0)
    better = True; guard = 0
    while better and guard < 200:
        better = False; guard += 1
        for i in range(n - 1):
            for k in range(i + 1, n):
                t2 = t[:i] + t[i:k + 1][::-1] + t[k + 1:]
                if L(t2) < L(t) - 0.5:
                    t, better = t2, True
        for i in range(n):
            for j in range(n + 1):
                if j in (i, i + 1):
                    continue
                t2 = t[:]; x = t2.pop(i); t2.insert(j - 1 if j > i else j, x)
                if L(t2) < L(t) - 0.5:
                    t, better = t2, True
    return [i - 1 for i in t], L(t)


def tour_answer(text, pos, projs):
    import directions as DI
    low = text.lower()
    named = [p for p in projs if p.get("title") and p["title"].lower() in low]
    p = (named or sorted(projs, key=lambda p: p.get("updated", ""), reverse=True))[0]
    K = knowledge(p["folder"]); K["name"] = p.get("title") or K["name"]; done = checked(K)
    lvl = 1 if re.search(r"priority\s*1\b|\bp1\b", low) else 9 if re.search(r"\ball\b", low) else 2
    T = []
    for tid, r in K["targets"].items():
        try:
            pr = float(r.get("priority") or 9); T.append((tid, pr, float(r["Latitude"]), float(r["Longitude"])))
        except Exception:
            continue
    T = [x for x in T if x[0] not in done and x[1] <= lvl]
    if not T:
        return f"All the {'Priority 1' if lvl == 1 else 'Priority 1 and 2' if lvl == 2 else ''} targets in {K['name']} have a field result already.\n\n{_src(K, 'targets', 'checks')}", True
    if pos:
        start, sname = (pos[0], pos[1]), "your position"
    else:
        cl = DI.claim_shape(p["folder"])
        start, sname = ((cl.centroid.y, cl.centroid.x), "the claim centre") if cl is not None else ((T[0][2], T[0][3]), T[0][0])
    order, tot = tour(start, [(x[2], x[3]) for x in T], back=True)
    hrs = tot / 1000 / 4 + len(order) * 0.25
    lines = [f"Shortest walking order through the {len(order)} unchecked {'Priority 1' if lvl == 1 else 'Priority 1 and 2' if lvl == 2 else ''} targets "
             f"of {K['name']}, starting and ending at {sname}: about {tot / 1000:.1f} km, roughly {hrs:.1f} h (4 km/h, 15 min per target)."]
    prev = start
    for i, k in enumerate(order, 1):
        tid, pr, la, lo = T[k]; d = DI.hav(prev, (la, lo))
        lines.append(f"{i}. {tid} (P{pr:.0f}) – {d / 1000:.2f} km {DI._compass(DI.bearing(prev, (la, lo)))}" + (" – drive this leg" if d > 3000 else ""))
        prev = (la, lo)
    lines.append(f"{len(order) + 1}. Back to {sname} – {DI.hav(prev, start) / 1000:.2f} km")
    lines.append("Straight-line distances on the ground – allow extra for hills, rivers and fences. On the phone, Targets › Plan the shortest route "
                 "makes the same plan from where you stand and guides you stop by stop.")
    lines.append(_src(K, "targets", "checks", "status"))
    EXTRA["route"] = {"type": "LineString", "coordinates": [[start[1], start[0]]] + [[T[k][3], T[k][2]] for k in order] + [[start[1], start[0]]]}
    return "\n".join(lines), True


# ------------------------------------------------------------------ one pass over all conversations
def run_once(c=None, fetch=True):
    c = c or PS.config(); S = settings(c)
    if not S["on"] or not c.get("inbox_repo"):
        return 0
    st = state(); n = 0
    for t in MS.threads(c):
        if (t["kind"] == "project" and not S["team"]) or (t["kind"] == "person" and not S["private"]):
            continue
        try:
            d = MS.fetch(t, c) if fetch else MS._cache(t["id"])
        except Exception as ex:
            PS.log(f"Assistant could not read {t['title']}: {ex}"); continue
        msgs = MS.ordered(d)
        for i, m in enumerate(msgs):
            key = f"{t['id']}/{m['file']}"
            if m.get("from") in (PS.ADMIN, ME, "?") or key in st["answered"] or m.get("at", "") < S["since"]:
                continue
            if any(x.get("from") == PS.ADMIN for x in msgs[i + 1:]):          # Martin has already answered
                st["answered"][key] = "admin"; continue
            try:
                reply, ok = answer(m.get("text", ""), m.get("kind", ""), t, c, m.get("pos"))
            except Exception as ex:
                reply, ok = f"I could not read the Tapeza data just now ({ex}); I've left this for Martin.", False
            if reply:
                MS.send_as(t, reply, NAME, ME, c, after=m["file"], extra=dict(EXTRA) or None); n += 1
            st["answered"][key] = "answered" if ok else "left for Martin"
            if not ok:
                st["escalated"].append({"thread": t["title"], "from": m.get("name"), "text": m.get("text", "")[:300], "at": m.get("at")})
            st["log"].append({"at": dt.datetime.now().isoformat(timespec="seconds"), "thread": t["title"], "q": m.get("text", "")[:200],
                              "a": reply[:300], "grounded": ok})
    save_state(st)
    return n


# ------------------------------------------------------------------ Windows: keep answering while Tapeza is closed
TASK = "Tapeza assistant"


def set_background(on):
    if os.name != "nt":
        return False
    import wizard as WZ
    cmd = WZ.exe_cmd() + ["--task", "prioritise", "--assistant"]
    tr = " ".join(f'"{x}"' if " " in x else x for x in cmd)
    kw = {"creationflags": 0x08000000, "capture_output": True}
    if on:
        r = subprocess.run(["schtasks", "/Create", "/F", "/SC", "MINUTE", "/MO", "5", "/TN", TASK, "/TR", tr], **kw)
    else:
        r = subprocess.run(["schtasks", "/Delete", "/F", "/TN", TASK], **kw)
    return r.returncode == 0


def settings_dialog(parent=None):
    from PySide6 import QtWidgets
    c = PS.config(); S = settings(c); st = state()
    d = QtWidgets.QDialog(parent); d.setWindowTitle("Tapeza – assistant"); d.resize(620, 520); v = QtWidgets.QVBoxLayout(d)
    v.addWidget(QtWidgets.QLabel("<b>Tapeza Assistant</b> answers messages from the field <b>only from Tapeza's data</b>: targets, drill design, "
                                 "field checks, reports, the app guide, and your own earlier answers. It names its source every time. "
                                 "Anything the data does not answer, and every request (fuel, transport, money, approvals), "
                                 "is left for you – it never guesses or promises.", wordWrap=True))
    on = QtWidgets.QCheckBox("Answer messages automatically"); on.setChecked(S["on"]); v.addWidget(on)
    tm = QtWidgets.QCheckBox("in project team chats"); tm.setChecked(S["team"]); v.addWidget(tm)
    pv = QtWidgets.QCheckBox("in private chats with each person"); pv.setChecked(S["private"]); v.addWidget(pv)
    bg = QtWidgets.QCheckBox("Keep answering when Tapeza is closed (every 5 minutes while the laptop is on)"); bg.setChecked(S["background"])
    bg.setEnabled(os.name == "nt"); v.addWidget(bg)
    v.addWidget(QtWidgets.QLabel(f"<b>Left for you</b> ({len(st['escalated'])}):"))
    esc = QtWidgets.QListWidget(); v.addWidget(esc, 1)
    for e in reversed(st["escalated"][-50:]):
        esc.addItem(f"{(e.get('at') or '')[:16].replace('T', ' ')} · {e.get('from')} ({e.get('thread')}): {e.get('text')}")
    v.addWidget(QtWidgets.QLabel(f"Answered so far: {sum(1 for x in st['answered'].values() if x == 'answered')} · "
                                 f"learned answers from you: {len(learned_pairs())}"))
    row = QtWidgets.QHBoxLayout(); clr = QtWidgets.QPushButton("Clear the 'left for you' list"); row.addWidget(clr); row.addStretch(1)
    ok = QtWidgets.QPushButton("Save"); row.addWidget(ok); v.addLayout(row)
    clr.clicked.connect(lambda: (st.__setitem__("escalated", []), save_state(st), esc.clear()))
    ok.clicked.connect(d.accept)
    if d.exec() != QtWidgets.QDialog.Accepted:
        return
    new = {"on": on.isChecked(), "team": tm.isChecked(), "private": pv.isChecked(), "background": bg.isChecked(),
           "since": S["since"] if (S["on"] and S["since"]) else dt.datetime.now().isoformat(timespec="seconds")}
    c["assistant"] = new; PS.save_config(c)
    if new["background"] != S["background"] or (new["background"] and not new["on"]):
        set_background(new["background"] and new["on"])


def main():
    try:
        n = run_once()
        PS.log(f"Assistant: {n} answer(s) sent.") if n else None
        return 0
    except Exception as ex:
        PS.log(f"Assistant stopped: {ex}"); return 1


if __name__ == "__main__":
    sys.exit(main())
