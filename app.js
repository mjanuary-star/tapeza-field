/* Tapeza Field 1.0 – field companion for Tapeza. Works offline; records stay on the phone until sent. */
{
// Tapeza Field – © 2026 Martin January (martinjanuary@gmail.com). All rights reserved.
const VERSION = "2.9.6";
document.addEventListener("DOMContentLoaded", () => { const v = document.getElementById("appver"); if (v) v.textContent = VERSION; });
setTimeout(() => { const v = document.getElementById("appver"); if (v) v.textContent = VERSION; }, 0);
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const STATUS = [["Not visited", "", "#9AA3B2"], ["Visited – mineralised (hit)", "hit", "#00A651"],
  ["Visited – barren (miss)", "miss", "#222222"], ["Visited – inconclusive", "", "#FFB300"],
  ["Sampled – awaiting assays", "", "#1E88E5"], ["Dropped (access or permission)", "", "#8D6E63"]];
const PCOL = {1: "#D7263D", 2: "#F28C28", 3: "#F2D02B"};
const KIND = {check: ["Target check", "#1F3864"], sample: ["Sample", "#7B1FA2"], measure: ["Strike / dip", "#00838F"],
  working: ["Old working", "#8D6E63"], peg: ["Peg / beacon", "#C00000"], point: ["Point", "#546E7A"],
  line: ["Line", "#E65100"], area: ["Area", "#6A1B9A"]};
const LINE_TYPES = [["Contact", "#1565C0"], ["Vein / reef", "#C62828"], ["Fault / shear", "#6A1B9A"], ["Dyke", "#2E7D32"], ["Trench", "#8D6E63"],
  ["Track / road", "#616161"], ["Other line", "#00838F"]];
const AREA_TYPES = [["Old working", "#8D6E63"], ["Outcrop", "#2E7D32"], ["Alteration zone", "#F9A825"], ["Gossan / ironstone", "#BF360C"],
  ["Pit / excavation", "#5D4037"], ["Dump", "#757575"], ["Wet ground / vlei", "#0277BD"], ["Other area", "#00838F"]];
const MEAS_COL = {"Vein": "#C62828", "Shear": "#6A1B9A", "Contact": "#1565C0", "Foliation": "#2E7D32", "Fault": "#E65100", "Banding / bedding": "#F9A825", "Joint": "#546E7A"};
const ROCKS = ["Granite / gneiss", "Greenstone – basalt / metavolcanic", "Ultramafic / serpentinite", "Banded iron formation (BIF)",
  "Schist / phyllite", "Quartz vein", "Shear zone", "Dolerite / gabbro", "Pegmatite", "Sediment / Karoo", "Laterite / ferricrete",
  "Soil cover – no outcrop", "Other"];
const ALTS = ["Silica", "Sericite", "Chlorite", "Carbonate", "Iron oxide / gossan", "Kaolin / clay", "Talc", "Tourmaline", "Epidote"];
const SAMPLE_TYPES = ["Rock chip", "Grab", "Soil", "Channel", "Trench", "Stream sediment", "Pan concentrate", "Dump"];
const MEAS_TYPES = ["Vein", "Shear", "Contact", "Foliation", "Fault", "Banding / bedding", "Joint"];
const WORK_TYPES = ["Shaft", "Adit", "Pit / costean", "Trench", "Dump", "Stope / open working", "Drill hole (as found)", "Mill / plant site"];
const PEG_TYPES = ["Claim beacon", "Block corner peg", "Discovery peg", "Drill collar peg", "Trench end peg", "Neighbouring beacon"];

// ------------------------------------------------------------------ small helpers
const toastEl = $("#toast");
let toastT;
function toast(m, ms = 2600) { toastEl.textContent = m; toastEl.style.display = "block"; clearTimeout(toastT); toastT = setTimeout(() => toastEl.style.display = "none", ms); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const nowStamp = () => { const d = new Date(); return `${today()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const LS = {get(k, d) { try { const v = localStorage.getItem("tf_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("tf_" + k, JSON.stringify(v)); } catch (e) {} }};
function fmtDist(m) { return m == null ? "–" : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`; }
const COMP = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const compass = a => COMP[Math.round(((a % 360) + 360) % 360 / 22.5) % 16];

// ------------------------------------------------------------------ UTM (WGS84)
const A = 6378137, F = 1 / 298.257223563, K0 = 0.9996, E2 = F * (2 - F), EP2 = E2 / (1 - E2);
function ll2utm(lat, lon, zone) {
  zone = zone || Math.floor((lon + 180) / 6) + 1;
  const l0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180, p = lat * Math.PI / 180, l = lon * Math.PI / 180;
  const N = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = EP2 * Math.cos(p) ** 2, Aa = Math.cos(p) * (l - l0);
  const M = A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * p - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * p) - (35 * E2 ** 3 / 3072) * Math.sin(6 * p));
  const x = K0 * N * (Aa + (1 - T + C) * Aa ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * EP2) * Aa ** 5 / 120) + 500000;
  let y = K0 * (M + N * Math.tan(p) * (Aa ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * Aa ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * EP2) * Aa ** 6 / 720));
  if (lat < 0) y += 10000000;
  return [x, y, zone];
}
function utm2ll(x, y, zone, south) {
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  x -= 500000; if (south) y -= 10000000;
  const M = y / K0, mu = M / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = A / Math.sqrt(1 - E2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = EP2 * Math.cos(p1) ** 2;
  const R1 = A * (1 - E2) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * K0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D ** 2 / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * EP2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * EP2 - 3 * C1 ** 2) * D ** 6 / 720);
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * EP2 + 24 * T1 ** 2) * D ** 5 / 120) / Math.cos(p1);
  return [lat * 180 / Math.PI, ((zone - 1) * 6 - 180 + 3) + lon * 180 / Math.PI];
}
function distBrg(a, b) {   // [lat,lon] -> metres, degrees
  const R = 6371008.8, r = Math.PI / 180, p1 = a[0] * r, p2 = b[0] * r, dp = (b[0] - a[0]) * r, dl = (b[1] - a[1]) * r;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const d = 2 * R * Math.asin(Math.sqrt(h));
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return [d, (Math.atan2(y, x) * 180 / Math.PI + 360) % 360];
}

// ------------------------------------------------------------------ CSV
function parseCSV(t) {
  const rows = []; let row = [], f = "", q = false;
  t = t.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  const h = (rows.shift() || []).map(s => s.trim());
  return rows.filter(r => r.length > 1 || (r[0] || "").trim()).map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""])));
}
const csvCell = v => { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function minTxt(r) { return (r.minerals || []).map(m => `${m.name} (${({field: "field guess", lens: "hand lens", lab: "assay / lab"})[m.conf] || m.conf})`).join("; "); }
const toCSV = (cols, rows) => "﻿" + cols.join(",") + "\r\n" + rows.map(r => cols.map(c => csvCell(r[c])).join(",")).join("\r\n") + "\r\n";
const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };

// ------------------------------------------------------------------ storage (IndexedDB, memory fallback)
const mem = {projects: new Map(), records: new Map(), photos: new Map(), minex: new Map()};
let idb = null;
function openDB() {
  return new Promise(res => {
    try {
      const r = indexedDB.open("tapeza-field", 2);
      r.onupgradeneeded = e => { const d = r.result;
        if (e.oldVersion < 1) {
          d.createObjectStore("projects", {keyPath: "id"});
          d.createObjectStore("records", {keyPath: "id"}).createIndex("project", "project");
          d.createObjectStore("photos", {keyPath: "id"}); }
        if (!d.objectStoreNames.contains("minex")) d.createObjectStore("minex", {keyPath: "id"}); };   // learned mineral examples
      r.onsuccess = () => { idb = r.result; res(true); };
      r.onerror = () => res(false);
    } catch (e) { res(false); }
  });
}
function tx(store, mode, fn) {
  if (!idb) return Promise.resolve(fn(null));
  return new Promise((res, rej) => { const t = idb.transaction(store, mode), s = t.objectStore(store); let out; const r = fn(s);
    if (r && "onsuccess" in r) r.onsuccess = () => out = r.result; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); });
}
const DB = {
  put: (st, v) => idb ? tx(st, "readwrite", s => s.put(v)) : (mem[st].set(v.id, v), Promise.resolve()),
  get: (st, id) => idb ? tx(st, "readonly", s => s.get(id)) : Promise.resolve(mem[st].get(id)),
  del: (st, id) => idb ? tx(st, "readwrite", s => s.delete(id)) : (mem[st].delete(id), Promise.resolve()),
  all: st => idb ? tx(st, "readonly", s => s.getAll()) : Promise.resolve([...mem[st].values()]),
};

// ------------------------------------------------------------------ state
const S = {proj: null, records: [], me: null, heading: null, target: null, follow: false, tseg: "t", rseg: ""};
const settings = Object.assign({name: "", prefix: "", coord: "utm", avg: 20}, LS.get("settings", {}));
function saveSettings() { LS.set("settings", settings); }

// ------------------------------------------------------------------ map
const map = L.map("map", {zoomControl: false, attributionControl: true, preferCanvas: true}).setView([-19.0, 29.8], 7);
const BASES = {
  "Satellite": L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {maxZoom: 20, maxNativeZoom: 18, attribution: "Imagery © Esri, Maxar, Earthstar Geographics"}),
  "Topographic": L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    {maxZoom: 20, maxNativeZoom: 17, subdomains: "abc", attribution: "© OpenTopoMap (CC-BY-SA), © OpenStreetMap"}),
  "Street": L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 20, maxNativeZoom: 19, attribution: "© OpenStreetMap"})};
let baseName = LS.get("base", "Satellite"); if (!BASES[baseName]) baseName = "Satellite";
BASES[baseName].addTo(map);
L.control.zoom({position: "topleft"}).addTo(map);
L.control.scale({imperial: false, position: "topleft"}).addTo(map);
const lblZoom = () => { map.getContainer().classList.toggle("nolbl", map.getZoom() < 15); declutter(); };
map.on("zoomend", lblZoom); map.on("moveend", () => declutter());
// show a target's name only where it does not overlap a more important one (Priority 1 first)
let TMK = [];
function declutter() {
  const shown = [];
  TMK.forEach(({m, t}) => { const tt = m.getTooltip(), el = tt && tt.getElement(); if (!el) return;
    const p = map.latLngToContainerPoint(m.getLatLng());
    const free = !shown.some(q => Math.abs(q.x - p.x) < 46 && Math.abs(q.y - p.y) < 22);
    el.style.visibility = free ? "visible" : "hidden"; if (free) shown.push(p); });
}
map.createPane("geo"); map.getPane("geo").style.zIndex = 350;
const GEO = L.layerGroup().addTo(map);
let geoTiles = null;
const G = {struct: L.layerGroup().addTo(map), claim: L.layerGroup().addTo(map), extra: L.layerGroup().addTo(map), collars: L.layerGroup().addTo(map),
  targets: L.layerGroup().addTo(map), recs: L.layerGroup().addTo(map), me: L.layerGroup().addTo(map), line: L.layerGroup().addTo(map),
  survey: L.layerGroup().addTo(map)};

function statusOf(tid) {
  const r = S.records.filter(x => x.kind === "check" && x.target === tid).sort((a, b) => (b.time > a.time ? 1 : -1))[0];
  return r ? r.status : "Not visited";
}
const statusCol = s => (STATUS.find(x => x[0] === s) || STATUS[0])[2];

function drawProject() {
  Object.values(G).forEach(g => g !== G.me && g.clearLayers());
  setTimeout(() => S.proj && drawPlan(LS.get("plan_" + S.proj.id, null)), 0);
  setTimeout(drawSurvey, 0);
  drawGeology();
  const P = S.proj; if (!P) return;
  if (S.showStruct !== false) {
    const SC = {"satellite/radar": ["#9E9E9E", null, 2], "magnetic tilt": ["#7B1FA2", "6 4", 2], "LiDAR": ["#E8730C", null, 2]};
    (P.structures || []).forEach(l => { const [c, d, w] = SC[l.source] || ["#9E9E9E", null, 2];
      L.polyline(l.pts, {color: l.trough ? "#1565C0" : c, weight: l.trough ? 4 : w, dashArray: d, opacity: 0.85})
        .bindPopup(`<b>${esc(l.source)} structure</b>${l.trough ? "<br>Runs along a magnetic low: possible magnetite destruction" : ""}`).addTo(G.struct); });
    (P.traps || []).forEach(t => L.marker([t.lat, t.lon], {icon: L.divIcon({className: "", iconSize: [14, 14],
      html: `<div style="width:12px;height:12px;transform:rotate(45deg);border:2px solid #fff;background:${/^releasing/.test(t.status) ? "#2E7D32" : /not set/.test(t.status) ? "#F9A825" : "#757575"}"></div>`})})
      .bindPopup(`<b>Structural ${esc(t.type)}</b><br>${esc(t.status)}`).addTo(G.struct));
    (P.workings || []).forEach(w => L.circleMarker([w.lat, w.lon], {radius: 4, color: "#fff", weight: 1, fillColor: "#6D4C41", fillOpacity: 1})
      .bindPopup(`<b>Old working (LiDAR)</b><br>${esc(w.type)}${w.length_m ? ` · ${esc(w.length_m)} m` : ""}<br>Check on the ground: wells, borrow pits and graves look the same`).addTo(G.struct));
  }
  if (P.claim && P.claim.length > 2) {
    L.polygon(P.claim, {color: "#FF1744", weight: 3, fill: true, fillOpacity: 0.04}).addTo(G.claim);
    P.claim.forEach((c, i) => L.circleMarker(c, {radius: 5, color: "#fff", weight: 2, fillColor: "#FF1744", fillOpacity: 1})
      .bindTooltip(`Beacon ${P.beaconNames?.[i] ?? String.fromCharCode(65 + i)}`, {className: "lbl", direction: "top"}).addTo(G.claim));
  }
  (P.zones || []).forEach(z => z.lat && L.circleMarker([z.lat, z.lon], {radius: 7, color: "#7B1FA2", weight: 2, dashArray: "3 3", fillOpacity: 0.1})
    .bindPopup(`<b>Possible mineralisation ${esc(z.zone)}</b><br>${esc(z.why || "")}`).addTo(G.extra));
  (P.mines || []).forEach(m => L.circleMarker([m.lat, m.lon], {radius: 6, color: "#fff", weight: 1.5, fillColor: "#212121", fillOpacity: 0.9})
    .bindPopup(`<b>${esc(m.name)}</b><br>${esc(m.commodity)} · ±${esc(m.accuracy_m)} m<br>${esc(m.source || "")}`).addTo(G.extra));
  (P.pegs || []).forEach(p => L.circleMarker([p.lat, p.lon], {radius: 4, color: "#C00000", weight: 2, fillColor: "#fff", fillOpacity: 1})
    .bindTooltip(`${esc(p.block)} ${esc(p.beacon)}`, {className: "lbl", direction: "right"}).addTo(G.extra));
  (P.collars || []).forEach(c => {
    const end = c.eoh; L.polyline([[c.lat, c.lon], end], {color: "#1F3864", weight: 3}).addTo(G.collars);
    L.circleMarker([c.lat, c.lon], {radius: 6, color: "#fff", weight: 2, fillColor: c.method && c.method !== "RC" ? "#1B7837" : "#1F3864", fillOpacity: 1})
      .on("click", () => showItem("c", c.id)).bindTooltip((c.pri ? `#${c.pri} ` : "") + c.id, {className: "lbl", direction: "left"}).addTo(G.collars);
  });
  TMK = [];
  const crowd = (P.targets || []).length > 10 && map.getZoom() < 18;
  [...(P.targets || [])].sort((a, b) => (a.priority - b.priority) || (a.rank - b.rank)).reverse().forEach(t => {
    const st = statusOf(t.id);
    const mk = L.circleMarker([t.lat, t.lon], {radius: crowd ? 8 : 11, color: statusCol(st), weight: st === "Not visited" ? 2 : 5,
      fillColor: PCOL[t.priority] || "#F2D02B", fillOpacity: 0.85})
      .on("click", () => showItem("t", t.id)).bindTooltip(t.id, {permanent: true, className: "lbl perm", direction: "right", offset: [10, 0]}).addTo(G.targets);
    TMK.unshift({m: mk, t});
  });
  setTimeout(declutter, 0);
  drawRecords();
}
function shapeCol(r) { return ((r.kind === "line" ? LINE_TYPES : AREA_TYPES).find(t => t[0] === r.stype2) || [0, KIND[r.kind][1]])[1]; }
function drawRecords() {
  G.recs.clearLayers();
  S.records.filter(r => (r.kind === "line" || r.kind === "area") && r.geom && r.geom.length > 1).forEach(r => {
    const c = shapeCol(r), o = {color: c, weight: 4, opacity: .95, fillColor: c, fillOpacity: .2};
    (r.kind === "line" ? L.polyline(r.geom, o) : L.polygon(r.geom, o)).on("click", e => { L.DomEvent.stop(e); if (!DR) openForm(r.kind, r); })
      .bindTooltip(`${r.label || r.stype2}${r.size ? " · " + r.size : ""}`, {className: "lbl", sticky: true}).addTo(G.recs); });
  S.records.filter(r => r.kind !== "check" && r.kind !== "line" && r.kind !== "area" && r.lat).forEach(r => L.circleMarker([r.lat, r.lon], {radius: 6, color: "#fff", weight: 2,
    fillColor: KIND[r.kind][1], fillOpacity: 1}).on("click", () => openForm(r.kind, r)).bindTooltip(r.label || KIND[r.kind][0], {className: "lbl", direction: "top"}).addTo(G.recs));
}
function fitClaim() {
  const P = S.proj; if (!P) return;
  const pts = (P.claim && P.claim.length) ? P.claim : (P.targets || []).map(t => [t.lat, t.lon]);
  if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.25));
}
$("#b-claim").onclick = fitClaim;
const toggleStruct = () => { S.showStruct = S.showStruct === false; drawProject(); $("#b-lines").classList.toggle("off", S.showStruct === false); toast(S.showStruct === false ? "Structures hidden" : "Structures shown"); };
$("#b-layer").oncontextmenu = e => { e.preventDefault(); toggleStruct(); };
$("#b-lines").onclick = toggleStruct;
$("#b-layer").onclick = () => {
  const ks = Object.keys(BASES), n = ks[(ks.indexOf(baseName) + 1) % ks.length];
  map.removeLayer(BASES[baseName]); BASES[n].addTo(map); baseName = n; LS.set("base", n); toast(`Base map: ${n}`);
};
$("#b-me").onclick = () => { if (S.me) { S.follow = true; map.setView([S.me.lat, S.me.lon], Math.max(map.getZoom(), 17)); } else { startGPS(); toast("Waiting for GPS…"); } };
map.on("dragstart", () => S.follow = false);
$("#b-add").onclick = () => pickNew();
$("#fab").onclick = () => pickNew();
function setBase(n) { if (!BASES[n] || n === baseName) return; map.removeLayer(BASES[baseName]); BASES[n].addTo(map); baseName = n; LS.set("base", n); }
$("#b-layers").onclick = () => {
  const ic = {Satellite: "🛰️", Topographic: "⛰️", Street: "🗺️", OpenStreetMap: "🗺️"};
  const geoOn = S.proj ? (geoState().on || []).length : 0;
  openSheet(`<h2 style="margin:0 0 6px">Map layers</h2>
    <div class="mute" style="margin-bottom:4px">Background</div>
    <div class="list">${Object.keys(BASES).map(n => `<div class="opt ${n === baseName ? "on" : ""}" data-base="${esc(n)}"><span class="ic">${ic[n] || "🗺️"}</span><b>${esc(n)}</b></div>`).join("")}</div>
    <div class="mute" style="margin:12px 0 4px">On top</div>
    <div class="list">
      <div class="opt" id="ly-geo"><span class="ic">🪨</span><div class="grow"><b>Geology maps</b><div class="mute" style="font-size:13px">${geoOn ? geoOn + " switched on" : "off"} – choose maps, see-through</div></div><span class="mute">›</span></div>
      <label class="opt"><span class="ic">〰️</span><div class="grow"><b>Faults and rock boundaries</b><div class="mute" style="font-size:13px">mapped from satellite</div></div><input type="checkbox" id="ly-str" style="width:24px;height:24px" ${S.showStruct === false ? "" : "checked"}></label>
    </div>`);
  sheetin.querySelectorAll("[data-base]").forEach(o => o.onclick = () => { setBase(o.dataset.base); closeSheet(); toast("Background: " + o.dataset.base); });
  $("#ly-geo").onclick = () => { closeSheet(); setTimeout(openGeology, 50); };
  $("#ly-str").onchange = () => toggleStruct();
};

// ---- one tap to see and switch projects (title bar)
async function openProjects() {
  const ps = (await DB.all("projects")).sort((a, b) => a.id === (S.proj && S.proj.id) ? -1 : b.id === (S.proj && S.proj.id) ? 1 : String(a.name).localeCompare(b.name));
  const all = await DB.all("records"), list = SYNC.list || LS.get("synclist", []);
  const avail = list.filter(rp => !ps.some(p => p.remote && p.remote.id === rp.id || p.name === rp.title));
  const row = p => `<div class="opt ${S.proj && p.id === S.proj.id ? "on" : ""}" data-sw="${esc(p.id)}"><div class="pill" style="background:${S.proj && p.id === S.proj.id ? "#1F3864" : "#9AA3B2"}">${esc((p.name || "P")[0])}</div>
    <div class="grow"><b>${esc(p.name)}</b><div class="mute" style="font-size:13px">${p.field_only ? "field project" : p.targets.length + " targets"} · ${all.filter(r => r.project === p.id).length} records</div></div></div>`;
  openSheet(`<h2 style="margin:0 0 8px">Projects</h2>
    ${ps.length + avail.length > 6 ? '<input id="pq" placeholder="Search projects" style="margin-bottom:6px">' : ""}
    <div class="list" id="pswl">${ps.map(row).join("") || '<p class="mute">No project on this phone yet.</p>'}</div>
    ${avail.length ? `<div class="mute" style="margin:12px 0 4px">Ready to load from Tapeza</div><div class="list" id="pavl">${avail.map(rp => `<div class="opt" data-av="${esc(rp.id)}"><span class="ic">⬇️</span><div class="grow"><b>${esc(rp.title)}</b><div class="mute" style="font-size:13px">${rp.targets ?? "?"} targets · tap to load</div></div></div>`).join("")}</div>` : ""}
    <div class="row" style="margin-top:12px"><button class="btn pri grow" id="pw-check">Check for new projects</button><button class="btn grow" id="pw-field">New field project</button></div>`);
  sheetin.querySelectorAll("[data-sw]").forEach(o => o.onclick = async () => { closeSheet(); await setProject(o.dataset.sw); fitClaim(); show("map"); });
  sheetin.querySelectorAll("[data-av]").forEach(o => o.onclick = async () => { o.querySelector(".mute").textContent = "loading…";
    try { const P = await loadRemote(list.find(x => x.id === o.dataset.av), false); closeSheet(); } catch (e) { toast("Could not load: " + e.message); } });
  $("#pw-check").onclick = () => { closeSheet(); show("send"); checkProjects(true); };
  $("#pw-field").onclick = () => { closeSheet(); newFieldProject(); };
  const q = $("#pq"); if (q) q.oninput = () => { const t = q.value.toLowerCase();
    sheetin.querySelectorAll("[data-sw],[data-av]").forEach(o => o.style.display = o.textContent.toLowerCase().includes(t) ? "" : "none"); };
}
$("#ptitle").onclick = openProjects;

// ------------------------------------------------------------------ home page and menu
async function renderHome() {
  const el = $("#homebox"); if (!el) return;
  const P = S.proj, ps = await DB.all("projects"), hr = new Date().getHours();
  const who = (settings.name || (LS.get("syncuid", "") === "admin" ? "Martin" : LS.get("syncuser", "")) || "").split(" ")[0];
  const greet = (hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening") + (who ? ", " + who : "");
  const synced = LS.get("synced", ""), dirty = Object.keys(LS.get("dirty", {})).length;
  const T = P ? P.targets || [] : [], st = T.map(t => statusOf(t.id));
  const done = st.filter(x => x !== "Not visited").length, hits = st.filter(x => /hit/.test(x)).length, miss = st.filter(x => /miss/.test(x)).length;
  let nb = null; if (P && S.me) nb = planNext(P) || nearestToCheck(P, null);
  const sk = P ? skipped(P) : [];
  const next = P ? T.filter(t => statusOf(t.id) === "Not visited" && !sk.includes(t.id))
    .map(t => ({t, d: S.me ? distBrg([S.me.lat, S.me.lon], [t.lat, t.lon])[0] : null}))
    .sort((a, b) => a.d != null && b.d != null ? a.d * prioW(a.t.priority) - b.d * prioW(b.t.priority) : a.t.priority - b.t.priority || a.t.rank - b.t.rank).slice(0, 3) : [];
  const unread = chatThreads().reduce((a, t) => a + chatUnread(t.id), 0);
  const tile = (id, icon, title, sub, dark) => `<button class="htile${dark ? " dark" : ""}" id="${id}">${icon}<b>${title}</b><span>${sub}</span></button>`;
  const IC = {map: '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14M15 6v14"/></svg>', plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke-width="2.6"/></svg>',
    tgt: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/></svg>', fold: '<svg viewBox="0 0 24 24"><path d="M3 7h7l2 2h9v10H3z"/></svg>'};
  el.innerHTML = `<div class="hhead"><div class="hrow"><div class="grow"><b style="font-size:19px">Tapeza Field</b><div style="font-size:12.5px;color:#C9D3E6">${esc(greet)}</div></div>
      <button class="hchip" id="h-msgtop" aria-label="Messages">💬${unread ? ` <b class="hbadge">${unread}</b>` : ""}</button>
      <span class="hchip"><span class="dot" style="background:${dirty ? "#FFD166" : "#6EE7A0"}"></span>${synced ? "Synced " + esc(synced.slice(11, 16)) : "Not synced yet"}</span></div>
    <button class="hproj" id="h-proj">${P ? `<div class="hrow"><div class="pill" style="background:#E7ECF5;color:#1F3864">${esc((P.name || "P")[0])}</div>
      <div class="grow"><b style="font-size:16.5px">${esc(P.name)}</b><div class="mute" style="font-size:12.5px">${P.field_only ? "field project" : `${esc(P.deposit || "")}${P.deposit ? " · " : ""}${T.length} targets`} · UTM ${P.zone}${P.south ? "S" : "N"}</div></div><span class="hsw">Switch ▾</span></div>
      ${T.length ? `<div class="hbar"><div style="width:${Math.round(100 * done / T.length)}%"></div></div><div class="mute" style="font-size:12.5px">${done} of ${T.length} targets checked${hits ? ` · ${hits} mineralised` : ""}${miss ? ` · ${miss} barren` : ""}</div>` : ""}`
      : `<div class="hrow"><div class="grow"><b>No project open</b><div class="mute" style="font-size:12.5px">Tap to choose or load a project</div></div><span class="hsw">Choose ▾</span></div>`}</button></div>
  <div class="hbody">
    ${isAdmin() ? (() => { const n = adminCount(); return `<button class="hadm${n ? " on" : ""}" id="h-adm"><span style="font-size:22px">🛡</span><div class="grow"><b>Administrator</b>
      <div style="font-size:12.5px">${n ? `${n} thing${n > 1 ? "s" : ""} waiting for you` : "nothing waiting – approvals, people, requests"}</div></div>${n ? `<span class="mbadge">${n}</span>` : ""}<span>›</span></button>`; })() : ""}
    ${P && T.length ? `<button class="hgo" id="h-go"><div class="hgoic"><svg viewBox="0 0 24 24" style="transform:rotate(${nb ? Math.round(nb.b - (S.heading || 0)) : 40}deg)"><path d="M12 3l6 17-6-4-6 4z"/></svg></div>
      <div class="grow"><b style="font-size:17px">${nb && nb.n ? "Next stop on your route" : "Go to the nearest target"}</b><div style="font-size:13.5px;color:#FFE3E3">${nb ? `${esc(nb.t.id)} · Priority ${esc(nb.t.priority)} · ${fmtDist(nb.d)} ${compass(nb.b)}` : S.me ? "every target is checked" : "waiting for GPS…"}</div></div><span style="font-size:22px">›</span></button>` : ""}
    <div class="hgrid">${tile("h-map", IC.map, "Map", "targets, geology, me")}${tile("h-rec", IC.plus, "Record here", "check, sample, photo, draw", true)}
      ${tile("h-tg", IC.tgt, "Targets", P ? `${T.length - done} still to check` : "–")}${tile("h-pj", IC.fold, "Projects", `${ps.length} on this phone`)}</div>
    ${next.length ? `<section class="card hnext"><div class="hrow" style="align-items:baseline"><b class="grow">Next to check</b><a href="#" id="h-all">All targets ›</a></div>
      ${next.map(x => `<div class="hrow hnrow" data-ht="${esc(x.t.id)}"><span class="hnum" style="background:${PCOL[x.t.priority] || "#999"}">${esc(String(x.t.id).replace(/^T/, ""))}</span>
        <span class="grow"><b>${esc(x.t.id)}</b> · Priority ${esc(x.t.priority)}</span><span class="mute" style="font-size:13px">${x.d != null ? fmtDist(x.d) : ""}</span></div>`).join("")}</section>` : ""}
    <div class="hgrid4"><button id="h-ask">🤖<span>Ask Tapeza</span></button><button id="h-msg">💬<span>Messages${unread ? ` <b class="hbadge">${unread}</b>` : ""}</span></button>
      <button id="h-plan">🧭<span>Route plan</span></button><button id="h-svy">📡<span>Survey lines</span></button></div>
    ${dirty ? `<div class="hwait"><span class="grow"><b>Records</b> waiting to send</span><button id="h-send">Send now</button></div>` : ""}
  </div>`;
  const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
  on("#h-proj", openProjects); on("#h-map", () => show("map")); on("#h-tg", () => show("targets")); on("#h-pj", () => show("send"));
  on("#h-rec", () => show("record")); on("#h-go", () => nb ? goTo("t", nb.t.id) : show("targets"));
  on("#h-all", e => { e.preventDefault(); show("targets"); }); on("#h-msg", openChats); on("#h-msgtop", openChats);
  on("#h-plan", () => { show("targets"); planSheet(); }); on("#h-svy", () => openSurvey()); on("#h-rep", () => openReports());
  on("#h-send", () => sendToLaptop(true).then(renderHome)); on("#h-adm", openAdmin); on("#h-ask", openAsk);
  $$("#homebox [data-ht]").forEach(r => r.onclick = () => showItem("t", r.dataset.ht));
}
setInterval(() => { if ($("#v-home").classList.contains("on") && !sheet.classList.contains("on")) renderHome(); }, 15000);
function openMenu() {
  const dirty = Object.keys(LS.get("dirty", {})).length, ps = SYNC.list || LS.get("synclist", []);
  const unread = chatThreads().reduce((a, t) => a + chatUnread(t.id), 0);
  const admin = LS.get("syncuid", "") === "admin", who = settings.name || (admin ? "Martin January" : LS.get("syncuser", "")) || "Field user";
  const ini = who.split(" ").filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const it = (k, ic, t, badge) => `<button class="mi" data-mi="${k}"><span class="mic">${ic}</span><span class="grow">${t}</span>${badge || ""}</button>`;
  const hd = t => `<div class="mh">${t}</div>`;
  $("#drawer").innerHTML = `<div class="dback" id="dback"></div><aside class="dpanel" aria-label="Menu">
    <div class="dhead"><div class="hrow"><b class="grow" style="font-size:19px">Tapeza Field</b><button class="dx" id="dx" aria-label="Close the menu">✕</button></div>
      <div class="hrow" style="margin-top:12px"><div class="dav">${esc(ini || "TF")}</div><div><div style="font-weight:600">${esc(who)}</div>
      <div style="font-size:12.5px;color:#C9D3E6">${admin ? "Administrator · " : ""}${ps.length} project${ps.length === 1 ? "" : "s"}</div></div></div></div>
    <div class="dnav">
      ${admin ? it("admin", "🛡", "Administrator", adminCount() ? `<span class="mbadge">${adminCount()}</span>` : "") : ""}${it("ask", "🤖", "Ask Tapeza")}${it("home", "🏠", "Home")}${it("map", "🗺", "Map")}${it("targets", "🎯", "Targets")}${it("record", "✏️", "Record and my records")}
      ${hd("Field work")}${it("plan", "🧭", "Plan the shortest route")}${it("peg", "📌", "Discovery peg – request a run")}${it("survey", "📡", "Geophysics survey lines")}${it("ruler", "📏", "Ruler")}
      ${it("stereo", "◎", "Stereonet of strike / dip")}${it("geo", "🪨", "Geology maps")}${it("offline", "⬇️", "Maps for offline use")}
      ${hd("Projects and team")}${it("projects", "📁", "Projects")}${it("send", "📤", "Send to the laptop", dirty ? `<span class="mbadge y">${dirty}</span>` : "")}
      ${it("msg", "💬", "Messages", unread ? `<span class="mbadge">${unread}</span>` : "")}${it("reports", "📄", "Reports")}${admin ? it("invite", "✉️", "Invite someone") + it("approve", "✅", "Approve an access request") : it("share", "🔗", "Share the app link")}
      ${hd("App")}${it("settings", "⚙️", "Settings")}${it("help", "❔", "How the app works")}
    </div>
    <div class="dfoot"><span>Tapeza Field ${VERSION} · developed by Martin January</span><a href="#" id="d-user">Switch user</a></div></aside>`;
  const D = $("#drawer"); D.classList.add("on"); const close = () => D.classList.remove("on");
  $("#dback").onclick = close; $("#dx").onclick = close;
  $("#d-user").onclick = e => { e.preventDefault(); close(); show("send"); toast("Sign out at the bottom of the project list, then sign in as the other person", 5000); };
  const go = {admin: () => openAdmin(), ask: () => openAsk(), home: () => show("home"), map: () => show("map"), targets: () => show("targets"), record: () => show("record"), plan: () => { show("targets"); planSheet(); },
    peg: () => { startGPS(); openPeg(); }, survey: () => openSurvey(), ruler: () => { show("map"); openRuler(); }, stereo: () => openStereonet(), geo: () => { show("map"); openGeology(); },
    offline: () => { show("help"); setTimeout(() => { const c = [...$$("#v-help .card")].find(x => /offline/i.test(x.textContent)); if (c) c.scrollIntoView({block: "start"}); }, 50); },
    projects: () => show("send"), send: () => { show("send"); sendToLaptop(true); }, msg: () => openChats(), reports: () => openReports(),
    invite: () => openInvite(), approve: () => openApprove(""), share: () => shareAppLink(), settings: () => show("help"), help: () => $("#b-guide").click()};
  $$("#drawer [data-mi]").forEach(b => b.onclick = () => { close(); setTimeout(go[b.dataset.mi], 120); });
}

// ------------------------------------------------------------------ GPS and compass
let watch = null, meDot = null, meAcc = null;
function startGPS() {
  if (watch !== null || !navigator.geolocation) { if (!navigator.geolocation) toast("This browser has no GPS access."); return; }
  watch = navigator.geolocation.watchPosition(onPos, e => { $("#gacc").textContent = e.code === 1 ? "GPS blocked" : "No GPS fix"; $("#gdot").style.background = "#D7263D";
    if (e.code === 1) toast("Allow location for Tapeza Field in the browser settings."); }, {enableHighAccuracy: true, maximumAge: 2000, timeout: 30000});
}
function coordTxt(lat, lon) {
  if (settings.coord === "ll") return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  const z = S.proj?.zone || null, [x, y, zz] = ll2utm(lat, lon, z);
  return `${Math.round(x)} E ${Math.round(y)} N` + (S.proj ? "" : ` (${zz}${lat < 0 ? "S" : "N"})`);
}
function onPos(p) {
  const c = p.coords;
  S.me = {lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, t: p.timestamp};
  $("#gacc").textContent = `±${Math.round(c.accuracy)} m`;
  $("#gdot").style.background = c.accuracy <= 8 ? "#00C853" : c.accuracy <= 25 ? "#FFB300" : "#D7263D";
  $("#gxy").textContent = coordTxt(c.latitude, c.longitude);
  const ll = [c.latitude, c.longitude];
  if (!meDot) { meAcc = L.circle(ll, {radius: c.accuracy, color: "#1E88E5", weight: 1, fillOpacity: 0.12}).addTo(G.me);
    meDot = L.circleMarker(ll, {radius: 8, color: "#fff", weight: 3, fillColor: "#1E88E5", fillOpacity: 1}).addTo(G.me); }
  else { meDot.setLatLng(ll); meAcc.setLatLng(ll).setRadius(c.accuracy); }
  if (S.follow) map.panTo(ll);
  updateNav();
  if (avgRun) avgRun.push(S.me);
  if (!APR.t || Date.now() - APR.t > 4000) { APR.t = Date.now(); approach(); }
}
function onOri(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) h = 360 - e.alpha;
  if (h != null) { const so = (screen.orientation && screen.orientation.angle) || 0; S.heading = (h + so + 360) % 360; updateNav(); }
}
function startCompass() {
  const add = () => { window.addEventListener("deviceorientationabsolute", onOri, true); window.addEventListener("deviceorientation", onOri, true); LS.set("compass", true); toast("Compass on – hold the phone flat"); };
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
    DeviceOrientationEvent.requestPermission().then(r => r === "granted" ? add() : toast("Compass not allowed")).catch(() => toast("Compass not available"));
  } else add();
}
$("#b-compass").onclick = startCompass;
if (LS.get("compass", false) && typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission !== "function") startCompass();

