// StrokeViewer: the lifted scene (points), each object's 3D stroke, the camera path and its moving frustum,
// all following a video's playhead. Scene files: assets/<task>/<id>/scene.json + scene.bin.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

async function loadScene(dir) {
  const [meta, buf] = await Promise.all([fetch(dir + "scene.json").then(r => r.json()), fetch(dir + "scene.bin").then(r => r.arrayBuffer())]);
  const n = meta.n, q16 = new Int16Array(buf, 0, 3 * n), rgb = new Uint8Array(buf, 6 * n, 3 * n);
  const pos = new Float32Array(3 * n), col = new Float32Array(3 * n);
  for (let i = 0; i < 3 * n; i++) { pos[i] = q16[i] * meta.q; col[i] = rgb[i] / 255; }
  meta.pos = pos; meta.col = col; return meta;
}
const cache = {};
export function scene(dir) { return cache[dir] || (cache[dir] = loadScene(dir)); }

const SWAY = 0.35, DEMO = 2600;                             // sway amplitude (rad), hint-drag length (ms)
function at(arr, u) { return arr[Math.min(arr.length - 1, Math.max(0, Math.round(u * (arr.length - 1))))]; }
function progress(video) { return video && video.duration ? Math.min(1, video.currentTime / video.duration) : 0; }

