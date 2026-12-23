// Tears in the world, natural level entrances, moving obstacles and traps for side-on levels, and the story pictures.
// The game and the Studio both draw with this file. Where things stand and how fast they go is in maps.json.
const T = 24, INK = '#2b2018';
const line = (c, pts, w, col) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineJoin = c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
const edge = (c, w = 1) => { c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = INK; c.stroke(); };
const poly = (c, pts, col, w = 1) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fillStyle = col; c.fill(); if (w) edge(c, w); };
const ball = (c, x, y, r, col, w = 1) => { c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fillStyle = col; c.fill(); if (w) edge(c, w); };
const oval = (c, x, y, a, b, col, w = 0) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 6.283); c.fillStyle = col; c.fill(); if (w) edge(c, w); };
const box = (c, x, y, w, h, r, col, lw = 1) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = col; c.fill(); if (lw) edge(c, lw); };

// ---------- tears ----------
const SLASH = [[-3, -66, 6, -50, 10, -34, 8, -16, 3, 4, 0, 14, -5, 2, -10, -16, -9, -36, -6, -50], [-24, -50, -18, -36, -17, -20, -20, -4, -24, 8, -26, -6, -28, -22, -27, -38], [25, -54, 28, -38, 28, -20, 24, -4, 20, 8, 18, -6, 18, -24, 21, -40]];
// The creatures' world on the other side: its sky runs too fast, because the tears bend time as well as space.
function beyond(c, t) {
  const g = c.createLinearGradient(0, -66, 0, 14); g.addColorStop(0, '#1c1140'); g.addColorStop(0.55, '#6a3fa0'); g.addColorStop(1, '#ff9f8a'); c.fillStyle = g; c.fillRect(-32, -70, 64, 86);
  const a = t * 0.5; ball(c, Math.cos(a) * 20, -26 - Math.sin(a) * 24, 5, '#ffe9b0', 0);
  c.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 12; i++) c.fillRect(((i * 37 + t * 14) % 60) - 30, -64 + (i * 23) % 40, 1.1, 1.1);
  poly(c, [-32, 6, -20, -14, -8, 2, 6, -12, 20, 3, 32, -8, 32, 16, -32, 16], '#3a2466', 0); oval(c, -4, -24 + Math.sin(t) * 2, 7, 1.6, '#6fd6b0');
}
export function drawRip(c, x, y, t = 0, s = 0.5) {
  c.save(); c.translate(x, y + 11); oval(c, 0, 0, 15 * s / 0.5, 3.2, 'rgba(60,20,110,0.35)');
  c.translate(0, -6 * s); c.scale(s, s);
  const beat = 1 + Math.sin(t * 2.6) * 0.03;
  SLASH.forEach((p, i) => {
    c.save(); c.translate(0, Math.sin(t * 1.7 + i * 2) * 1.6); c.scale(beat, 1);
    const path = () => { c.beginPath(); for (let k = 0; k < p.length; k += 2) c.lineTo(p[k], p[k + 1]); c.closePath(); };
    c.lineJoin = 'round'; for (const [w, a] of [[17, 0.13], [11, 0.2], [6, 0.4]]) { path(); c.globalAlpha = a * (0.8 + 0.2 * Math.sin(t * 3 + i)); c.lineWidth = w; c.strokeStyle = '#b14dff'; c.stroke(); }
    c.globalAlpha = 1; c.save(); path(); c.clip(); beyond(c, t); c.restore();
    path(); c.lineWidth = 3.6; c.strokeStyle = '#d77bff'; c.stroke(); path(); c.lineWidth = 1.3; c.strokeStyle = '#fff'; c.stroke(); c.restore();
  });
  c.fillStyle = '#e9b8ff'; for (let i = 0; i < 5; i++) { const k = (t * 0.35 + i * 0.2) % 1; c.globalAlpha = 1 - k; c.fillRect(-30 + i * 15 + Math.sin(t + i) * 5, 4 - k * 74, 2.4, 2.4); }
  c.globalAlpha = 1; c.restore();
}
// Ways into a level that belong to the world itself.
export const OPENINGS = { rip: 'Tear in the world', cave: 'Cave mouth', woods: 'Deep woods', tree: 'Hollow tree', well: 'Old well', waterfall: 'Behind a waterfall', crack: 'Canyon crack' };
export function drawOpening(c, look, x, y, t = 0) {
  if (!OPENINGS[look] || look === 'rip') return drawRip(c, x, y, t);
  c.save(); c.translate(x, y + 11); oval(c, 0, 0, 17, 3.4, 'rgba(0,0,0,0.22)');
  const dark = (a, b, h) => { c.beginPath(); c.moveTo(a, 0); c.quadraticCurveTo(a, -h, (a + b) / 2, -h); c.quadraticCurveTo(b, -h, b, 0); c.closePath(); c.fillStyle = '#16121d'; c.fill(); edge(c); };
  if (look === 'cave') { poly(c, [-18, 0, -17, -14, -10, -25, 0, -29, 9, -26, 16, -16, 18, 0], '#8b8a94'); poly(c, [-10, -25, 0, -29, 2, -22, -6, -19], '#a9a8b3', 0); dark(-9, 10, 19); for (const q of [-5, 1, 6]) poly(c, [q - 2, -16, q + 2, -16, q, -11], '#8b8a94', 0.7); }
  else if (look === 'woods') { for (const s of [-1, 1]) { c.save(); c.scale(s, 1); box(c, 9, -22, 5, 22, 2, '#6b4a2f'); ball(c, 13, -27, 9, '#4f7f4a'); c.restore(); } ball(c, 0, -31, 10, '#5b8e54'); dark(-8, 8, 22); c.fillStyle = '#ffe07a'; for (const [a, b] of [[-3, -9], [2, -13]]) { c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + a); c.fillRect(a, b, 1.6, 1.6); } c.globalAlpha = 1; }
  else if (look === 'tree') { poly(c, [-15, 0, -10, -6, -10, -26, 10, -26, 10, -6, 15, 0], '#7a5434'); dark(-6, 6, 17); ball(c, -9, -31, 9, '#5b8e54'); ball(c, 9, -31, 9, '#5b8e54'); ball(c, 0, -37, 10, '#6aa060'); }
  else if (look === 'well') { oval(c, 0, -6, 14, 5, '#9a9aa2', 1); box(c, -14, -6, 28, 7, 3, '#9a9aa2'); oval(c, 0, -7, 11, 3.6, '#16121d', 0.8); box(c, -13, -27, 2.4, 21, 0, '#6b4423', 0.8); box(c, 10.6, -27, 2.4, 21, 0, '#6b4423', 0.8); poly(c, [-17, -25, 0, -34, 17, -25], '#4a6a8a'); oval(c, 0, -7, 6 + Math.sin(t * 2), 2, 'rgba(120,200,255,0.5)'); }
  else if (look === 'waterfall') { poly(c, [-18, 0, -18, -26, -8, -33, 8, -33, 18, -26, 18, 0], '#7d8796'); dark(-10, 10, 26); c.globalAlpha = 0.75; c.fillStyle = '#7cc4ee'; c.fillRect(-9, -30, 6, 30); c.fillRect(3, -30, 6, 30); c.globalAlpha = 1; for (let i = 0; i < 5; i++) { const k = (t * 1.4 + i * 0.2) % 1; line(c, [-7 + (i % 2) * 11, -29 + k * 24, -7 + (i % 2) * 11, -24 + k * 24], 1.3, '#e6f7ff'); } for (const q of [-8, 0, 8]) ball(c, q, -1, 3 + Math.sin(t * 6 + q) * 0.6, '#e6f7ff', 0); }
  else if (look === 'crack') { poly(c, [-19, 0, -16, -22, -6, -33, 7, -31, 17, -20, 19, 0], '#c0643c'); poly(c, [-6, -33, 7, -31, 10, -27, -9, -28], '#dd8a5c', 0); poly(c, [-6, 0, -3, -12, -6, -20, 1, -29, 3, -19, 0, -11, 7, 0], '#16121d'); }
  c.restore();
}