// ------------------------------------------------------------------ approach guide: as you come near, the nearest target to check
const APR = {t: 0, near: null, arrived: null, hideUntil: 0, others: null, othersAt: 0};
const APPROACH_M = 3000;
setInterval(() => { if (S.me && document.visibilityState === "visible" && Date.now() - APR.t > 4000) { APR.t = Date.now(); approach(); } }, 5000);
const prioW = p => ({1: 1, 2: 1.5, 3: 2})[p] || 2;      // a Priority 1 a little further away still comes first
function skipped(P) { const k = LS.get("skip_" + (P && P.id), null); return k && k.date === nowStamp().slice(0, 10) ? k.ids : []; }
function nearestToCheck(P, skip) {
  let best = null; const sk = skipped(P);
  for (const t of P.targets || []) {
    if (t.id === skip || sk.includes(t.id) || statusOf(t.id) !== "Not visited") continue;
    const [d, b] = distBrg([S.me.lat, S.me.lon], [t.lat, t.lon]), score = d * prioW(t.priority);
    if (!best || score < best.score) best = {t, d, b, score};
  }
  return best;
}
async function approach() {
  if (!S.me || S.me.acc > 100) return;
  const box = $("#apbox"); if (!box) return;
  const P = S.proj, hide = () => { box.style.display = "none"; };
  if (Date.now() < APR.hideUntil || (S.target && S.target.k === "s")) return hide();
  // arrived at the target being walked to
  if (S.target && S.target.k === "t") {
    const [d] = distBrg([S.me.lat, S.me.lon], [S.target.lat, S.target.lon]);
    if (d <= Math.max(15, S.me.acc) && APR.arrived !== S.target.id) { APR.arrived = S.target.id;
      try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
      toast(`You are at ${S.target.name} – tap Record`, 5000); }
    if (statusOf(S.target.id) === "Not visited") return hide();
  }
  const pn = P ? planNext(P) : null;
  const nb = pn || (P ? nearestToCheck(P, S.target && S.target.k === "t" ? S.target.id : null) : null);
  if (nb && (nb.d <= APPROACH_M || nb.n)) {
    if (APR.near !== P.id) { APR.near = P.id;
      try { navigator.vibrate && navigator.vibrate(200); } catch (e) {}
      toast(`You are near ${P.name} – nearest target to check: ${nb.t.id}, ${fmtDist(nb.d)} ${compass(nb.b)}`, 5000); }
    const done = S.target && S.target.k === "t" && statusOf(S.target.id) !== "Not visited";
    box.innerHTML = `<div class="grow"><div class="mute" style="font-size:12px">${done ? `${esc(S.target.id)} done · next` : ""}${nb.n ? `Route plan: stop ${nb.n} of ${nb.of}` : done ? "" : "Nearest target to check"}</div>
      <b>${esc(nb.t.id)}</b> <span style="color:${PCOL[nb.t.priority] || "#999"};font-weight:700;font-size:13px">● Priority ${esc(nb.t.priority)}</span>
      <div><b>${fmtDist(nb.d)}</b> <span class="mute">${compass(nb.b)}</span></div></div>
      <button class="btn sm pri" id="ap-go">Go</button><button class="btn sm" id="ap-no" title="Can't reach it">🚫</button><button class="btn sm" id="ap-x" aria-label="Hide">✕</button>`;
    box.style.display = S.target && !done ? "none" : "flex";
    $("#ap-go").onclick = () => { goTo("t", nb.t.id); approach(); };
    $("#ap-no").onclick = () => cantReach(nb.t.id);
    $("#ap-x").onclick = () => { APR.hideUntil = Date.now() + 10 * 60000; hide(); };
    return;
  }
  // not near this project: near another project on the phone?
  if (Date.now() - APR.othersAt > 60000) { APR.othersAt = Date.now(); APR.others = (await DB.all("projects")).filter(x => !P || x.id !== P.id); }
  const near = (APR.others || []).map(x => ({x, d: Math.min(...(x.targets || []).map(t => distBrg([S.me.lat, S.me.lon], [t.lat, t.lon])[0]), Infinity)}))
    .filter(o => o.d <= APPROACH_M).sort((a, b) => a.d - b.d)[0];
  if (near) {
    box.innerHTML = `<div class="grow"><div class="mute" style="font-size:12px">You are near another project</div><b>${esc(near.x.name)}</b> <span class="mute">${fmtDist(near.d)}</span></div>
      <button class="btn sm pri" id="ap-sw">Switch</button><button class="btn sm" id="ap-x" aria-label="Hide">✕</button>`;
    box.style.display = "flex";
    $("#ap-sw").onclick = async () => { await setProject(near.x.id); APR.near = null; approach(); };
    $("#ap-x").onclick = () => { APR.hideUntil = Date.now() + 10 * 60000; hide(); };
    return;
  }
  hide();
}

// ------------------------------------------------------------------ geophysics survey: lines and stations from the laptop's survey plan
const SVC = {survey: "#6A1B9A", infill: "#AB47BC", tie: "#00897B"};
const SVK = {survey: "main line", infill: "extra line", tie: "cross line"};
function svMode() { const P = S.proj, sv = P && P.survey; if (!sv) return null; const m = LS.get("svmode", "ground"); return sv[m] ? m : Object.keys(sv)[0]; }
function svDone(P) { return LS.get("svy_" + P.id, {}); }
function drawSurvey() {
  G.survey.clearLayers(); const P = S.proj, m = svMode(); if (!m || LS.get("svshow", true) === false) return;
  const sv = P.survey[m], done = svDone(P), z = map.getZoom();
  sv.lines.forEach(l => { L.polyline([l.a, l.b], {color: SVC[l.kind] || "#6A1B9A", weight: l.kind === "tie" ? 2 : 2.5, opacity: 0.85, dashArray: l.kind === "tie" ? "6 5" : null})
    .on("click", () => openSurvey(l.id)).addTo(G.survey);
    if (z >= 16) L.marker(l.a, {interactive: false, icon: L.divIcon({className: "", html: `<div style="font:700 10px sans-serif;color:${SVC[l.kind] || "#6A1B9A"};transform:translate(-50%,-120%);white-space:nowrap">${esc(l.id)}</div>`})}).addTo(G.survey); });
  if (z >= 17 && sv.stations) Object.values(sv.stations).forEach(st => st.forEach(([id, la, lo]) => { const d = done[id];
    L.circleMarker([la, lo], {radius: 3.5, weight: 1, color: "#fff", fillColor: d ? (d.status === "done" ? "#00A651" : "#8D6E63") : "#6A1B9A", fillOpacity: 0.9}).addTo(G.survey); }));
}
map.on("zoomend", () => S.proj && S.proj.survey && drawSurvey());
function offLine() {                                    // how far the walker is to the side of the survey line
  const l = (S.proj.survey[svMode()] || {lines: []}).lines.find(x => x.id === S.target.line); if (!l || !S.me) return "";
  const [d13, b13] = distBrg(l.a, [S.me.lat, S.me.lon]), b12 = distBrg(l.a, l.b)[1];
  const xt = Math.asin(Math.sin(d13 / 6371008.8) * Math.sin((b13 - b12) * Math.PI / 180)) * 6371008.8;
  return Math.abs(xt) < 2 ? " · on the line" : ` · ${Math.round(Math.abs(xt))} m ${xt > 0 ? "right" : "left"} of the line`;
}
function lineStations(m, l) { const sv = S.proj.survey[m]; return (sv.stations && sv.stations[l.id]) || [[l.id + "-A", ...l.a], [l.id + "-B", ...l.b]]; }
function openSurvey(focus) {
  const P = S.proj; if (!P || !P.survey) { openSheet(`<h2 style="margin:0 0 6px">Geophysics survey lines</h2><p class="mute">${P ? "This project has no survey plan yet. On the laptop: select the claim › More ▾ › Magnetic survey plan – the lines then come to the phone with the project." : "Load a project first."}</p>`); return; }
  const m = svMode(), sv = P.survey[m], done = svDone(P), modes = Object.keys(P.survey);
  const nst = l => lineStations(m, l), cnt = l => nst(l).filter(s => done[s[0]]).length;
  const tot = sv.lines.reduce((a, l) => a + nst(l).length, 0), dn = sv.lines.reduce((a, l) => a + cnt(l), 0);
  const ct = (la, lo) => coordTxt(la, lo);
  openSheet(`<h2 style="margin:0 0 4px">Geophysics survey lines</h2>
    ${modes.length > 1 ? `<div class="seg" id="sv-mode" style="margin:6px 0">${modes.map(k => `<button data-m="${k}" class="${k === m ? "on" : ""}">${k === "ground" ? "Walking (ground)" : "Drone"}</button>`).join("")}</div>` : ""}
    <div class="card"><b>${sv.lines.length} lines · ${sv.spacing ? sv.spacing + " m apart · " : ""}direction ${Math.round(sv.bt)}° true / ${Math.round(sv.bm)}° magnetic</b>
      <div class="mute" style="font-size:13px">Lines cross the main rock direction (${Math.round(sv.trend)}°)${sv.height ? ` · drone ${sv.height} m above ground` : ""} · made ${esc((sv.made || "").replace("T", " "))}${m === "ground" ? ` · stations done ${dn} of ${tot}` : ""}</div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="sv-show" ${LS.get("svshow", true) !== false ? "checked" : ""} style="width:auto"> Show the lines on the map</label></div>
    ${m === "ground" ? '<button class="btn pri" id="sv-next" style="width:100%;margin:8px 0">Walk – take me to the nearest station not done</button>' : '<p class="mute" style="font-size:13px">Drone lines: load Survey_plan_drone.kml into the flight app (UgCS, DJI Pilot 2). Here you can check them on the ground.</p>'}
    <div class="list" id="sv-list">${sv.lines.map(l => `<div class="it" id="svl-${esc(l.id)}" style="align-items:flex-start${l.id === focus ? ";background:#F3EAF7" : ""}"><div class="pill" style="background:${SVC[l.kind] || "#6A1B9A"};font-size:11px">${esc(l.id.replace(/^L0*/, "L"))}</div>
      <div class="grow"><b>${esc(l.id)}</b> <span class="mute">${esc(SVK[l.kind] || l.kind)}${l.sortie ? " · flight " + l.sortie : ""} · ${fmtDist(l.len)}</span>
        <div style="font-size:13px">Start ${esc(ct(l.a[0], l.a[1]))}<br>End ${esc(ct(l.b[0], l.b[1]))}</div>
        <div class="mute" style="font-size:13px">Direction ${Math.round(l.bt)}° true (${compass(l.bt)}) · ${Math.round(l.bm)}° magnetic on the compass${m === "ground" ? ` · ${cnt(l)}/${nst(l).length} stations done` : ""}</div></div>
      <button class="btn sm ${m === "ground" ? "pri" : ""}" data-svgo="${esc(l.id)}">${m === "ground" ? "Walk" : "Go to start"}</button></div>`).join("")}</div>`);
  $$("#sv-mode [data-m]").forEach(b => b.onclick = () => { LS.set("svmode", b.dataset.m); drawSurvey(); openSurvey(); });
  $("#sv-show").onchange = e => { LS.set("svshow", e.target.checked); drawSurvey(); };
  if ($("#sv-next")) $("#sv-next").onclick = () => walkLine(null);
  $$("#sv-list [data-svgo]").forEach(b => b.onclick = () => m === "ground" ? walkLine(b.dataset.svgo) : goPoint(sv.lines.find(x => x.id === b.dataset.svgo)));
  if (focus) setTimeout(() => { const e = $("#svl-" + focus); if (e) e.scrollIntoView({block: "center"}); }, 50);
}
function goPoint(l) { S.target = {k: "s", id: l.id + " start", line: null, lat: l.a[0], lon: l.a[1], name: `Start of ${l.id} – then fly ${Math.round(l.bt)}°`};
  $("#navbox").classList.add("on"); closeSheet(); show("map"); startGPS(); updateNav(); approach(); }
function walkLine(lineId) {
  const P = S.proj, m = "ground", sv = P.survey[m], done = svDone(P); if (!sv) return;
  const here = S.me ? [S.me.lat, S.me.lon] : null;
  let pick = null;
  for (const l of sv.lines) { if (lineId && l.id !== lineId) continue;
    let st = lineStations(m, l).filter(s => !done[s[0]]); if (!st.length) continue;
    if (here) { const dA = distBrg(here, [st[0][1], st[0][2]])[0], dB = distBrg(here, [st[st.length - 1][1], st[st.length - 1][2]])[0];
      if (dB < dA) st = st.slice().reverse();                       // start from the nearer end
      const d = Math.min(dA, dB); if (!pick || d < pick.d) pick = {l, st, d}; }
    else if (!pick) pick = {l, st, d: 0}; }
  if (!pick) { toast(lineId ? `${lineId}: every station is done` : "Every station is done 🎉"); return; }
  S.walk = {line: pick.l.id, order: pick.st.map(s => s[0])};
  goStation(pick.l, pick.st[0]);
}
function goStation(l, s) {
  const left = S.walk ? S.walk.order.filter(id => !svDone(S.proj)[id]).length : 0;
  S.target = {k: "s", id: s[0], line: l.id, lat: s[1], lon: s[2], name: `Station ${s[0]} · ${left} left on ${l.id} · walk ${Math.round(l.bt)}°/${Math.round((l.bt + 180) % 360)}°`};
  $("#navbox").classList.add("on"); closeSheet(); show("map"); startGPS(); updateNav(); approach();
  if (map.getZoom() < 17) map.setView([s[1], s[2]], 18);
}
function stationDone(status, note) {
  const P = S.proj, t = S.target; if (!P || !t || t.k !== "s") return;
  if (!t.line) { S.target = null; $("#navbox").classList.remove("on"); return; }      // a drone line start: nothing to record
  const D = svDone(P); D[t.id] = {line: t.line, status, note: note || "", lat: S.me ? +S.me.lat.toFixed(7) : t.lat, lon: S.me ? +S.me.lon.toFixed(7) : t.lon,
    acc: S.me ? Math.round(S.me.acc) : "", t: nowStamp()};
  LS.set("svy_" + P.id, D); markDirty(P.id); drawSurvey();
  const sv = P.survey.ground, l = sv.lines.find(x => x.id === t.line);
  const nextId = S.walk && S.walk.line === t.line ? S.walk.order.find(id => !D[id]) : null;
  if (nextId) { const s = lineStations("ground", l).find(x => x[0] === nextId); toast(status === "done" ? `✓ ${t.id}` : `Skipped ${t.id}`, 1200); goStation(l, s); return; }
  toast(`${t.line} finished – going to the nearest line not done`, 3000); setTimeout(() => walkLine(null), 300);
}

// ------------------------------------------------------------------ measure strike and dip with the phone (lay it on the surface)
const CL = {on: false, buf: [], cb: null};
function declination() { const P = S.proj, sv = P && P.survey; const d = sv && (sv.ground || sv.drone) && (sv.ground || sv.drone).decl;
  const own = LS.get("decl", null); return own != null ? own : (Number.isFinite(d) ? d : null); }
function clinoRead(e) {
  let a = e.alpha, b = e.beta, g = e.gamma; if (b == null || g == null) return;
  if (typeof e.webkitCompassHeading === "number") a = 360 - e.webkitCompassHeading; else if (!e.absolute && e.type !== "deviceorientationabsolute") a = null;
  const r = Math.PI / 180, cb = Math.cos(b * r), sb = Math.sin(b * r), cg = Math.cos(g * r), sg = Math.sin(g * r);
  const dip = Math.acos(Math.min(1, Math.abs(cb * cg))) / r;                   // the screen's tilt from level
  let dd = null;
  if (a != null) { const ca = Math.cos(a * r), sa = Math.sin(a * r);
    let nx = ca * sg + sa * sb * cg, ny = sa * sg - ca * sb * cg, nz = cb * cg;     // the screen's normal: east, north, up
    if (nz < 0) { nx = -nx; ny = -ny; }
    dd = ((Math.atan2(nx, ny) / r) + 360 + (declination() || 0)) % 360; }
  CL.last = {dip, dd, t: Date.now()}; CL.buf.push(CL.last); if (CL.buf.length > 40) CL.buf.shift();
  clinoShow();
}
function clinoAvg() {
  const B = CL.buf.filter(x => Date.now() - x.t < 2000 && x.dd != null); if (B.length < 5) return null;
  const sx = B.reduce((a, x) => a + Math.sin(x.dd * Math.PI / 180), 0), sy = B.reduce((a, x) => a + Math.cos(x.dd * Math.PI / 180), 0);
  const dd = ((Math.atan2(sx, sy) * 180 / Math.PI) + 360) % 360, dip = B.reduce((a, x) => a + x.dip, 0) / B.length;
  const spread = Math.max(...B.map(x => Math.min(Math.abs(x.dd - dd), 360 - Math.abs(x.dd - dd))), ...B.map(x => Math.abs(x.dip - dip)));
  return {dd: Math.round(dd), dip: Math.round(dip), strike: Math.round((dd + 270) % 360), spread: Math.round(spread), n: B.length};
}
function clinoShow() {
  if (!$("#cl-dip")) return; const v = CL.last; if (!v) return;
  $("#cl-dip").textContent = Math.round(v.dip) + "°"; $("#cl-dd").textContent = v.dd == null ? "no compass" : String(Math.round(v.dd)).padStart(3, "0") + "° " + compass(v.dd);
  $("#cl-strike").textContent = v.dd == null ? "–" : String(Math.round((v.dd + 270) % 360)).padStart(3, "0") + "°";
  const av = clinoAvg(); if (av) CL.avg = av; $("#cl-steady").textContent = !av ? "Hold the phone still on the surface…" : av.spread <= 3 ? "Steady ✓ – tap Use" : `Moving (±${av.spread}°) – hold still`;
  $("#cl-steady").style.color = av && av.spread <= 3 ? "#1B7F4B" : "#B5651D"; $("#cl-use").disabled = !av;
}
async function openClino(cb) {
  CL.cb = cb; CL.buf = []; CL.avg = null; CL.last = null;
  try { if (/iPhone|iPad|iPod/.test(navigator.userAgent) && typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) {
    const r = await DeviceOrientationEvent.requestPermission(); if (r !== "granted") return toast("Allow motion and orientation for the phone measurement (Settings › Safari)"); } } catch (e) {}
  const dec = declination(), bg = $("#clino");
  bg.innerHTML = `<div class="in"><h2 style="margin:0 0 4px">Measure with the phone</h2>
    <p class="mute" style="margin-top:0;font-size:13.5px">Lay the back of the phone flat on the rock surface (vein, joint, bedding). Keep it away from the vehicle, hammers and magnetic rock.</p>
    <div class="grid3" style="text-align:center;margin:10px 0"><div><div class="mute">Dip</div><div id="cl-dip" style="font-size:30px;font-weight:700">–</div></div>
      <div><div class="mute">Dips towards</div><div id="cl-dd" style="font-size:20px;font-weight:700;margin-top:6px">–</div></div>
      <div><div class="mute">Strike</div><div id="cl-strike" style="font-size:24px;font-weight:700;margin-top:3px">–</div></div></div>
    <div id="cl-steady" style="text-align:center;font-weight:650;margin-bottom:8px">Hold the phone still on the surface…</div>
    <label style="font-size:13.5px">Compass correction (declination) °<input id="cl-dec" type="number" step="0.1" value="${dec ?? ""}" placeholder="e.g. -12"></label>
    <p class="mute" style="font-size:12.5px;margin:4px 0 8px">${dec != null ? "From this project's survey plan, or as you set it." : "Not set: readings are against magnetic north. Tapeza's survey plan gives about −12° around Bulawayo."} Check against a compass now and then.</p>
    <div class="row" style="gap:8px"><button class="btn pri grow" id="cl-use" disabled>Use this reading</button><button class="btn" id="cl-x">Cancel</button></div></div>`;
  bg.style.display = "flex"; CL.on = true;
  $("#cl-dec").onchange = e => { const v = parseFloat(e.target.value); LS.set("decl", Number.isFinite(v) ? v : null); CL.buf = []; };
  const stop = () => { CL.on = false; bg.style.display = "none"; window.removeEventListener("deviceorientationabsolute", clinoRead, true); window.removeEventListener("deviceorientation", clinoRead, true); };
  window.addEventListener("deviceorientationabsolute", clinoRead, true); window.addEventListener("deviceorientation", clinoRead, true);
  $("#cl-x").onclick = stop;
  $("#cl-use").onclick = () => { const av = clinoAvg() || CL.avg; if (!av) return; stop(); try { navigator.vibrate && navigator.vibrate(80); } catch (e) {} CL.cb && CL.cb(av); };
  setTimeout(() => { if (CL.on && !CL.last) $("#cl-steady").textContent = "No tilt sensor answer – this phone or browser may not allow it. Type the reading instead."; }, 3000);
}

// ------------------------------------------------------------------ ruler: on the map (tap points) and on the screen (mm)
const RU = {pts: [], lay: null};
function openRuler() {
  openSheet(`<h2 style="margin:0 0 6px">Ruler</h2>
    <div class="list"><button class="opt" id="ru-map" style="width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left"><span class="ic">🗺</span><div class="grow"><b>Measure on the map</b><div class="mute" style="font-size:13px">Tap points: distance, direction, and the area when you close the shape</div></div></button>
      <button class="opt" id="ru-walk" style="width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left"><span class="ic">🚶</span><div class="grow"><b>Measure by walking (GPS)</b><div class="mute" style="font-size:13px">Mark a start, walk, read the distance and direction</div></div></button>
      <button class="opt" id="ru-scr" style="width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left"><span class="ic">📏</span><div class="grow"><b>Ruler on the screen</b><div class="mute" style="font-size:13px">Millimetres, for vein width, grain size and samples</div></div></button></div>`);
  $("#ru-map").onclick = rulerMap; $("#ru-walk").onclick = rulerWalk; $("#ru-scr").onclick = rulerScreen;
}
function rulerBar(html) { const b = $("#rubar"); b.innerHTML = html; b.style.display = "flex"; }
function rulerStop() { map.off("click", rulerClick); if (RU.lay) map.removeLayer(RU.lay); RU.lay = null; RU.pts = []; RU.walk = null; $("#rubar").style.display = "none"; }
function rulerClick(e) { RU.pts.push([e.latlng.lat, e.latlng.lng]); rulerDraw(); }
function polyArea(pts) {                                  // m², on a local flat projection
  const la0 = pts[0][0] * Math.PI / 180, R = 6371008.8, xy = pts.map(p => [p[1] * Math.PI / 180 * R * Math.cos(la0), p[0] * Math.PI / 180 * R]);
  let a = 0; for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; }
function rulerDraw() {
  RU.lay.clearLayers(); const P = RU.pts; let tot = 0;
  P.forEach(p => L.circleMarker(p, {radius: 5, color: "#fff", weight: 2, fillColor: "#E65100", fillOpacity: 1}).addTo(RU.lay));
  if (P.length > 1) L.polyline(P, {color: "#E65100", weight: 3}).addTo(RU.lay);
  for (let i = 1; i < P.length; i++) tot += distBrg(P[i - 1], P[i])[0];
  const last = P.length > 1 ? distBrg(P[P.length - 2], P[P.length - 1]) : null;
  const closed = P.length > 2 && RU.closed;
  if (closed) L.polygon(P, {color: "#E65100", weight: 2, fillOpacity: 0.15}).addTo(RU.lay);
  rulerBar(`<div class="grow"><b>${P.length < 2 ? "Tap the map to add points" : fmtDist(tot + (closed ? distBrg(P[P.length - 1], P[0])[0] : 0))}</b>
    <div class="mute" style="font-size:12.5px">${last ? `last piece ${fmtDist(last[0])} towards ${Math.round(last[1])}° ${compass(last[1])}` : ""}${closed ? ` · area ${(polyArea(P) / 10000).toFixed(2)} ha (${Math.round(polyArea(P)).toLocaleString()} m²)` : ""}</div></div>
    <button class="btn sm" id="ru-undo">Undo</button>${P.length > 2 ? `<button class="btn sm" id="ru-close">${closed ? "Open" : "Area"}</button>` : ""}<button class="btn sm pri" id="ru-done">Done</button>`);
  $("#ru-undo").onclick = () => { RU.pts.pop(); RU.closed = false; rulerDraw(); };
  if ($("#ru-close")) $("#ru-close").onclick = () => { RU.closed = !RU.closed; rulerDraw(); };
  $("#ru-done").onclick = rulerStop;
}
function rulerMap() { rulerStop(); closeSheet(); show("map"); RU.lay = L.layerGroup().addTo(map); RU.closed = false; map.on("click", rulerClick); rulerDraw(); }
function rulerWalk() {
  rulerStop(); closeSheet(); show("map"); startGPS(); RU.lay = L.layerGroup().addTo(map);
  const tick = () => { if (!RU.walk) return;
    if (!RU.walk.a) { rulerBar(`<div class="grow"><b>Stand at the start point</b><div class="mute" style="font-size:12.5px">${S.me ? `GPS ±${Math.round(S.me.acc)} m` : "waiting for GPS"}</div></div><button class="btn sm pri" id="ru-a">Mark start</button><button class="btn sm" id="ru-done">Done</button>`);
      $("#ru-a").onclick = () => { if (!S.me) return toast("No GPS fix yet"); RU.walk.a = [S.me.lat, S.me.lon, S.me.acc]; tick(); }; }
    else { const [d, b] = S.me ? distBrg(RU.walk.a, [S.me.lat, S.me.lon]) : [0, 0];
      RU.lay.clearLayers(); L.circleMarker(RU.walk.a, {radius: 6, color: "#fff", weight: 2, fillColor: "#E65100", fillOpacity: 1}).addTo(RU.lay);
      if (S.me) L.polyline([RU.walk.a, [S.me.lat, S.me.lon]], {color: "#E65100", weight: 3, dashArray: "6 5"}).addTo(RU.lay);
      rulerBar(`<div class="grow"><b>${fmtDist(d)}</b> <span class="mute">towards ${Math.round(b)}° ${compass(b)}</span><div class="mute" style="font-size:12.5px">± about ${Math.round((RU.walk.a[2] || 5) + (S.me ? S.me.acc : 5))} m from GPS</div></div><button class="btn sm" id="ru-a2">New start</button><button class="btn sm pri" id="ru-done">Done</button>`);
      $("#ru-a2").onclick = () => { RU.walk.a = null; tick(); }; }
    $("#ru-done").onclick = rulerStop; };
  RU.walk = {a: null, timer: setInterval(() => RU.walk ? tick() : null, 1000)}; tick();
}
function rulerScreen() {
  closeSheet(); const pxmm = LS.get("pxmm", null) || (96 / 25.4) * (window.devicePixelRatio > 2 ? 1.02 : 1), bg = $("#clino");
  const draw = k => { const w = Math.min(window.innerWidth - 20, 400), mm = Math.floor((w - 20) / k);
    let t = ""; for (let i = 0; i <= mm; i++) { const h = i % 10 === 0 ? 34 : i % 5 === 0 ? 24 : 14;
      t += `<line x1="${10 + i * k}" y1="0" x2="${10 + i * k}" y2="${h}" stroke="#1F3864" stroke-width="${i % 10 === 0 ? 1.6 : 1}"/>` + (i % 10 === 0 ? `<text x="${10 + i * k}" y="50" font-size="12" text-anchor="middle" fill="#1F3864">${i / 10}</text>` : ""); }
    return `<svg width="${w}" height="58" style="display:block;background:#FFF8E1;border-radius:6px">${t}</svg>`; };
  const ui = k => { bg.innerHTML = `<div class="in" style="background:#fff"><h2 style="margin:0 0 4px">Ruler (cm)</h2>${draw(k)}
    <p class="mute" style="font-size:13px">Lay the sample against the top edge of the screen. Screens differ: check it once with a bank card (85.6 mm wide).</p>
    <label style="font-size:13.5px">Card check: stretch the bar to the card's width<input id="rs-k" type="range" min="2" max="9" step="0.01" value="${k}"></label>
    <div style="height:14px;width:${85.6 * k}px;background:#1F3864;border-radius:3px;margin:6px 0 10px"></div>
    <div class="row" style="gap:8px"><button class="btn pri grow" id="rs-save">Save the card check</button><button class="btn" id="rs-x">Close</button></div></div>`;
    $("#rs-k").oninput = e => ui(+e.target.value); $("#rs-save").onclick = () => { LS.set("pxmm", k); toast("Ruler set for this phone"); };
    $("#rs-x").onclick = () => bg.style.display = "none"; };
  ui(pxmm); bg.style.display = "flex";
}

// ------------------------------------------------------------------ keep the screen on while guiding (a web app stops GPS when the screen locks)
const WL = {lock: null};
async function keepAwake(on) {
  if (LS.get("awake", true) === false) on = false;
  try { if (on && !WL.lock && navigator.wakeLock) { WL.lock = await navigator.wakeLock.request("screen"); WL.lock.addEventListener("release", () => WL.lock = null); }
    else if (!on && WL.lock) { await WL.lock.release(); WL.lock = null; } } catch (e) {}
}
const guiding = () => !!(S.target || (RU && RU.walk) || DR);
setInterval(() => keepAwake(guiding()), 3000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { WL.lock = null; keepAwake(guiding()); } });

// ------------------------------------------------------------------ route planning: the shortest walk through the targets
const PLAN = {layer: null};
function tourOrder(start, pts, back) {              // nearest neighbour, then 2-opt and or-opt; distances in metres, straight line
  const n = pts.length; if (!n) return [];
  const all = [start, ...pts], D = all.map(a => all.map(b => distBrg(a, b)[0]));
  let tour = [], left = new Set(pts.map((_, i) => i + 1)), cur = 0;
  while (left.size) { let bi = null; for (const j of left) if (bi == null || D[cur][j] < D[cur][bi]) bi = j; tour.push(bi); left.delete(bi); cur = bi; }
  const len = t => { let s = D[0][t[0]]; for (let i = 1; i < t.length; i++) s += D[t[i - 1]][t[i]]; return s + (back ? D[t[t.length - 1]][0] : 0); };
  let improved = true, guard = 0;
  while (improved && guard++ < 200) { improved = false;
    for (let i = 0; i < n - 1; i++) for (let k = i + 1; k < n; k++) {
      const t2 = tour.slice(0, i).concat(tour.slice(i, k + 1).reverse(), tour.slice(k + 1));
      if (len(t2) < len(tour) - 0.5) { tour = t2; improved = true; } }
    for (let i = 0; i < n; i++) for (let j = 0; j <= n; j++) {         // move one stop elsewhere
      if (j === i || j === i + 1) continue; const t2 = tour.slice(), [x] = t2.splice(i, 1); t2.splice(j > i ? j - 1 : j, 0, x);
      if (len(t2) < len(tour) - 0.5) { tour = t2; improved = true; } } }
  return tour.map(i => i - 1);
}
function planSheet() {
  const P = S.proj; if (!P || !(P.targets || []).length) return toast("Load a project with targets first");
  const st = LS.get("plancfg", {which: "p12", order: "short", back: true, speed: 4, stop: 15});
  openSheet(`<h2 style="margin:0 0 6px">Plan the route</h2>
    <p class="mute" style="margin-top:0">The shortest order to walk through the targets you have not checked yet, from where you are now.</p>
    <label class="f">Which targets</label><div class="seg" id="pl-which"><button data-v="p1">Priority 1</button><button data-v="p12">Priority 1 and 2</button><button data-v="all">All</button></div>
    <label class="f">Order</label><div class="seg" id="pl-order"><button data-v="short">Shortest overall</button><button data-v="prio">Priority 1 first</button></div>
    <label class="f">End</label><div class="seg" id="pl-back"><button data-v="1">Back to the start (vehicle)</button><button data-v="0">At the last target</button></div>
    <div class="row" style="gap:10px;margin-top:8px"><label class="grow">Walking speed (km/h)<input id="pl-sp" type="number" min="1" max="8" step="0.5" value="${st.speed}"></label>
      <label class="grow">Minutes at each target<input id="pl-st" type="number" min="0" max="120" step="5" value="${st.stop}"></label></div>
    <button class="btn pri" id="pl-go" style="width:100%;margin-top:12px">Plan</button><div id="pl-out"></div>`);
  const seg = (id, key) => { $$(`#${id} button`).forEach(b => { b.classList.toggle("on", String(st[key]) === b.dataset.v || (key === "back" && String(+st.back) === b.dataset.v));
    b.onclick = () => { st[key] = key === "back" ? b.dataset.v === "1" : b.dataset.v; seg(id, key); }; }); };
  seg("pl-which", "which"); seg("pl-order", "order"); seg("pl-back", "back");
  $("#pl-go").onclick = () => { st.speed = +$("#pl-sp").value || 4; st.stop = +$("#pl-st").value || 0; LS.set("plancfg", st); makePlan(st); };
}
function makePlan(st, only) {
  const P = S.proj, me = S.me ? [S.me.lat, S.me.lon] : null, sk = skipped(P);
  const cl = P.claim && P.claim.length ? P.claim : null;
  const start = me || (cl ? [cl.reduce((a, c) => a + c[0], 0) / cl.length, cl.reduce((a, c) => a + c[1], 0) / cl.length] : [P.targets[0].lat, P.targets[0].lon]);
  const T = P.targets.filter(t => statusOf(t.id) === "Not visited" && !sk.includes(t.id) &&
    (only ? only.includes(t.id) : (st.which === "all" || (st.which === "p1" ? +t.priority === 1 : +t.priority <= 2))));
  if (!T.length) { if ($("#pl-out")) $("#pl-out").innerHTML = '<p class="mute">No unchecked targets in that group.</p>'; return null; }
  let order;
  if (st.order === "prio") { order = []; let from = start;
    for (const pr of [...new Set(T.map(t => +t.priority))].sort()) { const g = T.filter(t => +t.priority === pr);
      const o = tourOrder(from, g.map(t => [t.lat, t.lon]), false).map(i => g[i]); order.push(...o); from = [o[o.length - 1].lat, o[o.length - 1].lon]; } }
  else order = tourOrder(start, T.map(t => [t.lat, t.lon]), st.back).map(i => T[i]);
  const legs = []; let prev = start, tot = 0;
  for (const t of order) { const [d, b] = distBrg(prev, [t.lat, t.lon]); tot += d; legs.push({t, d, b, cum: tot}); prev = [t.lat, t.lon]; }
  const back = st.back ? distBrg(prev, start)[0] : 0; tot += back;
  const hrs = tot / 1000 / st.speed + order.length * st.stop / 60;
  const plan = {pid: P.id, ids: order.map(t => t.id), start, back: st.back, made: nowStamp(), km: tot / 1000, hrs};
  LS.set("plan_" + P.id, plan); drawPlan(plan);
  if (!$("#pl-out")) return {plan, order, legs, tot, hrs};
  $("#pl-out").innerHTML = `<div class="card" style="margin-top:10px"><b>${order.length} targets · ${fmtDist(tot)} walking · about ${hrs < 1 ? Math.round(hrs * 60) + " min" : hrs.toFixed(1) + " h"}</b>
    <div class="mute" style="font-size:12.5px">${st.speed} km/h and ${st.stop} min at each target. Straight-line distances on the ground – allow extra for hills, rivers and fences.${me ? "" : " No GPS fix: starting from the claim centre."}</div></div>
    <div class="list">${legs.map((l, i) => `<div class="it"><div class="pill" style="background:${PCOL[l.t.priority] || "#999"}">${i + 1}</div>
      <div class="grow"><b>${esc(l.t.id)}</b> <span class="mute">P${esc(l.t.priority)}</span><div class="mute" style="font-size:13px">${fmtDist(l.d)} ${compass(l.b)}${l.d > 3000 ? " – drive this leg" : ""} · ${fmtDist(l.cum)} so far</div></div></div>`).join("")}
      ${st.back ? `<div class="it"><div class="pill" style="background:#1F3864">↩</div><div class="grow">Back to the start <span class="mute">${fmtDist(back)}</span></div></div>` : ""}</div>
    <button class="btn pri" id="pl-start" style="width:100%;margin-top:10px">Start – guide me to ${esc(order[0].id)}</button>
    <button class="btn" id="pl-clear" style="width:100%;margin-top:6px">Clear the plan</button>`;
  $("#pl-start").onclick = () => { goTo("t", order[0].id); };
  $("#pl-clear").onclick = () => { LS.set("plan_" + P.id, null); drawPlan(null); closeSheet(); };
  return {plan, order, legs, tot, hrs};
}
// ---- a target cannot be reached: skip it (today) or record it as no access, and recalculate the route
const NOACCESS = ["Fence or private land", "River or flooding", "Thick bush", "Steep or unsafe ground", "Permission refused", "Other"];
function cantReach(id) {
  const P = S.proj; if (!P || !id) return;
  openSheet(`<h2 style="margin:0 0 6px">Can't reach ${esc(id)}?</h2>
    <p class="mute" style="margin-top:0">Tapeza will work out the route again from where you are, without ${esc(id)}.</p>
    <div class="chips" id="na-why">${NOACCESS.map((r, i) => `<label><input type="radio" name="naw" value="${esc(r)}" ${i ? "" : "checked"}><span>${esc(r)}</span></label>`).join("")}</div>
    <button class="btn pri" id="na-skip" style="width:100%;margin-top:12px">Skip it today and recalculate</button>
    <button class="btn" id="na-rec" style="width:100%;margin-top:6px">Record it as no access, then recalculate</button>
    <p class="mute" style="font-size:12.5px">Skip: it comes back tomorrow. Record: the administrator sees it as "Dropped (access or permission)" with your reason.</p>`);
  const why = () => (document.querySelector('input[name="naw"]:checked') || {}).value || "";
  $("#na-skip").onclick = () => { const k = {date: nowStamp().slice(0, 10), ids: [...skipped(P), id]}; LS.set("skip_" + P.id, k); closeSheet(); replan(id, why()); };
  $("#na-rec").onclick = () => { closeSheet(); APR.replanAfter = {id, why: why()}; openForm("check", null, id, null);
    const reason = why();
    setTimeout(() => { const b = document.querySelector('[data-st="Dropped (access or permission)"]'); if (b) b.click();
      const nt = $("#f-notes"); if (nt && !nt.value) nt.value = "No access: " + reason; }, 300); };
}
function replan(from, why) {
  const P = S.proj; if (!P) return; S.target = null; $("#navbox").classList.remove("on");
  const old = LS.get("plan_" + P.id, null);
  if (old) {
    const keep = old.ids.filter(x => x !== from);
    const r = makePlan(Object.assign({}, LS.get("plancfg", {speed: 4, stop: 15}), {back: old.back, order: "short"}), keep);
    if (!r) { toast("No targets left in today's plan"); return; }
    toast(`Route recalculated without ${from}${why ? " (" + why.toLowerCase() + ")" : ""}: next ${r.order[0].id}, ${fmtDist(r.legs[0].d)} ${compass(r.legs[0].b)} · ${fmtDist(r.tot)} left`, 6000);
    goTo("t", r.order[0].id);
  } else {
    const nb = S.me ? nearestToCheck(P, from) : null;
    if (nb) { toast(`Skipped ${from}. Nearest target to check: ${nb.t.id}, ${fmtDist(nb.d)} ${compass(nb.b)}`, 6000); goTo("t", nb.t.id); }
    else toast(`Skipped ${from}`);
  }
}
function drawPlan(plan) {
  if (PLAN.layer) { map.removeLayer(PLAN.layer); PLAN.layer = null; }
  const P = S.proj; if (!plan || !P || plan.pid !== P.id) return;
  const pts = [plan.start, ...plan.ids.map(id => { const t = P.targets.find(x => x.id === id); return t ? [t.lat, t.lon] : null; }).filter(Boolean)];
  if (plan.back) pts.push(plan.start);
  PLAN.layer = L.featureGroup([L.polyline(pts, {color: "#6A1B9A", weight: 3, dashArray: "8 6", opacity: 0.9}),
    ...plan.ids.map((id, i) => { const t = P.targets.find(x => x.id === id); return t ? L.marker([t.lat, t.lon], {interactive: false,
      icon: L.divIcon({className: "", html: `<div style="background:#6A1B9A;color:#fff;border-radius:10px;font:700 11px sans-serif;padding:1px 5px;transform:translate(8px,-18px)">${i + 1}</div>`})}) : null; }).filter(Boolean)]).addTo(map);
}
function planNext(P) {                              // the next unchecked target in today's plan, if there is a plan
  const plan = P && LS.get("plan_" + P.id, null); if (!plan) return null;
  const sk = skipped(P), left = plan.ids.filter(id => statusOf(id) === "Not visited" && !sk.includes(id));
  if (!left.length) return null; const t = P.targets.find(x => x.id === left[0]); if (!t) return null;
  const [d, b] = distBrg([S.me.lat, S.me.lon], [t.lat, t.lon]);
  return {t, d, b, n: plan.ids.length - left.length + 1, of: plan.ids.length};
}
$("#b-plan").onclick = planSheet;
$("#b-ruler").onclick = openRuler;
$("#b-awake").checked = LS.get("awake", true) !== false; $("#b-awake").onchange = e => { LS.set("awake", e.target.checked); keepAwake(guiding()); };
$("#b-survey").onclick = () => openSurvey();
$("#b-survey2").onclick = () => openSurvey();

