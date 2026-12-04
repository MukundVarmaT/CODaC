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

// ---- Director reel (Interface section; plays while on screen): a chapter timeline like a video player's (segments per step, hover for the name, click or drag to scrub)
(() => {
  const v = $("reel"), box = $("reel-scrub"), ch = JSON.parse(box.dataset.chapters);
  const TASK = { 1: "Camera and object motion control", 2: "Reference-guided object insertion" };
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const tasks = [...new Set(ch.map(c => c[2]))];
  box.innerHTML = `<div class="tasks">${tasks.map(k => `<a data-k="${k}">${TASK[k]}</a>`).join("")}</div><div class="track">${ch.map((c, i) => `<div class="seg${i && ch[i - 1][2] !== c[2] ? " task" : ""}"><div class="played"></div></div>`).join("")}
    <div class="knob"></div><div class="tipx"></div></div>
    <div class="info"><a class="pp"></a><span class="time"></span><span class="chap"></span></div>`;
  const track = box.querySelector(".track"), segs = [...box.querySelectorAll(".seg")], knob = box.querySelector(".knob"), tipx = box.querySelector(".tipx");
  const end = i => (ch[i + 1] ? ch[i + 1][0] : v.duration || ch[ch.length - 1][0] + 6);
  const tlinks = [...box.querySelectorAll(".tasks a")], tstart = k => ch.find(c => c[2] === k)[0];
  const layout = () => {
    segs.forEach((s, i) => { s.style.flexGrow = end(i) - ch[i][0]; });
    tlinks.forEach(a => { const k = +a.dataset.k, i0 = ch.findIndex(c => c[2] === k), i1 = ch.map(c => c[2]).lastIndexOf(k); a.style.flexGrow = end(i1) - ch[i0][0]; });
  };
  tlinks.forEach(a => { a.onclick = () => { v.currentTime = tstart(+a.dataset.k); v.play().catch(() => {}); }; });
  layout(); v.addEventListener("loadedmetadata", layout);
  const timeAt = x => {                                                // x (px in the track) -> seconds, through the segments
    for (let i = 0; i < segs.length; i++) {
      const r = segs[i].getBoundingClientRect();
      if (x <= r.right || i === segs.length - 1) return ch[i][0] + Math.max(0, Math.min(1, (x - r.left) / r.width)) * (end(i) - ch[i][0]);
    }
  };
  const chapterAt = t => { let i = 0; ch.forEach((c, k) => { if (t >= c[0]) i = k; }); return i; };
  let drag = false;
  track.addEventListener("pointerdown", e => { drag = true; track.setPointerCapture(e.pointerId); v.currentTime = timeAt(e.clientX); });
  track.addEventListener("pointermove", e => {
    const t = timeAt(e.clientX), i = chapterAt(t), r = track.getBoundingClientRect();
    tipx.textContent = `${ch[i][1]} \u00b7 ${fmt(t)}`; tipx.style.left = Math.max(0, Math.min(r.width, e.clientX - r.left)) + "px";
    if (drag) v.currentTime = t;
  });
  track.addEventListener("pointerup", () => { drag = false; });
  let held = false;                                                    // the viewer paused it: don't resume on scroll
  box.querySelector(".pp").onclick = () => { held = !v.paused; v.paused ? v.play().catch(() => {}) : v.pause(); };
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) v.pause(); else if (!held) v.play().catch(() => {}); }, { threshold: 0.5 }).observe(v);
  const tick = () => {
    const t = v.currentTime, i = chapterAt(t);
    segs.forEach((s, k) => { s.firstChild.style.width = Math.max(0, Math.min(1, (t - ch[k][0]) / (end(k) - ch[k][0]))) * 100 + "%"; });
    const r = segs[i].getBoundingClientRect(), tr = track.getBoundingClientRect();
    knob.style.left = r.left - tr.left + r.width * Math.min(1, (t - ch[i][0]) / (end(i) - ch[i][0])) + "px";
    box.querySelector(".time").textContent = `${fmt(t)} / ${fmt(v.duration || 0)}`;
    box.querySelector(".chap").textContent = ch[i][1];
    tlinks.forEach(a => a.classList.toggle("on", +a.dataset.k === ch[i][2]));
    box.querySelector(".pp").textContent = v.paused ? "\u25b6" : "\u275a\u275a";
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();

// ---- how it works (motion, insertion): the animation plays once and holds its last frame; "next" / "previous" jump to the
// next / previous step, "replay" starts it again
document.querySelectorAll(".steps").forEach(box => {
  const v = box.previousElementSibling, steps = box.dataset.steps.split(";").map(x => x.split("|")), ts = steps.map(x => +x[0]);
  box.innerHTML = `<a class="prev">&lsaquo; previous</a><span class="now"></span><a class="next">next &rsaquo;</a><a class="replay">replay</a>`;
  const at = () => { let i = 0; ts.forEach((t, k) => { if (v.currentTime >= t) i = k; }); return i; };
  const go = i => { v.currentTime = ts[Math.max(0, i)]; v.play().catch(() => {}); };
  box.querySelector(".prev").onclick = () => go(v.currentTime - ts[at()] > 1.5 ? at() : at() - 1);   // like a music player
  box.querySelector(".next").onclick = () => { if (at() < ts.length - 1) go(at() + 1); };
  box.querySelector(".replay").onclick = () => go(0);
  const tick = () => {
    const i = at(); box.querySelector(".now").textContent = `Step ${i + 1} of ${ts.length}: ${steps[i][1]}`;
    box.querySelector(".next").style.visibility = i < ts.length - 1 ? "" : "hidden";
    box.querySelector(".replay").style.display = v.ended ? "" : "none";
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