// ---------- moving obstacles and traps ----------
export const TRAPS = { lift: 'Moving platform', log: 'Swinging log', dart: 'Dart trap', cage: 'Falling cage', roller: 'Rolling boulders', flood: 'Rising flood', check: 'Checkpoint', note: 'Story note' };
const swingAt = (o, tt) => (o.arc || 1.1) * Math.cos((tt / (o.time || 3.6) + (o.phase || 0)) * 6.283);
const logEnd = o => { const L = (o.len || 4) * T; return [o.px + Math.sin(o.a || 0) * L, o.py + Math.cos(o.a || 0) * L]; };
export function setupTraps(scene) {
  scene.tt = 0; scene.ride = null; scene.check = null;
  for (const o of scene.objs) {
    if (o.type === 'lift') { o.lx = o.tx * T; o.ly = o.ty * T; }
    if (o.type === 'dart') o.tm = (o.every || 2.2) * (o.delay != null ? o.delay : 0.6);
    if (o.type === 'cage') { o.st = 'up'; o.cy = o.py; }
    if (o.type === 'roller') { o.tm = 0.8; o.balls = []; }
  }
}
// Runs before the player moves, so a platform carries whoever stands on it. Returns true if the player was sent back.
export function updateTraps(dt, G) {
  const { scene, p } = G; scene.tt = (scene.tt || 0) + dt;
  const struck = (x, y, r) => Math.hypot(x - p.x, y - (p.y - 8)) < r && G.hit(x);
  for (const o of scene.objs) {
    if (o.type === 'lift') {
      const to = o.to || { x: o.tx, y: o.ty }, go = o.time || 3, wait = o.wait != null ? o.wait : 0.8, c = ((scene.tt + (o.delay || 0)) % (2 * (go + wait)));
      let k = c < wait ? 0 : c < wait + go ? (c - wait) / go : c < 2 * wait + go ? 1 : 1 - (c - 2 * wait - go) / go; k = k * k * (3 - 2 * k);
      const nx = (o.tx + (to.x - o.tx) * k) * T, ny = (o.ty + (to.y - o.ty) * k) * T, dx = nx - o.lx; o.lx = nx; o.ly = ny;
      o.vx = dt > 0 ? dx / dt : 0;
      if (scene.ride === o) { if (!G.sideHit(p.x + dx, ny - 0.01)) p.x += dx; if (!G.sideHit(p.x, ny - 0.01)) p.y = ny - 0.01; }
    } else if (o.type === 'log') {
      o.a = swingAt(o, scene.tt); const [x, y] = logEnd(o); if (struck(x, y, 15)) return true;
    } else if (o.type === 'dart') {
      if (Math.abs(o.px - p.x) > 330) continue;
      o.tm -= dt; o.tele = o.tm < 0.5;
      if (o.tm <= 0) { o.tm = o.every || 2.2; const d = o.dir || 1; scene.shots.push({ x: o.px + d * 13, y: o.py + 2, vx: d * (o.speed || 120), vy: 0, life: 4, color: '#ffb347' }); if (Math.abs(o.px - p.x) < 230) G.beep(880, 0.04, 'square', 0.025); }
    } else if (o.type === 'cage') {
      if (o.st === 'up') { if (Math.abs(p.x - o.px) < 20 && p.y > o.py) { o.st = 'shake'; o.tm = o.warn || 0.55; G.beep(150, 0.25, 'square', 0.05); } }
      else if (o.st === 'shake') { o.tm -= dt; if (o.tm <= 0) { o.st = 'fall'; o.vy = 60; } }
      else if (o.st === 'fall') {
        o.vy += 900 * dt; o.cy += Math.min(420, o.vy) * dt;
        if (Math.abs(p.x - o.px) < 15 && p.y > o.cy - 14 && p.y - 17 < o.cy + 12 && G.hit(o.px)) return true;
        if (G.solid(o.px, o.cy + 12)) { o.cy = Math.floor((o.cy + 12) / T) * T - 12; o.st = 'down'; o.tm = 1; G.beep(80, 0.18, 'square', 0.06); G.burst(o.px, o.cy + 10, '#cbbfe6', 8); }
      } else if (o.st === 'down') { o.tm -= dt; if (o.tm <= 0) o.st = 'rise'; }
      else { o.cy -= 40 * dt; if (o.cy <= o.py) { o.cy = o.py; o.st = 'up'; } }
    } else if (o.type === 'roller') {
      const d = o.dir || -1; if (Math.abs(o.px - p.x) < 420) { o.tm -= dt; if (o.tm <= 0) { o.tm = o.every || 3.6; o.balls.push({ x: o.px, y: o.py, vy: 0, go: (o.reach || 9) * T, r: 0 }); G.beep(70, 0.3, 'sawtooth', 0.03); } }
      for (const b of o.balls) {
        b.vy = Math.min(300, b.vy + 560 * dt); if (G.solid(b.x, b.y + 9 + b.vy * dt)) { b.y = Math.floor((b.y + 9 + b.vy * dt) / T) * T - 9; b.vy = 0; b.x += d * (o.speed || 80) * dt; b.go -= (o.speed || 80) * dt; b.r += d * dt * (o.speed || 80) / 9; } else b.y += b.vy * dt;
        if (Math.hypot(b.x - p.x, b.y - (p.y - 8)) < 15) { const block = scene.shieldT > 0; if (G.hit(b.x)) return true; if (block) b.go = 0; }
        if (b.go <= 0 || b.y > scene.h * T + 40 || G.solid(b.x + d * 9, b.y)) { b.dead = true; G.burst(b.x, b.y, '#a79bc9', 9); }
      }
      o.balls = o.balls.filter(b => !b.dead);
    } else if (o.type === 'flood') {
      const inX = p.x > o.x0 * T && p.x < (o.x1 + 1) * T, bottom = (scene.h + 0.5) * T;
      if (o.lv == null) { if (inX && p.x > o.px) { o.lv = bottom; o.warnT = 1.2; G.beep(60, 0.9, 'sawtooth', 0.05); G.toast('The floor rumbles. Climb!', 2000); } }
      else {
        if (o.warnT > 0) o.warnT -= dt; else o.lv = Math.max((o.top || 6) * T, o.lv - (o.speed || 12) * dt);
        if (inX && p.y > o.lv + 6) { o.lv = null; if (G.hit(p.x, true)) return true; G.back(); return true; }
      }
    } else if (o.type === 'check') {
      if (!o.on && Math.abs(p.x - o.px) < 14 && Math.abs(p.y - 8 - o.py) < 22) { for (const q of scene.objs) if (q.type === 'check') q.on = false; o.on = true; scene.check = { x: o.px, y: (o.ty + 1) * T - 0.01, up: scene.up }; G.chime([659, 988]); G.burst(o.px, o.py - 6, '#8ff0d0', 10); G.toast('Checkpoint', 1100); }
    } else if (o.type === 'note') { if (!o.gone && Math.hypot(o.px - p.x, o.py - (p.y - 8)) < 15) { o.gone = true; G.note(o.id); } }
  }
  return false;
}
// After the player falls: did they land on a platform? prev is where their feet were.
export function landOnLift(scene, p, prev) {
  scene.ride = null; if (p.vy < 0) return false;
  for (const o of scene.objs) if ((o.type === 'lift' || o.type === 'rubble') && p.x + 5 > o.lx && p.x - 5 < o.lx + (o.w || 2) * T && prev <= o.ly + 2 && p.y >= o.ly - 0.6) { p.y = o.ly - 0.01; p.vy = 0; scene.ride = o; return true; }
  return false;
}
export function resetTraps(scene) { for (const o of scene.objs) { if (o.type === 'flood') o.lv = null; if (o.type === 'cage') { o.st = 'up'; o.cy = o.py; } if (o.balls) o.balls = []; } scene.shots = scene.shots.filter(q => q.mine); scene.ride = null; }

