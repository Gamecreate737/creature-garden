// The five lost towns: places inside the great tears where time and space went wrong, each in its own way.
// What stands where, what people say and what each step changes is in maps.json (Studio: Maps tab).
// The keepsakes from home, the hints and the rewards are in world.json (Studio: Villages tab).
import { lighten, darken, TILE, drawObject } from './draw.js';
import { drawRip } from './rifts.js';
const T = TILE, INK = '#241a2a', TAU = 6.283;
const E = (c, x, y, a, b, r = 0) => { c.beginPath(); c.ellipse(x, y, a, b, r, 0, TAU); };
const F = (c, col, w = 1) => { c.fillStyle = col; c.fill(); if (w) { c.strokeStyle = INK; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); } };
const P = (c, pts) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); };
const L = (c, pts, col, w) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
const R = (c, x, y, w, h, r = 1) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const shade = (c, x, y, w, h = 3) => { c.fillStyle = 'rgba(0,0,0,0.2)'; E(c, x, y, w, h); c.fill(); };

export const TOWN_THINGS = { flip: 'Small tear (Then and Now)', deed: 'Something to change', take: 'Something to carry', glimpse: 'Glimpse of a person', knot: 'Knot of time (solves the town)', wdoor: 'Wrong door', hinge: 'Hinge stone (swaps the streets)', rubble: 'Hanging rubble (falls when you strike)', drift: 'House hanging in the air', dial: 'Sundial (skips ahead)' };
export const DEED_LOOKS = { seed: 'Seed bed', prop: 'Wooden prop', pool: 'Hot pool post', kite: 'Kite post', valve: 'Water wheel' };
export const TAKE_LOOKS = { drum: 'Drum', ice: 'Block of ice', wind: 'Kite' };
export const KNOT_LOOKS = { knot: 'Knot of time', bell: 'Great bell', drums: 'Drum stand', sun: 'Sun gate' };
const RUB = 4; // the frozen second has four steps, then it starts over

