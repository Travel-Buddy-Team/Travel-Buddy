const PERIODS = ["all", "2025-10", "2026-01", "2026-04", "2026-07"];
const LABELS = {
  all: "All seasons",
  "2025-10": "October 2025",
  "2026-01": "January 2026",
  "2026-04": "April 2026",
  "2026-07": "July 2026",
};

function urlFrom(id) {
  const el = document.getElementById(id);
  if (!el) {
    console.warn(`globe.js: no #${id} in the template -- skipping that layer`);
    return "";
  }
  return el.value;
}

const globe_im_url = urlFrom("globe-img-url");
const earth_topology_url = ""; // TODO
const fixtures_arcs_url = urlFrom("fixtures-arcs-url");
const fixtures_paths_url = urlFrom("fixtures-paths-url");

console.log(globe_im_url);

let periodIdx = 0,
  allArcs = [],
  paths = [];
let showPaths = false,
  showAirports = false;

// map page preselects a month by reloading this frame with ?month=
const qs = new URLSearchParams(location.search);
const wanted = qs.get("month");

// itinerary arrives either as ?route=___-___ or as search form's own field names. whichever, FROM and TO are derived from result
// reading them straight off query string left label empty when the route page linked here w/ ?route=
const VIA = (qs.get("via") || "").toUpperCase();
const qsFrom = (qs.get("fromAirportCode") || "").toUpperCase();
const qsTo = (qs.get("toAirportCode") || "").toUpperCase();
const focus = (
  qs.get("route") || (qsFrom && qsTo ? `${qsFrom}-${qsTo}` : "")
).toUpperCase();
const [FROM, TO] = focus ? focus.split("-") : ["", ""];

// "View all disruptions" flips this. the focused route stays remembered
let showAll = false;
if (wanted && PERIODS.includes(wanted)) periodIdx = PERIODS.indexOf(wanted);

const rateOf = (d) =>
  periodIdx === 0 ? d.rate : (d.byMonth[PERIODS[periodIdx]] ?? d.rate);
const hue = (r, a) =>
  `hsla(${210 - Math.min(r / 0.7, 1) * 210}, 85%, 60%, ${a})`;

const world = Globe()(document.getElementById("globe"))
  .globeImageUrl(globe_im_url)
  .bumpImageUrl(earth_topology_url)
  .backgroundColor("#000")
  .showAtmosphere(true)
  .atmosphereColor("#6cc5ff")
  .atmosphereAltitude(0.18);

world.globeMaterial().bumpScale = 2;
world.globeMaterial().shininess = 12;
world.globeMaterial().color.setHex(0x5a6a7a);
// camera lock
const C = world.controls();
C.zoomSpeed = 2.5;
C.enableRotate = false;
C.enablePan = false;
C.minDistance = 180;
C.maxDistance = 400;

const US_VIEW = { lat: 39, lng: -98, altitude: 1.1 };
world.pointOfView(US_VIEW);

world
  .arcAltitude((d) => 0.05 + rateOf(d) * 0.28)
  .arcStroke((d) =>
    focus && !showAll && d.route !== focus ? 0.02 : 0.1 + Math.sqrt(d.flights) / 380,
  )
  .arcColor((d) =>
    focus && !showAll && d.route !== focus
      ? ["rgba(120,132,148,0.08)", "rgba(120,132,148,0.14)"]
      : focus && !showAll
        ? ["#ffd166", "#ff8a5b"]
        : [hue(rateOf(d), 0.12), hue(rateOf(d), 0.65)],
  )
  .arcDashLength(0.25)
  .arcDashGap(1)
  .arcDashInitialGap(() => Math.random())
  .arcDashAnimateTime(4000)
  .arcsTransitionDuration(0)
  .arcLabel(
    (d) =>
      `${d.route} — ${(rateOf(d) * 100).toFixed(0)}% disrupted · ${d.flights} flights`,
  );
world.onArcClick((d) => {
  if (!d || !d.route) return;
  const [o, t] = d.route.split("-");
  location.href = `/route?fromAirportCode=${o}&toAirportCode=${t}`;
});
world
  .pathPoints("points")
  .pathPointLat((p) => p[0])
  .pathPointLng((p) => p[1])
  .pathPointAlt(0.02)
  .pathColor(() => ["rgba(108,197,255,0.85)", "rgba(255,209,102,0.95)"])
  .pathStroke(2.5)
  .pathDashLength(0.08)
  .pathDashGap(0.012)
  .pathDashAnimateTime(9000)
  .pathTransitionDuration(0)
  .pathLabel(
    (d) =>
      `${d.route} · ${d.callsign} · ${(d.deviationPct * 100).toFixed(1)}% longer than direct`,
  );

world
  .htmlElement((d) => {
    const el = document.createElement("div");
    el.className = "apm";
    el.innerHTML = `<div class="dot"></div><div class="code">${d.code}</div>`;
    return el;
  })
  .htmlElementVisibilityModifier((el, isVisible) => {
    el.style.opacity = isVisible ? 1 : 0;
  });

