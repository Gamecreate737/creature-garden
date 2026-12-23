// Shared drawing code. The game and the Studio both use this file,
// so anything you see in the Studio preview is exactly what the game draws.
import { drawRip, drawOpening, drawTrap, TRAPS } from './rifts.js';
import { drawPickup } from './gear.js';
export const TILE = 24;

let S = { outline: 1, outlineColor: '#1a1a2a', shade: true, round: 0.4, palette: {} };
let BASE = S;
export function setStyle(s) { BASE = s; S = s; }
// A place's theme swaps some of the style's colors (cave, lake...) without changing the art style.
export function setTheme(colors) { S = colors ? { ...BASE, palette: { ...BASE.palette, ...colors } } : BASE; }
export function getStyle() { return S; }

export function hexToRgb(h) {
  h = String(h || '#000').replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgb(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgb(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export const lighten = (c, t) => mix(c, '#ffffff', t);
export const darken = (c, t) => mix(c, '#000000', t);

function hash(x, y) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function stroke(ctx, w = 1) {
  if (S.outline > 0) { ctx.lineWidth = S.outline * w; ctx.strokeStyle = S.outlineColor; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, r)); }
function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function ell(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); }
function star(ctx, x, y, r, n = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + i * Math.PI / n, rad = i % 2 ? r * inner : r;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
}

// ---------- ground tiles ----------
// Inside a tear the back wall is left out, so the other world's sky shows through.
let airClear = false;
export function setAir(clear) { airClear = clear; }
export function drawTile(ctx, ch, tx, ty, t = 0, side = false) {
  const P = S.palette, x = tx * TILE, y = ty * TILE, h = hash(tx, ty), T = TILE;
  const fill = c => { ctx.fillStyle = c; ctx.fillRect(x, y, T + 0.6, T + 0.6); };
  if (side && 'bncm'.includes(ch)) {
    if (!airClear) fill(darken(P.wall, 0.55));
    if (ch === 'b' || ch === 'n') { const c = ch === 'b' ? P.gateLight : P.gateShadow; ctx.globalAlpha = 0.55 + Math.sin(t * 3 + tx) * 0.15; ctx.fillStyle = c; ctx.fillRect(x, y, T + 0.6, 7); ctx.globalAlpha = 0.9; ctx.fillStyle = lighten(c, 0.5); ctx.fillRect(x, y, T + 0.6, 2); ctx.globalAlpha = 0.18; ctx.fillStyle = c; ctx.fillRect(x, y + 7, T + 0.6, T - 7); ctx.globalAlpha = 1; }
    else if (ch === 'c') { ctx.fillStyle = lighten(P.wall, 0.25); ctx.fillRect(x, y, T + 0.6, 10); ctx.strokeStyle = darken(P.wall, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 5, y); ctx.lineTo(x + 9, y + 6); ctx.lineTo(x + 6, y + 10); ctx.moveTo(x + 16, y); ctx.lineTo(x + 14, y + 5); ctx.lineTo(x + 19, y + 10); ctx.stroke(); ctx.fillStyle = darken(P.wall, 0.2); for (let i = 0; i < 3; i++) ctx.fillRect(x + 3 + i * 8, y + 10, 3, 2 + (i % 2) * 2); }
    else { ctx.fillStyle = '#e9d9b0'; ctx.fillRect(x + 9, y + 10, 6, T - 10); ctx.fillStyle = '#e0508a'; ctx.beginPath(); ctx.ellipse(x + T / 2, y + 10, 12, 9 + Math.sin(t * 5 + tx) * 0.8, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx, 0.8); ctx.fillStyle = '#fff'; circ(ctx, x + 7, y + 6, 1.8); ctx.fill(); circ(ctx, x + 14, y + 4, 2.2); ctx.fill(); circ(ctx, x + 19, y + 7, 1.4); ctx.fill(); }
    return;
  }
  if (side && '.,rdu^'.includes(ch)) { // side-view levels: open tiles are air in front of a back wall
    if (!airClear) fill(darken(P.wall, 0.55));
    if (h > 0.78 && !airClear) { ctx.fillStyle = darken(P.wall, 0.62); ctx.fillRect(x + 3 + h * 8, y + 5 + hash(ty, tx) * 10, 7, 3); }
    if (ch === 'r') { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x, y, T + 0.6, T + 0.6); }
    if (ch === 'u') { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) { const yy = y + (((i * 9 + h * 20 - t * 40) % T) + T) % T; ctx.beginPath(); ctx.moveTo(x + 5 + i * 7, yy); ctx.lineTo(x + 5 + i * 7, Math.max(y, yy - 6)); ctx.stroke(); } }
    if (ch === '^') { ctx.fillStyle = lighten(P.wall, 0.45); for (let i = 0; i < 3; i++) { poly(ctx, [x + i * 8, y + T, x + 4 + i * 8, y + T - 12, x + 8 + i * 8, y + T]); ctx.fill(); stroke(ctx, 0.7); } }
    return;
  }
  if (ch === 'x') { // a cracked block the shadow spirit can break
    fill(P.block); ctx.strokeStyle = darken(P.block, 0.5); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 4, y + 3); ctx.lineTo(x + 11, y + 10); ctx.lineTo(x + 7, y + 16); ctx.lineTo(x + 14, y + 21); ctx.moveTo(x + 20, y + 4); ctx.lineTo(x + 15, y + 12); ctx.stroke();
    ctx.strokeRect(x + 0.6, y + 0.6, T - 1.2, T - 1.2); return;
  }
  if (ch === '~') {
    fill(P.water); ctx.strokeStyle = P.waterAlt; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const yy = y + 7 + i * 11, off = Math.sin(t * 1.4 + tx * 1.7 + ty + i * 2) * 3;
      ctx.beginPath(); ctx.moveTo(x + 5 + off, yy); ctx.quadraticCurveTo(x + 10 + off, yy - 3, x + 15 + off, yy); ctx.stroke();
    }
    return;
  }
  if (ch === 'o') { // chasm: only a flyer can carry you over
    fill(darken(P.wall, 0.78)); ctx.fillStyle = darken(P.wall, 0.62);
    circ(ctx, x + 5 + h * 12, y + 6 + hash(ty, tx) * 12, 2.2); ctx.fill();
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 2 + tx + ty); ctx.fillStyle = P.portal; circ(ctx, x + 16 - h * 8, y + 15 - hash(ty, tx) * 6, 1); ctx.fill(); ctx.globalAlpha = 1;
    return;
  }
  if (ch === 'B') { // an old trunk to walk across
    fill(P.water); ctx.fillStyle = '#7a5434'; ctx.fillRect(x, y, T + 0.6, T + 0.6); ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + 4 + i * 8, y + 1); ctx.quadraticCurveTo(x + 5 + i * 8 + h * 3, y + 12, x + 4 + i * 8, y + 23); ctx.stroke(); } if (h > 0.6) { ctx.fillStyle = '#7fb26c'; ell(ctx, x + 7 + h * 6, y + 10, 5, 3); ctx.fill(); }
    return;
  }
  if (ch === 'V' || ch === 'W') { // nothing at all: the gap between floating islands. W is the edge just south of an island, with its rock hanging down
    fill('#241a3e'); ctx.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { ctx.globalAlpha = 0.35 + 0.5 * hash(tx + i, ty); ctx.fillRect(x + 2 + hash(tx, ty + i) * 19, y + (ch === 'W' ? 19 : 2) + hash(tx + i * 3, ty) * (ch === 'W' ? 3 : 19), 1.3, 1.3); } ctx.globalAlpha = 1;
    if (ch === 'W') { ctx.fillStyle = darken(P.wall, 0.15); poly(ctx, [x, y, x + T + 0.6, y, x + T - 2, y + 9 + h * 5, x + 15, y + 18 + h * 5, x + 8, y + 12 + h * 7, x + 2, y + 16]); ctx.fill(); ctx.fillStyle = P.wallTop; ctx.fillRect(x, y, T + 0.6, 4); }
    return;
  }
  if (ch === 'v') { // vine wall: only a climber can pull you up
    ctx.fillStyle = darken(P.wall, 0.25); ctx.fillRect(x, y, T + 0.6, T + 0.6);
    ctx.strokeStyle = P.tree; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const vx = x + 4 + i * 8; ctx.beginPath(); ctx.moveTo(vx, y); ctx.bezierCurveTo(vx + 4, y + 8, vx - 4, y + 16, vx, y + T); ctx.stroke(); }
    ctx.fillStyle = lighten(P.tree, 0.25); for (let i = 0; i < 4; i++) { ell(ctx, x + 3 + hash(tx + i, ty) * 18, y + 3 + hash(tx, ty + i + 3) * 18, 2.2, 1.3, i); ctx.fill(); }
    return;
  }
  if (ch === '=') {
    fill(P.path); ctx.fillStyle = darken(P.path, 0.13);
    circ(ctx, x + 4 + h * 15, y + 5 + hash(ty, tx) * 14, 1.5); ctx.fill();
    return;
  }
  fill((tx + ty) % 2 ? P.grass : P.grassAlt);
  if (ch === '.') {
    if (h > 0.72) {
      ctx.strokeStyle = darken(P.grass, 0.18); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      const gx = x + 6 + h * 9, gy = y + 10 + hash(ty, tx) * 9;
      ctx.beginPath(); ctx.moveTo(gx - 2, gy); ctx.lineTo(gx - 3, gy - 4); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy - 5);
      ctx.moveTo(gx + 2, gy); ctx.lineTo(gx + 3, gy - 4); ctx.stroke();
    }
    return;
  }
  if (ch === '"') { // tall grass
    ctx.fillStyle = darken(P.grass, 0.14); ctx.fillRect(x, y, T + 0.6, T + 0.6); ctx.strokeStyle = P.tree; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const gx = x + 2 + i * 2.9, gy = y + 12 + (i % 2) * 10; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + ((i * 5 + tx) % 5) - 2, gy - 9 - (i * 3 + ty) % 4); ctx.stroke(); }
    return;
  }
  if (ch === '_') { // a ledge: hop down it going south
    ctx.fillStyle = darken(P.path, 0.45); ctx.fillRect(x, y + 9, T + 0.6, 11); ctx.fillStyle = darken(P.path, 0.25); ctx.fillRect(x, y + 9, T + 0.6, 4);
    ctx.fillStyle = lighten(P.grass, 0.3); ctx.fillRect(x, y + 6.5, T + 0.6, 3); ctx.strokeStyle = darken(P.path, 0.6); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 6 + h * 5, y + 13); ctx.lineTo(x + 5 + h * 5, y + 19); ctx.moveTo(x + 17, y + 13); ctx.lineTo(x + 18, y + 19); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, y + 20, T + 0.6, 4);
    return;
  }
  if (ch === ',') {
    for (let i = 0; i < 3; i++) {
      const fx = x + 4 + hash(tx + i * 7, ty) * 16, fy = y + 4 + hash(tx, ty + i * 5 + 1) * 16;
      ctx.fillStyle = i % 2 ? P.flower : lighten(P.flower, 0.6); circ(ctx, fx, fy, 2.1); ctx.fill();
      ctx.fillStyle = '#ffe58a'; circ(ctx, fx, fy, 0.8); ctx.fill();
    }
    return;
  }
  if (ch === '#') {
    if (side) fill(darken(P.wall, 0.42));
    ctx.fillStyle = P.wall; rr(ctx, x + 0.5, y + 0.5, T - 1, T - 1, S.round * 5); ctx.fill(); stroke(ctx);
    ctx.fillStyle = P.wallTop; rr(ctx, x + 2.5, y + 2, T - 5, 9, S.round * 4); ctx.fill();
    return;
  }
  if (ch === 'T') {
    ctx.fillStyle = P.trunk; rr(ctx, x + 9.5, y + 14, 5, 9, 1); ctx.fill(); stroke(ctx);
    ctx.fillStyle = P.tree; circ(ctx, x + 12, y + 10, 9.5); ctx.fill(); stroke(ctx);
    if (S.shade) { ctx.fillStyle = lighten(P.tree, 0.22); circ(ctx, x + 9, y + 7, 4); ctx.fill(); }
    return;
  }
  if (ch === 'L' || ch === 'S') {
    const c = ch === 'L' ? P.gateLight : P.gateShadow;
    ctx.fillStyle = darken(c, 0.45); rr(ctx, x + 1, y + 19, T - 2, 4, 2); ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = 0.55 + 0.4 * Math.sin(t * 3 + i + tx);
      ctx.fillStyle = c; rr(ctx, x + 3 + i * 5.4, y + 2, 3, 19, 1.5); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- food and animals ----------
// A medal (gold, silver or bronze, on a ribbon) or a trophy cup. x, y is its middle.
export const AWARD_COLORS = { trophy: '#f2c230', gold: '#f2c230', silver: '#c9d0da', bronze: '#c98a4b' };
export function drawAward(ctx, tier, x, y, s = 1, ribbon = '#d6455a', t = 0) {
  const c = AWARD_COLORS[tier] || AWARD_COLORS.gold;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (tier === 'trophy') {
    ctx.fillStyle = '#7a4a2b'; rr(ctx, -4.5, 5, 9, 3, 1); ctx.fill(); stroke(ctx, 0.8);
    ctx.fillStyle = darken(c, 0.15); ctx.fillRect(-1.2, 1, 2.4, 4.5);
    ctx.strokeStyle = darken(c, 0.2); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-5, -3, 2.6, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke(); ctx.beginPath(); ctx.arc(5, -3, 2.6, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-5.5, -7); ctx.lineTo(5.5, -7); ctx.quadraticCurveTo(5, 1.5, 0, 2); ctx.quadraticCurveTo(-5, 1.5, -5.5, -7); ctx.closePath(); ctx.fill(); stroke(ctx, 0.9);
    ctx.fillStyle = ribbon; star(ctx, 0, -3, 2.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-3.8, -6, 1.2, 4);
  } else {
    ctx.fillStyle = ribbon; poly(ctx, [-3.6, -8, -0.6, -8, 1, -1, -1.5, -1]); ctx.fill(); poly(ctx, [3.6, -8, 0.6, -8, -1, -1, 1.5, -1]); ctx.fill();
    ctx.fillStyle = c; circ(ctx, 0, 2, 4.2); ctx.fill(); stroke(ctx, 0.9);
    ctx.fillStyle = darken(c, 0.22); star(ctx, 0, 2, 2.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; circ(ctx, -1.5, 0.4, 0.9); ctx.fill();
  }
  if (t) { ctx.globalAlpha = 0.5 + Math.sin(t * 7) * 0.5; ctx.fillStyle = '#fff'; star(ctx, 5.5, -7.5, 2, 4, 0.3); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
}
export function drawItem(ctx, item, x, y, t = 0, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const c = item.color || '#ffffff';
  switch (item.icon) {
    case 'berry':
      ctx.fillStyle = c; for (const [bx, by] of [[-2.5, 1], [2.5, 1], [0, -2.5]]) { circ(ctx, bx, by, 3); ctx.fill(); stroke(ctx); }
      ctx.fillStyle = '#3fa34d'; ell(ctx, 2, -5.5, 2.6, 1.3, -0.5); ctx.fill(); break;
    case 'root':
      ctx.fillStyle = c; poly(ctx, [-3.5, -2, 3.5, -2, 0, 6]); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#49c96b'; ell(ctx, -2, -4.5, 1.4, 3, -0.4); ctx.fill(); ell(ctx, 2, -4.5, 1.4, 3, 0.4); ctx.fill(); break;
    case 'leaf':
      ctx.strokeStyle = darken(c, 0.3); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1, 6); ctx.stroke();
      ctx.fillStyle = c; for (const a of [-2.2, -0.9, 0.4]) { circ(ctx, Math.cos(a) * 3, Math.sin(a) * 3 - 0.5, 2.8); ctx.fill(); stroke(ctx); } break;
    case 'star':
      ctx.fillStyle = c; star(ctx, 0, 0, 6.5); ctx.fill(); stroke(ctx);
      if (S.shade) { ctx.fillStyle = lighten(c, 0.5); circ(ctx, -1, -1, 1.5); ctx.fill(); } break;
    case 'hare': {
      const hop = Math.abs(Math.sin(t * 5)) * 1.2;
      ctx.translate(0, -hop);
      ctx.fillStyle = c; ell(ctx, -3.6, -6, 1.2, 3.6, -0.15); ctx.fill(); stroke(ctx); ell(ctx, -1.2, -6.4, 1.2, 3.6, 0.15); ctx.fill(); stroke(ctx);
      ell(ctx, 1, 1.5, 5, 3.6); ctx.fill(); stroke(ctx); circ(ctx, -3, -1.5, 3); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#ffffff'; circ(ctx, 6, 1, 1.5); ctx.fill();
      ctx.fillStyle = '#1b2233'; circ(ctx, -4, -2, 0.7); ctx.fill(); break;
    }
    case 'otter':
      ctx.strokeStyle = darken(c, 0.15); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(5, 2); ctx.quadraticCurveTo(9, 2 + Math.sin(t * 4) * 2, 9, -2); ctx.stroke();
      ctx.fillStyle = c; ell(ctx, 0.5, 1.5, 6, 3); ctx.fill(); stroke(ctx); circ(ctx, -5, -1, 3); ctx.fill(); stroke(ctx);
      ctx.fillStyle = lighten(c, 0.45); ell(ctx, -5.6, 0, 1.6, 1.2); ctx.fill();
      ctx.fillStyle = '#1b2233'; circ(ctx, -5.6, -2, 0.7); ctx.fill(); break;
    case 'gecko':
      ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); for (const [lx, ly] of [[-2.5, -1], [-2.5, 1], [2, -1], [2, 1]]) { ctx.moveTo(lx, 0); ctx.lineTo(lx + (ly < 0 ? -1 : 1), ly * 4.5); } ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, 0); ctx.quadraticCurveTo(8, Math.sin(t * 5) * 3, 9, 3); ctx.stroke();
      ctx.fillStyle = c; ell(ctx, 0, 0, 5, 2.4); ctx.fill(); stroke(ctx); circ(ctx, -5.5, 0, 2.5); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#1b2233'; circ(ctx, -6.2, -1, 0.6); ctx.fill(); circ(ctx, -6.2, 1, 0.6); ctx.fill(); break;
    case 'fox':
      ctx.fillStyle = c; poly(ctx, [4, 1, 10, -3 + Math.sin(t * 4) * 1.5, 9, 3]); ctx.fill(); stroke(ctx); ctx.fillStyle = '#fff'; circ(ctx, 9.3, 0, 1.3); ctx.fill();
      ctx.fillStyle = c; ell(ctx, 0.5, 1.5, 5.5, 3.2); ctx.fill(); stroke(ctx); poly(ctx, [-8, -1, -3, -4, -3, 2]); ctx.fill(); stroke(ctx); poly(ctx, [-5.5, -3.5, -4.8, -7.5, -3, -4]); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#fff'; poly(ctx, [-8, -1, -5, 0, -4, 1.8]); ctx.fill(); ctx.fillStyle = '#1b2233'; circ(ctx, -5, -2, 0.7); ctx.fill(); break;
    case 'seal':
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-6, 3); ctx.quadraticCurveTo(-7, -6, -2, -5); ctx.quadraticCurveTo(4, -2, 8, 2 + Math.sin(t * 4)); ctx.lineTo(9, 4); ctx.closePath(); ctx.fill(); stroke(ctx);
      ctx.fillStyle = darken(c, 0.2); poly(ctx, [7, 2, 11, 0, 10, 4]); ctx.fill(); ell(ctx, -1, 3.5, 3, 1.2, 0.3); ctx.fill();
      ctx.fillStyle = '#1b2233'; circ(ctx, -4.6, -2.6, 0.8); ctx.fill(); circ(ctx, -6.6, -1, 0.6); ctx.fill(); break;
    case 'goat':
      ctx.strokeStyle = darken(c, 0.4); ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); for (const lx of [-2.5, -0.5, 3, 5]) { ctx.moveTo(lx, 3); ctx.lineTo(lx, 7); } ctx.stroke();
      ctx.fillStyle = c; ell(ctx, 1.5, 1, 5.5, 3.4); ctx.fill(); stroke(ctx); circ(ctx, -4.5, -2.5, 2.8); ctx.fill(); stroke(ctx);
      ctx.strokeStyle = '#7a6a55'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-3.2, -5.5, 2.6, Math.PI, Math.PI * 1.9); ctx.stroke(); ctx.fillStyle = c; poly(ctx, [-5.5, -0.5, -4.5, 2.5, -3.8, -0.3]); ctx.fill();
      ctx.fillStyle = '#1b2233'; circ(ctx, -5.2, -3, 0.7); ctx.fill(); break;
    case 'owl': {
      ctx.translate(0, Math.sin(t * 3) * 1.2 - 2);
      const fl = Math.sin(t * 7) * 2; ctx.fillStyle = darken(c, 0.2); poly(ctx, [-3, 0, -9, -1 - fl, -4, 4]); ctx.fill(); poly(ctx, [3, 0, 9, -1 - fl, 4, 4]); ctx.fill();
      ctx.fillStyle = c; ell(ctx, 0, 0.5, 4.2, 5.2); ctx.fill(); stroke(ctx); poly(ctx, [-4, -3.5, -3.2, -7, -1.5, -4.5]); ctx.fill(); poly(ctx, [4, -3.5, 3.2, -7, 1.5, -4.5]); ctx.fill();
      ctx.fillStyle = '#fff3c4'; circ(ctx, -1.8, -1.5, 1.7); ctx.fill(); circ(ctx, 1.8, -1.5, 1.7); ctx.fill(); ctx.fillStyle = '#1b2233'; circ(ctx, -1.8, -1.5, 0.8); ctx.fill(); circ(ctx, 1.8, -1.5, 0.8); ctx.fill();
      ctx.fillStyle = '#e0a030'; poly(ctx, [-0.8, -0.2, 0.8, -0.2, 0, 1.4]); ctx.fill(); break;
    }
    case 'swallow': {
      const flap = Math.sin(t * 9) * 3;
      ctx.translate(0, Math.sin(t * 3) * 1.5 - 3);
      ctx.fillStyle = darken(c, 0.15); poly(ctx, [0, 0, -8, -2 - flap, -3, 2]); ctx.fill(); poly(ctx, [0, 0, 8, -2 - flap, 3, 2]); ctx.fill();
      poly(ctx, [-1.4, 3, -3, 8, 0, 5.5, 3, 8, 1.4, 3]); ctx.fill();
      ctx.fillStyle = c; ell(ctx, 0, 0.5, 2.6, 4); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#ffffff'; ell(ctx, 0, 1.5, 1.3, 2); ctx.fill();
      ctx.fillStyle = '#1b2233'; circ(ctx, -1, -2, 0.6); ctx.fill(); circ(ctx, 1, -2, 0.6); ctx.fill(); break;
    }
    default:
      ctx.fillStyle = c; circ(ctx, 0, 0, 5); ctx.fill(); stroke(ctx);
  }
  ctx.restore();
}

