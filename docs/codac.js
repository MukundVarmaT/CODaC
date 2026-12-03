// Page behaviour: case pickers, synced video groups, 3D stroke viewers and tabs.
// Data: data.js (window.MOTION, window.INS) and assets/<task>/<id>/.
import { StrokeViewer } from "./viewer.js";

const M = window.MOTION, I = window.INS;
const NAMES = { ati_sparse: "ATI", wanmove_sparse: "Wan-Move", versecrafter: "VerseCrafter", symphomotion: "SymphoMotion" };
const DESC = {
  dog_chases_geese: "Five objects, five strokes: the ducks spread out, the dog stays down, and the camera tracks right.",
  blackswan_uturn: "A U-turn on the pond from a single stroke, with a static camera.",
  rhino_tracking_85: "The rhino walks past the tree and curves away; the camera tracks alongside.",
  kitchen_pull: "The toy bulldozer drives across the table as the camera pulls back.",
  horse_jump_turn: "Horse and rider jump, land and carry on toward the fence.",
  printer_head_scan: "Not only animals and cars: the printer head slides left, right and back to the center.",
  kitchen_static: "A stroke on one part: only the bucket lifts and lowers.",
  ft08: "A real horse and rider walk behind the bronze statue while the camera arcs around it.",
  ft09: "A cow crosses the lawn in front of the bench.",
  ins12: "A woman walks down the shopping street toward us.",
  ins20: "A man with a red backpack walks away across the plaza.",
  ft07: "The same cow, the other way: right to left.",
  part_cow_hop: "A cow leaps into the air and lands further to the right.",
  part_horse_tail: "Three strokes on one statue: the head rises, the front leg lifts higher and the tail swishes out.",
  part_rhino_head: "A stroke on the head only: the rhino raises its head and turns toward the camera.",
  part_cow_graze: "A stroke on the head only: the cow lowers it to the ground to graze.",
};
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const dot = c => `<span class="dot" style="background:${c}"></span>`;
const objName = (m, k) => dot(m.colors[k] || "#999") + esc(m.legend[k][1]);
const $ = id => document.getElementById(id);

// ---- synced groups: every clip of a case has the same length; the master restarts them all
let slow = false;
function group(root) {
  const vids = [...root.querySelectorAll("video")];
  const master = root.querySelector("video[data-master]") || vids[vids.length - 1];
  const restart = () => vids.forEach(v => { v.currentTime = 0; v.playbackRate = slow ? 0.5 : 1; v.play().catch(() => {}); });
  let ready = 0;
  vids.forEach(v => v.addEventListener("canplaythrough", () => { if (++ready === vids.length) restart(); }, { once: true }));
  setTimeout(() => { if (ready < vids.length) { ready = vids.length; restart(); } }, 2500);
  master.addEventListener("ended", restart);
}
document.querySelectorAll(".slow").forEach(cb => cb.addEventListener("change", () => {
  slow = cb.checked;
  document.querySelectorAll(".slow").forEach(o => { o.checked = slow; });
  document.querySelectorAll("video").forEach(v => { v.playbackRate = slow ? 0.5 : 1; });
}));
const vid = (src, master) => `<video muted playsinline preload="auto" src="${src}"${master ? " data-master" : ""}></video>`;

function picker(el, ids, dir, onPick) {
  el.innerHTML = ids.map(id => `<img data-id="${id}" src="assets/${dir}/${id}/thumb.jpg" alt="">`).join("");
  el.addEventListener("click", e => {
    const id = e.target.getAttribute("data-id"); if (!id) return;
    el.querySelectorAll("img").forEach(i => i.classList.toggle("on", i === e.target));
    onPick(id);
  });
  el.querySelector("img").click();
}
function askLine(m) {     // what was asked: "<dot>man walks ...; <dot>woman ... · camera tracks right"
  const objs = m.intent.split("\n").map((l, k) => { const p = l.indexOf(":"); return p > 0 && m.legend[k] ? objName(m, k) + " " + esc(l.slice(p + 1).trim()) : esc(l); });
  return objs.join("; ") + ` <span class="cam">&middot; ${esc(m.camera.toLowerCase())}</span>`;
}
function insText(c) { return `Insert <b>${esc(c.label)}</b>: ${esc(c.path)}.`; }

