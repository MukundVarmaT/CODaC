// Quantitative results: one small bar chart per finding, with a pill row to switch what it shows.
// Numbers: the paper's Table 1 and user studies.
const C = { ours: "#1a7f3c", base: "#b5b5b5", ink: "#222", muted: "#666" };
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs, parent, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
function hbar(g, x0, y, len, h, fill) {   // 4 px rounded data end, square at the baseline
  const r = Math.min(4, h / 2, len);
  return el("path", { d: `M${x0},${y} h${len - r} a${r},${r} 0 0 1 ${r},${r} v${h - 2 * r} a${r},${r} 0 0 1 ${-r},${r} h${-(len - r)} z`, fill }, g);
}

// rows: [[label, value, isOurs]]; fmt: value -> text; max: axis end; ref: a dashed reference value (or null)
function bars(box, rows, fmt, max, ref) {
  box.innerHTML = "";
  const LW = 190, W = 620, RH = 30, H = rows.length * RH + 8, sc = v => v / max * (W - LW - 60);
  const s = el("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img" }, box);
  el("line", { x1: LW, x2: LW, y1: 0, y2: H, stroke: "#bbb" }, s);
  if (ref !== null) el("line", { x1: LW + sc(ref), x2: LW + sc(ref), y1: 0, y2: H, stroke: "#999", "stroke-dasharray": "4 4" }, s);
  rows.forEach(([lab, v, ours], i) => {
    const y = 4 + i * RH;
    el("text", { x: LW - 10, y: y + 16, "text-anchor": "end", "font-size": 14, fill: C.ink, "font-weight": ours ? 700 : 400 }, s, lab);
    const b = hbar(s, LW, y + 3, Math.max(1, sc(v)), 18, ours ? C.ours : C.base);
    el("title", {}, b, `${lab}: ${fmt(v)}`);
    el("text", { x: LW + sc(v) + 6, y: y + 16, "font-size": 13, fill: ours ? C.ink : C.muted, "font-weight": ours ? 700 : 400 }, s, fmt(v));
  });
}
// pill row: options [[key, label]], onPick(key); the first is selected
function pills(box, options, onPick) {
  box.innerHTML = options.map(([k, l], i) => `<a data-k="${k}"${i ? "" : ' class="on"'}>${l}</a>`).join("");
  box.onclick = e => {
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    box.querySelectorAll("a").forEach(a => a.classList.toggle("on", a === e.target)); onPick(k);
  };
  onPick(options[0][0]);
}

// ---- motion control: one metric at a time (lower is better), one pipeline at a time
const METHODS = ["ATI", "Wan-Move", "VerseCrafter", "SymphoMotion", "CODaC (Wan2.1-14B)", "CODaC (Cosmos3-Nano)"];
const METRICS = {   // label, unit, decimals, {pipeline: values}
  obj: ["3D object trajectory error", "%", 1, { vipe: [7.8, 9.1, 10.9, 14.3, 7.6, 4.9], vggt: [7.6, 8.8, 10.1, 12.2, 6.8, 5.0] }],
  rot: ["Camera rotation error", "°", 2, { vipe: [0.84, 1.10, 0.62, 0.60, 0.60, 0.31], vggt: [0.84, 0.98, 0.52, 0.61, 0.53, 0.34] }],
  trans: ["Camera translation error", "%", 2, { vipe: [2.65, 3.01, 1.86, 4.08, 1.81, 1.59], vggt: [2.54, 2.76, 1.81, 3.93, 1.81, 1.55] }],
  fvd: ["FVD", "", 0, { vipe: [134, 127, 172, 167, 99, 87], vggt: [134, 127, 172, 167, 99, 87] }],
};
let metric = "obj", pipe = "vipe";
function drawMetric() {
  const [, unit, dec, vals] = METRICS[metric], v = vals[pipe];
  bars(document.getElementById("chart-metrics"), METHODS.map((m, i) => [m, v[i], m.startsWith("CODaC")]), x => x.toFixed(dec) + unit, Math.max(...v) * 1.05, null);
  document.getElementById("pills-pipe").style.visibility = metric === "fvd" ? "hidden" : "";   // FVD does not depend on the pipeline
}
pills(document.getElementById("pills-metric"), Object.entries(METRICS).map(([k, m]) => [k, m[0]]), k => { metric = k; drawMetric(); });
pills(document.getElementById("pills-pipe"), [["vipe", "SAM3 and ViPE"], ["vggt", "VGGT-Omega and CoTracker3"]], k => { pipe = k; drawMetric(); });

// ---- user study: % of decisive votes preferring CODaC, one question at a time; dashed line = no preference
const STUDY = { Path: [97, 88, 93, 100, 95], Motion: [96, 98, 82, 98, 95], Realism: [93, 97, 82, 95, 94] };
const VS = ["vs. ATI", "vs. Wan-Move", "vs. VerseCrafter", "vs. SymphoMotion", "Overall"];
pills(document.getElementById("pills-study"), Object.keys(STUDY).map(k => [k, k]), k =>
  bars(document.getElementById("chart-study"), VS.map((g, i) => [g, STUDY[k][i], g === "Overall"]), x => x + "%", 100, 50));