// ------------------------------------------------------------------ navigation to a target / collar
function itemById(k, id) {
  const P = S.proj; if (!P) return null;
  return k === "t" ? P.targets.find(t => t.id === id) : k === "c" ? P.collars.find(c => c.id === id)
    : (P.pegs || []).concat(P.mines || []).find(x => x.id === id);
}
function goTo(k, id) {
  const it = itemById(k, id); if (!it) return;
  S.target = {k, id, lat: it.lat, lon: it.lon, name: k === "c" ? `Collar ${it.id}` : k === "t" ? `Target ${it.id}` : it.id};
  $("#navbox").classList.add("on"); show("map"); closeSheet();
  startGPS(); updateNav(); setTimeout(approach, 0);
  if (S.me) map.fitBounds(L.latLngBounds([[S.me.lat, S.me.lon], [it.lat, it.lon]]).pad(0.3)); else map.setView([it.lat, it.lon], 17);
}
function updateNav() {
  G.line.clearLayers();
  if (!S.target) return;
  $("#navname").textContent = S.target.name;
  if (!S.me) { $("#navdist").textContent = "Waiting for GPS"; $("#navbrg").textContent = ""; return; }
  const [d, b] = distBrg([S.me.lat, S.me.lon], [S.target.lat, S.target.lon]);
  $("#navdist").textContent = fmtDist(d);
  $("#navbrg").textContent = `Bearing ${Math.round(b)}° ${compass(b)}` + (d < Math.max(S.target.k === "s" ? 4 : 10, S.me.acc) ? " · you are there" : "")
    + (S.target.k === "s" && S.target.line ? offLine() : "");
  $("#nav-rec").textContent = S.target.k === "s" ? "Done ✓ next" : "Record";
  if (S.target.k === "s" && d < Math.max(4, S.me.acc) && S.target.buzz !== S.target.id) { S.target.buzz = S.target.id; try { navigator.vibrate && navigator.vibrate(150); } catch (e) {} }
  const rot = S.heading == null ? b : b - S.heading;
  $("#arrg").setAttribute("transform", `rotate(${rot} 50 50)`);
  $("#hdgtxt").textContent = S.heading == null ? "north up" : `facing ${Math.round(S.heading)}°`;
  L.polyline([[S.me.lat, S.me.lon], [S.target.lat, S.target.lon]], {color: "#D7263D", weight: 2, dashArray: "6 6"}).addTo(G.line);
}
$("#nav-cant").onclick = () => { if (S.target && S.target.k === "t") cantReach(S.target.id);
  else if (S.target && S.target.k === "s") { const why = prompt("Station skipped – why? (e.g. fence, river, power line)", "") ; if (why !== null) stationDone("skipped", why); } };
$("#nav-stop").onclick = () => { S.target = null; $("#navbox").classList.remove("on"); G.line.clearLayers(); };
$("#nav-rec").onclick = () => { if (!S.target) return; if (S.target.k === "s") return stationDone("done"); openForm(S.target.k === "t" ? "check" : "peg", null, S.target.k === "t" ? S.target.id : null, S.target.k === "c" ? S.target.id : null); };
$("#nav-info").onclick = () => S.target && (S.target.k === "s" ? openSurvey(S.target.line) : showItem(S.target.k, S.target.id));

// ------------------------------------------------------------------ views
function show(v) {
  $$("section.view").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  if (v === "map") setTimeout(() => map.invalidateSize(), 50);
  if (v === "targets") renderTargets();
  if (v === "record") { renderTiles(); renderRecords(); }
  if (v === "send") renderSend();
  if (v === "home") renderHome();
  $("#top").classList.toggle("home", v === "home");
}
$$("#nav button").forEach(b => b.onclick = () => b.dataset.v === "menu" ? openMenu() : show(b.dataset.v));

// ------------------------------------------------------------------ sheet (dialogs)
const sheet = $("#sheet"), sheetin = $("#sheetin");
function openSheet(html) {
  sheetin.innerHTML = '<button class="x" id="sheetx" aria-label="Close">✕</button><div class="grab"></div>' + html;
  if (!sheet.classList.contains("on")) { try { history.pushState({sheet: 1}, ""); } catch (e) {} }
  sheet.classList.add("on"); sheetin.scrollTop = 0; $("#sheetx").onclick = () => closeSheet();
}
function closeSheet(fromBack) {
  if (!sheet.classList.contains("on")) return;
  sheet.classList.remove("on"); avgRun = null;
  if (!fromBack && history.state && history.state.sheet) { try { history.back(); } catch (e) {} }
}
window.addEventListener("popstate", () => closeSheet(true));
let sy0 = null; sheetin.addEventListener("touchstart", e => { sy0 = sheetin.scrollTop <= 0 ? e.touches[0].clientY : null; }, {passive: true});
sheetin.addEventListener("touchend", e => { if (sy0 != null && e.changedTouches[0].clientY - sy0 > 90) closeSheet(); sy0 = null; }, {passive: true});
sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });

function kv(rows) { return '<div class="kv">' + rows.filter(r => r[1] !== "" && r[1] != null).map(([k, v]) => `<b>${esc(k)}</b><span>${esc(v)}</span>`).join("") + "</div>"; }
function showItem(k, id) {
  const it = itemById(k, id); if (!it) return;
  let d = "", here = "";
  if (S.me) { const [m, b] = distBrg([S.me.lat, S.me.lon], [it.lat, it.lon]); here = `${fmtDist(m)} at ${Math.round(b)}° ${compass(b)} from you`; }
  if (k === "t") {
    const st = statusOf(id), recs = S.records.filter(r => r.target === id);
    const clean = v => String(v || "").replace(/\s*\([+-]?[\d.]+\)/g, "");
    const pl = {1: "Check this first.", 2: "Check after the Priority 1 targets.", 3: "Lower priority: check if time allows."}[it.priority] || "";
    const dep = String(it.deposit || "").replace(/^Not determined – satellite hint:\s*/i, "possibly ");
    const top = Math.max(1, 100 - Math.round(+it.lpct || 0));
    d = `<h2 style="margin:0 0 4px;padding-right:44px">Target ${esc(id)} <span class="tag" style="background:${PCOL[it.priority] || "#eee"};color:#fff;border:0">Priority ${esc(it.priority)}</span></h2>
      <div class="mute" style="margin-bottom:8px">${esc(here)}</div>
      <div class="grid2" style="margin:4px 0 12px"><button class="btn pri" data-go>Go</button><button class="btn pri" data-rec="check">Record check</button>
      <button class="btn" data-rec="sample">Sample</button><button class="btn" data-rec="measure">Strike / dip</button></div>
      <div class="card" style="margin:0 0 10px;padding:12px;font-size:15px"><b>In short:</b> ${esc(pl)} ${dep ? "Could be " + esc(dep.replace(/^possibly /, "")) + ". " : ""}${it.check ? "Look for: " + esc(it.check.replace(/^field visit:\s*/i, "")) + "." : ""}</div>
      ${kv([["Status", st], ["Rock you may find", it.host],
            ["Old workings", it.work && +it.work > 0 ? `${it.work} within 100 m` : ""],
            ["Position", it.x ? `${Math.round(it.x)} E, ${Math.round(it.y)} N (UTM ${S.proj.zone}${S.proj.south ? "S" : "N"})` : coordTxt(it.lat, it.lon)],
            ["Latitude, longitude", `${(+it.lat).toFixed(6)}, ${(+it.lon).toFixed(6)}`]])}
      ${it.next ? `<h3>What to do there</h3><div style="font-size:14.5px">${esc(it.next)}</div>` : ""}
      ${recs.length ? `<h3>Recorded here (${recs.length})</h3><div class="list">${recs.map(recRow).join("")}</div>` : ""}
      <p class="mute" style="font-size:12.5px">Why it was picked, and the technical detail, are in the reports.</p>`;
  } else if (k === "c") {
    d = `<h2 style="margin:0 0 4px">Collar ${esc(id)}${it.pri ? ` <span class="tag">#${esc(it.pri)} to drill</span>` : ""}</h2><div class="mute" style="margin-bottom:8px">${esc(here)}</div>
      <div class="grid2" style="margin:4px 0 12px"><button class="btn pri" data-go>Go</button><button class="btn" data-rec="peg">Peg it here</button></div>
      ${kv([["Target", it.target], ["Method", it.method], ["Drill direction", `${it.az}° (compass bearing)`], ["Angle down", `${Math.abs(it.dip)}°`], ["Hole length", it.len ? `${it.len} m` : ""],
            ["Position", `${it.x} E, ${it.y} N` + (it.rl ? `, height ${it.rl} m` : "")], ["Purpose", it.purpose]])}
      <p class="mute">Peg the collar with averaged GPS, then sight the azimuth line with a compass for the rig.</p>`;
  } else {
    d = `<h2>${esc(it.name || it.id)}</h2>${kv(Object.entries(it).filter(([a]) => !["lat", "lon", "id"].includes(a)))}<div class="row" style="margin-top:10px"><button class="btn pri" data-go>Go</button></div>`;
  }
  openSheet(d);
  sheetin.querySelector("[data-go]").onclick = () => goTo(k, id);
  sheetin.querySelectorAll("[data-rec]").forEach(b => b.onclick = () => openForm(b.dataset.rec, null, k === "t" ? id : null, k === "c" ? id : null));
  sheetin.querySelectorAll("[data-rid]").forEach(b => b.onclick = () => { const r = S.records.find(x => x.id === b.dataset.rid); r && openForm(r.kind, r); });
}

// ------------------------------------------------------------------ targets list
function renderTargets() {
  const P = S.proj, q = $("#tq").value.trim().toLowerCase(), el = $("#tlist");
  if (!P) { el.innerHTML = emptyMsg(); return; }
  const me = S.me ? [S.me.lat, S.me.lon] : null;
  let items = [];
  if (S.tseg === "t") items = P.targets.map(t => ({k: "t", id: t.id, title: `Target ${t.id}`, sub: [`Priority ${t.priority}`, S.me ? fmtDist(distBrg([S.me.lat, S.me.lon], [t.lat, t.lon])[0]) + " away" : ""].filter(Boolean).join(" · "), col: PCOL[t.priority] || "#F2D02B",
    badge: "P" + t.priority, st: statusOf(t.id), lat: t.lat, lon: t.lon, sort: t.priority * 1000 + (t.rank || 0)}));
  else if (S.tseg === "c") items = P.collars.map(c => ({k: "c", id: c.id, title: `${c.pri ? "#" + c.pri + " " : ""}${c.id}`, sub: `${c.method || "RC"} · az ${c.az}° dip ${c.dip}° · ${c.len} m · ${c.conf || ""}`,
    col: "#1F3864", badge: "DH", lat: c.lat, lon: c.lon, sort: c.pri || 999}));
  else items = (P.pegs || []).map(p => ({k: "o", id: p.id, title: `${p.block} beacon ${p.beacon}`, sub: "Proposed pegging block", col: "#C00000", badge: "PB", lat: p.lat, lon: p.lon, sort: 0}))
    .concat((P.mines || []).map(m => ({k: "o", id: m.id, title: m.name, sub: `${m.commodity} · ${m.source || ""}`, col: "#212121", badge: "M", lat: m.lat, lon: m.lon, sort: 1 + (m.dist_km || 0)})));
  items.forEach(i => { if (me) i.d = distBrg(me, [i.lat, i.lon]); });
  items = items.filter(i => !q || (i.title + " " + i.sub).toLowerCase().includes(q)).sort((a, b) => a.sort - b.sort);
  el.innerHTML = items.length ? items.map(i => `<div class="it" data-k="${i.k}" data-id="${esc(i.id)}"><div class="pill" style="background:${i.col}">${esc(i.badge)}</div>
    <div class="grow"><div style="font-weight:600">${esc(i.title)}</div><div class="mute" style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(i.sub)}</div></div>
    <div style="text-align:right;font-size:13px">${i.d ? `<b>${fmtDist(i.d[0])}</b><br>${compass(i.d[1])}` : ""}${i.st ? `<br><span class="tag" style="border-color:${statusCol(i.st)}">${esc(i.st.split(" (")[0].replace("Visited – ", ""))}</span>` : ""}</div></div>`).join("")
    : '<div class="empty mute">Nothing found.</div>';
  el.querySelectorAll(".it").forEach(e => e.onclick = () => showItem(e.dataset.k, e.dataset.id));
}
$("#tq").oninput = renderTargets;
$$("#tseg button").forEach(b => b.onclick = () => { $$("#tseg button").forEach(x => x.classList.toggle("on", x === b)); S.tseg = b.dataset.k; renderTargets(); });
const emptyMsg = () => `<div class="empty"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>
  <p>No project yet.<br>Go to <b>Send</b> and load the <b>Phone_package.zip</b> from Tapeza.</p></div>`;

// ------------------------------------------------------------------ records
function recRow(r) {
  const t = KIND[r.kind];
  let sub = r.kind === "check" ? r.status : r.kind === "sample" ? `${r.stype || ""}${r.target ? " · " + r.target : ""}`
    : r.kind === "measure" ? `${r.mtype} ${r.strike ?? "?"}/${r.dip ?? "?"}${r.target ? " · " + r.target : ""}`
    : r.kind === "line" || r.kind === "area" ? `${r.stype2 || ""}${r.size ? " · " + r.size : ""}` : (r.wtype || r.ptype || r.notes || "");
  if ((r.minerals || []).length) sub = sub + (sub ? " · " : "") + r.minerals.map(m => m.name).join(", ");
  return `<div class="it" data-rid="${esc(r.id)}"><div class="pill" style="background:${t[1]}">${esc(t[0][0])}</div><div class="grow"><div style="font-weight:600">${esc(r.label || t[0])}</div>
    <div class="mute" style="font-size:13px">${esc(sub)}</div></div><div class="mute" style="font-size:12px;text-align:right">${esc(r.time.slice(5))}${r.photos?.length ? `<br>${r.photos.length} photo` : ""}</div></div>`;
}
function renderRecords() {
  const el = $("#rlist");
  let rs = S.records.slice().sort((a, b) => (b.time > a.time ? 1 : -1));
  if (S.rseg === "pt") rs = rs.filter(r => ["measure", "working", "peg", "point", "line", "area"].includes(r.kind)); else if (S.rseg) rs = rs.filter(r => r.kind === S.rseg);
  $("#rcount").textContent = `${S.records.length} in this project`;
  const nm = S.records.filter(r => r.kind === "measure").length; $("#b-stereo").textContent = `📐 Stereonet of strike / dip (${nm})`; $("#b-stereo").disabled = !nm;
  el.innerHTML = rs.length ? rs.map(recRow).join("") : '<div class="empty mute">Nothing recorded yet.</div>';
  el.querySelectorAll("[data-rid]").forEach(b => b.onclick = () => { const r = S.records.find(x => x.id === b.dataset.rid); r && openForm(r.kind, r); });
}
$$("#rseg button").forEach(b => b.onclick = () => { $$("#rseg button").forEach(x => x.classList.toggle("on", x === b)); S.rseg = b.dataset.k; renderRecords(); });
$$("[data-new]").forEach(b => b.onclick = () => openForm(b.dataset.new));
// big tiles: what most people record first, with the target you are standing at offered at the top
const TILES = [["sample", "🧪", "Sample", "rock, soil, channel"], ["measure", "📐", "Strike / dip", "vein, shear, contact"],
  ["point", "📷", "Photo or note", "anything else here"], ["working", "⛏️", "Old working", "shaft, pit, trench"],
  ["peg", "📍", "Peg / beacon", "claim corners, collars"], ["draw", "✏️", "Draw line or area", "contact, vein, old working"],
  ["ident", "🔍", "Identify a mineral", "photo and simple tests"],
  ["check", "🎯", "Target check", "choose a target"]];
function tilesHTML() {
  const nt = S.me ? nearestTarget(S.me.lat, S.me.lon, 150) : null;
  const near = nt ? `<button class="tile main" data-k="check" data-t="${esc(nt[0])}"><span class="ic">🎯</span><span>Check target ${esc(nt[0])}<br><small>${fmtDist(nt[1])} from you – what is on the ground?</small></span></button>` : "";
  const hint = !S.proj ? '<div class="hint">Load a project first (tap the title at the top).</div>'
    : !S.me ? '<div class="hint">Waiting for GPS – records are placed where you stand.</div>' : (!nt ? '<div class="hint">No target within 150 m. Records are placed where you stand.</div>' : "");
  return hint + `<div class="tiles">${near}${TILES.map(t => nt && t[0] === "check" ? [t[0], t[1], "Another target", "choose from the list"] : t).map(([k, ic, n, sub]) => `<button class="tile" data-k="${k}"><span class="ic">${ic}</span>${n}<small>${sub}</small></button>`).join("")}</div>`;
}
function wireTiles(el) { el.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { if (!S.proj) { openProjects(); return; }
  if (b.dataset.k === "draw") return chooseDraw();
  if (b.dataset.k === "ident") { closeSheet(); return openIdentify({onPick: (name, conf, pid, exid) =>
    openForm("point", {label: name, minerals: [{name, conf, ex: exid}], photos: pid ? [pid] : []}, nearestTarget(S.me ? S.me.lat : 0, S.me ? S.me.lon : 0, 150)?.[0] || null)}); }
  openForm(b.dataset.k, null, b.dataset.t || null); }); }
function pickNew() { openSheet(`<h2 style="margin:0 0 10px">Record here</h2>${tilesHTML()}`); wireTiles(sheetin); }
function renderTiles() { const el = $("#rtiles"); if (!el) return; el.outerHTML = `<div id="rtiles">${tilesHTML()}</div>`; wireTiles($("#rtiles")); }

// ------------------------------------------------------------------ drawing lines and areas on the map
let DR = null;
function shapeMetres(kind, g) {
  if (!g || g.length < 2) return 0;
  if (kind === "line") { let d = 0; for (let i = 1; i < g.length; i++) d += map.distance(g[i - 1], g[i]); return d; }
  if (g.length < 3) return 0;
  const z = Math.floor((g[0][1] + 180) / 6) + 1, U = g.map(p => ll2utm(p[0], p[1], z));
  let a = 0; for (let i = 0; i < U.length; i++) { const [x1, y1] = U[i], [x2, y2] = U[(i + 1) % U.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
function shapeSize(kind, g) {
  const m = shapeMetres(kind, g);
  if (kind === "line") return m >= 1000 ? (m / 1000).toFixed(2) + " km" : Math.round(m) + " m";
  return m >= 1e4 ? (m / 1e4).toFixed(2) + " ha" : Math.round(m) + " m²";
}
function chooseDraw() {
  openSheet(`<h2 style="margin:0 0 6px">Draw on the map</h2>
    <p class="mute" style="margin-top:0">Tap the map to place points, or walk along it and press <b>Where I stand</b> at each bend.</p>
    <div class="tiles"><button class="tile" id="dw-line"><span class="ic">〰️</span>Line<small>contact, vein, fault, dyke, trench, track</small></button>
    <button class="tile" id="dw-area"><span class="ic">⬠</span>Area<small>old working, outcrop, alteration, dump, pit</small></button></div>`);
  $("#dw-line").onclick = () => { closeSheet(); startDraw("line"); };
  $("#dw-area").onclick = () => { closeSheet(); startDraw("area"); };
}
function startDraw(kind, rec = null) {
  if (!S.proj) { openProjects(); return; }
  stopDraw(true);
  show("map");
  DR = {kind, rec, pts: rec && rec.geom ? rec.geom.map(p => [p[0], p[1]]) : [], lay: L.layerGroup().addTo(map)};
  document.body.classList.add("drawing"); $("#drawbar").hidden = false;
  map.on("click", drawClick); startGPS(); drawUpdate();
  if (DR.pts.length) map.fitBounds(L.latLngBounds(DR.pts).pad(0.4));
}
function drawClick(e) { if (!DR) return; DR.pts.push([e.latlng.lat, e.latlng.lng]); drawUpdate(); }
function drawUpdate() {
  if (!DR) return;
  DR.lay.clearLayers();
  const c = DR.kind === "line" ? "#E65100" : "#6A1B9A", o = {color: c, weight: 4, dashArray: "8 6", fillColor: c, fillOpacity: .15};
  if (DR.pts.length > 1) (DR.kind === "line" ? L.polyline(DR.pts, o) : L.polygon(DR.pts, o)).addTo(DR.lay);
  DR.pts.forEach((p, i) => L.circleMarker(p, {radius: i === DR.pts.length - 1 ? 8 : 6, color: "#fff", weight: 2, fillColor: c, fillOpacity: 1}).addTo(DR.lay));
  const need = DR.kind === "line" ? 2 : 3, n = DR.pts.length;
  $("#dmsg").innerHTML = `<b>${DR.kind === "line" ? "Line" : "Area"}</b> · ${n} point${n === 1 ? "" : "s"}${n >= need ? " · " + shapeSize(DR.kind, DR.pts) : ""}<br>
    <span class="mute">${n < need ? `Tap the map to add points (at least ${need}).` : "Add more points, or press Finish."}</span>`;
  $("#d-done").disabled = n < need; $("#d-undo").disabled = !n;
}
function stopDraw(quiet) {
  if (!DR) return;
  map.off("click", drawClick); map.removeLayer(DR.lay); DR = null;
  document.body.classList.remove("drawing"); $("#drawbar").hidden = true;
  if (!quiet) toast("Drawing cancelled");
}
$("#d-here").onclick = () => { if (!DR) return; if (!S.me) return toast("No GPS fix yet"); DR.pts.push([S.me.lat, S.me.lon]); drawUpdate();
  if (S.me.acc > 15) toast(`GPS ±${Math.round(S.me.acc)} m – wait for a better fix for precise mapping`); };
$("#d-undo").onclick = () => { if (DR && DR.pts.length) { DR.pts.pop(); drawUpdate(); } };
$("#d-cancel").onclick = () => stopDraw(false);
$("#d-done").onclick = () => { if (!DR) return; const {kind, rec, pts} = DR; stopDraw(true);
  openForm(kind, Object.assign({}, rec || {}, {geom: pts})); };

// ------------------------------------------------------------------ stereonet (equal-area, lower hemisphere) and rose diagram
function planeOf(m) { const dd = m.ddir != null ? m.ddir : (m.strike + 90) % 360; return {dd: (dd + 360) % 360, dip: Math.max(0, Math.min(90, m.dip))}; }
const RAD = Math.PI / 180;
function vecTP(trend, plunge) { return [Math.cos(plunge * RAD) * Math.cos(trend * RAD), Math.cos(plunge * RAD) * Math.sin(trend * RAD), Math.sin(plunge * RAD)]; }
function tpVec(v) { let [n, e, d] = v; if (d < 0) { n = -n; e = -e; d = -d; } const l = Math.hypot(n, e, d) || 1;
  return [((Math.atan2(e, n) / RAD) + 360) % 360, Math.asin(Math.min(1, d / l)) / RAD]; }
function proj(trend, plunge, R) { const r = R * Math.SQRT2 * Math.sin((90 - plunge) * RAD / 2); return [r * Math.sin(trend * RAD), -r * Math.cos(trend * RAD)]; }
function meanPlane(ms) {
  const P = ms.map(m => { const p = planeOf(m); return vecTP(p.dd + 180, 90 - p.dip); });
  let s = [0, 0, 0];
  for (let k = 0; k < 2; k++) { const ref = k ? s.slice() : P[0]; s = [0, 0, 0];
    P.forEach(v => { const f = (v[0] * ref[0] + v[1] * ref[1] + v[2] * ref[2]) < 0 ? -1 : 1; s = s.map((x, i) => x + f * v[i]); }); }
  const R_ = Math.hypot(...s) / P.length, [t, pl] = tpVec(s);
  return {dd: Math.round((t + 180) % 360), dip: Math.round(90 - pl), strike: Math.round((t + 90) % 360), R: R_};
}
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], dirTxt = a => DIRS[Math.round(((a % 360) + 360) % 360 / 45) % 8];
function openStereonet() {
  const all = S.records.filter(r => r.kind === "measure" && Number.isFinite(r.strike) && Number.isFinite(r.dip));
  if (!all.length) { toast("No strike/dip measurements in this project yet"); return; }
  const types = [...new Set(all.map(r => r.mtype))];
  const st = {on: new Set(types), planes: true, tgt: ""};
  const draw = () => {
    const ms = all.filter(m => st.on.has(m.mtype) && (!st.tgt || m.target === st.tgt));
    const R = 140, C = 150; let svg = `<svg viewBox="0 -14 300 316" style="width:100%;max-width:340px;display:block;margin:0 auto">
      <circle cx="${C}" cy="${C}" r="${R}" fill="var(--card)" stroke="currentColor" stroke-width="1.2"/>
      <line x1="${C}" y1="${C - R - 6}" x2="${C}" y2="${C - R + 6}" stroke="currentColor"/><text x="${C}" y="${C - R - 9}" text-anchor="middle" font-size="12" fill="currentColor">N</text>
      <line x1="${C - 5}" y1="${C}" x2="${C + 5}" y2="${C}" stroke="currentColor" opacity=".5"/><line x1="${C}" y1="${C - 5}" x2="${C}" y2="${C + 5}" stroke="currentColor" opacity=".5"/>`;
    ms.forEach(m => { const p = planeOf(m), col = MEAS_COL[m.mtype] || "#546E7A";
      if (st.planes) { const s0 = (p.dd - 90) * RAD, vs = [Math.cos(s0), Math.sin(s0), 0], vd = vecTP(p.dd, p.dip); let d = "";
        for (let i = 0; i <= 36; i++) { const a = i * 5 * RAD, v = vs.map((x, k) => Math.cos(a) * x + Math.sin(a) * vd[k]); const [t, pl] = tpVec(v); const [x, y] = proj(t, pl, R);
          d += (i ? "L" : "M") + (C + x).toFixed(1) + " " + (C + y).toFixed(1); }
        svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.3" opacity=".75"/>`; }
      const [x, y] = proj(p.dd + 180, 90 - p.dip, R); svg += `<circle cx="${(C + x).toFixed(1)}" cy="${(C + y).toFixed(1)}" r="4" fill="${col}" stroke="#fff" stroke-width="1"/>`; });
    const means = types.filter(t => st.on.has(t)).map(t => [t, ms.filter(m => m.mtype === t)]).filter(([, a]) => a.length);
    means.forEach(([t, a]) => { if (a.length < 2) return; const mp = meanPlane(a), [x, y] = proj(mp.dd + 180, 90 - mp.dip, R);
      svg += `<text x="${(C + x).toFixed(1)}" y="${(C + y + 5).toFixed(1)}" text-anchor="middle" font-size="16" fill="${MEAS_COL[t] || "#546E7A"}" stroke="#fff" stroke-width=".6">★</text>`; });
    svg += "</svg>";
    // rose of strikes (both ends), 10° petals
    const bins = new Array(18).fill(0); ms.forEach(m => bins[Math.floor(((m.strike % 180) + 180) % 180 / 10) % 18]++);
    const mx = Math.max(1, ...bins), RR = 70, CC = 80; let rose = `<svg viewBox="0 0 160 160" style="width:150px;display:block;margin:0 auto">
      <circle cx="${CC}" cy="${CC}" r="${RR}" fill="none" stroke="currentColor" opacity=".35"/><text x="${CC}" y="8" text-anchor="middle" font-size="10" fill="currentColor">N</text>`;
    bins.forEach((b, i) => { if (!b) return; const r = RR * Math.sqrt(b / mx);
      [0, 180].forEach(off => { const a1 = (i * 10 + off) * RAD, a2 = ((i + 1) * 10 + off) * RAD;
        rose += `<path d="M${CC} ${CC}L${(CC + r * Math.sin(a1)).toFixed(1)} ${(CC - r * Math.cos(a1)).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(CC + r * Math.sin(a2)).toFixed(1)} ${(CC - r * Math.cos(a2)).toFixed(1)}Z" fill="#1F3864" opacity=".75"/>`; }); });
    rose += "</svg>";
    const tg = [...new Set(all.map(m => m.target).filter(Boolean))];
    sheetin.querySelector("#sn-body").innerHTML = `${svg}
      <div class="mute" style="font-size:12px;text-align:center;margin:2px 0 8px">Each dot is one reading${st.planes ? ", each line one surface" : ""} · ★ = the average of a type</div>
      <div class="list">${means.map(([t, a]) => { const mp = meanPlane(a);
        return `<div class="opt" style="cursor:default"><span class="ic" style="color:${MEAS_COL[t] || "#546E7A"}">●</span><div class="grow"><b>${esc(t)}</b> <span class="mute">(${a.length})</span>
          <div style="font-size:14px">${a.length > 1 ? `mean strike ${String(mp.strike).padStart(3, "0")}°, dip ${mp.dip}° ${dirTxt(mp.dd)} <span class="mute">(dips towards ${String(mp.dd).padStart(3, "0")}°${mp.R < .8 ? " – readings disagree, take a few more" : ""})</span>`
            : `strike ${Math.round(a[0].strike)}°, dip ${Math.round(a[0].dip)}° ${dirTxt(planeOf(a[0]).dd)}`}</div></div></div>`; }).join("")}</div>
      <div style="display:flex;align-items:center;gap:12px;margin-top:10px">${rose}<div class="mute" style="font-size:13px">Rose of strikes (${ms.length}), 10° petals.
        ${ms.length > 2 ? `Main trend about <b>${String(Math.round(circMeanStrike(ms.map(m => m.strike)))).padStart(3, "0")}°</b>.` : ""}</div></div>
      ${tg.length ? `<label class="f">Show</label><select id="sn-t"><option value="">All targets and points</option>${tg.map(t => `<option ${t === st.tgt ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : ""}`;
    const sel = $("#sn-t"); if (sel) sel.onchange = () => { st.tgt = sel.value; draw(); };
  };
  openSheet(`<h2 style="margin:0 0 6px">Stereonet</h2>
    <div class="chips" id="sn-ty">${types.map(t => `<label><input type="checkbox" value="${esc(t)}" checked><span style="border-color:${MEAS_COL[t] || "#546E7A"}">${esc(t)}</span></label>`).join("")}
      <label><input type="checkbox" id="sn-pl" checked><span>Planes</span></label></div>
    <div id="sn-body"></div>`);
  sheetin.querySelectorAll("#sn-ty input[value]").forEach(c => c.onchange = () => { c.checked ? st.on.add(c.value) : st.on.delete(c.value); draw(); });
  $("#sn-pl").onchange = e => { st.planes = e.target.checked; draw(); };
  draw();
}
$("#b-stereo").onclick = openStereonet;

function nearestTarget(lat, lon, max = 250) {
  if (!S.proj || lat == null) return null;
  let best = null;
  S.proj.targets.forEach(t => { const d = distBrg([lat, lon], [t.lat, t.lon])[0]; if (d <= max && (!best || d < best[1])) best = [t.id, d]; });
  return best;
}
function nextSampleId() {
  const pre = (settings.prefix || (S.proj?.name || "TF").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "TF");
  const n = S.records.filter(r => r.kind === "sample").map(r => parseInt(String(r.sid || "").replace(/\D+/g, ""), 10)).filter(Number.isFinite);
  return `${pre}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(4, "0")}`;
}

let avgRun = null, formPos = null, formPhotos = [];
function posBlock(r) {
  return `<div class="card" style="padding:10px;margin:10px 0"><div class="row"><div class="grow"><b>Position</b><div class="mute" id="fpos">${r && r.lat ? esc(coordTxt(r.lat, r.lon)) + ` ±${Math.round(r.acc || 0)} m` : "waiting for GPS…"}</div></div>
    <button class="btn sm" id="f-gps">Use GPS now</button><button class="btn sm" id="f-avg">Average GPS</button></div></div>`;
}
function wirePos(r) {
  formPos = r && r.lat ? {lat: r.lat, lon: r.lon, acc: r.acc, alt: r.alt, n: r.n || 1} : (S.me ? {...S.me, n: 1} : null);
  const show_ = () => $("#fpos").textContent = formPos ? `${coordTxt(formPos.lat, formPos.lon)} ±${Math.round(formPos.acc)} m${formPos.n > 1 ? ` (average of ${formPos.n})` : ""}` : "waiting for GPS…";
  show_();
  startGPS();
  if (!formPos) { const t = setInterval(() => { if (!sheet.classList.contains("on")) return clearInterval(t); if (S.me && !formPos) { formPos = {...S.me, n: 1}; show_(); clearInterval(t); } }, 1000); }
  $("#f-gps").onclick = () => { if (S.me) { formPos = {...S.me, n: 1}; show_(); } else toast("No GPS fix yet"); };
  $("#f-avg").onclick = () => {
    const secs = Math.max(5, Math.min(120, +settings.avg || 20)); avgRun = []; const b = $("#f-avg"); let left = secs; b.disabled = true;
    const t = setInterval(() => {
      left--; b.textContent = `Averaging ${left}s`;
      if (left <= 0 || !avgRun) { clearInterval(t); b.disabled = false; b.textContent = "Average GPS";
        const run = avgRun || []; avgRun = null;
        if (run.length) { const w = run.map(p => 1 / Math.max(1, p.acc) ** 2), sw = w.reduce((a, c) => a + c, 0);
          const lat = run.reduce((a, p, i) => a + p.lat * w[i], 0) / sw, lon = run.reduce((a, p, i) => a + p.lon * w[i], 0) / sw;
          const acc = Math.max(1, Math.min(...run.map(p => p.acc)) / Math.sqrt(run.length));
          formPos = {lat, lon, acc, alt: run[run.length - 1].alt, n: run.length}; show_(); toast(`Averaged ${run.length} GPS fixes`); }
        else toast("No GPS fixes received"); }
    }, 1000);
  };
}
let formMinerals = [];
const CONF_TXT = {field: "field guess", lens: "hand lens", lab: "assay / lab"};
function drawMins() {
  const el = $("#f-mins"); if (!el) return;
  el.innerHTML = formMinerals.length ? formMinerals.map((m, i) => `<label><span>${esc(m.name)} <small class="mute">${CONF_TXT[m.conf] || ""}</small>
    <a href="#" data-up="${i}" title="Confirmed by assay" style="margin-left:4px">${m.conf === "lab" ? "" : "🧪"}</a> <a href="#" data-rm="${i}" aria-label="Remove">✕</a></span></label>`).join("")
    : '<span class="mute" style="font-size:13px">none yet – identify or type below</span>';
  el.querySelectorAll("[data-rm]").forEach(a => a.onclick = e => { e.preventDefault(); formMinerals.splice(+a.dataset.rm, 1); drawMins(); });
  el.querySelectorAll("[data-up]").forEach(a => a.onclick = async e => { e.preventDefault(); const m = formMinerals[+a.dataset.up];
    if (!confirm(`Mark ${m.name} as confirmed by assay or lab? The key learns more from confirmed minerals.`)) return;
    m.conf = "lab"; if (m.ex) await upgradeExample(m.ex, "lab"); drawMins(); });
}
let wirePhotosRedraw = () => {};
function photoBlock(r) {
  return `<label class="f">Photos</label><div class="mute" style="font-size:13px;margin:-2px 0 6px">Put a hammer, pen or scale card next to the rock. Each photo is stamped with the target, position, facing direction and time.</div><label class="btn" style="width:100%">Take or add photos<input type="file" id="f-ph" accept="image/*" capture="environment" multiple hidden></label><div class="thumbs" id="f-th"></div>`;
}
async function wirePhotos(r) {
  formPhotos = (r?.photos || []).slice();
  const th = $("#f-th");
  const draw = async () => { wirePhotosRedraw = draw; th.innerHTML = ""; for (const id of formPhotos) { const p = await DB.get("photos", id); if (!p) continue;
    const im = document.createElement("img"); im.src = URL.createObjectURL(p.blob); im.title = "Tap to remove";
    im.onclick = () => { if (confirm("Remove this photo?")) { formPhotos = formPhotos.filter(x => x !== id); DB.del("photos", id); draw(); } }; th.appendChild(im); } };
  await draw();
  $("#f-ph").addEventListener("click", () => { if (S.heading == null) startCompass(); });
  $("#f-ph").onchange = async e => {
    for (const f of e.target.files) {
      const info = photoInfo(); const blob = await stampPhoto(f, info); const id = uid();
      await DB.put("photos", Object.assign({id, blob, name: f.name}, info)); formPhotos.push(id);
    }
    e.target.value = ""; draw();
  };
}
// what is known when the photo is taken: target, kind of record, GPS, facing direction, time
function photoInfo() {
  const me = S.me, t = ($("#f-target") && $("#f-target").value) || formTarget || "";
  const info = {target: t, kind: formKind || "", project: S.proj ? S.proj.name : "", time: nowStamp(),
    lat: me ? +me.lat.toFixed(7) : null, lon: me ? +me.lon.toFixed(7) : null, acc: me ? Math.round(me.acc || 0) : null,
    heading: S.heading == null ? null : Math.round(S.heading)};
  if (me && S.proj) { const [x, y] = ll2utm(me.lat, me.lon, S.proj.zone); info.x = Math.round(x); info.y = Math.round(y); }
  return info;
}
function stampPhoto(file, info, max = 1600) {
  return new Promise(res => {
    const im = new Image(), url = URL.createObjectURL(file);
    im.onload = () => { const s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
      const w = Math.round(im.width * s), h = Math.round(im.height * s), fs = Math.max(14, Math.round(w / 42)), band = Math.round(fs * 3.1);
      c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(im, 0, 0, w, h);
      g.fillStyle = "rgba(0,0,0,.72)"; g.fillRect(0, h - band, w, band);
      const z = S.proj ? `${S.proj.zone}${S.proj.south ? "S" : "N"}` : "";
      const l1 = [info.target ? info.target : "", KIND[info.kind] ? KIND[info.kind][0] : "", info.project].filter(Boolean).join(" · ");
      const l2 = [info.x != null ? `${info.x} E ${info.y} N (UTM ${z}) ±${info.acc} m` : "no GPS fix",
        info.heading != null ? `facing ${info.heading}° ${compass(info.heading)}` : "", info.time.replace("T", " ").slice(0, 16)].filter(Boolean).join(" · ");
      g.fillStyle = "#fff"; g.textBaseline = "middle"; g.font = `600 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      g.fillText(l1, fs * 0.6, h - band + fs * 0.95, w - fs * 1.2);
      g.font = `${Math.round(fs * 0.86)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      g.fillText(l2, fs * 0.6, h - band + fs * 2.2, w - fs * 1.2);
      c.toBlob(b => { URL.revokeObjectURL(url); res(b || file); }, "image/jpeg", 0.84); };
    im.onerror = () => { URL.revokeObjectURL(url); res(file); };
    im.src = url;
  });
}
function shrink(file, max = 1600) {
  return new Promise(res => {
    const im = new Image(), url = URL.createObjectURL(file);
    im.onload = () => { const s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      c.toBlob(b => { URL.revokeObjectURL(url); res(b || file); }, "image/jpeg", 0.82); };
    im.onerror = () => { URL.revokeObjectURL(url); res(file); };
    im.src = url;
  });
}
const opt = (list, v) => list.map(x => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
function targetSelect(v) {
  const ts = S.proj ? S.proj.targets : [];
  return `<label class="f">Target</label><select id="f-target"><option value="">(none)</option>${ts.map(t => `<option ${t.id === v ? "selected" : ""}>${esc(t.id)}</option>`).join("")}</select>`;
}

let formKind = "", formTarget = "";
function formPosLabel(r) {
  const p = r && r.lat != null ? r : S.me; if (!p) return "waiting for GPS";
  return `${p.acc != null ? "±" + Math.round(p.acc) + " m" : "set"} – tap for Average GPS`;
}
function openForm(kind, r = null, target = null, collar = null) {
  if (!S.proj) { toast("Choose a project first"); openProjects(); return; }
  r = r || {};
  const isNew = !r.id;
  if (!target && isNew && S.me) { const n = nearestTarget(S.me.lat, S.me.lon, kind === "check" ? 400 : 150); if (n) target = n[0]; }
  target = r.target ?? target;
  formKind = kind; formTarget = target || "";
  let body = "";
  if (kind === "check") {
    const cur = r.status || "Visited – inconclusive";
    const SHORT = {"Visited – mineralised (hit)": ["✅", "Mineralised", "a hit"], "Visited – barren (miss)": ["❌", "Barren", "a miss"],
      "Visited – inconclusive": ["❔", "Not sure", "inconclusive"], "Sampled – awaiting assays": ["🧪", "Sampled", "awaiting assays"],
      "Dropped (access or permission)": ["🚫", "Could not get there", "access / permission"], "Not visited": ["⏸️", "Not visited", "yet"]};
    body = targetSelect(target) + `
      <label class="f">What did you find?</label><select id="f-status" hidden>${opt(STATUS.map(s => s[0]), cur)}</select>
      <div class="tiles" id="f-stiles">${STATUS.map(s => s[0]).filter(k => k !== "Not visited").map(k => `<button type="button" class="tile ${k === cur ? "pick" : ""}" data-st="${esc(k)}" style="min-height:66px"><span class="ic" style="font-size:22px">${SHORT[k][0]}</span>${SHORT[k][1]}<small>${SHORT[k][2]}</small></button>`).join("")}</div>
      __PHOTOS__
      <details class="more"${r.rock || (r.alt || []).length || r.vein != null || r.sul != null ? " open" : ""}><summary>Rock, alteration, veining (for the geologist)</summary>
      <label class="f">Rock</label><select id="f-rock"><option value=""></option>${opt(ROCKS, r.rock)}</select>
      <label class="f">Alteration</label><div class="chips">${ALTS.map(a => `<label><input type="checkbox" value="${esc(a)}" ${(r.alt || []).includes(a) ? "checked" : ""}>${esc(a)}</label>`).join("")}</div>
      <div class="grid2"><div><label class="f">Quartz veining (%)</label><input id="f-vein" type="number" min="0" max="100" inputmode="decimal" value="${esc(r.vein ?? "")}"></div>
      <div><label class="f">Sulphides (%)</label><input id="f-sul" type="number" min="0" max="100" inputmode="decimal" value="${esc(r.sul ?? "")}"></div></div>
      <div class="chips" style="margin-top:8px"><label><input type="checkbox" id="f-old" ${r.oldwork ? "checked" : ""}>Old workings seen</label><label><input type="checkbox" id="f-out" ${r.outcrop ? "checked" : ""}>Outcrop</label></div>
      <label class="f">Best assay (if known, e.g. Au ppb)</label><input id="f-assay" inputmode="decimal" value="${esc(r.assay ?? "")}"></details>`;
  } else if (kind === "sample") {
    body = `<div class="grid2"><div><label class="f">Sample number</label><input id="f-sid" value="${esc(r.sid || nextSampleId())}"></div>
      <div><label class="f">Type</label><select id="f-stype">${opt(SAMPLE_TYPES, r.stype || "Rock chip")}</select></div></div>` + targetSelect(target) + `
      <div class="grid3"><div><label class="f">From (m)</label><input id="f-from" inputmode="decimal" value="${esc(r.from ?? "")}"></div><div><label class="f">To (m)</label><input id="f-to" inputmode="decimal" value="${esc(r.to ?? "")}"></div>
      <div><label class="f">Weight (kg)</label><input id="f-wt" inputmode="decimal" value="${esc(r.wt ?? "")}"></div></div>
      <label class="f">Rock</label><select id="f-rock"><option value=""></option>${opt(ROCKS, r.rock)}</select>
      <label class="f">Assay (when it comes back)</label><input id="f-assay" inputmode="decimal" value="${esc(r.assay ?? "")}" placeholder="e.g. Au g/t">`;
  } else if (kind === "measure") {
    body = targetSelect(target) + `<label class="f">Measured on</label><select id="f-mtype">${opt(MEAS_TYPES, r.mtype || "Vein")}</select>
      <div class="grid3"><div><label class="f">Strike °</label><input id="f-strike" type="number" min="0" max="360" inputmode="numeric" value="${esc(r.strike ?? "")}"></div>
      <div><label class="f">Dip °</label><input id="f-dip" type="number" min="0" max="90" inputmode="numeric" value="${esc(r.dip ?? "")}"></div>
      <div><label class="f">Dip direction °</label><input id="f-ddir" type="number" min="0" max="360" inputmode="numeric" value="${esc(r.ddir ?? "")}"></div></div>
      <button type="button" class="btn" id="f-clino" style="width:100%;margin-top:8px">📱 Measure with the phone – lay it flat on the rock surface</button>
      <p class="mute" style="font-size:13px">Typing from a compass: dip direction = strike + 90°, filled in for you; change it if the dip is the other way.</p>`;
  } else if (kind === "working") {
    body = `<label class="f">Type</label><select id="f-wtype">${opt(WORK_TYPES, r.wtype || "Shaft")}</select>
      <label class="f">Name or number</label><input id="f-name" value="${esc(r.label || "")}" placeholder="e.g. Old shaft 1">
      <div class="grid2"><div><label class="f">Depth or length (m)</label><input id="f-depth" inputmode="decimal" value="${esc(r.depth ?? "")}"></div>
      <div><label class="f">Reef strike °</label><input id="f-strike" type="number" inputmode="numeric" value="${esc(r.strike ?? "")}"></div></div>` + targetSelect(target);
  } else if (kind === "peg") {
    body = `<label class="f">Type</label><select id="f-ptype">${opt(PEG_TYPES, r.ptype || (collar ? "Drill collar peg" : "Claim beacon"))}</select>
      <label class="f">Name</label><input id="f-name" value="${esc(r.label || collar || "")}" placeholder="e.g. Beacon A, PB01-B, T03-DH03">`;
  } else if (kind === "line" || kind === "area") {
    const TY = kind === "line" ? LINE_TYPES : AREA_TYPES;
    body = `<div class="hint">${kind === "line" ? "Line" : "Area"} with ${(r.geom || []).length} points · <b>${esc(shapeSize(kind, r.geom || []))}</b>
        <button type="button" class="btn sm" id="f-reshape" style="float:right;margin-top:-4px">Change shape</button></div>
      <label class="f">What is it?</label><select id="f-stype2">${opt(TY.map(t => t[0]), r.stype2 || TY[0][0])}</select>
      <label class="f">Name</label><input id="f-name" value="${esc(r.label && r.label !== r.stype2 ? r.label : "")}" placeholder="${kind === "line" ? "e.g. Main reef, granite contact" : "e.g. Old workings north, quartz outcrop"}">` + targetSelect(target);
  } else {
    body = `<label class="f">Name</label><input id="f-name" value="${esc(r.label || "")}" placeholder="e.g. outcrop, gossan, access track">`;
  }
  formMinerals = (r.minerals || []).slice();
  if (["check", "sample", "point", "working"].includes(kind)) body += `<label class="f">Minerals seen</label><div id="f-mins" class="chips"></div>
    <button type="button" class="btn" id="f-ident" style="width:100%;margin-top:4px">🔍 Identify a mineral</button>`;
  const ph = photoBlock(r), hasP = body.includes("__PHOTOS__");
  body = body.replace("__PHOTOS__", ph);
  openSheet(`<h2>${esc(KIND[kind][0])}${isNew ? "" : " – edit"}</h2>${body}${hasP ? "" : ph}
    <label class="f">Notes</label><textarea id="f-notes" placeholder="What you see, in your own words">${esc(r.notes || "")}</textarea>
    ${kind === "line" || kind === "area" ? `<div hidden>${posBlock(r)}</div>` : `<details class="more"${kind === "peg" || (!S.me && r.lat == null) ? " open" : ""}><summary>Position: ${formPosLabel(r)}</summary>${posBlock(r)}</details>`}
    <div class="savebar"><button class="btn pri grow" id="f-save">Save</button><button class="btn" id="f-cancel">Cancel</button>${isNew ? "" : '<button class="btn warn" id="f-del">Delete</button>'}</div>`);
  sheetin.querySelectorAll("[data-st]").forEach(b => b.onclick = () => { $("#f-status").value = b.dataset.st;
    sheetin.querySelectorAll("[data-st]").forEach(x => x.classList.toggle("pick", x === b)); });
  wirePos(isNew ? null : r);
  wirePhotos(r);
  const rs_ = $("#f-reshape"); if (rs_) rs_.onclick = () => { closeSheet(); startDraw(kind, r); };
  drawMins();
  const fi = $("#f-ident"); if (fi) fi.onclick = () => openIdentify({onPick: (name, conf, pid, exid) => {
    if (!formMinerals.some(m => m.name === name)) formMinerals.push({name, conf, ex: exid});
    if (pid && !formPhotos.includes(pid)) { formPhotos.push(pid); wirePhotosRedraw(); }
    drawMins(); }});
  if ($("#f-clino")) $("#f-clino").onclick = () => openClino(v => {
    $("#f-strike").value = v.strike; $("#f-dip").value = v.dip; $("#f-ddir").value = v.dd; $("#f-ddir").dataset.touched = "1";
    const nt = $("#f-notes"); if (nt && !/phone-measured/.test(nt.value)) nt.value = (nt.value ? nt.value + " " : "") + `[phone-measured, ${v.n} readings, ±${v.spread}°]`; });
  const sk = $("#f-strike"), dd = $("#f-ddir");
  if (sk && dd) sk.oninput = () => { const s = parseFloat(sk.value); if (Number.isFinite(s) && !dd.dataset.touched) dd.value = Math.round((s + 90) % 360); };
  if (dd) dd.oninput = () => dd.dataset.touched = "1";
  $("#f-cancel").onclick = closeSheet;
  if (!isNew) $("#f-del").onclick = async () => { if (!confirm("Delete this record?")) return; for (const p of r.photos || []) await DB.del("photos", p); await DB.del("records", r.id); await loadRecords(); closeSheet(); toast("Deleted"); };
  $("#f-save").onclick = async () => {
    const v = id => { const e = $("#" + id); return e ? e.value.trim() : undefined; };
    const n = id => { const x = v(id); return x === "" || x == null ? null : num(x); };
    const rec = Object.assign({}, r, {id: r.id || uid(), project: S.proj.id, kind, notes: v("f-notes"), photos: formPhotos,
      by: r.by || settings.name || "", time: r.time || nowStamp(), edited: isNew ? "" : nowStamp()});
    if (formPos) Object.assign(rec, {lat: formPos.lat, lon: formPos.lon, acc: formPos.acc, alt: formPos.alt, n: formPos.n});
    const tg = v("f-target"); if (tg !== undefined) rec.target = tg || "";
    if (kind === "check") { if (!rec.target) return toast("Choose the target"); Object.assign(rec, {status: v("f-status"), rock: v("f-rock"),
      alt: $$("#sheetin .chips input[type=checkbox][value]").filter(c => c.checked).map(c => c.value), vein: n("f-vein"), sul: n("f-sul"),
      oldwork: $("#f-old").checked, outcrop: $("#f-out").checked, assay: n("f-assay"), label: `Check ${rec.target}`}); }
    if (kind === "sample") Object.assign(rec, {sid: v("f-sid"), stype: v("f-stype"), from: n("f-from"), to: n("f-to"), wt: n("f-wt"), rock: v("f-rock"), assay: v("f-assay"), label: v("f-sid")});
    if (kind === "measure") { Object.assign(rec, {mtype: v("f-mtype"), strike: n("f-strike"), dip: n("f-dip"), ddir: n("f-ddir")});
      if (rec.strike == null || rec.dip == null) return toast("Enter strike and dip");
      rec.label = `${rec.mtype} ${Math.round(rec.strike)}/${Math.round(rec.dip)}`; }
    if (kind === "working") Object.assign(rec, {wtype: v("f-wtype"), depth: n("f-depth"), strike: n("f-strike"), label: v("f-name") || v("f-wtype")});
    if (kind === "peg") Object.assign(rec, {ptype: v("f-ptype"), label: v("f-name") || v("f-ptype")});
    if (kind === "point") rec.label = v("f-name") || "Point";
    if (document.getElementById("f-mins")) rec.minerals = formMinerals.slice();
    if (kind === "line" || kind === "area") {
      const g = r.geom || []; if (g.length < (kind === "line" ? 2 : 3)) return toast("The shape needs more points");
      const c = g.reduce((a, p) => [a[0] + p[0] / g.length, a[1] + p[1] / g.length], [0, 0]);
      Object.assign(rec, {geom: g, lat: c[0], lon: c[1], acc: null, stype2: v("f-stype2"), size: shapeSize(kind, g)});
      rec.label = v("f-name") || rec.stype2;
    }
    if (rec.lat == null && kind !== "check") return toast("No position yet – wait for GPS or press Use GPS now");
    await DB.put("records", rec); await loadRecords(); closeSheet(); toast("Saved on the phone"); setTimeout(approach, 400);
    if (APR.replanAfter && rec.target === APR.replanAfter.id) { const a = APR.replanAfter; APR.replanAfter = null; setTimeout(() => replan(a.id, a.why), 600); }
    markDirty(rec.project);
  };
}

async function loadRecords() {
  const all = await DB.all("records");
  S.records = S.proj ? all.filter(r => r.project === S.proj.id) : [];
  drawProject(); if ($("#v-record").classList.contains("on")) renderRecords();
  if ($("#v-targets").classList.contains("on")) renderTargets();
}

// ------------------------------------------------------------------ import Phone_package.zip
async function importPackage(file, opt = {}) {
  let z;
  try { z = await JSZip.loadAsync(file); } catch (e) { toast("That file is not a ZIP from Tapeza"); return; }
  const files = {}; z.forEach((p, f) => { if (!f.dir) files[p.split("/").pop()] = f; });
  const txt = async n => files[n] ? await files[n].async("string") : null;
  const tcsv = await txt("Targets_for_phone.csv");
  if (!tcsv) { toast("Targets_for_phone.csv is missing – is this the Phone_package.zip?"); return; }
  const meta = JSON.parse(await txt("project.json") || "{}");
  const T = parseCSV(tcsv);
  const xc = Object.keys(T[0] || {}).find(k => /^X_UTM/i.test(k)), yc = Object.keys(T[0] || {}).find(k => /^Y_UTM/i.test(k));
  let zone = meta.zone, south = meta.south;
  const m = (xc || "").match(/UTM(\d+)([NS])/i) || ((await txt("README.txt")) || "").match(/EPSG:32([67])(\d\d)/);
  if (!zone && m) { if (m[0].startsWith("EPSG")) { zone = +m[2]; south = m[1] === "7"; } else { zone = +m[1]; south = m[2].toUpperCase() === "S"; } }
  if (!zone && T[0]) { zone = Math.floor((+T[0].Longitude + 180) / 6) + 1; south = +T[0].Latitude < 0; }
  const P = {id: meta.id || uid(), name: meta.title || file.name.replace(/\.zip$/i, "").replace(/_?Phone_package(\s*\(\d+\))?/i, "").replace(/_/g, " ").trim() || "",
    zone, south: south !== false, deposit: meta.deposit || "", imported: nowStamp(), file: file.name};
  if (!P.name) P.name = prompt("Name this project (claim name)", "") || `Claim ${nowStamp().slice(0, 10)}`;
  P.targets = T.map((r, i) => ({id: r.target_id, lat: +r.Latitude, lon: +r.Longitude, x: num(r[xc]), y: num(r[yc]), priority: +(r.priority || 3),
    rank: i, field: r.field_rank, deposit: r.likely_deposit, signal: r.main_signal, reason: r.score_reason, next: r.next_step,
    conf: r.confidence || "", ready: r.drill_readiness || "", ev: r.evidence_sources || "", check: r.best_next_check || "", host: r.host_rock || "",
    euler: r.euler_depth_m || "", m3low: r.mag3d_low_depth_m || "", m3high: r.mag3d_high_depth_m || "", work: r.lidar_workings_100m || "",
    trap: r.struct_trap || "", trough: /true/i.test(r.struct_magnetite_trough || ""), support: r.struct_connected_support || "",
    ca: r.ca_class || "", hit: r.expected_hit_rate || "", hsi: r.hsi_minerals_pct || "",
    fz: r.fuzzy_priority || "", fzv: r.fuzzy_vs_points || "", lpct: r.learned_pct || "", lup: r.learned_raises || "", ldn: r.learned_lowers || ""})).filter(t => Number.isFinite(t.lat));
  const sg = await txt("Structures.geojson");
  P.structures = [];
  if (sg) { try { JSON.parse(sg).features.forEach(f => { const g = f.geometry; if (!g) return;
    const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
    lines.forEach(c => P.structures.push({source: f.properties.source, trough: !!f.properties.trough, pts: c.map(([x, y]) => [y, x])})); }); } catch (e) {} }
  P.geology = [];
  for (const n of Object.keys(files).filter(n => /^Geology_\d+\.geojson$/.test(n)).sort()) {
    try { const gj = JSON.parse(await txt(n)); P.geology.push({key: n, name: (gj.features[0] && gj.features[0].properties.source) || "Geology", data: gj}); } catch (e) {} }
  try { const sv = await txt("Survey_plan.json"); P.survey = sv ? JSON.parse(sv) : null; } catch (e) { P.survey = null; }
  try { const ml = await txt("Mineral_library.json"); if (ml) { const k = await importMineralLibrary(JSON.parse(ml)); if (k && !opt.quiet) toast(`${k} mineral example(s) learned from colleagues`); } } catch (e) {}
  P.maps = [];
  for (const n of Object.keys(files).filter(n => /^Map_.*\.json$/.test(n))) {
    try { const m = JSON.parse(await txt(n)), im = files["Map_" + m.image];
      if (im) P.maps.push({key: n, name: m.name, bounds: m.bounds, note: m.note || "", blob: new Blob([await im.async("uint8array")], {type: /\.png$/i.test(m.image) ? "image/png" : "image/jpeg"})}); } catch (e) {} }
  const tr = await txt("Structural_traps.csv");
  P.traps = tr ? parseCSV(tr).map(r => ({type: r.type, status: r.status, lat: +r.lat, lon: +r.lon})).filter(p => Number.isFinite(p.lat)) : [];
  const ow = await txt("Old_workings.csv");
  P.workings = ow ? parseCSV(ow).map(r => ({type: r.type, length_m: r.length_m, lat: +r.lat, lon: +r.lon})).filter(p => Number.isFinite(p.lat)) : [];
  const bc = await txt("Claim_beacons.csv");
  if (bc) { const B = parseCSV(bc); P.claim = B.map(b => utm2ll(+b.X, +b.Y, zone, P.south)); P.beaconNames = B.map(b => b.beacon); }
  const pr = {}; const pcsv = await txt("Drill_hole_priority.csv");
  if (pcsv) parseCSV(pcsv).forEach(r => pr[r.HOLEID] = r);
  const dc = await txt("Drill_collars.csv");
  P.collars = dc ? parseCSV(dc).map(r => { const [lat, lon] = utm2ll(+r.EAST, +r.NORTH, zone, P.south), p = pr[r.HOLEID] || {};
    const az = +r.AZIMUTH, dip = Math.abs(+r.DIP), len = +r.LENGTH, h = len * Math.cos(dip * Math.PI / 180);
    const eoh = utm2ll(+r.EAST + h * Math.sin(az * Math.PI / 180), +r.NORTH + h * Math.cos(az * Math.PI / 180), zone, P.south);
    return {id: r.HOLEID, target: r.TARGET, lat, lon, x: Math.round(+r.EAST * 10) / 10, y: Math.round(+r.NORTH * 10) / 10, rl: r.RL ? Math.round(+r.RL) : "",
      az: Math.round(az), dip: Math.round(dip), len: Math.round(len), purpose: r.PURPOSE, stage: (r.STAGE || "").split(" –")[0], eoh,
      pri: p.PRIORITY_ORDER ? +p.PRIORITY_ORDER : null, conf: p.CONFIDENCE || "", method: p.METHOD || r.TYPE || "RC"}; }) : [];
  if (Object.keys(pr).length) Object.values(pr).forEach(p => { if (!P.collars.find(c => c.id === p.HOLEID) && p.EAST) {
    const [lat, lon] = utm2ll(+p.EAST, +p.NORTH, zone, P.south); const az = +p.AZIMUTH, dip = Math.abs(+p.DIP), len = +p.LENGTH, h = len * Math.cos(dip * Math.PI / 180);
    P.collars.push({id: p.HOLEID, target: p.TARGET, lat, lon, x: +p.EAST, y: +p.NORTH, az: Math.round(az), dip: Math.round(dip), len: Math.round(len),
      eoh: utm2ll(+p.EAST + h * Math.sin(az * Math.PI / 180), +p.NORTH + h * Math.cos(az * Math.PI / 180), zone, P.south), pri: +p.PRIORITY_ORDER, conf: p.CONFIDENCE, method: p.METHOD, stage: (p.STAGE || "").split(" –")[0]}); } });
  const pb = await txt("Pegging_beacons.csv");
  P.pegs = pb ? parseCSV(pb).map(r => ({id: `${r.block}-${r.beacon}`, block: r.block, beacon: r.beacon, lat: +r.latitude, lon: +r.longitude})).filter(p => Number.isFinite(p.lat)) : [];
  const nm = await txt("Nearby_mines.csv");
  P.mines = nm ? parseCSV(nm).map(r => ({id: r.name, name: r.name, commodity: r.commodity, lat: +r.lat, lon: +r.lon, accuracy_m: r.accuracy_m, source: r.source,
    production: r.production, dist_km: +r.dist_km})).filter(p => Number.isFinite(p.lat)) : [];
  const zc = await txt("Strike_projection_zones.csv");
  P.zones = zc ? parseCSV(zc).map(r => ({zone: r.zone, lat: +r.lat, lon: +r.lon, why: r.why})).filter(p => Number.isFinite(p.lat)) : [];
  const old = (await DB.all("projects")).find(p => p.name === P.name);
  if (opt.remote) P.remote = opt.remote;
  if (old && old.mymaps) P.mymaps = old.mymaps;
  if (old) { P.id = old.id; if (!opt.quiet) toast(`Updated ${P.name} – your records are kept`); } else if (!opt.quiet) toast(`Loaded ${P.name}: ${P.targets.length} targets, ${P.collars.length} collars`);
  await DB.put("projects", P);
  if (opt.quiet) { if (S.proj && S.proj.id === P.id) await setProject(P.id); return P; }
  await setProject(P.id); fitClaim(); show("map");
  return P;
}

// ------------------------------------------------------------------ projects sent by Tapeza (encrypted, on the app's own site)
const SYNC = {list: null, busy: false};
async function unlockTPZ(buf, pw) {
  const b = new Uint8Array(buf);
  if (String.fromCharCode(...b.slice(0, 4)) !== "TPZ1") throw new Error("not a Tapeza file");
  const salt = b.slice(4, 20), iv = b.slice(20, 36), body = b.slice(0, b.length - 32), ct = b.slice(36, b.length - 32), tag = b.slice(b.length - 32);
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt, iterations: 200000}, base, 512));
  const mk = await crypto.subtle.importKey("raw", bits.slice(32), {name: "HMAC", hash: "SHA-256"}, false, ["verify"]);
  if (!await crypto.subtle.verify("HMAC", mk, tag, body)) throw new Error("wrong passphrase");
  const ek = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-CTR", false, ["decrypt"]);
  return await crypto.subtle.decrypt({name: "AES-CTR", counter: iv, length: 128}, ek, ct);
}
async function fetchTPZ(name) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  let r; try { r = await fetch(new URL("projects/" + name, location.href), {cache: "no-cache", signal: ac.signal}); }
  catch (e) { throw new Error(e.name === "AbortError" ? "the site is slow to answer – try again in a few minutes" : "no connection to the site"); }
  finally { clearTimeout(t); }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("site not reachable (" + r.status + ")");
  return await r.arrayBuffer();
}
async function userCode(pw) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("tapeza-user-index"), iterations: 100000}, base, 64));
  return [...bits].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function unlockKey(buf, keyB64) {
  const b = new Uint8Array(buf), key = Uint8Array.from(atob(keyB64), c => c.charCodeAt(0));
  if (String.fromCharCode(...b.slice(0, 4)) !== "TPZ2") throw new Error("not a project file");
  const h = async t => new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...key, ...new TextEncoder().encode(t)])));
  const mk = await crypto.subtle.importKey("raw", await h("mac"), {name: "HMAC", hash: "SHA-256"}, false, ["verify"]);
  if (!await crypto.subtle.verify("HMAC", mk, b.slice(b.length - 32), b.slice(0, b.length - 32))) throw new Error("this project was re-locked – check for projects again");
  const ek = await crypto.subtle.importKey("raw", await h("enc"), "AES-CTR", false, ["decrypt"]);
  return await crypto.subtle.decrypt({name: "AES-CTR", counter: b.slice(4, 20), length: 128}, ek, b.slice(20, b.length - 32));
}
const normPass = p => String(p || "").trim().replace(/^["'“”‘’.,;:]+|["'“”‘’.,;:]+$/g, "").toLowerCase()
  .replace(/[\s_\u2010-\u2015\u2212]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-").replace(/^-|-$/g, "");
async function checkProjects(manual) {
  if (SYNC.busy) return; if (!window.crypto || !crypto.subtle) { if (manual) toast("This browser cannot unlock projects – open the app from its https address"); return; }
  if (!navigator.onLine) { if (manual) toast("No signal – try again when online"); renderSync(); return; }
  let pw = LS.get("syncpw", ""); const dev = LS.get("devreq", null);
  if (!pw && dev) return checkDevice(manual);
  if (!pw) { if (!manual) { renderSync(); return; }
    if (!confirm("Do you have a passphrase from the administrator?\n\nOK = type it now\nCancel = ask for access instead")) { askAccess(); return; }
    pw = (prompt("Enter your passphrase (from the administrator). It is asked once.") || "").trim(); if (!pw) return; }
  SYNC.busy = true; $("#syncmsg").textContent = "Checking…";
  try {
    // the passcode as typed, then as stored (phones add capitals, spaces and odd dashes): the first one with a list wins
    let code = "", ib = null, idx = null;
    for (const cand of [...new Set([pw, normPass(pw)])].filter(Boolean)) {
      const cc = (LS.get("syncpw", "") === cand && LS.get("synccode", "")) || await userCode(cand);
      const b = await fetchTPZ("u-" + cc + ".tpz");
      if (b) { try { idx = JSON.parse(new TextDecoder().decode(await unlockTPZ(b, cand))); pw = cand; code = cc; ib = b; break; } catch (e) { idx = null; } }
      if (!code) code = cc;
    }
    if (!idx) { const lb = await fetchTPZ("index.tpz");          // the older shared list (before people had their own)
      if (lb) { try { idx = JSON.parse(new TextDecoder().decode(await unlockTPZ(lb, pw))); idx.legacy = true; } catch (e) {} } }
    const jn = LS.get("join", null);
    const fresh = jn && (Date.now() - new Date(String(jn.at || "").replace(" ", "T")).getTime()) < 48 * 3600000;   // a new invitation: give the laptop time (it may be closed)
    if (!idx && jn && (jn.pw === pw || normPass(jn.pw) === normPass(pw)) && fresh) { LS.set("syncpw", pw); LS.set("synccode", code);
      $("#syncmsg").innerHTML = "Your invitation is still being set up – the administrator's laptop finishes it when Tapeza is open there. This phone checks by itself every minute; your projects appear here once it is ready."; return; }
    if (idx && jn && jn.pw === pw && !jn.ok) {                  // first opening of an invitation: is it this person?
      if (!contactMatches(jn, idx)) { LS.set("syncpw", ""); LS.set("synccode", ""); LS.set("join", null);
        $("#syncmsg").textContent = "This invitation was made for a different phone number or email. Ask the administrator to send you your own invitation."; toast("Invitation not for this phone number or email", 5000); return; }
      jn.ok = true; LS.set("join", jn); toast(`Welcome, ${idx.user || ""} – you are in`, 4000); }
    if (!idx) { LS.set("syncpw", ""); LS.set("synccode", ""); if (jn && !jn.ok) LS.set("join", null);
      const looks = /^[a-z]+-[a-z]+-[a-z]+-\d{2}$/.test(normPass(pw));
      $("#syncmsg").innerHTML = `<b style="color:#B00020">Passcode not recognised:</b> “${esc(pw)}”.<br>` +
        (looks ? "It has the right shape, so it is probably an old passcode (a newer invitation replaces it) or one letter or number is different. "
               : "Passcodes look like <b>amber-basalt-cobalt-42</b> – three words and a number, joined by dashes. ") +
        "Open the invitation link again, or ask the administrator to check it on the laptop (Phone users › Check a passphrase) or invite you again.";
      toast("Passcode not recognised", 4000); return; }
    LS.set("syncpw", pw); LS.set("synccode", code);
    await useList(idx);
  } catch (e) { $("#syncmsg").textContent = "Could not check: " + e.message; }
  finally { SYNC.busy = false; renderSync(); }
}
// ---- invitations: a link with the person's passcode; they confirm their phone number or email
const normPhone = p => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); if (d.length === 10 && d[0] === "0") d = "263" + d.slice(1); return d; };
const normEmail = e => { e = String(e || "").trim().toLowerCase(); return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : ""; };
function contactMatches(jn, idx) {
  if (!idx.phone && !idx.email) return true;                   // an older list without contact details
  const p = normPhone(jn.contact), e = normEmail(jn.contact);
  return (p && idx.phone && p.slice(-9) === String(idx.phone).slice(-9)) || (e && idx.email && e === String(idx.email).toLowerCase());
}
function readJoinLink() {
  const m = location.hash.match(/^#join=([A-Za-z0-9_-]+)/); if (!m) return null;
  history.replaceState(null, "", location.pathname + location.search);
  try { let t = m[1].replace(/-/g, "+").replace(/_/g, "/"); t += "=".repeat((4 - t.length % 4) % 4); return decodeURIComponent(escape(atob(t))); } catch (e) { return null; }
}
function enrol(pw) {
  openSheet(`<h2 style="margin:0 0 6px">Welcome to Tapeza Field</h2>
    <p class="mute" style="margin-top:0">You have been invited. To finish, confirm the phone number or email the invitation was sent to.</p>
    <label class="f" for="en-c">Your phone number or email</label><input id="en-c" placeholder="e.g. 0772 123 456 or name@example.com" autocomplete="email" inputmode="email">
    <button class="btn pri" id="en-go" style="width:100%;margin-top:12px">Join</button>
    <p class="mute" style="font-size:13px">Then add the app to your home screen: iPhone – Safari › Share › Add to Home Screen; Android – Chrome › ⋮ › Install app.</p>`);
  $("#en-go").onclick = () => { const c = $("#en-c").value.trim(); if (!normPhone(c) && !normEmail(c)) return toast("Type your phone number or email");
    LS.set("devreq", null); LS.set("join", {pw, contact: c, at: nowStamp()}); LS.set("syncpw", ""); LS.set("synccode", "");
    closeSheet(); show("send"); SYNC.busy = false; checkProjectsWith(pw); };
}
async function checkProjectsWith(pw) { LS.set("syncpw", pw); LS.set("synccode", ""); await checkProjects(false); }
setTimeout(() => { const pw = readJoinLink(); if (pw) enrol(pw); }, 300);
window.addEventListener("hashchange", () => { const pw = readJoinLink(); if (pw) enrol(pw); });

const INV_WORDS = ("amber basalt beacon cobalt copper dolerite emerald falcon granite gravel harbour hilltop indigo jasper kopje " +
  "lantern marula mopane nickel onyx pegmatite quartz reef sable shale tawny umber vein willow zircon").split(" ");
function makePasscode() { const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  return [0, 1, 2].map(() => INV_WORDS[r(INV_WORDS.length)]).join("-") + "-" + (10 + r(90)); }
function inviteText(name, pw) {
  const link = location.origin + location.pathname + "#join=" + btoa(unescape(encodeURIComponent(pw))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const first = (name || "").split(" ")[0];
  const sender = settings.name || (LS.get("syncuid", "") === "admin" ? "Martin January" : "The administrator");
  return `Hi ${first}, ${sender} has invited you to Tapeza Field, the phone app for checking exploration targets in the field.\n\n` +
    `1. Open this link on your phone: ${link}\n2. Confirm your phone number or email when it asks.\n` +
    `3. Add it to your home screen – iPhone: Safari › Share › Add to Home Screen. Android: Chrome › ⋮ › Install app.\n\n` +
    `Your projects appear once they are assigned to you. You can also start a field project and send the data back.\nIf the app asks for a passcode: ${pw}\n\nKeep this message private – it is your key to the app.`;
}
function canInvite() { return LS.get("syncuid", "") === "admin" && !!inboxCfg(); }
function openInvite() {
  if (!canInvite()) { shareAppLink(); return; }
  openSheet(`<h2 style="margin:0 0 6px">Invite someone</h2>
    <p class="mute" style="margin-top:0">They get the app link with their own passcode and confirm their phone number or email. Give a phone number, an email, or both.</p>
    <label class="f" for="iv-n">Name</label><input id="iv-n" autocomplete="off">
    <label class="f" for="iv-p">Phone number</label><input id="iv-p" inputmode="tel" placeholder="for WhatsApp or SMS">
    <label class="f" for="iv-e">Email</label><input id="iv-e" inputmode="email" placeholder="name@example.com">
    <button class="btn pri" id="iv-go" style="width:100%;margin-top:12px">Create invitation</button>
    <p class="mute" style="font-size:13px">Your laptop finishes the invitation the next time Tapeza's start screen opens (or Get field data). You then choose their projects there.</p>`);
  $("#iv-go").onclick = async () => {
    const name = $("#iv-n").value.trim(), phone = normPhone($("#iv-p").value), email = normEmail($("#iv-e").value);
    if (!name) return toast("Type their name"); if (!phone && !email) return toast("Give a phone number or an email");
    const c = inboxCfg(), pw = makePasscode(); $("#iv-go").disabled = true; $("#iv-go").textContent = "Sending to your laptop…";
    try {
      const body = new TextEncoder().encode(JSON.stringify({cmd: "invite", name, phone, email, pw, at: nowStamp()}));
      const locked = await lockForLaptop(body, c.key);
      const path = `inbox/${c.uid}/cmd_${nowStamp().replace(/\D/g, "").slice(0, 14)}_${uid()}.tpz`;
      const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`, {method: "PUT",
        headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"}, body: JSON.stringify({message: "Invitation", content: b64(locked)})});
      if (!r.ok) throw new Error(`the inbox refused it (${r.status})`);
      const L = LS.get("cmds", []); L.unshift({label: `Invite ${name}`, at: nowStamp(), check: {name}}); LS.set("cmds", L.slice(0, 40));
      sendInvite(name, phone, email, inviteText(name, pw));
    } catch (e) { toast("Not sent: " + e.message); $("#iv-go").disabled = false; $("#iv-go").textContent = "Create invitation"; }
  };
}
// send someone their invitation again: a NEW passcode (the old one stops working once your laptop has it)
async function reinvite(p) {
  if (!canInvite()) return toast("Only the administrator's phone can invite, and its messaging must be set up");
  if (p.device) return toast(`${p.name} signs in with their own phone key – no invitation needed`, 5000);
  if (!p.phone && !p.email) return toast(`No phone number or email for ${p.name} – invite them again from Invite someone`);
  if (!confirm(`Send ${p.name} a new invitation?\n\nThey get a new link and passcode; the old passcode stops working once your laptop has the new one.`)) return;
  const pw = makePasscode();
  try {
    await sendCmd({cmd: "invite", name: p.name, phone: p.phone || "", email: p.email || "", pw}, `Invite ${p.name} again`, {name: p.name});
    closeSheet(); setTimeout(() => sendInvite(p.name, p.phone || "", p.email || "", inviteText(p.name, pw)), 450);
  } catch (e) { toast("Not sent: " + e.message); }
}
function sendInvite(name, phone, email, txt) {
  const q = encodeURIComponent(txt);
  openSheet(`<h2 style="margin:0 0 6px">Send the invitation to ${esc(name)}</h2>
    <div class="list">
      ${phone ? `<a class="opt" href="https://wa.me/${phone}?text=${q}" target="_blank" rel="noopener"><span class="ic">💬</span><b>WhatsApp</b></a>
      <a class="opt" href="sms:+${phone}?&body=${q}"><span class="ic">✉️</span><b>SMS</b></a>` : ""}
      ${email ? `<a class="opt" href="mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Your invitation to Tapeza Field")}&body=${q}"><span class="ic">📧</span><b>Email</b></a>` : ""}
      <button class="opt" id="iv-share" style="width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left"><span class="ic">📤</span><b>Another app…</b></button>
      <button class="opt" id="iv-copy" style="width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left"><span class="ic">📋</span><b>Copy the message</b></button></div>
    <p class="mute" style="font-size:13px">Then choose their projects on the laptop: Phone users and projects › tick › Apply changes.</p>`);
  $("#iv-share").onclick = async () => { try { await navigator.share({title: "Tapeza Field invitation", text: txt}); } catch (e) {} };
  $("#iv-copy").onclick = async () => { try { await navigator.clipboard.writeText(txt); toast("Copied"); } catch (e) { prompt("Copy this:", txt); } };
}
function shareAppLink() {
  const txt = `Tapeza Field – the phone app for checking exploration targets: ${location.origin + location.pathname}\nOpen it, tap "Ask for access (new user)" and send the request to the administrator.`;
  if (navigator.share) navigator.share({title: "Tapeza Field", text: txt}).catch(() => {}); else navigator.clipboard.writeText(txt).then(() => toast("Link copied"));
}

// ---- reports the administrator sent with a project (locked with the project's key)
const listEntry = P => { const L = SYNC.list || LS.get("synclist", []); return P && P.remote ? L.find(r => r.id === P.remote.id) : null; };
async function reportCache() { return await caches.open("tapeza-reports-v1"); }
async function getReports(rp) {
  const cache = await reportCache(), tag = `tpz-reports/${rp.code}/${(rp.reports_at || "").replace(/\D/g, "")}/`;
  const have = await Promise.all(rp.reports.map(r => cache.match(tag + r.name)));
  if (have.every(Boolean)) return Object.fromEntries(await Promise.all(rp.reports.map(async (r, i) => [r.name, await have[i].blob()])));
  if (!navigator.onLine) throw new Error("no signal – the reports download once, then open offline");
  const b = await fetchTPZ(rp.code + "-r.tpz"); if (!b) throw new Error("the reports are not on the site any more – check for projects");
  const zip = await JSZip.loadAsync(await unlockKey(b, rp.key)), out = {};
  for (const k of (await cache.keys())) if (k.url.includes(`tpz-reports/${rp.code}/`)) await cache.delete(k);
  for (const r of rp.reports) { const f = zip.file(r.name); if (!f) continue;
    const type = r.name.endsWith(".pdf") ? "application/pdf" : r.name.endsWith(".png") ? "image/png" : "text/html";
    out[r.name] = new Blob([await f.async("uint8array")], {type}); await cache.put(tag + r.name, new Response(out[r.name], {headers: {"Content-Type": type}})); }
  return out;
}
async function openReports(rp) {
  rp = rp || listEntry(S.proj);
  if (!rp || !(rp.reports || []).length) { openSheet(`<h2 style="margin:0 0 6px">Reports</h2><p class="mute">The administrator has not sent reports for ${esc(S.proj ? S.proj.name : "this project")} yet. They arrive after a run, or when sent from the laptop.</p>`); return; }
  openSheet(`<h2 style="margin:0 0 4px">Reports – ${esc(rp.title)}</h2><p class="mute" style="margin-top:0">Sent ${esc((rp.reports_at || "").replace("T", " "))}. Downloaded once, then they open without signal.</p>
    <div class="list" id="replist">${rp.reports.map(r => `<div class="it"><div class="pill" style="background:#1F3864">${r.name.endsWith(".html") ? "🗺" : "📄"}</div>
      <div class="grow"><b>${esc(r.title)}</b><div class="mute" style="font-size:13px">${(r.bytes / 1e6).toFixed(1)} MB · made ${esc((r.made || "").replace("T", " "))}</div></div>
      <button class="btn sm pri" data-ropen="${esc(r.name)}">Open</button><button class="btn sm" data-rshare="${esc(r.name)}" aria-label="Share">📤</button></div>`).join("")}</div>
    <p class="mute" id="repmsg" style="font-size:13px"></p>`);
  const go = async (name, share) => { $("#repmsg").textContent = "Getting the reports…";
    try { const all = await getReports(rp), b = all[name]; if (!b) throw new Error("not in the download");
      $("#repmsg").textContent = "";
      if (share && navigator.canShare && navigator.canShare({files: [new File([b], name, {type: b.type})]})) await navigator.share({files: [new File([b], name, {type: b.type})], title: name});
      else { const u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.target = "_blank"; a.rel = "noopener";
        if (share) a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000); }
    } catch (e) { if (e.name !== "AbortError") $("#repmsg").textContent = "Could not open: " + e.message; } };
  $$("#replist [data-ropen]").forEach(b => b.onclick = () => go(b.dataset.ropen, false));
  $$("#replist [data-rshare]").forEach(b => b.onclick = () => go(b.dataset.rshare, true));
}

// ---- first enrolment: a welcome on how the app works (shown once, and kept in the chat with the administrator)
const WELCOME = [
  ["🗺 Map", "Your assigned projects, the claim and the targets, coloured by priority. Tap the title bar to switch project; Layers adds geology maps and satellite images."],
  ["🎯 Targets", "The list of targets, best first. Tap one to walk to it: the arrow and distance guide you, and it works without signal."],
  ["✏️ Record", "At a target, tap Record here: say what you found (status first), add photos, minerals seen and structural readings. Identify a mineral helps name what you see."],
  ["📤 Sending back", "What you record goes to the administrator by itself whenever you have signal. Nothing is lost offline."],
  ["🧭 Field projects", "No project yet? Start a field project, walk the ground and send it back – the administrator runs Tapeza on it."],
  ["📄 Reports", "When the administrator sends a project's reports, open them from the Reports button on the map. They open offline after the first download."],
  ["💬 Messages", "Use the 💬 button for questions, queries and requests – to the administrator, or to the team on the same project."],
  ["🧭 Route plan", "Targets › Plan the shortest route: the order that covers the unchecked targets in the least walking (Priority 1 first if you like), with distance and time. Start, and the map guides you stop by stop."],
  ["📡 Geophysics survey", "More › Geophysics survey lines lists every line with its start and end coordinates and its direction (true and magnetic). Walk: the arrow takes you station by station along the line; tap Done ✓ at each one."],
  ["📏 Ruler", "The ruler button on the map measures distance, direction and area by tapping the map or by walking with GPS, and has a millimetre ruler on the screen for samples."],
  ["🚙 Getting there", "Ask the 💬 assistant for directions with 📍 on: it gives a road route to the claim (or a target) and draws it on the map. As you come within 3 km, the nearest target to check appears at the top of the map – tap Go."],
  ["🤖 Tapeza Assistant", "Questions about the project – a target's position, its drill holes, what was found there, which targets come first, progress, the reports – are answered at once by the Tapeza Assistant, from the project's own data, with the source. Anything else, and every request, goes to the administrator."]];
function welcome(idx) {
  const me = idx.uid, first = (idx.user || "").split(" ")[0];
  LS.set("welcomed", nowStamp());
  const txt = `Welcome to Tapeza Field${first ? ", " + first : ""}!\n\n` + WELCOME.map(([a, b]) => `${a} – ${b}`).join("\n\n") +
    "\n\nAny problem, reply here. – Martin January, administrator";
  const d = chatStore("u-" + me); d.msgs["00000000000000_welcome.tpz"] = {from: "admin", name: "Martin January (administrator)", text: txt, kind: "message", at: nowStamp()};
  LS.set("chat_u-" + me, d); chatBadge();
  openSheet(`<h2 style="margin:0 0 4px">Welcome${first ? ", " + esc(first) : ""} 👋</h2>
    <p class="mute" style="margin-top:0">You are enrolled on Tapeza Field. Here is how it works:</p>
    <div class="list">${WELCOME.map(([a, b]) => `<div class="it" style="align-items:flex-start"><div class="grow"><b>${a}</b><div class="mute" style="font-size:13.5px">${b}</div></div></div>`).join("")}</div>
    <button class="btn pri" id="wl-ok" style="width:100%;margin-top:12px">Start</button>
    <p class="mute" style="font-size:12.5px">This guide is kept in 💬 Messages › Administrator, and under More › Help.</p>`);
  $("#wl-ok").onclick = () => closeSheet();
}

// ---- messages: project team chats and a direct line to the administrator, through the inbox repository
const CHAT = {busy: false, open: null, t: null};
const KIND_COL = {query: "#1F6FB2", request: "#B5651D"};
function chatThreads() {
  const c = inboxCfg(); if (!c) return [];
  const me = LS.get("syncuid", ""), L = SYNC.list || LS.get("synclist", []), T = [];
  L.filter(rp => rp.key && rp.code).forEach(rp => T.push({id: "p-" + rp.code, title: rp.title, sub: "Project team: " + (["the administrator", ...(rp.team || [])].join(", ")), key: rp.key, icon: "👥"}));
  if (me === "admin") LS.get("dm", []).forEach(d => T.push({id: "u-" + d.uid, title: d.name, sub: "Just you and " + d.name, key: d.key, icon: "👤"}));
  else T.unshift({id: "u-" + me, title: "Administrator", sub: "Just you and the administrator", key: c.key, icon: "🛡"});
  return T;
}
const chatStore = id => LS.get("chat_" + id, {msgs: {}, read: ""});
const chatUnread = id => { const d = chatStore(id), me = LS.get("syncuid", ""); return Object.entries(d.msgs).filter(([k, m]) => k > d.read && m.from !== me).length; };
async function ghJSON(c, path) {
  const r = await fetch(`https://api.github.com/repos/${c.repo}/${path}`, {cache: "no-store", headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"}});
  if (r.status === 404 || r.status === 409) return null; if (!r.ok) throw new Error("the message box answered " + r.status); return await r.json();
}
async function pollChat(manual) {
  const c = inboxCfg(); if (!c || CHAT.busy || !navigator.onLine) return; CHAT.busy = true;
  try {
    const T = chatThreads(), want = new Map(T.map(t => [t.id, t]));
    const tree = await ghJSON(c, "git/trees/HEAD?recursive=1"); if (!tree) return;
    for (const e of tree.tree || []) {
      const m = e.path.match(/^chat\/([^/]+)\/([^/]+\.tpz)$/); if (!m || !want.has(m[1])) continue;
      const d = chatStore(m[1]); if (d.msgs[m[2]]) continue;
      try { const j = await ghJSON(c, "contents/" + e.path); const raw = unb64(j.content.replace(/\s/g, ""));
        d.msgs[m[2]] = JSON.parse(new TextDecoder().decode(await unlockKey(raw.buffer, want.get(m[1]).key)));
      } catch (er) { d.msgs[m[2]] = {from: "?", name: "?", text: "(could not be opened – locked with an older key)", at: ""}; }
      LS.set("chat_" + m[1], d);
    }
  } catch (e) { if (manual) toast("Messages: " + e.message); }
  finally { CHAT.busy = false; chatBadge(); if (CHAT.open) drawChat(); else if ($("#chatlist")) drawChatList(); }
}
function chatBadge() { const n = chatThreads().reduce((a, t) => a + chatUnread(t.id), 0), b = $("#b-msg"); if (!b) return;
  b.style.display = inboxCfg() ? "" : "none"; $("#msgn").textContent = n || ""; $("#msgn").style.display = n ? "" : "none";
  if (n > (CHAT.last || 0) && CHAT.last != null) toast(`💬 ${n} new message${n > 1 ? "s" : ""}`); CHAT.last = n; }
function openChats() {
  if (!inboxCfg()) { openSheet(`<h2>Messages</h2><p class="mute">${LS.get("syncuid", "") === "admin"
    ? "Messages and the Tapeza Assistant travel through the field-data inbox, which is not set up for this phone yet. On the laptop: start screen › Messages (or Phone users and projects › Messaging setup…). Then tap Projects › Check for new projects here."
    : "Messages work once the administrator has given this phone access to projects. Tap Projects › Check for new projects."}</p>`); return; }
  CHAT.open = null; openSheet(`<h2 style="margin:0 0 6px">Messages</h2><div class="list" id="chatlist"></div>`); drawChatList(); pollChat(true);
}
function drawChatList() {
  const el = $("#chatlist"); if (!el) return; const T = chatThreads();
  el.innerHTML = T.map(t => { const d = chatStore(t.id), last = Object.keys(d.msgs).sort().pop(), lm = last ? d.msgs[last] : null, u = chatUnread(t.id);
    return `<div class="it" data-chat="${esc(t.id)}" role="button"><div class="pill" style="background:${u ? "#C0392B" : "#1F3864"}">${t.icon}</div>
    <div class="grow"><b>${esc(t.title)}</b>${u ? ` <span style="color:#C0392B;font-weight:700">· ${u} new</span>` : ""}<div class="mute" style="font-size:13px">${lm ? esc((lm.name || "") + ": " + (lm.text || "").slice(0, 60)) : esc(t.sub)}</div></div></div>`; }).join("")
    || '<p class="mute">No conversations yet – they appear once projects are assigned to you.</p>';
  $$("#chatlist [data-chat]").forEach(r => r.onclick = () => openChat(T.find(t => t.id === r.dataset.chat)));
}
function openChat(t) {
  CHAT.open = t;
  openSheet(`<h2 style="margin:0 0 2px">${t.icon} ${esc(t.title)}</h2><p class="mute" style="margin:0 0 8px;font-size:13px">${esc(t.sub)}</p>
    <div id="chatv" style="max-height:52vh;overflow:auto;padding:4px 0"></div>
    <div class="chips" id="chatkind" style="margin:8px 0 6px">${["message", "query", "request"].map((k, i) => `<label><input type="radio" name="ck" value="${k}" ${i ? "" : "checked"}><span>${k[0].toUpperCase() + k.slice(1)}</span></label>`).join("")}</div>
    <div style="display:flex;gap:8px"><button class="btn" id="chatpos" aria-pressed="false" title="Send my position with the message" style="padding:0 10px">📍</button><textarea id="chatin" rows="2" style="flex:1" placeholder="Type a message"></textarea><button class="btn pri" id="chatgo">Send</button></div>
    <p class="mute" id="chatposmsg" style="font-size:12.5px;margin:4px 0 0;display:none">Your position goes with this message (for directions).</p>
    <p style="margin:8px 0 0"><a href="#" id="chatback">‹ All conversations</a></p>`);
  $("#chatback").onclick = e => { e.preventDefault(); openChats(); };
  $("#chatgo").onclick = () => sendChat(t);
  $("#chatpos").onclick = () => { const on = $("#chatpos").getAttribute("aria-pressed") !== "true";
    if (on) { startGPS(); if (!S.me) toast("Waiting for GPS – it is added once there is a fix"); }
    $("#chatpos").setAttribute("aria-pressed", on); $("#chatpos").style.background = on ? "#1F3864" : ""; $("#chatposmsg").style.display = on ? "" : "none"; };
  if (/direction|route|road|get to|get there|way to/i.test($("#chatin").value)) $("#chatpos").click();
  drawChat(); clearInterval(CHAT.t); CHAT.t = setInterval(() => { if (!sheet.classList.contains("on") || CHAT.open !== t) { clearInterval(CHAT.t); CHAT.open = null; return; } pollChat(false); }, 20000);
}
function drawChat() {
  const t = CHAT.open, el = $("#chatv"); if (!t || !el) return;
  const d = chatStore(t.id), me = LS.get("syncuid", ""), keys = Object.keys(d.msgs).sort();
  el.innerHTML = keys.map(k => { const m = d.msgs[k], mine = m.from === me;
    return `<div style="display:flex;justify-content:${mine ? "flex-end" : "flex-start"};margin:6px 0"><div style="max-width:82%;background:${mine ? "#E6EEF8" : m.from === "assistant" ? "#EAF5EE" : "#F3F0E6"};border-radius:10px;padding:7px 10px">
      <div class="mute" style="font-size:11.5px">${mine ? "You" : (m.from === "assistant" ? "🤖 " : "") + esc(m.name || "?")} · ${esc((m.at || "").replace("T", " ").slice(5, 16))}</div>
      ${m.kind && KIND_COL[m.kind] ? `<b style="color:${KIND_COL[m.kind]};font-size:12px">${m.kind.toUpperCase()}</b> ` : ""}${linkify(esc(m.text || "")).replace(/\n/g, "<br>")}
      ${m.pos ? '<div class="mute" style="font-size:11.5px">📍 position sent</div>' : ""}
      ${m.route ? `<button class="btn sm pri" data-route="${esc(k)}" style="margin-top:6px">🗺 Show the route on the map</button>` : ""}</div></div>`; }).join("") || '<p class="mute">No messages yet. Ask a question or send a request.</p>';
  el.scrollTop = el.scrollHeight;
  $$("#chatv [data-route]").forEach(b => b.onclick = () => showRoute(d.msgs[b.dataset.route].route));
  if (keys.length) { d.read = keys[keys.length - 1]; LS.set("chat_" + t.id, d); chatBadge(); }
}
async function sendChat(t) {
  const c = inboxCfg(), txt = $("#chatin").value.trim(); if (!txt || !c) return;
  if (!navigator.onLine) return toast("No signal – try again when online");
  const kind = (document.querySelector('input[name="ck"]:checked') || {}).value || "message", at = nowStamp();
  const me = LS.get("syncuid", ""), m = {from: me, name: me === "admin" ? (settings.name || "Martin January") + " (administrator)" : (LS.get("syncuser", "") || settings.name || "Field user"),
    text: txt.slice(0, 4000), kind, at, project: t.id.startsWith("p-") ? t.title : ""};
  if ($("#chatpos").getAttribute("aria-pressed") === "true") { if (!S.me) return toast("No GPS fix yet – wait a moment, or untick 📍");
    m.pos = [+S.me.lat.toFixed(6), +S.me.lon.toFixed(6), Math.round(S.me.acc)]; }
  const name = new Date().toISOString().replace(/\D/g, "").slice(0, 14) + "_" + me + "_" + uid() + ".tpz";
  $("#chatgo").disabled = true;
  try { const body = await lockForLaptop(new TextEncoder().encode(JSON.stringify(m)), t.key);
    const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/chat/${t.id}/${name}`, {method: "PUT",
      headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"}, body: JSON.stringify({message: "Message", content: b64(body)})});
    if (!r.ok) throw new Error("not accepted (" + r.status + ")");
    const d = chatStore(t.id); d.msgs[name] = m; LS.set("chat_" + t.id, d); $("#chatin").value = ""; drawChat();
  } catch (e) { toast("Not sent: " + e.message); } finally { $("#chatgo").disabled = false; }
}
$("#b-msg").onclick = openChats;
// ---- a discovery peg: one point (GPS or tapped on the map) sent to the administrator as a request for a Tapeza run
function openPeg(pt) {
  const p = pt || (S.me ? {lat: S.me.lat, lon: S.me.lon, acc: S.me.acc, src: "GPS"} : null);
  openSheet(`<h2 style="margin:0 0 6px">Discovery peg – request a run</h2>
    <div class="mute" style="font-size:13.5px;margin-bottom:10px">Tapeza runs on a block round this point. The request goes to Martin, who starts the run.</div>
    <div class="card" style="padding:10px"><b>Point</b><div id="pegpt" style="margin-top:4px">${p ? `${coordTxt(p.lat, p.lon)}<div class="mute" style="font-size:12.5px">${p.src}${p.acc ? ` ± ${Math.round(p.acc)} m` : ""}</div>` : "No GPS fix yet"}</div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm" id="peggps">📍 Use my position</button><button class="btn sm" id="pegmap">🗺 Tap on the map</button></div></div>
    <label style="display:block;margin-top:10px">Block size <select id="pegsize"><option value="500">500 m</option><option value="1000" selected>1 km</option><option value="2000">2 km</option></select></label>
    <label style="display:block;margin-top:10px">Note (optional)<input id="pegnote" placeholder="e.g. quartz vein with old pits" style="width:100%"></label>
    <button class="btn" id="peggo" style="margin-top:12px;width:100%" ${p ? "" : "disabled"}>Send the run request</button>`);
  $("#peggps").onclick = () => { if (!S.me) { startGPS(); return toast("Waiting for a GPS fix…"); } openPeg({lat: S.me.lat, lon: S.me.lon, acc: S.me.acc, src: "GPS"}); };
  $("#pegmap").onclick = () => { closeSheet(); show("map"); toast("Tap the peg position on the map", 4000);
    map.once("click", e => openPeg({lat: e.latlng.lat, lon: e.latlng.lng, src: "tapped on the map"})); };
  if (p) $("#peggo").onclick = () => sendPeg(p, +$("#pegsize").value, $("#pegnote").value.trim());
}
async function sendPeg(p, size, note) {
  const c = inboxCfg(), T = chatThreads(), t = T[0];
  if (!c || !t) return toast("Messages are not set up on this phone yet");
  if (!navigator.onLine) return toast("No signal – try again when online");
  const me = LS.get("syncuid", ""), at = nowStamp();
  const m = {from: me, name: me === "admin" ? (settings.name || "Martin January") + " (administrator)" : (LS.get("syncuser", "") || settings.name || "Field user"),
    text: `Discovery peg at ${p.lat.toFixed(6)}, ${p.lon.toFixed(6)} – run Tapeza on it (${size} m block).${note ? " " + note.slice(0, 300) : ""}`,
    kind: "message", at, project: t.id.startsWith("p-") ? t.title : "", pos: [+p.lat.toFixed(6), +p.lon.toFixed(6), Math.round(p.acc || 0)]};
  const name = new Date().toISOString().replace(/\D/g, "").slice(0, 14) + "_" + me + "_" + uid() + ".tpz";
  try { const body = await lockForLaptop(new TextEncoder().encode(JSON.stringify(m)), t.key);
    const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/chat/${t.id}/${name}`, {method: "PUT",
      headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"}, body: JSON.stringify({message: "Run request", content: b64(body)})});
    if (!r.ok) throw new Error("not accepted (" + r.status + ")");
    const d = chatStore(t.id); d.msgs[name] = m; LS.set("chat_" + t.id, d); closeSheet(); toast("Run request sent to Martin", 3500);
  } catch (e) { toast("Not sent: " + e.message); }
}
function linkify(h) { return h.replace(/(https:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.includes("google.com/maps") ? "Open in Google Maps" : u}</a>`); }
let routeLayer = null;
function showRoute(g) {
  if (!g || !g.coordinates) return; if (routeLayer) map.removeLayer(routeLayer);
  const end = g.coordinates[g.coordinates.length - 1];
  routeLayer = L.featureGroup([L.polyline(g.coordinates.map(c => [c[1], c[0]]), {color: "#1E88E5", weight: 5, opacity: 0.85}),
    L.circleMarker([end[1], end[0]], {radius: 7, color: "#fff", weight: 2, fillColor: "#1E88E5", fillOpacity: 1})]).addTo(map);
  CHAT.open = null; closeSheet(); show("map"); map.fitBounds(routeLayer.getBounds().pad(0.1)); startGPS(); S.follow = false;
  toast("Route shown in blue. Near the claim, the nearest target to check appears at the top.", 5000);
}
$("#b-guide").onclick = () => openSheet(`<h2 style="margin:0 0 8px">How the app works</h2><div class="list">${WELCOME.map(([a, b]) => `<div class="it" style="align-items:flex-start"><div class="grow"><b>${a}</b><div class="mute" style="font-size:13.5px">${b}</div></div></div>`).join("")}</div>`);
setInterval(() => { if (navigator.onLine && document.visibilityState === "visible" && !CHAT.open) pollChat(false); }, 120000);
setTimeout(() => { chatBadge(); pollChat(false); }, 2500);

// ---- people who asked for access from this phone: the phone keeps its own key; the administrator approves it on the laptop
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function sha256hex(u8) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", u8))].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function devFile(pubB64) { return "d-" + (await sha256hex(unb64(pubB64))).slice(0, 24) + ".tpz"; }
async function devCode(pubB64) { const h = (await sha256hex(unb64(pubB64))).toUpperCase(); return h.slice(0, 3) + "-" + h.slice(3, 6); }
async function unlockDevice(buf, jwk) {
  const b = new Uint8Array(buf);
  if (String.fromCharCode(...b.slice(0, 4)) !== "TPZ3") throw new Error("not a list for this phone");
  const priv = await crypto.subtle.importKey("jwk", jwk, {name: "ECDH", namedCurve: "P-256"}, false, ["deriveBits"]);
  const epk = await crypto.subtle.importKey("raw", b.slice(4, 69), {name: "ECDH", namedCurve: "P-256"}, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name: "ECDH", public: epk}, priv, 256));
  return await unlockKey(b.slice(69).buffer, b64(shared));
}
async function checkDevice(manual) {
  const dev = LS.get("devreq", null); if (!dev) return;
  SYNC.busy = true; if (manual) $("#syncmsg").textContent = "Checking…";
  try {
    const buf = await fetchTPZ(dev.file);
    if (!buf) {
      $("#syncmsg").innerHTML = dev.approved
        ? "The administrator has removed this phone's access. Projects already on the phone are kept. Ask them if this is a mistake."
        : `Waiting for the administrator to approve <b>${esc(dev.name)}</b> (request code <b>${esc(dev.code)}</b>). This phone checks by itself; once approved, your projects appear here. Not sent yet? <a href="#" id="resend">Send the request again</a>.`;
      const r = $("#resend"); if (r) r.onclick = e => { e.preventDefault(); sendRequest(true); };
      if (dev.approved) { SYNC.list = []; LS.set("synclist", []); }
      return;
    }
    const idx = JSON.parse(new TextDecoder().decode(await unlockDevice(buf, dev.jwk)));
    if (idx.rejected) {                                   // the administrator said no – show why
      if (dev.rejected !== idx.at) { dev.rejected = idx.at; LS.set("devreq", dev); toast("Your access request was not approved", 5000); }
      $("#syncmsg").innerHTML = `<b style="color:#B00020">Your request was not approved.</b><br>Reason: “${esc(idx.reason || "not given")}”` +
        `<br><span class="mute">If this changes, your projects appear here by themselves. <a href="#" id="resend">Send the request again</a> · <a href="#" id="rq-cancel">Cancel the request</a></span>`;
      const r = $("#resend"); if (r) r.onclick = e => { e.preventDefault(); sendRequest(true); };
      const x = $("#rq-cancel"); if (x) x.onclick = e => { e.preventDefault(); if (confirm("Cancel the request?")) { LS.set("devreq", null); renderSync(); } };
      return;
    }
    if (!dev.approved) { dev.approved = nowStamp(); LS.set("devreq", dev); toast("Access approved – welcome, " + (idx.user || dev.name)); }
    await useList(idx);
  } catch (e) { $("#syncmsg").textContent = "Could not check: " + e.message; }
  finally { SYNC.busy = false; renderSync(); }
}
function requestText(dev) {
  const j = {v: 1, n: dev.name, c: dev.contact, p: dev.phone || "", e: dev.email || "", k: dev.pub, t: dev.asked};
  const t = btoa(unescape(encodeURIComponent(JSON.stringify(j)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `Tapeza Field: ${dev.name} asks for access` + (dev.contact ? ` (${dev.contact})` : "") + `. Request code ${dev.code}.\n\n` +
    `Administrator – approve on your phone: ${location.origin + location.pathname}#approve=${t}\n\n` +
    `(Or on the laptop: Phone users and projects › Approve an access request, and paste this whole message.)\n\nTAPEZA-REQUEST:${t}`;
}
// ---- the administrator approves a request on the phone: the link (or pasted text) -> choose projects -> the laptop finishes it
function parseRequest(text) {
  const m = String(text || "").match(/(?:TAPEZA-REQUEST:|#approve=)([A-Za-z0-9_-]+)/) || String(text || "").match(/^([A-Za-z0-9_-]{40,})$/);
  if (!m) return null;
  try { let t = m[1].replace(/-/g, "+").replace(/_/g, "/"); t += "=".repeat((4 - t.length % 4) % 4);
    const j = JSON.parse(decodeURIComponent(escape(atob(t)))); return j && j.k && j.n ? Object.assign(j, {raw: m[1]}) : null; } catch (e) { return null; }
}
async function openApprove(text) {
  if (!(LS.get("syncuid", "") === "admin" && inboxCfg())) { openSheet(`<h2>Approve a request</h2><p class="mute">Only the administrator's phone can approve requests, and its messaging must be set up. Forward the request to the administrator.</p>`); return; }
  if (!text) { openSheet(`<h2 style="margin:0 0 6px">Approve or reject a request</h2><p class="mute" style="margin-top:0">Paste the request message the person sent you.</p>
      <textarea id="ap-txt" rows="5" placeholder="Tapeza Field: … asks for access … TAPEZA-REQUEST:…"></textarea><button class="btn pri" id="ap-next" style="width:100%;margin-top:10px">Next</button>`);
    $("#ap-next").onclick = () => openApprove($("#ap-txt").value || " "); return; }
  const r = parseRequest(text); if (!r) return toast("That is not a Tapeza access request", 4000);
  const code = await devCode(r.k), list = SYNC.list || LS.get("synclist", []);
  openSheet(`<h2 style="margin:0 0 4px">Approve ${esc(r.n)}?</h2>
    <div class="mute" style="font-size:13.5px">${esc([r.p && "+" + r.p, r.e].filter(Boolean).join(" · ") || r.c || "")}${r.t ? " · asked " + esc(String(r.t).replace("T", " ").slice(0, 16)) : ""}</div>
    <div class="card" style="text-align:center;margin:10px 0"><div class="mute">Request code</div><div class="big" style="letter-spacing:2px">${esc(code)}</div>
      <div class="mute" style="font-size:12.5px">Check that ${esc(r.n)} sees the same code on their phone.</div></div>
    <label class="f">Projects ${esc(r.n.split(" ")[0])} may see</label>
    <div class="list" id="ap-pl">${list.map(p => `<label class="opt"><input type="checkbox" value="${esc(p.id)}" style="width:22px;height:22px"><div class="grow"><b>${esc(p.title)}</b><div class="mute" style="font-size:12.5px">${p.targets ?? "?"} targets</div></div></label>`).join("") || '<p class="mute">No projects on the site yet.</p>'}</div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn pri grow" id="ap-ok">✓ Approve</button><button class="btn grow" id="ap-rej" style="color:#B00020;border-color:#B00020">✗ Reject</button></div>
    <button class="btn" id="ap-no" style="width:100%;margin-top:6px">Not now</button>
    <p class="mute" style="font-size:12.5px">Your laptop finishes the approval the next time Tapeza is open (or within 5 minutes if the assistant runs in the background). ${esc(r.n.split(" ")[0])}'s projects then appear by themselves.</p>`);
  $("#ap-no").onclick = () => closeSheet();
  $("#ap-rej").onclick = () => openReject(r);
  $("#ap-ok").onclick = async () => {
    const pick = $$("#ap-pl input:checked").map(i => i.value), c = inboxCfg();
    if (!pick.length && !confirm(`Approve ${r.n} with no projects yet? You can give projects later on the laptop.`)) return;
    $("#ap-ok").disabled = true; $("#ap-ok").textContent = "Sending to your laptop…";
    try { const body = new TextEncoder().encode(JSON.stringify({cmd: "approve", request: "TAPEZA-REQUEST:" + r.raw, assign: pick, at: nowStamp()}));
      const path = `inbox/${c.uid}/cmd_${nowStamp().replace(/\D/g, "").slice(0, 14)}_${uid()}.tpz`;
      const res = await fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`, {method: "PUT",
        headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"}, body: JSON.stringify({message: "Approval", content: b64(await lockForLaptop(body, c.key))})});
      if (!res.ok) throw new Error(`the inbox refused it (${res.status})`);
      const L = LS.get("cmds", []); L.unshift({label: `Approve ${r.n} (${pick.length} project${pick.length === 1 ? "" : "s"})`, at: nowStamp(), check: {name: r.n}}); LS.set("cmds", L.slice(0, 40));
      closeSheet(); toast(`✓ ${r.n} approved – your laptop finishes it`, 5000);
    } catch (e) { toast("Not sent: " + e.message); $("#ap-ok").disabled = false; $("#ap-ok").textContent = "Approve"; }
  };
}
const REJECT_REASONS = ["We do not know you yet – please contact the administrator first",
  "Please ask again using your work phone number or email", "This project is confidential – access is for the project team only",
  "Please send the request again with your full name", "Your access will be arranged by your supervisor"];
function openReject(r) {
  openSheet(`<h2 style="margin:0 0 4px">Reject ${esc(r.n)}?</h2><p class="mute" style="margin-top:0">Choose the reason – ${esc(r.n.split(" ")[0])}'s phone shows it.</p>
    <div class="list" id="rj-l">${REJECT_REASONS.map((t, i) => `<label class="opt"><input type="radio" name="rj" value="${i}" style="width:22px;height:22px"><div class="grow">${esc(t)}</div></label>`).join("")}
      <label class="opt"><input type="radio" name="rj" value="other" style="width:22px;height:22px"><div class="grow">Another reason…</div></label></div>
    <textarea id="rj-txt" rows="2" placeholder="Type the reason" style="display:none;margin-top:8px"></textarea>
    <button class="btn" id="rj-ok" style="width:100%;margin-top:12px;color:#fff;background:#B00020;border-color:#B00020">✗ Reject and tell ${esc(r.n.split(" ")[0])}</button>
    <button class="btn" id="rj-back" style="width:100%;margin-top:6px">Back</button>`);
  $$("#rj-l input").forEach(i => i.onchange = () => { $("#rj-txt").style.display = i.value === "other" && i.checked ? "block" : "none"; if (i.value === "other") $("#rj-txt").focus(); });
  $("#rj-back").onclick = () => openApprove("TAPEZA-REQUEST:" + r.raw);
  $("#rj-ok").onclick = async () => {
    const sel = $$("#rj-l input:checked")[0];
    const reason = !sel ? "" : sel.value === "other" ? $("#rj-txt").value.trim() : REJECT_REASONS[+sel.value];
    if (!reason) return toast("Choose or type the reason");
    $("#rj-ok").disabled = true; $("#rj-ok").textContent = "Sending to your laptop…";
    try { await sendCmd({cmd: "reject", request: "TAPEZA-REQUEST:" + r.raw, reason}, `Rejected ${r.n} – “${reason.slice(0, 40)}”`, {refused: r.n});
      closeSheet(); toast(`✗ ${r.n} rejected – your laptop tells them`, 5000);
    } catch (e) { toast("Not sent: " + e.message); $("#rj-ok").disabled = false; $("#rj-ok").textContent = "✗ Reject"; }
  };
}
// ---- Administrator page: everything that waits for you
const isAdmin = () => LS.get("syncuid", "") === "admin";
async function sendCmd(obj, label, check) {
  const c = inboxCfg(); if (!c) throw new Error("messaging is not set up");
  const body = new TextEncoder().encode(JSON.stringify(Object.assign({at: nowStamp()}, obj)));
  const path = `inbox/${c.uid}/cmd_${nowStamp().replace(/\D/g, "").slice(0, 14)}_${uid()}.tpz`;
  const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`, {method: "PUT",
    headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"}, body: JSON.stringify({message: label, content: b64(await lockForLaptop(body, c.key))})});
  if (!r.ok) throw new Error(`the inbox refused it (${r.status})`);
  const L = LS.get("cmds", []); L.unshift({label, at: nowStamp(), check, id: path.split("/").pop()}); LS.set("cmds", L.slice(0, 40));
}
function cmdResult(x) {                                 // what the laptop reported for this instruction: {ok, why} or null
  return x.id ? (LS.get("cmdres", []) || []).find(r => r.id === x.id) || null : null;
}
function cmdDone(x) {                                   // has the laptop finished it? (seen in the newest list from the laptop)
  const r = cmdResult(x); if (r) return true;            // done or failed – either way it is no longer waiting
  const sent = new Date(String(x.at || "").replace(" ", "T")).getTime(), lu = new Date(String(LS.get("listUpdated", "") || "").replace(" ", "T")).getTime();
  if (!x.id && ((Date.now() - sent) > 86400000 || (lu && lu - sent > 15 * 60000))) return true;   // sent before results were reported: the laptop has been through it since
  const P = LS.get("people", []), ch = x.check || {};
  if (ch.refused) return (LS.get("refused", []) || []).includes(ch.refused);
  if (ch.name) return P.some(p => p.name === ch.name);
  if (ch.uid) { const p = P.find(q => q.uid === ch.uid); return !!p && [...(p.projects || [])].sort().join() === [...(ch.projects || [])].sort().join(); }
  return false;
}
function needsAnswer() {                                // requests, and questions the assistant left for you
  const out = [];
  for (const t of chatThreads()) {
    const d = chatStore(t.id), ks = Object.keys(d.msgs).sort();
    ks.forEach((k, i) => { const m = d.msgs[k]; if (["admin", "assistant", "?"].includes(m.from)) return;
      const later = ks.slice(i + 1).map(x => d.msgs[x]);
      if (later.some(x => x.from === "admin")) return;
      const asst = later.find(x => x.from === "assistant");
      if (m.kind === "request" || (asst && /left (it|this) for Martin|marked it for Martin/.test(asst.text || "")))
        out.push({t, m}); }); }
  return out;
}
function adminCount() {
  if (!isAdmin()) return 0;
  const todo = LS.get("todo", {}), P = LS.get("people", []);
  return needsAnswer().length + (todo.field_projects || []).length + P.filter(p => !(p.projects || []).length).length + LS.get("cmds", []).filter(x => !cmdDone(x)).length + openRequests().length;
}
function openRequests() {                               // access requests from the Google Form that you have not answered yet
  const acted = new Set(LS.get("cmds", []).map(x => (x.check || {}).name || (x.check || {}).refused).filter(Boolean));
  return (LS.get("reqs", []) || []).filter(q => !acted.has(q.name));
}
function openAdmin() {
  if (!isAdmin()) return;
  const na = needsAnswer(), todo = LS.get("todo", {}), P = LS.get("people", []), cmds = LS.get("cmds", []), list = SYNC.list || LS.get("synclist", []);
  const waiting = cmds.filter(x => !cmdDone(x)), done = cmds.filter(cmdDone).slice(0, 5), lu = LS.get("listUpdated", "");
  const sec = (t, n) => `<h3 style="margin:16px 0 6px">${t}${n ? ` <span class="mbadge">${n}</span>` : ""}</h3>`;
  openSheet(`<h2 style="margin:0 0 2px">🛡 Administrator</h2><p class="mute" style="margin:0;font-size:13px">Everything waiting for your approval or answer.${lu ? ` Laptop last updated the lists ${esc(lu.replace("T", " ").slice(0, 16))}.` : ""}</p>
    ${sec("Needs your answer", na.length)}
    ${na.length ? `<div class="list">${na.map((x, i) => `<div class="it" data-na="${i}" role="button"><div class="pill" style="background:${x.m.kind === "request" ? "#B5651D" : "#1F6FB2"}">${x.m.kind === "request" ? "R" : "?"}</div>
      <div class="grow"><b>${esc(x.m.name || "?")}</b> <span class="mute" style="font-size:12.5px">${esc(x.t.title)} · ${esc((x.m.at || "").replace("T", " ").slice(5, 16))}</span><div style="font-size:14px">${esc((x.m.text || "").slice(0, 120))}</div></div><span class="mute">›</span></div>`).join("")}</div>`
      : '<p class="mute" style="margin:0">Nothing waiting. The assistant answers what the project data can answer; the rest comes here.</p>'}
    ${sec("Access requests", openRequests().length)}
    ${openRequests().length ? `<div class="list">${openRequests().map((q, i) => `<div class="it"><div class="pill" style="background:#B5651D">${esc((q.name || "?")[0])}</div>
      <div class="grow"><b>${esc(q.name)}</b><div class="mute" style="font-size:12.5px">${esc(q.contact || "")} · code ${esc(q.code)}${q.asked ? " · " + esc(String(q.asked).replace("T", " ").slice(5, 16)) : ""}</div></div>
      <div style="display:flex;flex-direction:column;gap:4px"><button class="btn sm" data-rqa="${i}" style="color:#1B7F4B;font-weight:700">✓ Approve</button><button class="btn sm" data-rqr="${i}" style="color:#B00020;font-weight:700">✗ Reject</button></div></div>`).join("")}</div>`
      : '<p class="mute" style="margin:0">No requests waiting. New ones arrive here by themselves.</p>'}
    ${sec("People and access", P.filter(p => !(p.projects || []).length).length)}
    <div class="row" style="gap:8px"><button class="btn pri grow" id="ad-appr">✅ Approve a request</button><button class="btn grow" id="ad-inv">✉️ Invite</button></div>
    <div class="list" style="margin-top:8px">${P.map(p => `<div class="it"><div class="pill" style="background:${(p.projects || []).length ? "#1F3864" : "#C0392B"}">${esc((p.name || "?")[0])}</div>
      <div class="grow"><b>${esc(p.name)}</b><div class="mute" style="font-size:12.5px">${esc([p.phone && "+" + p.phone, p.email].filter(Boolean).join(" · "))}${(p.projects || []).length ? ` · ${p.projects.length} project${p.projects.length > 1 ? "s" : ""}` : " · <b style='color:#C0392B'>no projects yet</b>"}</div></div>
      <div style="display:flex;flex-direction:column;gap:4px"><button class="btn sm" data-pp="${esc(p.uid)}">Projects</button>${p.device ? "" : `<button class="btn sm" data-ri="${esc(p.uid)}">↻ Invite again</button>`}</div></div>`).join("") || '<p class="mute" style="margin:0">No one besides you yet.</p>'}</div>
    ${sec("Field projects to run", (todo.field_projects || []).length)}
    ${(todo.field_projects || []).length ? `<div class="list">${todo.field_projects.map(f => `<div class="it"><div class="pill" style="background:#C9A227">F</div><div class="grow"><b>${esc(f.name)}</b><div class="mute" style="font-size:12.5px">from ${esc(f.by || "a phone")}${f.when ? " · " + esc(f.when.replace("T", " ")) : ""}</div></div></div>`).join("")}</div>
      <p class="mute" style="font-size:12.5px">Run them on the laptop: start screen › Run Tapeza on field projects.</p>` : '<p class="mute" style="margin:0">None waiting.</p>'}
    ${sec("Waiting for your laptop", waiting.length)}
    ${waiting.length ? `<div class="list">${waiting.map(x => `<div class="it"><div class="pill" style="background:#9AA3B2">⏳</div><div class="grow">${esc(x.label)}<div class="mute" style="font-size:12.5px">sent ${esc(x.at.replace("T", " ").slice(5, 16))}</div></div><button class="btn sm" data-cx="${esc(x.at + "|" + x.label)}" title="Remove from this list">✕</button></div>`).join("")}</div>
      <p class="mute" style="font-size:12.5px">Done the next time Tapeza is open on the laptop (or within 5 minutes if it answers in the background).</p>` : '<p class="mute" style="margin:0">Nothing waiting.</p>'}
    ${done.filter(x => (cmdResult(x) || {}).ok === false).map(x => `<div class="it"><div class="pill" style="background:#B00020">✗</div><div class="grow">${esc(x.label)}
      <div style="font-size:12.5px;color:#B00020">Not done on the laptop: ${esc(cmdResult(x).why || "unknown reason")}</div></div></div>`).join("")}
    ${done.length ? `<p class="mute" style="font-size:12.5px;margin-top:10px">Done: ${done.filter(x => (cmdResult(x) || {}).ok !== false).map(x => esc(x.label) + (x.id || x.check && (x.check.name ? P.some(p => p.name === x.check.name) : false) ? "" : " (not confirmed – send again if needed)")).join(" · ")}</p>` : ""}`);
  $$("#sheetin [data-na]").forEach(r => r.onclick = () => openChat(na[+r.dataset.na].t));
  $("#ad-appr").onclick = () => openApprove(""); $("#ad-inv").onclick = () => openInvite();
  $$("#sheetin [data-ri]").forEach(b => b.onclick = () => { const p = P.find(q => q.uid === b.dataset.ri); if (p) reinvite(p); });
  $$("#sheetin [data-cx]").forEach(b => b.onclick = () => {       // drop an item that will never be confirmed
    if (!confirm("Remove this from the waiting list? (It does not undo anything on the laptop.)")) return;
    LS.set("cmds", LS.get("cmds", []).filter(x => x.at + "|" + x.label !== b.dataset.cx)); openAdmin();
  });
  const RQ = openRequests();
  $$("#sheetin [data-rqa]").forEach(b => b.onclick = () => openApprove(RQ[+b.dataset.rqa].raw));
  $$("#sheetin [data-rqr]").forEach(b => b.onclick = () => { const r = parseRequest(RQ[+b.dataset.rqr].raw); if (r) openReject(r); });
  $$("#sheetin [data-pp]").forEach(b => b.onclick = () => {
    const p = P.find(q => q.uid === b.dataset.pp);
    openSheet(`<h2 style="margin:0 0 6px">Projects for ${esc(p.name)}</h2>
      <div class="list" id="pp-l">${list.map(r => `<label class="opt"><input type="checkbox" value="${esc(r.id)}" ${(p.projects || []).includes(r.id) ? "checked" : ""} style="width:22px;height:22px"><div class="grow"><b>${esc(r.title)}</b><div class="mute" style="font-size:12.5px">${r.targets ?? "?"} targets</div></div></label>`).join("")}</div>
      <button class="btn pri" id="pp-ok" style="width:100%;margin-top:12px">Save</button>
      <p class="mute" style="font-size:12.5px">Taking a project away gives it a new key, so their phone can no longer open it. Your laptop makes the change.</p>`);
    $("#pp-ok").onclick = async () => { const want = $$("#pp-l input:checked").map(i => i.value); $("#pp-ok").disabled = true;
      try { await sendCmd({cmd: "assign", uid: p.uid, projects: want}, `Projects for ${p.name}: ${want.length}`, {uid: p.uid, projects: want}); toast("Sent – your laptop makes the change", 4000); openAdmin(); }
      catch (e) { toast("Not sent: " + e.message); $("#pp-ok").disabled = false; } };
  });
}
// ---- Ask Tapeza on the phone: answers at once from this phone's copy of the project (works offline); the rest goes to the laptop's assistant
const ASK = {log: []};
const KBSTOP = new Set("a an the is are was were be to of in on at for and or i we you it this that what which who how when where do does did can could should would will there their my our your me us please hi hello ok thanks tell show give find".split(" "));
const kbWords = t => new Set(String(t).toLowerCase().match(/[a-z0-9]+/g)?.filter(w => w.length > 1 && !KBSTOP.has(w)) || []);
const kbTids = t => [...new Set((String(t).toLowerCase().match(/\bt\s?0*\d{1,3}\b/g) || []).map(x => "t" + +x.replace(/\D/g, "")))].sort().join();
function kbVerified(q, P) {                              // an answer the administrator verified (what Ask Tapeza has learned)
  const a = kbWords(q); let best = null;
  for (const it of LS.get("kb", [])) {
    if (it.project && P && it.project !== P.name && it.project !== (P.remote || {}).id) continue;
    if (kbTids(q) !== kbTids(it.q)) continue;
    const b = kbWords(it.q), inter = [...a].filter(x => b.has(x)).length, s = inter / new Set([...a, ...b]).size;
    if (s >= 0.5 && (!best || s > best.s)) best = {s, it};
  }
  return best && best.it;
}
async function askFeedback(x, vote, correction) {
  const P = S.proj, cmd = {cmd: "feedback", q: x.q, a: x.a, vote, project: P ? P.name : "", correction: correction || ""};
  try { if (!inboxCfg() || !navigator.onLine) throw new Error("offline"); await sendCmd(cmd, "Feedback on an answer"); toast(vote > 0 ? "Thanks – kept as a good answer" : correction ? "Correction sent – it becomes the verified answer" : "Marked wrong – the laptop will look again", 3000); }
  catch (e) { const Q = LS.get("fbq", []); Q.push(cmd); LS.set("fbq", Q); toast("Saved – sent when there is signal", 2500); }
  const L = LS.get("cmds", []); if (L.length && L[0].label === "Feedback on an answer") { L.shift(); LS.set("cmds", L); }   // not a task for the Administrator page
}
setInterval(async () => { const Q = LS.get("fbq", []); if (!Q.length || !navigator.onLine || !inboxCfg()) return;
  try { await sendCmd(Q[0], "Feedback on an answer"); Q.shift(); LS.set("fbq", Q); const L = LS.get("cmds", []); if (L.length && L[0].label === "Feedback on an answer") { L.shift(); LS.set("cmds", L); } } catch (e) {} }, 60000);
function askLocal(q) {
  const P = S.proj, low = q.toLowerCase(), me = S.me ? [S.me.lat, S.me.lon] : null;
  const kv = kbVerified(q, P);
  if (kv) return {a: `${kv.a}\n\nVerified answer – ${kv.by || "Martin January"}, ${kv.at || ""}`};
  if (/\b(learn\w*|lessons?|signals?|hit rate|what works|worked|work best|field results say|hits? and miss\w*)\b/.test(low)) {
    const LL = LS.get("lessons", []), name = P ? (P.name || "").toLowerCase() : "";
    const x = LL.find(l => name && (l.project || "").toLowerCase() === name) || (P ? null : LL[0]);
    if (x) return {a: x.lines.slice(0, 3).join("\n") + `\n\nSource: ${x.project} field results (learned on the laptop)`};
    if (P) return {a: "No field results learned for this project yet – record target checks and send them to the laptop."};
  }
  if (/\b(gps|gnss|location|position)\b/.test(low) &&/\b(accura\w*|precis\w*|error|reliab\w*|good|garmin|compare\w*|other)\b/.test(low))
    return {a: `Tapeza Field uses your phone's own GPS${S.me ? ` – right now ± ${Math.round(S.me.acc)} m` : ""} (shown under the GPS dot).\n`
      + `Phones: typically within about 5 m under open sky; worse near trees, buildings and in valleys.\n`
      + `Handheld GPS units do about the same in open ground. Wait for ± under 5 m before recording; for pegging use a surveyor's GPS.\n\n`
      + `Source: GPS.gov (GPS accuracy)`};
  const GEN = [[/get(ting)? started|how (do|can) i (start|begin)|first (time|steps?)|new to (tapeza|the app)|where do i start/,
      "1. Open the link Martin sent and enter your passcode – your projects download.\n2. Home › Switch to pick a project; the map shows its targets.\n"
      + "3. Walk to a target (Targets › tap one: arrow and distance), then Record here – status first, photos, minerals.\n"
      + "4. What you record goes to the laptop by itself whenever you have signal."],
    [/what (is|does) (tapeza|this app)|how does (tapeza|the app|this app) work/, "Tapeza Field takes the exploration targets Martin's laptop found on a claim into the field: "
      + "it guides you to each target, records what you find, and sends it back so the targets can be re-ranked."],
    [/what can (you|i) ask|what (do|can) you (do|answer)|how do i use (you|ask tapeza)/, "Ask about this project: a target (“T05”), the nearest target, which first, progress, the route, survey lines.\n"
      + "Name another project of yours to ask about it (sent to the laptop assistant)."]];
  const gq = GEN.find(([re]) => re.test(low)); if (gq) return {a: gq[1] + "\n\nSource: Tapeza Field guide"};
  const other = (SYNC.list || LS.get("synclist", [])).find(rp => rp.title && (!P || rp.title.toLowerCase() !== (P.name || "").toLowerCase())
    && rp.title.toLowerCase().split(/\s+/).map(w => w.replace(/[^a-z0-9]/g, "")).filter(w => w.length > 2 && !/^(gold|claim|claims|mine|mines|near|project|exploration|open|spaces|the|and|area|block|rerun)$/.test(w))
      .some(w => new RegExp("\\b" + w + "\\b").test(low)));
  if (other) return {a: `${other.title} is answered by the laptop assistant – tap Send to the Tapeza Assistant.`, send: true, noresearch: true};
  const src = P ? `Source: this phone's copy of ${P.name}${P.received ? " (" + String(P.received).slice(0, 10) + ")" : ""}` : "";
  const dist = t => me ? distBrg(me, [t.lat, t.lon]) : null;
  const tinfo = t => { const d = dist(t); return `${t.id} – Priority ${t.priority}, ${statusOf(t.id).toLowerCase()}` + (d ? `, ${fmtDist(d[0])} ${compass(d[1])}` : ""); };
  if (!P) return {a: "Open a project first (Home › Switch), then ask about its targets."};
  const T = P.targets || [], left = T.filter(t => statusOf(t.id) === "Not visited");
  const ids = (q.match(/\bt\s?\d{1,3}\b/gi) || []).map(x => x.replace(/\s/g, "").toUpperCase());
  if (/\b(direction|road|drive|get to the claim|how do i get|how do we get|way to)\b/.test(low))
    return {a: "Road directions need the road maps on the laptop. Send this to the assistant with 📍 your position and it answers with the route.", send: true, pos: true};
  if (ids.length) {
    const out = ids.map(id => { const t = T.find(x => x.id.toUpperCase() === id || x.id.toUpperCase() === id.replace(/^T0?/, "T0") || +x.id.replace(/\D/g, "") === +id.replace(/\D/g, ""));
      if (!t) return `${id}: not in ${P.name}.`;
      const recs = S.records.filter(r => r.target === t.id), last = recs.sort((a, b) => (b.time || "").localeCompare(a.time || ""))[0];
      return [tinfo(t), t.x ? `Position ${Math.round(t.x)} E ${Math.round(t.y)} N (UTM ${P.zone}${P.south ? "S" : "N"}) · ${(+t.lat).toFixed(6)}, ${(+t.lon).toFixed(6)}` : coordTxt(t.lat, t.lon),
        t.host ? `Rock you may find: ${t.host}` : "", t.work && +t.work > 0 ? `Old workings: ${t.work} within 100 m` : "", t.next ? `What to do there: ${t.next}` : "",
        last ? `Last record: ${last.status || last.kind} ${String(last.time || "").slice(0, 16).replace("T", " ")}${last.notes ? " – " + last.notes : ""}` : "No record here yet.",
        (P.collars || []).filter(c => c.target === t.id).map(c => `Hole ${c.id}: drill ${c.az}°, ${Math.abs(c.dip)}° down, ${c.len} m`).join("\n")].filter(Boolean).join("\n"); });
    return {a: out.join("\n\n") + "\n\n" + src, go: ids.length === 1 ? (T.find(x => out[0].startsWith(x.id)) || {}).id : null};
  }
  if (/\b(nearest|closest|near me|nearby)\b/.test(low)) {
    if (!me) return {a: "Waiting for GPS – try again in a moment outside."};
    const nb = nearestToCheck(P, null); return nb ? {a: `Nearest target to check: ${tinfo(nb.t)}.\n\n${src}`, go: nb.t.id} : {a: "Every target here has a record."};
  }
  if (/\b(shortest|route|order|plan|cover|visit all)\b/.test(low)) return {a: "Opening the route plan – it works out the shortest order from where you stand.", act: () => { show("targets"); planSheet(); }};
  if (/\b(best|first|priorit|most promising|which targets?|start)\b/.test(low)) {
    const LL = (LS.get("lessons", []).find(l => P && (l.project || "").toLowerCase() === (P.name || "").toLowerCase()) || {lines: []}).lines;
    const nb = (LL.find(l => /^Next targets the learning picked/.test(l)) || "").replace(/^.*?:\s*/, "").replace(/\.$/, "").split(/,\s*/).filter(Boolean);
    const open = new Set(left.map(t => t.id.toUpperCase())), pick = nb.filter(id => open.has(id.toUpperCase()));
    if (pick.length) return {a: "Best next, learned from your field results:\n" + pick.slice(0, 3).map((id, i) => `${i + 1}. ${id}`).join("\n") + "\n\nSource: field learning on the laptop", go: pick[0]};
    const L = left.slice().sort((a, b) => a.priority - b.priority || (a.rank || 99) - (b.rank || 99)).slice(0, 6);
    return {a: L.length ? "Targets still to check, best first:\n" + L.map(tinfo).join("\n") + "\n\n" + src : "Every target here has a record."};
  }
  if (/\b(progress|how many|left|remaining|done|summary)\b/.test(low)) {
    const st = T.map(t => statusOf(t.id)), hit = st.filter(x => /hit/i.test(x)).length, miss = st.filter(x => /miss/i.test(x)).length;
    const p1 = left.filter(t => +t.priority === 1).map(t => t.id);
    return {a: `${P.name}: ${T.length} targets, ${T.length - left.length} checked (${hit} mineralised, ${miss} barren). Priority 1 still to check: ${p1.join(", ") || "none"}.\n` +
      `Records on this phone: ${S.records.length}${Object.keys(LS.get("dirty", {})).length ? " – some still to send" : ", all sent"}.\n\n${src}`};
  }
  if (/\b(survey|line|lines|station|stations|geophysic|magnetic)\b/.test(low)) {
    const sv = P.survey && (P.survey.ground || P.survey.drone); if (!sv) return {a: "This project has no survey plan on the phone yet – the laptop makes it (More ▾ › Magnetic survey plan)."};
    const D = svDone(P), lm = q.match(/\bL\s?0*(\d{1,3})\b/i);
    if (lm) { const l = sv.lines.find(x => +x.id.replace(/\D/g, "") === +lm[1]); if (l) return {a: `${l.id} (${SVK[l.kind] || l.kind}): start ${coordTxt(l.a[0], l.a[1])}, end ${coordTxt(l.b[0], l.b[1])}, ${fmtDist(l.len)}, direction ${Math.round(l.bt)}° true / ${Math.round(l.bm)}° magnetic.\n\n${src} survey plan`, act: () => openSurvey(l.id)}; }
    const tot = sv.lines.reduce((a, l) => a + (sv.stations && sv.stations[l.id] ? sv.stations[l.id].length : 0), 0);
    return {a: `${sv.lines.length} survey lines, ${sv.spacing || "?"} m apart, direction ${Math.round(sv.bt)}° true / ${Math.round(sv.bm)}° magnetic. Stations done: ${Object.keys(D).length} of ${tot}.\n\n${src} survey plan`, act: () => openSurvey()};
  }
  if (/\b(report|reports|pdf)\b/.test(low)) return {a: "Opening the reports the administrator sent for this project.", act: () => openReports()};
  const g = WELCOME.map(([h, b]) => ({h, b, n: low.split(/\W+/).filter(w => w.length > 3 && (h + " " + b).toLowerCase().includes(w)).length})).filter(x => x.n).sort((a, b) => b.n - a.n);
  if (g.length && /\b(how|where|what|can i|button|app)\b/.test(low)) return {a: g.slice(0, 2).map(x => `${x.h} – ${x.b}`).join("\n\n") + "\n\nSource: the Tapeza Field guide"};
  return {a: "I can't answer that from this phone's copy of the project. Send it to the Tapeza Assistant on the laptop – it has the full data, the road maps and Martin's earlier answers.", send: true};
}
const RSTOP = new Set("tapeza app application phone field market compared compare other".split(" "));
async function wikiResearch(q, force) {
  if (/\b(price|prices|today|current|currently|now|latest|news|weather|rain|exchange rate|cost|costs|tax|royalt\w*|law|licen[cs]e fee)\b/i.test(q)) return null;
  const qw = [...kbWords(q)].filter(w => w.length > 2 && !RSTOP.has(w)); if (!qw.length) return null;
  // peer-reviewed publications only (OpenAlex): one abstract sentence per paper, quoted as written, with authors, year, journal and DOI
  const need = force ? 1 : qw.length > 1 ? Math.max(2, Math.ceil(qw.length / 2)) : 1;
  const r = await (await fetch("https://api.openalex.org/works?per-page=12&filter=has_abstract:true&select=title,doi,publication_year,authorships,primary_location,abstract_inverted_index,type&search="
    + encodeURIComponent(qw.join(" ")))).json();
  const found = [];
  for (const w of r.results || []) {
    if (w.type && !["article", "review", "book-chapter", "report", "dissertation"].includes(w.type)) continue;
    const pos = []; Object.entries(w.abstract_inverted_index || {}).forEach(([word, ps]) => ps.forEach(p => pos.push([p, word])));
    const text = pos.sort((a, b) => a[0] - b[0]).map(x => x[1]).join(" ");
    const sents = text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(s => s.trim()).filter(s => s.length >= 50 && s.length <= 420);
    const tw = kbWords(w.title || ""); let best = null;
    sents.forEach((s, i) => { const sw = kbWords(s), m = x => sw.has(x) || (x.length > 6 && [...sw].some(y => y.startsWith(x.slice(0, 6))));
      const hit = new Set(qw.filter(x => m(x) || tw.has(x))), ins = qw.filter(m).length;
      if (hit.size >= need && ins) { const sc = hit.size + ins * 0.5 + (i < 3 ? 0.3 : 0); if (!best || sc > best.sc) best = {sc, s}; } });
    if (best) { const au = (w.authorships || []).map(a => (a.author || {}).display_name || "").filter(Boolean);
      const src = ((w.primary_location || {}).source || {}).display_name || "";
      found.push({sc: best.sc, s: best.s, line: `“${best.s}” – ${au.length ? au[0].split(" ").pop() : "Anon."}${au.length > 1 ? " et al." : ""} (${w.publication_year || ""})${src ? ", " + src : ""}${w.doi ? " " + w.doi : ""}`}); }
  }
  if (!found.length) return null;
  found.sort((a, b) => b.sc - a.sc); const top = found.slice(0, 2);
  ASK.refs = top.map(x => x.line);                         // the full reference and the original sentence, shown when asked
  return top.map(x => plainWords(x.s)).join("\n") + `\n\nSource: ${top.length} peer-reviewed publication${top.length > 1 ? "s" : ""} – ask “which publication?” for the reference.`;
}
const PLAINW = [[/\butili[sz](e|es|ed|ing)\b/gi, "us$1"], [/\bapproximately\b/gi, "about"], [/\bdemonstrat(e|es|ed)\b/gi, "show$1"], [/\bfacilitat(e|es|ed)\b/gi, "help$1"],
  [/\bsubsequently\b/gi, "later"], [/\bin order to\b/gi, "to"], [/\ba number of\b/gi, "several"], [/\bprior to\b/gi, "before"], [/\bnumerous\b/gi, "many"],
  [/\bin the vicinity of\b/gi, "near"], [/\bdue to the fact that\b/gi, "because"], [/\bthe majority of\b/gi, "most"]];
const OPENW = /^(in (this|the present) (study|paper|work|contribution),?\s*|here,?\s*we\s+(show|report|present|demonstrate|find)\s+(that\s+)?|we\s+(show|report|find|demonstrate|suggest|propose|argue)\s+that\s+|our (results|data|findings) (show|suggest|indicate|demonstrate)\s+that\s+|(this|the) (study|paper|work) (shows|demonstrates|suggests|reveals|indicates)\s+that\s+|(the )?results (show|suggest|indicate|demonstrate|reveal)\s+that\s+|it (is|was) (found|shown|suggested) that\s+)/i;
function plainWords(s) {                                   // the same statement in plainer words; numbers, minerals, places and findings untouched
  let t = s.replace(/\s*\((?:[^()]*?\d{4}[^()]*?|[^()]*?et al\.?[^()]*?|e\.g\.[^()]*|i\.e\.[^()]*)\)/g, "").replace(/\s*\[[\d,\s–-]+\]/g, "");
  for (let k = 0; k < 3; k++) { const t2 = t.replace(OPENW, "").trim(); if (t2 === t) break; t = t2; }
  PLAINW.forEach(([a, b]) => { t = t.replace(a, b); });
  t = t.replace(/\s{2,}/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : s;
}
function openAsk() {
  const draw = () => {
    $("#askv").innerHTML = ASK.log.map((x, i) => `<div style="text-align:right;margin:6px 0"><span style="background:#E6EEF8;border-radius:10px;padding:6px 10px;display:inline-block">${esc(x.q)}</span></div>
      <div style="margin:6px 0"><div style="background:#EAF5EE;border-radius:10px;padding:8px 10px;display:inline-block;max-width:92%">🤖 ${esc(x.a).replace(/\n/g, "<br>")}
      ${x.go ? `<div><button class="btn sm pri" data-ago="${esc(x.go)}" style="margin-top:6px">Go to ${esc(x.go)}</button></div>` : ""}
      ${x.send ? `<div><button class="btn sm" data-asend="${i}" style="margin-top:6px">Send to the Tapeza Assistant</button></div>` : ""}
      ${x.fb ? `<div class="mute" style="font-size:12px;margin-top:6px">${esc(x.fb)}</div>` : `<div style="margin-top:6px;display:flex;gap:6px"><button class="btn sm" data-afb="${i}:1">👍</button><button class="btn sm" data-afb="${i}:-1">👎</button>${isAdmin() ? `<button class="btn sm" data-afix="${i}">✎ Correct</button>` : ""}</div>`}</div></div>`).join("")
      || '<p class="mute">Ask about this project: a target (“T14”), the nearest target, which to do first, progress, the survey lines, the reports – or how to do something in the app. Answers come from this phone, even without signal.</p>';
    $("#askv").scrollTop = 1e6;
    $$("#askv [data-ago]").forEach(b => b.onclick = () => goTo("t", b.dataset.ago));
    $$("#askv [data-afb]").forEach(b => b.onclick = () => { const [i, v] = b.dataset.afb.split(":").map(Number), x = ASK.log[i];
      x.fb = v > 0 ? "👍 Thanks – Tapeza learns from this." : "👎 Marked wrong – the laptop assistant will look again."; askFeedback(x, v); draw(); });
    $$("#askv [data-asrch]").forEach(b => b.onclick = async () => { const x = ASK.log[+b.dataset.asrch];
      if (!navigator.onLine) return toast("Searching needs signal");
      const y = {q: "🔎 " + x.q, a: "Searching the verified references…"}; ASK.log.push(y); draw();
      const w = await wikiResearch(x.q, true).catch(() => null);
      y.a = w || "Nothing clear found in the verified references – try other words."; draw(); });
    $$("#askv [data-afix]").forEach(b => b.onclick = () => { const x = ASK.log[+b.dataset.afix], t = prompt("The right answer:", x.a.split("\n\n")[0]);
      if (t && t.trim()) { x.fb = "✎ Your correction is now the verified answer."; askFeedback(x, -1, t.trim() + "\n\nSource: correction by Martin January"); draw(); } });
    $$("#askv [data-asend]").forEach(b => b.onclick = async () => { const x = ASK.log[+b.dataset.asend];
      const T = chatThreads(), P = S.proj, t = isAdmin() ? T.find(y => P && P.remote && y.id === "p-" + (listEntry(P) || {}).code) || T[0] : T.find(y => y.id.startsWith("u-"));
      if (!t) return toast("Messages are not set up on this phone yet");
      openChat(t); $("#chatin").value = x.q; if (x.pos && $("#chatpos").getAttribute("aria-pressed") !== "true") $("#chatpos").click(); });
  };
  openSheet(`<h2 style="margin:0 0 6px">🤖 Ask Tapeza</h2><div id="askv" style="max-height:56vh;overflow:auto"></div>
    <div class="chips" style="margin:8px 0">${["Nearest target", "Which first?", "Progress", "Shortest route", "Survey lines"].map(c => `<button class="btn sm" data-aq="${c}">${c}</button>`).join(" ")}</div>
    <div style="display:flex;gap:8px"><input id="askin" placeholder="Ask a question" style="flex:1"><button class="btn pri" id="askgo">Ask</button></div>`);
  const ask = async q => { q = (q || $("#askin").value).trim(); if (!q) return;
    if (ASK.refs && ASK.refs.length && q.length < 120 && /\b(which|what) (publication|paper|journal|article|study|reference|source)\b|\bwho (wrote|said|published)\b|\bauthors?\b|\breferences?\b|\bcitations?\b|\bdoi\b/i.test(q)) {
      ASK.log.push({q, a: ASK.refs.join("\n\n")}); $("#askin").value = ""; return draw(); }
    let r = askLocal(q); const x = Object.assign({q}, r); ASK.log.push(x); $("#askin").value = ""; draw(); if (r.act) setTimeout(r.act, 700);
    if (((r.send && !r.noresearch) || /^Open a project first/.test(r.a || "")) && navigator.onLine) {                       // not in this phone's data: look it up (a quoted, linked source – nothing made up)
      x.a = "Looking it up…"; x.send = false; draw();
      const w = await wikiResearch(q).catch(() => null);
      if (w) { x.a = w; } else { Object.assign(x, r); }
      draw();
    } };
  $("#askgo").onclick = () => ask(); $("#askin").onkeydown = e => { if (e.key === "Enter") ask(); };
  $$("#sheetin [data-aq]").forEach(b => b.onclick = () => ask(b.dataset.aq));
  draw();
}
function readApproveLink() { const m = location.hash.match(/^#approve=([A-Za-z0-9_-]+)/); if (!m) return null; history.replaceState(null, "", location.pathname + location.search); return "#approve=" + m[1]; }
setTimeout(() => { const a = readApproveLink(); if (a) openApprove(a); }, 900);
window.addEventListener("hashchange", () => { const a = readApproveLink(); if (a) openApprove(a); });
// the administrator's own contacts: a request goes straight to them, already addressed (WhatsApp, SMS or email)
const ADMIN_CONTACT = {name: "Martin January", wa: "263713811523", email: "martinjanuary@gmail.com"};
// the request goes straight to the administrator's request box (a Google Form only they can read), when they have set one up
async function sendToBox(dev) {
  try {
    const r = await fetch(new URL("projects/reqbox.json", location.href), {cache: "no-cache"}); if (!r.ok) return false;
    const box = await r.json(); if (!box.action || !box.entry) return false;
    const body = new URLSearchParams(); body.set(box.entry, requestText(dev));
    await fetch(box.action, {method: "POST", mode: "no-cors", body});      // Google answers without CORS headers: sent is sent
    dev.sent = nowStamp(); dev.via = "box"; LS.set("devreq", dev); return true;
  } catch (e) { return false; }
}
async function sendRequest(again) {
  const dev = LS.get("devreq", null); if (!dev) return;
  if (await sendToBox(dev)) {
    openSheet(`<h2 style="margin:0 0 6px">✓ Request sent</h2><p>Your request went straight to ${esc(ADMIN_CONTACT.name)}. Nothing else to do.</p>
      <div class="card" style="text-align:center"><div class="mute">Request code</div><div class="big" style="letter-spacing:2px">${esc(dev.code)}</div></div>
      <p class="mute" style="font-size:13px">This phone checks by itself; your projects appear here once you are approved. If ${esc(ADMIN_CONTACT.name.split(" ")[0])} phones you, check you both see the same code.</p>
      <button class="btn pri" id="rq-ok" style="width:100%">OK</button><button class="btn" id="rq-also" style="width:100%;margin-top:8px">Also send by WhatsApp, SMS or email</button>`);
    $("#rq-ok").onclick = closeSheet; $("#rq-also").onclick = () => shareRequest();
    return;
  }
  shareRequest();
}
function shareRequest() {
  const dev = LS.get("devreq", null); if (!dev) return;
  const text = requestText(dev), A = ADMIN_CONTACT, enc = encodeURIComponent;
  openSheet(`<h2 style="margin:0 0 6px">Send your request to ${esc(A.name)}</h2>
    <p class="mute" style="margin-top:0">Tap one – the message is ready and addressed. Just press <b>Send</b> in the app that opens.</p>
    <a class="btn pri" style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;margin-top:6px;text-decoration:none;color:#fff" href="https://wa.me/${A.wa}?text=${enc(text)}" target="_blank" rel="noopener" id="rq-wa">💬 WhatsApp</a>
    <a class="btn" style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;margin-top:8px;text-decoration:none;color:inherit" href="sms:+${A.wa}?body=${enc(text)}" id="rq-sms">✉️ SMS</a>
    <a class="btn" style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;margin-top:8px;text-decoration:none;color:inherit" href="mailto:${A.email}?subject=${enc("Tapeza Field access request – " + dev.name)}&body=${enc(text)}" id="rq-mail">📧 Email</a>
    <button class="btn" id="rq-other" style="width:100%;margin-top:8px">Other app…</button>
    <p class="mute" style="font-size:12.5px">Request code <b>${esc(dev.code)}</b>. Your projects appear here once ${esc(A.name.split(" ")[0])} approves.</p>`);
  ["#rq-wa", "#rq-sms", "#rq-mail"].forEach(id => { const a = $(id); if (a) a.addEventListener("click", () => { dev.sent = nowStamp(); LS.set("devreq", dev); setTimeout(closeSheet, 400); }); });
  $("#rq-other").onclick = () => shareRequestOther();
}
async function shareRequestOther() {
  const dev = LS.get("devreq", null); if (!dev) return;
  const text = requestText(dev);
  try { if (navigator.share) { await navigator.share({title: "Tapeza Field access request", text}); return; } } catch (e) { if (e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); toast("Request copied – paste it into WhatsApp, SMS or email to the administrator", 5000); }
  catch (e) { prompt("Copy this and send it to the administrator:", text); }
}
function askAccess() {
  if (!window.crypto || !crypto.subtle) { toast("Open the app from its https address to ask for access"); return; }
  const dev = LS.get("devreq", null);
  if (dev && !dev.approved) { openSheet(`<h2 style="margin:0 0 8px">Waiting for approval</h2>
      <p>Your request as <b>${esc(dev.name)}</b> is with the administrator.</p>
      <div class="card" style="text-align:center"><div class="mute">Request code</div><div class="big" style="letter-spacing:2px">${esc(dev.code)}</div></div>
      <p class="mute" style="font-size:13px">If the administrator phones you, check they see the same code.</p>
      <button class="btn pri" id="ar-send" style="width:100%">Send the request again</button>
      <button class="btn" id="ar-cancel" style="width:100%;margin-top:8px">Cancel this request</button>`);
    $("#ar-send").onclick = () => sendRequest(true);
    $("#ar-cancel").onclick = () => { if (!confirm("Cancel the request? You can ask again later.")) return; LS.set("devreq", null); closeSheet(); renderSync(); };
    return; }
  openSheet(`<h2 style="margin:0 0 8px">Ask for access</h2>
    <p class="mute" style="margin-top:0">The administrator approves you on the laptop and chooses which projects you see. No passphrase needed: this phone gets its own key.</p>
    <label class="f" for="ar-name">Your name</label><input id="ar-name" value="${esc(settings.name || "")}" placeholder="e.g. Tich Mukhuhlani" autocomplete="name">
    <label class="f" for="ar-phone">Phone number</label><input id="ar-phone" inputmode="tel" placeholder="e.g. 0772 123 456" autocomplete="tel">
    <label class="f" for="ar-email">Email</label><input id="ar-email" inputmode="email" placeholder="name@example.com" autocomplete="email">
    <p class="mute" style="font-size:12.5px;margin:4px 0 0">Give a phone number, an email, or both.</p>
    <button class="btn pri" id="ar-go" style="width:100%;margin-top:12px">Send request to the administrator</button>
    <p class="mute" style="font-size:13px">Next you send it to the administrator by WhatsApp, SMS or email – already addressed. Your projects appear here once approved.</p>`);
  $("#ar-go").onclick = async () => {
    const name = $("#ar-name").value.trim(), phone = normPhone($("#ar-phone").value), email = normEmail($("#ar-email").value);
    if (!phone && !email) { toast("Give a phone number or an email"); return; }
    const contact = [phone && "+" + phone, email].filter(Boolean).join(" · ");
    if (name.length < 2) { toast("Type your name"); return; }
    try {
      const kp = await crypto.subtle.generateKey({name: "ECDH", namedCurve: "P-256"}, true, ["deriveBits"]);
      const pub = b64(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)));
      const d = {name, contact, phone, email, pub, jwk: await crypto.subtle.exportKey("jwk", kp.privateKey), asked: nowStamp(), file: await devFile(pub), code: await devCode(pub)};
      LS.set("devreq", d); LS.set("syncpw", ""); LS.set("synccode", "");
      if (!settings.name) { settings.name = name; saveSettings(); }
      closeSheet(); renderSync(); setTimeout(() => sendRequest(), 450); checkDevice(false);
    } catch (e) { toast("Could not make the request: " + e.message); }
  };
}
setInterval(() => { const d = LS.get("devreq", null); if (d && !d.approved && navigator.onLine && document.visibilityState === "visible") checkDevice(false); }, 60000);
// requests made with an older version went to whoever the person picked – ask once to send them straight to the administrator
setTimeout(() => {
  const d = LS.get("devreq", null);
  if (!d || d.approved || d.rejected || d.sent || d.resendAsked) return;
  d.resendAsked = nowStamp(); LS.set("devreq", d);
  (async () => { if (await sendToBox(d)) { toast("Your access request was sent to the administrator", 5000); return; }
    toast("Your access request may not have reached the administrator – send it again in one tap", 6000); shareRequest(); })();
}, 2500);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && navigator.onLine) checkProjects(false); });
setInterval(() => { const j = LS.get("join", null); if (j && !j.ok && navigator.onLine && document.visibilityState === "visible") checkProjects(false); }, 60000);

// load every project on the list by itself: on by default for the administrator's phone, a switch for everyone
function autoLoad(idx) { const v = LS.get("autoload", null); return v === null ? (idx && idx.uid || "admin") === "admin" : !!v; }
async function useList(idx) {
    if (!LS.get("welcomed", "") && (idx.uid || "admin") !== "admin") setTimeout(() => welcome(idx), 900);
    LS.set("dm", idx.dm || []); setTimeout(() => pollChat(false), 1500);
    LS.set("people", idx.people || []); LS.set("refused", idx.refused || []); LS.set("reqs", idx.requests || []); LS.set("cmdres", idx.cmd_results || []); LS.set("todo", idx.todo || {}); LS.set("listUpdated", idx.updated || ""); LS.set("kb", idx.kb || []); LS.set("lessons", idx.lessons || []);
    LS.set("syncuid", idx.uid || "admin");
    LS.set("syncuser", idx.user || "");
    LS.set("inbox", idx.inbox ? Object.assign({uid: idx.uid || "admin"}, idx.inbox) : null); renderUp();
    if (Object.keys(LS.get("dirty", {})).length) setTimeout(() => sendToLaptop(false), 500);
    SYNC.list = idx.projects || []; LS.set("synclist", SYNC.list); LS.set("synced", nowStamp());
    const ps = await DB.all("projects"); let n = 0;
    const auto = autoLoad(idx); let k = 0, a = 0;
    for (const rp of SYNC.list) { const lp = ps.find(p => p.remote && p.remote.id === rp.id || p.name === rp.title);
      if (lp && (!lp.remote || lp.remote.updated !== rp.updated || lp.remote.code !== rp.code)) { try { if (await loadRemote(rp, true)) n++; } catch (e) {} }
      else if (!lp && auto) { k++; $("#syncmsg").textContent = `Loading new projects ${k}… (${rp.title})`;
        try { if (await loadRemote(rp, true)) a++; } catch (e) {} } }
    if (a && !S.proj) { const first = (await DB.all("projects"))[0]; if (first) { await setProject(first.id); fitClaim(); } }
    $("#syncmsg").textContent = `${idx.user ? "Signed in as " + idx.user + ". " : ""}Checked ${nowStamp().slice(11, 16)}: ${SYNC.list.length} project(s) for you` +
      (n ? `, ${n} updated` : "") + (a ? `, ${a} new loaded` : "") + (n || a ? " on this phone." : ".") +
      (SYNC.list.length ? "" : " You are enrolled – the administrator has not given you a project yet. It appears here by itself once they do; meanwhile you can start a field project below.");
    if (n || a) toast([a && `${a} new project(s) loaded`, n && `${n} updated`].filter(Boolean).join(", ") + " from Tapeza");
}
async function loadRemote(rp, quiet) {
  const b = await fetchTPZ(rp.code + ".tpz");
  if (!b) { if (!quiet) toast("That project is not on the site any more – tap Check for projects"); return null; }
  const zip = rp.key ? await unlockKey(b, rp.key) : await unlockTPZ(b, LS.get("syncpw", ""));
  return await importPackage(new File([zip], (rp.title || "project") + "_Phone_package.zip", {type: "application/zip"}),
    {quiet, remote: {id: rp.id, code: rp.code, updated: rp.updated}});
}
// ------------------------------------------------------------------ geology: the run's maps, your own maps, Macrostrat online
const GEOPAL = ["#8DD3C7", "#FFFFB3", "#BEBADA", "#FB8072", "#80B1D3", "#FDB462", "#B3DE69", "#FCCDE5", "#D9D9D9", "#BC80BD", "#CCEBC5", "#FFED6F",
  "#A6CEE3", "#B2DF8A", "#FB9A99", "#E31A1C", "#FF7F00", "#6A3D9A", "#B15928", "#1F78B4"];
function unitColour(p) { if (p && /^#[0-9a-f]{6}$/i.test(p.color || "")) return p.color;
  const s = String((p && (p.code || p.unit)) || ""); let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return GEOPAL[h % GEOPAL.length]; }
function geoState() { const P = S.proj; return LS.get("geo_" + (P ? P.id : ""), {on: [], op: 0.5}); }
function setGeoState(st) { if (S.proj) LS.set("geo_" + S.proj.id, st); drawGeology(); renderGeoSheet(); }
function geoLayers() { const P = S.proj; if (!P) return [];
  return [...(P.geology || []).map(g => ({key: g.key, name: g.name, kind: "vector", data: g.data, from: "Tapeza run"})),
          ...(P.maps || []).map(m => ({key: m.key, name: m.name, kind: "image", blob: m.blob, bounds: m.bounds, from: "Tapeza run"})),
          ...(P.mymaps || []).map(m => ({key: m.key, name: m.name, kind: m.kind, data: m.data, blob: m.blob, bounds: m.bounds, from: "this phone", own: true})),
          {key: "macrostrat", name: "Global geological map (Macrostrat, online)", kind: "tiles", from: "internet"}]; }
const geoUrls = [];
function drawGeology() {
  GEO.clearLayers(); geoUrls.splice(0).forEach(u => URL.revokeObjectURL(u));
  if (geoTiles) { map.removeLayer(geoTiles); geoTiles = null; }
  const st = geoState(), op = st.op ?? 0.5;
  geoLayers().filter(l => st.on.includes(l.key)).forEach(l => {
    if (l.kind === "tiles") { geoTiles = L.tileLayer("https://tiles.macrostrat.org/carto/{z}/{x}/{y}.png", {pane: "geo", opacity: op, maxZoom: 20, maxNativeZoom: 16,
      attribution: "Geology © Macrostrat (CC-BY 4.0) and source maps"}).addTo(map); return; }
    if (l.kind === "image") { const u = URL.createObjectURL(l.blob); geoUrls.push(u); L.imageOverlay(u, l.bounds, {pane: "geo", opacity: op}).addTo(GEO); return; }
    L.geoJSON(l.data, {pane: "geo", style: f => ({color: "#444", weight: 0.8, fillColor: unitColour(f.properties), fillOpacity: op}),
      pointToLayer: (f, ll) => L.circleMarker(ll, {pane: "geo", radius: 5, color: "#333", weight: 1, fillColor: "#FFD54F", fillOpacity: 1}),
      onEachFeature: (f, ly) => { const p = f.properties || {};
        const t = [p.unit || p.name, p.lith, p.age, p.code && "code " + p.code, p.description || p.descrip].filter(Boolean).map(esc).join("<br>");
        ly.bindPopup(`<b>${esc(l.name)}</b><br>${t || "(no description)"}`); }}).addTo(GEO); });
}
function renderGeoSheet() {
  const el = $("#geolist"); if (!el || !sheet.classList.contains("on")) return;
  const st = geoState();
  el.innerHTML = geoLayers().map(l => `<label class="it" style="align-items:center"><input type="checkbox" data-geo="${esc(l.key)}" ${st.on.includes(l.key) ? "checked" : ""} style="width:22px;height:22px">
    <div class="grow"><b>${esc(l.name)}</b><div class="mute" style="font-size:12.5px">${l.kind === "image" ? "map image" : l.kind === "tiles" ? "needs signal unless saved for offline" : "map units – tap one for its rock type"} · ${esc(l.from)}</div></div>
    ${l.own ? `<button class="btn sm" data-geodel="${esc(l.key)}">Remove</button>` : ""}</label>`).join("");
  $$("#geolist [data-geo]").forEach(c => c.onchange = () => { const s2 = geoState(); s2.on = c.checked ? [...new Set([...s2.on, c.dataset.geo])] : s2.on.filter(k => k !== c.dataset.geo); setGeoState(s2); });
  $$("#geolist [data-geodel]").forEach(b => b.onclick = async () => { if (!confirm("Remove this map from the phone?")) return;
    S.proj.mymaps = (S.proj.mymaps || []).filter(m => m.key !== b.dataset.geodel); await DB.put("projects", S.proj); setGeoState(geoState()); });
}
function openGeology() {
  if (!S.proj) { toast("Load a project first"); return; }
  const st = geoState();
  openSheet(`<h2 style="margin:0 0 8px">Geology</h2><div id="geolist" class="list"></div>
    <label class="f" for="geoop">See-through</label><input type="range" id="geoop" min="0.15" max="0.95" step="0.05" value="${st.op ?? 0.5}" style="width:100%">
    <label class="btn" style="width:100%;margin-top:10px">Add a map from this phone (KML, KMZ, GeoJSON)<input type="file" id="geofile" accept=".kml,.kmz,.geojson,.json,application/vnd.google-earth.kmz,application/vnd.google-earth.kml+xml" hidden></label>
    <p class="mute" style="font-size:13px">A scanned map lined up in Google Earth (Add › Image overlay, saved as KMZ) shows as a picture. Maps from the laptop: "Tapeza - Add a map to the phone". The Macrostrat map is kept for offline use by More › Map for offline use while it is switched on.</p>`);
  renderGeoSheet();
  $("#geoop").oninput = e => { const s2 = geoState(); s2.op = +e.target.value; LS.set("geo_" + S.proj.id, s2); drawGeology(); };
  $("#geofile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { const m = await readUserMap(f); S.proj.mymaps = [...(S.proj.mymaps || []), ...m]; await DB.put("projects", S.proj);
      const s2 = geoState(); s2.on = [...new Set([...s2.on, ...m.map(x => x.key)])]; setGeoState(s2);
      toast(`Added ${m.map(x => x.name).join(", ")}`); fitLayer(m[0]); } catch (err) { toast("Could not read that map: " + err.message); } };
}
function fitLayer(m) { try { if (m.bounds) map.fitBounds(m.bounds); else map.fitBounds(L.geoJSON(m.data).getBounds()); } catch (e) {} }
// KML / KMZ / GeoJSON from the phone: vectors become a layer, image overlays (GroundOverlay) become a picture
async function readUserMap(f) {
  const name = f.name.replace(/\.(kmz|kml|geojson|json)$/i, "");
  if (/\.(geo)?json$/i.test(f.name)) { const d = JSON.parse(await f.text()); return [{key: "my_" + uid(), name, kind: "vector", data: d}]; }
  let kmlText, zip = null;
  if (/\.kmz$/i.test(f.name)) { zip = await JSZip.loadAsync(f); const k = Object.keys(zip.files).find(n => /\.kml$/i.test(n)); if (!k) throw new Error("no KML inside");
    kmlText = await zip.files[k].async("string"); } else kmlText = await f.text();
  const doc = new DOMParser().parseFromString(kmlText, "text/xml"), out = [];
  const tag = (el, t) => el.getElementsByTagNameNS("*", t)[0], tags = (el, t) => [...el.getElementsByTagNameNS("*", t)];
  for (const go of tags(doc, "GroundOverlay")) {
    const href = tag(go, "href") && tag(go, "href").textContent.trim(), box = tag(go, "LatLonBox"); if (!href || !box) continue;
    const v = k => +(tag(box, k) ? tag(box, k).textContent : 0);
    if (Math.abs(v("rotation")) > 0.5) toast("This overlay is rotated in Google Earth; it is shown without the rotation");
    let blob = null; if (zip) { const zf = zip.file(href) || zip.file(decodeURIComponent(href)); if (zf) blob = new Blob([await zf.async("uint8array")], {type: /\.png$/i.test(href) ? "image/png" : "image/jpeg"}); }
    if (!blob) { toast("The overlay picture must be inside the KMZ"); continue; }
    out.push({key: "my_" + uid(), name: (tag(go, "name") && tag(go, "name").textContent) || name, kind: "image", blob, bounds: [[v("south"), v("west")], [v("north"), v("east")]]});
  }
  const feats = [], co = t => t.trim().split(/\s+/).map(c => c.split(",").map(Number)).filter(a => a.length >= 2 && a.every(Number.isFinite)).map(a => [a[0], a[1]]);
  for (const pm of tags(doc, "Placemark")) {
    const props = {name: tag(pm, "name") ? tag(pm, "name").textContent : "", description: tag(pm, "description") ? tag(pm, "description").textContent.replace(/<[^>]+>/g, " ").slice(0, 300) : ""};
    props.unit = props.name;
    tags(pm, "Polygon").forEach(pg => { const ob = tag(pg, "outerBoundaryIs"); const c = ob && tag(ob, "coordinates"); if (c) feats.push({type: "Feature", properties: props, geometry: {type: "Polygon", coordinates: [co(c.textContent)]}}); });
    tags(pm, "LineString").forEach(ls => { const c = tag(ls, "coordinates"); if (c) feats.push({type: "Feature", properties: props, geometry: {type: "LineString", coordinates: co(c.textContent)}}); });
    tags(pm, "Point").forEach(pt => { const c = tag(pt, "coordinates"); if (c) { const a = co(c.textContent)[0]; if (a) feats.push({type: "Feature", properties: props, geometry: {type: "Point", coordinates: a}}); } });
  }
  if (feats.length) out.push({key: "my_" + uid(), name, kind: "vector", data: {type: "FeatureCollection", features: feats}});
  if (!out.length) throw new Error("no areas, lines, points or image overlays found");
  return out;
}
$("#b-geo").onclick = openGeology;

// ------------------------------------------------------------------ field-only projects (no Tapeza run yet)
async function newFieldProject() {
  const name = (prompt("Name of the area or claim (a field project – Tapeza runs on it later)") || "").trim(); if (!name) return;
  let zone = 35, south = true;
  if (S.me) { zone = Math.floor((S.me.lon + 180) / 6) + 1; south = S.me.lat < 0; }
  const P = {id: "field_" + uid(), name, field_only: true, zone, south, deposit: "", imported: nowStamp(), file: "",
    targets: [], collars: [], pegs: [], mines: [], structures: [], traps: [], workings: [], zones: []};
  await DB.put("projects", P); await setProject(P.id); show("record");
  toast("Field project started – record samples, old workings, outcrops and pegs; they go to the laptop");
}

// ------------------------------------------------------------------ send field data to the laptop by itself
const UP = {busy: false, timer: null};
function inboxCfg() { const c = LS.get("inbox", null); return c && c.repo && c.token && c.key ? c : null; }
function markDirty(pid) { const d = LS.get("dirty", {}); d[pid] = nowStamp(); LS.set("dirty", d); clearTimeout(UP.timer); UP.timer = setTimeout(() => sendToLaptop(false), 20000); renderUp(); }
async function lockForLaptop(bytes, keyB64) {
  const key = Uint8Array.from(atob(keyB64), c => c.charCodeAt(0)), iv = crypto.getRandomValues(new Uint8Array(16));
  const h = async t => new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...key, ...new TextEncoder().encode(t)])));
  const ek = await crypto.subtle.importKey("raw", await h("enc"), "AES-CTR", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: "AES-CTR", counter: iv, length: 128}, ek, bytes));
  const head = new Uint8Array([84, 80, 90, 50, ...iv]), body = new Uint8Array(head.length + ct.length); body.set(head); body.set(ct, head.length);
  const mk = await crypto.subtle.importKey("raw", await h("mac"), {name: "HMAC", hash: "SHA-256"}, false, ["sign"]);
  const tag = new Uint8Array(await crypto.subtle.sign("HMAC", mk, body)), out = new Uint8Array(body.length + 32); out.set(body); out.set(tag, body.length);
  return out;
}
function b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); }
async function sendToLaptop(manual) {
  const c = inboxCfg();
  if (!c) { if (manual) toast("Sending to the laptop is not set up – ask the administrator, then tap Check for projects"); return; }
  if (!navigator.onLine) { if (manual) toast("No signal – it will be sent when you are back online"); return; }
  if (UP.busy) return; UP.busy = true; renderUp();
  const dirty = LS.get("dirty", {}), sent = LS.get("sentAt", {}); let n = 0, err = "";
  try {
    const ps = await DB.all("projects"), all = await DB.all("records");
    for (const P of ps) {
      if (!dirty[P.id] && !(manual && !Object.keys(dirty).length && S.proj && P.id === S.proj.id)) continue;
      const R = all.filter(r => r.project === P.id); if (!R.length) continue;
      const {blob} = await buildZip(P, R);
      const locked = await lockForLaptop(new Uint8Array(await blob.arrayBuffer()), c.key);
      const path = `inbox/${c.uid}/${nowStamp().replace(/\D/g, "").slice(0, 14)}_${uid()}.tpz`;
      const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`, {method: "PUT",
        headers: {"Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json"},
        body: JSON.stringify({message: `Field data: ${P.name}`, content: b64(locked)})});
      if (!r.ok) { err = `the inbox refused it (${r.status})`; break; }
      delete dirty[P.id]; sent[P.id] = nowStamp(); n++;
    }
  } catch (e) { err = e.message; }
  LS.set("dirty", dirty); LS.set("sentAt", sent); UP.busy = false; renderUp();
  if (err) { if (manual) toast("Not sent: " + err); }
  else if (n) toast(`Field data sent to the laptop (${n} project${n > 1 ? "s" : ""})`); else if (manual) toast("Nothing new to send");
}
function renderUp() {
  const el = $("#upmsg"); if (!el) return;
  const c = inboxCfg(), d = LS.get("dirty", {}), s = LS.get("sentAt", {}), pid = S.proj && S.proj.id;
  $("#b-up").hidden = !c;
  el.textContent = !c ? "Sending straight to the laptop is not set up yet – use Share ZIP below." :
    UP.busy ? "Sending…" : pid && d[pid] ? "Changes not sent yet – they go by themselves when there is signal." :
    pid && s[pid] ? `Sent to the laptop ${s[pid].replace("T", " ").slice(0, 16)}.` : "Records go to the laptop by themselves when there is signal.";
}
$("#b-up").onclick = () => sendToLaptop(true);
$("#b-fieldproj").onclick = newFieldProject;
$("#w-field").onclick = newFieldProject;
window.addEventListener("online", () => sendToLaptop(false));
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", e => {
  if (e.data && e.data.type === "updated" && !S.updNote) { S.updNote = true; toast("A newer version of Tapeza Field is ready – close and reopen the app to use it", 6000); } });

async function renderSync() {
  const el = $("#rplist"); if (!el) return;
  const list = SYNC.list || LS.get("synclist", []), ps = await DB.all("projects");
  const dv = LS.get("devreq", null); $("#b-ask").style.display = (LS.get("syncpw", "") || (dv && dv.approved)) ? "none" : "";
  if (!LS.get("syncpw", "") && !(dv && dv.approved)) { el.innerHTML = dv ? "" : '<p class="mute">New here? Tap <b>Ask for access</b>: the administrator approves you on the laptop and your projects appear by themselves. Have a passphrase? Tap <b>Check for projects</b>.</p>'; return; }
  const shared = new Set(list.map(rp => rp.id));
  const al = $("#autoload"); if (al) { al.checked = autoLoad({uid: LS.get("syncuid", "admin")});
    al.onchange = () => { LS.set("autoload", al.checked); if (al.checked) checkProjects(true); }; }
  const gone = ps.filter(p => p.remote && !shared.has(p.remote.id));
  el.innerHTML = list.map(rp => { const lp = ps.find(p => p.remote && p.remote.id === rp.id || p.name === rp.title);
    const st = !lp ? "new" : (lp.remote && lp.remote.updated === rp.updated && lp.remote.code === rp.code ? "on phone" : "update");
    return `<div class="it"><div class="pill" style="background:${st === "new" ? "#E0B43C" : st === "update" ? "#F28C28" : "#1B7F4B"}">${esc((rp.title || "P")[0])}</div>
    <div class="grow"><b>${esc(rp.title)}</b><div class="mute" style="font-size:13px">${esc(rp.deposit || "")} · ${rp.targets ?? "?"} targets${rp.p1 != null ? " · " + rp.p1 + " P1" : ""} · sent ${esc((rp.updated || "").replace("T", " "))}</div></div>
    ${(rp.reports || []).length ? `<button class="btn sm" data-rrep="${esc(rp.id)}">📄 ${rp.reports.length}</button>` : ""}
    ${st === "on phone" ? '<span class="mute" style="font-size:13px">on phone</span>' : `<button class="btn sm pri" data-rload="${esc(rp.id)}">${st === "new" ? "Load" : "Update"}</button>`}</div>`; }).join("") || '<p class="mute">No projects assigned to you yet. You can still <a href="#" id="rp-field">start a field project</a> – what you record goes back to the administrator, who runs Tapeza on it.</p>';
  const rf = $("#rp-field"); if (rf) rf.onclick = e => { e.preventDefault(); newFieldProject(); };
  $("#b-invite").style.display = canInvite() ? "" : "none";
  if (gone.length) el.innerHTML += `<p class="mute" style="font-size:13px">No longer shared with you (kept on this phone until you remove it under On this phone): ${gone.map(p => esc(p.name)).join(", ")}</p>`;
  $$("#rplist [data-rrep]").forEach(b => b.onclick = () => openReports(list.find(x => x.id === b.dataset.rrep)));
  $$("#rplist [data-rload]").forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = "…";
    try { await loadRemote(list.find(x => x.id === b.dataset.rload), false); } catch (e) { toast("Could not load: " + e.message); b.disabled = false; b.textContent = "Load"; } });
}
$("#b-sync").onclick = () => checkProjects(true);
$("#w-check").onclick = () => { show("send"); checkProjects(true); };
$("#w-file").onclick = () => $("#pkg").click();
$("#b-syncpw").onclick = () => { const dv = LS.get("devreq", null);
  if (dv && !confirm(dv.approved ? `This phone is signed in as ${dv.name}. Sign out? You would have to ask for access again.` : "Cancel your access request?")) return;
  LS.set("devreq", null); LS.set("syncpw", ""); LS.set("synccode", ""); LS.set("synclist", []); LS.set("inbox", null); SYNC.list = null; renderSync(); checkProjects(true); };
$("#b-ask").onclick = askAccess;
$("#b-invite").onclick = openInvite;
$("#b-reports").onclick = () => openReports();
$("#b-shareapp").onclick = shareAppLink;
$("#w-ask").onclick = () => { show("send"); askAccess(); };
window.addEventListener("online", () => checkProjects(false));
$("#pkg").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) importPackage(f); };

async function setProject(id) {
  S.proj = id ? await DB.get("projects", id) : null; LS.set("project", id);
  $("#welcome").hidden = !!S.proj;
  $("#ptitle").innerHTML = S.proj ? `${esc(S.proj.name)}<span class="chev">▾ switch</span><small>${S.proj.targets.length} targets · ${S.proj.collars.length} collars · UTM ${S.proj.zone}${S.proj.south ? "S" : "N"}</small>` : 'Tapeza Field<span class="chev">▾ projects</span><small>No project loaded – tap here</small>';
  S.target = null; $("#navbox").classList.remove("on");
  await loadRecords();
}

// ------------------------------------------------------------------ send / export
async function renderSend() {
  renderSync(); renderUp();
  const ps = await DB.all("projects"), all = await DB.all("records");
  $("#plist").innerHTML = ps.map(p => `<div class="it" data-pid="${esc(p.id)}"><div class="pill" style="background:${S.proj && p.id === S.proj.id ? "#1F3864" : "#9AA3B2"}">${esc(p.name[0] || "P")}</div>
    <div class="grow"><b>${esc(p.name)}</b><div class="mute" style="font-size:13px">${p.field_only ? "field project · " : p.targets.length + " targets · "} ${all.filter(r => r.project === p.id).length} records · loaded ${esc(p.imported)}</div></div>
    <button class="btn sm" data-ren="${esc(p.id)}">Rename</button><button class="btn sm warn" data-delp="${esc(p.id)}">Remove</button></div>`).join("") || '<p class="mute">No projects yet.</p>';
  $$("#plist [data-ren]").forEach(b => b.onclick = async () => { const p = ps.find(x => x.id === b.dataset.ren), n = prompt("Project name", p.name);
    if (n && n.trim()) { p.name = n.trim(); await DB.put("projects", p); if (S.proj && S.proj.id === p.id) await setProject(p.id); renderSend(); } });
  $$("#plist [data-pid]").forEach(e => e.onclick = ev => { if (ev.target.dataset.delp || ev.target.dataset.ren) return; setProject(e.dataset.pid).then(() => { fitClaim(); show("map"); }); });
  $$("#plist [data-delp]").forEach(b => b.onclick = async () => { const n = all.filter(r => r.project === b.dataset.delp).length;
    if (!confirm(n ? `Remove this project and its ${n} records from the phone? Send them to Tapeza first.` : "Remove this project from the phone?")) return;
    for (const r of all.filter(r => r.project === b.dataset.delp)) { for (const p of r.photos || []) await DB.del("photos", p); await DB.del("records", r.id); }
    await DB.del("projects", b.dataset.delp); if (S.proj && S.proj.id === b.dataset.delp) await setProject(null); renderSend(); });
  const c = k => S.records.filter(r => r.kind === k).length;
  $("#sendstats").innerHTML = [["Checks", c("check")], ["Samples", c("sample")], ["Strike/dip", c("measure")], ["Workings", c("working")], ["Pegs", c("peg")],
    ["Photos", S.records.reduce((a, r) => a + (r.photos?.length || 0), 0)]].map(([k, n]) => `<div class="card" style="margin:0;padding:10px;text-align:center"><div class="stat">${n}</div><div class="mute" style="font-size:13px">${k}</div></div>`).join("");
  $("#s-name").value = settings.name; $("#s-prefix").value = settings.prefix; $("#s-coord").value = settings.coord; $("#s-avg").value = settings.avg;
}
["name", "prefix", "coord", "avg"].forEach(k => $("#s-" + k).onchange = e => { settings[k] = e.target.value; saveSettings(); if (k === "coord" && S.me) onPos({coords: {latitude: S.me.lat, longitude: S.me.lon, accuracy: S.me.acc, altitude: S.me.alt}, timestamp: Date.now()}); });

function circMeanStrike(a) {   // axial mean of strikes (0–180)
  const s = a.reduce((t, x) => t + Math.sin(2 * x * Math.PI / 180), 0), c = a.reduce((t, x) => t + Math.cos(2 * x * Math.PI / 180), 0);
  return ((Math.atan2(s, c) * 90 / Math.PI) + 360) % 180;
}
async function buildZip(P = S.proj, R = S.records) {
  const zone = P.zone, south = P.south;
  const U = r => r.lat != null ? ll2utm(r.lat, r.lon, zone) : [null, null];
  const z = new JSZip(), date = today(), slug = P.name.replace(/[^A-Za-z0-9]+/g, "_");
  const latestCheck = {};
  R.filter(r => r.kind === "check").sort((a, b) => a.time > b.time ? 1 : -1).forEach(r => latestCheck[r.target] = r);
  const st = Object.values(latestCheck).map(r => ({target_id: r.target, status: r.status, result: (STATUS.find(s => s[0] === r.status) || [0, ""])[1],
    assay: r.assay ?? "", notes: [r.rock, (r.alt || []).join("; "), r.notes].filter(Boolean).join(" | "), date: r.time.slice(0, 10)}));
  z.file("edits/Target_field_status.csv", toCSV(["target_id", "status", "result", "assay", "notes", "date"], st));
  z.file("field_results.csv", toCSV(["target_id", "result", "date", "method", "notes"],
    st.filter(s => s.result).map(s => ({target_id: s.target_id, result: s.result, date: s.date, method: "field check (Tapeza Field)", notes: s.notes}))));
  const checks = R.filter(r => r.kind === "check").map(r => { const [x, y] = U(r); return {id: r.id, target_id: r.target, status: r.status, rock: r.rock,
    alteration: (r.alt || []).join("; "), quartz_vein_pct: r.vein ?? "", sulphide_pct: r.sul ?? "", old_workings: r.oldwork ? "yes" : "", outcrop: r.outcrop ? "yes" : "",
    assay: r.assay ?? "", easting: x?.toFixed(1) ?? "", northing: y?.toFixed(1) ?? "", latitude: r.lat?.toFixed(7) ?? "", longitude: r.lon?.toFixed(7) ?? "",
    gps_accuracy_m: r.acc ? Math.round(r.acc) : "", notes: r.notes, minerals: minTxt(r), photos: (r.photos || []).map(p => `photos/${p}.jpg`).join("; "), by: r.by, date: r.time}; });
  z.file("field/Target_checks.csv", toCSV(Object.keys(checks[0] || {id: 0, target_id: 0, status: 0}), checks));
  const meas = R.filter(r => r.kind === "measure").map(r => { const [x, y] = U(r); return {id: r.id, target_id: r.target, type: r.mtype, strike: r.strike, dip: r.dip,
    dip_direction: r.ddir ?? "", easting: x?.toFixed(1), northing: y?.toFixed(1), latitude: r.lat?.toFixed(7), longitude: r.lon?.toFixed(7), notes: r.notes, by: r.by, date: r.time}; });
  const SV = LS.get("svy_" + P.id, {});
  if (Object.keys(SV).length) z.file("field/Survey_stations.csv", toCSV(["station", "line", "status", "latitude", "longitude", "accuracy_m", "note", "by", "date"],
    Object.entries(SV).map(([k, v]) => [k, v.line, v.status, v.lat, v.lon, v.acc, v.note || "", settings.name || "", v.t])));
  z.file("field/Measurements.csv", toCSV(["id", "target_id", "type", "strike", "dip", "dip_direction", "easting", "northing", "latitude", "longitude", "notes", "by", "date"], meas));
  // strike and dip per target for the drill design: veins, shears and contacts before foliation
  const di = [];
  const byT = {}; R.filter(r => r.kind === "measure" && r.target).forEach(r => (byT[r.target] = byT[r.target] || []).push(r));
  Object.entries(byT).forEach(([t, ms]) => { const pref = ms.filter(m => ["Vein", "Shear", "Contact", "Fault"].includes(m.mtype)); const use = pref.length ? pref : ms;
    const mp = meanPlane(use);          // vector mean of poles: right for steep planes that dip both ways
    di.push({target_id: t, strike: mp.strike, dip: mp.dip, dip_direction: mp.dd, source: `${use.length} field measurement(s): ${[...new Set(use.map(m => m.mtype))].join(", ")}; vector mean`}); });
  z.file("Design_inputs.csv", toCSV(["target_id", "strike", "dip", "dip_direction", "source"], di));
  const smp = R.filter(r => r.kind === "sample").map(r => { const [x, y] = U(r); return {sample_id: r.sid, type: r.stype, target_id: r.target, easting: x?.toFixed(1), northing: y?.toFixed(1),
    latitude: r.lat?.toFixed(7), longitude: r.lon?.toFixed(7), gps_accuracy_m: r.acc ? Math.round(r.acc) : "", elevation_m: r.alt ? Math.round(r.alt) : "",
    from_m: r.from ?? "", to_m: r.to ?? "", weight_kg: r.wt ?? "", rock: r.rock, assay: r.assay ?? "", description: r.notes, minerals: minTxt(r), collected_by: r.by, date: r.time,
    photos: (r.photos || []).map(p => `photos/${p}.jpg`).join("; ")}; });
  z.file("field/Samples.csv", toCSV(["sample_id", "type", "target_id", "easting", "northing", "latitude", "longitude", "gps_accuracy_m", "elevation_m", "from_m", "to_m", "weight_kg", "rock", "assay", "description", "minerals", "collected_by", "date", "photos"], smp));
  // workings and pegs for the drill design checks (same columns the drill design report reads)
  const ex = R.filter(r => ["working", "peg"].includes(r.kind)).map(r => { const [x, y] = U(r);
    const type = r.kind === "working" ? (r.wtype === "Drill hole (as found)" ? "hole" : "working: " + r.wtype.toLowerCase()) : "peg: " + r.ptype.toLowerCase().replace(/drill /g, "").replace(/\bholes?\b/g, "");
    return {"Hole ID": r.label, Easting: x?.toFixed(1), Northing: y?.toFixed(1), Type: type, Note: [r.notes, r.depth ? `${r.depth} m` : "", r.strike != null ? `reef strike ${r.strike}°` : "", `GPS ±${Math.round(r.acc || 0)} m`].filter(Boolean).join("; ")}; });
  z.file("design/Existing_holes_from_phone.csv", toCSV(["Hole ID", "Easting", "Northing", "Type", "Note"], ex));
  const shapes = R.filter(r => (r.kind === "line" || r.kind === "area") && r.geom && r.geom.length > 1).map(r => {
    const co = r.geom.map(p => [+p[1].toFixed(7), +p[0].toFixed(7)]);
    const m = shapeMetres(r.kind, r.geom);
    return {type: "Feature", geometry: r.kind === "line" ? {type: "LineString", coordinates: co} : {type: "Polygon", coordinates: [co.concat([co[0]])]},
      properties: {id: r.id, name: r.label || r.stype2, type: r.stype2, kind: r.kind, color: shapeCol(r), size: r.size || "",
        length_m: r.kind === "line" ? Math.round(m) : "", area_ha: r.kind === "area" ? +(m / 1e4).toFixed(3) : "", target: r.target || "",
        notes: r.notes || "", photos: (r.photos || []).map(p => `photos/${p}.jpg`).join("; "), by: r.by || "", date: r.time}}; });
  z.file("edits/Phone_lines_areas.geojson", JSON.stringify({type: "FeatureCollection", name: "Field mapping (lines and areas)", features: shapes}, null, 1));
  const feats = R.filter(r => r.lat != null && r.kind !== "line" && r.kind !== "area").map(r => ({type: "Feature", geometry: {type: "Point", coordinates: [+r.lon.toFixed(7), +r.lat.toFixed(7)]},
    properties: {name: r.label || KIND[r.kind][0], type: KIND[r.kind][0], target: r.target || "", status: r.status || "", sample: r.sid || "",
      detail: r.mtype ? `${r.mtype} ${r.strike}/${r.dip}` : (r.wtype || r.ptype || r.stype || ""), minerals: minTxt(r), notes: r.notes || "", gps_m: Math.round(r.acc || 0), by: r.by || "", date: r.time}}));
  z.file("edits/Phone_field_points.geojson", JSON.stringify({type: "FeatureCollection", name: "Phone field points", features: feats}, null, 1));
  let nph = 0; const prow = [];
  for (const r of R) for (const p of r.photos || []) { const ph = await DB.get("photos", p); if (!ph) continue;
    z.file(`field/photos/${p}.jpg`, ph.blob); nph++;
    const lat = ph.lat ?? r.lat, lon = ph.lon ?? r.lon, xy = lat != null ? ll2utm(lat, lon, zone) : [null, null];
    prow.push({file: `photos/${p}.jpg`, record: r.label || KIND[r.kind][0], kind: KIND[r.kind][0], target: ph.target || r.target || "",
      status: r.status || "", easting: xy[0] != null ? xy[0].toFixed(1) : "", northing: xy[1] != null ? xy[1].toFixed(1) : "",
      latitude: lat != null ? (+lat).toFixed(7) : "", longitude: lon != null ? (+lon).toFixed(7) : "", gps_m: ph.acc ?? Math.round(r.acc || 0),
      facing_deg: ph.heading ?? "", taken: ph.time || r.time, notes: r.notes || ""}); }
  const mex = await mineralExportRows();
  if (mex.length) z.file("field/Mineral_examples.json", JSON.stringify({app: "Tapeza Field", version: VERSION, examples: mex.map(e => Object.assign({}, e, {photo: e.photo ? `photos/${e.photo}.jpg` : ""}))}));
  for (const e of mex) if (e.photo && !z.file(`field/photos/${e.photo}.jpg`)) { const ph = await DB.get("photos", e.photo); if (ph) z.file(`field/photos/${e.photo}.jpg`, ph.blob); }
  z.file("field/Photos.csv", toCSV(["file", "record", "kind", "target", "status", "easting", "northing", "latitude", "longitude", "gps_m", "facing_deg", "taken", "notes"], prow));
  z.file("tapeza_field.json", JSON.stringify({app: "Tapeza Field", version: VERSION, project: P.name, project_id: P.id, field_only: !!P.field_only, utm_zone: zone, south,
    exported: nowStamp(), by: settings.name, counts: {checks: checks.length, samples: smp.length, measurements: meas.length, workings_pegs: ex.length, photos: nph}}, null, 1));
  z.file("README.txt", `Tapeza Field export – ${P.name} – ${nowStamp()}\r\nIn Tapeza: Field > Import phone field data... and choose this ZIP.\r\n` +
    `Coordinates: WGS 84 / UTM zone ${zone}${south ? "S" : "N"} (easting, northing) and latitude/longitude.\r\n`);
  const blob = await z.generateAsync({type: "blob", compression: "DEFLATE"});
  return {blob, name: `Tapeza_field_${slug}_${date}.zip`, n: R.length};
}
$("#b-share").onclick = async () => {
  if (!S.proj) return toast("Load a project first");
  if (!S.records.length) return toast("Nothing recorded yet");
  $("#sendmsg").textContent = "Making the ZIP…";
  const {blob, name, n} = await buildZip();
  const f = new File([blob], name, {type: "application/zip"});
  if (navigator.canShare && navigator.canShare({files: [f]})) {
    try { await navigator.share({files: [f], title: name, text: `Tapeza field data – ${S.proj.name}`}); $("#sendmsg").textContent = `Shared ${name} (${n} records).`; return; }
    catch (e) { if (e.name === "AbortError") { $("#sendmsg").textContent = ""; return; } }
  }
  download(blob, name); $("#sendmsg").textContent = `Sharing is not available here, so the ZIP was saved: ${name}`;
};
$("#b-save").onclick = async () => {
  if (!S.proj || !S.records.length) return toast("Nothing recorded yet");
  const {blob, name, n} = await buildZip(); download(blob, name); $("#sendmsg").textContent = `Saved ${name} (${n} records) to Downloads.`;
};
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }

// ------------------------------------------------------------------ offline map tiles
function tilesFor(b, z) {
  const t = (lat, lon) => [Math.floor((lon + 180) / 360 * 2 ** z), Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z)];
  const [x0, y0] = t(b.getNorth(), b.getWest()), [x1, y1] = t(b.getSouth(), b.getEast()), out = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y]);
  return out;
}
$("#b-off").onclick = async () => {
  if (!S.proj) return toast("Load a project first");
  if (!navigator.serviceWorker || !navigator.serviceWorker.controller) { $("#offmsg").textContent = "Open the app once more (or install it) so it can keep map tiles, then try again."; }
  const pts = S.proj.claim?.length ? S.proj.claim : S.proj.targets.map(t => [t.lat, t.lon]);
  const pad = +$("#offr").value, c = L.latLngBounds(pts), dLat = pad / 111320, dLon = pad / (111320 * Math.cos(c.getCenter().lat * Math.PI / 180));
  const b = L.latLngBounds([c.getSouth() - dLat, c.getWest() - dLon], [c.getNorth() + dLat, c.getEast() + dLon]);
  let list = [];
  for (let z = 12; z <= 18; z++) { const ts = tilesFor(b, z); if (list.length + ts.length * 2 > 6000) break; list = list.concat(ts); }
  const urls = [];
  list.forEach(([z, x, y]) => { urls.push(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`);
    if (z <= 17) urls.push(`https://${"abc"[(x + y) % 3]}.tile.opentopomap.org/${z}/${x}/${y}.png`);
    if (z <= 16 && geoState().on.includes("macrostrat")) urls.push(`https://tiles.macrostrat.org/carto/${z}/${x}/${y}.png`); });
  let done = 0, bad = 0, i = 0; const btn = $("#b-off"); btn.disabled = true;
  const work = async () => { while (i < urls.length) { const u = urls[i++]; try { const r = await fetch(u, {mode: "no-cors"}); if (!r || (r.type !== "opaque" && !r.ok)) bad++; } catch (e) { bad++; }
    done++; if (done % 10 === 0 || done === urls.length) $("#offmsg").textContent = `Saving map tiles: ${done} of ${urls.length}${bad ? ` (${bad} failed)` : ""}`; } };
  await Promise.all(Array.from({length: 6}, work));
  btn.disabled = false; $("#offmsg").textContent = `Map saved for offline use: ${done - bad} tiles (zoom 12–18).` + (bad ? ` ${bad} could not be fetched – try again with better signal.` : "");
};