// ---------- setting up and switching ----------
export function setupTown(G) {
  const { scene } = G, m = scene.map;
  scene.townAll = scene.objs.slice(); scene.era = 'now'; scene.up = false; scene.loopT = 0; scene.sec = 0; scene.secK = 1; scene.offTear = true; scene.scan = 0;
  for (const o of scene.townAll) if (o.type === 'rubble') { const q = rubbleAt(o, 0); o.lx = q[0]; o.ly = q[1]; o.vx = 0; }
  layTown(G);
}
// Lays the ground for the time you are in, with everything you have changed so far.
export function layTown(G, small) {
  const { scene, flags } = G, m = scene.map, then = scene.era === 'then' && m.then; sync(scene);
  if (!small || m.patches) scene.tiles = (then ? m.then : m.tiles).map(r => r.split(''));
  for (const q of m.patches || []) if (flags[q.need] && (!q.era || q.era === scene.era)) for (const [x, y] of q.cells) if (scene.tiles[y]) scene.tiles[y][x] = q.ch;
  if ((!small || m.patches) && scene.up) scene.tiles.reverse();
  scene.objs = scene.townAll.filter(o => !o.gone && (!o.era || o.era === scene.era));
  if (m.themeThen) { const k = then ? m.themeThen : m.theme; scene.zt = scene.tiles.map(r => r.map(() => k)); }
  else if (m.areas) scene.zt = scene.tiles.map((r, y) => r.map((_, x) => (areaAt(m, x, y) || m).theme));
  G.redraw();
}
// Things that turned up since (an animal a bad guy dropped) belong to the town too.
function sync(scene) { for (const o of scene.objs) if (!scene.townAll.includes(o)) scene.townAll.push(o); }
export const areaAt = (m, x, y) => (m.areas || []).find(a => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1);
function flipTime(G) {
  const { scene, p } = G; scene.era = scene.era === 'then' ? 'now' : 'then'; scene.offTear = false; scene.shots = [];
  for (const o of scene.townAll) if (o.type === 'block') { o.tx = o.x; o.ty = o.y; o.px = (o.x + 0.5) * T; o.py = (o.y + 0.5) * T; }
  layTown(G); scene.warp = 0.5; G.chime(scene.era === 'then' ? [784, 587, 392] : [392, 587, 784]); G.burst(p.x, p.y - 10, '#d77bff', 16);
  G.toast(scene.era === 'then' ? 'Then: a hundred years ago.' : 'Now.', 1600);
}
// Swaps which street is down. Everything is mirrored top to bottom, and the picture is mirrored back, so the town itself never seems to move.
export function flipStreets(G, quiet) {
  const { scene, p } = G, mh = scene.h * T; scene.up = !scene.up; scene.tiles.reverse(); sync(scene);
  for (const o of scene.townAll) {
    o.hang = !o.hang; o.ty = scene.h - 1 - o.ty; for (const k of ['py', 'hy', 'ay', 'by']) if (o[k] != null) o[k] = mh - o[k];
  }
  for (const q of scene.shots) { q.y = mh - q.y; q.vy = -q.vy; } for (const q of scene.parts) q.y = mh - q.y;
  for (const c of scene.crumbs) c.y = scene.h - 1 - c.y;
  p.y = mh - p.y + 17; p.vy = 0; scene.onGround = false; scene.coyote = 0; scene.hoverT = 0; scene.ride = null;
  const tx = Math.floor(p.x / T); let ty = Math.max(0, Math.floor(p.y / T)); while (ty < scene.h && scene.tiles[ty][tx] !== '#') ty++; // where you will land is safe ground
  if (ty < scene.h) scene.safe = { x: p.x, y: ty * T - 0.01 };
  if (!quiet) { G.chime(scene.up ? [392, 523, 784] : [784, 523, 392]); G.burst(p.x, p.y - 9, '#7fe0d0', 14); }
}
function rubbleAt(o, sec) { const s = (sec + (o.phase || 0)) % RUB; return [(o.tx + (o.dx || 0) * s) * T, (o.ty + (o.drop || 1) * s) * T]; }

