"""Tapeza - driving directions to a claim or a target, for the Tapeza Assistant.

Where the roads come from (and nothing else):
  * OpenStreetMap roads and tracks (Overpass API), downloaded for the area and kept for 30 days in ~/Tapeza/roads
  * tracks and roads the field teams drew on their phones ("Track / road" lines) - these are ground-checked and preferred
The route is the quickest by road class (tar before gravel before tracks); it is never invented: if the roads
do not reach the place, the answer says how far it is from the end of the last road.
"""
import datetime as dt, glob, heapq, json, math, os, urllib.parse, urllib.request

import phone_sync as PS

CACHE = os.path.join(PS.HOME, "roads")
OVERPASS = "https://overpass-api.de/api/interpreter"
SPEED = {"motorway": 100, "trunk": 90, "primary": 80, "secondary": 70, "tertiary": 55, "unclassified": 40, "road": 35,
         "residential": 30, "service": 20, "track": 18, "path": 5, "field": 22}
UNPAVED = {"unpaved", "gravel", "dirt", "earth", "ground", "sand", "compacted", "fine_gravel", "mud", "grass"}


def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742000 * math.asin(math.sqrt(h))


def bearing(a, b):
    la1, la2, dl = math.radians(a[0]), math.radians(b[0]), math.radians(b[1] - a[1])
    return (math.degrees(math.atan2(math.sin(dl) * math.cos(la2), math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(dl))) + 360) % 360