// ---------- things placed on maps ----------
// The newer bad guys. Each gets (ctx, x, y, time, its kind, body color, pulse, its live state).
const eyes = (ctx, x, y, gap = 2.2, r = 1.1, c = '#ffd84a') => { ctx.fillStyle = c; circ(ctx, x - gap, y, r); ctx.fill(); circ(ctx, x + gap, y, r); ctx.fill(); };
const NEWSHAPES = {
  beetle(ctx, x, y, t, E, col, pul) {
    ctx.strokeStyle = darken(E.color, 0.5); ctx.lineWidth = 1.3; ctx.beginPath(); for (const sg of [-1, 1]) for (const k of [-3, 1, 5]) { ctx.moveTo(x + sg * 6, y + k); ctx.lineTo(x + sg * 11, y + k + 3 + Math.sin(t * 9 + k) * 1); } ctx.stroke();
    ctx.fillStyle = col; ell(ctx, x, y + 1, 9 * pul, 10 * pul); ctx.fill(); stroke(ctx);
    ctx.strokeStyle = darken(E.color, 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 10); ctx.stroke();
    ctx.globalAlpha *= 0.75; ctx.fillStyle = '#ffffff'; ell(ctx, x - 3.5, y - 3, 2.2, 4.5, 0.35); ctx.fill(); ctx.globalAlpha /= 0.75; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y + 1, 7, -1.1, -0.2); ctx.stroke();
    ctx.fillStyle = darken(E.color, 0.45); circ(ctx, x, y - 9, 3.2); ctx.fill(); eyes(ctx, x, y - 9.5, 1.5, 0.8);
  },
  shade(ctx, x, y, t, E, col) {
    const a = ctx.globalAlpha; ctx.globalAlpha = a * 0.82; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 8, y - 2);
    ctx.quadraticCurveTo(x - 8, y - 12, x, y - 12); ctx.quadraticCurveTo(x + 8, y - 12, x + 8, y - 2);
    for (let i = 0; i <= 4; i++) ctx.lineTo(x + 8 - i * 4, y + 6 + (i % 2 ? 4 : 0) + Math.sin(t * 6 + i) * 1.5); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = a; eyes(ctx, x, y - 5, 2.8, 1.5, '#e9dcff');
  },
  burrower(ctx, x, y, t, E, col, pul, o) {
    if (o.buried) { const sh = o.st === 'rise' ? Math.sin(t * 50) * 1.5 : 0; ctx.fillStyle = '#7a5a3a'; ctx.beginPath(); ctx.ellipse(x + sh, y + 8, 8, 4.5, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#5e4429'; for (let i = 0; i < 3; i++) circ(ctx, x - 5 + i * 5 + sh, y + 6 - (i % 2) * 2, 1.2), ctx.fill(); if (o.st === 'rise') { ctx.fillStyle = '#c0453a'; ctx.globalAlpha *= 0.5 + 0.5 * Math.sin(t * 30); circ(ctx, x, y + 4, 11); ctx.fill(); ctx.globalAlpha = 1; } return; }
    ctx.fillStyle = '#7a5a3a'; ell(ctx, x, y + 9, 10, 3); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 8, 7.5 * pul, 15, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#f0d8c0'; ell(ctx, x, y - 1, 2.6, 1.8); ctx.fill(); eyes(ctx, x, y - 4, 2.6, 0.9, '#1b1b24');
    ctx.fillStyle = '#e9e1d0'; for (const sg of [-1, 1]) { poly(ctx, [x + sg * 7, y + 3, x + sg * 12, y + 1, x + sg * 11, y + 6]); ctx.fill(); }
  },
  blob(ctx, x, y, t, E, col) {
    const k = E.size || 1, w = Math.sin(t * 7) * 1.2 * k; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 8, (10 + w) * k, (15 - w) * k, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.globalAlpha *= 0.6; ctx.fillStyle = '#ffffff'; ell(ctx, x - 3.5 * k, y - 1 * k, 2 * k, 3 * k, 0.4); ctx.fill(); ctx.globalAlpha = 1; eyes(ctx, x, y + 2 - 2 * k, 2.6 * k, 1.1 * k, '#1b2a22');
    if (!E.size) { ctx.strokeStyle = darken(E.color, 0.3); ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 8); ctx.stroke(); ctx.setLineDash([]); }
  },
  snatcher(ctx, x, y, t, E, col, pul, o) {
    const run = o.st === 'flee' ? Math.sin(t * 22) * 2 : 0, full = o.loot > 0;
    ctx.fillStyle = full ? '#d9b25a' : '#8a7a5a'; circ(ctx, x + 6, y + 1 + run * 0.3, full ? 6.5 : 4.5); ctx.fill(); stroke(ctx); if (full) { ctx.fillStyle = '#f2c230'; circ(ctx, x + 6, y - 4, 1.6); ctx.fill(); }
    ctx.fillStyle = col; ell(ctx, x - 2, y + 2, 6.5 * pul, 7.5 * pul); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#2a2533'; ctx.fillRect(x - 8, y - 2.5, 12, 3.4); eyes(ctx, x - 2.5, y - 0.8, 2.2, 0.9, '#ffffff');
    ctx.strokeStyle = darken(E.color, 0.4); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 4, y + 8); ctx.lineTo(x - 5 - run, y + 11); ctx.moveTo(x, y + 8); ctx.lineTo(x + 1 + run, y + 11); ctx.stroke();
  },
  jaw(ctx, x, y, t, E, col, pul, o) {
    const open = o.showT > 0 ? 5 : 2 + Math.sin(t * 3) * 0.8;
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 4 - open * 0.5, 11, 7, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = darken(E.color, 0.25); ctx.beginPath(); ctx.ellipse(x, y + 4 + open * 0.5, 11, 5, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#ffffff'; for (let i = -4; i <= 4; i += 2) { poly(ctx, [x + i * 2 - 1.6, y + 4 - open * 0.5, x + i * 2 + 1.6, y + 4 - open * 0.5, x + i * 2, y + 7 - open * 0.5]); ctx.fill(); }
    eyes(ctx, x, y - 1 - open * 0.5, 4, 1.3, '#ffe27a'); ctx.strokeStyle = darken(E.color, 0.3); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 3 - open * 0.5); ctx.quadraticCurveTo(x + 5, y - 16, x, y - 14); ctx.stroke();
    ctx.fillStyle = '#f2c230'; circ(ctx, x, y - 14, 2.6 + Math.sin(t * 5) * 0.5); ctx.fill();
  },
  bell(ctx, x, y, t, E, col, pul, o) {
    const sw = o.ring > 0 ? Math.sin(t * 40) * 0.5 : Math.sin(t * 2) * 0.08;
    ctx.fillStyle = '#6b4a8a'; ell(ctx, x - 3, y + 3, 5.5 * pul, 7 * pul); ctx.fill(); stroke(ctx); eyes(ctx, x - 3, y, 1.9, 0.9);
    ctx.save(); ctx.translate(x + 6, y - 6); ctx.rotate(sw); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-5, 7); ctx.quadraticCurveTo(-5, -4, 0, -4); ctx.quadraticCurveTo(5, -4, 5, 7); ctx.closePath(); ctx.fill(); stroke(ctx); ctx.fillStyle = darken(E.color, 0.35); circ(ctx, 0, 8, 1.6); ctx.fill(); ctx.restore();
    if (o.ring > 0) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 1.2; ctx.globalAlpha *= o.ring * 2; for (const r of [11, 16]) { ctx.beginPath(); ctx.arc(x + 6, y - 3, r * (1.5 - o.ring), -1.2, 0.4); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 6, y - 3, r * (1.5 - o.ring), 2.2, 3.6); ctx.stroke(); } ctx.globalAlpha = 1; }
  },
  guard(ctx, x, y, t, E, col, pul, o) {
    ctx.fillStyle = col; ell(ctx, x, y + 2, 7.5 * pul, 8.5 * pul); ctx.fill(); stroke(ctx); ctx.fillStyle = darken(E.color, 0.35); ctx.beginPath(); ctx.ellipse(x, y - 3, 7, 5, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
    const a = o.fa || 0; eyes(ctx, x + Math.cos(a) * 2.5, y + Math.sin(a) * 1.5, 2, 0.9);
    ctx.save(); ctx.translate(x + Math.cos(a) * 9, y + 2 + Math.sin(a) * 8); ctx.rotate(a); ctx.fillStyle = '#c9d0da'; rr(ctx, -2, -9, 4.5, 18, 2); ctx.fill(); stroke(ctx, 1.1); ctx.fillStyle = '#f2c230'; circ(ctx, 0.3, 0, 1.6); ctx.fill(); ctx.restore();
  },
  urchin(ctx, x, y, t, E, col, pul, o) {
    const k = 1 + (o.swellK || 0) * 0.75, r = 6.5 * k; ctx.strokeStyle = darken(E.color, 0.4); ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + t * 0.6; ctx.moveTo(x + Math.cos(a) * r, y + 1 + Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * (r + 4.5 * k), y + 1 + Math.sin(a) * (r + 4.5 * k)); } ctx.stroke();
    ctx.fillStyle = o.st === 'swell' && Math.floor(t * 14) % 2 ? '#ffffff' : col; circ(ctx, x, y + 1, r); ctx.fill(); stroke(ctx); eyes(ctx, x, y, 2.4 * k, 1.1, '#2a1b12');
    if (o.st === 'rest') { ctx.strokeStyle = '#2a1b12'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 2, y + 4); ctx.lineTo(x + 2, y + 4); ctx.stroke(); }
  },
  mender(ctx, x, y, t, E, col, pul, o) {
    ctx.fillStyle = darken(E.color, 0.25); for (const a of [-2.4, -0.75]) { ell(ctx, x + Math.cos(a) * 8, y + 2 + Math.sin(a) * 7, 5, 2.6, a); ctx.fill(); }
    if (o.heal > 0) { ctx.globalAlpha *= 0.4; ctx.fillStyle = '#b6ffd0'; circ(ctx, x, y + 1, 13); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = col; circ(ctx, x, y + 2, 7 * pul); ctx.fill(); stroke(ctx); eyes(ctx, x, y, 2.3, 1, '#17402a');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 14, 2, 6); ctx.fillRect(x - 3, y - 12, 6, 2);
  },
  dropper(ctx, x, y, t, E, col, pul, o) {
    if (o.hy != null && y > o.hy + 2) { ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x, o.hy - 12); ctx.lineTo(x, y - 4); ctx.stroke(); }
    const sh = o.st === 'shake' ? Math.sin(t * 60) * 1.5 : 0, up = o.cling ? -1 : 1;
    ctx.strokeStyle = darken(E.color, 0.4); ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); for (const sg of [-1, 1]) for (const k of [0, 1, 2]) { ctx.moveTo(x + sg * 4 + sh, y); ctx.quadraticCurveTo(x + sg * (8 + k * 2) + sh, y - up * (5 - k * 3), x + sg * (9 + k * 2.5) + sh, y + up * (6 - k * 2)); } ctx.stroke();
    ctx.fillStyle = col; ell(ctx, x + sh, y, 6.5, 6); ctx.fill(); stroke(ctx); eyes(ctx, x + sh, y + up * 2, 2.2, 1.1, '#ff7a5a');
  },
  hopper(ctx, x, y, t, E, col, pul, o) {
    const air = o.onG === false, sq = air ? 0.85 : 1 + Math.sin(t * 5) * 0.05;
    ctx.fillStyle = darken(E.color, 0.25); for (const sg of [-1, 1]) { ell(ctx, x + sg * 7, y + (air ? 9 : 6), 4.5, air ? 1.6 : 2.6, sg * (air ? 1 : 0.2)); ctx.fill(); }
    ctx.fillStyle = col; ell(ctx, x, y + 3, 8.5 / sq, 6.5 * sq); ctx.fill(); stroke(ctx);
    for (const sg of [-1, 1]) { ctx.fillStyle = col; circ(ctx, x + sg * 4, y - 3.5, 3); ctx.fill(); stroke(ctx); ctx.fillStyle = '#ffffff'; circ(ctx, x + sg * 4, y - 3.8, 1.9); ctx.fill(); ctx.fillStyle = '#1b2a12'; circ(ctx, x + sg * 4, y - 3.8, 0.9); ctx.fill(); }
    ctx.strokeStyle = darken(E.color, 0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y + 3, 4, 0.3, 2.84); ctx.stroke();
  },
  vine(ctx, x, y, t, E, col, pul, o) {
    const sw = Math.sin(t * 2.5) * 2, lob = o.shotT != null && o.shotT < 0.4 && o.chase;
    ctx.strokeStyle = darken(E.color, 0.25); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y + 11); ctx.quadraticCurveTo(x - 6, y + 2, x + sw, y - 5); ctx.stroke();
    ctx.fillStyle = darken(E.color, 0.1); ell(ctx, x - 5, y + 6, 4.5, 2, -0.5); ctx.fill(); ell(ctx, x + 4, y + 8, 4.5, 2, 0.5); ctx.fill();
    ctx.fillStyle = lob && Math.floor(t * 14) % 2 ? '#ffffff' : col; circ(ctx, x + sw, y - 7, 6 * (lob ? 1.15 : 1)); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#3a1b2a'; ell(ctx, x + sw, y - 6, 3, lob ? 3 : 1.5); ctx.fill(); eyes(ctx, x + sw, y - 10, 2.4, 0.9);
  },
  crab(ctx, x, y, t, E, col, pul, o) {
    const warn = o.warn && Math.floor(t * 12) % 2;
    ctx.strokeStyle = darken(E.color, 0.4); ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); for (const sg of [-1, 1]) for (const k of [0, 1]) { ctx.moveTo(x + sg * 6, y + 6); ctx.lineTo(x + sg * (10 + k * 2), y + 10); } ctx.stroke();
    ctx.fillStyle = col; for (const sg of [-1, 1]) { circ(ctx, x + sg * 11, y + 2, 3.4); ctx.fill(); stroke(ctx); }
    ctx.fillStyle = warn ? '#ffffff' : col; ctx.beginPath(); ctx.ellipse(x, y + 8, 10, 9, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#3a6fb0'; ell(ctx, x, y - 1, 3.4, 1.6); ctx.fill(); eyes(ctx, x, y + 4, 3.5, 1.1, '#1b1b24');
    if (o.warn) { ctx.fillStyle = '#bfe6ff'; for (let i = 0; i < 3; i++) { circ(ctx, x - 3 + i * 3, y - 4 - ((t * 30 + i * 5) % 10), 1.2); ctx.fill(); } }
  },
  ray(ctx, x, y, t, E, col, pul, o) {
    const dir = (o.cx || 0) < 0 ? -1 : 1, aim = o.st === 'aim', fl = Math.sin(t * (o.st === 'run' ? 26 : 7)) * 2.5;
    ctx.save(); ctx.translate(x, y + 2); ctx.scale(dir, 1);
    ctx.strokeStyle = darken(E.color, 0.4); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-7, 0); ctx.quadraticCurveTo(-12, 2 + fl * 0.6, -15, fl); ctx.stroke();
    ctx.fillStyle = aim && Math.floor(t * 14) % 2 ? '#ffffff' : col; poly(ctx, [9, 0, 0, -9 - fl, -8, 0, 0, 9 + fl]); ctx.fill(); stroke(ctx);
    ctx.fillStyle = lighten(E.color, 0.5); ell(ctx, 0, 0, 4, 3); ctx.fill(); ctx.fillStyle = '#1b1b24'; circ(ctx, 4.5, -2, 0.9); ctx.fill(); circ(ctx, 4.5, 2, 0.9); ctx.fill();
    ctx.restore();
  },
  frog(ctx, x, y, t, E, col, pul, o) {
    const j = o.jump || 0, cr = o.st === 'crouch' ? 2.5 : 0;
    if (j) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(ctx, x, y + 9, 8 - j * 0.15, 2.5); ctx.fill(); }
    y -= j - cr;
    ctx.fillStyle = darken(E.color, 0.25); ell(ctx, x - 8, y + 6, 4, j ? 2 : 3); ctx.fill(); ell(ctx, x + 8, y + 6, 4, j ? 2 : 3); ctx.fill();
    ctx.fillStyle = col; ell(ctx, x, y + 2, 9 * pul, (7 - cr * 0.6) * pul); ctx.fill(); stroke(ctx);
    ctx.fillStyle = lighten(E.color, 0.45); ell(ctx, x, y + 5, 5, 2.6); ctx.fill();
    for (const sg of [-1, 1]) { ctx.fillStyle = col; circ(ctx, x + sg * 4.5, y - 5, 3); ctx.fill(); stroke(ctx, 0.8); ctx.fillStyle = o.st === 'crouch' ? '#ff5a5a' : '#ffe14a'; circ(ctx, x + sg * 4.5, y - 5, 1.7); ctx.fill(); ctx.fillStyle = '#1b1b24'; circ(ctx, x + sg * 4.5, y - 5, 0.8); ctx.fill(); }
  },
  statue(ctx, x, y, t, E, col, pul, o) {
    const fz = o.frozen, c = fz ? '#9a9fa8' : col;
    ctx.fillStyle = darken(c, 0.3); rr(ctx, x - 8, y + 7, 16, 4, 1); ctx.fill(); stroke(ctx, 0.9);
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 6, y + 7); ctx.lineTo(x - 7, y - 4); ctx.quadraticCurveTo(x, y - 15, x + 7, y - 4); ctx.lineTo(x + 6, y + 7); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = darken(c, 0.35); ctx.fillRect(x - 4.5, y - 5, 9, 3.4);
    ctx.fillStyle = fz ? '#5a5f6a' : '#ff5a3a'; circ(ctx, x - 2.2, y - 3.3, 1.1); ctx.fill(); circ(ctx, x + 2.2, y - 3.3, 1.1); ctx.fill();
    ctx.strokeStyle = darken(c, 0.4); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x - 3, y + 1); ctx.lineTo(x, y + 4); ctx.lineTo(x - 1, y + 7); ctx.stroke();
    if (!fz) { ctx.fillStyle = c; for (const sg of [-1, 1]) { rr(ctx, x + sg * 8 - 2, y - 2 + Math.sin(t * 14 + sg) * 1.5, 4, 7, 1.5); ctx.fill(); stroke(ctx, 0.8); } }
  },
  geode(ctx, x, y, t, E, col, pul, o) {
    const op = o.open;
    ctx.fillStyle = darken(E.color, 0.35); ell(ctx, x, y + 5, 10, 6); ctx.fill(); stroke(ctx);
    if (op) { ctx.fillStyle = '#2a2038'; ell(ctx, x, y + 2, 8, 4.5); ctx.fill(); for (const [dx, h, c] of [[-4, 7, '#d9c6ff'], [0, 10, '#b58cff'], [4, 6, '#f0e6ff']]) { ctx.fillStyle = c; poly(ctx, [x + dx - 2, y + 3, x + dx, y + 3 - h, x + dx + 2, y + 3]); ctx.fill(); stroke(ctx, 0.7); }
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y - 9, 9, 4, -0.25, 0, 6.283); ctx.fill(); stroke(ctx); }
    else { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 1, 10 * pul, 8 * pul, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx); ctx.strokeStyle = '#b58cff'; ctx.lineWidth = 1.2; ctx.globalAlpha *= 0.5 + Math.sin(t * 5) * 0.3; ctx.beginPath(); ctx.moveTo(x - 9, y + 1.5); ctx.lineTo(x + 9, y + 1.5); ctx.stroke(); ctx.globalAlpha = 1; }
  },
  blastcap(ctx, x, y, t, E, col, pul, o) {
    const k = o.fuseK || 0, hot = o.st === 'fuse' && Math.floor(t * (8 + k * 20)) % 2, s = 1 + k * 0.35;
    ctx.fillStyle = '#f2e6d0'; rr(ctx, x - 3.5, y + 1, 7, 9, 2); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#1b1b24'; circ(ctx, x - 1.6, y + 5, 0.9); ctx.fill(); circ(ctx, x + 1.6, y + 5, 0.9); ctx.fill();
    ctx.fillStyle = hot ? '#ffffff' : col; ctx.beginPath(); ctx.ellipse(x, y + 1, 10 * s, 9 * s, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#ffd84a'; circ(ctx, x - 4 * s, y - 3 * s, 1.8); ctx.fill(); circ(ctx, x + 3 * s, y - 5 * s, 1.5); ctx.fill(); circ(ctx, x + 5 * s, y - 1.5, 1.1); ctx.fill();
    ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 8 * s); ctx.quadraticCurveTo(x + 3, y - 12 * s, x + 1, y - 14 * s); ctx.stroke(); ctx.fillStyle = Math.sin(t * 20) > 0 ? '#ffb347' : '#ff5a2a'; circ(ctx, x + 1, y - 14 * s, 1.6); ctx.fill();
  },
  slug(ctx, x, y, t, E, col, pul) {
    const w = Math.sin(t * 5) * 1.2;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 11, y + 9); ctx.quadraticCurveTo(x - 10, y - 2 + w, x - 2, y); ctx.quadraticCurveTo(x + 4, y - 8, x + 9, y - 3); ctx.quadraticCurveTo(x + 12, y + 4, x + 8, y + 9); ctx.closePath(); ctx.fill(); stroke(ctx);
    for (const [dx, dy] of [[-6, 4], [-1, 5], [3, 1]]) { ctx.fillStyle = Math.sin(t * 6 + dx) > 0 ? '#ffb347' : '#ffd84a'; circ(ctx, x + dx, y + dy, 1.6); ctx.fill(); }
    ctx.strokeStyle = darken(E.color, 0.4); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x + 7, y - 4); ctx.lineTo(x + 9, y - 9); ctx.moveTo(x + 10, y - 3); ctx.lineTo(x + 13, y - 7); ctx.stroke();
    ctx.fillStyle = '#1b1b24'; circ(ctx, x + 9, y - 9, 1); ctx.fill(); circ(ctx, x + 13, y - 7, 1); ctx.fill();
  },
  roller(ctx, x, y, t, E, col, pul, o) {
    ctx.save(); ctx.translate(x, y + 1); ctx.rotate(o.spinA || t * 3);
    ctx.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; poly(ctx, [Math.cos(a - 0.3) * 8, Math.sin(a - 0.3) * 8, Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a + 0.3) * 8, Math.sin(a + 0.3) * 8]); ctx.fill(); stroke(ctx, 0.8); }
    ctx.fillStyle = col; circ(ctx, 0, 0, 9 * pul); ctx.fill(); stroke(ctx);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0.3, 2.2); ctx.stroke();
    ctx.restore(); ctx.fillStyle = '#1b1b24'; circ(ctx, x - 2.5, y, 1.1); ctx.fill(); circ(ctx, x + 2.5, y, 1.1); ctx.fill();
  },
  chillcap(ctx, x, y, t, E, col, pul) {
    const R = E.auraR || 56; ctx.strokeStyle = 'rgba(190,230,255,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(x, y, R * (0.94 + Math.sin(t * 2) * 0.04), 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#eaf6ff'; rr(ctx, x - 3.5, y + 1, 7, 9, 2); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#1b1b24'; circ(ctx, x - 1.6, y + 5, 0.9); ctx.fill(); circ(ctx, x + 1.6, y + 5, 0.9); ctx.fill();
    ctx.fillStyle = col; poly(ctx, [x - 10, y + 2, x - 6, y - 5, x, y - 12, x + 6, y - 5, x + 10, y + 2]); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#ffffff'; poly(ctx, [x - 3, y - 8, x, y - 12, x + 3, y - 8, x, y - 6]); ctx.fill(); for (const dx of [-7, -2.5, 2.5, 7]) { poly(ctx, [x + dx - 1.2, y + 2, x + dx, y + 5.5, x + dx + 1.2, y + 2]); ctx.fill(); }
  },
  hail(ctx, x, y, t, E, col, pul) {
    ctx.fillStyle = col; ell(ctx, x, y + 3, 9 * pul, 8 * pul); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#ffffff'; ell(ctx, x, y - 4, 9.5, 3.5); ctx.fill(); stroke(ctx, 0.8); ctx.fillStyle = lighten(E.color, 0.5); rr(ctx, x - 5, y - 11, 10, 7, 2); ctx.fill(); stroke(ctx, 0.8);
    ctx.fillStyle = '#1b1b24'; circ(ctx, x - 3, y + 1, 1.1); ctx.fill(); circ(ctx, x + 3, y + 1, 1.1); ctx.fill();
    ctx.fillStyle = '#2a3a5a'; circ(ctx, x, y + 5, 2.4 + Math.sin(t * 4) * 0.6); ctx.fill();
  },
  sparkbeetle(ctx, x, y, t, E, col, pul, o) {
    const spent = o.st === 'spent', c = spent ? '#7a7466' : o.warn && Math.floor(t * 16) % 2 ? '#ffffff' : col;
    if (o.zapT > 0) { ctx.strokeStyle = '#fff36a'; ctx.lineWidth = 3; ctx.globalAlpha = o.zapT / 0.3; ctx.beginPath(); ctx.arc(x, y, (E.zapR || 40) * (1 - o.zapT / 0.3 * 0.5), 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.strokeStyle = darken(E.color, 0.55); ctx.lineWidth = 1.3; ctx.beginPath(); for (const sg of [-1, 1]) for (const k of [-3, 1, 5]) { ctx.moveTo(x + sg * 6, y + k); ctx.lineTo(x + sg * 11, y + k + 3 + (spent ? 0 : Math.sin(t * 9 + k))); } ctx.stroke();
    ctx.fillStyle = c; ell(ctx, x, y + 1, 8.5 * pul, 9.5 * pul); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#1b1b24'; poly(ctx, [x + 1.5, y - 6, x - 3, y + 1.5, x, y + 1.5, x - 1.5, y + 8, x + 3, y, x, y]); ctx.fill();
    if (!spent) { ctx.strokeStyle = '#fff9b0'; ctx.lineWidth = 1; for (let i = 0; i < (o.warn ? 4 : 2); i++) { const a = t * 7 + i * 2.4, r = 11 + (i % 2) * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.lineTo(x + Math.cos(a + 0.3) * (r + 3), y + Math.sin(a + 0.3) * (r + 3)); ctx.stroke(); } }
  },
  caller(ctx, x, y, t, E, col, pul, o) {
    const up = o.casting;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.quadraticCurveTo(x + 9, y - 3, x + 8, y + 10); ctx.lineTo(x - 8, y + 10); ctx.quadraticCurveTo(x - 9, y - 3, x, y - 9); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#4a4f66'; for (const [dx, dy, r] of [[-5, -10, 4.5], [0, -12, 5.5], [5, -10, 4.5]]) { circ(ctx, x + dx, y + dy, r); ctx.fill(); }
    ctx.fillStyle = '#fff36a'; circ(ctx, x - 2.5, y - 2, 1.3); ctx.fill(); circ(ctx, x + 2.5, y - 2, 1.3); ctx.fill();
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 9, y + 10); ctx.lineTo(x + 9, y - (up ? 14 : 8)); ctx.stroke();
    ctx.fillStyle = up && Math.floor(t * 14) % 2 ? '#ffffff' : '#fff36a'; star(ctx, x + 9, y - (up ? 16 : 10), up ? 3.2 : 2.2, 4); ctx.fill();
  },
  flicker(ctx, x, y, t, E, col, pul) {
    ctx.globalAlpha *= 0.6 + Math.sin(t * 22) * 0.3; ctx.fillStyle = lighten(E.color, 0.5); circ(ctx, x, y, 10); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = col; poly(ctx, [x + 2, y - 11, x - 6, y + 1, x - 1, y + 1, x - 3, y + 11, x + 6, y - 2, x + 1, y - 2]); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#1b1b24'; circ(ctx, x - 1.5, y - 2.5, 1); ctx.fill(); circ(ctx, x + 2, y - 3.5, 1); ctx.fill();
  },
  devil(ctx, x, y, t, E, col, pul) {
    for (let i = 0; i < 5; i++) { const w = 3 + i * 2.2, yy = y + 9 - i * 4.5, off = Math.sin(t * 9 + i * 0.9) * (1 + i * 0.7); ctx.fillStyle = i % 2 ? col : lighten(E.color, 0.25); ell(ctx, x + off, yy, w, 2.6); ctx.fill(); stroke(ctx, 0.7); }
    ctx.fillStyle = '#1b1b24'; circ(ctx, x - 2 + Math.sin(t * 9 + 2.7) * 3, y - 4, 1.1); ctx.fill(); circ(ctx, x + 3 + Math.sin(t * 9 + 2.7) * 3, y - 4, 1.1); ctx.fill();
    ctx.fillStyle = lighten(E.color, 0.4); for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; circ(ctx, x + Math.cos(a) * 12, y + 6 + Math.sin(a) * 3, 1); ctx.fill(); }
  },
  skitter(ctx, x, y, t, E, col, pul) {
    ctx.strokeStyle = darken(E.color, 0.45); ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.beginPath(); for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) { const w = Math.sin(t * 24 + k * 2 + sg) * 2; ctx.moveTo(x + sg * 4, y + 2 + k * 2); ctx.lineTo(x + sg * 10, y + k * 3 + w); ctx.lineTo(x + sg * 12, y + 5 + k * 3 + w); } ctx.stroke();
    ctx.fillStyle = col; ell(ctx, x, y + 3, 6 * pul, 7.5 * pul); ctx.fill(); stroke(ctx); ctx.fillStyle = darken(E.color, 0.2); ell(ctx, x, y - 5, 4.5, 3.5); ctx.fill(); stroke(ctx, 0.8);
    ctx.fillStyle = '#ffffff'; circ(ctx, x - 2, y - 5.5, 1.2); ctx.fill(); circ(ctx, x + 2, y - 5.5, 1.2); ctx.fill(); ctx.fillStyle = '#1b1b24'; circ(ctx, x - 2, y - 5.5, 0.6); ctx.fill(); circ(ctx, x + 2, y - 5.5, 0.6); ctx.fill();
    ctx.strokeStyle = darken(E.color, 0.2); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 3, y + 1); ctx.lineTo(x + 3, y + 1); ctx.moveTo(x - 4, y + 4.5); ctx.lineTo(x + 4, y + 4.5); ctx.stroke();
  },
  spider(ctx, x, y, t, E, col, pul) {
    ctx.strokeStyle = darken(E.color, 0.45); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
    for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) { const a = -0.9 + k * 0.6, w = Math.sin(t * 10 + k) * 1; ctx.moveTo(x + sg * 4, y + 2); ctx.lineTo(x + sg * (9 + k), y + 2 + Math.sin(a) * 5 - 3); ctx.lineTo(x + sg * (12 + k * 0.6), y + 6 + Math.sin(a) * 5 + w); } ctx.stroke();
    ctx.fillStyle = col; ell(ctx, x, y + 3, 6.5 * pul, 6 * pul); ctx.fill(); stroke(ctx); circ(ctx, x, y - 4, 4); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#ffffff'; for (const [dx, dy] of [[-1.8, -4.6], [1.8, -4.6], [-0.7, -2.6], [0.7, -2.6]]) { circ(ctx, x + dx, y + dy, 0.8); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x - 3, y + 2); ctx.lineTo(x + 3, y + 5); ctx.moveTo(x + 3, y + 2); ctx.lineTo(x - 3, y + 5); ctx.stroke();
  },
  ram(ctx, x, y, t, E, col, pul, o) {
    const dir = (o.cx || 0) < 0 ? -1 : 1, aim = o.st === 'aim', run = o.st === 'run', dz = o.st === 'dazed';
    ctx.save(); ctx.translate(x + (aim ? Math.sin(t * 50) * 1 : 0), y); ctx.scale(dir, 1);
    ctx.fillStyle = darken(E.color, 0.5); for (const dx of [-5, -1, 3, 6]) ctx.fillRect(dx, 6, 2, 5 + (run ? Math.sin(t * 30 + dx) * 1.5 : 0));
    ctx.fillStyle = aim && Math.floor(t * 14) % 2 ? '#ffffff' : col; ell(ctx, 0, 2, 9, 6.5); ctx.fill(); stroke(ctx);
    ctx.fillStyle = darken(E.color, 0.3); circ(ctx, 8, aim || run ? 2 : -2, 4.2); ctx.fill(); stroke(ctx);
    ctx.strokeStyle = '#e9e1d0'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(7, (aim || run ? 2 : -2) - 3, 3.6, Math.PI * 0.9, Math.PI * 2.3); ctx.stroke();
    ctx.fillStyle = dz ? '#ffffff' : '#1b1b24'; circ(ctx, 9.5, (aim || run ? 2 : -2) - 0.5, 0.9); ctx.fill();
    ctx.restore();
    if (dz) { ctx.fillStyle = '#ffd84a'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; star(ctx, x + dir * 8 + Math.cos(a) * 6, y - 10 + Math.sin(a) * 2, 1.8); ctx.fill(); } }
  },
  mimic(ctx, x, y, t, E, col, pul, o) {
    const side = o.side || 'light', turning = o.ct != null, c = side === 'light' ? '#f2d98a' : '#5a3f8a', c2 = turning && Math.floor(t * 12) % 2 ? '#ffffff' : c;
    ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.quadraticCurveTo(x + 10, y - 6, x + 7, y + 10); ctx.lineTo(x - 7, y + 10); ctx.quadraticCurveTo(x - 10, y - 6, x, y - 12); ctx.closePath(); ctx.fill(); stroke(ctx);
    ctx.fillStyle = '#ffffff'; ell(ctx, x, y - 2, 5, 5.5); ctx.fill(); stroke(ctx, 0.8);
    ctx.fillStyle = '#1b1b24'; ell(ctx, x - 1.8, y - 3, 0.9, 1.6); ctx.fill(); ell(ctx, x + 1.8, y - 3, 0.9, 1.6); ctx.fill();
    ctx.fillStyle = side === 'light' ? '#fff6c8' : '#bfa8ff'; star(ctx, x, y - 14, 2.2, side === 'light' ? 5 : 4); ctx.fill();
  },
  foglurk(ctx, x, y, t, E, col, pul, o) {
    const a = ctx.globalAlpha; ctx.globalAlpha = a * (o.hidden ? 0.16 : 0.9); ctx.fillStyle = o.hidden ? '#dfe6f0' : col;
    for (const [dx, dy, r] of [[-6, 2, 6], [0, -2, 7.5], [6, 2, 6], [0, 5, 6]]) { circ(ctx, x + dx + Math.sin(t * 2 + dx) * 1.2, y + dy, r); ctx.fill(); }
    ctx.globalAlpha = a; if (o.hidden) return;
    eyes(ctx, x, y - 1, 3, 1.4, '#ff5a5a'); ctx.fillStyle = '#ffffff'; poly(ctx, [x - 2.5, y + 3, x - 1, y + 3, x - 1.7, y + 6]); ctx.fill(); poly(ctx, [x + 2.5, y + 3, x + 1, y + 3, x + 1.7, y + 6]); ctx.fill();
  },
};
// Hood shapes and badges for the towns (picked per village in the Studio).
export const HOODS = [['point', 'Pointed hood'], ['round', 'Round hood'], ['flat', 'Flat cap'], ['tall', 'Tall hood'], ['droop', 'Drooping tip'], ['brim', 'Wide hat'], ['wool', 'Woolly hood'], ['fur', 'Fur-edged hood'], ['patch', 'Patched hood'], ['helmet', 'Miner helmet'], ['ears', 'Bat-ear hood'], ['horns', 'Horned hood'], ['wrap', 'Head wrap']];
export const BADGES = [['lantern', 'Lantern'], ['tower', 'Tower'], ['leaf', 'Leaf'], ['bell', 'Bell'], ['bead', 'Glass bead'], ['fish', 'Fish'], ['moon', 'Moon'], ['reed', 'Reed'], ['gear', 'Gear'], ['bat', 'Bat'], ['hammer', 'Hammer'], ['sun', 'Sun'], ['flame', 'Flame'], ['flake', 'Snowflake'], ['bolt', 'Lightning'], ['drum', 'Drum'], ['drop', 'Water drop'], ['cross', 'Crossed blades']];
function drawTownsfolk(ctx, x, y, cloak, L, pr) {
  const h = L.hood || 'point', trim = L.trim || pr.color, fill = c => { ctx.fillStyle = c; ctx.fill(); stroke(ctx); };
  if (h === 'ears') { poly(ctx, [x - 7, y - 8, x - 8, y - 19, x - 1, y - 13]); fill(cloak); poly(ctx, [x + 7, y - 8, x + 8, y - 19, x + 1, y - 13]); fill(cloak); }
  if (h === 'horns') { for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + d * 4, y - 9); ctx.quadraticCurveTo(x + d * 11, y - 11, x + d * 9.5, y - 18); ctx.quadraticCurveTo(x + d * 7, y - 13, x + d * 2, y - 13); ctx.closePath(); fill(trim); } }
  // the cloak
  const top = h === 'tall' ? -21 : h === 'point' || h === 'droop' ? -16 : -13.5, pointy = h === 'tall' || h === 'point' || h === 'droop';
  ctx.beginPath(); ctx.moveTo(x - 8, y + 11);
  if (pointy) { ctx.quadraticCurveTo(x - 9, y - 11, x, y + top); ctx.quadraticCurveTo(x + 9, y - 11, x + 8, y + 11); }
  else { ctx.bezierCurveTo(x - 9, y - 4, x - 9, y + top, x, y + top); ctx.bezierCurveTo(x + 9, y + top, x + 9, y - 4, x + 8, y + 11); }
  ctx.closePath(); fill(cloak);
  ctx.fillStyle = trim; ctx.fillRect(x - 7.5, y + 8, 15, 2.3); // hem in the town's second color
  ctx.fillStyle = pr.color; ctx.fillRect(x - 7.4, y + 0.6, 14.8, 1.6); // each person's own sash
  if (h === 'patch') { ctx.fillStyle = trim; ctx.fillRect(x - 6, y - 11.5, 4, 3.4); ctx.fillRect(x + 3, y + 3.5, 3.6, 3.6); }
  // what goes around the face
  if (h === 'fur' || h === 'wool') { const n = h === 'fur' ? 11 : 8, r = h === 'fur' ? 1.8 : 2.4; ctx.fillStyle = h === 'fur' ? '#f6f1e6' : lighten(cloak, 0.35); for (let i = 0; i < n; i++) { const a = i / n * 6.283; circ(ctx, x + Math.cos(a) * 5.2, y - 6 + Math.sin(a) * 5.7, r); ctx.fill(); } }
  ctx.fillStyle = '#1e1826'; ell(ctx, x, y - 6, 4.2, 4.8); ctx.fill();
  ctx.fillStyle = L.eyes || '#bfefff'; circ(ctx, x - 1.6, y - 6.4, 0.95); ctx.fill(); circ(ctx, x + 1.6, y - 6.4, 0.95); ctx.fill();
  if (h === 'droop') { ctx.beginPath(); ctx.moveTo(x - 3, y - 13.5); ctx.quadraticCurveTo(x + 2, y - 20, x + 9, y - 12); ctx.quadraticCurveTo(x + 5, y - 14, x + 3.5, y - 11.5); ctx.closePath(); fill(cloak); }
  if (h === 'brim') { ell(ctx, x, y - 10.5, 11, 2.6); fill(trim); ctx.beginPath(); ctx.moveTo(x - 5.5, y - 11); ctx.quadraticCurveTo(x, y - 21, x + 5.5, y - 11); ctx.closePath(); fill(trim); }
  if (h === 'flat') { rr(ctx, x - 7, y - 15.5, 14, 4.6, 1.6); fill(trim); }
  if (h === 'helmet') { ctx.beginPath(); ctx.arc(x, y - 9.5, 7, Math.PI, 0); ctx.closePath(); fill('#9a9aa2'); circ(ctx, x, y - 13, 2); fill(trim); }
  if (h === 'wrap') { rr(ctx, x - 7.2, y - 14.5, 14.4, 4.2, 2); fill(trim); rr(ctx, x - 5.4, y - 4.6, 10.8, 3.8, 1.6); fill(trim); }
  drawBadge(ctx, L.badge, x, y + 5, trim, cloak);
}
function drawBadge(ctx, b, x, y, trim, cloak) {
  if (!b) return;
  circ(ctx, x, y, 2.9); ctx.fillStyle = darken(cloak, 0.55); ctx.fill();
  ctx.fillStyle = ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 0.8; ctx.lineCap = 'round';
  const F = (...p) => { poly(ctx, p.map((n, i) => (i % 2 ? y : x) + n)); ctx.fill(); }, LN = (...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 4) { ctx.moveTo(x + p[i], y + p[i + 1]); ctx.lineTo(x + p[i + 2], y + p[i + 3]); } ctx.stroke(); }, O = (dx, dy, r) => { circ(ctx, x + dx, y + dy, r); ctx.fill(); };
  switch (b) {
    case 'lantern': F(-1.2, -0.9, 1.2, -0.9, 1.2, 1.8, -1.2, 1.8); LN(0, -0.9, 0, -2.1); break;
    case 'tower': F(-1.4, 2, -1.4, -2, -0.5, -2, -0.5, -1.2, 0.5, -1.2, 0.5, -2, 1.4, -2, 1.4, 2); break;
    case 'leaf': ell(ctx, x, y, 1.1, 2.1, 0.6); ctx.fill(); break;
    case 'bell': F(-0.7, -1.8, 0.7, -1.8, 1.7, 1, -1.7, 1); O(0, 1.6, 0.6); break;
    case 'bead': O(0, 0, 1.8); ctx.fillStyle = trim; circ(ctx, x - 0.5, y - 0.5, 0.7); ctx.fill(); break;
    case 'fish': ell(ctx, x - 0.4, y, 1.6, 1); ctx.fill(); F(0.8, 0, 2.1, -1, 2.1, 1); break;
    case 'moon': O(0, 0, 1.9); ctx.fillStyle = darken(cloak, 0.55); circ(ctx, x + 0.9, y - 0.4, 1.6); ctx.fill(); break;
    case 'reed': LN(-0.9, 2, -0.9, -1, 0.9, 2, 0.9, -1.8); O(-0.9, -1, 0.7); O(0.9, -1.6, 0.7); break;
    case 'gear': LN(-2, 0, 2, 0, 0, -2, 0, 2, -1.4, -1.4, 1.4, 1.4, 1.4, -1.4, -1.4, 1.4); O(0, 0, 1.2); break;
    case 'bat': F(0, 1.2, -2.3, -1.2, -1.1, -0.9, 0, -0.2, 1.1, -0.9, 2.3, -1.2); break;
    case 'hammer': LN(0, -1, 0, 2); F(-1.7, -2, 1.7, -2, 1.7, -0.5, -1.7, -0.5); break;
    case 'sun': O(0, 0, 1.1); LN(-2.1, 0, -1.6, 0, 2.1, 0, 1.6, 0, 0, -2.1, 0, -1.6, 0, 2.1, 0, 1.6); break;
    case 'flame': F(0, -2.2, 1.6, 0.6, 0.8, 1.9, -0.8, 1.9, -1.6, 0.6); break;
    case 'flake': LN(-2, 0, 2, 0, -1, -1.7, 1, 1.7, 1, -1.7, -1, 1.7); break;
    case 'bolt': F(0.6, -2.2, -1.4, 0.4, -0.1, 0.4, -0.6, 2.2, 1.4, -0.5, 0.1, -0.5); break;
    case 'drum': ell(ctx, x, y - 0.8, 1.8, 0.8); ctx.fill(); LN(-1.8, -0.8, -1.5, 1.4, 1.8, -0.8, 1.5, 1.4, -1.5, 1.4, 1.5, 1.4); break;
    case 'drop': F(0, -2.2, 1.4, 0.5, -1.4, 0.5); O(0, 0.7, 1.4); break;
    case 'cross': LN(-1.7, -1.7, 1.7, 1.7, 1.7, -1.7, -1.7, 1.7); break;
  }
}
export function drawObject(ctx, o, x, y, t = 0, extra = {}) {
  if (TRAPS[o.type]) return drawTrap(ctx, o, x, y, t);
  if (o.type === 'boost' || o.type === 'weapon' || o.type === 'shard') return drawPickup(ctx, o, x, y, t, extra.def);
  const P = S.palette;
  switch (o.type) {
    case 'house': case 'inn': {
      const roofs = ['#a8563a', '#7a6a4a', '#5a6a8a'], rc = o.type === 'inn' ? '#8a3a4a' : roofs[(o.roof || 0) % 3];
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 11, 15, 3); ctx.fill();
      ctx.fillStyle = '#e6d6b4'; rr(ctx, x - 12, y - 4, 24, 15, 1); ctx.fill(); stroke(ctx);
      ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - 12, y + 3); ctx.lineTo(x + 12, y + 3); ctx.moveTo(x - 5, y - 4); ctx.lineTo(x - 5, y + 11); ctx.moveTo(x + 5, y - 4); ctx.lineTo(x + 5, y + 11); ctx.stroke();
      ctx.fillStyle = '#5a3a22'; rr(ctx, x - 3, y + 3, 6, 8, 1); ctx.fill();
      if (o.door) { ctx.fillStyle = '#ffd98a'; rr(ctx, x - 2, y + 4, 4, 7, 1); ctx.fill(); ctx.fillStyle = '#c9a56a'; ctx.fillRect(x - 4, y + 10.5, 8, 2); } // an open, lit doorway means you can go in
      ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x + 6.5, y - 1.5, 4, 3.5); ctx.fillRect(x - 10.5, y - 1.5, 4, 3.5);
      ctx.fillStyle = rc; poly(ctx, [x - 15, y - 3, x, y - 17, x + 15, y - 3]); ctx.fill(); stroke(ctx);
      ctx.fillStyle = darken(rc, 0.25); ctx.fillRect(x + 6, y - 15, 3.5, 6);
      if (o.type === 'inn') { ctx.fillStyle = '#6b4423'; ctx.fillRect(x + 12, y - 8, 1.5, 12); ctx.fillStyle = '#f2c230'; rr(ctx, x + 13, y - 7, 7, 6, 1); ctx.fill(); stroke(ctx, 0.8); ctx.fillStyle = '#6b4423'; ctx.fillRect(x + 15, y - 5.5, 3, 3); }
      break;
    }
    case 'exitdoor': {
      ctx.fillStyle = '#4a3220'; rr(ctx, x - 9, y - 12, 18, 22, 2); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#bfe3ff'; rr(ctx, x - 6.5, y - 9.5, 13, 19, 1); ctx.fill();
      ctx.fillStyle = '#8fd07a'; ctx.fillRect(x - 6.5, y + 3, 13, 6.5);
      ctx.fillStyle = '#fff'; poly(ctx, [x - 3.5, y - 4 + Math.sin(t * 4), x + 3.5, y - 4 + Math.sin(t * 4), x, y + 1 + Math.sin(t * 4)]); ctx.fill(); stroke(ctx, 0.7);
      break;
    }
    case 'hearth': {
      ctx.fillStyle = '#8a8a92'; rr(ctx, x - 11, y - 12, 22, 22, 2); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#2a2026'; rr(ctx, x - 7, y - 4, 14, 13, 3); ctx.fill();
      const f = Math.sin(t * 9) * 1.2; ctx.fillStyle = '#ff8a3a'; poly(ctx, [x - 5, y + 8, x - 2, y - 2 + f, x, y + 3, x + 2.5, y - 4 - f, x + 5, y + 8]); ctx.fill();
      ctx.fillStyle = '#ffd95a'; poly(ctx, [x - 2.5, y + 8, x, y + 1 - f, x + 2.5, y + 8]); ctx.fill();
      ctx.fillStyle = '#6a6a72'; ctx.fillRect(x - 12, y - 14, 24, 3);
      break;
    }
    case 'bed': {
      ctx.fillStyle = '#6b4423'; rr(ctx, x - 9, y - 11, 18, 22, 2); ctx.fill(); stroke(ctx);
      ctx.fillStyle = o.plain ? '#6a8ab8' : '#b8505a'; rr(ctx, x - 7.5, y - 3, 15, 12.5, 1.5); ctx.fill(); stroke(ctx, 0.7);
      ctx.fillStyle = '#f4f0e6'; rr(ctx, x - 6, y - 9.5, 12, 6, 2); ctx.fill(); stroke(ctx, 0.7);
      break;
    }
    case 'barrel': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 8, 2.5); ctx.fill();
      ctx.fillStyle = '#9a6a3a'; rr(ctx, x - 7, y - 8, 14, 18, 4); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#5a5a62'; ctx.fillRect(x - 7, y - 4, 14, 1.8); ctx.fillRect(x - 7, y + 4, 14, 1.8);
      break;
    }
    case 'table': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 11, 3); ctx.fill();
      ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 8, y, 2.5, 10); ctx.fillRect(x + 5.5, y, 2.5, 10);
      ctx.fillStyle = '#b98a52'; rr(ctx, x - 11, y - 4, 22, 6, 1.5); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#e8e2d2'; rr(ctx, x - 5, y - 8, 4, 4.5, 1); ctx.fill(); stroke(ctx, 0.6);
      ctx.fillStyle = '#d9a23a'; ell(ctx, x + 4, y - 5, 3.5, 1.6); ctx.fill(); stroke(ctx, 0.6);
      break;
    }
    case 'shelf': {
      ctx.fillStyle = '#6b4423'; rr(ctx, x - 10, y - 13, 20, 23, 1); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 8, y - 11, 16, 5.5); ctx.fillRect(x - 8, y - 3.5, 16, 5.5); ctx.fillRect(x - 8, y + 4, 16, 4.5);
      ['#c0453a', '#5a8ac0', '#e0c050', '#7ab06a', '#b07ac0', '#e0e0e0'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x - 7 + (i % 3) * 5.2, y - 10 + Math.floor(i / 3) * 7.5, 3.6, 4.5); });
      break;
    }
    case 'rug': {
      ctx.fillStyle = '#a8434a'; ell(ctx, x, y + 2, 17, 8); ctx.fill(); stroke(ctx, 0.8);
      ctx.strokeStyle = '#f2d28a'; ctx.lineWidth = 1; ell(ctx, x, y + 2, 12, 5); ctx.stroke();
      break;
    }
    case 'chest': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 10, 2.5); ctx.fill();
      ctx.fillStyle = '#8a5a2a'; rr(ctx, x - 9, y - 2, 18, 12, 1.5); ctx.fill(); stroke(ctx);
      if (extra.open) { ctx.fillStyle = '#3a2412'; ctx.fillRect(x - 8, y - 5, 16, 4); ctx.fillStyle = '#a06a32'; rr(ctx, x - 9, y - 12, 18, 6, 1.5); ctx.fill(); stroke(ctx); }
      else { ctx.fillStyle = '#a06a32'; rr(ctx, x - 9, y - 8, 18, 7, 3); ctx.fill(); stroke(ctx); ctx.fillStyle = '#f2c230'; ctx.fillRect(x - 1.5, y - 3, 3, 4); }
      break;
    }
    case 'well': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 11, 3); ctx.fill();
      ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 8, y - 12, 1.8, 16); ctx.fillRect(x + 6.2, y - 12, 1.8, 16);
      ctx.fillStyle = '#8a4a3a'; poly(ctx, [x - 11, y - 10, x, y - 16, x + 11, y - 10]); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#9a9aa2'; rr(ctx, x - 9, y + 1, 18, 9, 3); ctx.fill(); stroke(ctx); ctx.fillStyle = '#3a6a9a'; ell(ctx, x, y + 2.5, 6.5, 2); ctx.fill();
      break;
    }
    case 'stone': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 9, 3); ctx.fill();
      ctx.fillStyle = '#8f95a8'; poly(ctx, [x - 7, y + 10, x - 6, y - 8, x, y - 14, x + 6, y - 8, x + 7, y + 10]); ctx.fill(); stroke(ctx);
      const lit = extra.lit; ctx.strokeStyle = lit ? '#8fe6ff' : '#5a5f72'; ctx.lineWidth = 1.5; ctx.globalAlpha = lit ? 0.7 + Math.sin(t * 4) * 0.3 : 1;
      ctx.beginPath(); ctx.arc(x, y - 3, 3.2, 0, 6.283); ctx.moveTo(x, y + 1); ctx.lineTo(x, y + 6); ctx.stroke(); ctx.globalAlpha = 1;
      if (lit) { ctx.fillStyle = '#dff6ff'; circ(ctx, x, y - 3, 1.3); ctx.fill(); }
      break;
    }
    case 'wgate': case 'worldgate': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 11, 14, 3); ctx.fill();
      ctx.fillStyle = '#9a9aa2'; rr(ctx, x - 14, y - 12, 6, 23, 1); ctx.fill(); stroke(ctx); rr(ctx, x + 8, y - 12, 6, 23, 1); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#7a4a2b'; ctx.beginPath(); ctx.moveTo(x - 8, y + 11); ctx.lineTo(x - 8, y - 4); ctx.quadraticCurveTo(x, y - 13, x + 8, y - 4); ctx.lineTo(x + 8, y + 11); ctx.closePath(); ctx.fill(); stroke(ctx);
      ctx.strokeStyle = '#4a2a14'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 11); ctx.moveTo(x - 4, y - 6); ctx.lineTo(x - 4, y + 11); ctx.moveTo(x + 4, y - 6); ctx.lineTo(x + 4, y + 11); ctx.stroke();
      ctx.fillStyle = o.type === 'worldgate' ? '#3c8a4a' : '#d6455a'; poly(ctx, [x - 14, y - 12, x - 14, y - 20, x - 8, y - 17, x - 14, y - 14]); ctx.fill(); poly(ctx, [x + 14, y - 12, x + 14, y - 20, x + 8, y - 17, x + 14, y - 14]); ctx.fill();
      break;
    }
    case 'barrier': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(ctx, x, y + 10, 13, 3); ctx.fill();
      ctx.fillStyle = '#6b4423'; for (const dx of [-9, -3, 3, 9]) { poly(ctx, [x + dx - 2.5, y + 11, x + dx - 2.5, y - 9, x + dx, y - 14, x + dx + 2.5, y - 9, x + dx + 2.5, y + 11]); ctx.fill(); stroke(ctx, 0.9); }
      ctx.fillStyle = '#4a2a14'; ctx.fillRect(x - 12, y - 4, 24, 2.5); ctx.fillRect(x - 12, y + 4, 24, 2.5);
      ctx.fillStyle = '#c9c9d2'; rr(ctx, x - 3, y - 2, 6, 7, 1.5); ctx.fill(); stroke(ctx, 0.8);
      break;
    }
    case 'web': {
      if (o.look === 'ember') { ctx.globalAlpha = Math.min(1, (o.life || 1) / 1.2); for (const [dx, dy, r] of [[-5, 1, 2.4], [3, -2, 3], [6, 3, 2], [-1, 4, 1.8]]) { ctx.fillStyle = '#7a2a12'; circ(ctx, x + dx, y + dy, r + 1); ctx.fill(); ctx.fillStyle = Math.sin(t * 9 + dx) > 0 ? '#ffb347' : '#ff6a2a'; circ(ctx, x + dx, y + dy, r); ctx.fill(); } ctx.globalAlpha = 1; break; }
      if (o.look === 'ice') { ctx.globalAlpha = Math.min(0.85, (o.life || 1) / 1.5); ctx.fillStyle = '#d9f1ff'; ell(ctx, x, y, 11, 7); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 6, y - 1); ctx.lineTo(x - 1, y + 2); ctx.moveTo(x + 2, y - 3); ctx.lineTo(x + 6, y); ctx.stroke(); ctx.globalAlpha = 1; break; }
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.8; ctx.globalAlpha = Math.min(1, (o.life || 1) / 1.5);
      ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI; ctx.moveTo(x - Math.cos(a) * 10, y - Math.sin(a) * 7); ctx.lineTo(x + Math.cos(a) * 10, y + Math.sin(a) * 7); } ctx.stroke();
      for (const r of [3.5, 7]) { ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.9, 0, 0, 6.283); ctx.stroke(); } ctx.globalAlpha = 1;
      break;
    }
    case 'npc': {
      // Looks come from the town and the person only. They never depend on which spirit you are.
      const pr = extra.person || { color: '#7a6a5a', job: '' }, LK = extra.look || { cloak: pr.color, trim: pr.color, hood: 'point', eyes: '#bfefff' };
      const cloak = mix(LK.cloak, pr.color, 0.22);
      const bob = Math.sin(t * 2 + x) * 0.6, yy = y + bob;
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ell(ctx, x, y + 11, 8, 2.5); ctx.fill();
      drawTownsfolk(ctx, x, yy, cloak, LK, pr);
      const j = pr.job; ctx.lineCap = 'round';
      if (j === 'smith') { ctx.fillStyle = '#6b4423'; ctx.fillRect(x + 8, yy - 6, 1.6, 12); ctx.fillStyle = '#55555f'; ctx.fillRect(x + 6, yy - 9, 6, 4); }
      else if (j === 'guard') { ctx.fillStyle = '#6b4423'; ctx.fillRect(x + 8.5, yy - 15, 1.4, 26); ctx.fillStyle = '#c9d0da'; poly(ctx, [x + 7, yy - 15, x + 9.2, yy - 21, x + 11.4, yy - 15]); ctx.fill(); }
      else if (j === 'elder') { ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x + 9, yy + 11); ctx.lineTo(x + 9, yy - 12); ctx.quadraticCurveTo(x + 9, yy - 16, x + 12, yy - 14); ctx.stroke(); }
      else if (j === 'farmer') { ctx.fillStyle = '#6b4423'; ctx.fillRect(x + 8.5, yy - 12, 1.4, 23); ctx.fillStyle = '#9a9aa2'; ctx.fillRect(x + 6, yy - 13, 6.5, 1.8); for (const dx of [6, 8.4, 10.8]) ctx.fillRect(x + dx, yy - 12, 1.2, 3.5); }
      else if (j === 'innkeeper') { ctx.fillStyle = '#c98a3a'; rr(ctx, x + 6.5, yy - 2, 5, 6, 1); ctx.fill(); stroke(ctx, 0.8); ctx.fillStyle = '#fff'; ctx.fillRect(x + 7, yy - 3, 4, 1.6); }
      else if (j === 'merchant') { ctx.fillStyle = '#8a5a2b'; rr(ctx, x - 13, yy - 2, 6.5, 9, 2); ctx.fill(); stroke(ctx, 0.8); ctx.fillStyle = '#f2c230'; circ(ctx, x - 9.8, yy + 2, 1.3); ctx.fill(); }
      else if (j === 'child') { ctx.fillStyle = '#e0508a'; circ(ctx, x + 10, yy - 12, 3); ctx.fill(); stroke(ctx, 0.8); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(x + 10, yy - 9); ctx.lineTo(x + 7.5, yy + 2); ctx.stroke(); }
      if (extra.mark) { ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(extra.mark, x + 0.8, y - 19.2 + bob); ctx.fillStyle = extra.mark === '?' ? '#8fe6ff' : '#ffd84a'; ctx.fillText(extra.mark, x, y - 20 + bob); }
      break;
    }
    case 'entrance': drawOpening(ctx, o.look, x, y, t); break;
    case 'portal': drawRip(ctx, x, y, t); break;
    case 'raceGate': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 11, 3); ctx.fill();
      ctx.fillStyle = P.trunk; rr(ctx, x - 11, y - 10, 3, 21, 1); ctx.fill(); stroke(ctx); rr(ctx, x + 8, y - 10, 3, 21, 1); ctx.fill(); stroke(ctx);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#ffffff' : '#222233'; ctx.fillRect(x - 8 + i * 2.7, y - 10 + j * 3 + Math.sin(t * 3 + i) * 0.6, 2.8, 3.1); }
      ctx.fillStyle = P.uiAccent; star(ctx, x, y + 3, 4); ctx.fill(); stroke(ctx); break;
    }
    case 'block':
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 10, 2.5); ctx.fill();
      ctx.fillStyle = P.block; rr(ctx, x - 10, y - 10, 20, 20, 2 + S.round * 3); ctx.fill(); stroke(ctx);
      ctx.strokeStyle = darken(P.block, 0.3); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6); ctx.stroke();
      if (S.shade) { ctx.fillStyle = lighten(P.block, 0.25); rr(ctx, x - 8, y - 8.5, 16, 3, 1.5); ctx.fill(); }
      break;
    case 'plate':
      ctx.fillStyle = darken(P.plate, 0.4); ell(ctx, x, y + 2, 9, 6); ctx.fill();
      ctx.fillStyle = extra.pressed ? darken(P.plate, 0.2) : P.plate; ell(ctx, x, y + (extra.pressed ? 2 : 0.5), 8, 5); ctx.fill(); stroke(ctx);
      ctx.fillStyle = P.uiAccent; circ(ctx, x, y + (extra.pressed ? 2 : 0.5), 1.8); ctx.fill();
      break;
    case 'gate':
      if (o.open) { ctx.fillStyle = darken(P.wall, 0.3); for (let i = 0; i < 4; i++) { rr(ctx, x - 10 + i * 5.6, y + 8, 3.2, 3, 1); ctx.fill(); } }
      else { ctx.fillStyle = P.wallTop; for (let i = 0; i < 4; i++) { rr(ctx, x - 10 + i * 5.6, y - 11, 3.2, 22, 1.5); ctx.fill(); stroke(ctx); } ctx.fillStyle = P.wall; rr(ctx, x - 11.5, y - 5, 23, 3, 1); ctx.fill(); stroke(ctx); }
      break;
    case 'key': {
      const yy = y + Math.sin(t * 3) * 1.5;
      ctx.strokeStyle = P.key; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      circ(ctx, x - 3, yy, 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 7, yy); ctx.moveTo(x + 4, yy); ctx.lineTo(x + 4, yy + 3); ctx.moveTo(x + 7, yy); ctx.lineTo(x + 7, yy + 3); ctx.stroke();
      break;
    }
    case 'door':
      ctx.fillStyle = P.door; rr(ctx, x - 11, y - 11.5, 22, 23, 2); ctx.fill(); stroke(ctx);
      ctx.strokeStyle = darken(P.door, 0.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 4, y - 11); ctx.lineTo(x - 4, y + 11); ctx.moveTo(x + 4, y - 11); ctx.lineTo(x + 4, y + 11); ctx.stroke();
      ctx.fillStyle = P.key; circ(ctx, x, y - 1, 2.6); ctx.fill(); ctx.fillStyle = '#1b1b24'; circ(ctx, x, y - 1.5, 1); ctx.fill(); ctx.fillRect(x - 0.5, y - 1.5, 1, 2.5);
      break;
    case 'enemy': {
      const E = extra.def || { shape: 'spike', color: P.enemy }, col = extra.flash ? '#ffffff' : E.color;
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 9, 8, 2.5); ctx.fill();
      if (extra.stun) ctx.globalAlpha = 0.6;
      const pul = (1 + Math.sin(t * 6) * 0.06) * (1 + (extra.swell || 0) * 0.3);
      if (E.shape === 'shell') {
        ctx.fillStyle = darken(E.color, 0.35); ell(ctx, x - 6, y + 7, 3, 2); ctx.fill(); ell(ctx, x + 6, y + 7, 3, 2); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 5, 11 * pul, 13 * pul, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
        ctx.strokeStyle = darken(E.color, 0.3); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x - 3, y + 4); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x + 3, y + 4); ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y); ctx.stroke();
        ctx.fillStyle = '#ffb347'; ell(ctx, x - 3, y + 2, 1.3, 1.6); ctx.fill(); ell(ctx, x + 3, y + 2, 1.3, 1.6); ctx.fill();
      } else if (E.shape === 'wisp') {
        ctx.globalAlpha *= 0.35; ctx.fillStyle = col; circ(ctx, x, y, 11 * pul); ctx.fill(); ctx.globalAlpha = extra.stun ? 0.6 : 1;
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 6, y + 2); ctx.quadraticCurveTo(x - 7, y - 9, x + Math.sin(t * 5) * 2, y - 12 * pul); ctx.quadraticCurveTo(x + 7, y - 9, x + 6, y + 2); ctx.quadraticCurveTo(x, y + 8, x - 6, y + 2); ctx.fill(); stroke(ctx);
        ctx.fillStyle = '#1b1b24'; circ(ctx, x - 2, y - 1, 1); ctx.fill(); circ(ctx, x + 2, y - 1, 1); ctx.fill();
      } else if (E.shape === 'puff') {
        ctx.fillStyle = lighten(E.color, 0.6); rr(ctx, x - 3.5, y + 1, 7, 8, 2); ctx.fill(); stroke(ctx);
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 1, 10 * pul, 9 * pul, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(ctx);
        ctx.fillStyle = lighten(E.color, 0.55); circ(ctx, x - 4, y - 3, 1.8); ctx.fill(); circ(ctx, x + 3, y - 5, 1.4); ctx.fill(); circ(ctx, x + 5, y - 1.5, 1.1); ctx.fill();
        ctx.fillStyle = '#1b1b24'; circ(ctx, x - 1.6, y + 4, 0.9); ctx.fill(); circ(ctx, x + 1.6, y + 4, 0.9); ctx.fill();
      } else if (NEWSHAPES[E.shape]) {
        NEWSHAPES[E.shape](ctx, x, y, t, E, col, pul, extra.o || {});
      } else if (E.shape === 'bat') {
        if (extra.sleep) { // hanging upside down, wings folded
          ctx.fillStyle = darken(E.color, 0.25); poly(ctx, [x - 6, y - 10, x + 6, y - 10, x + 4, y + 4, x, y + 8, x - 4, y + 4]); ctx.fill(); stroke(ctx);
          ctx.fillStyle = col; circ(ctx, x, y + 4, 4.5); ctx.fill(); stroke(ctx); poly(ctx, [x - 4, y + 7, x - 2.5, y + 11, x - 1, y + 7.5]); ctx.fill(); poly(ctx, [x + 4, y + 7, x + 2.5, y + 11, x + 1, y + 7.5]); ctx.fill();
          ctx.strokeStyle = '#1b1b24'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 3, y + 4); ctx.lineTo(x - 1, y + 4); ctx.moveTo(x + 1, y + 4); ctx.lineTo(x + 3, y + 4); ctx.stroke();
          ctx.fillStyle = darken(E.color, 0.4); ctx.fillRect(x - 3, y - 12, 1.5, 3); ctx.fillRect(x + 1.5, y - 12, 1.5, 3);
        } else {
          const fl = Math.sin(t * 16) * 5;
          ctx.fillStyle = darken(E.color, 0.2); poly(ctx, [x - 3, y - 1, x - 14, y - 6 + fl, x - 11, y + 1 + fl * 0.4, x - 8, y - 1 + fl * 0.3, x - 5, y + 4]); ctx.fill(); stroke(ctx); poly(ctx, [x + 3, y - 1, x + 14, y - 6 + fl, x + 11, y + 1 + fl * 0.4, x + 8, y - 1 + fl * 0.3, x + 5, y + 4]); ctx.fill(); stroke(ctx);
          ctx.fillStyle = col; circ(ctx, x, y, 5.5 * pul); ctx.fill(); stroke(ctx); poly(ctx, [x - 5, y - 3, x - 4, y - 9, x - 1, y - 4.5]); ctx.fill(); poly(ctx, [x + 5, y - 3, x + 4, y - 9, x + 1, y - 4.5]); ctx.fill();
          ctx.fillStyle = '#ffd84a'; circ(ctx, x - 2, y - 0.5, 1.1); ctx.fill(); circ(ctx, x + 2, y - 0.5, 1.1); ctx.fill();
        }
      } else {
        ctx.fillStyle = col; ctx.beginPath();
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + t, r = (i % 2 ? 6 : 10) * pul; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); stroke(ctx);
        ctx.fillStyle = '#ff5470'; ell(ctx, x - 2.4, y - 0.5, 1.4, 2); ctx.fill(); ell(ctx, x + 2.4, y - 0.5, 1.4, 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'boss': {
      const B = extra.def || { shape: 'thorn', color: '#3d6b35', accent: '#d9b23c' }, col = extra.flash ? '#ffffff' : B.color, k = 1 + (extra.swell || 0) * 0.18 + Math.sin(t * 3) * 0.03, R = 15 * k;
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ell(ctx, x, y + 15, 17, 5); ctx.fill();
      if (B.shape === 'crystal') {
        ctx.fillStyle = col; poly(ctx, [x, y - R - 6, x + R, y - 3, x + R * 0.6, y + R, x - R * 0.6, y + R, x - R, y - 3]); ctx.fill(); stroke(ctx, 1.4);
        ctx.fillStyle = lighten(B.color, 0.5); poly(ctx, [x, y - R - 3, x + R * 0.5, y - 3, x, y + 2, x - R * 0.4, y - 4]); ctx.fill();
      } else if (B.shape === 'stone') {
        ctx.fillStyle = darken(B.color, 0.25); rr(ctx, x - R - 5, y - 2, 8, 14, 3); ctx.fill(); stroke(ctx); rr(ctx, x + R - 3, y - 2, 8, 14, 3); ctx.fill(); stroke(ctx);
        ctx.fillStyle = col; rr(ctx, x - R, y - R, R * 2, R * 2 + 2, 6); ctx.fill(); stroke(ctx, 1.4);
        ctx.strokeStyle = darken(B.color, 0.35); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - R + 3, y - 5); ctx.lineTo(x - 4, y - 9); ctx.moveTo(x + 5, y + 8); ctx.lineTo(x + R - 3, y + 3); ctx.stroke();
      } else if (B.shape === 'bat') {
        const fl = extra.dazed ? 6 : Math.sin(t * 9) * 7;
        ctx.fillStyle = darken(B.color, 0.25);
        for (const sg of [-1, 1]) { poly(ctx, [x + sg * 6, y - 4, x + sg * 30, y - 12 + fl, x + sg * 26, y + 2 + fl * 0.5, x + sg * 20, y - 2 + fl * 0.4, x + sg * 15, y + 6 + fl * 0.2, x + sg * 9, y + 8]); ctx.fill(); stroke(ctx, 1.2); }
        ctx.fillStyle = col; circ(ctx, x, y + 1, R * 0.85); ctx.fill(); stroke(ctx, 1.4);
        poly(ctx, [x - 10, y - 7, x - 8, y - 20, x - 2, y - 10]); ctx.fill(); stroke(ctx); poly(ctx, [x + 10, y - 7, x + 8, y - 20, x + 2, y - 10]); ctx.fill(); stroke(ctx);
        ctx.fillStyle = '#fff'; poly(ctx, [x - 3, y + 5, x - 1.5, y + 9, x, y + 5]); ctx.fill(); poly(ctx, [x + 3, y + 5, x + 1.5, y + 9, x, y + 5]); ctx.fill();
      } else {
        ctx.fillStyle = col; ctx.beginPath();
        for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10 + t * 0.6, r = i % 2 ? R : R + 6; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); stroke(ctx, 1.4);
        ctx.fillStyle = B.accent; poly(ctx, [x - 8, y - R + 1, x - 8, y - R - 8, x - 4, y - R - 3, x, y - R - 10, x + 4, y - R - 3, x + 8, y - R - 8, x + 8, y - R + 1]); ctx.fill(); stroke(ctx);
      }
      ctx.fillStyle = extra.dazed ? '#ffffff' : '#ff5470'; ell(ctx, x - 5, y - 2, 2.4, extra.dazed ? 1 : 3.2); ctx.fill(); ell(ctx, x + 5, y - 2, 2.4, extra.dazed ? 1 : 3.2); ctx.fill();
      if (extra.armored) { ctx.strokeStyle = B.accent; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.75 + Math.sin(t * 5) * 0.2; circ(ctx, x, y, R + 9); ctx.stroke(); ctx.globalAlpha = 1; }
      if (extra.dazed) for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; ctx.fillStyle = '#ffe14a'; star(ctx, x + Math.cos(a) * 12, y - R - 8 + Math.sin(a) * 3, 2.6, 4, 0.4); ctx.fill(); }
      break;
    }
    case 'keepsake': case 'keep': {
      const K = extra.def || { shape: 'ball', color: '#ff7a5a' }, c = K.color, bob = o.type === 'keepsake' ? Math.sin(t * 3) * 1.5 : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ell(ctx, x, y + 10, 8, 2.5); ctx.fill();
      if (o.type === 'keepsake') { ctx.globalAlpha = 0.3 + Math.sin(t * 4) * 0.12; ctx.fillStyle = '#fff6b0'; circ(ctx, x, y, 12); ctx.fill(); ctx.globalAlpha = 1; }
      y += bob;
      switch (K.shape) {
        case 'hoop': ctx.strokeStyle = c; ctx.lineWidth = 3; ell(ctx, x, y, 7, 9); ctx.stroke(); ctx.fillStyle = darken(c, 0.4); rr(ctx, x - 1.5, y + 8, 3, 3, 1); ctx.fill(); break;
        case 'stone': ctx.fillStyle = '#8b8f9c'; ell(ctx, x, y + 5, 10, 6); ctx.fill(); stroke(ctx); ctx.fillStyle = c; ell(ctx, x, y + 3, 6, 3); ctx.fill(); break;
        case 'post': ctx.fillStyle = '#8a6a4f'; rr(ctx, x - 3, y - 11, 6, 21, 2); ctx.fill(); stroke(ctx); ctx.fillStyle = c; for (const dy of [-7, -1, 5]) { rr(ctx, x - 5, y + dy, 10, 2.5, 1); ctx.fill(); } break;
        case 'perch': ctx.fillStyle = '#8a6a4f'; rr(ctx, x - 1.5, y - 8, 3, 18, 1); ctx.fill(); stroke(ctx); ctx.fillStyle = c; rr(ctx, x - 9, y - 11, 18, 3.5, 1.5); ctx.fill(); stroke(ctx); break;
        case 'lantern': ctx.fillStyle = '#5a3a22'; rr(ctx, x - 1.5, y, 3, 10, 1); ctx.fill(); ctx.fillStyle = c; rr(ctx, x - 5, y - 11, 10, 12, 3); ctx.fill(); stroke(ctx); ctx.fillStyle = '#fffbe0'; circ(ctx, x, y - 5, 2.5); ctx.fill(); break;
        case 'crown': ctx.fillStyle = c; poly(ctx, [x - 8, y + 6, x - 8, y - 6, x - 4, y - 1, x, y - 9, x + 4, y - 1, x + 8, y - 6, x + 8, y + 6]); ctx.fill(); stroke(ctx); ctx.fillStyle = '#e0263c'; circ(ctx, x, y + 2, 1.8); ctx.fill(); break;
        case 'crystal': ctx.fillStyle = c; poly(ctx, [x, y - 12, x + 6, y - 2, x, y + 9, x - 6, y - 2]); ctx.fill(); stroke(ctx); ctx.fillStyle = lighten(c, 0.5); poly(ctx, [x, y - 10, x + 2, y - 2, x, y, x - 2, y - 3]); ctx.fill(); break;
        case 'statue': ctx.fillStyle = c; rr(ctx, x - 7, y + 4, 14, 6, 2); ctx.fill(); stroke(ctx); rr(ctx, x - 3, y - 4, 6, 9, 2); ctx.fill(); stroke(ctx); ctx.beginPath(); ctx.arc(x, y - 8, 5, 0.6, 5.2); ctx.lineTo(x - 1, y - 8); ctx.closePath(); ctx.fill(); stroke(ctx); break;
        case 'tree': ctx.fillStyle = '#4a3050'; rr(ctx, x - 2, y, 4, 10, 1); ctx.fill(); ctx.fillStyle = c; for (const [dx, dy, r] of [[-5, -3, 6], [5, -3, 6], [0, -9, 6]]) { circ(ctx, x + dx, y + dy, r); ctx.fill(); } ctx.fillStyle = lighten(c, 0.5); for (const [dx, dy] of [[-5, -4], [3, -9], [6, -1]]) { circ(ctx, x + dx, y + dy, 1.3); ctx.fill(); } break;
        case 'fountain': ctx.fillStyle = '#9aa0b4'; ell(ctx, x, y + 6, 11, 5); ctx.fill(); stroke(ctx); ctx.fillStyle = c; ell(ctx, x, y + 5, 8.5, 3.2); ctx.fill(); ctx.fillStyle = '#9aa0b4'; rr(ctx, x - 1.5, y - 4, 3, 9, 1); ctx.fill(); stroke(ctx); ctx.strokeStyle = lighten(c, 0.5); ctx.lineWidth = 1.4; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.quadraticCurveTo(x + sd * 5, y - 11 - Math.sin(t * 5), x + sd * 6, y + 3); ctx.stroke(); } break;
        case 'flowers': ctx.fillStyle = '#5a3a22'; rr(ctx, x - 10, y + 2, 20, 8, 3); ctx.fill(); stroke(ctx); for (const [dx, dy, i] of [[-6, 1, 0], [0, -1, 1], [6, 1, 2], [-3, 5, 3], [4, 5, 4]]) { ctx.fillStyle = '#3f9a4a'; ctx.fillRect(x + dx - 0.5, y + dy, 1, 4); ctx.fillStyle = i % 2 ? c : lighten(c, 0.45); circ(ctx, x + dx, y + dy - 1, 2.6); ctx.fill(); ctx.fillStyle = '#fff3b0'; circ(ctx, x + dx, y + dy - 1, 0.9); ctx.fill(); } break;
        case 'bench': ctx.fillStyle = darken(c, 0.35); ctx.fillRect(x - 9, y + 3, 2, 7); ctx.fillRect(x + 7, y + 3, 2, 7); ctx.fillStyle = c; rr(ctx, x - 11, y + 1, 22, 4, 1.5); ctx.fill(); stroke(ctx); rr(ctx, x - 11, y - 7, 22, 5, 1.5); ctx.fill(); stroke(ctx); break;
        case 'banner': ctx.fillStyle = '#6b4423'; rr(ctx, x - 1, y - 13, 2, 23, 1); ctx.fill(); stroke(ctx); ctx.fillStyle = c; poly(ctx, [x + 1, y - 12, x + 12, y - 9 + Math.sin(t * 4) * 1.2, x + 1, y - 4]); ctx.fill(); stroke(ctx); break;
        default: ctx.fillStyle = c; circ(ctx, x, y + 2, 8); ctx.fill(); stroke(ctx); ctx.strokeStyle = lighten(c, 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y + 2, 8, 3.6, 5.6); ctx.stroke();
      }
      break;
    }
    case 'fire': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(ctx, x, y + 9, 9, 3); ctx.fill();
      ctx.fillStyle = '#5a3a22'; rr(ctx, x - 8, y + 5, 16, 4, 2); ctx.fill(); stroke(ctx);
      for (const [dx, h, c, ph] of [[-4, 13, '#ff5a1f', 0], [4, 12, '#ff5a1f', 2], [0, 18, '#ff8a2a', 1], [0, 10, '#ffd84a', 3]]) {
        const f = 1 + Math.sin(t * 9 + ph) * 0.14, w = c === '#ffd84a' ? 3 : 5;
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + dx - w, y + 6); ctx.quadraticCurveTo(x + dx - w, y + 6 - h * f * 0.5, x + dx + Math.sin(t * 7 + ph) * 1.5, y + 6 - h * f); ctx.quadraticCurveTo(x + dx + w, y + 6 - h * f * 0.5, x + dx + w, y + 6); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'bramble': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 9, 10, 3); ctx.fill();
      ctx.fillStyle = '#3f6b3a'; for (const [dx, dy, r] of [[-5, 3, 6], [5, 3, 6], [0, -3, 7], [0, 5, 6]]) { circ(ctx, x + dx, y + dy, r); ctx.fill(); }
      ctx.strokeStyle = '#5b3d2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 9, y + 8); ctx.quadraticCurveTo(x - 2, y - 8, x + 3, y + 2); ctx.quadraticCurveTo(x + 6, y + 8, x + 9, y - 6); ctx.stroke();
      ctx.fillStyle = '#e8e2c8'; for (const [dx, dy] of [[-7, 2], [-3, -5], [2, -1], [6, 4], [7, -4], [-1, 6]]) { poly(ctx, [x + dx, y + dy - 2.5, x + dx + 1.6, y + dy + 1, x + dx - 1.6, y + dy + 1]); ctx.fill(); }
      break;
    }
    case 'boulder': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(ctx, x, y + 9, 11, 3); ctx.fill();
      ctx.fillStyle = '#8b8f9c'; poly(ctx, [x - 10, y + 8, x - 11, y - 2, x - 5, y - 10, x + 4, y - 11, x + 10, y - 4, x + 11, y + 8]); ctx.fill(); stroke(ctx);
      if (S.shade) { ctx.fillStyle = '#b2b6c2'; poly(ctx, [x - 8, y - 2, x - 4, y - 8, x + 3, y - 9, x + 1, y - 3]); ctx.fill(); }
      ctx.strokeStyle = '#4a4d58'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + 2, y - 10); ctx.lineTo(x - 1, y - 3); ctx.lineTo(x + 3, y + 1); ctx.lineTo(x, y + 8); ctx.moveTo(x - 1, y - 3); ctx.lineTo(x - 6, y); ctx.stroke();
      break;
    }
    case 'fog': {
      for (const [dx, dy, r, ph] of [[-7, 4, 9, 0], [7, 4, 9, 1], [0, -4, 10, 2], [-4, -1, 8, 3], [5, -2, 8, 4]]) {
        ctx.globalAlpha = 0.93; ctx.fillStyle = ph % 2 ? '#e9eef5' : '#d6dee9'; circ(ctx, x + dx + Math.sin(t * 1.2 + ph) * 1.5, y + dy, r); ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'gong': { // the shadow spirit's strike rings it
      const sh = o.shake > 0 ? Math.sin(t * 60) * 2 : 0, c = '#d9a23c';
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 11, 10, 2.5); ctx.fill();
      ctx.fillStyle = '#7a4a2b'; ctx.fillRect(x - 10, y - 11, 2.5, 22); ctx.fillRect(x + 7.5, y - 11, 2.5, 22); rr(ctx, x - 12, y - 13, 24, 3.5, 1.5); ctx.fill(); stroke(ctx);
      ctx.fillStyle = o.rung > 0 ? lighten(c, 0.4) : c; circ(ctx, x + sh, y + 1, 7.5); ctx.fill(); stroke(ctx); ctx.fillStyle = darken(c, 0.25); circ(ctx, x + sh, y + 1, 2.5); ctx.fill();
      if (o.rung > 0 && o.time > 0 && o.rung < 1e8) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y + 1, 10.5, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.min(1, o.rung / o.time)); ctx.stroke(); }
      break;
    }
    case 'mirror': { // turns a bolt of light
      const up = o.flip !== 'down';
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 7, 2.2); ctx.fill();
      ctx.fillStyle = '#7a7f8c'; ctx.fillRect(x - 1.2, y + 2, 2.4, 9);
      ctx.save(); ctx.translate(x, y - 1); ctx.rotate(up ? -Math.PI / 4 : Math.PI / 4); ctx.fillStyle = '#5a6070'; rr(ctx, -11, -2.6, 22, 5.2, 2); ctx.fill(); stroke(ctx); ctx.fillStyle = '#dff6ff'; rr(ctx, -9.5, -1.4, 19, 2.8, 1); ctx.fill(); ctx.globalAlpha = 0.5 + Math.sin(t * 4) * 0.3; ctx.fillStyle = '#fff'; ctx.fillRect(-4, -1.4, 5, 2.8); ctx.globalAlpha = 1; ctx.restore();
      break;
    }
    case 'lamp': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 8, 2.5); ctx.fill();
      ctx.fillStyle = P.wall; rr(ctx, x - 6, y + 3, 12, 8, 2); ctx.fill(); stroke(ctx);
      const c = extra.lit ? P.gateLight : darken(P.gateLight, 0.6);
      if (extra.lit) { ctx.globalAlpha = 0.3 + 0.12 * Math.sin(t * 4); ctx.fillStyle = P.gateLight; circ(ctx, x, y - 4, 12); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.fillStyle = c; poly(ctx, [x, y - 12, x + 5, y - 3, x, y + 4, x - 5, y - 3]); ctx.fill(); stroke(ctx);
      if (S.shade) { ctx.fillStyle = lighten(c, 0.45); poly(ctx, [x, y - 10, x + 2, y - 3, x, y - 1, x - 1, y - 4]); ctx.fill(); }
      break;
    }
    case 'heal': case 'treat': case 'crystal': {
      const b = Math.sin(t * 3 + x) * 1.4, big = o.type === 'crystal', c = o.type === 'treat' ? '#5fd07a' : big ? '#ff7ad1' : '#ff5470', k = big ? 1.5 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 9, 5 * k, 1.8); ctx.fill();
      if (big) { ctx.globalAlpha = 0.3 + Math.sin(t * 4) * 0.12; ctx.fillStyle = '#ffd6f2'; circ(ctx, x, y + b, 13); ctx.fill(); ctx.globalAlpha = 1; }
      const hy = y + b - 1;
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, hy + 6 * k); ctx.bezierCurveTo(x - 9 * k, hy - 1 * k, x - 4 * k, hy - 8 * k, x, hy - 3 * k); ctx.bezierCurveTo(x + 4 * k, hy - 8 * k, x + 9 * k, hy - 1 * k, x, hy + 6 * k); ctx.fill(); stroke(ctx);
      ctx.fillStyle = lighten(c, 0.6); ell(ctx, x - 2.2 * k, hy - 2.6 * k, 1.5 * k, 1 * k, -0.5); ctx.fill();
      if (o.type === 'treat') { ctx.strokeStyle = darken(c, 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, hy - 2); ctx.lineTo(x, hy + 5); ctx.stroke(); }
      if (big) { ctx.fillStyle = '#ffffff'; star(ctx, x + 6, hy - 7, 2.4, 4, 0.4); ctx.fill(); }
      break;
    }
    case 'gtree': { // a tree a creature planted: sprout, sapling, then a fruit tree
      const st = extra.stage || 0, c = extra.color || '#4fae5a', fc = extra.fruitColor || '#ff5a5a', sw = Math.sin(t * 1.6 + x) * 0.8;
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 4 + st * 4, 1.6 + st * 0.8); ctx.fill();
      if (st === 0) { ctx.fillStyle = '#7a5a3a'; ell(ctx, x, y + 9, 5, 2); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y + 9); ctx.lineTo(x + sw * 0.4, y + 3); ctx.stroke(); ctx.fillStyle = c; ell(ctx, x - 3 + sw * 0.4, y + 3, 3, 1.6); ctx.fill(); ell(ctx, x + 3 + sw * 0.4, y + 2, 3, 1.6); ctx.fill(); }
      else if (st === 1) { ctx.fillStyle = '#8a6a3a'; ctx.fillRect(x - 1.2, y - 2, 2.4, 12); ctx.fillStyle = c; circ(ctx, x + sw * 0.5, y - 5, 6.5); ctx.fill(); stroke(ctx); }
      else {
        ctx.fillStyle = '#8a6a3a'; rr(ctx, x - 2.5, y - 6, 5, 16, 2); ctx.fill(); stroke(ctx);
        ctx.fillStyle = c; for (const [dx, dy, r] of [[-7, -10, 8], [7, -10, 8], [0, -17, 9.5]]) { circ(ctx, x + dx + sw * 0.5, y + dy, r); ctx.fill(); stroke(ctx); }
        ctx.fillStyle = lighten(c, 0.3); circ(ctx, x - 3 + sw * 0.5, y - 19, 3); ctx.fill();
        const spots = [[-8, -8], [6, -13], [0, -5], [9, -6]]; for (let i = 0; i < Math.min(extra.fruits || 0, spots.length); i++) { ctx.fillStyle = fc; circ(ctx, x + spots[i][0] + sw * 0.5, y + spots[i][1], 2.8); ctx.fill(); stroke(ctx, 0.7); }
      }
      break;
    }
    case 'dojo': { // a practice mat and a training post
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 11, 13, 3); ctx.fill();
      ctx.fillStyle = '#c0453a'; rr(ctx, x - 12, y + 2, 24, 9, 2); ctx.fill(); stroke(ctx); ctx.fillStyle = '#f0e6c8'; rr(ctx, x - 9, y + 4, 18, 5, 1); ctx.fill();
      ctx.fillStyle = '#9a6a3a'; rr(ctx, x - 2, y - 12, 4, 17, 1.5); ctx.fill(); stroke(ctx); rr(ctx, x - 8, y - 7, 16, 3, 1.5); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#e9d9b0'; circ(ctx, x, y - 13, 4); ctx.fill(); stroke(ctx); ctx.fillStyle = '#2a2533'; ctx.fillRect(x - 4, y - 14.5, 8, 1.8);
      break;
    }
    case 'material': {
      const K = extra.def || { shape: 'rock', color: '#8b8f9c' }, c = K.color, b = Math.sin(t * 3 + x) * 1.2;
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 9, 7, 2.2); ctx.fill();
      ctx.fillStyle = c;
      if (K.shape === 'cloud') { for (const [dx, dy, r] of [[-4, 2, 4.5], [1, -1, 5.5], [5, 3, 3.8]]) { circ(ctx, x + dx, y + dy + b, r); ctx.fill(); stroke(ctx); } ctx.fillStyle = c; rr(ctx, x - 7, y + 2 + b, 14, 4.5, 2); ctx.fill(); }
      else if (K.shape === 'wood') { ctx.save(); ctx.translate(x, y + b + 2); ctx.rotate(-0.35); rr(ctx, -9, -3, 18, 6, 3); ctx.fill(); stroke(ctx); ctx.fillStyle = lighten(c, 0.4); ell(ctx, 8, 0, 1.6, 2.4); ctx.fill(); ctx.restore(); }
      else { poly(ctx, [x - 7, y + 6 + b, x - 5, y - 3 + b, x, y - 7 + b, x + 6, y - 2 + b, x + 7, y + 6 + b]); ctx.fill(); stroke(ctx); ctx.fillStyle = lighten(c, 0.35); poly(ctx, [x - 3, y - 2 + b, x, y - 5 + b, x + 2, y - 1 + b]); ctx.fill(); }
      break;
    }
    case 'site': {
      const A = extra.def || { way: 'up', color: '#bfe3ff' }, c = A.color;
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 11, 12, 3); ctx.fill();
      if (!extra.built) { // a build site: posts, a plank and a sign in the area's color
        ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x - 10, y - 8, 2.5, 19); ctx.fillRect(x + 7.5, y - 8, 2.5, 19); rr(ctx, x - 11, y - 3, 22, 3, 1); ctx.fill(); stroke(ctx);
        ctx.fillStyle = c; rr(ctx, x - 6, y - 13, 12, 9, 2); ctx.fill(); stroke(ctx);
        ctx.fillStyle = darken(c, 0.5); const ay = y - 8.5; if (A.way === 'up') poly(ctx, [x, ay - 3, x + 3.5, ay + 2, x - 3.5, ay + 2]); else if (A.way === 'down') poly(ctx, [x, ay + 3, x + 3.5, ay - 2, x - 3.5, ay - 2]); else poly(ctx, [x + 3.5, ay, x - 2, ay - 3, x - 2, ay + 3]); ctx.fill();
      } else if (A.way === 'up') { // a ladder of light into a cloud
        ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 4, y + 11); ctx.lineTo(x - 4, y - 8); ctx.moveTo(x + 4, y + 11); ctx.lineTo(x + 4, y - 8); for (let i = 0; i < 5; i++) { ctx.moveTo(x - 4, y + 8 - i * 4); ctx.lineTo(x + 4, y + 8 - i * 4); } ctx.stroke();
        ctx.fillStyle = c; for (const [dx, dy, r] of [[-6, -10, 5], [0, -13, 6.5], [7, -10, 5]]) { circ(ctx, x + dx, y + dy + Math.sin(t * 2) * 0.8, r); ctx.fill(); stroke(ctx); }
      } else if (A.way === 'down') { // steps into a glowing hole
        ctx.fillStyle = '#1a1626'; ell(ctx, x, y + 3, 11, 8); ctx.fill(); stroke(ctx);
        ctx.fillStyle = darken(c, 0.2); for (let i = 0; i < 3; i++) ctx.fillRect(x - 6 + i * 2, y + 6 - i * 3.5, 12 - i * 4, 2.5);
        ctx.globalAlpha = 0.5 + Math.sin(t * 3) * 0.2; ctx.fillStyle = c; circ(ctx, x, y - 2, 2.5); ctx.fill(); ctx.globalAlpha = 1;
      } else { // a boardwalk
        ctx.fillStyle = '#b98d62'; for (let i = 0; i < 5; i++) { rr(ctx, x - 11 + i * 4.6, y - 2 + (i % 2), 4, 12, 1); ctx.fill(); stroke(ctx, 0.7); }
        ctx.fillStyle = c; ctx.fillRect(x + 8, y - 12, 1.5, 11); poly(ctx, [x + 9.5, y - 12, x + 9.5, y - 6, x + 3, y - 9]); ctx.fill();
      }
      break;
    }
    case 'coin': {
      const b = Math.sin(t * 4 + x) * 1.2, w = Math.abs(Math.cos(t * 3 + x)) * 3.4 + 1.2;
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ell(ctx, x, y + 8, 4, 1.5); ctx.fill();
      ctx.fillStyle = '#ffcf3a'; ell(ctx, x, y + b, w, 4.6); ctx.fill(); stroke(ctx, 0.8);
      ctx.fillStyle = '#fff3b0'; ell(ctx, x - w * 0.25, y + b - 1, w * 0.3, 1.6); ctx.fill();
      break;
    }
    case 'power': {
      const K = extra.def || { color: '#ff6a2a' }, c = K.color, b = Math.sin(t * 3 + x) * 1.6;
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 9, 6, 2); ctx.fill();
      ctx.globalAlpha = 0.3 + Math.sin(t * 5) * 0.12; ctx.fillStyle = c; circ(ctx, x, y + b, 11); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = c; poly(ctx, [x, y - 8 + b, x + 6.5, y + b, x, y + 8 + b, x - 6.5, y + b]); ctx.fill(); stroke(ctx);
      ctx.fillStyle = lighten(c, 0.6); poly(ctx, [x, y - 5 + b, x + 3, y + b, x, y + 2 + b, x - 3, y + b]); ctx.fill();
      ctx.fillStyle = '#ffffff'; star(ctx, x + 4, y - 5 + b, 2.2, 4, 0.4); ctx.fill();
      break;
    }
    case 'swap': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 11, 3); ctx.fill();
      ctx.fillStyle = '#3fb8a8'; ctx.beginPath(); ctx.arc(x, y + 2, 11, Math.PI, 0); ctx.lineTo(x + 11, y + 11); ctx.lineTo(x - 11, y + 11); ctx.closePath(); ctx.fill(); stroke(ctx);
      ctx.fillStyle = '#12303a'; ctx.beginPath(); ctx.arc(x, y + 3, 7.5, Math.PI, 0); ctx.lineTo(x + 7.5, y + 11); ctx.lineTo(x - 7.5, y + 11); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#9ff5e6'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      for (const k of [0, Math.PI]) { const a = t * 2 + k; ctx.beginPath(); ctx.arc(x, y + 4, 4.2, a, a + 2.2); ctx.stroke(); }
      break;
    }
    case 'stall':
    case 'shop': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 11, 13, 3); ctx.fill();
      ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 10, y - 9, 2, 9); ctx.fillRect(x + 8, y - 9, 2, 9);
      ctx.fillStyle = '#8a5a2b'; rr(ctx, x - 11, y - 1, 22, 12, 2); ctx.fill(); stroke(ctx);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#ff6b6b'; ctx.fillRect(x - 13 + i * 4.34, y - 14, 4.4, 6); }
      rr(ctx, x - 13, y - 14, 26, 6, 1); stroke(ctx);
      ctx.fillStyle = '#ffcf3a'; circ(ctx, x, y + 5, 3); ctx.fill(); stroke(ctx, 0.7);
      break;
    }
    case 'exit': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, x, y + 10, 11, 3); ctx.fill();
      ctx.fillStyle = P.uiAccent; ctx.beginPath(); ctx.arc(x, y + 2, 11.5, Math.PI, 0); ctx.lineTo(x + 11.5, y + 11); ctx.lineTo(x - 11.5, y + 11); ctx.closePath(); ctx.fill(); stroke(ctx);
      ctx.fillStyle = lighten(P.uiAccent, 0.55 + 0.25 * Math.sin(t * 3)); ctx.beginPath(); ctx.arc(x, y + 3, 8, Math.PI, 0); ctx.lineTo(x + 8, y + 11); ctx.lineTo(x - 8, y + 11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; star(ctx, x, y + 4 + Math.sin(t * 3) * 1.5, 3.4, 4, 0.4); ctx.fill();
      break;
    }
    case 'food': case 'animal':
      if (extra.item) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ell(ctx, x, y + 8, 6, 2); ctx.fill();
        drawItem(ctx, extra.item, x + (extra.dx || 0), y + (o.type === 'food' ? Math.sin(t * 2.5 + x) * 1.2 : 0), t + x);
      }
      break;
  }
}