export function drawTrap(c, o, x, y, t = 0) {
  if (o.type === 'lift') {
    const w = (o.w || 2) * T, lx = o.lx != null ? o.lx : x - 12, ly = o.ly != null ? o.ly : y - 12;
    c.globalAlpha = 0.35; oval(c, lx + w / 2, ly + 13 + Math.sin(t * 5), w * 0.38, 3, '#d77bff'); c.globalAlpha = 1;
    box(c, lx + 1, ly, w - 2, 9, 3, '#7c6bb8'); box(c, lx + 3, ly + 0.8, w - 6, 2.6, 1.2, '#b7a8ec', 0); for (const k of [6, w - 6]) ball(c, lx + k, ly + 5.8, 1.4, '#ffe07a', 0.6);
  } else if (o.type === 'log') {
    const a = o.a != null ? o.a : (o.arc || 1.1) * Math.cos(t * 6.283 / (o.time || 3.6)), L = (o.len || 4) * T, ex = x + Math.sin(a) * L, ey = y + Math.cos(a) * L;
    line(c, [x, y, ex, ey], 2.6, INK); line(c, [x, y, ex, ey], 1.3, '#c9b07a'); ball(c, x, y, 3.4, '#8b8a94');
    c.save(); c.translate(ex, ey); c.rotate(-a); box(c, -15, -7, 30, 13, 4, '#8a5a34'); oval(c, 15, -0.5, 3, 6, '#d9b07a', 0.9); line(c, [-10, -3, 6, -3], 0.9, '#5d3a1e'); line(c, [-6, 2, 9, 2], 0.9, '#5d3a1e'); for (const k of [-9, 0]) poly(c, [k - 2.4, 6, k + 2.4, 6, k, 11], '#d5d8e2', 0.7); c.restore();
  } else if (o.type === 'dart') {
    const d = o.dir || 1; box(c, x - 9, y - 7, 18, 17, 3, '#6d6488'); ball(c, x + d * 4, y + 2, 4.6, o.tele ? '#ff7a4a' : '#1a1426'); if (o.tele) { c.globalAlpha = 0.35; ball(c, x + d * 4, y + 2, 8, '#ffb347', 0); c.globalAlpha = 1; }
  } else if (o.type === 'cage') {
    const cy = o.cy != null ? o.cy : y, sx = o.st === 'shake' ? Math.sin(t * 60) * 1.8 : 0; if (o.cy != null) line(c, [x, o.py - 12, x, cy - 12], 1.4, '#6d6488');
    c.save(); c.translate(x + sx, cy); box(c, -13, -12, 26, 4, 1.5, '#8b8a94'); for (const k of [-11, -5.5, 0, 5.5, 11]) { box(c, k - 1, -9, 2, 17, 0.6, '#aeb2c0', 0.6); poly(c, [k - 2, 7, k + 2, 7, k, 12], '#d5d8e2', 0.6); } if (o.st === 'shake') { c.fillStyle = '#ffd84a'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('!', 0, 26); } c.restore();
  } else if (o.type === 'roller') {
    box(c, x - 15, y - 15, 30, 30, 5, '#6d6488'); for (const [a, b] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) ball(c, x + a, y + b, 1.6, '#a79bc9', 0.6); ball(c, x, y, 10.5, '#1a1426'); for (const b of o.balls || [{ x, y, r: 0 }]) { c.save(); c.translate(b.x, b.y); c.rotate(b.r); ball(c, 0, 0, 9.4, '#8d82ad'); ball(c, -3, -3, 2.4, '#b3a9d2', 0); line(c, [1, -7, 3, -2, 0, 2, 4, 6], 0.9, '#55496f'); c.restore(); }
  } else if (o.type === 'flood') { if (o.lv === undefined && o.px == null) { c.globalAlpha = 0.7; box(c, x - 10, y - 2, 20, 12, 2, '#a05aff', 0.8); c.globalAlpha = 1; } }
  else if (o.type === 'check') {
    box(c, x - 1.5, y - 10, 3, 22, 1, '#6b4a2f'); box(c, x - 6, y - 18, 12, 11, 3, o.on ? '#8ff0d0' : '#4d4862'); if (o.on) { c.globalAlpha = 0.25 + Math.sin(t * 5) * 0.08; ball(c, x, y - 12, 14, '#8ff0d0', 0); c.globalAlpha = 1; } poly(c, [x - 8, y - 18, x + 8, y - 18, x, y - 24], '#8b8a94');
  } else if (o.type === 'note') { const b = Math.sin(t * 3 + x) * 1.6; c.globalAlpha = 0.25; ball(c, x, y + b, 11, '#ffe9a8', 0); c.globalAlpha = 1; c.save(); c.translate(x, y + b); c.rotate(-0.12); box(c, -6, -7, 12, 14, 1, '#fff6df'); for (const k of [-3.5, -0.5, 2.5]) line(c, [-3.5, k, 3.5, k], 0.8, '#8a7a5a'); c.restore(); }
}
// The flood fills only open space. solid says whether a tile is rock.
export function drawFlood(c, scene, tileAt, t) {
  for (const o of scene.objs) if (o.type === 'flood' && o.lv != null) {
    for (let ty = Math.floor(o.lv / T); ty < scene.h; ty++) for (let tx = o.x0; tx <= o.x1; tx++) { if (tileAt(tx, ty) === '#') continue; const y0 = Math.max(o.lv, ty * T); c.globalAlpha = 0.62; c.fillStyle = '#8a3fe0'; c.fillRect(tx * T, y0, T + 0.4, (ty + 1) * T - y0 + 0.4); if (y0 === o.lv) { c.globalAlpha = 0.95; c.fillStyle = '#e9b8ff'; c.fillRect(tx * T, y0 + Math.sin(t * 4 + tx) * 1.4, T + 0.4, 2.2); } }
    c.globalAlpha = 1;
  }
}