// ---------- every frame ----------
// Runs before you move, so hanging rubble carries whoever stands on it. Returns true if the town was started over.
export function updateTown(dt, G) {
  const { scene, p, flags, calm } = G, m = scene.map;
  if (scene.warp > 0) scene.warp -= dt;
  const loop = m.loop && !calm; if (loop || m.people) scene.loopT += dt;
  if (loop) {
    const left = m.loop - scene.loopT; if (left <= 5 && Math.ceil(left) !== scene.tock) { scene.tock = Math.ceil(left); if (left > 0) G.beep(520, 0.05, 'triangle', 0.04); }
    if (left <= 0) { G.again(); return true; }
  } else if (m.people && scene.loopT > m.people) scene.loopT = 0;
  if (scene.secK < 1) { // the second moves on: all the rubble glides one step
    scene.secK = Math.min(1, scene.secK + dt / 0.32); const k = scene.secK * scene.secK * (3 - 2 * scene.secK);
    for (const o of scene.objs) if (o.type === 'rubble') {
      const a = rubbleAt(o, scene.sec - 1 + RUB), b = rubbleAt(o, scene.sec), nx = a[0] + (b[0] - a[0]) * k, ny = a[1] + (b[1] - a[1]) * k, mx = nx - o.lx, was = o.ly; o.lx = nx; o.ly = ny;
      if (scene.ride === o) { if (!G.sideHit(p.x + mx, ny - 0.01)) p.x += mx; if (!G.sideHit(p.x, ny - 0.01)) { p.y = ny - 0.01; p.vy = 0; } }
      else if (ny < was && p.x + 5 > nx && p.x - 5 < nx + (o.w || 2) * T && p.y <= was + 2 && p.y >= ny && !G.sideHit(p.x, ny - 0.01)) { p.y = ny - 0.01; p.vy = 0; scene.ride = o; } // it comes up under your feet
    }
  }
  if (m.wrap) { const w = scene.w * T, side = p.x < 12 ? 1 : p.x > w - 12 ? -1 : 0; if (side) { p.x = side > 0 ? w - 14 : 14; scene.warp = 0.35; G.beep(300, 0.2, 'sine', 0.05); G.tip('townWrap', 'You walk out of one side of town, and in at the other.'); } }
  let onTear = false;
  for (const o of scene.objs) {
    if (o.gone) continue;
    if (o.type === 'flip') { const d = Math.hypot(o.px - p.x, o.py - (p.y - 6)); if (d < 26) onTear = true; if (d < 13 && scene.offTear) { flipTime(G); return false; } }
    else if (o.type === 'glimpse' && o.path) walkPath(o, scene.loopT);
    else if (o.type === 'take' && !flags[o.id] && Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 15) { o.gone = true; G.burst(o.px, o.py, '#ffe07a', 16); G.mark(o.id); G.chime([659, 880, 1175]); G.toast(o.done || 'You pick it up.', 3400); }
    else if (o.type === 'note' && !scene.side && Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 15) { o.gone = true; G.note(o.id); }
    else if (o.type === 'plate' && o.deed && o.pressed && !flags[o.deed]) doDeed(G, o.deed, o.done, o);
    else if (o.type === 'deed' && o.how === 'glow' && !flags[o.id] && scene.shots.some(q => q.mine && q.bolt && Math.hypot(q.x - o.px, q.y - o.py) < 15)) doDeed(G, o.id, o.done, o);
  }
  if (!onTear) scene.offTear = true;
  return false;
}
function doDeed(G, id, text, o) { G.mark(id); G.burst(o.px, o.py, '#ffe07a', 18); G.chime([523, 659, 880]); G.toast(text || 'Something changes.', 4200); }
// Where someone is at this second of the minute.
function walkPath(o, t) {
  const q = o.path; let i = 0; while (i < q.length - 1 && q[i + 1][0] <= t) i++;
  const a = q[i], b = q[i + 1], k = b ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1))) : 0, x = b ? a[1] + (b[1] - a[1]) * k : a[1], y = b ? a[2] + (b[2] - a[2]) * k : a[2];
  o.px = (x + 0.5) * T; o.py = (y + 0.5) * T;
}
export const sayNow = (o, t) => { const q = (o.says || []).find(s => t >= s[0] && t < s[1]); return q ? q[2] : ''; };
export const gateHours = (scene, g, calm, flags) => calm || !!(g.needs && flags[g.needs]) || !!(g.hours && g.hours.some(h => scene.loopT >= h[0] && scene.loopT < h[1]));