// ---------- creatures ----------
function wingShape(ctx, side, kind, size, color, bx, by, t) {
  ctx.save(); ctx.translate(side * bx, by); ctx.scale(side * size, size); ctx.rotate(-0.25 + Math.sin(t * 6) * 0.18);
  ctx.fillStyle = color;
  if (kind === 'bat') { poly(ctx, [0, 0, 8, -6, 7, -1, 9.5, 2, 5.5, 1.5, 4.5, 5, 0, 3]); ctx.fill(); stroke(ctx); }
  else { for (const [ex, ey, rx, ry, rot] of [[5, -2.5, 5, 2.1, -0.5], [5.5, 0.3, 4.6, 1.9, -0.15], [4.4, 2.6, 3.4, 1.6, 0.2]]) { ell(ctx, ex, ey, rx, ry, rot); ctx.fill(); stroke(ctx); } }
  ctx.restore();
}
function wispShape(ctx, shape, x, y, color, t) {
  ctx.fillStyle = color;
  if (shape === 'star') { star(ctx, x, y, 2.6, 4, 0.4); ctx.fill(); }
  else if (shape === 'leaf') { ell(ctx, x, y, 1.5, 2.8, 0.5); ctx.fill(); }
  else if (shape === 'flame') { poly(ctx, [x, y - 3.2 - Math.sin(t * 9) * 0.6, x + 2, y + 0.5, x, y + 2.2, x - 2, y + 0.5]); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.quadraticCurveTo(x + 2.6, y + 0.5, x, y + 2); ctx.quadraticCurveTo(x - 2.6, y + 0.5, x, y - 3); ctx.fill(); }
  stroke(ctx, 0.7);
}

