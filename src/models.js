// Low-poly models built in code: kids, surface props, the background planet.
// Every model is built in a local frame with +y up (away from the moon) and +x forward.
import * as THREE from '../vendor/three/three.module.js';
import { KID } from './game.js';

/**
 * Adds a view-dependent rim (fresnel) glow to a standard material, so shapes read
 * against both the dark sky and the white snow.
 */
export function addRim(material, color, strength = 0.6, power = 2.5) {
  // (A function, not an arrow: three calls it on the material it compiles, `this`, which
  // for mergeInto's clones is the clone, and the hit flash sets that one's rimStrength.)
  material.onBeforeCompile = function (shader) {
    shader.uniforms.rimColor = { value: new THREE.Color(color) };
    shader.uniforms.rimStrength = { value: this?.userData?.rimNow ?? strength };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${power.toFixed(2)});
        totalEmissiveRadiance += rimColor * rimF * rimStrength;`);
    (this || material).userData.shader = shader;
  };
  material.customProgramCacheKey = () => `rim-${color}-${strength}-${power}`;
  material.userData.rimBase = strength;     // (the hit flash pulses it: render.js flashLook)
  return material;
}

export function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...opts });
}

/** Materials that can share one draw call once colours live in the vertices. */
function matKey(m) {
  return [m.type, m.flatShading, m.transparent, m.opacity, m.side, m.roughness, m.metalness, m.map?.uuid ?? '',
    m.customProgramCacheKey?.() ?? ''].join('|');
}

/**
 * Draw-call diet: merges static meshes into one vertex-coloured mesh per kind of
 * material, added to `parent` (geometry in parent space). The originals are removed.
 * Only for meshes that never move relative to `parent`. Returns the new meshes.
 */
export function mergeInto(parent, meshes) {
  parent.updateMatrixWorld(true);
  const inv = parent.matrixWorld.clone().invert();
  const groups = new Map();
  for (const m of meshes) {
    const key = matKey(m.material);
    if (!groups.has(key)) groups.set(key, { base: m.material, parts: [] });
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = m.material.color;
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    groups.get(key).parts.push(g);
    m.parent?.remove(m);
  }
  const out = [];
  for (const { base, parts } of groups.values()) {
    const count = parts.reduce((a, g) => a + g.attributes.position.count, 0);
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
    let o = 0;
    for (const g of parts) {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      col.set(g.attributes.color.array, o * 3);
      o += g.attributes.position.count;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const material = base.clone();
    material.color.set(0xffffff);
    material.vertexColors = true;
    material.onBeforeCompile = base.onBeforeCompile;
    material.customProgramCacheKey = base.customProgramCacheKey;
    const merged = new THREE.Mesh(geo, material);
    parent.add(merged);
    out.push(merged);
  }
  return out;
}

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}

// ------------------------------------------------------------------ kid

export const KID_STYLES = {
  player: { parka: 0xe5383b, accent: 0xffc93c, pants: 0x3a3f6b, boots: 0x5a3a2a },
  bot: { parka: 0x2a9df4, accent: 0x7ee0a1, pants: 0x3b3355, boots: 0x4a3a35 },
};

/**
 * A kid in a parka with a bobble hat, scarf, mittens and boots, about 3.2 units tall.
 * Rig: root (on the moon) > pose (squash / tumble, pivot at the feet) > lean > mirror
 * (scale.x = ±1 for facing) > model (turned 3/4 to the camera) > parts.
 */
export function buildKid(style) {
  const root = new THREE.Group();
  const pose = new THREE.Group();
  const lean = new THREE.Group();
  const mirror = new THREE.Group();
  const model = new THREE.Group();
  root.add(pose);
  pose.add(lean);
  lean.add(mirror);
  mirror.add(model);
  model.rotation.y = -0.6;

  const mats = [];
  const M = (c, o) => { const m = addRim(mat(c, o), 0xbfe4ff, 0.45, 2.2); mats.push(m); return m; };
  const parka = M(style.parka);
  const parkaDark = M(new THREE.Color(style.parka).multiplyScalar(0.7));
  const accent = M(style.accent);
  const white = M(0xfbf7f0);
  const skin = M(0xffd3b4, { flatShading: false, roughness: 0.7 });
  const pants = M(style.pants);
  const boots = M(style.boots);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1f3b });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff9a9a, transparent: true, opacity: 0.75 });

  // Legs and boots (pivot at the hip).
  const hips = [];
  for (const z of [-0.25, 0.25]) {
    const hip = new THREE.Group();
    hip.position.set(0, 0.62, z);
    const leg = mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.42, 6), pants, 0, -0.2, 0);
    const boot = mesh(new THREE.IcosahedronGeometry(0.24, 1), boots, 0.07, -0.47, 0);
    boot.scale.set(1.35, 0.75, 1);
    hip.add(leg, boot);
    model.add(hip);
    hips.push(hip);
  }

  // Parka: a flared body with a fur hem and a zip line.
  // A tapered parka: wide flared hem, narrow shoulders, so it reads as a coat, not a barrel.
  const profile = [[0, 0.42], [0.78, 0.44], [0.8, 0.53], [0.7, 0.78], [0.6, 1.08], [0.52, 1.34], [0.44, 1.52], [0.24, 1.64], [0, 1.66]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const body = mesh(new THREE.LatheGeometry(profile, 10), parka);
  const hem = mesh(new THREE.TorusGeometry(0.77, 0.11, 5, 12), white, 0, 0.48, 0);
  hem.rotation.x = Math.PI / 2;
  const zip = mesh(new THREE.BoxGeometry(0.06, 0.82, 0.06), parkaDark, 0.64, 1.02, 0);
  zip.rotation.z = 0.32;
  model.add(body, hem, zip);

  // Scarf: a ring with a tail flapping behind.
  const scarf = mesh(new THREE.TorusGeometry(0.44, 0.16, 6, 12), accent, 0, 1.58, 0);
  scarf.rotation.x = Math.PI / 2;
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.4, 1.55, 0.15);
  const tail = mesh(new THREE.BoxGeometry(0.16, 0.62, 0.26), accent, 0, -0.3, 0);
  tailPivot.add(tail);
  model.add(scarf, tailPivot);

  // Head with a face that reads at small size: two big eyes and cheeks. Both eyes hang
  // from one pivot at eye height, so blinking (scale.y) squashes them in place.
  const head = mesh(new THREE.IcosahedronGeometry(0.68, 2), skin, 0, KID.headY, 0);
  model.add(head);
  const eyePivot = new THREE.Group();
  eyePivot.position.set(0.6, KID.headY + 0.1, 0);
  eyePivot.scale.y = 1.35;
  model.add(eyePivot);
  const eyeParts = [], cheeks = [];
  for (const z of [-0.24, 0.24]) {
    const eye = mesh(new THREE.SphereGeometry(0.085, 8, 6), eyeMat, 0, 0, z);
    eye.scale.set(0.6, 1, 1);
    eyePivot.add(eye);
    eyeParts.push(eye);
    const cheek = mesh(new THREE.CircleGeometry(0.1, 8), cheekMat, 0.54, KID.headY - 0.12, z * 1.55);
    cheek.lookAt(new THREE.Vector3(3, KID.headY - 0.12, z * 6));
    model.add(cheek);
    cheeks.push(cheek);
  }
  const eyes = [eyePivot];

  // Bobble hat.
  const hat = mesh(new THREE.SphereGeometry(0.72, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), accent, 0, KID.headY + 0.12, 0);
  const brim = mesh(new THREE.TorusGeometry(0.66, 0.14, 6, 14), white, 0, KID.headY + 0.16, 0);
  brim.rotation.x = Math.PI / 2;
  brim.scale.set(1.02, 1.02, 1);
  const bobble = mesh(new THREE.IcosahedronGeometry(0.22, 1), white, 0, KID.headY + 0.92, 0);
  model.add(hat, brim, bobble);

  // Arms (pivot at the shoulder). +z is the camera side: that's the throwing arm.
  const arms = [];
  for (const z of [0.62, -0.62]) {
    const sh = new THREE.Group();
    sh.position.set(0.02, 1.42, z);
    const sleeve = mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.62, 6), parka, 0, -0.3, 0);
    const cuff = mesh(new THREE.TorusGeometry(0.15, 0.06, 4, 8), white, 0, -0.6, 0);
    cuff.rotation.x = Math.PI / 2;
    const mitt = mesh(new THREE.IcosahedronGeometry(0.18, 1), accent, 0.02, -0.74, 0);
    sh.add(sleeve, cuff, mitt);
    model.add(sh);
    arms.push(sh);
  }

  // A snowball held in the throwing mitt while winding up.
  const held = mesh(new THREE.IcosahedronGeometry(0.26, 1), white, 0.05, -0.88, 0);
  held.visible = false;
  arms[0].add(held);

  // KO stars orbiting the head.
  const stars = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  for (let i = 0; i < 4; i++) {
    const s = mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
    s.scale.set(1, 1, 0.4);
    s.userData.phase = (i / 4) * Math.PI * 2;
    stars.add(s);
  }
  stars.position.y = KID.headY + 1.05;
  stars.visible = false;
  pose.add(stars);

  // Fewer draw calls: everything rigid on the same pivot becomes one vertex-coloured mesh
  // (28 meshes per kid down to about 10). Animated pivots stay separate.
  const merged = [
    ...mergeInto(model, [body, hem, zip, scarf, hat, brim, bobble]),
    ...mergeInto(model, cheeks),
    ...mergeInto(eyePivot, eyeParts),
    ...arms.flatMap((sh) => mergeInto(sh, sh.children.filter((c) => c.isMesh && c !== held))),
    ...hips.flatMap((hip) => mergeInto(hip, hip.children.filter((c) => c.isMesh))),
  ];
  // The hit flash (render.js flashLook) tints the clothes, the merged materials now plus the
  // tail, and lights the outline (the rim) of everything, the head too. #64: the skin is
  // never tinted, so the face stays a face (it used to wash the kid to a white blob).
  const flashMats = [...new Set([...merged.map((m) => m.material).filter((m) => m.emissive && m !== skin), accent])];
  const rimMats = [...flashMats, skin];

  root.userData = {
    pose, lean, mirror, model, hips, arms, armF: arms[0], armB: arms[1], tailPivot, head, eyes,
    held, stars, mats: flashMats, rimMats, skin, flash: 0, walkPhase: 0, blinkT: 2,
  };
  return root;
}

// ------------------------------------------------------------------ props

/** The snowman's base ball's radius, its widest (render.js stands it back by it, #64). */
export const SNOWMAN_R = 1.0;

export function buildSnowman() {
  const g = new THREE.Group();
  const snow = addRim(mat(0xf4f8ff, { roughness: 0.95 }), 0x9fd4ff, 0.5);
  // (The three snowballs are its body: userData.body, what render.js keeps behind the kids.)
  for (const [r, y] of [[SNOWMAN_R, 0.75], [0.72, 2.0], [0.52, 2.95]]) g.add(mesh(new THREE.IcosahedronGeometry(r, 2), snow, 0, y, 0)).children.at(-1).userData.body = true;
  const coal = new THREE.MeshBasicMaterial({ color: 0x22232e });
  for (const z of [-0.18, 0.18]) g.add(mesh(new THREE.SphereGeometry(0.07, 6, 4), coal, 0.45, 3.05, z));
  for (const y of [1.7, 2.05, 2.4]) g.add(mesh(new THREE.SphereGeometry(0.08, 6, 4), coal, 0.7, y, 0.15));
  const nose = mesh(new THREE.ConeGeometry(0.09, 0.5, 6), mat(0xff8c2a), 0.7, 2.95, 0.05);
  nose.rotation.z = -Math.PI / 2;
  g.add(nose);
  const stick = mat(0x6b4a33);
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 4), stick, 0, 2.2, s * 0.9);
    arm.rotation.x = s * 1.0;
    g.add(arm);
  }
  const hat = mat(0x2b2d42);
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 10), hat, 0, 3.38, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 10), hat, 0, 3.65, 0));
  g.rotation.y = -0.5;
  return g;
}

export function buildPine(h = 4.2) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.7, 5), mat(0x6b4a33), 0, 0.3, 0));
  const green = addRim(mat(0x2f7d5b), 0x9fd4ff, 0.35);
  const snow = mat(0xf6faff);
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const r = 1.25 - i * 0.32, y = 0.7 + i * (h - 1) / tiers, hh = 1.6 - i * 0.2;
    g.add(mesh(new THREE.ConeGeometry(r, hh, 7), green, 0, y + hh / 2, 0));
    const cap = mesh(new THREE.ConeGeometry(r * 0.62, hh * 0.38, 7), snow, 0, y + hh * 0.82, 0);
    g.add(cap);
  }
  return g;
}

export function buildFlag(color = 0xffc93c) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 5), mat(0xd9dde8, { metalness: 0.3, roughness: 0.4 }), 0, 2, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(0.12, 0), mat(0xffe066), 0, 4.05, 0));
  const shape = new THREE.BufferGeometry();
  // A flag strip with a few columns so it can wave.
  const cols = 6, pos = [], idx = [];
  for (let i = 0; i <= cols; i++) {
    const x = (i / cols) * 1.6;
    pos.push(x, 0, 0, x, 1.0, 0);
    if (i < cols) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shape.setIndex(idx);
  shape.computeVertexNormals();
  const cloth = mesh(shape, mat(color, { side: THREE.DoubleSide, flatShading: false }), 0.06, 2.85, 0);
  g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

export function buildIgloo() {
  const g = new THREE.Group();
  const ice = addRim(mat(0xe8f3ff, { roughness: 0.6 }), 0x9fd4ff, 0.5);
  const dome = mesh(new THREE.SphereGeometry(1.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), ice, 0, -0.1, 0);
  g.add(dome);
  // Block lines.
  const line = mat(0xb8cde6);
  for (const y of [0.45, 0.95, 1.35]) {
    const r = Math.sqrt(Math.max(0, 1.7 * 1.7 - (y + 0.1) ** 2)) + 0.01;
    const ring = mesh(new THREE.TorusGeometry(r, 0.035, 3, 24), line, 0, y, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  const tunnel = mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 10, 1, false, 0, Math.PI), ice, 1.5, 0, 0);
  tunnel.rotation.z = Math.PI / 2;
  tunnel.rotation.y = Math.PI / 2;
  g.add(tunnel);
  const door = mesh(new THREE.CircleGeometry(0.55, 10, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1c2550 }), 2.11, 0, 0);
  door.rotation.y = Math.PI / 2;
  g.add(door);
  g.rotation.y = -0.6;
  return g;
}

/**
 * Newton's cannon (his 1728 diagram): an iron barrel on a wooden carriage, aimed level
 * along +x, about 2 units tall. For the summit of Newton's Mountain.
 */
export function buildCannon() {
  const g = new THREE.Group();
  const iron = addRim(mat(0x3b3f52, { roughness: 0.5, metalness: 0.3 }), 0xffc08a, 0.6);
  const wood = mat(0x8a5a3a);
  const dark = mat(0x4a2f20);
  // Carriage: a sloped block under the barrel's back half.
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.55, 0.7), wood, -0.2, 0.75, 0));
  // Barrel: tapered, with a muzzle ring and a round breech.
  const barrel = mesh(new THREE.CylinderGeometry(0.26, 0.36, 2.4, 10), iron, 0.35, 1.2, 0);
  barrel.rotation.z = -Math.PI / 2;
  g.add(barrel);
  const muzzle = mesh(new THREE.TorusGeometry(0.29, 0.08, 6, 12), iron, 1.55, 1.2, 0);
  muzzle.rotation.y = Math.PI / 2;
  g.add(muzzle);
  g.add(mesh(new THREE.IcosahedronGeometry(0.38, 1), iron, -0.85, 1.2, 0));
  // Two spoked-looking wheels (a rim and a hub) either side.
  for (const z of [-0.45, 0.45]) {
    const wheel = mesh(new THREE.TorusGeometry(0.48, 0.1, 6, 14), dark, -0.1, 0.5, z);
    g.add(wheel);
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 8), dark, -0.1, 0.5, z).rotateX(Math.PI / 2));
  }
  g.rotation.y = -0.35;
  return g;
}

/** #97: a wooden sled with red runners curled up at the front (+x), about 0.9 tall. */
export function buildSled() {
  const g = new THREE.Group();
  const wood = mat(0xb07a4c), red = addRim(mat(0xd8413a, { roughness: 0.5 }), 0xffc9a0, 0.4);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.42, 0.08, 1.1), wood, -0.8 + i * 0.5, 0.55, 0));
  for (const z of [-0.42, 0.42]) {
    g.add(mesh(new THREE.BoxGeometry(2.2, 0.09, 0.09), red, 0, 0.12, z));
    // The curl: a half torus standing up at the front.
    const curl = mesh(new THREE.TorusGeometry(0.24, 0.045, 4, 8, Math.PI), red, 1.1, 0.36, z);
    curl.rotation.z = -Math.PI / 2;
    g.add(curl);
    for (const x of [-0.7, 0.6]) g.add(mesh(new THREE.BoxGeometry(0.07, 0.42, 0.07), red, x, 0.33, z));
  }
  g.add(mesh(new THREE.BoxGeometry(1.4, 0.1, 0.9), mat(0xf6faff), -0.3, 0.64, 0));   // snow on the slats
  g.rotation.y = -0.55;
  g.userData.prop = 'sled';
  return g;
}

/** #97: a little snowed-on picket fence, `n` posts along x, centred, about 1.3 tall. */
export function buildFence(n = 4) {
  const g = new THREE.Group();
  const wood = mat(0x8a6446), snow = mat(0xf6faff), gap = 0.85, x0 = -((n - 1) * gap) / 2;
  for (let i = 0; i < n; i++) {
    g.add(mesh(new THREE.BoxGeometry(0.16, 1.5, 0.12), wood, x0 + i * gap, 0.55, 0));    // (sunk 0.2: the rim curves away)
    g.add(mesh(new THREE.BoxGeometry(0.24, 0.12, 0.2), snow, x0 + i * gap, 1.34, 0));
  }
  for (const y of [0.55, 1.0]) g.add(mesh(new THREE.BoxGeometry((n - 1) * gap + 0.3, 0.1, 0.08), wood, 0, y, 0.07));
  g.userData.prop = 'fence';
  return g;
}

/**
 * #97: a lantern on a post, its glass lit (unlit material: it merges apart from the lit ones).
 * userData.glowAt: the height of the glass, where render.js hangs a soft warm glow.
 */
export function buildLantern() {
  const g = new THREE.Group();
  const iron = mat(0x2c3046, { roughness: 0.5, metalness: 0.3 });
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), iron, 0, 0.9, 0));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), iron, 0, 2.02, 0));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.46, 0.4), new THREE.MeshBasicMaterial({ color: 0xffd27a }), 0, 2.3, 0));
  g.add(mesh(new THREE.ConeGeometry(0.4, 0.3, 4), iron, 0, 2.68, 0).rotateY(Math.PI / 4));
  g.add(mesh(new THREE.ConeGeometry(0.34, 0.16, 4), mat(0xf6faff), 0, 2.82, 0).rotateY(Math.PI / 4));
  g.userData.glowAt = 2.3;
  g.userData.prop = 'lantern';
  return g;
}

// ------------------------------------------------------------------ background planet

function bandTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const cols = ['#f2c6a0', '#e8a98a', '#f7dcc0', '#d98f7a', '#f3d2b0', '#c97f78', '#f6e1c9', '#e2a68d'];
  let y = 0;
  while (y < 256) {
    const h = 6 + Math.random() * 26;
    g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
    g.fillRect(0, y, 8, h);
    y += h;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  return t;
}

export function buildPlanet() {
  const g = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    addRim(new THREE.MeshStandardMaterial({ map: bandTexture(), color: 0xb8aab0, roughness: 1, transparent: true, opacity: 0.75, depthWrite: false }), 0xffb38a, 0.3, 3),
  );
  g.add(planet);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.35, 2.1, 64),
    new THREE.MeshStandardMaterial({ color: 0xd8c4b4, transparent: true, opacity: 0.3, side: THREE.DoubleSide, roughness: 1, depthWrite: false }),
  );
  ring.rotation.x = Math.PI / 2 - 0.35;
  ring.rotation.y = 0.25;
  g.add(ring);
  return g;
}

// ------------------------------------------------------------------ title

/**
 * The game's name set in the scene: letters along an arc concentric with the moon,
 * above the kid's head. Drawn on a canvas (no font files). The group's origin is the
 * moon's centre; rotate it so the arc's middle points along the camera's up.
 *
 * opts.maxHalf: the widest the arc may open (radians either side of its middle); the
 * letters shrink to fit (narrow screens). userData.corners holds every glyph's box
 * corners (outline included) in the group's frame, [x0, y0, x1, y1, ...], so the
 * camera can frame the arc's real ends and top; userData.cap is the letters' cap height
 * (world units).
 *
 * The film's end title (film.js S10) sets the rest: opts.scale (the letters, outline,
 * glow and rule that many times the game's size), opts.base (the baseline radius, world
 * units) and opts.drop (the arc's centre that far below the moon's centre: a flatter arc
 * over the moon), opts.sub ({ text, size }: a second line in the same type under the
 * rule, size a share of the title's; its corners in userData.subCorners) and opts.k
 * (canvas pixels per world unit).
 */
export function buildTitle(R, { text = 'RETURN TO SENDER', maxHalf = Infinity, scale = 1, base = R + 7.4, drop = 0, sub = null, k = 80 } = {}) {
  const radius = base * k;                     // text baseline radius, canvas pixels
  const font = (px) => `900 ${px}px "Arial Black", "Arial Rounded MT Bold", system-ui, sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  const measure = (str, size) => {
    probe.font = font(size);
    const spacing = 0.06 * size;
    const widths = [...str].map((ch) => probe.measureText(ch).width + spacing);
    return { str, size, spacing, widths, total: widths.reduce((a, b) => a + b, 0) - spacing };
  };
  let m = measure(text, 1.9 * k * scale);
  if (m.total / 2 / radius > maxHalf) m = measure(text, (m.size * maxHalf * 2 * radius) / m.total);
  const lines = [{ ...m, radius }];
  if (sub) {
    const size = m.size * (sub.size ?? 0.36);
    lines.push({ ...measure(sub.text, size), radius: radius - 0.75 * k * scale - 0.74 * size });
  }
  const { total } = m;

  // Each glyph's box in world units (group frame, +y = the arc's middle): the cap height
  // plus the outline and glow above the baseline, a little below it, half a width either side.
  const pad = 0.3 * scale;                     // outline (0.14) and glow, world units
  const boxes = ({ widths, spacing, total: tot, size, radius: rp }) => {
    const out = [], b = rp / k, up = (0.74 * size) / k + pad, down = pad;
    let acc = -tot / 2;
    widths.forEach((w) => {
      const th = (acc + (w - spacing) / 2) / rp;
      const hw = (w - spacing) / 2 / k + pad;
      acc += w;
      const rx = Math.sin(th), ry = Math.cos(th);   // outwards
      const tx = Math.cos(th), ty = -Math.sin(th);  // along the arc, left to right
      for (const [a, h] of [[-hw, -down], [hw, -down], [-hw, up], [hw, up]]) {
        out.push(rx * (b + h) + tx * a, ry * (b + h) + ty * a - drop);
      }
    });
    return out;
  };
  const corners = boxes(lines[0]), subCorners = sub ? boxes(lines[1]) : [];
  // The canvas covers exactly the glyphs (plus a margin), whatever the arc's length.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const cs of [corners, subCorners]) {
    for (let i = 0; i < cs.length; i += 2) {
      x0 = Math.min(x0, cs[i]); x1 = Math.max(x1, cs[i]);
      y0 = Math.min(y0, cs[i + 1]); y1 = Math.max(y1, cs[i + 1]);
    }
  }
  x1 = Math.max(Math.abs(x0), Math.abs(x1)) + 0.3 * scale; x0 = -x1;
  y0 = Math.min(y0, base - drop - 0.7 * scale) - 0.3 * scale; y1 += 0.3 * scale;
  const W = Math.round((x1 - x0) * k), H = Math.round((y1 - y0) * k);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const cx = -x0 * k, cy = (y1 + drop) * k;   // the arc's centre in canvas pixels
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  // The outline and glow go with each line's letters (the sub line's are thinner).
  const drawArc = (fn, stroke) => {
    for (const { str, size, widths, spacing, total: tot, radius: rp } of lines) {
      g.font = font(size);
      if (stroke) { g.lineWidth = 0.28 * k * scale * (size / m.size); g.shadowBlur = 0.5 * k * scale * (size / m.size); }
      let acc = -tot / 2;
      [...str].forEach((ch, i) => {
        const w = widths[i];
        const th = (acc + (w - spacing) / 2) / rp;
        acc += w;
        g.save();
        g.translate(cx + rp * Math.sin(th), cy - rp * Math.cos(th));
        g.rotate(th);
        fn(ch);
        g.restore();
      });
    }
  };
  // Soft glow, navy outline, snow-white letters.
  g.shadowColor = 'rgba(120,180,255,0.55)';
  g.lineJoin = 'round';
  g.strokeStyle = '#0b1433';
  drawArc((ch) => g.strokeText(ch, 0, 0), true);
  g.shadowBlur = 0;
  g.fillStyle = '#f6faff';
  drawArc((ch) => g.fillText(ch, 0, 0));
  // A thin postal-red rule under the arc, like a stamp's border.
  const half = total / 2 / radius;
  g.strokeStyle = '#d7263d';
  g.lineWidth = 0.12 * k * scale;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, radius - 0.45 * k * scale, -Math.PI / 2 - half * 0.8, -Math.PI / 2 + half * 0.8);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, y1 - y0),
    // Starts invisible: it fades in on the title and nowhere else.
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
  );
  plane.position.set((x0 + x1) / 2, (y0 + y1) / 2, 1.5);
  plane.renderOrder = 8;
  const group = new THREE.Group();
  group.add(plane);
  group.visible = false;
  group.userData.halfAngle = total / 2 / radius;
  group.userData.radius = base;
  group.userData.corners = corners;
  group.userData.subCorners = subCorners;
  group.userData.cap = (0.74 * m.size) / k;
  return group;
}