// ------------------------------------------------------------------ install and service worker
let deferred = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; $("#b-install").hidden = false; });
$("#b-install").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("#b-install").hidden = true; };
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

$("#stlegend").innerHTML = STATUS.map(s => `<div class="it"><div class="pill" style="background:#fff;border:5px solid ${s[2]}"></div><div class="grow">${esc(s[0])}</div></div>`).join("") +
  `<div class="it"><div class="pill" style="background:#D7263D">P1</div><div class="grow">Fill colour = priority (P1 red, P2 orange, P3 yellow); ring = field status</div></div>` +
  `<div class="it"><div class="pill" style="background:#7B1FA2">MAG</div><div class="grow">Structures: grey = satellite/radar, purple dashed = magnetic fault (tilt), orange = LiDAR, thick blue = magnetite-destruction trough. Press and hold the layers button to hide or show them.</div></div>` +
  `<div class="it"><div class="pill" style="background:#2E7D32">◆</div><div class="grow">Structural trap: green = releasing bend/step-over, amber = shear sense not set, grey = restraining</div></div>` +
  `<div class="it"><div class="pill" style="background:#6D4C41">OW</div><div class="grow">Old working found by LiDAR (pit, shaft or trench) – confirm on the ground</div></div>`;

// ------------------------------------------------------------------ start
(async () => {
  const ok = await openDB();
  if (!ok) toast("This browser cannot keep data – records will be lost when the app closes. Use Chrome or Safari.", 6000);
  const pid = LS.get("project", null), ps = await DB.all("projects");
  await setProject(pid && ps.find(p => p.id === pid) ? pid : (ps[0]?.id || null));
  if (S.proj) fitClaim();
  startGPS();
  renderSync(); setTimeout(() => checkProjects(false), 1500);
  window.TF = {checkProjects, unlockTPZ, S, DB, ll2utm, utm2ll, buildZip, importPackage, openForm, setProject};
})();