// what: 'glow' (the light spirit's shield), 'strike' (the shadow spirit's blow) or 'time' (any attack at all)
export function townAct(what, G, inReach) {
  const { scene, p, flags, calm } = G;
  if (what === 'time') { if (scene.map.frozen && scene.secK >= 1) { scene.sec = (scene.sec + 1) % RUB; scene.secK = 0; G.beep(180, 0.12, 'triangle', 0.05); G.tip('townSecond', 'Your blow moves time on by one second. On the fourth, everything goes back up.'); } return; }
  for (const o of scene.objs) {
    if (o.gone) continue; const near = what === 'glow' ? Math.hypot(o.px - p.x, o.py - (p.y - 7)) < 62 : inReach && inReach(o, 12);
    if (o.type === 'deed' && o.how === what && near && !flags[o.id]) doDeed(G, o.id, o.done, o);
    else if (o.type === 'knot' && o.how === what && near && !calm) G.solve(o);
  }
}
// The action button. Returns true if it was something of the towns.
export function townTouch(G, o) {
  const { scene, p, flags, calm } = G;
  if (o.type === 'hinge') { flipStreets(G); return true; }
  if (o.type === 'wdoor') { const q = o.to || { x: o.tx, y: o.ty + 1 }, first = !flags['door_' + o.id]; if (first) G.mark('door_' + o.id, true); p.x = (q.x + 0.5) * T; p.y = (q.y + 0.85) * T; scene.warp = 0.5; scene.safe = { x: p.x, y: p.y }; G.redraw(); G.beep(240, 0.18, 'triangle', 0.06); const a = areaAt(scene.map, q.x, q.y); G.toast(a ? a.name : '', 2000); return true; }
  if (o.type === 'dial') { if (calm || !scene.map.loop) G.toast('The shadow moves the way a shadow should.', 2200); else { const to = Math.min(scene.map.loop - 0.2, scene.loopT + 10); scene.loopT = to; scene.warp = 0.3; G.beep(700, 0.08, 'triangle', 0.05); G.toast('You turn the dial. Ten seconds go by at once.', 1600); } return true; }
  if (o.type === 'deed') { if (flags[o.id]) G.toast(o.after || 'It is done.', 2000); else if (o.how === 'use' && (!o.needs || flags[o.needs])) doDeed(G, o.id, o.done, o); else G.toast(o.hint || 'Not yet.', 3400); return true; }
  if (o.type === 'knot') { if (calm) G.toast('It hums, quiet and even.', 2000); else if ((o.needs || []).every(k => flags[k])) { if (!o.how || o.how === 'touch') G.solve(o); else G.toast(o.hint || '', 3000); } else G.toast((o.hint || 'Something is still missing.').replace('#', (o.needs || []).filter(k => flags[k]).length), 3400); return true; }
  return false;
}

