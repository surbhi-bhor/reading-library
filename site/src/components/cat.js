// The library cat: a fluffy brown tabby drawn from a photo of my own. It strolls along the
// bottom of the window, sits, looks about and naps. Painted hair by hair onto small canvases
// once; each frame only moves those pieces. Units are its own: paws at y = 0, up is negative,
// facing right.
// It never takes a click meant for the page. Clicking it: it sits and looks at you; again:
// it naps until the next click, which sends it walking. With reduced motion it simply sits.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], clamp(t)));

// ── How it moves ─────────────────────────────────────────────────────
const STRIDE = 30; // how far a paw travels on the ground
const STANCE = 0.64; // the share of a step a paw spends there
export const STEP = STRIDE / STANCE; // ground covered in one full step

// Where a paw is in its step (0 to 1): on the ground it slides back exactly as fast as the
// body goes forward, so it never skates; then it lifts and swings ahead.
export function pawAt(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p < STANCE) return {x: STRIDE * (0.5 - p / STANCE), y: 0};
  const u = (p - STANCE) / (1 - STANCE);
  return {x: STRIDE * (-0.5 + u * u * (3 - 2 * u)), y: -8 * Math.sin(Math.PI * u)};
}

// The joint between two bones from (ax, ay) to (bx, by); bend picks the side it folds to.
export function jointAt(ax, ay, bx, by, upper, lower, bend) {
  const gap = Math.hypot(bx - ax, by - ay) || 0.001;
  const d = clamp(gap, Math.abs(upper - lower) + 0.01, upper + lower - 0.01);
  const a = Math.acos(clamp((upper * upper + d * d - lower * lower) / (2 * upper * d), -1, 1));
  const t = Math.atan2(by - ay, bx - ax) + a * bend;
  return {x: ax + Math.cos(t) * upper, y: ay + Math.sin(t) * upper};
}

// Coming about, t from 0 to 1: which way each part points, from 1 (the old way) through 0
// (straight at you) to -1. The head leads, the body comes round after it, the tail last.
export function comeAbout(t) {
  const part = (start, end) => { const u = clamp((t - start) / (end - start)); return Math.cos(Math.PI * u * u * (3 - 2 * u)); };
  return {head: part(0, 0.88), body: part(0.07, 0.93), tail: part(0.18, 1)};
}

// ── The coat, from the photo ─────────────────────────────────────────
const DARK = [40, 31, 24], BROWN = [98, 77, 54], WARM = [136, 106, 72], SAND = [170, 138, 98], CREAM = [226, 210, 184];
const RES = 2.5; // canvas pixels per unit, sharp enough for a dense screen

function smooth(points) {
  const path = new Path2D();
  const n = points.length;
  const mid = (i) => [(points[i % n][0] + points[(i + 1) % n][0]) / 2, (points[i % n][1] + points[(i + 1) % n][1]) / 2];
  path.moveTo(...mid(0));
  for (let i = 1; i <= n; i++) path.quadraticCurveTo(...points[i % n], ...mid(i));
  return path;
}

// One piece of cat: a soft shape covered in short hairs that run past its edge.
function furry(points, {hairs, length, lie, coat, width = 0.8, seed = 1}) {
  let s = seed * 9301 + 7;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const pad = length + 3;
  const left = Math.min(...xs) - pad, up = Math.min(...ys) - pad;
  const w = Math.max(...xs) + pad - left, h = Math.max(...ys) + pad - up;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * RES);
  canvas.height = Math.ceil(h * RES);
  const g = canvas.getContext("2d");
  const shape = smooth(points);
  const roots = [];
  while (roots.length < hairs) {
    const x = left + random() * w, y = up + random() * h;
    if (g.isPointInPath(shape, x, y)) roots.push([x, y]); // asked before any scaling
  }
  g.scale(RES, RES);
  g.translate(-left, -up);
  const [cx, cy] = [left + w / 2, up + h / 2];
  g.fillStyle = `rgb(${mix(coat(cx, cy), DARK, 0.25).map(Math.round).join(" ")})`;
  g.fill(shape);
  g.lineCap = "round";
  // Hair nearer the head lies over the hair behind it.
  const order = ([x, y]) => -(Math.cos(lie(x, y)) * x + Math.sin(lie(x, y)) * y);
  roots.map((r) => [r, order(r) + random() * 9]).sort((a, b) => a[1] - b[1]).forEach(([[x, y]]) => {
    const a = lie(x, y) + (random() - 0.5) * 0.6, l = length * (0.6 + random() * 0.6), shade = 0.8 + random() * 0.42;
    g.strokeStyle = `rgb(${coat(x, y).map((v) => Math.round(Math.min(255, v * shade))).join(" ")} / 0.85)`;
    g.lineWidth = width * (0.6 + random() * 0.7);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55, x + Math.cos(a + 0.35) * l, y + Math.sin(a + 0.35) * l);
    g.stroke();
  });
  return {canvas, left, up, w, h};
}

