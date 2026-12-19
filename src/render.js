// three.js view of the game. Reads Game state, never writes it.
import * as THREE from '../vendor/three/three.module.js';
import { KID } from './game.js';

const ICE = new THREE.Color(0x8fd8ff);
const WHITE = new THREE.Color(0xffffff);
const RED = new THREE.Color(0xff5a5a);
const OUTCOME_COLOR = { land: WHITE, orbit: ICE, escape: RED };
const TRAIL_N = 22;
const MAX_PUFF = 400;
const MAX_SPLATS = 70;
const FRAME = 15.5;           // world half-extent that must fit the smaller screen dimension

function discTexture(soft = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(soft ? 0.25 : 0.6, 'rgba(255,255,255,' + (soft ? 0.6 : 1) + ')');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lowpoly(geo, jitter, seed = 1) {
  // Deterministic radial jitter for a hand-made look; merged vertices move together.
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const rnd = (x, y, z) => {
    const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 1 + (rnd(+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)) - 0.5) * jitter;
    v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...opts });
}

/** A kid in a parka, built in a local frame: +y up (radial), +x forward. */
function buildKid(color) {
  const root = new THREE.Group();     // positioned on the moon
  const pose = new THREE.Group();     // squash / tumble
  const model = new THREE.Group();    // turned 3/4 towards the camera
  root.add(pose);
  pose.add(model);
  model.rotation.y = -0.55;

  const parka = mat(color);
  const dark = mat(new THREE.Color(color).multiplyScalar(0.55));
  const skin = mat(0xffd2b0);
  const fur = mat(0xfff6ea);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 0.95, 7), parka);
  body.position.y = 0.55;
  model.add(body);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.22, 7), dark);
  legs.position.y = 0.1;
  model.add(legs);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.33, 1), skin);
  head.position.y = KID.headY;
  model.add(head);
  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.1, 5, 9), fur);
  hood.position.set(0.02, KID.headY, 0);
  hood.rotation.y = Math.PI / 2;
  model.add(hood);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.42, 7), parka);
  hat.position.y = KID.headY + 0.32;
  model.add(hat);
  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), fur);
  pom.position.y = KID.headY + 0.56;
  model.add(pom);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1f3b });
  for (const z of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), eyeMat);
    eye.position.set(0.3, KID.headY + 0.04, z);
    model.add(eye);
  }
  const armGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.55, 5);
  armGeo.translate(0, -0.25, 0);
  const armF = new THREE.Mesh(armGeo, parka);
  armF.position.set(0.05, 0.92, 0.38);
  model.add(armF);
  const armB = new THREE.Mesh(armGeo, parka);
  armB.position.set(0.05, 0.92, -0.38);
  model.add(armB);
  const mitt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), dark);
  mitt.position.y = -0.55;
  armF.add(mitt);
  armB.add(mitt.clone());

  // KO stars.
  const stars = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starMat);
    s.userData.phase = (i / 3) * Math.PI * 2;
    stars.add(s);
  }
  stars.position.y = KID.headY + 0.55;
  stars.visible = false;
  pose.add(stars);

  root.userData = { pose, model, armF, armB, stars, body, head };
  return root;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.renderer = r;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1230);
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 2000);
    this.roll = Math.PI / 2;
    this.zoom = 0;            // 0 = whole moon, 1 = close on the player
    this.focus = new THREE.Vector3();

    this.dot = discTexture();
    this.soft = discTexture(true);

    this.buildLights();
    this.buildSky();
    this.buildPools();

    this.kidMeshes = new Map();
    this.ballMeshes = new Map();
    this.shake = 0;
    this.resize();
  }

  buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xbfe3ff, 0x3a2f5c, 1.1));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.set(-60, 45, 70);
    s.add(sun);
    // Rim light from behind so the moon's edge and the kids' outlines glow.
    const rim = new THREE.DirectionalLight(0x9fd4ff, 2.2);
    rim.position.set(30, -10, -80);
    s.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffc9e8, 0.9);
    rim2.position.set(-40, -50, -40);
    s.add(rim2);
  }

  buildSky() {
    const n = 1400;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(1 - u * u);
      const v = new THREE.Vector3(rr * Math.cos(a), rr * Math.sin(a), -Math.abs(u) - 0.25).normalize().multiplyScalar(600);
      pos.set([v.x, v.y, v.z], i * 3);
      const b = 0.35 + Math.random() * 0.65, warm = Math.random();
      col.set([b * (0.85 + 0.15 * warm), b * 0.92, b * (1.05 - 0.15 * warm)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({
      size: 2.4, sizeAttenuation: true, map: this.dot, vertexColors: true, transparent: true, depthWrite: false,
    }));
    this.scene.add(this.stars);

    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false }));
    sun.position.set(-260, 190, -500);
    sun.scale.set(70, 70, 1);
    this.scene.add(sun);
    const core = sun.clone();
    core.material = core.material.clone();
    core.material.color = new THREE.Color(0xffffff);
    core.scale.set(18, 18, 1);
    this.scene.add(core);
  }

  buildPools() {
    // Trajectory preview dots.
    const pn = 400;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pn * 3), 3));
    pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pn * 3), 3));
    pg.setDrawRange(0, 0);
    this.preview = new THREE.Points(pg, new THREE.PointsMaterial({
      size: 0.24, map: this.dot, vertexColors: true, transparent: true, depthWrite: false, depthTest: false,
    }));
    this.preview.renderOrder = 5;
    this.scene.add(this.preview);

    // Snow puffs.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PUFF * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_PUFF * 3), 3));
    this.puffs = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.45, map: this.soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.puffs.frustumCulled = false;
    this.puffData = [];
    for (let i = 0; i < MAX_PUFF; i++) this.puffData.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
    this.puffNext = 0;
    this.scene.add(this.puffs);

    this.splats = [];
    this.splatGeo = lowpoly(new THREE.IcosahedronGeometry(1, 1), 0.25, 3);
    this.splatMat = mat(0xffffff, { roughness: 1 });

    this.ballGeo = lowpoly(new THREE.IcosahedronGeometry(1, 1), 0.12, 7);
    this.ballMat = mat(0xffffff, { emissive: 0x6a8aa8, emissiveIntensity: 0.35, roughness: 0.6 });
  }

  setLevel(level) {
    if (this.moon) this.scene.remove(this.moon);
    const geo = lowpoly(new THREE.IcosahedronGeometry(level.R, 4), 0.012, 11);
    // Vertex colours: icy whites and blues in patches.
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(level.color), blue = new THREE.Color(0xa9c8ea), c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 3) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = Math.sin(x * 0.7) * Math.sin(y * 0.9 + 1.3) * Math.sin(z * 0.6 + 2.1);
      c.copy(base).lerp(blue, Math.max(0, n) * 0.9 + 0.06 * Math.sin(i));
      for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.moon = new THREE.Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.75 }));
    this.scene.add(this.moon);
    // A faint atmosphere-ish halo of glitter behind the rim.
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0x5d8fd6, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(level.R * 3.2, level.R * 3.2, 1);
    halo.position.z = -level.R * 1.2;
    this.moon.add(halo);
    this.level = level;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.w = w; this.h = h;
  }

  /** Screen-space (right, down) pixels -> world-space vector in the game plane. */
  screenToWorldDir(dx, dy) {
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll);  // screen up
    const rx = uy, ry = -ux;                                    // screen right
    return { x: dx * rx - dy * ux, y: dx * ry - dy * uy };
  }

  // ------------------------------------------------------------------ effects

  puff(x, y, n = 14, speed = 3, z = 0, color = 1) {
    for (let i = 0; i < n; i++) {
      const p = this.puffData[this.puffNext];
      this.puffNext = (this.puffNext + 1) % MAX_PUFF;
      const a = Math.random() * Math.PI * 2, b = Math.random() * 2 - 1, s = speed * (0.3 + Math.random() * 0.7);
      p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * s * Math.sqrt(1 - b * b);
      p.vy = Math.sin(a) * s * Math.sqrt(1 - b * b);
      p.vz = b * s;
      p.life = 0.5 + Math.random() * 0.5;
      p.max = p.life;
      p.c = color;
    }
  }

  splat(x, y, nx, ny, size = 1) {
    const m = new THREE.Mesh(this.splatGeo, this.splatMat);
    const s = 0.32 * size;
    m.position.set(x - nx * 0.05, y - ny * 0.05, (Math.random() - 0.5) * 0.3);
    m.rotation.z = Math.atan2(ny, nx);
    m.scale.set(s * 0.45, s * 1.3, s * 1.2);
    m.userData.t = 0;
    this.scene.add(m);
    this.splats.push(m);
    if (this.splats.length > MAX_SPLATS) {
      const old = this.splats.shift();
      this.scene.remove(old);
    }
    // Puff outward-biased along the surface normal.
    this.puff(x + nx * 0.2, y + ny * 0.2, 12, 2.6);
  }

  showRing(path) {
    this.clearRing();
    if (path.length < 8) return;
    const pts = [];
    for (let i = 0; i < path.length; i += 2) pts.push(new THREE.Vector3(path[i], path[i + 1], 0));
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, Math.min(600, pts.length * 2), 0.07, 6, false);
    const glowGeo = new THREE.TubeGeometry(curve, Math.min(600, pts.length * 2), 0.28, 6, false);
    const m1 = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const m2 = new THREE.MeshBasicMaterial({ color: 0x3c9cff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ring = new THREE.Group();
    this.ring.add(new THREE.Mesh(geo, m1), new THREE.Mesh(glowGeo, m2));
    this.ring.userData.t = 0;
    this.ring.userData.n = geo.index.count;
    this.scene.add(this.ring);
  }

  clearRing() {
    if (!this.ring) return;
    this.scene.remove(this.ring);
    this.ring.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.ring = null;
  }

  setPreview(points, outcome, fadeTail = true) {
    const g = this.preview.geometry;
    const pos = g.attributes.position, col = g.attributes.color;
    const n = Math.min(points.length / 2, pos.count);
    const c = OUTCOME_COLOR[outcome] || WHITE;
    for (let i = 0; i < n; i++) {
      pos.setXYZ(i, points[i * 2], points[i * 2 + 1], 0.3);
      const f = fadeTail ? Math.max(0.15, 1 - i / n) : 1;
      col.setXYZ(i, c.r * f, c.g * f, c.b * f);
    }
    pos.needsUpdate = col.needsUpdate = true;
    g.setDrawRange(0, n);
  }

  hidePreview() { this.preview.geometry.setDrawRange(0, 0); }

  // ------------------------------------------------------------------ per-frame

  syncKids(game, dt, t) {
    for (const k of game.kids) {
      let m = this.kidMeshes.get(k.id);
      if (!m) {
        m = buildKid(k.color);
        this.kidMeshes.set(k.id, m);
        this.scene.add(m);
      }
      const { pose, model, armF, armB, stars } = m.userData;
      const a = game.kidAngle(k);
      const r = game.R + k.alt;
      m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      m.rotation.z = a - Math.PI / 2;
      // Local +x is clockwise (decreasing theta); facing +1 means increasing theta.
      model.scale.x = 1;
      model.rotation.y = k.facing > 0 ? Math.PI + 0.55 : -0.55;
      // Squash, duck, jump stretch.
      const duck = k.duck ? 0.55 : 1;
      const stretch = k.alt > 0 ? 1 + Math.min(0.15, Math.abs(k.vAlt) * 0.012) : 1;
      const sy = duck * stretch;
      pose.scale.lerp(new THREE.Vector3(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)), 1 - Math.exp(-dt * 25));
      // Walk wobble.
      const walking = Math.abs(k.vTheta) > 0.05 && k.alt <= 0 && !k.ko;
      const wob = walking ? Math.sin(t * 16) * 0.08 : 0;
      model.rotation.z = wob * 0.5;
      // Arms: wind-up while dragging, swing on throw.
      const swing = k.throwAnim;
      armF.rotation.z = (m.userData.aim || 0) * 2.2 - swing * 2.6 + (walking ? Math.sin(t * 16) * 0.5 : 0);
      armB.rotation.z = walking ? -Math.sin(t * 16) * 0.5 : 0.1;
      // KO: tumble and lie down, stars circle.
      if (k.ko) {
        // Positive z-rotation tips +y towards -x, i.e. towards increasing theta.
        pose.rotation.z += (k.koDir * 1.35 - pose.rotation.z) * (1 - Math.exp(-dt * 10));
        stars.visible = true;
        stars.children.forEach((s) => {
          const ph = s.userData.phase + t * 5;
          s.position.set(Math.cos(ph) * 0.4, Math.sin(ph * 2) * 0.05, Math.sin(ph) * 0.4);
          s.rotation.y = t * 6;
        });
      } else {
        pose.rotation.z *= Math.exp(-dt * 12);
        stars.visible = false;
      }
    }
  }

  syncBalls(game) {
    const alive = new Set();
    for (const b of game.balls) {
      alive.add(b.id);
      let m = this.ballMeshes.get(b.id);
      if (!m) {
        const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
        const tg = new THREE.BufferGeometry();
        const tp = new Float32Array(TRAIL_N * 3), tc = new Float32Array(TRAIL_N * 3);
        for (let i = 0; i < TRAIL_N; i++) tp.set([b.x, b.y, 0], i * 3);
        tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
        tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
        const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        trail.frustumCulled = false;
        m = { mesh, trail, tick: 0 };
        this.ballMeshes.set(b.id, m);
        this.scene.add(mesh, trail);
      }
      m.mesh.position.set(b.x, b.y, 0);
      m.mesh.scale.setScalar(b.r);
      m.mesh.rotation.z += 0.2;
      // Trail: shift and write the head.
      const tp = m.trail.geometry.attributes.position, tc = m.trail.geometry.attributes.color;
      tp.array.copyWithin(3, 0, (TRAIL_N - 1) * 3);
      tp.setXYZ(0, b.x, b.y, 0);
      const orbiting = b.outcome === 'orbit';
      const c = orbiting ? ICE : WHITE;
      const tint = b.owner.isPlayer ? 0.55 : 0.4;
      for (let i = 0; i < TRAIL_N; i++) {
        const f = (1 - i / TRAIL_N) ** 1.6 * tint * Math.min(1, b.r / 0.22);
        tc.setXYZ(i, c.r * f, c.g * f, c.b * f);
      }
      tp.needsUpdate = tc.needsUpdate = true;
    }
    for (const [id, m] of this.ballMeshes) {
      if (alive.has(id)) continue;
      this.scene.remove(m.mesh, m.trail);
      m.trail.geometry.dispose();
      m.trail.material.dispose();
      this.ballMeshes.delete(id);
    }
  }

  syncPuffs(dt) {
    const pos = this.puffs.geometry.attributes.position, col = this.puffs.geometry.attributes.color;
    for (let i = 0; i < MAX_PUFF; i++) {
      const p = this.puffData[i];
      if (p.life <= 0) { col.setXYZ(i, 0, 0, 0); continue; }
      p.life -= dt;
      const drag = Math.exp(-dt * 3);
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      pos.setXYZ(i, p.x, p.y, p.z);
      const f = Math.max(0, p.life / p.max) * 0.9;
      col.setXYZ(i, f * p.c, f * p.c, f);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  updateCamera(game, dt) {
    const p = game.player;
    const target = game.kidAngle(p);
    let d = target - this.roll;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.roll += d * (1 - Math.exp(-dt * 3.5));
    const zoomTarget = game.state === 'intro' && game.intro.slowmo ? 1 : game.state === 'joke' && game.stateT > 1.6 ? 1 : 0;
    this.zoom += (zoomTarget - this.zoom) * (1 - Math.exp(-dt * (zoomTarget ? 3 : 1.5)));

    // Fit FRAME units into the smaller dimension.
    const vfov = (this.camera.fov * Math.PI) / 180;
    const fitH = FRAME / Math.tan(vfov / 2);
    const fitW = FRAME / (Math.tan(vfov / 2) * this.camera.aspect);
    const far = Math.max(fitH, fitW);
    const head = game.headPos(p);
    // Keep the moon a bit low on screen so there is sky above the player for arcs.
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll);
    const baseFocus = new THREE.Vector3(ux * 1.5, uy * 1.5, 0);
    const closeFocus = new THREE.Vector3(head.x, head.y, 0);
    this.focus.copy(baseFocus).lerp(closeFocus, this.zoom);
    const dist = far + (far * 0.3 - far) * this.zoom;
    this.shake *= Math.exp(-dt * 8);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    this.camera.position.set(this.focus.x + sx, this.focus.y + sy, dist);
    this.camera.up.set(ux, uy, 0);
    this.camera.lookAt(this.focus.x + sx, this.focus.y + sy, 0);
  }

  frame(game, dt, t) {
    this.updateCamera(game, dt);
    this.syncKids(game, dt, t);
    this.syncBalls(game);
    this.syncPuffs(dt);
    if (this.ring) {
      const u = (this.ring.userData.t += dt);
      const grow = Math.min(1, u / 0.9);
      this.ring.children[0].geometry.setDrawRange(0, Math.floor(this.ring.userData.n * grow / 3) * 3);
      this.ring.children[1].geometry.setDrawRange(0, Math.floor(this.ring.userData.n * grow / 3) * 3);
      const pulse = 0.75 + 0.25 * Math.sin(u * 6);
      this.ring.children[0].material.opacity = pulse * Math.min(1, Math.max(0, 4.5 - u));
      this.ring.children[1].material.opacity = 0.35 * pulse * Math.min(1, Math.max(0, 4.5 - u));
      if (u > 4.5) this.clearRing();
    }
    this.stars.rotation.z += dt * 0.004;
    this.renderer.render(this.scene, this.camera);
  }

  /** Project a world point to CSS pixels. */
  project(x, y) {
    const v = new THREE.Vector3(x, y, 0).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h };
  }
}