// L is a "look" made by creature.js. x,y is where the feet stand.
export function drawCreature(ctx, L, x, y, s = 1, t = 0, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (!o.noShadow) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, 0, 0, 7, 2.4); ctx.fill(); }
  if (o.tilt) ctx.rotate(o.tilt);
  if (L.stage === 'egg') {
    ctx.rotate(Math.sin(t * 2.2) * 0.07 * (o.wobble ?? 1));
    ctx.fillStyle = L.body; ell(ctx, 0, -8, 6.5, 8.2); ctx.fill(); stroke(ctx);
    ctx.fillStyle = lighten(L.body, 0.45); circ(ctx, -2, -11, 1.6); ctx.fill(); circ(ctx, 2.5, -6.5, 1.2); ctx.fill(); circ(ctx, -1.5, -4, 1); ctx.fill();
    ctx.restore(); return;
  }
  if (L.stage === 'cocoon') {
    const p = 1 + Math.sin(t * 8) * 0.06; ctx.scale(p, p);
    ctx.fillStyle = L.body; ell(ctx, 0, -9, 7.5, 9.5); ctx.fill(); stroke(ctx);
    ctx.strokeStyle = L.wisp; ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, -9, 7.5, 9.5 - i * 3, 0, 0.3, Math.PI - 0.3); ctx.stroke(); }
    ctx.restore(); return;
  }
  const R = 7, bw = R * (0.8 + 0.2 * (L.round ?? 1)), tipH = R * (1.2 + 0.55 * (L.tip ?? 0.5));
  const bob = Math.sin(t * 3 + (o.phase || 0)) * 0.6;
  const by = -R - 1.8 + bob, eyeR = R * 0.2 * (L.eyeSize ?? 1);

  // behind the body
  if (L.wings) { wingShape(ctx, -1, L.wings, L.wingSize || 1, L.wingColor, bw * 0.7, by - 1.5, t); wingShape(ctx, 1, L.wings, L.wingSize || 1, L.wingColor, bw * 0.7, by - 1.5, t); }
  if (L.tail === 'curl') { ctx.strokeStyle = S.outline > 0 ? S.outlineColor : darken(L.body, 0.25); ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(bw + 2.5, by + 3.5, 2.8, Math.PI * 0.6, Math.PI * 2.4); ctx.stroke(); ctx.strokeStyle = L.feet; ctx.lineWidth = 2; ctx.stroke(); }
  if (L.tail === 'fin') { ctx.fillStyle = L.accent; poly(ctx, [bw - 1, by + 3, bw + 6, by - 1, bw + 4.5, by + 3, bw + 6, by + 7]); ctx.fill(); stroke(ctx); }
  if (L.ears) for (const sx of [-1, 1]) { ctx.fillStyle = L.body; poly(ctx, [sx * bw * 0.35, by - R * 0.95, sx * (bw + 4.5), by - R * 1.55, sx * bw * 0.95, by - R * 0.3]); ctx.fill(); stroke(ctx); }
  if (L.fins) for (const sx of [-1, 1]) { ctx.fillStyle = L.accent; poly(ctx, [sx * bw * 0.85, by - 1, sx * (bw + 5.5), by - 3.5, sx * (bw + 4), by + 4]); ctx.fill(); stroke(ctx); }
  if (L.horns || L.hornNubs) {
    const k = L.horns ? 1 : 0.5;
    for (const sx of [-1, 1]) { ctx.fillStyle = L.hornColor; poly(ctx, [sx * bw * 0.35, by - R * 0.95, sx * (bw * 0.75 + 3 * k), by - R * (0.95 + 0.9 * k), sx * bw * 0.85, by - R * 0.5]); ctx.fill(); stroke(ctx); }
  }

  // feet
  ctx.fillStyle = L.feet;
  for (const sx of [-1, 1]) { ell(ctx, sx * 3.2, -1.2, L.legs ? 3.4 : 2.4, L.legs ? 1.9 : 1.6); ctx.fill(); stroke(ctx); }

  // droplet body
  ctx.fillStyle = L.body;
  ctx.beginPath(); ctx.moveTo(0, by - tipH);
  ctx.bezierCurveTo(bw * 0.3, by - tipH * 0.62, bw, by - R * 0.6, bw, by);
  ctx.ellipse(0, by, bw, R, 0, 0, Math.PI);
  ctx.bezierCurveTo(-bw, by - R * 0.6, -bw * 0.3, by - tipH * 0.62, 0, by - tipH);
  ctx.closePath(); ctx.fill(); stroke(ctx);
  if (S.shade) { ctx.fillStyle = L.belly; ell(ctx, 0, by + R * 0.38, bw * 0.55, R * 0.42); ctx.fill(); }
  if (L.stripe) { ctx.strokeStyle = L.stripe; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-bw * 0.5, by + R * 0.62); ctx.quadraticCurveTo(0, by + R * 0.95, bw * 0.5, by + R * 0.62); ctx.stroke(); }
  if (L.marks) { ctx.fillStyle = L.accent; poly(ctx, [-1.8, by - tipH * 0.62, 0, by - tipH * 0.3, 1.8, by - tipH * 0.62, 0, by - tipH * 0.48]); ctx.fill(); }
  if (L.legs) { ctx.strokeStyle = L.accent; ctx.lineWidth = 1.1; ctx.lineCap = 'round'; ctx.beginPath(); for (const sx of [-1, 1]) { ctx.moveTo(sx * bw * 0.62, by + 1); ctx.lineTo(sx * bw * 0.9, by + 0.2); ctx.moveTo(sx * bw * 0.58, by + 3); ctx.lineTo(sx * bw * 0.86, by + 2.4); } ctx.stroke(); }

  // arms
  for (const sx of [-1, 1]) {
    ctx.fillStyle = L.body; ell(ctx, sx * bw * 0.98, by + R * 0.3, 1.7, 2.1, sx * 0.4); ctx.fill(); stroke(ctx);
    if (L.claws) { ctx.strokeStyle = L.accent; ctx.lineWidth = 1; ctx.beginPath(); for (const d of [-1, 0, 1]) { ctx.moveTo(sx * (bw + 0.8), by + R * 0.3 + d * 1.2); ctx.lineTo(sx * (bw + 3), by + R * 0.3 + d * 1.6 + 0.8); } ctx.stroke(); }
  }

  // face
  const ex = bw * 0.4, ey = by - R * 0.02;
  if (o.asleep) { ctx.strokeStyle = L.eye; ctx.lineWidth = 1; ctx.beginPath(); for (const sx of [-1, 1]) { ctx.moveTo(sx * ex - 1.4, ey); ctx.lineTo(sx * ex + 1.4, ey); } ctx.stroke(); }
  else for (const sx of [-1, 1]) {
    ctx.fillStyle = L.eye; ell(ctx, sx * ex, ey, eyeR, eyeR * 1.25); ctx.fill();
    ctx.fillStyle = '#ffffff'; circ(ctx, sx * ex - eyeR * 0.3, ey - eyeR * 0.45, eyeR * 0.35); ctx.fill();
    if (L.horns) { ctx.strokeStyle = S.outlineColor; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx * (ex + eyeR + 0.6), ey - eyeR * 1.7); ctx.lineTo(sx * (ex - eyeR), ey - eyeR * 0.9); ctx.stroke(); }
  }
  ctx.strokeStyle = L.horns ? L.accent : darken(L.body, 0.5); ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, by + R * 0.28, 1.5, 0.25, Math.PI - 0.25); ctx.stroke();

  // above the head
  const wy = by - tipH - 4 + Math.sin(t * 2.5 + (o.phase || 0)) * 0.8;
  if (L.halo || L.haloFaint) { ctx.globalAlpha = L.halo ? 1 : 0.5; ctx.strokeStyle = L.accent; ctx.lineWidth = L.halo ? 1.6 : 1.1; ctx.beginPath(); ctx.ellipse(0, wy + 1, 4.6, 1.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
  else wispShape(ctx, L.horns ? 'flame' : L.wispShape, 0, wy, L.wisp, t);
  ctx.restore();
}

// ---------- playable spirits ----------
export function drawSpirit(ctx, ch, x, y, t = 0, o = {}) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, 0, 0, 6, 2.2); ctx.fill();
  ctx.translate(0, Math.sin(t * 4) * 1.2 - 3);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * (0.25 + 0.08 * Math.sin(t * 5)); ctx.fillStyle = ch.glow; circ(ctx, 0, -11, 11); ctx.fill(); ctx.globalAlpha = ga;
  const w = Math.sin(t * 6) * 1.6 * (o.moving ? 1.6 : 1);
  if (ch.side === 'dark') for (const sx of [-1, 1]) { ctx.fillStyle = ch.glow; poly(ctx, [sx * 2.2, -18.5, sx * 6.8, -23.5, sx * 5.4, -16]); ctx.fill(); stroke(ctx); }
  ctx.fillStyle = ch.body; ctx.beginPath(); ctx.arc(0, -13, 6.5, Math.PI, 0);
  ctx.bezierCurveTo(6.5, -5, 2.5 + w, -3, w, 1); ctx.bezierCurveTo(-2.5 + w, -3, -6.5, -5, -6.5, -13);
  ctx.closePath(); ctx.fill(); stroke(ctx);
  if (S.shade) { ctx.fillStyle = lighten(ch.body, 0.3); ell(ctx, -2.2, -16, 2, 1.3, -0.5); ctx.fill(); }
  const look = o.dirX || 0;
  ctx.fillStyle = ch.eye; ell(ctx, -2.4 + look, -12.5, 1.3, 1.9); ctx.fill(); ell(ctx, 2.4 + look, -12.5, 1.3, 1.9); ctx.fill();
  if (ch.side === 'light') { ctx.fillStyle = ch.glow; star(ctx, 0, -23 + Math.sin(t * 3), 2.6, 4, 0.4); ctx.fill(); stroke(ctx, 0.7); }
  ctx.restore();
}