const ring = (rx, ry, cx = 0, cy = 0, n = 12) => Array.from({length: n}, (_, i) => [cx + Math.cos(i / n * TAU) * rx, cy + Math.sin(i / n * TAU) * ry]);

function paintParts() {
  const body = furry([[48, -28], [26, -36], [-4, -38], [-36, -37], [-62, -27], [-74, -4], [-68, 20], [-44, 33], [-8, 37], [26, 35], [50, 27], [62, 8], [60, -14]], {
    hairs: 7600, length: 12, seed: 3,
    lie: (x, y) => Math.PI - clamp((y + 24) / 58) * 1.2 - (x > 34 ? 0.5 : 0),
    coat: (x, y) => {
      const ruff = clamp((x - 24) / 22), belly = clamp((y - 8) / 26);
      const band = Math.sin(x * 0.3 + Math.sin(y * 0.12) * 1.5 + y * 0.04);
      const base = mix(mix(BROWN, WARM, 0.35 + belly * 0.5), SAND, belly * 0.35 + ruff * clamp((y + 12) / 24) * 0.55);
      return mix(mix(base, DARK, clamp(band * 1.5) * 0.62 * (1 - belly * 0.6) * (1 - ruff * 0.8)), DARK, clamp((-y - 18) / 18) * 0.6);
    }
  });
  // The great ruff: wider than the head, hanging over the chest.
  const ruff = furry(ring(33, 30, 0, 2), {hairs: 3000, length: 14, width: 0.8, seed: 21,
    lie: (x, y) => Math.atan2(y + 26, x * 1.1),
    coat: (x, y) => mix(mix(mix(BROWN, WARM, 0.6), SAND, clamp((y - 4) / 26) * 0.5), DARK, clamp(Math.sin(Math.hypot(x, y + 14) * 0.34) * 1.3) * 0.3 + clamp((-y - 8) / 16) * 0.4)});
  const limb = (wide, narrow, long, seed, far) => furry([[-wide, -5], [0, -8], [wide, -5], [lerp(wide, narrow, 0.6), long * 0.55], [narrow, long + 2], [0, long + 4], [-narrow, long + 2], [-lerp(wide, narrow, 0.6), long * 0.55]], {
    hairs: 620, length: 5, width: 0.7, seed,
    lie: () => Math.PI / 2 + 0.25,
    coat: (x, y) => mix(mix(WARM, DARK, clamp(Math.sin(y * 0.75 + x * 0.12) * 1.6) * 0.5), DARK, far ? 0.5 : 0)
  });
  const paw = (seed, far) => furry(ring(10, 5, 2.5, -4.2), {hairs: 240, length: 3, width: 0.7, seed, lie: () => 0.3, coat: (x) => mix(mix(WARM, SAND, clamp(x / 8)), DARK, far ? 0.5 : 0)});
  const legs = (far) => ({thigh: limb(19, 10, 20, 5, far), arm: limb(12.5, 9, 25, 6, far), shin: limb(9, 7.5, 22, 7, far), paw: paw(8, far)});
  const tail = [0, 1].map((dark) => furry(ring(12.5, 12.5), {hairs: 620, length: 11, seed: 11 + dark, lie: () => 0, coat: () => mix(WARM, DARK, dark ? 0.78 : 0.4)}));
  const ear = furry([[-10, 8], [-7, -3], [-1, -12], [1, -12], [7, -3], [10, 8]], {hairs: 260, length: 4, width: 0.6, seed: 14, lie: () => -Math.PI / 2, coat: (x, y) => mix(BROWN, DARK, 0.3 + clamp(-y / 20) * 0.5)});
  const head = furry([[0, -20], [15, -19], [26, -11], [32, 3], [30, 15], [16, 23], [0, 25], [-16, 23], [-30, 15], [-32, 3], [-26, -11], [-15, -19]], {
    hairs: 3200, length: 7, width: 0.65, seed: 15,
    lie: (x, y) => Math.atan2(y + 2, x * 1.2), // outwards from the nose
    coat: (x, y) => {
      const side = Math.abs(x);
      const brow = y < -6 ? clamp(Math.sin(side * 0.95 + 0.9) * 1.7) * clamp((-y - 5) / 5) : 0; // the tabby M
      const cheek = side > 13 && y > -5 ? clamp(Math.sin(y * 0.62 + side * 0.22) * 1.6) * 0.55 : 0;
      const ruff = clamp((y - 12) / 10) * 0.5;
      return mix(mix(mix(BROWN, WARM, 0.55), SAND, ruff), DARK, Math.max(brow * 0.85, cheek));
    }
  });
  const muzzle = furry(ring(11, 6.6), {hairs: 420, length: 3.4, width: 0.55, seed: 16, lie: (x, y) => Math.atan2(y + 5, x), coat: (x, y) => mix(SAND, CREAM, 0.35 + clamp((y + 2) / 6) * 0.65)});
  return {body, ruff, near: legs(false), far: legs(true), tail, ear, head, muzzle};
}