// ---------- drawing ----------
export function drawTownThing(c, o, x, y, t = 0, ex = {}) {
  const g = y + 11;
  switch (o.type) {
    case 'flip': shade(c, x, g, 11); drawRip(c, x, y - 2, t, 0.62); break;
    case 'glimpse': {
      c.save(); c.globalAlpha *= ex.solid ? 1 : 0.5 + 0.12 * Math.sin(t * 2 + o.x); if (!ex.solid) { c.fillStyle = 'rgba(190,150,255,0.25)'; E(c, x, y - 5, 13 + Math.sin(t * 3) * 0.8, 18); c.fill(); }
      if (o.back) { c.translate(2 * x, 0); c.scale(-1, 1); } drawObject(c, { type: 'npc' }, x, y, t, { person: ex.person, look: ex.look, mark: '' }); c.restore();
      if (ex.say) bubble(c, ex.say, x, y - 25); break;
    }
    case 'deed': {
      shade(c, x, g, 12); const d = ex.done;
      if (o.look === 'prop') { for (const k of [-9, 9]) { L(c, [x + k, g, x + k * 0.5, y - 18], INK, 5.5); L(c, [x + k, g, x + k * 0.5, y - 18], '#a06a38', 3.6); } R(c, x - 14, y - 22, 28, 6, 2); F(c, '#8a5a2b'); if (!d) { L(c, [x - 4, y - 6, x + 1, y, x - 2, y + 5], '#ffe07a', 1.4); } break; }
      if (o.look === 'pool' || o.look === 'kite' || o.look === 'valve') { L(c, [x, g, x, y - 12], INK, 5); L(c, [x, g, x, y - 12], '#8a5a2b', 3.2); if (o.look === 'pool') { R(c, x - 8, y - 20, 16, 10, 3); F(c, d ? '#d8f3ff' : '#ff8a5a'); if (!d) for (const k of [-4, 0, 4]) L(c, [x + k, y - 22, x + k + Math.sin(t * 4 + k) * 2, y - 29], 'rgba(255,255,255,0.7)', 1.4); } else if (o.look === 'valve') { E(c, x, y - 13, 9, 9); F(c, '#b9823a'); const a = d ? t * 2 : 0.4; for (let i = 0; i < 3; i++) L(c, [x - Math.cos(a + i) * 8, y - 13 - Math.sin(a + i) * 8, x + Math.cos(a + i) * 8, y - 13 + Math.sin(a + i) * 8], INK, 1.2); } else { E(c, x, y - 14, 4, 4); F(c, '#d9a93c'); if (d) kite(c, x + 12 + Math.sin(t) * 4, y - 44, t); else { c.globalAlpha = 0.45; kite(c, x, y - 28, 0); c.globalAlpha = 1; } } break; }
      E(c, x, y + 6, 13, 6); F(c, '#5a3a24'); E(c, x, y + 5, 9.5, 3.8); F(c, '#7a5232', 0); // a seed bed
      if (d) { L(c, [x, y + 5, x + 1, y - 8], '#4f8a3a', 2.6); for (const [a, b, r] of [[-5, -7, -0.5], [6, -11, 0.5]]) { E(c, x + a, y + b, 5.5, 2.8, r); F(c, '#7fd05a', 0.8); } }
      else { E(c, x, y + 3, 3, 2.4); F(c, '#e9cf96', 0.8); c.globalAlpha = 0.4 + 0.35 * Math.sin(t * 3); c.strokeStyle = '#ffe58a'; c.lineWidth = 1.6; E(c, x, y + 3, 9, 6); c.stroke(); c.globalAlpha = 1; } break;
    }
    case 'take': { const b = Math.sin(t * 2.6 + x) * 2 - 3; shade(c, x, g, 8); c.globalAlpha = 0.22; c.fillStyle = '#ffe58a'; E(c, x, y + b, 16, 16); c.fill(); c.globalAlpha = 1; if (o.look === 'ice') { P(c, [x - 8, y + b - 4, x, y + b - 9, x + 8, y + b - 4, x + 8, y + b + 5, x, y + b + 10, x - 8, y + b + 5]); F(c, '#aee4ff'); P(c, [x - 8, y + b - 4, x, y + b - 9, x + 8, y + b - 4, x, y + b + 1]); F(c, '#e9faff', 0.7); } else if (o.look === 'wind') kite(c, x, y + b, t); else drum(c, x, y + b, o.color); break; }
    case 'knot': drawKnot(c, o, x, y, t, ex); break;
    case 'wdoor': { drawObject(c, { type: 'house', roof: o.roof || 0, x: o.roof || 0, y: 1 }, x, y, t, {}); if (o.snow) { c.fillStyle = '#f4faff'; P(c, [x - 13, y - 17, x, y - 27, x + 13, y - 17, x + 9, y - 15, x + 4, y - 18, x - 2, y - 14, x - 8, y - 17]); c.fill(); } const k = ex.color; E(c, x, y - 12, 4.4, 4.4); F(c, k || '#4a4258', 1.2); if (!k) { c.fillStyle = '#fff'; c.font = 'bold 7px sans-serif'; c.textAlign = 'center'; c.fillText('?', x, y - 9.5); } break; }
    case 'drift': c.save(); c.translate(x, y); c.rotate((o.tilt || 0) + (ex.calm ? 0 : 0)); c.scale(1.25, 1.25); drawObject(c, { type: 'house', roof: o.roof || 0, x: o.roof || 0, y: 1 }, 0, 0, t, {}); c.restore(); break;
    case 'hinge': { const f = Math.sin(t * 2.4) * 1.5; shade(c, x, g, 9); R(c, x - 8, g - 5, 16, 5, 1); F(c, '#5a5470'); c.save(); c.translate(x, y - 7 + f); c.globalAlpha = 0.25; c.fillStyle = '#7fe0d0'; E(c, 0, 0, 14, 19); c.fill(); c.globalAlpha = 1; P(c, [0, -17, 8, 0, 0, 14, -8, 0]); F(c, '#7fe0d0', 1.3); P(c, [0, -17, 0, 14, -8, 0]); F(c, '#b6f4ea', 0); for (const s of [-1, 1]) { L(c, [s * 2.6, -s * 6, s * 2.6, s * 5], INK, 1.7); L(c, [s * 2.6 - 2.4, s * 2.4, s * 2.6, s * 5.4, s * 2.6 + 2.4, s * 2.4], INK, 1.7); } c.restore(); break; }
    case 'rubble': {
      const w = (o.w || 2) * T, lx = o.lx != null ? o.lx : x - 12, ly = o.ly != null ? o.ly : y - 12;
      if (ex.next) { c.save(); c.setLineDash([4, 4]); c.lineWidth = 1.3; c.strokeStyle = ex.up ? 'rgba(255,240,150,0.95)' : 'rgba(70,20,20,0.55)'; R(c, ex.next[0] + 1, ex.next[1], w - 2, 11, 3); c.stroke(); c.restore(); }
      P(c, [lx + 1, ly, lx + w - 1, ly, lx + w - 5, ly + 9, lx + w * 0.62, ly + 14, lx + w * 0.3, ly + 11, lx + 5, ly + 13]); F(c, ex.color || '#9c3d24', 1.3); R(c, lx + 1.5, ly, w - 3, 4, 1); F(c, ex.top || '#d9744a', 0); L(c, [lx + w * 0.4, ly + 4, lx + w * 0.46, ly + 10], INK, 0.8); break;
    }
    case 'dial': { shade(c, x, g, 14); R(c, x - 5, y, 10, 11, 1); F(c, '#77808a'); E(c, x, y - 1, 13, 6); F(c, '#aab4ba'); const a = (ex.clock || 0) * TAU - 1.57; L(c, [x, y - 1, x + Math.cos(a) * 10, y - 1 + Math.sin(a) * 4.4], '#2a2036', 2); P(c, [x - 1.5, y - 1, x + 5, y - 1, x - 1.5, y - 12]); F(c, '#d9a93c', 0.9); break; }
  }
}
function kite(c, x, y, t) { L(c, [x, y + 9, x - 5 + Math.sin(t * 3) * 3, y + 17, x - 1, y + 23], '#fff', 1); P(c, [x, y - 11, x + 8, y - 1, x, y + 10, x - 8, y - 1]); F(c, '#ff9a3a'); P(c, [x, y - 11, x + 8, y - 1, x, y - 1]); F(c, '#ffd35c', 0); L(c, [x, y - 11, x, y + 10], INK, 0.8); }
function drum(c, x, y, col = '#d6455a') { R(c, x - 9, y - 6, 18, 14, 4); F(c, col); for (const k of [-6, 0, 6]) L(c, [x + k - 3, y - 3, x + k, y + 6, x + k + 3, y - 3], '#ffe9c0', 0.9); E(c, x, y - 6, 9, 3.8); F(c, '#fff1d8'); }
function drawKnot(c, o, x, y, t, ex) {
  const g = y + 11, live = !ex.calm;
  if (o.look === 'bell') { shade(c, x, g, 16); for (const k of [-15, 15]) { L(c, [x + k, g, x + k * 0.7, y - 34], INK, 5); L(c, [x + k, g, x + k * 0.7, y - 34], '#6b4a2f', 3.2); } R(c, x - 15, y - 38, 30, 5, 1); F(c, '#6b4a2f'); c.save(); c.translate(x, y - 33); c.rotate(live ? Math.sin(t * 4) * 0.16 : 0); c.beginPath(); c.moveTo(-14, 29); c.quadraticCurveTo(-10, 22, -9, 10); c.quadraticCurveTo(-8, 0, 0, 0); c.quadraticCurveTo(8, 0, 9, 10); c.quadraticCurveTo(10, 22, 14, 29); c.closePath(); F(c, '#d9a93c', 1.4); L(c, [-10, 23, 10, 23], '#8a6420', 1.6); E(c, 0, 31, 3, 3); F(c, '#8a6420'); c.restore(); if (live) for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; c.globalAlpha = (1 - k) * 0.6; c.strokeStyle = '#ffe9a0'; c.lineWidth = 2; E(c, x, y - 16, 16 + k * 26, 16 + k * 26); c.stroke(); } c.globalAlpha = 1; return; }
  if (o.look === 'drums') { shade(c, x, g, 26, 5); R(c, x - 27, y + 4, 54, 7, 2); F(c, '#6b4a5a'); (o.needs || []).forEach((k, i) => { const dx = -19.5 + i * 13; if (ex.has && ex.has(k)) { c.save(); c.translate(x + dx, y - 1 - (live ? 0 : Math.abs(Math.sin(t * 5 + i)) * 2)); c.scale(0.72, 0.72); drum(c, 0, 0, ['#7fb8ff', '#ff9ac0', '#ffb52e', '#6fc05a'][i % 4]); c.restore(); } else { c.setLineDash([2.5, 2.5]); c.strokeStyle = '#fff'; c.lineWidth = 1; E(c, x + dx, y - 1, 5, 5); c.stroke(); c.setLineDash([]); } }); return; }
  if (o.look === 'sun') { shade(c, x, g, 16); c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.arc(x, y - 14, 20, 0.75 * Math.PI, 2.25 * Math.PI); c.stroke(); c.strokeStyle = '#f2b84a'; c.lineWidth = 4.4; c.stroke(); for (let i = 0; i < 7; i++) { const a = Math.PI + i / 6 * Math.PI; L(c, [x + Math.cos(a) * 25, y - 14 + Math.sin(a) * 25, x + Math.cos(a) * 31, y - 14 + Math.sin(a) * 31], '#f2b84a', 2.6); } }
  else shade(c, x, g, 13);
  const s = live ? 1 + Math.sin(t * 3) * 0.06 : 0.9, yy = y - 13; c.save(); c.translate(x, yy + (live ? Math.sin(t * 2) * 2 : 0)); c.scale(s, s); c.globalAlpha = 0.25; c.fillStyle = live ? '#d77bff' : '#ffe9a0'; E(c, 0, 0, 20, 20); c.fill(); c.globalAlpha = 1;
  for (let i = 0; i < 3; i++) { c.save(); c.rotate(i * 1.047 + (live ? t * (0.5 + i * 0.25) : 0)); E(c, 0, 0, 13, 5.2); c.strokeStyle = INK; c.lineWidth = 4.6; c.stroke(); c.strokeStyle = live ? ['#d77bff', '#7fe0d0', '#ffe07a'][i] : '#ffe9a0'; c.lineWidth = 2.6; c.stroke(); c.restore(); } E(c, 0, 0, 3.4, 3.4); F(c, '#fff', 0.8); c.restore();
}
function bubble(c, text, x, y) {
  c.font = 'bold 7px sans-serif'; c.textAlign = 'center'; const words = text.split(' '), rows = ['']; for (const w of words) { const q = rows[rows.length - 1]; if (q && c.measureText(q + ' ' + w).width > 84) rows.push(w); else rows[rows.length - 1] = q ? q + ' ' + w : w; }
  const w = Math.max(...rows.map(r => c.measureText(r).width)) + 9, h = rows.length * 8.6 + 5; P(c, [x - 3, y - 1, x + 3, y - 1, x, y + 4]); F(c, '#fffaf0', 0.8); R(c, x - w / 2, y - h, w, h, 4); F(c, '#fffaf0', 0.9); P(c, [x - 2.4, y - 1.6, x + 2.4, y - 1.6, x, y + 2]); F(c, '#fffaf0', 0); c.fillStyle = '#2b2030'; rows.forEach((r, i) => c.fillText(r, x, y - h + 9.4 + i * 8.6));
}
export const nextRubble = (o, sec) => { const a = rubbleAt(o, sec), b = rubbleAt(o, sec + 1); return { next: b, up: b[1] < a[1] }; };