// ---------- story pictures ----------
export const SCENES = { garden: 'The quiet garden', tear: 'The sky tears', arrive: 'Creatures fall through', march: 'Lit eyes in the dark', quest: 'Lumi and Morrow set out' };
export function drawStory(c, id, t, W, H, A) {
  const night = id !== 'garden' && id !== 'quest', g = c.createLinearGradient(0, 0, 0, H);
  for (const [k, col] of night ? [[0, '#150d2e'], [0.6, '#4b2f7a'], [1, '#8a5a9a']] : [[0, '#8fcbe6'], [0.7, '#e8f0c8'], [1, '#f2e2b0']]) g.addColorStop(k, col); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const hill = (y, col, k) => { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 12) c.lineTo(x, y + Math.sin(x * 0.012 * k + k) * 13); c.lineTo(W, H); c.fillStyle = col; c.fill(); };
  if (night) for (let i = 0; i < 40; i++) { c.globalAlpha = 0.4 + 0.5 * Math.sin(t * 2 + i); c.fillStyle = '#fff'; c.fillRect((i * 97) % W, (i * 53) % 120, 1.3, 1.3); } c.globalAlpha = 1;
  hill(138, night ? '#3b2a5c' : '#9cc78a', 1); hill(158, night ? '#2c2046' : '#7fb26c', 1.7);
  const tree = (x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); box(c, -3, -14, 6, 15, 1, '#6b4a2f'); ball(c, 0, -25, 14, night ? '#3e5a55' : '#5f9a5a'); c.restore(); };
  tree(40, 172, 1.3); tree(438, 168, 1.5); tree(398, 160, 0.9); tree(92, 162, 0.8);
  if (id === 'garden') { A.spirit(0, 214, 182, 1.7, t); A.spirit(1, 262, 182, 1.7, t + 1); for (const [x, y] of [[150, 180], [330, 184]]) A.egg(x, y, 1.6, t); }
  if (id === 'tear') { drawRip(c, 240, 150, t, 1.75); A.spirit(0, 100, 182, 1.2, t); A.spirit(1, 134, 186, 1.2, t); }
  if (id === 'arrive') { drawRip(c, 240, 112, t, 1.35); for (let i = 0; i < 7; i++) { const k = (t * 0.22 + i / 7) % 1, x = 240 + (i - 3) * 62 * k, y = 74 + k * 106 - Math.sin(k * 3.14) * 20; A.egg(x, y, 0.7 + k * 0.6, t + i); } c.fillStyle = '#ff5a6e'; for (const [x, y] of [[66, 168], [366, 160], [420, 176]]) { oval(c, x + 4, y + 2, 11, 8, '#1a1026'); c.fillStyle = '#ff5a6e'; c.fillRect(x, y, 2.6, 2.6); c.fillRect(x + 7, y, 2.6, 2.6); } }
  if (id === 'march') { drawRip(c, 410, 142, t, 0.9); for (let i = 0; i < 5; i++) { const x = 74 + i * 58 + Math.sin(t * 1.4) * 4, y = 186 + Math.abs(Math.sin(t * 3 + i)) * -2.5; c.save(); c.translate(x, y); c.scale(1.7, 1.7); oval(c, 0, 1, 11, 2.4, 'rgba(0,0,0,0.3)'); box(c, -6, -20, 12, 20, 3, '#353a55'); c.beginPath(); c.arc(0, -23, 6.4, Math.PI, 0); c.lineTo(6.4, -17); c.lineTo(-6.4, -17); c.closePath(); c.fillStyle = '#454b6b'; c.fill(); edge(c); box(c, -4.6, -23.6, 9.2, 3.4, 1.2, '#11111f', 0.5); for (const k of [-2.2, 2.2]) ball(c, k, -22, 1.2, '#7fe6ff', 0); if (i % 2) { line(c, [9, 0, 9, -34], 1.6, '#7a4f2a'); poly(c, [7.4, -34, 9, -40, 10.6, -34], '#d5dbe8', 0.7); } else { line(c, [9, -14, 9, -11], 1, INK); box(c, 4, -11, 10, 10, 2, 'rgba(255,246,223,0.35)', 0.9); ball(c, 9, -5, 2.8, '#6db8ff', 0.6); for (const k of [6.4, 9, 11.6]) line(c, [k, -11, k, -1], 0.7, INK); } c.restore(); } }
  if (id === 'quest') { drawRip(c, 356, 150, t, 1.5); A.spirit(0, 186, 184, 2.1, t, 1); A.spirit(1, 236, 186, 2.1, t + 1, 1); A.egg(110, 184, 1.4, t); }
}