// ── Poses ────────────────────────────────────────────────────────────
// body: its middle and tilt; head: its middle; tail: a curve of four points.
const POSES = {
  stand: {x: 0, y: -57, tilt: 0, hx: 62, hy: -86, shut: 0, lie: 0, sit: 0, tail: [-66, -66, -92, -58, -106, -72, -102, -104]},
  sit: {x: -6, y: -45, tilt: -0.5, hx: 32, hy: -95, shut: 0, lie: 0, sit: 1, tail: [-52, -14, -74, -8, -92, -8, -106, -14]},
  nap: {x: 0, y: -34, tilt: 0.02, hx: 54, hy: -32, shut: 1, lie: 1, sit: 0, tail: [-64, -20, -84, -8, -50, -5, -12, -9]}
};
const blend = (a, b, t) => Object.fromEntries(Object.keys(b).map((k) => [k, k === "tail" ? b.tail.map((v, i) => lerp(a.tail[i], v, t)) : lerp(a[k], b[k], t)]));

const put = (g, part) => g.drawImage(part.canvas, part.left, part.up, part.w, part.h);

// way: where head, body and tail point, each 1 (right) to -1 (left); 0 is straight at you.
// pose, plus: walk 0 to 1, step (in whole steps), look -1 to 1 (where the face points), blink 0 to 1, time in s.
function drawCat(g, parts, pose, {walk = 0, step = 0, look = 0.6, blink = 0, time = 0, way = {head: 1, body: 1, tail: 1}}) {
  // Seen from the front the body is hidden by the ruff, so that is where it changes sides.
  const side = way.body < 0 ? -1 : 1, q = Math.abs(way.body);
  const tilt = pose.tilt * q;
  const bob = walk * Math.sin(step * TAU * 2) * 1.1;
  const breath = Math.sin(time * (pose.lie > 0.5 ? 1.5 : 2.2)) * (1 - walk);
  const at = (x, y) => [(pose.x + x * Math.cos(tilt) - y * Math.sin(tilt)) * q, pose.y + bob + x * Math.sin(tilt) + y * Math.cos(tilt)];

  g.fillStyle = "rgb(0 0 0 / 0.3)"; // its shadow
  g.beginPath();
  g.ellipse(lerp(0, -6, pose.sit) * way.body, -0.5, lerp(40, lerp(74, 62, pose.sit), q), 5, 0, 0, TAU);
  g.fill();

  // Fur that reaches the floor is pressed flat by it.
  const floor = () => { g.beginPath(); g.rect(-200, -200, 400, 203); g.clip(); };

  const leg = (front, far, offset) => {
    if (pose.lie > 0.95) return;
    const [jx, jy] = front ? at(36, 12) : at(-42, 12);
    const pawStep = pawAt(step + offset);
    // From the front, the pair stands side by side instead of one behind the other.
    const apart = (far ? 1 : -1) * lerp(front ? 13 : 17, far ? 5.5 : 3.5, q);
    const fx = (front ? lerp(38, 34, pose.sit) : lerp(-42, -4, pose.sit)) * q + apart + pawStep.x * walk * q, fy = pawStep.y * walk;
    const ankle = [fx, fy - 5];
    const knee = jointAt(jx + apart * (1 - q), jy, ...ankle, ...(front ? [26, 23, 1] : [23, 21, -1]));
    const bones = [["shin", [knee.x, knee.y], ankle], ["paw", [fx, fy], null], [front ? "arm" : "thigh", [jx + apart * (1 - q), jy], [knee.x, knee.y]]];
    const paint = (set, alpha) => {
      g.globalAlpha = alpha * (1 - pose.lie);
      for (const [name, a, b] of bones) {
        g.save();
        g.translate(...a);
        if (b) g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2);
        else { g.scale(lerp(0.8, 1, q), 1); g.translate(-2.5 * (1 - q), 0); } // toes towards you
        put(g, set[name]);
        g.restore();
      }
      g.globalAlpha = 1;
    };
    paint(parts.near, 1);
    if (far) paint(parts.far, q); // in shade, but only while the other one is in front of it
  };
  const tail = () => {
    const [ax, ay, bx, by, cx, cy, dx, dy] = pose.tail.map((v, i) => i % 2 ? v : v * way.tail);
    const sway = Math.sin(time * 1.7) * 6 * (1 - pose.lie) * (1 - pose.sit * 0.5);
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, u = 1 - t, ex = dx + sway, kx = cx + sway * 0.4;
      const x = u ** 3 * ax + 3 * u * u * t * bx + 3 * u * t * t * kx + t ** 3 * ex;
      const y = u ** 3 * ay + 3 * u * u * t * by + 3 * u * t * t * cy + t ** 3 * dy;
      const tx = u * u * (bx - ax) + 2 * u * t * (kx - bx) + t * t * (ex - kx), ty = u * u * (by - ay) + 2 * u * t * (cy - by) + t * t * (dy - cy);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(ty, tx));
      const size = 0.62 + Math.sin(Math.PI * clamp(t * 0.85 + 0.12)) * 0.42;
      g.scale(size, size);
      put(g, parts.tail[t > 0.9 || i % 6 > 3 ? 1 : 0]);
      g.restore();
    }
  };

  g.save();
  g.scale(side, 1);
  leg(false, true, 0.5);
  leg(true, true, 0.75);
  // All four legs go behind the body, so his long fur hides where they join.
  leg(false, false, 0);
  leg(true, false, 0.25);
  g.restore();
  if (pose.lie < 0.5) tail();
  g.save();
  floor();
  g.translate(pose.x * way.body, pose.y + bob);
  g.scale(side * lerp(0.4, 1, q), 1);
  g.rotate(tilt);
  g.scale(1, 1 + breath * 0.012);
  put(g, parts.body);
  g.restore();
  if (pose.lie > 0.05) { // front paws peeping out from under the chest
    g.globalAlpha = pose.lie;
    for (const x of [42, 58]) { g.save(); g.translate(x * way.body, 0); g.scale(side, 1); put(g, parts.near.paw); g.restore(); }
    g.globalAlpha = 1;
  }
  if (pose.lie >= 0.5) tail();
  g.save();
  floor();
  g.translate((pose.hx - 7 * (1 - pose.sit)) * lerp(way.body, way.head, 0.25), pose.hy + bob * 0.7 + lerp(24, 10, pose.lie));
  put(g, parts.ruff);
  g.restore();
  g.save();
  g.translate(pose.hx * way.head, pose.hy + bob * 0.5 + breath * 0.5);
  g.rotate(pose.lie * 0.12 * way.head + walk * Math.sin(step * TAU) * 0.02);
  drawHead(g, parts, look * way.head, Math.max(blink, pose.shut));
  g.restore();
}