// A small ready-made scene for previews in the Studio.
// Professor Notaboy: two boys in one long coat. o.st is what is happening to them, o.k runs 0 to 1 through it.
export function drawProfessor(ctx, x, y, t = 0, o = {}) {
  const P = o.P, st = o.st || 'stand', k = o.k || 0, top = P.boys[o.swap ? 1 : 0], low = P.boys[o.swap ? 0 : 1], ink = '#2b2018';
  const F = (c, w = 0.9) => { ctx.fillStyle = c; ctx.fill(); stroke(ctx, w); }, hand = (a, b, c) => { circ(ctx, a, b, 1.7); F(c, 0.7); };
  const face = (b, a, c, mood) => {
    circ(ctx, a, c, 5); F(b.skin);
    ctx.beginPath(); ctx.arc(a, c - 0.8, 5.1, Math.PI * 1.02, -0.02); ctx.quadraticCurveTo(a + 2, c - 3.4, a, c - 2.2); ctx.quadraticCurveTo(a - 3, c - 3.6, a - 5, c - 0.8); ctx.closePath(); F(b.hair, 0.7);
    ctx.strokeStyle = ctx.fillStyle = ink; ctx.lineWidth = 0.8; ctx.lineCap = 'round';
    if (mood === 'dazed') { for (const d of [-2, 2]) { ctx.beginPath(); ctx.moveTo(a + d - 1, c); ctx.lineTo(a + d + 1, c + 1.4); ctx.moveTo(a + d + 1, c); ctx.lineTo(a + d - 1, c + 1.4); ctx.stroke(); } ell(ctx, a, c + 3.2, 1.1, 0.9); ctx.fill(); }
    else if (mood === 'panic') { for (const d of [-2, 2]) { ctx.fillStyle = '#fff'; circ(ctx, a + d, c + 0.4, 1.4); ctx.fill(); ctx.fillStyle = ink; circ(ctx, a + d + Math.sin(t * 14) * 0.5, c + 0.4, 0.6); ctx.fill(); } ell(ctx, a, c + 3.4, 1.5, 0.8); ctx.fill(); }
    else if (mood === 'squint') { ctx.beginPath(); ctx.moveTo(a - 3, c - 0.4); ctx.lineTo(a - 1, c + 0.6); ctx.lineTo(a - 3, c + 1.4); ctx.moveTo(a + 3, c - 0.4); ctx.lineTo(a + 1, c + 0.6); ctx.lineTo(a + 3, c + 1.4); ctx.stroke(); }
    else { circ(ctx, a - 1.9, c + 0.6, 0.7); ctx.fill(); circ(ctx, a + 1.9, c + 0.6, 0.7); ctx.fill(); }
  };
  const tash = (a, b, r) => { ctx.save(); ctx.translate(a, b); ctx.rotate(r); ctx.beginPath(); ctx.moveTo(0, -0.6); ctx.quadraticCurveTo(-4, -1.6, -7, -2.6); ctx.quadraticCurveTo(-5, 2.4, 0, 1); ctx.quadraticCurveTo(5, 2.4, 7, -2.6); ctx.quadraticCurveTo(4, -1.6, 0, -0.6); ctx.closePath(); F(P.moustache, 0.7); ctx.restore(); };
  const topHat = (a, b, r) => { ctx.save(); ctx.translate(a, b); ctx.rotate(r); ell(ctx, 0, 0, 7.6, 1.7); F(P.hat); poly(ctx, [-5, -0.4, -5.6, -12, 5.6, -12, 5, -0.4]); F(P.hat); ctx.fillStyle = P.trim; ctx.fillRect(-5, -3, 10, 2); ctx.restore(); };
  const stick = () => { ctx.lineCap = 'round'; for (const [c, w] of [[ink, 2.6], ['#7a4f2a', 1.5]]) { ctx.beginPath(); ctx.moveTo(12, 11); ctx.lineTo(12, -19); ctx.quadraticCurveTo(12, -24, 8.6, -22); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); } };
  const boy = (b, a, c, r, mood, wave = 0) => { ctx.save(); ctx.translate(a, c); ctx.rotate(r); rr(ctx, -4, -1, 8, 9, 2); F(b.shirt); ell(ctx, -2.4, 9, 2.2, 1.4); F('#5a3a22', 0.7); ell(ctx, 2.4, 9, 2.2, 1.4); F('#5a3a22', 0.7); hand(-5.4, 2 - wave, b.skin); hand(5.4, 1 + wave, b.skin); face(b, 0, -5, mood); ctx.restore(); };
  const heapCoat = a => { ctx.beginPath(); ctx.moveTo(a - 12, 11); ctx.quadraticCurveTo(a - 9, 2, a - 2, 4); ctx.quadraticCurveTo(a + 6, 3, a + 12, 11); ctx.closePath(); F(P.coat); };
  ctx.save(); ctx.translate(x, y + 11); ctx.scale(0.92, 0.92); ctx.translate(0, -11);
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ell(ctx, st === 'fall' ? 6 * k : st === 'heap' || st === 'scramble' ? 6 : 0, 12, st === 'heap' || st === 'scramble' ? 28 : 10, 2.6); ctx.fill();
  if (st === 'fall') {
    const q = k * k, fly = Math.sin(k * Math.PI);
    heapCoat(-13 * k); boy(low, 1 + 2 * k, 2, 0.12 * k, 'squint', 2); boy(top, 20 * k, -18 + 21 * q - fly * 5, 1.1 * k, 'squint', 3);
    topHat(-22 * k, -27 + 34 * q - fly * 12, -2.4 * k); tash(-6 * k, -20 + 29 * q - fly * 8, 3 * k);
  } else if (st === 'heap') {
    const up = k > 0.55, jit = up ? Math.sin(t * 26) * 0.6 : 0;
    heapCoat(-13); topHat(-22, 9, -0.5); tash(-6, 9.5, 0.2);
    boy(low, 3 + jit, 1, up ? 0 : 0.12, up ? 'panic' : 'dazed', up ? 2 : 0); boy(top, 20 - jit, up ? 1.5 : 3, up ? 0.15 : 0.75, up ? 'panic' : 'dazed', up ? 2 : 0);
    if (!up) for (let i = 0; i < 6; i++) { const a = t * 5 + i * 2.09, cx = i < 3 ? 3 : 25; ctx.fillStyle = '#ffe07a'; star(ctx, cx + Math.cos(a) * 7, (i < 3 ? -11 : -6) + Math.sin(a) * 2, 1.5); ctx.fill(); }
  } else if (st === 'scramble') {
    const c = 6 - 6 * k;
    for (let i = 0; i < 5; i++) { const a = t * 13 + i * 1.26, r = 12; const b = i % 2 ? top : low; hand(c + Math.cos(a) * r, -1 + Math.sin(a * 1.3) * 9, b.skin); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + t * 4; circ(ctx, c + Math.cos(a) * 9, 1 + Math.sin(a) * 6, 6 + Math.sin(t * 17 + i * 2) * 1.2); ctx.fillStyle = i % 2 ? '#efe6d2' : '#ddd0b6'; ctx.fill(); }
    topHat(c + Math.sin(t * 15) * 8, -9 + Math.cos(t * 18) * 4, Math.sin(t * 12)); tash(c + Math.cos(t * 14) * 9, 1 + Math.sin(t * 16) * 5, t * 9);
  } else {
    // standing. Now and then something slips: the moustache, a hand too many, a lump in the coat
    const c = (t + x * 0.37) % 15, calm = st === 'stand', slip = calm && c > 3 && c < 5 ? Math.sin((c - 3) / 2 * Math.PI) : 0, extra = calm && c > 7 && c < 9 ? Math.sin((c - 7) / 2 * Math.PI) : 0, lump = calm && c > 11 && c < 13 ? Math.sin((c - 11) * 9) * 1.4 : 0;
    const tilt = st === 'wobble' ? Math.sin(t * 17) * (0.05 + 0.2 * k) : st === 'pose' ? Math.sin(k * 9) * 0.09 * (1 - k) : Math.sin(t * 1.7 + x) * 0.028 + (o.nervous ? Math.sin(t * 30) * 0.012 : 0);
    ctx.translate(0, 11); ctx.rotate(tilt); ctx.translate(0, -11);
    ell(ctx, -3.4, 11, 3, 1.6); F('#222222', 0.8); ell(ctx, 3.4, 11, 3, 1.6); F('#222222', 0.8);
    if (extra > 0) hand(-8 - 5 * extra, -9 + Math.sin(t * 12) * 1.5, low.skin);
    ctx.beginPath(); ctx.moveTo(-6, -19); ctx.quadraticCurveTo(-8.2 - lump, -4, -8.5, 10); ctx.lineTo(8.5, 10); ctx.quadraticCurveTo(8.2 + lump, -4, 6, -19); ctx.closePath(); F(P.coat);
    ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(0, 10); stroke(ctx, 0.6);
    const open = st === 'wobble' ? 0.25 : (t * 0.6 + x) % 3 < 0.12 ? 0.1 : 1; ell(ctx, 0, -3, 4.6, 2.2 * Math.max(0.3, open)); ctx.fillStyle = '#1e1826'; ctx.fill();
    if (open > 0.5) for (const d of [-1.6, 1.6]) { circ(ctx, d, -3, 1.1); ctx.fillStyle = '#fff'; ctx.fill(); circ(ctx, d + Math.sin(t * 0.9) * 0.5, -3, 0.55); ctx.fillStyle = ink; ctx.fill(); }
    ctx.fillStyle = '#e2b84a'; for (const b of [-13, -8.5, 4, 8]) { circ(ctx, 1.8, b, 0.8); ctx.fill(); }
    poly(ctx, [-4, -19, 0, -16, -4, -13]); F(P.trim, 0.7); poly(ctx, [4, -19, 0, -16, 4, -13]); F(P.trim, 0.7);
    stick(); hand(11.5, -8, top.skin); hand(-8, 2, low.skin);
    face(top, 0, -23, st === 'wobble' ? 'squint' : '');
    ctx.strokeStyle = '#222'; ctx.lineWidth = 0.8; for (const d of [-2.1, 2.1]) { circ(ctx, d, -22.4, 1.8); ctx.stroke(); }
    tash(0.4 + slip, -20 + slip * 2.5 + (o.talking ? Math.sin(t * 20) * 0.5 : 0), st === 'pose' ? 0.18 + (1 - k) * 2.6 : 0.18 + slip * 0.7);
    topHat(0, -27, st === 'pose' ? 0.35 * (1 - k) : Math.sin(t * 1.7 + x) * 0.03);
    if (o.nervous) { ctx.fillStyle = '#9fdcff'; const q = (t * 0.9) % 1; ell(ctx, 6.6, -25 + q * 6, 0.8, 1.3); ctx.globalAlpha = 1 - q; ctx.fill(); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  if (o.mark && (st === 'stand' || st === 'pose')) { ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(o.mark, x + 0.8, y - 39.2); ctx.fillStyle = o.mark === '?' ? '#8fe6ff' : '#ffd84a'; ctx.fillText(o.mark, x, y - 40); }
}
export function drawBubble(ctx, text, x, y) {
  ctx.font = 'bold 7.5px sans-serif'; ctx.textAlign = 'center'; const w = ctx.measureText(text).width + 9;
  rr(ctx, x - w / 2, y - 12, w, 12.5, 4); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 0.9; ctx.stroke();
  poly(ctx, [x - 2.5, y + 0.1, x + 2.5, y + 0.1, x, y + 4]); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.fillStyle = '#3a2a10'; ctx.fillText(text, x, y - 3);
}
export function drawPreviewScene(ctx, w, h, t, drawActors) {
  const rows = ['####T#####', '#..,..~~.#', '#.==..~~.#', '#.==.....T', '#...,..L.#', '##########'];
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) drawTile(ctx, rows[y][x], x, y, t);
  if (drawActors) drawActors();
}