// ---------- the sky and the air of each town ----------
export function townSky(c, W, H, kind, cx, cy, t) {
  const g = c.createLinearGradient(0, 0, 0, H), S = { hollow: ['#1a1430', '#3a2a5c', '#1a1430'], falling: ['#ff9a5a', '#ffc08a', '#ffe0a8'] }[kind]; if (!S) return false;
  S.forEach((q, i) => g.addColorStop(i / 2, q)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (kind === 'falling') { c.fillStyle = '#fff3c0'; E(c, W * 0.72 - cx * 0.04, 92 - cy * 0.03, 34, 34); c.fill(); for (const [k, base, col] of [[0.12, 214, '#e98a5a'], [0.24, 240, '#c9623c']]) { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 16; x += 16) { const q = Math.floor((x + cx * k) / 58); c.lineTo(x, base - (q * 37 % 46) - cy * k * 0.25 + 30); } c.lineTo(W, H); c.fillStyle = col; c.fill(); } c.fillStyle = 'rgba(120,45,25,0.55)'; for (let i = 0; i < 26; i++) { const x = (((i * 83 - cx * 0.3) % W) + W) % W, y = (((i * 47 - cy * 0.3) % H) + H) % H; c.fillRect(x, y, 2 + i % 3, 2 + i % 2); } } // dust that hangs still
  else { for (let i = 0; i < 9; i++) { const x = (((i * 71 - cx * 0.2) % (W + 60)) + W + 60) % (W + 60) - 30, h = 34 + i * 13 % 26; c.fillStyle = 'rgba(20,14,40,0.55)'; for (const s of [0, 1]) { const y = s ? 0 : H; P(c, [x - 17, y, x - 17, y + (s ? h : -h), x, y + (s ? h + 16 : -h - 16), x + 17, y + (s ? h : -h), x + 17, y]); c.fill(); } } c.strokeStyle = 'rgba(150,200,255,0.4)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 44; i++) { const x = (((i * 71.3 - cx * 0.6) % W) + W) % W, y = H - (i * 37.9 + t * 210) % H; c.moveTo(x, y); c.lineTo(x + 1.5, y - 7); } c.stroke(); } // rain that falls up
  return true;
}
export function townAir(c, W, H, G, t) {
  const { scene, p, calm } = G, m = scene.map, a = areaAt(m, Math.floor(p.x / T), Math.floor((p.y - 4) / T)) || {};
  if (scene.era === 'then') { c.fillStyle = 'rgba(255,205,120,0.13)'; c.fillRect(0, 0, W, H); }
  if (a.tint) { c.fillStyle = a.tint; c.fillRect(0, 0, W, H); }
  if (a.air === 'snow') { c.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 46; i++) { E(c, (i * 97.13 + t * (6 + i % 4 * 3)) % W, (i * 53.7 + t * (22 + i % 5 * 7)) % H, 0.9 + (i % 3) * 0.4, 0.9 + (i % 3) * 0.4); c.fill(); } }
  if (a.air === 'leaves' || a.air === 'petals') { c.fillStyle = a.air === 'leaves' ? 'rgba(224,112,42,0.9)' : 'rgba(255,190,215,0.95)'; for (let i = 0; i < 18; i++) { E(c, (i * 97.1 + t * (14 + i % 4 * 5)) % (W + 20) - 10, (i * 61.7 + t * (11 + i % 3 * 5) + Math.sin(t * 1.6 + i) * 9) % H, 2.6, 1.2, t * 2 + i); c.fill(); } }
  const pill = (s, hot) => { c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(20,16,36,0.72)'; R(c, W / 2 - 34, 40, 68, 24, 9); c.fill(); c.fillStyle = hot ? '#ff9a8a' : '#fff'; c.fillText(s, W / 2, 57); };
  if (m.loop && !calm) { const n = Math.max(0, Math.ceil(m.loop - scene.loopT)); pill('0:' + String(Math.min(59, n)).padStart(2, '0'), n <= 10); }
  else if (m.then) pill(scene.era === 'then' ? 'THEN' : 'NOW');
  if (scene.warp > 0) { c.fillStyle = `rgba(235,210,255,${Math.min(1, scene.warp * 2)})`; c.fillRect(0, 0, W, H); }
}