function drawHead(g, parts, look, shut) {
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 20 - look * 1.5, -18);
    g.rotate(side * 0.45);
    g.scale(1.2, 1.3);
    put(g, parts.ear);
    g.fillStyle = "rgb(176 134 116)";
    g.beginPath();
    g.moveTo(-4.5, 5);
    g.quadraticCurveTo(-3.5, -4, 0, -8.5);
    g.quadraticCurveTo(3.5, -4, 4.5, 5);
    g.fill();
    g.strokeStyle = "rgb(214 192 160 / 0.8)"; // the pale tuft inside
    g.lineWidth = 0.6;
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 1.3 - side * 2, 6); g.lineTo(i * 0.7 - side, -3 + Math.abs(i)); g.stroke(); }
    g.restore();
  }
  put(g, parts.head);
  const fx = look * 5;
  g.save();
  g.translate(fx * 1.15, 9.5);
  put(g, parts.muzzle);
  g.restore();

  for (const side of [-1, 1]) {
    const open = 1 - shut;
    g.save();
    g.translate(fx + side * (10.5 - Math.abs(look) * 0.8), -1);
    g.rotate(side * -0.1);
    g.fillStyle = `rgb(205 176 132 / ${0.5 * open})`; // the paler fur round the eye
    g.beginPath(); g.ellipse(0, 0, 7.6, 6.9, 0, 0, TAU); g.fill();
    if (open > 0.12) {
      g.fillStyle = "#1d1510";
      g.beginPath(); g.ellipse(0, 0, 6.3, 6 * open, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(0, 0, 5.4, 5.1 * open, 0, 0, TAU); g.clip();
      const iris = g.createRadialGradient(0, 0, 1, 0, 0, 5.6);
      iris.addColorStop(0.4, "#8c9a4e");
      iris.addColorStop(1, "#d3d99a");
      g.fillStyle = iris;
      g.fillRect(-6, -6, 12, 12);
      g.fillStyle = "#0d0a08";
      g.beginPath(); g.ellipse(look * 0.7, 0, 3.7, 3.9, 0, 0, TAU); g.fill();
      g.fillStyle = "rgb(255 255 255 / 0.9)";
      g.beginPath(); g.arc(look * 0.7 - 1.1, -1.4, 0.85, 0, TAU); g.fill();
    } else {
      g.strokeStyle = "#1d1510";
      g.lineWidth = 1.3;
      g.lineCap = "round";
      g.beginPath(); g.moveTo(-5, -0.4); g.quadraticCurveTo(0, 3, 5, -0.4); g.stroke();
    }
    g.restore();
  }

  g.save();
  g.translate(fx * 1.3, 6.5);
  g.fillStyle = "#9a5f4d";
  g.beginPath(); g.moveTo(-2.7, -1.3); g.quadraticCurveTo(0, -2.2, 2.7, -1.3); g.quadraticCurveTo(1.6, 1.3, 0, 1.7); g.quadraticCurveTo(-1.6, 1.3, -2.7, -1.3); g.fill();
  g.strokeStyle = "rgb(58 38 28 / 0.85)";
  g.lineWidth = 0.7;
  g.lineCap = "round";
  g.beginPath(); g.moveTo(0, 1.7); g.lineTo(0, 3.6); g.moveTo(-4, 4.7); g.quadraticCurveTo(-1.5, 5.6, 0, 3.6); g.quadraticCurveTo(1.5, 5.6, 4, 4.7); g.stroke();
  g.strokeStyle = "rgb(246 238 222 / 0.75)";
  g.lineWidth = 0.45;
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    g.beginPath(); g.moveTo(side * 6, 2 + i * 0.9); g.quadraticCurveTo(side * 17, i * 2.4 - 1.5, side * (27 - i), i * 4.6 - 1); g.stroke();
  }
  g.restore();
}