// ------------------------------------------------------------------ name tags

/**
 * A bot's name tag: a dark rounded pill with a coloured rim, a one-glyph play-style icon
 * ('lob' arc, 'flat' arrow, 'jump' marks) and the name, drawn into a w x h px box (the
 * renderer keeps it that size on screen and screen-upright). A unit plane the renderer
 * scales; one mesh, one draw call.
 */
export function buildTag(name, color, glyph, w, h, res = 3) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * res); c.height = Math.round(h * res);
  const g = c.getContext('2d');
  g.scale(res, res);
  const css = '#' + new THREE.Color(color).getHexString();
  // Pill.
  const r = h / 2 - 1;
  g.beginPath();
  g.moveTo(1 + r, 1); g.lineTo(w - 1 - r, 1);
  g.arc(w - 1 - r, h / 2, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(1 + r, h - 1);
  g.arc(1 + r, h / 2, r, Math.PI / 2, Math.PI * 1.5);
  g.closePath();
  g.fillStyle = 'rgba(11,20,51,0.86)';
  g.fill();
  g.lineWidth = 1.6;
  g.strokeStyle = css;
  g.stroke();
  // The glyph, in a 13 px box at the left.
  const gx = 7, gy = h / 2;
  g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  if (glyph === 'lob') {
    // A high arc, landing on the right.
    g.moveTo(gx, gy + 4); g.quadraticCurveTo(gx + 6, gy - 9, gx + 12, gy + 4);
    g.moveTo(gx + 9, gy + 3); g.lineTo(gx + 12, gy + 4); g.lineTo(gx + 13, gy + 1);
  } else if (glyph === 'flat') {
    // A flat, fast arrow.
    g.moveTo(gx, gy); g.lineTo(gx + 12, gy);
    g.moveTo(gx + 8, gy - 3.5); g.lineTo(gx + 12, gy); g.lineTo(gx + 8, gy + 3.5);
  } else if (glyph) {
    // Jump marks: two little hops over a ground line.
    for (const dx of [0, 6.5]) { g.moveTo(gx + dx, gy + 1); g.lineTo(gx + dx + 2.75, gy - 4); g.lineTo(gx + dx + 5.5, gy + 1); }
    g.moveTo(gx + 1, gy + 5); g.lineTo(gx + 11.5, gy + 5);
  }
  g.stroke();
  // The name.
  g.font = `800 ${h - 7}px system-ui, "Segoe UI", Arial, sans-serif`;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillStyle = css;
  g.fillText(name, gx + 16, h / 2 + 0.5, w - gx - 16 - 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }),
  );
  mesh.renderOrder = 19;           // under the chevron (20/21) and the edge markers (22/23)
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData = { w, h };
  return mesh;
}