# ------------------------------------------------------------------ road data
def osm_roads(s, w, n, e):
    key = f"{s:.2f}_{w:.2f}_{n:.2f}_{e:.2f}"; f = os.path.join(CACHE, key + ".json")
    if os.path.exists(f) and (dt.datetime.now().timestamp() - os.path.getmtime(f)) < 30 * 86400:
        return json.load(open(f, encoding="utf-8")), dt.datetime.fromtimestamp(os.path.getmtime(f))
    q = (f'[out:json][timeout:90];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|road|residential|service|track)'
         f'(_link)?$"]({s},{w},{n},{e});out geom tags;')
    req = urllib.request.Request(OVERPASS, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": "Tapeza (Martin January)"})
    with urllib.request.urlopen(req, timeout=120) as r:
        j = json.loads(r.read())
    os.makedirs(CACHE, exist_ok=True); json.dump(j, open(f, "w", encoding="utf-8"))
    return j, dt.datetime.now()


def field_tracks():
    """'Track / road' lines drawn on the phones, from every run"""
    out = []
    for gp in glob.glob(os.path.join(PS.HOME, "*", "edits", "Phone_lines_areas.geojson")):
        try:
            for f in json.load(open(gp, encoding="utf-8")).get("features", []):
                p = f.get("properties", {}); g = f.get("geometry") or {}
                if g.get("type") == "LineString" and ("track" in str(p.get("type", "")).lower() or "road" in str(p.get("type", "")).lower()):
                    out.append({"pts": [(c[1], c[0]) for c in g["coordinates"]], "name": p.get("name") or "field-recorded track",
                                "by": p.get("by") or "", "date": str(p.get("time") or p.get("date") or "")[:10]})
        except Exception:
            pass
    return out


# ------------------------------------------------------------------ graph and route
class Graph:
    def __init__(self):
        self.adj = {}; self.xy = {}

    def node(self, p):
        k = (round(p[0], 6), round(p[1], 6)); self.xy[k] = k; self.adj.setdefault(k, []); return k

    def add_line(self, pts, info, oneway=False):
        for a, b in zip(pts, pts[1:]):
            ka, kb = self.node(a), self.node(b); d = hav(ka, kb)
            if d == 0:
                continue
            t = d / (info["speed"] / 3.6)
            self.adj[ka].append((kb, t, d, info))
            if not oneway:
                self.adj[kb].append((ka, t, d, info))

    def nearest(self, p, maxd=8000):
        best = min(self.xy, key=lambda k: (k[0] - p[0]) ** 2 + ((k[1] - p[1]) * math.cos(math.radians(p[0]))) ** 2, default=None)
        return (best, hav(best, p)) if best and hav(best, p) <= maxd else (None, None)

    def route(self, a, b):
        dist = {a: 0}; prev = {}; pq = [(0, a)]
        while pq:
            t, u = heapq.heappop(pq)
            if u == b:
                break
            if t > dist.get(u, 1e18):
                continue
            for v, dt_, dd, info in self.adj[u]:
                nt = t + dt_
                if nt < dist.get(v, 1e18):
                    dist[v] = nt; prev[v] = (u, dd, info); heapq.heappush(pq, (nt, v))
        if b not in dist:
            return None
        legs = []; v = b
        while v != a:
            u, dd, info = prev[v]; legs.append((u, v, dd, info)); v = u
        return list(reversed(legs)), dist[b]


def build(o, d, pad_km=12):
    s, n = min(o[0], d[0]), max(o[0], d[0]); w, e = min(o[1], d[1]), max(o[1], d[1])
    span = max(n - s, e - w)
    if span > 3.0:
        raise RuntimeError("the start is too far from the claim for a road search (over ~300 km) – ask from nearer, e.g. the last town")
    pad = pad_km / 111
    j, when = osm_roads(s - pad, w - pad, n + pad, e + pad)
    G = Graph(); nfield = 0
    for el in j.get("elements", []):
        if el.get("type") != "way" or not el.get("geometry"):
            continue
        tg = el.get("tags", {}); hw = tg.get("highway", "road").replace("_link", "")
        sp = SPEED.get(hw, 30)
        unp = tg.get("surface") in UNPAVED or (hw in ("track", "unclassified") and tg.get("surface") not in ("asphalt", "paved", "concrete"))
        if hw in ("tertiary", "unclassified") and unp:
            sp = min(sp, 40)
        if tg.get("tracktype") in ("grade4", "grade5"):
            sp = 10
        info = {"name": tg.get("name") or "", "ref": tg.get("ref") or "", "hw": hw, "speed": sp, "unpaved": unp,
                "ford": tg.get("ford") == "yes", "src": "osm"}
        G.add_line([(g["lat"], g["lon"]) for g in el["geometry"]], info, oneway=tg.get("oneway") == "yes")
    for ft in field_tracks():
        G.add_line(ft["pts"], {"name": ft["name"], "ref": "", "hw": "field", "speed": SPEED["field"], "unpaved": True, "ford": False,
                               "src": "field", "date": ft["date"]})
        nfield += 1
        for end in (ft["pts"][0], ft["pts"][-1]):             # join a field track to the nearest mapped road (within 150 m)
            k = G.node(end); m = [x for x in G.xy if x != k and hav(x, k) < 150]
            if m:
                q = min(m, key=lambda x: hav(x, k)); G.add_line([k, q], {"name": "", "ref": "", "hw": "field", "speed": 10, "unpaved": True,
                                                                          "ford": False, "src": "field"})
    return G, when, nfield


def claim_shape(run):
    try:
        import geopandas as gpd
        g = gpd.read_file(os.path.join(run, "Claim.geojson")).to_crs(4326).union_all()
        return g
    except Exception:
        return None


def describe(legs):
    """group the road pieces into steps"""
    steps = []
    for u, v, d, info in legs:
        label = info["name"] or info["ref"] or {"track": "a track", "field": "the field-recorded track", "service": "a service road"}.get(info["hw"], f"an unnamed {info['hw']} road")
        if info["ref"] and info["name"] and info["ref"] not in label:
            label = f"{info['name']} ({info['ref']})"
        if steps and steps[-1]["label"] == label:
            st = steps[-1]; st["m"] += d; st["end"] = v; st["ford"] |= info["ford"]; st["b_last"] = bearing(u, v)
        else:
            steps.append({"label": label, "m": d, "start": u, "end": v, "b0": bearing(u, v), "b_last": bearing(u, v), "info": info, "ford": info["ford"]})
    for i, st in enumerate(steps[1:], 1):
        pb = steps[i - 1]["b_last"]
        turn = (st["b0"] - pb + 540) % 360 - 180
        st["turn"] = "continue onto" if abs(turn) < 30 else ("turn right onto" if turn > 0 else "turn left onto") if abs(turn) < 150 else "turn back onto"
    return [s for s in steps if s["m"] >= 80 or s is steps[0] or s is steps[-1]]


def directions(origin, run=None, dest=None, dest_name=""):
    """origin (lat, lon); dest (lat, lon) or the claim of run -> dict(text, geojson, link) ; raises if it cannot route"""
    claim = None
    if dest is None:
        claim = claim_shape(run)
        if claim is None:
            raise RuntimeError("this project has no claim outline to route to")
        c = claim.centroid; dest = (c.y, c.x); dest_name = dest_name or "the claim"
    G, when, nfield = build(origin, dest)
    if not G.xy:
        raise RuntimeError("no mapped roads in this area")
    a, da = G.nearest(origin)
    if claim is not None:                                       # end where the roads come closest to the claim boundary
        from shapely.geometry import Point
        cand = [k for k in G.xy if hav(k, dest) < 15000]
        b = min(cand, key=lambda k: claim.distance(Point(k[1], k[0]))) if cand else None
        db = hav(b, dest) if b else None
        if b is not None:
            inside = claim.contains(Point(b[1], b[0]))
            bd = 0 if inside else claim.exterior.distance(Point(b[1], b[0])) * 111000 if hasattr(claim, "exterior") else claim.distance(Point(b[1], b[0])) * 111000
    else:
        b, db = G.nearest(dest)
    if a is None:
        raise RuntimeError("your position is more than 8 km from any mapped road")
    if b is None:
        raise RuntimeError(f"no mapped road comes within 15 km of {dest_name}")
    r = G.route(a, b)
    if not r:
        raise RuntimeError(f"the mapped roads near you do not connect to {dest_name} – the map may be missing a track; ask Martin")
    legs, secs = r
    steps = describe(legs); km = sum(x[2] for x in legs) / 1000
    dur = f"{secs / 60:.0f} min" if secs < 5400 else f"{secs / 3600:.1f} h"
    lines = [f"Directions to {dest_name} – about {km:.0f} km, roughly {dur} driving." if km >= 3 else
             f"Directions to {dest_name} – about {km:.1f} km."]
    if da and da > 100:
        lines.append(f"First get to the road {da:.0f} m {_compass(bearing(origin, a))} of you.")
    for i, st in enumerate(steps):
        kind = "track" if st["info"]["hw"] in ("track", "field") else ("gravel" if st["info"]["unpaved"] else "tar")
        verb = "Start on" if i == 0 else st.get("turn", "continue onto").capitalize()
        lines.append(f"{i + 1}. {verb} {st['label']}" + ("" if kind in st["label"] else f" ({kind})") + f" for {st['m'] / 1000:.1f} km"
                     + (f", heading {_compass(st['b0'])}" if i == 0 else "")
                     + (" – a river crossing (ford) is mapped on this stretch" if st["ford"] else "")
                     + (" – recorded on the ground by the field team" if st["info"]["src"] == "field" else ""))
    if claim is not None:
        lines.append("You are then inside the claim." if inside else f"The road ends about {bd:.0f} m from the claim boundary; go on foot or by track from there.")
    elif db and db > 100:
        lines.append(f"The road ends {db:.0f} m from {dest_name}; walk {_compass(bearing(b, dest))} the rest of the way (use Targets › tap the target for the arrow).")
    trk = sum(x[2] for x in legs if x[3]["hw"] in ("track",) and x[3]["src"] == "osm") / 1000
    if trk > 0.5:
        lines.append(f"{trk:.1f} km is on mapped tracks that no one on the team has driven yet – they may be rough or closed after rain.")
    pts = [legs[0][0]] + [x[1] for x in legs]
    step = max(1, len(pts) // 300); line = [[p[1], p[0]] for p in pts[::step]] + [[pts[-1][1], pts[-1][0]]]
    wp = [pts[len(pts) * k // 4] for k in (1, 2, 3)]
    link = ("https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=%.6f,%.6f&destination=%.6f,%.6f&waypoints=%s"
            % (origin[0], origin[1], pts[-1][0], pts[-1][1], urllib.parse.quote("|".join(f"{p[0]:.5f},{p[1]:.5f}" for p in wp))))
    lines.append(f"Open in Google Maps (follows this route): {link}")
    lines.append(f"Source: OpenStreetMap roads (downloaded {when:%d %b %Y})" + (f" and {nfield} track(s) recorded by the field team" if nfield else "")
                 + ". OpenStreetMap can miss or misplace rural tracks; if a road on this route is wrong, draw the right one on the phone "
                   "(Record › Track / road) and it will be used next time.")
    return {"text": "\n".join(lines), "route": {"type": "LineString", "coordinates": line}, "km": km}


def _compass(b):
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][int((b + 22.5) // 45) % 8]