// ---- showcase: 3D strokes | result
const vMotion = new StrokeViewer($("view-motion"));
picker($("pick-motion"), M.show, "motion", id => {
  const d = `assets/motion/${id}/`, box = $("vid-motion");
  box.innerHTML = vid(d + "ours.mp4", true); group(box);
  vMotion.show(d, box.querySelector("video"));
  $("desc-motion").innerHTML = esc(DESC[id] || "");
});
const vIns = new StrokeViewer($("view-ins"));
picker($("pick-ins"), I.show, "insertion", id => {
  const d = `assets/insertion/${id}/`, box = $("vid-ins");
  box.innerHTML = vid(d + "ours.mp4", true) + vid(d + "input.mp4"); group(box);
  const [ours, inp] = box.querySelectorAll("video"); inp.style.display = "none";
  vIns.show(d, ours, { ref: d + "ref.png" });
  $("desc-ins").innerHTML = `<img src="${d}ref.png" class="ref-inline"> ` + esc(DESC[id] || "");
  $("tog-ins").querySelectorAll("a").forEach(a => {
    a.classList.toggle("on", a.dataset.k === "ours");
    a.onclick = () => { $("tog-ins").querySelectorAll("a").forEach(b => b.classList.toggle("on", b === a)); ours.style.display = a.dataset.k === "ours" ? "" : "none"; inp.style.display = a.dataset.k === "ours" ? "none" : ""; };
  });
});

// ---- comparisons: the 3D input on top, CODaC | one other method below
let cmpBase = "ati_sparse";
const vCmp = new StrokeViewer($("view-cmp")), vIcmp = new StrokeViewer($("view-icmp"));

picker($("pick-cmp"), M.cmp, "motion", id => {
  const d = `assets/motion/${id}/`, m = M.cases[id], box = $("case-cmp");
  const tile = (k, label, src, master) =>
    `<div class="col-sm-6 tile${k === "ours" ? " ours" : ""}" data-k="${k}"><div class="lab${k === "ours" ? " ours" : ""}">${label}</div>
     <div class="vwrap">${vid(src, master)}</div></div>`;
  box.innerHTML = tile("ours", "CODaC (ours)", d + "ours.mp4", true) + m.baselines.map(k => tile(k, NAMES[k], d + k + ".mp4")).join("");
  $("tabs-cmp").innerHTML = "compare with: " + m.baselines.map(k => `<a data-k="${k}">${NAMES[k]}</a>`).join(" &middot; ");
  const pick = k => {
    cmpBase = k;
    $("tabs-cmp").querySelectorAll("a").forEach(a => a.classList.toggle("on", a.dataset.k === k));
    box.querySelectorAll(".tile").forEach(t => { t.style.display = t.dataset.k === "ours" || t.dataset.k === k ? "" : "none"; });
  };
  $("tabs-cmp").onclick = e => { const k = e.target.dataset && e.target.dataset.k; if (k) pick(k); };
  pick(cmpBase);
  $("text-cmp").innerHTML = askLine(m);
  group(box); vCmp.show(d, box.querySelector("video[data-master]"));
});
picker($("pick-icmp"), I.cmp, "insertion", id => {
  const d = `assets/insertion/${id}/`, box = $("case-icmp");
  box.innerHTML =
    `<div class="col-sm-6 tile ours"><div class="lab ours">CODaC (ours)</div><div class="vwrap">${vid(d + "ours.mp4", true)}</div></div>
     <div class="col-sm-6 tile"><div class="lab">PISCO</div><div class="vwrap">${vid(d + "pisco.mp4")}</div></div>`;
  $("text-icmp").innerHTML = `<img src="${d}ref.png" class="ref-inline"> ` + insText(I.cases[id]);
  group(box); vIcmp.show(d, box.querySelector("video[data-master]"), { ref: d + "ref.png" });
});

// ---- tabs (comparisons, how it works, quantitative results): a tab shows its pane and hides the sibling panes; summary-line links open a tab too
function openTab(id) {
  const pane = document.getElementById(id);
  pane.parentElement.querySelectorAll(":scope > .tpane").forEach(p => { p.style.display = p === pane ? "" : "none"; });
  pane.querySelectorAll("video.hiw").forEach(v => { v.currentTime = 0; v.play().catch(() => {}); });   // animations start from step 1
  pane.parentElement.querySelectorAll(":scope > .ptabs li").forEach(li => li.classList.toggle("active", li.querySelector("a").getAttribute("href") === "#" + id));
  return pane.parentElement.querySelector(":scope > .ptabs");
}
document.querySelectorAll(".ptabs a, a.qlink").forEach(a => a.addEventListener("click", e => {
  e.preventDefault(); a.blur(); const tabs = openTab(a.getAttribute("href").slice(1));
  if (a.classList.contains("qlink")) tabs.scrollIntoView({ behavior: "smooth", block: "start" });
}));

// ---- hero reel: the caption's timestamps jump to that part of the video
document.querySelectorAll("a.seek").forEach(a => a.addEventListener("click", () => {
  const v = $("hero"); v.currentTime = +a.dataset.t; v.play().catch(() => {});
}));