// Tapeza Field – mineral identification that keeps learning. © 2026 Martin January.
// 1. A built-in key of minerals that matter in Zimbabwean exploration, scored on field tests.
// 2. What you confirm becomes an example: the key learns local appearances (property likelihoods) and what is common here.
// 3. Photos: an on-device image model (MobileNetV2) turns a photo into a fingerprint; new photos are compared with
//    every confirmed example (yours, and those shared by the laptop from other phones). Nothing leaves the phone.

// colour keys, streak keys, lustre keys used below
const MCOL = {gold: "Gold-yellow", brass: "Brassy / pale yellow", bronze: "Bronze", silver: "Silver-white", steel: "Steel / lead grey",
  black: "Black", white: "White", clear: "Colourless", grey: "Grey", green: "Green", dkgreen: "Dark green", blue: "Blue", red: "Red",
  redbrown: "Red-brown", brown: "Brown", yellow: "Yellow / ochre", pink: "Pink", purple: "Purple / lilac", copper: "Copper-red", irid: "Rainbow tarnish"};
const MSTR = {none: "White / none", black: "Black", grey: "Grey", gblack: "Greenish-black", redbrown: "Red-brown", ybrown: "Yellow-brown",
  brown: "Brown", green: "Green", blue: "Pale blue", red: "Scarlet / red", gold: "Gold-yellow", copper: "Copper"};