// ---------- the sky inside a tear: hills drift as you move, and the moon crosses too fast ----------
export function drawBackdrop(c, W, H, cx, cy, t) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a1040'); g.addColorStop(0.6, '#5a3690'); g.addColorStop(1, '#c4708c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff'; for (let i = 0; i < 46; i++) { c.globalAlpha = 0.3 + 0.4 * Math.sin(t * 1.5 + i) ** 2; c.fillRect((((i * 97 - cx * 0.05 - t * 3) % W) + W) % W, (i * 53) % 170, 1.2, 1.2); } c.globalAlpha = 1;
  const a = (t * 0.09) % 3.6 - 0.2; c.globalAlpha = 0.9; ball(c, W / 2 - Math.cos(a) * 230, 190 - Math.sin(a) * 150, 13, '#ffe9b0', 0); c.globalAlpha = 1;
  for (let i = 0; i < 4; i++) { const span = W + 160, x = (((i * 171 - cx * 0.16) % span) + span) % span - 80, y = 62 + (i * 41) % 78 + Math.sin(t * 0.8 + i) * 4 - cy * 0.05 + 10; poly(c, [x - 34, y, x + 34, y, x + 14, y + 17, x - 3, y + 27, x - 18, y + 14], '#46307a', 0); oval(c, x, y, 34, 4.5, '#5fae9c'); }
  for (const [k, base, amp, col] of [[0.25, 196, 26, '#3f2a72'], [0.42, 224, 18, '#2f1f5a']]) { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, base + Math.sin((x + cx * k) * 0.017) * amp + Math.sin((x + cx * k) * 0.041) * 7); c.lineTo(W, H); c.fillStyle = col; c.fill(); }
}
export function drawMoss(c, tileAt, x0, y0, x1, y1) {
  for (let ty = Math.max(1, y0); ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, ty) === '#' && !'#x'.includes(tileAt(tx, ty - 1))) { const x = tx * T, y = ty * T; c.fillStyle = '#5fc4a4'; c.fillRect(x, y, T + 0.5, 4.5); c.fillStyle = '#93ead0'; c.fillRect(x, y, T + 0.5, 1.5); c.fillStyle = '#5fc4a4'; for (const k of [3, 11, 18]) c.fillRect(x + k, y + 4, 3, 1.5 + ((tx * 7 + k) % 4)); }
}
