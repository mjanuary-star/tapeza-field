/* Tapeza Field 1.0 – field companion for Tapeza. Works offline; records stay on the phone until sent. */
{
// Tapeza Field – © 2026 Martin January (martinjanuary@gmail.com). All rights reserved.
const VERSION = "1.9.0";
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
const toCSV = (cols, rows) => "﻿" + cols.join(",") + "\r\n" + rows.map(r => cols.map(c => csvCell(r[c])).join(",")).join("\r\n") + "\r\n";
const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };

// ------------------------------------------------------------------ storage (IndexedDB, memory fallback)
const mem = {projects: new Map(), records: new Map(), photos: new Map()};
let idb = null;
function openDB() {
  return new Promise(res => {
    try {
      const r = indexedDB.open("tapeza-field", 1);
      r.onupgradeneeded = () => { const d = r.result;
        d.createObjectStore("projects", {keyPath: "id"});
        d.createObjectStore("records", {keyPath: "id"}).createIndex("project", "project");
        d.createObjectStore("photos", {keyPath: "id"}); };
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
  targets: L.layerGroup().addTo(map), recs: L.layerGroup().addTo(map), me: L.layerGroup().addTo(map), line: L.layerGroup().addTo(map)};

function statusOf(tid) {
  const r = S.records.filter(x => x.kind === "check" && x.target === tid).sort((a, b) => (b.time > a.time ? 1 : -1))[0];
  return r ? r.status : "Not visited";
}
const statusCol = s => (STATUS.find(x => x[0] === s) || STATUS[0])[2];

function drawProject() {
  Object.values(G).forEach(g => g !== G.me && g.clearLayers());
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
      <label class="opt"><span class="ic">〰️</span><div class="grow"><b>Structures</b><div class="mute" style="font-size:13px">shears, lineaments, contacts</div></div><input type="checkbox" id="ly-str" style="width:24px;height:24px" ${S.showStruct === false ? "" : "checked"}></label>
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
  startGPS(); updateNav();
  if (S.me) map.fitBounds(L.latLngBounds([[S.me.lat, S.me.lon], [it.lat, it.lon]]).pad(0.3)); else map.setView([it.lat, it.lon], 17);
}
function updateNav() {
  G.line.clearLayers();
  if (!S.target) return;
  $("#navname").textContent = S.target.name;
  if (!S.me) { $("#navdist").textContent = "Waiting for GPS"; $("#navbrg").textContent = ""; return; }
  const [d, b] = distBrg([S.me.lat, S.me.lon], [S.target.lat, S.target.lon]);
  $("#navdist").textContent = fmtDist(d);
  $("#navbrg").textContent = `Bearing ${Math.round(b)}° ${compass(b)}` + (d < Math.max(10, S.me.acc) ? " · you are there" : "");
  const rot = S.heading == null ? b : b - S.heading;
  $("#arrg").setAttribute("transform", `rotate(${rot} 50 50)`);
  $("#hdgtxt").textContent = S.heading == null ? "north up" : `facing ${Math.round(S.heading)}°`;
  L.polyline([[S.me.lat, S.me.lon], [S.target.lat, S.target.lon]], {color: "#D7263D", weight: 2, dashArray: "6 6"}).addTo(G.line);
}
$("#nav-stop").onclick = () => { S.target = null; $("#navbox").classList.remove("on"); G.line.clearLayers(); };
$("#nav-rec").onclick = () => { if (!S.target) return; openForm(S.target.k === "t" ? "check" : "peg", null, S.target.k === "t" ? S.target.id : null, S.target.k === "c" ? S.target.id : null); };
$("#nav-info").onclick = () => S.target && showItem(S.target.k, S.target.id);

// ------------------------------------------------------------------ views
function show(v) {
  $$("section.view").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  if (v === "map") setTimeout(() => map.invalidateSize(), 50);
  if (v === "targets") renderTargets();
  if (v === "record") { renderTiles(); renderRecords(); }
  if (v === "send") renderSend();
}
$$("#nav button").forEach(b => b.onclick = () => show(b.dataset.v));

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
      ${it.conf || it.ready ? `<div style="margin:2px 0 8px">${it.conf ? `<span class="tag" style="background:${/High|Confirmed/.test(it.conf) ? "#2E7D32" : /Moderate/.test(it.conf) ? "#F9A825" : "#9E9E9E"};color:#fff;border:0">${esc(it.conf.split(" (")[0])} confidence</span> ` : ""}${it.ready ? `<span class="tag" style="border-color:${/^Ready to drill/.test(it.ready) ? "#2E7D32" : /^Ready after/.test(it.ready) ? "#F9A825" : "#C62828"}">${esc(it.ready)}</span>` : ""}</div>` : ""}
      <div class="grid2" style="margin:4px 0 12px"><button class="btn pri" data-go>Go</button><button class="btn pri" data-rec="check">Record check</button>
      <button class="btn" data-rec="sample">Sample</button><button class="btn" data-rec="measure">Strike / dip</button></div>
      <div class="card" style="margin:0 0 10px;padding:12px;font-size:15px"><b>In short:</b> ${esc(pl)} ${dep ? "Could be " + esc(dep.replace(/^possibly /, "")) + ". " : ""}${it.check ? "Look for: " + esc(it.check.replace(/^field visit:\s*/i, "")) + "." : ""}</div>
      ${kv([["Status", st], ["Host rock", it.host], ["Structural trap", it.trap],
            ["Old workings", it.work && +it.work > 0 ? `${it.work} within 100 m (LiDAR)` : ""],
            ["Minerals (hyperspectral)", it.hsi], ["Position", it.x ? `${Math.round(it.x)} E, ${Math.round(it.y)} N (UTM ${S.proj.zone}${S.proj.south ? "S" : "N"})` : coordTxt(it.lat, it.lon)]])}
      ${it.next ? `<h3>What to do there</h3><div style="font-size:14.5px">${esc(it.next)}</div>` : ""}
      ${it.ev ? `<h3>Why it was picked</h3><div style="font-size:14px">${esc(it.ev).split("; ").map(x => "• " + x).join("<br>")}</div>` : ""}
      ${recs.length ? `<h3>Recorded here (${recs.length})</h3><div class="list">${recs.map(recRow).join("")}</div>` : ""}
      <details class="more"><summary>More detail (for geologists)</summary>
      ${kv([["Deposit model", it.deposit], ["Main satellite signal", it.signal], ["Score made of", it.reason],
            ["Magnetics", [it.trough ? "on a magnetite-destruction trough" : "", it.euler ? `magnetic source about ${Math.round(it.euler)} m deep (Euler)` : "",
              it.m3low ? `3D model: low from ${Math.round(it.m3low)} m` : "", it.m3high ? `3D model: high from ${Math.round(it.m3high)} m` : ""].filter(Boolean).join(" · ")],
            ["Linked along structure to", it.support], ["Score class", it.ca ? `${it.ca} (concentration–area)` : ""],
            ["Second opinion (rules)", it.fz ? `Priority ${it.fz}${it.fzv && it.fzv !== "agrees" ? " – " + it.fzv.replace("rule-based opinion ", "") + " than the points" : " – agrees"}` : ""],
            ["Learned model", it.lpct ? `in the top ${top}% of the area` : ""], ["Raised by", clean(it.lup)], ["Lowered by", clean(it.ldn)],
            ["Expected hit rate", it.hit ? `${Math.round(+it.hit * 100)}%` : ""], ["Latitude, longitude", `${(+it.lat).toFixed(6)}, ${(+it.lon).toFixed(6)}`]])}
      </details>`;
  } else if (k === "c") {
    d = `<h2 style="margin:0 0 4px">Collar ${esc(id)}${it.pri ? ` <span class="tag">#${esc(it.pri)} to drill</span>` : ""}</h2><div class="mute" style="margin-bottom:8px">${esc(here)}</div>
      <div class="grid2" style="margin:4px 0 12px"><button class="btn pri" data-go>Go</button><button class="btn" data-rec="peg">Peg it here</button></div>
      ${kv([["Target", it.target], ["Method", it.method], ["Azimuth / dip", `${it.az}° / ${it.dip}°`], ["Depth", it.len ? `${it.len} m` : ""],
            ["Confidence", it.conf], ["Collar", `${it.x} E, ${it.y} N` + (it.rl ? `, RL ${it.rl}` : "")], ["Purpose", it.purpose], ["Stage", it.stage]])}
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
  if (S.tseg === "t") items = P.targets.map(t => ({k: "t", id: t.id, title: `Target ${t.id}`, sub: [t.conf ? t.conf.split(" (")[0] + " confidence" : "", t.ready ? t.ready.replace("Not ready: ", "Not ready – ") : "", t.deposit || "", t.signal || ""].filter(Boolean).join(" · "), col: PCOL[t.priority] || "#F2D02B",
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
  const sub = r.kind === "check" ? r.status : r.kind === "sample" ? `${r.stype || ""}${r.target ? " · " + r.target : ""}`
    : r.kind === "measure" ? `${r.mtype} ${r.strike ?? "?"}/${r.dip ?? "?"}${r.target ? " · " + r.target : ""}`
    : r.kind === "line" || r.kind === "area" ? `${r.stype2 || ""}${r.size ? " · " + r.size : ""}` : (r.wtype || r.ptype || r.notes || "");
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
  ["check", "🎯", "Target check", "choose a target"]];
function tilesHTML() {
  const nt = S.me ? nearestTarget(S.me.lat, S.me.lon, 150) : null;
  const near = nt ? `<button class="tile main" data-k="check" data-t="${esc(nt[0])}"><span class="ic">🎯</span><span>Check target ${esc(nt[0])}<br><small>${fmtDist(nt[1])} from you – what is on the ground?</small></span></button>` : "";
  const hint = !S.proj ? '<div class="hint">Load a project first (tap the title at the top).</div>'
    : !S.me ? '<div class="hint">Waiting for GPS – records are placed where you stand.</div>' : (!nt ? '<div class="hint">No target within 150 m. Records are placed where you stand.</div>' : "");
  return hint + `<div class="tiles">${near}${TILES.map(t => nt && t[0] === "check" ? [t[0], t[1], "Another target", "choose from the list"] : t).map(([k, ic, n, sub]) => `<button class="tile" data-k="${k}"><span class="ic">${ic}</span>${n}<small>${sub}</small></button>`).join("")}</div>`;
}
function wireTiles(el) { el.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { if (!S.proj) { openProjects(); return; }
  if (b.dataset.k === "draw") return chooseDraw(); openForm(b.dataset.k, null, b.dataset.t || null); }); }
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
      <div class="mute" style="font-size:12px;text-align:center;margin:2px 0 8px">Lower hemisphere, equal area · dots = poles${st.planes ? ", lines = planes" : ""} · ★ = mean of a type</div>
      <div class="list">${means.map(([t, a]) => { const mp = meanPlane(a);
        return `<div class="opt" style="cursor:default"><span class="ic" style="color:${MEAS_COL[t] || "#546E7A"}">●</span><div class="grow"><b>${esc(t)}</b> <span class="mute">(${a.length})</span>
          <div style="font-size:14px">${a.length > 1 ? `mean strike ${String(mp.strike).padStart(3, "0")}°, dip ${mp.dip}° ${dirTxt(mp.dd)} <span class="mute">(dip direction ${String(mp.dd).padStart(3, "0")}°${mp.R < .8 ? ", spread out" : ""})</span>`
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
function photoBlock(r) {
  return `<label class="f">Photos</label><div class="mute" style="font-size:13px;margin:-2px 0 6px">Put a hammer, pen or scale card next to the rock. Each photo is stamped with the target, position, facing direction and time.</div><label class="btn" style="width:100%">Take or add photos<input type="file" id="f-ph" accept="image/*" capture="environment" multiple hidden></label><div class="thumbs" id="f-th"></div>`;
}
async function wirePhotos(r) {
  formPhotos = (r?.photos || []).slice();
  const th = $("#f-th");
  const draw = async () => { th.innerHTML = ""; for (const id of formPhotos) { const p = await DB.get("photos", id); if (!p) continue;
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
      <p class="mute" style="font-size:13px">Right-hand rule: dip direction = strike + 90°, filled in for you; change it if the dip is the other way.</p>`;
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
    if (kind === "line" || kind === "area") {
      const g = r.geom || []; if (g.length < (kind === "line" ? 2 : 3)) return toast("The shape needs more points");
      const c = g.reduce((a, p) => [a[0] + p[0] / g.length, a[1] + p[1] / g.length], [0, 0]);
      Object.assign(rec, {geom: g, lat: c[0], lon: c[1], acc: null, stype2: v("f-stype2"), size: shapeSize(kind, g)});
      rec.label = v("f-name") || rec.stype2;
    }
    if (rec.lat == null && kind !== "check") return toast("No position yet – wait for GPS or press Use GPS now");
    await DB.put("records", rec); await loadRecords(); closeSheet(); toast("Saved on the phone");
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
    let code = LS.get("synccode", ""); if (!code || LS.get("syncpw", "") !== pw) code = await userCode(pw);
    let ib = await fetchTPZ("u-" + code + ".tpz"), idx = null;
    if (ib) { try { idx = JSON.parse(new TextDecoder().decode(await unlockTPZ(ib, pw))); } catch (e) { idx = null; } }
    if (!idx) { const lb = await fetchTPZ("index.tpz");          // the older shared list (before people had their own)
      if (lb) { try { idx = JSON.parse(new TextDecoder().decode(await unlockTPZ(lb, pw))); idx.legacy = true; } catch (e) {} } }
    if (!idx) { LS.set("syncpw", ""); LS.set("synccode", "");
      $("#syncmsg").textContent = "Passphrase not recognised. Check it with the administrator, or it may have been changed. (A new person's list can take up to 10 minutes to appear.)"; return; }
    LS.set("syncpw", pw); LS.set("synccode", code);
    await useList(idx);
  } catch (e) { $("#syncmsg").textContent = "Could not check: " + e.message; }
  finally { SYNC.busy = false; renderSync(); }
}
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
      const r = $("#resend"); if (r) r.onclick = e => { e.preventDefault(); shareRequest(); };
      if (dev.approved) { SYNC.list = []; LS.set("synclist", []); }
      return;
    }
    const idx = JSON.parse(new TextDecoder().decode(await unlockDevice(buf, dev.jwk)));
    if (!dev.approved) { dev.approved = nowStamp(); LS.set("devreq", dev); toast("Access approved – welcome, " + (idx.user || dev.name)); }
    await useList(idx);
  } catch (e) { $("#syncmsg").textContent = "Could not check: " + e.message; }
  finally { SYNC.busy = false; renderSync(); }
}
function requestText(dev) {
  const j = {v: 1, n: dev.name, c: dev.contact, k: dev.pub, t: dev.asked};
  const t = btoa(unescape(encodeURIComponent(JSON.stringify(j)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `Tapeza Field: ${dev.name} asks for access` + (dev.contact ? ` (${dev.contact})` : "") + `. Request code ${dev.code}.\n` +
    `Administrator: in Tapeza on the laptop open Field › Phones › Phone users and projects › Approve an access request, and paste this whole message.\n\nTAPEZA-REQUEST:${t}`;
}
async function shareRequest() {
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
    $("#ar-send").onclick = shareRequest;
    $("#ar-cancel").onclick = () => { if (!confirm("Cancel the request? You can ask again later.")) return; LS.set("devreq", null); closeSheet(); renderSync(); };
    return; }
  openSheet(`<h2 style="margin:0 0 8px">Ask for access</h2>
    <p class="mute" style="margin-top:0">The administrator approves you on the laptop and chooses which projects you see. No passphrase needed: this phone gets its own key.</p>
    <label class="f" for="ar-name">Your name</label><input id="ar-name" value="${esc(settings.name || "")}" placeholder="e.g. Tich Mukhuhlani" autocomplete="name">
    <label class="f" for="ar-contact">Phone number or email</label><input id="ar-contact" placeholder="so the administrator knows it is you" autocomplete="tel">
    <button class="btn pri" id="ar-go" style="width:100%;margin-top:12px">Send request to the administrator</button>
    <p class="mute" style="font-size:13px">You choose how to send it (WhatsApp, SMS, email). Your projects appear here once approved.</p>`);
  $("#ar-go").onclick = async () => {
    const name = $("#ar-name").value.trim(), contact = $("#ar-contact").value.trim();
    if (name.length < 2) { toast("Type your name"); return; }
    try {
      const kp = await crypto.subtle.generateKey({name: "ECDH", namedCurve: "P-256"}, true, ["deriveBits"]);
      const pub = b64(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)));
      const d = {name, contact, pub, jwk: await crypto.subtle.exportKey("jwk", kp.privateKey), asked: nowStamp(), file: await devFile(pub), code: await devCode(pub)};
      LS.set("devreq", d); LS.set("syncpw", ""); LS.set("synccode", "");
      if (!settings.name) { settings.name = name; saveSettings(); }
      closeSheet(); renderSync(); await shareRequest(); askAccess(); checkDevice(false);
    } catch (e) { toast("Could not make the request: " + e.message); }
  };
}
setInterval(() => { const d = LS.get("devreq", null); if (d && !d.approved && navigator.onLine && document.visibilityState === "visible") checkDevice(false); }, 60000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && navigator.onLine) checkProjects(false); });

// load every project on the list by itself: on by default for the administrator's phone, a switch for everyone
function autoLoad(idx) { const v = LS.get("autoload", null); return v === null ? (idx && idx.uid || "admin") === "admin" : !!v; }
async function useList(idx) {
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
      (n ? `, ${n} updated` : "") + (a ? `, ${a} new loaded` : "") + (n || a ? " on this phone." : ".");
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
    ${st === "on phone" ? '<span class="mute" style="font-size:13px">on phone</span>' : `<button class="btn sm pri" data-rload="${esc(rp.id)}">${st === "new" ? "Load" : "Update"}</button>`}</div>`; }).join("") || '<p class="mute">No projects assigned to you yet.</p>';
  if (gone.length) el.innerHTML += `<p class="mute" style="font-size:13px">No longer shared with you (kept on this phone until you remove it under On this phone): ${gone.map(p => esc(p.name)).join(", ")}</p>`;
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
    gps_accuracy_m: r.acc ? Math.round(r.acc) : "", notes: r.notes, photos: (r.photos || []).map(p => `photos/${p}.jpg`).join("; "), by: r.by, date: r.time}; });
  z.file("field/Target_checks.csv", toCSV(Object.keys(checks[0] || {id: 0, target_id: 0, status: 0}), checks));
  const meas = R.filter(r => r.kind === "measure").map(r => { const [x, y] = U(r); return {id: r.id, target_id: r.target, type: r.mtype, strike: r.strike, dip: r.dip,
    dip_direction: r.ddir ?? "", easting: x?.toFixed(1), northing: y?.toFixed(1), latitude: r.lat?.toFixed(7), longitude: r.lon?.toFixed(7), notes: r.notes, by: r.by, date: r.time}; });
  z.file("field/Measurements.csv", toCSV(["id", "target_id", "type", "strike", "dip", "dip_direction", "easting", "northing", "latitude", "longitude", "notes", "by", "date"], meas));
  // strike and dip per target for the drill design: veins, shears and contacts before foliation
  const di = [];
  const byT = {}; R.filter(r => r.kind === "measure" && r.target).forEach(r => (byT[r.target] = byT[r.target] || []).push(r));
  Object.entries(byT).forEach(([t, ms]) => { const pref = ms.filter(m => ["Vein", "Shear", "Contact", "Fault"].includes(m.mtype)); const use = pref.length ? pref : ms;
    const s = circMeanStrike(use.map(m => m.strike)), dip = use.reduce((a, m) => a + m.dip, 0) / use.length;
    const dd = use[use.length - 1].ddir != null ? use[use.length - 1].ddir : (s + 90) % 360;
    di.push({target_id: t, strike: s.toFixed(0), dip: dip.toFixed(0), dip_direction: Math.round(dd), source: `${use.length} field measurement(s): ${[...new Set(use.map(m => m.mtype))].join(", ")}`}); });
  z.file("Design_inputs.csv", toCSV(["target_id", "strike", "dip", "dip_direction", "source"], di));
  const smp = R.filter(r => r.kind === "sample").map(r => { const [x, y] = U(r); return {sample_id: r.sid, type: r.stype, target_id: r.target, easting: x?.toFixed(1), northing: y?.toFixed(1),
    latitude: r.lat?.toFixed(7), longitude: r.lon?.toFixed(7), gps_accuracy_m: r.acc ? Math.round(r.acc) : "", elevation_m: r.alt ? Math.round(r.alt) : "",
    from_m: r.from ?? "", to_m: r.to ?? "", weight_kg: r.wt ?? "", rock: r.rock, assay: r.assay ?? "", description: r.notes, collected_by: r.by, date: r.time,
    photos: (r.photos || []).map(p => `photos/${p}.jpg`).join("; ")}; });
  z.file("field/Samples.csv", toCSV(["sample_id", "type", "target_id", "easting", "northing", "latitude", "longitude", "gps_accuracy_m", "elevation_m", "from_m", "to_m", "weight_kg", "rock", "assay", "description", "collected_by", "date", "photos"], smp));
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
      detail: r.mtype ? `${r.mtype} ${r.strike}/${r.dip}` : (r.wtype || r.ptype || r.stype || ""), notes: r.notes || "", gps_m: Math.round(r.acc || 0), by: r.by || "", date: r.time}}));
  z.file("edits/Phone_field_points.geojson", JSON.stringify({type: "FeatureCollection", name: "Phone field points", features: feats}, null, 1));
  let nph = 0; const prow = [];
  for (const r of R) for (const p of r.photos || []) { const ph = await DB.get("photos", p); if (!ph) continue;
    z.file(`field/photos/${p}.jpg`, ph.blob); nph++;
    const lat = ph.lat ?? r.lat, lon = ph.lon ?? r.lon, xy = lat != null ? ll2utm(lat, lon, zone) : [null, null];
    prow.push({file: `photos/${p}.jpg`, record: r.label || KIND[r.kind][0], kind: KIND[r.kind][0], target: ph.target || r.target || "",
      status: r.status || "", easting: xy[0] != null ? xy[0].toFixed(1) : "", northing: xy[1] != null ? xy[1].toFixed(1) : "",
      latitude: lat != null ? (+lat).toFixed(7) : "", longitude: lon != null ? (+lon).toFixed(7) : "", gps_m: ph.acc ?? Math.round(r.acc || 0),
      facing_deg: ph.heading ?? "", taken: ph.time || r.time, notes: r.notes || ""}); }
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
}