const MLUS = {metallic: "Metallic", submetallic: "Submetallic", vitreous: "Glassy", pearly: "Pearly", silky: "Silky", greasy: "Greasy / waxy",
  earthy: "Earthy / dull", adamantine: "Brilliant (adamantine)", resinous: "Resinous"};
const MHAB = {cubic: "Cubes", prism: "Prisms / columns", needle: "Needles / fibres", platy: "Flakes / plates", massive: "Massive", granular: "Grains",
  crust: "Crusts / coatings", botryoidal: "Rounded (botryoidal)", banded: "Banded", vein: "In veins"};
// [name, colours, streak, Hmin, Hmax, lustres, magnetic 0/1/2, acid 0 none/1 fizz/2 powder only, heavy 0/1, habits, significance, confirm]
const MINERALS = [
 ["Gold", ["gold"], ["gold"], 2.5, 3, ["metallic"], 0, 0, 1, ["granular", "platy", "vein"], "The target metal. Visible gold usually means high grade – sample and assay.", "Soft and malleable: a pin dents it, it bends instead of breaking; does not tarnish; stays gold in shade (pyrite looks pale)."],
 ["Pyrite", ["brass"], ["gblack", "black"], 6, 6.5, ["metallic"], 0, 0, 1, ["cubic", "granular", "massive"], "Commonest sulphide with gold; fine pyrite in sheared, altered rock is a good sign.", "Too hard to scratch with a knife; brittle; cubes with striations; sulphur smell when struck."],
 ["Arsenopyrite", ["silver", "steel"], ["black"], 5.5, 6, ["metallic"], 0, 0, 1, ["prism", "granular"], "Key gold pathfinder in Zimbabwe's greenstone belts; often carries refractory gold.", "Silvery, wedge-shaped crystals; garlic smell when struck hard; assay for As and Au."],
 ["Pyrrhotite", ["bronze"], ["grey", "black"], 3.5, 4.5, ["metallic"], 1, 0, 1, ["massive", "granular"], "Common with gold in banded-iron-formation hosted deposits.", "Bronze colour, weakly magnetic, softer than pyrite (a knife scratches it)."],
 ["Chalcopyrite", ["brass", "irid"], ["gblack"], 3.5, 4, ["metallic"], 0, 0, 0, ["massive", "granular"], "Copper ore; also occurs with gold.", "Deeper yellow than pyrite and a knife scratches it; tarnishes purple-blue."],
 ["Galena", ["steel"], ["grey"], 2.5, 2.75, ["metallic"], 0, 0, 1, ["cubic", "granular"], "Lead (and silver); a pathfinder in some gold systems.", "Very heavy, soft, perfect cubic cleavage; bright lead-grey."],
 ["Sphalerite", ["brown", "black", "yellow"], ["ybrown"], 3.5, 4, ["resinous", "submetallic", "adamantine"], 0, 0, 0, ["granular", "massive"], "Zinc ore.", "Resinous lustre, pale brown streak, six directions of cleavage."],
 ["Magnetite", ["black"], ["black"], 5.5, 6.5, ["metallic", "submetallic"], 2, 0, 1, ["granular", "massive", "banded"], "Banded iron formation and mafic rocks; the source of most magnetic highs.", "Strongly attracts a magnet; black streak."],
 ["Hematite", ["steel", "redbrown", "red"], ["redbrown"], 5, 6, ["metallic", "earthy"], 0, 0, 1, ["platy", "massive", "banded", "botryoidal"], "Banded iron formation; oxidation and iron alteration.", "Red-brown streak even when the rock looks steel-grey."],
 ["Goethite / limonite (gossan)", ["brown", "yellow", "redbrown"], ["ybrown"], 4, 5.5, ["earthy", "submetallic"], 0, 0, 0, ["botryoidal", "massive", "crust"], "Gossan: weathered sulphides – look for boxwork and sample it; gold often stays in the gossan.", "Yellow-brown streak; boxwork holes where sulphides were."],
 ["Jarosite", ["yellow"], ["ybrown"], 2.5, 3.5, ["earthy"], 0, 0, 0, ["crust"], "Powdery yellow from oxidised sulphides under acid conditions.", "Soft ochre-yellow powder coating; pale yellow streak."],
 ["Scorodite", ["green", "blue"], ["none"], 3.5, 4, ["vitreous", "greasy"], 0, 0, 0, ["crust"], "Oxidised arsenopyrite – a gold pathfinder at surface.", "Green to blue-green crust on gossan; garlic smell when heated."],
 ["Chromite", ["black"], ["brown"], 5.5, 5.5, ["submetallic"], 1, 0, 1, ["granular", "massive", "banded"], "Chromium – Great Dyke seams and serpentinites.", "Dark brown streak (magnetite's is black); weakly magnetic; in serpentinite."],
 ["Ilmenite", ["black"], ["black"], 5, 6, ["submetallic", "metallic"], 1, 0, 1, ["granular", "platy"], "Titanium; in mafic rocks and heavy-mineral sands.", "Weakly magnetic, black streak, no cubes."],
 ["Cassiterite", ["brown", "black"], ["none", "brown"], 6, 7, ["adamantine", "submetallic"], 0, 0, 1, ["granular", "prism"], "Tin – pegmatites and granites (e.g. Kamativi).", "Very heavy, hard, light streak despite dark colour."],
 ["Wolframite", ["black", "brown"], ["brown", "black"], 4, 4.5, ["submetallic"], 1, 0, 1, ["platy", "prism"], "Tungsten; quartz veins near granites.", "Very heavy, one perfect cleavage, brown-black streak."],
 ["Scheelite", ["white", "yellow"], ["none"], 4.5, 5, ["vitreous", "adamantine"], 0, 0, 1, ["granular", "vein"], "Tungsten; occurs with gold in shear zones – a useful gold pathfinder.", "Heavy for a white mineral; glows blue-white under a UV torch."],
 ["Stibnite", ["steel"], ["grey"], 2, 2, ["metallic"], 0, 0, 1, ["needle", "platy"], "Antimony; antimony–gold veins.", "Soft (fingernail just scratches), bladed lead-grey crystals that bend."],
 ["Molybdenite", ["steel"], ["grey"], 1, 1.5, ["metallic"], 0, 0, 0, ["platy"], "Molybdenum; granite-related veins.", "Very soft, greasy flakes; bluish-grey streak (graphite's is black)."],
 ["Pentlandite", ["bronze", "brass"], ["brown"], 3.5, 4, ["metallic"], 0, 0, 1, ["granular", "massive"], "Nickel ore (e.g. Trojan, Shangani type deposits), usually with pyrrhotite.", "Not magnetic (the pyrrhotite next to it is); assay for Ni."],
 ["Millerite", ["brass"], ["gblack"], 3, 3.5, ["metallic"], 0, 0, 1, ["needle"], "Nickel.", "Hair-like brassy needles."],
 ["Bornite", ["copper", "irid"], ["grey"], 3, 3, ["metallic"], 0, 0, 1, ["massive"], "Copper ore.", "'Peacock ore': purple-blue tarnish over coppery red-brown."],
 ["Chalcocite", ["steel", "black"], ["black", "grey"], 2.5, 3, ["metallic"], 0, 0, 1, ["massive"], "Rich copper ore (supergene).", "Sooty dark grey, soft; knife cuts it."],
 ["Native copper", ["copper"], ["copper"], 2.5, 3, ["metallic"], 0, 0, 1, ["massive", "platy"], "Copper.", "Malleable, copper colour, green coating."],
 ["Malachite", ["green"], ["green"], 3.5, 4, ["silky", "vitreous", "earthy"], 0, 1, 0, ["botryoidal", "crust", "banded"], "Oxidised copper – copper mineralisation below.", "Bright green, banded; fizzes in dilute acid."],
 ["Azurite", ["blue"], ["blue"], 3.5, 4, ["vitreous", "earthy"], 0, 1, 0, ["crust", "granular"], "Oxidised copper.", "Deep blue; fizzes in acid; often with malachite."],
 ["Chrysocolla", ["blue", "green"], ["none"], 2, 4, ["greasy", "vitreous"], 0, 0, 0, ["crust", "massive"], "Oxidised copper.", "Blue-green, sticks to the tongue, no fizz."],
 ["Cuprite", ["red"], ["redbrown"], 3.5, 4, ["adamantine", "submetallic"], 0, 0, 1, ["granular"], "Copper.", "Deep red with brownish-red streak; often under malachite."],
 ["Covellite", ["blue"], ["grey"], 1.5, 2, ["submetallic"], 0, 0, 0, ["platy"], "Copper.", "Indigo-blue, very soft flakes."],
 ["Tetrahedrite", ["steel"], ["black", "brown"], 3, 4.5, ["metallic"], 0, 0, 1, ["massive", "granular"], "Copper and silver.", "Grey with no cleavage; triangular crystals."],
 ["Cinnabar", ["red"], ["red"], 2, 2.5, ["adamantine", "earthy"], 0, 0, 1, ["granular", "crust"], "Mercury.", "Scarlet streak, very heavy. Do not heat."],
 ["Manganese oxides", ["black"], ["black"], 2, 6, ["submetallic", "earthy"], 0, 0, 0, ["crust", "botryoidal", "massive"], "Manganese; black dendrites are only surface stains.", "Sooty black, dirties the fingers; dendrite patterns."],
 ["Graphite", ["steel", "black"], ["black"], 1, 2, ["metallic"], 0, 0, 0, ["platy"], "Graphite; carbonaceous shear zones can trap gold.", "Greasy, marks paper, black streak."],
 ["Columbite–tantalite", ["black"], ["brown", "black"], 6, 6.5, ["submetallic"], 0, 0, 1, ["platy", "prism"], "Tantalum and niobium – lithium pegmatites (e.g. Bikita).", "Very heavy black plates in pegmatite; dark red-brown to black streak."],
 ["Spodumene", ["white", "grey", "green", "pink"], ["none"], 6.5, 7, ["vitreous", "pearly"], 0, 0, 0, ["prism"], "Lithium ore (e.g. Bikita, Arcadia).", "Long blades with splintery cleavage in pegmatite; hard."],
 ["Petalite", ["white", "grey", "clear"], ["none"], 6, 6.5, ["vitreous", "pearly"], 0, 0, 0, ["massive", "platy"], "Lithium ore (Bikita).", "White, glassy, blocky cleavage; looks like quartz but cleaves."],
 ["Lepidolite", ["purple", "pink", "grey"], ["none"], 2.5, 3, ["pearly"], 0, 0, 0, ["platy"], "Lithium mica – lithium pegmatite.", "Lilac mica flakes."],
 ["Amblygonite", ["white", "yellow"], ["none"], 5.5, 6, ["vitreous", "greasy"], 0, 0, 0, ["massive"], "Lithium phosphate in pegmatites.", "Creamy white, good cleavage; confirm by assay."],
 ["Beryl", ["green", "blue", "yellow", "white"], ["none"], 7.5, 8, ["vitreous"], 0, 0, 0, ["prism"], "Beryllium; emerald (e.g. Sandawana) where green and clear.", "Six-sided prisms, very hard."],
 ["Tourmaline (schorl)", ["black"], ["none", "grey"], 7, 7.5, ["vitreous"], 0, 0, 0, ["prism", "needle"], "Boron alteration around gold veins and in pegmatites.", "Black striated prisms with a rounded triangular section; hard; no cleavage."],
 ["Garnet", ["red", "redbrown", "brown"], ["none"], 6.5, 7.5, ["vitreous"], 0, 0, 0, ["granular"], "Metamorphic grade; skarns.", "Round 12-sided crystals, hard."],
 ["Quartz", ["white", "clear", "grey"], ["none"], 7, 7, ["vitreous", "greasy"], 0, 0, 0, ["vein", "massive", "prism"], "Veins hosting gold – look for sulphides, iron staining and a sugary or smoky texture.", "Scratches glass, no cleavage, breaks like glass."],
 ["Jasper / chert (BIF)", ["red", "black", "grey"], ["none", "redbrown"], 6.5, 7, ["greasy", "vitreous"], 0, 0, 0, ["banded", "massive"], "Banded iron formation – a host to gold in Zimbabwe.", "Very hard, banded with iron oxides."],
 ["Calcite", ["white", "clear", "grey"], ["none"], 3, 3, ["vitreous"], 0, 1, 0, ["vein", "massive"], "Carbonate veins and alteration.", "Fizzes strongly in dilute acid; knife scratches it; rhomb cleavage."],
 ["Dolomite", ["white", "pink", "grey"], ["none"], 3.5, 4, ["vitreous", "pearly"], 0, 2, 0, ["massive", "vein"], "Carbonate alteration.", "Fizzes only when scratched to powder."],
 ["Ankerite", ["brown", "white", "yellow"], ["none"], 3.5, 4, ["vitreous"], 0, 2, 0, ["vein", "massive"], "Iron carbonate alteration – typical around greenstone gold.", "Weathers rusty brown; powder fizzes weakly."],
 ["Siderite", ["brown", "yellow"], ["none"], 3.5, 4.5, ["vitreous", "pearly"], 0, 2, 1, ["massive", "vein"], "Iron carbonate.", "Brown, heavier than calcite, slow powder fizz."],
 ["Magnesite", ["white"], ["none"], 3.5, 4.5, ["vitreous", "earthy"], 0, 2, 0, ["massive", "vein"], "Weathering of ultramafic rocks.", "Porcelain-white veins in serpentinite; powder fizzes in warm acid."],
 ["Barite", ["white", "grey"], ["none"], 3, 3.5, ["vitreous", "pearly"], 0, 0, 1, ["platy", "vein"], "Barium; sometimes with base metals.", "Surprisingly heavy for a white mineral; no fizz."],
 ["Fluorite", ["purple", "green", "clear"], ["none"], 4, 4, ["vitreous"], 0, 0, 0, ["cubic"], "Fluorine; granite-related veins.", "Cubes, octahedral cleavage; knife scratches it."],
 ["Muscovite", ["clear", "silver"], ["none"], 2, 2.5, ["pearly"], 0, 0, 0, ["platy"], "Common mica; pegmatites and granites.", "Clear flexible sheets."],
 ["Sericite", ["silver", "green", "white"], ["none"], 2, 2.5, ["pearly", "silky"], 0, 0, 0, ["platy"], "Fine white mica – sericite alteration around gold shear zones.", "Soapy, silvery sheen on schist; too fine to see flakes."],
 ["Fuchsite (chrome mica)", ["green"], ["none"], 2, 2.5, ["pearly"], 0, 0, 0, ["platy"], "Chrome mica in altered ultramafic shear zones – often with gold in Zimbabwe.", "Bright emerald-green mica in carbonate-altered rock."],
 ["Biotite", ["black", "brown"], ["none"], 2.5, 3, ["pearly"], 0, 0, 0, ["platy"], "Potassic alteration; granites.", "Black flexible flakes."],
 ["Chlorite", ["green", "dkgreen"], ["green", "none"], 2, 2.5, ["pearly", "greasy"], 0, 0, 0, ["platy", "massive"], "Chlorite alteration in greenstones; common around ore zones.", "Soft green flakes, not elastic."],
 ["Epidote", ["green"], ["none"], 6, 7, ["vitreous"], 0, 0, 0, ["prism", "granular"], "Propylitic alteration.", "Pistachio green, hard."],
 ["Actinolite / tremolite", ["green", "white"], ["none"], 5, 6, ["vitreous", "silky"], 0, 0, 0, ["needle", "prism"], "Metamorphosed mafic and ultramafic rocks.", "Green or white needles and fibres."],
 ["Hornblende", ["black", "dkgreen"], ["none", "grey"], 5, 6, ["vitreous"], 0, 0, 0, ["prism"], "Mafic igneous and metamorphic rocks.", "Black prisms with two cleavages at about 120°."],
 ["Pyroxene", ["dkgreen", "black", "brown"], ["none", "grey"], 5, 6, ["vitreous"], 0, 0, 0, ["prism", "granular"], "Mafic and ultramafic rocks (Great Dyke).", "Stubby dark crystals, cleavages near 90°."],
 ["Olivine", ["green"], ["none"], 6.5, 7, ["vitreous"], 0, 0, 0, ["granular"], "Ultramafic rocks.", "Olive-green glassy grains."],
 ["Serpentine", ["green", "dkgreen"], ["none"], 2.5, 4, ["greasy", "silky"], 0, 0, 0, ["massive", "needle"], "Altered ultramafic rock – chromite, nickel and asbestos host.", "Waxy green, smooth, slippery surfaces."],
 ["Asbestos (chrysotile)", ["white", "green"], ["none"], 2.5, 3, ["silky"], 0, 0, 0, ["needle"], "Serpentinite (e.g. Shabani, Mashava). HEALTH HAZARD – do not break or bag loose.", "Silky fibres that pull apart; wet it and leave it."],
 ["Talc", ["white", "green"], ["none"], 1, 1, ["pearly", "greasy"], 0, 0, 0, ["platy", "massive"], "Ultramafic alteration.", "Fingernail scratches it; soapy feel."],
 ["Garnierite (nickel clay)", ["green"], ["none", "green"], 2, 3, ["earthy", "greasy"], 0, 0, 0, ["crust", "massive"], "Nickel laterite over ultramafic rocks.", "Apple-green earthy coatings; assay for Ni."],
 ["Kaolinite (clay)", ["white"], ["none"], 2, 2.5, ["earthy"], 0, 0, 0, ["massive"], "Clay (argillic) alteration or weathered feldspar.", "Soft, chalky, smells earthy when breathed on."],
 ["K-feldspar", ["pink", "white"], ["none"], 6, 6, ["vitreous"], 0, 0, 0, ["prism", "granular"], "Granite, pegmatite, potassic alteration.", "Pink blocky crystals with two cleavages."],
 ["Plagioclase", ["white", "grey"], ["none"], 6, 6.5, ["vitreous"], 0, 0, 0, ["prism", "granular"], "Common in igneous rocks.", "Fine parallel striations on cleavage faces."],
 ["Gypsum", ["white", "clear"], ["none"], 2, 2, ["vitreous", "pearly", "silky"], 0, 0, 0, ["platy", "needle"], "Evaporites; oxidised sulphide zones.", "Fingernail scratches it; no fizz."],
 ["Kyanite", ["blue", "white"], ["none"], 4.5, 7, ["vitreous"], 0, 0, 0, ["prism"], "Metamorphic grade.", "Blue blades, softer along the length than across."],
 ["Rutile", ["redbrown", "black"], ["brown"], 6, 6.5, ["adamantine", "metallic"], 0, 0, 1, ["needle", "prism"], "Titanium; needles in quartz.", "Reddish needles with brilliant lustre."],
 ["Apatite", ["green", "blue", "yellow"], ["none"], 5, 5, ["vitreous"], 0, 0, 0, ["prism"], "Phosphate (e.g. Dorowa carbonatite).", "Six-sided prisms; knife just scratches."],
 ["Monazite", ["redbrown", "yellow"], ["none"], 5, 5.5, ["resinous"], 0, 0, 1, ["granular"], "Rare earths, thorium – pegmatites and sands.", "Heavy resinous yellow-brown grains; slightly radioactive."],
 ["Bismuthinite", ["steel"], ["grey"], 2, 2, ["metallic"], 0, 0, 1, ["needle"], "Bismuth; with gold in some granite-related veins.", "Soft, heavy lead-grey needles."],
];