export class StrokeViewer {
  constructor(el) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0xffffff, 1);
    el.appendChild(this.renderer.domElement);
    this.cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.01, 2000);
    this.controls = new OrbitControls(this.cam, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12;
    this.touched = false; this.t0 = null;
    this.controls.addEventListener("start", () => { this.touched = true; this.hand.style.opacity = 0; });
    // "you can drag this" hint: a cursor that drags left-right while the view swivels with it, the first time the viewer is on screen
    this.hand = document.createElement("div"); this.hand.className = "hand";
    this.hand.innerHTML = '<svg viewBox="0 0 24 26" width="26" height="28"><path d="M4 2 L4 20 L8.6 15.8 L11.8 23 L14.8 21.7 L11.6 14.6 L17.8 14.6 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    el.appendChild(this.hand);
    this.group = null; this.video = null;
    new ResizeObserver(() => this.resize()).observe(el);
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    requestAnimationFrame(loop);
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  async show(dir, video, opts = {}) {
    const token = (this.token = {});
    const m = await scene(dir); if (token !== this.token) return;
    if (this.group) { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.s3.remove(this.group); }
    if (!this.s3) this.s3 = new THREE.Scene();
    const g = (this.group = new THREE.Group()); this.s3.add(g); this.video = video;
    // framing: aim at the strokes (or the scene's median point), scale everything by the distance to them
    const P = m.pos, n = m.n, idx = [];
    for (let i = 0; i < n; i += 7) idx.push(i);
    const med = k => { const a = idx.map(i => P[3 * i + k]).sort((x, y) => x - y); return a[a.length >> 1]; };
    const tr = m.world.tracks.flat();
    const c = tr.length ? new THREE.Vector3(...tr.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map(v => v / tr.length))
                        : new THREE.Vector3(med(0), med(1), med(2));
    const q0 = m.world.cams[0], cam0 = new THREE.Vector3(q0[0], q0[1], q0[2]);
    const R = Math.max(c.distanceTo(cam0), 0.5);
    this.R = R;
    // points
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(m.pos, 3)); pg.setAttribute("color", new THREE.BufferAttribute(m.col, 3));
    g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: R * 0.009, vertexColors: true, sizeAttenuation: true })));
    // strokes: faded full path + solid part up to the playhead + arrowhead + moving marker
    this.strokes = m.world.tracks.map((t, k) => {
      const color = new THREE.Color(m.colors[k] || "#ff8a00");
      const pts = t.map(p => new THREE.Vector3(...p));
      const moved = pts[0].distanceTo(pts[pts.length - 1]) + pts.reduce((a, p, i) => a + (i ? p.distanceTo(pts[i - 1]) : 0), 0) > R * 0.03;
      // tube through the path with repeated points dropped (an object that waits repeats its position; zero-length
      // segments give the tube NaN frames and it silently disappears)
      const cp = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 1e-4 * R).filter((_, i, a) => i % 2 === 0 || i === a.length - 1);
      const curve = new THREE.CatmullRomCurve3(cp.length > 1 ? cp : [pts[0], pts[0].clone().addScalar(1e-3)]);
      const cum = pts.map((p, i) => i ? p.distanceTo(pts[i - 1]) : 0); for (let i = 1; i < cum.length; i++) cum[i] += cum[i - 1];
      const frac = cum.map(v => v / (cum[cum.length - 1] || 1));   // arc-length progress per frame (the tube is arc-length parameterised)
      const segs = Math.max(8, pts.length), rad = 8, r = R * 0.006;
      const tube = new THREE.TubeGeometry(curve, segs, r, rad, false);
      const ghost = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false }));   // faded full path, seen through the points (a head stroke sits inside the head)
      const solid = new THREE.Mesh(tube.clone(), new THREE.MeshBasicMaterial({ color }));
      const head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 7, 16), new THREE.MeshBasicMaterial({ color }));
      const end = curve.getPointAt(1), dir = curve.getTangentAt(1);
      head.position.copy(end); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      const marker = new THREE.Mesh(new THREE.SphereGeometry(r * 3.2, 20, 14), new THREE.MeshBasicMaterial({ color }));
      const ring = new THREE.Mesh(new THREE.SphereGeometry(r * 4.2, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }));
      marker.add(ring);
      if (moved) g.add(ghost, solid, head);
      g.add(marker);
      return { pts, frac, solid, segs, rad, marker, moved };
    });
    // insertion: the reference picture riding its path, at its real height
    this.sprite = null;
    if (opts.ref) {
      const tex = new THREE.TextureLoader().load(opts.ref, t => { t.colorSpace = THREE.SRGBColorSpace; const a = t.image.width / t.image.height; this.sprite.scale.set(m.height * a, m.height, 1); });
      this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true })); this.sprite.center.set(0.5, 0.5);
      this.sprite.scale.set(m.height, m.height, 1); g.add(this.sprite);
    }
    // camera path + frustum at the playhead
    const cams = m.world.cams;
    const cp = new THREE.BufferGeometry().setFromPoints(cams.map(q => new THREE.Vector3(q[0], q[1], q[2])));
    g.add(new THREE.Line(cp, new THREE.LineBasicMaterial({ color: 0x8a8a8a })));
    const K = m.cv.K, s = R * 0.07, hw = s * 416 / K[0][0], hh = s * 240 / K[1][1];
    const corners = [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].map(([x, y]) => new THREE.Vector3(x, y, -s));
    const fv = []; corners.forEach((p, i) => { fv.push(new THREE.Vector3(), p, p, corners[(i + 1) % 4]); });
    this.frustum = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(fv), new THREE.LineBasicMaterial({ color: 0x222222 }));
    this.frustum.matrixAutoUpdate = false; g.add(this.frustum);
    const first = this.frustum.clone(); first.material = new THREE.LineBasicMaterial({ color: 0xb0b0b0 }); first.matrix = this.camMatrix(cams[0]); g.add(first);
    this.cams = cams;
    // view: from behind, above and to the right of the input camera; then pulled back (or in) until the strokes, the camera
    // path and both frustums fit in the frame at every angle of the sway
    const right = new THREE.Vector3(q0[3], q0[6], q0[9]).normalize();
    const vdir = c.clone().lerp(cam0, 0.8).addScaledVector(right, 0.16 * R).add(new THREE.Vector3(0, 0.26 * R, 0)).sub(c).normalize();
    const key = [];
    m.world.tracks.forEach(t => t.forEach((p, i) => { if (i % 4 === 0 || i === t.length - 1) key.push(new THREE.Vector3(...p)); }));
    if (opts.ref) m.world.tracks[0].forEach((p, i) => { if (i % 8 === 0) key.push(new THREE.Vector3(p[0], p[1] + m.height / 2, p[2]), new THREE.Vector3(p[0], p[1] - m.height / 2, p[2])); });
    [cams[0], cams[cams.length - 1]].forEach(q => { const T = this.camMatrix(q); fv.forEach(v => key.push(v.clone().applyMatrix4(T))); });
    cams.forEach((q, i) => { if (i % 8 === 0) key.push(new THREE.Vector3(q[0], q[1], q[2])); });
    const box = new THREE.Box3().setFromPoints(key), ctr = box.getCenter(new THREE.Vector3());
    const tc = new THREE.PerspectiveCamera(this.cam.fov, 832 / 480, R * 0.01, R * 50);
    const fits = d => [-SWAY, 0, SWAY].every(a => {
      tc.position.copy(ctr).add(vdir.clone().multiplyScalar(d).applyAxisAngle(new THREE.Vector3(0, 1, 0), a)); tc.lookAt(ctr); tc.updateMatrixWorld();
      return key.every(p => { const v = p.clone().applyMatrix4(tc.matrixWorldInverse); if (-v.z < tc.near) return false;
        v.applyMatrix4(tc.projectionMatrix); return Math.abs(v.x) < 0.86 && Math.abs(v.y) < 0.84; });
    });
    let lo = 0.05 * R, hi = 0.05 * R; while (!fits(hi) && hi < 100 * R) hi *= 1.5;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; fits(mid) ? (hi = mid) : (lo = mid); }
    this.target = ctr; this.base = vdir.multiplyScalar(hi);
    this.touched = false; this.controls.target.copy(ctr); this.cam.position.copy(ctr).add(this.base);
    this.cam.near = R * 0.01; this.cam.far = R * 50; this.cam.updateProjectionMatrix(); this.resize();
  }
  camMatrix(q) {
    const M = new THREE.Matrix4();
    M.set(q[3], q[4], q[5], q[0], q[6], q[7], q[8], q[1], q[9], q[10], q[11], q[2], 0, 0, 0, 1);
    return M;
  }
  frame() {
    if (!this.group) return;
    const u = progress(this.video);
    this.strokes.forEach(st => {
      const p = at(st.pts, u); st.marker.position.copy(p);
      st.solid.geometry.setDrawRange(0, Math.round(at(st.frac, u) * st.segs) * st.rad * 6);
    });
    if (this.sprite && this.strokes[0]) this.sprite.position.copy(this.strokes[0].marker.position);
    this.frustum.matrix = this.camMatrix(at(this.cams, u));
    if (!this.touched) {                                     // hint drag, then a slow sway until the visitor takes over
      const now = performance.now(), r = this.el.getBoundingClientRect();
      if (this.t0 === null && r.width && r.top < innerHeight * 0.8 && r.bottom > innerHeight * 0.2) this.t0 = now;
      let a = 0;
      if (this.t0 !== null) {
        const t = now - this.t0;
        if (t < DEMO) {                                    // one left-right drag; the cursor moves the way a real drag would
          a = SWAY * Math.sin(2 * Math.PI * t / DEMO);
          this.hand.style.opacity = Math.min(1, t / 250, (DEMO - t) / 300);
          this.hand.style.transform = `translate(${-a / SWAY * 46}px, 0)`;
        } else { a = SWAY * 0.9 * Math.sin((t - DEMO) / 4200); this.hand.style.opacity = 0; }
      }
      this.cam.position.copy(this.target).add(this.base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a));
    }
    this.controls.update();
    this.renderer.render(this.s3, this.cam);
  }
}