function airportsFrom(arcs) {
  const seen = {};
  arcs.forEach((a) => {
    const [o, d] = a.route.split("-");
    (seen[o] ??= { code: o, lat: a.startLat, lng: a.startLng, n: 0 }).n++;
    (seen[d] ??= { code: d, lat: a.endLat, lng: a.endLng, n: 0 }).n++;
  });
  return Object.values(seen)
    .sort((x, y) => y.n - x.n)
    .slice(0, 16);
}

function refresh() {
  const routes = new Set(paths.map((p) => p.route));
  const measured = showPaths
    ? allArcs.filter((a) => routes.has(a.route))
    : allArcs;
  world.arcsData(measured);
  world.pathsData(showPaths ? paths : []);
  world.htmlElementsData(showAirports ? airportsFrom(allArcs) : []);
  // globe_panel.html reuses this script w/o legend so neither of these elements is guaranteed to exist
  const period = document.getElementById("period-select");
  if (period) period.value = String(periodIdx);
  const pb = document.getElementById("btn-paths");
  if (pb) pb.classList.toggle("on", showPaths);
  const ab = document.getElementById("btn-airports");
  if (ab) ab.classList.toggle("on", showAirports);
}

function load(url, label, apply) {
  if (!url) return;
  fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((d) => {
      apply(d);
      refresh();
    })
    .catch((e) => console.error(`${label} failed to load:`, e));
}

const USA_VIEW = { lat: 39, lng: -98, altitude: 1.1 };

function focusView() {
  const a = allArcs.find((x) => x.route === focus);
  if (!a) return;
  const span = Math.hypot(a.startLat - a.endLat, a.startLng - a.endLng);
  world.pointOfView(
    {
      lat: (a.startLat + a.endLat) / 2,
      lng: (a.startLng + a.endLng) / 2,
      altitude: Math.max(0.35, span / 22),
    },
    1200,
  );
}

function zoomBy(f) {
  const p = world.pointOfView();
  world.pointOfView(
    { ...p, altitude: Math.min(3, Math.max(0.25, p.altitude * f)) },
    350,
  );
}

function usaView() {
  world.pointOfView(USA_VIEW, 1200);
}

// fill top right panel from itinerary and disruption rate from API so number on globe match number on route pg
function showTrip() {
  if (!focus) return;
  const panel = document.getElementById("trip");
  if (!panel) return;

  document.getElementById("trip-pair").textContent = VIA
    ? `${FROM} → ${VIA} → ${TO}`
    : `${FROM} → ${TO}`;
  if (VIA) {
    document.getElementById("trip-leg").textContent =
      `showing first leg ${focus}`;
  }
  panel.hidden = false;
  const mine = document.getElementById("legend-mine");
  if (mine) mine.hidden = false;
  const bf = document.getElementById("btn-focus");
  const ba = document.getElementById("btn-all");
  if (bf) bf.hidden = false;
  if (ba) ba.hidden = false;

  fetch(`/api/routes/${focus}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      document.getElementById("trip-stat").textContent = d
        ? `${(d.rate * 100).toFixed(0)}% disrupted · ${d.flights.toLocaleString()} flights`
        : "no data for this route";
    })
    .catch(() => {
      document.getElementById("trip-stat").textContent = "rate unavailable";
    });
}

load(fixtures_arcs_url, "measured arcs", (d) => {
  allArcs = d;
  if (focus) focusView();
});

showTrip();

document.getElementById("btn-focus")?.addEventListener("click", focusView);
document.getElementById("btn-usa")?.addEventListener("click", usaView);

document.getElementById("btn-in")?.addEventListener("click", () => zoomBy(0.7));
document.getElementById("btn-out")?.addEventListener("click", () => zoomBy(1.4));

document.getElementById("period-select")?.addEventListener("change", (e) => {
  periodIdx = Number(e.target.value);
  refresh();
});

document.getElementById("btn-paths")?.addEventListener("click", () => {
  showPaths = !showPaths;
  refresh();
});

document.getElementById("btn-airports")?.addEventListener("click", () => {
  showAirports = !showAirports;
  refresh();
});

// flip btwn chosen route AND whole dataset w/o losing which route was chosen so user can go back
document.getElementById("btn-all")?.addEventListener("click", (e) => {
  showAll = !showAll;
  e.target.textContent = showAll ? "Back to my route" : "View all disruptions";
  e.target.classList.toggle("viewing-all", showAll);
  refresh();
  // Stepping out always frames the whole country; stepping back in returns
  // to the route they came here for.
  showAll ? usaView() : focusView();
});

// back should return wherever user came from falling back to href
document.getElementById("back")?.addEventListener("click", (e) => {
  if (document.referrer && history.length > 1) {
    e.preventDefault();
    history.back();
  }
});
load(fixtures_paths_url, "flight paths", (d) => (paths = d));

document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "p") {
    showPaths = !showPaths;
    refresh();
  }
  if (k === "m") {
    periodIdx = (periodIdx + 1) % PERIODS.length;
    refresh();
  }
  if (k === "a") {
    showAirports = !showAirports;
    refresh();
  }
});