const MK = MINERALS.map(m => ({name: m[0], col: m[1], str: m[2], h: [m[3], m[4]], lus: m[5], mag: m[6], acid: m[7], heavy: m[8], hab: m[9], sig: m[10], tip: m[11]}));
const metallicL = new Set(["metallic", "submetallic"]);

// --------------------------------------------------------------------------- learned examples (IndexedDB "minex")
// {id, name, conf: "field"|"lens"|"lab", props: {col, str, hard, lus, mag, acid, heavy, hab[]}, emb: Float32Array(1280) or null, project, time, by, src: "me"|"library"}
let MX = null;
async function mxAll() { if (!MX) MX = (await DB.all("minex")) || []; return MX; }
async function mxPut(e) { await DB.put("minex", e); MX = null; }

function hardBracket(b) { return b === "nail" ? [0, 2.5] : b === "knife" ? [2.5, 5.5] : b === "glass" ? [5.5, 10] : null; }
function scoreMinerals(obs, ex, projectName) {
  const out = MK.map(m => {
    let s = 0; const why = [];
    const add = (v, txt) => { s += v; if (txt) why.push([v > 0, txt]); };
    if (obs.col && obs.col.length) { const hit = obs.col.some(c => m.col.includes(c)); add(hit ? 1.2 : -1.3, hit ? "colour" : null); }
    if (obs.str) { const hit = m.str.includes(obs.str); add(hit ? 2.2 : -2.6, hit ? "streak" : "streak differs"); }
    if (obs.hard) { const [a, b] = hardBracket(obs.hard); const hit = m.h[1] >= a && m.h[0] <= b; add(hit ? 1.5 : -2.2, hit ? "hardness" : "hardness differs"); }
    if (obs.lus) { const hit = m.lus.includes(obs.lus), fam = metallicL.has(obs.lus) === m.lus.some(l => metallicL.has(l));
      add(hit ? 1.3 : fam ? -0.4 : -2.6, hit ? "lustre" : fam ? null : "lustre differs"); }
    if (obs.mag != null && obs.mag !== "") { const v = +obs.mag; add(v === m.mag ? (v ? 2.2 : 0.3) : -2.2, v === m.mag ? (v ? "magnetic" : null) : "magnetism differs"); }
    if (obs.acid != null && obs.acid !== "") { const v = +obs.acid; add(v === m.acid ? (v ? 2 : 0.3) : -1.8, v === m.acid ? (v ? "acid reaction" : null) : "acid differs"); }
    if (obs.heavy) add(m.heavy ? 0.8 : -0.4, m.heavy ? "heavy" : null);
    (obs.hab || []).forEach(h => { if (m.hab.includes(h)) add(0.6, MHAB[h].toLowerCase()); });
    // what this phone (and the shared library) has learned about this mineral
    const mine = ex.filter(e => e.name === m.name), n = mine.reduce((a, e) => a + w8(e), 0);
    if (n > 0) {
      const lw = n / (n + 4);
      const learn = (key, v, K) => { if (v == null || v === "" || (Array.isArray(v) && !v.length)) return;
        const c = mine.reduce((a, e) => a + w8(e) * (Array.isArray(v) ? (v.some(x => (e.props[key] || []).includes(x)) ? 1 : 0) : (e.props[key] == v ? 1 : 0)), 0);
        s += lw * Math.log(((c + 0.5) / (n + 0.5 * K)) * K) * 0.7; };
      learn("col", obs.col, 6); learn("str", obs.str, 6); learn("hard", obs.hard, 3); learn("lus", obs.lus, 5); learn("mag", obs.mag, 3); learn("acid", obs.acid, 3);
      const here = mine.filter(e => e.project === projectName).length;
      s += 0.25 * Math.log(1 + n) + 0.35 * Math.log(1 + here);
      if (here) why.push([true, `seen ${here}× in this project`]);
    }
    return {m, s, why};
  });
  return out;
}
const w8 = e => e.conf === "lab" ? 3 : e.conf === "lens" ? 1.5 : 1;

// --------------------------------------------------------------------------- photo fingerprints (on-device MobileNetV2)
const PHOTO = {sess: null, loading: null};
function photoModelReady() { return !!PHOTO.sess; }
async function loadPhotoModel(onMsg) {
  if (PHOTO.sess) return PHOTO.sess;
  if (PHOTO.loading) return PHOTO.loading;
  PHOTO.loading = (async () => {
    onMsg && onMsg("Loading the photo model (about 24 MB the first time, then it works offline)…");
    if (!window.ort) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/ort/ort.wasm.min.js"; s.onload = res; s.onerror = () => rej(new Error("photo engine not found")); document.head.appendChild(s); });
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL("vendor/ort/", location.href).href;
    PHOTO.sess = await ort.InferenceSession.create("models/mobilenetv2_features.onnx", {executionProviders: ["wasm"]});
    LS.set("photomodel", true);
    return PHOTO.sess;
  })();
  try { return await PHOTO.loading; } catch (e) { PHOTO.loading = null; throw e; }
}
async function embedBlob(blob) {
  const sess = await loadPhotoModel();
  const bmp = await createImageBitmap(blob);
  // centre square crop: the specimen is usually in the middle
  const side = Math.min(bmp.width, bmp.height), sx = (bmp.width - side) / 2, sy = (bmp.height - side) / 2;
  const c = document.createElement("canvas"); c.width = c.height = 224; const g = c.getContext("2d");
  g.drawImage(bmp, sx + side * 0.08, sy + side * 0.08, side * 0.84, side * 0.84, 0, 0, 224, 224);
  const d = g.getImageData(0, 0, 224, 224).data, N = 224 * 224, x = new Float32Array(3 * N);
  const mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) x[k * N + i] = (d[i * 4 + k] / 255 - mean[k]) / sd[k];
  const out = await sess.run({input: new ort.Tensor("float32", x, [1, 3, 224, 224])});
  const v = Float32Array.from(out[Object.keys(out)[0]].data); let n = 0; for (const a of v) n += a * a; n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}
function cosine(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
function packEmb(v) { if (!v) return null; let mx = 0; for (const a of v) mx = Math.max(mx, Math.abs(a)); const q = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) q[i] = Math.round(v[i] / (mx || 1) * 127); return {s: mx / 127, q: b64(new Uint8Array(q.buffer))}; }
function unpackEmb(p) { if (!p) return null; if (p instanceof Float32Array) return p; const u = unb64(p.q), q = new Int8Array(u.buffer, u.byteOffset, u.length);
  const v = new Float32Array(q.length); let n = 0; for (let i = 0; i < q.length; i++) { v[i] = q[i] * p.s; n += v[i] * v[i]; } n = Math.sqrt(n) || 1; for (let i = 0; i < v.length; i++) v[i] /= n; return v; }
function photoVotes(emb, ex) {
  const withE = ex.filter(e => e.emb).map(e => ({e, sim: cosine(emb, unpackEmb(e.emb))})).sort((a, b) => b.sim - a.sim).slice(0, 9);
  const votes = {}; let best = {};
  const top = withE.length ? withE[0].sim : 0;     // the closest photos count most (soft nearest neighbour)
  withE.forEach(({e, sim}) => { const w = Math.exp(18 * (sim - top)) * Math.max(0, sim - 0.3) * w8(e); votes[e.name] = (votes[e.name] || 0) + w; if (!best[e.name] || sim > best[e.name]) best[e.name] = sim; });
  const tot = Object.values(votes).reduce((a, b) => a + b, 0) || 1;
  return {votes: Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, v / tot])), best, n: ex.filter(e => e.emb).length};
}

// --------------------------------------------------------------------------- the Identify screen
function chipsHTML(id, dict, multi, sel = []) {
  return `<div class="chips" id="${id}">${Object.entries(dict).map(([k, v]) => `<label><input type="${multi ? "checkbox" : "radio"}" name="${id}" value="${k}" ${sel.includes(k) ? "checked" : ""}><span>${esc(v)}</span></label>`).join("")}</div>`;
}
const idbox = () => $("#idbox");
function openIdentify(opts = {}) {
  // opts.onPick(name, conf, photoId) ; opts.photoId to start with
  const st = {obs: {col: [], hab: []}, photoBlob: null, photoId: opts.photoId || null, emb: null, results: []};
  const el = idbox(); el.hidden = false; document.body.classList.add("idopen");
  el.innerHTML = `<div class="idhead"><button class="btn sm" id="id-x" aria-label="Close">✕</button><b>Identify a mineral</b><span class="mute" id="id-n"></span></div>
    <div class="idbody">
      <div class="card" style="margin:0 0 10px">
        <div class="row" style="align-items:center;gap:10px"><div id="id-ph" class="idph">📷</div>
          <div class="grow"><label class="btn pri" style="width:100%">Photo of the mineral<input type="file" id="id-file" accept="image/*" capture="environment" hidden></label>
          <div class="mute" style="font-size:12.5px;margin-top:4px" id="id-pmsg">Close-up, in daylight, filling the frame. Compared with minerals confirmed before.</div></div></div></div>
      <div class="mute" style="margin:2px 0 6px">Answer what you can – each test narrows it down.</div>
      <label class="f">Streak (rub on the back of a tile)</label>${chipsHTML("id-str", Object.assign({"": "Not tested"}, MSTR), false, [""])}
      <label class="f">Hardness</label>${chipsHTML("id-hard", {"": "Not tested", nail: "Fingernail scratches it", knife: "Knife scratches it, not nail", glass: "Scratches glass / knife can't"}, false, [""])}
      <label class="f">Lustre</label>${chipsHTML("id-lus", Object.assign({"": "Not sure"}, MLUS), false, [""])}
      <label class="f">Colour (all that apply)</label>${chipsHTML("id-col", MCOL, true)}
      <label class="f">Magnet</label>${chipsHTML("id-mag", {"": "Not tested", x2: "Strongly attracted", x1: "Weakly", x0: "Not attracted"}, false, [""])}
      <label class="f">Dilute acid (HCl)</label>${chipsHTML("id-acid", {"": "Not tested", x1: "Fizzes", x2: "Only when powdered", x0: "No fizz"}, false, [""])}
      <label class="f">Shape (any)</label>${chipsHTML("id-hab", MHAB, true)}
      <label class="row" style="gap:8px;margin-top:8px"><input type="checkbox" id="id-heavy" style="width:22px;height:22px"><span>Feels heavy for its size</span></label>
      <h3 style="margin:16px 0 6px">Best matches</h3><div id="id-res" class="list"></div>
      <button class="btn" id="id-other" style="width:100%;margin-top:10px">It is something else – type the name</button>
      <div class="idbest" id="id-best"><span class="grow mute">Take a photo or do a test</span></div>
    </div>`;
  const close = () => { el.hidden = true; el.innerHTML = ""; document.body.classList.remove("idopen"); };
  $("#id-x").onclick = close;
  const read = () => {
    const one = id => (el.querySelector(`#${id} input:checked`) || {}).value || "";
    const many = id => [...el.querySelectorAll(`#${id} input:checked`)].map(i => i.value);
    st.obs = {str: one("id-str"), hard: one("id-hard"), lus: one("id-lus"), col: many("id-col"), mag: one("id-mag").slice(1), acid: one("id-acid").slice(1),
      hab: many("id-hab"), heavy: $("#id-heavy").checked};
    rank();
  };
  el.querySelectorAll("input").forEach(i => i.onchange = i.id === "id-file" ? null : read);
  $("#id-file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return; e.target.value = "";
    st.photoBlob = f; $("#id-ph").innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
    try { $("#id-pmsg").textContent = "Reading the photo…"; st.emb = await embedBlob(f);
      const ex = await mxAll(), n = ex.filter(x => x.emb).length;
      $("#id-pmsg").textContent = n ? `Compared with ${n} confirmed photo(s).` : "No confirmed photos yet – the photo is kept, and from now on it learns from every mineral you confirm.";
    } catch (err) { $("#id-pmsg").textContent = "Photo kept; matching photos needs one download with signal first (" + err.message + ")."; }
    rank();
  };
  $("#id-other").onclick = () => { const n = (prompt("Mineral name") || "").trim(); if (n) pick(n); };
  async function rank() {
    const ex = await mxAll();
    $("#id-n").textContent = ex.length ? `learned from ${ex.length}` : "";
    const sc = scoreMinerals(st.obs, ex, S.proj ? S.proj.name : "");
    let pv = null;
    if (st.emb) { pv = photoVotes(st.emb, ex); sc.forEach(r => { const v = pv.votes[r.m.name]; const g = Math.max(0, Math.min(1, ((pv.best[r.m.name] || 0) - 0.7) / 0.25)); if (v && g > 0) { r.s += 3.6 * v * g; r.why.push([true, `photo looks like your ${r.m.name.toLowerCase()} (${Math.round(pv.best[r.m.name] * 100)}%)`]); } });
      // a confirmed name that is not in the key (typed in) still competes through photos
      Object.keys(pv.votes).filter(k => !MK.some(m => m.name === k)).forEach(k => sc.push({m: {name: k, sig: "Added by you or a colleague.", tip: "Confirm as before."}, s: 3.6 * pv.votes[k] * Math.max(0, Math.min(1, ((pv.best[k] || 0) - 0.7) / 0.25)), why: [[true, `photo looks like your ${k.toLowerCase()}`]]})); }
    const any = Object.values(st.obs).some(v => Array.isArray(v) ? v.length : v) || st.emb;
    const mx = Math.max(...sc.map(r => r.s)), Z = sc.reduce((a, r) => a + Math.exp(r.s - mx), 0);
    st.results = sc.map(r => Object.assign(r, {p: Math.exp(r.s - mx) / Z})).sort((a, b) => b.s - a.s).slice(0, 6);
    $("#id-res").innerHTML = !any ? '<p class="mute">Take a photo or do a test to see matches.</p>' : st.results.map((r, i) => `
      <div class="opt" style="display:block;cursor:default">
        <div class="row" style="align-items:center"><b class="grow" style="font-size:16px">${esc(r.m.name)}</b><span class="pill" style="background:${i ? "#9AA3B2" : "#1F3864"}">${Math.round(r.p * 100)}%</span></div>
        <div style="font-size:12.5px;margin:3px 0">${r.why.slice(0, 5).map(([ok, t]) => `<span style="color:${ok ? "#1E7B34" : "#B00020"}">${ok ? "✓" : "✗"} ${esc(t)}</span>`).join(" · ")}</div>
        <div style="font-size:13.5px">${esc(r.m.sig || "")}</div><div class="mute" style="font-size:12.5px;margin-top:2px">Check: ${esc(r.m.tip || "")}</div>
        <button class="btn ${i ? "" : "pri"} sm" data-pick="${i}" style="margin-top:6px">This is it</button></div>`).join("");
    el.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => pick(st.results[+b.dataset.pick].m.name));
    const t = st.results[0];
    $("#id-best").innerHTML = any && t ? `<div class="grow"><div class="mute" style="font-size:12px">Best match so far</div><b style="font-size:16px">${esc(t.m.name)}</b> <span class="mute">${Math.round(t.p * 100)}%</span>
      ${st.results[1] ? `<span class="mute" style="font-size:12.5px"> · then ${esc(st.results[1].m.name)}</span>` : ""}</div><button class="btn pri sm" id="id-see">See matches</button>`
      : '<span class="grow mute">Take a photo or do a test</span>';
    const see = $("#id-see"); if (see) see.onclick = () => $("#id-res").scrollIntoView({behavior: "smooth", block: "start"});
  }
  async function pick(name) {
    const conf = await chooseConf(name); if (!conf) return;
    let pid = st.photoId;
    if (st.photoBlob && !pid) { const info = typeof photoInfo === "function" ? photoInfo() : {}; info.kind = "mineral"; const blob = await stampPhoto(st.photoBlob, info);
      pid = uid(); await DB.put("photos", Object.assign({id: pid, blob, name: name + ".jpg"}, info)); }
    const e = {id: uid(), name, conf, props: st.obs, emb: st.emb ? packEmb(st.emb) : null, photo: pid || null, project: S.proj ? S.proj.name : "",
      target: ($("#f-target") && $("#f-target").value) || "", time: nowStamp(), by: settings.name || LS.get("syncuser", "") || "", src: "me"};
    await mxPut(e);
    toast(`${name} saved – the key has learned from it`);
    close(); opts.onPick && opts.onPick(name, conf, pid, e.id);
  }
  rank();
}
function chooseConf(name) {
  return new Promise(res => {
    const el = document.createElement("div"); el.className = "idconf";
    el.innerHTML = `<div class="card" style="max-width:360px;margin:auto"><b>How sure are you that it is ${esc(name)}?</b>
      <div class="list" style="margin-top:8px">
      <button class="opt" data-c="field" style="width:100%;text-align:left"><span class="ic">👁️</span><div><b>Field guess</b><div class="mute" style="font-size:12.5px">by eye and simple tests</div></div></button>
      <button class="opt" data-c="lens" style="width:100%;text-align:left"><span class="ic">🔍</span><div><b>Checked with a hand lens and tests</b><div class="mute" style="font-size:12.5px">counts more when learning</div></div></button>
      <button class="opt" data-c="lab" style="width:100%;text-align:left"><span class="ic">🧪</span><div><b>Confirmed by assay or lab</b><div class="mute" style="font-size:12.5px">counts most</div></div></button></div>
      <button class="btn" data-c="" style="width:100%;margin-top:6px">Cancel</button></div>`;
    document.body.appendChild(el);
    el.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { el.remove(); res(b.dataset.c); });
  });
}
// confirm a field guess later (e.g. when the assay comes back): upgrades the example
async function upgradeExample(id, conf) { const ex = await mxAll(), e = ex.find(x => x.id === id); if (e) { e.conf = conf; await mxPut(e); } }

// --------------------------------------------------------------------------- shared library from the laptop
async function importMineralLibrary(lib) {
  if (!lib || !Array.isArray(lib.examples)) return 0;
  const have = new Set((await mxAll()).map(e => e.id)); let n = 0;
  for (const e of lib.examples) { if (have.has(e.id)) continue; await DB.put("minex", Object.assign({}, e, {src: "library"})); n++; }
  MX = null; return n;
}
async function mineralExportRows() {
  return (await mxAll()).filter(e => e.src !== "library");
}

}