// ── Living on the page ───────────────────────────────────────────────
const BOX = {left: 132, right: 112, up: 136, down: 8}; // room for the cat round its paws
const FADE = 0.7; // seconds from one pose to the next
const TURN = 1.1; // seconds to come about

export function mountCat() {
  if (document.querySelector(".cat")) return;
  const canvas = document.createElement("canvas");
  canvas.className = "cat";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const g = canvas.getContext("2d");
  const parts = paintParts();
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let scale = 1;
  let x = 0, facing = 1, turning = 1, goal = 0; // turning: 0 to 1, and 1 when he is round
  let mood = "sit", left = 2, from = POSES.sit, pose = POSES.sit, shift = 1;
  let walk = 0, step = 0, look = 0, lookTo = 0, lookIn = 1, blink = 0, blinkIn = 2, time = 0;
  let last = 0, frame = 0;

  // The paws' ground runs from the left edge to the tape deck's corner.
  const ground = () => {
    const deck = document.querySelector(".deck summary")?.getBoundingClientRect();
    const room = 92 * scale;
    return [room, Math.max(room, (deck?.width ? deck.left : document.documentElement.clientWidth) - room)];
  };
  const feel = (next, seconds) => {
    mood = next;
    left = seconds;
    from = pose;
    shift = 0;
  };
  function decide() {
    if (mood === "nap" || step === 0 || Math.random() < 0.72) { // always a walk before the first nap
      const [lo, hi] = ground();
      goal = lerp(lo, hi, Math.random());
      if (Math.abs(goal - x) < 90 * scale) goal = x < (lo + hi) / 2 ? hi : lo;
      feel("walk", Infinity);
    } else if (mood === "sit") feel("nap", 14 + Math.random() * 12);
    else feel("sit", 5 + Math.random() * 6);
  }

  function size() {
    scale = innerWidth < 760 ? 0.5 : 0.68;
    const dpr = Math.min(devicePixelRatio, 2);
    const w = (BOX.left + BOX.right) * scale, h = (BOX.up + BOX.down) * scale;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const [lo, hi] = ground();
    x = clamp(x, lo, hi);
    goal = clamp(goal, lo, hi);
    paint();
  }
  // He starts from the way he faced before, so comeAbout runs from -facing to facing.
  const wayNow = () => Object.fromEntries(Object.entries(comeAbout(turning)).map(([part, v]) => [part, -facing * v]));
  function paint() {
    canvas.style.transform = `translateX(${(x - (BOX.left + BOX.right) / 2 * scale).toFixed(2)}px)`;
    const k = canvas.width / (BOX.left + BOX.right);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(k, 0, 0, k, canvas.width / 2, BOX.up * k);
    drawCat(g, parts, pose, {walk, step, look, blink, time, way: wayNow()});
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < (mood === "walk" || shift < 1 ? 0 : 45)) return; // at rest, 20 frames a second will do
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    time += dt;
    left -= dt;
    if (left <= 0) decide();

    shift = Math.min(1, shift + dt / FADE);
    pose = blend(from, POSES[mood === "walk" ? "stand" : mood], shift * shift * (3 - 2 * shift));

    const way = Math.sign(goal - x) || 1;
    if (mood === "walk" && shift > 0.6 && turning === 1 && facing !== way) { facing = way; turning = 0; }
    if (turning < 1) {
      const before = wayNow().body;
      turning = Math.min(1, turning + dt / TURN);
      step += dt * 1.3; // small steps on the spot
      if (before * wayNow().body <= 0 && before !== 0) step += 0.5; // the near legs are now the far ones
    }
    // He sets off while still coming round, as his body passes the front.
    const going = mood === "walk" && shift === 1 && facing === way && turning > 0.62;
    walk += clamp((going ? 1 : turning < 1 ? 0.45 : 0) - walk, -dt * 4, dt * 4);
    if (going) {
      const d = Math.min(Math.abs(goal - x), 60 * scale * walk * dt);
      x += way * d;
      if (turning === 1) step += d / scale / STEP;
      if (Math.abs(goal - x) < 0.5) feel("sit", 5 + Math.random() * 7);
    }

    lookIn -= dt;
    if (lookIn <= 0) { lookTo = mood === "walk" ? 0.9 : Math.random() * 1.8 - 0.9; lookIn = 1.5 + Math.random() * 3; }
    look += (lookTo - look) * Math.min(1, dt * 5);
    blinkIn -= dt;
    if (blinkIn <= 0) blinkIn = 2.5 + Math.random() * 4;
    blink = Math.max(0, 1 - Math.abs(blinkIn - 0.12) / 0.12);
    paint();
  }

  // The canvas lets every click through; a click that lands on the cat and on nothing
  // else that answers to clicks is for the cat.
  document.addEventListener("click", (e) => {
    if (still.matches || e.target.closest("a, button, input, textarea, summary, label, dialog, .gl-stage, [role=button], [tabindex]")) return;
    const r = canvas.getBoundingClientRect();
    if (Math.abs(e.clientX - x) > 84 * scale || e.clientY < r.bottom - 115 * scale) return;
    const told = left === Infinity && mood !== "walk"; // already doing as a click said
    if (told && mood === "sit") { feel("nap", Infinity); return; }
    if (told) { lookIn = 0; decide(); return; } // woken: off he goes
    feel("sit", Infinity);
    lookTo = 0; // straight at you
    lookIn = left;
  });

  function start() {
    cancelAnimationFrame(frame);
    if (still.matches) {
      mood = "sit"; left = 2; pose = from = POSES.sit; shift = 1; walk = blink = look = 0; turning = 1;
      paint();
    } else {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  still.addEventListener("change", start);
  addEventListener("resize", size);
  // Two rooms, one cat: it is where you left it when you go from page to page.
  let saved = NaN;
  try { saved = Number.parseFloat(sessionStorage.getItem("cat")); } catch {}
  addEventListener("pagehide", () => { try { sessionStorage.setItem("cat", String(x / innerWidth)); } catch {} });
  x = goal = innerWidth * (Number.isFinite(saved) ? saved : 0.12);
  size();
  start();
}
