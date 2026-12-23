// Weapons, trail food and special items: how they look. What they do and cost is in items.json under "gear".
// The game and the Studio both draw with this file. Everything is drawn around (x, y), about 20 units across.
const INK = '#2b2018';
const line = (c, pts, w, col) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineJoin = c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
const ink = (c, w = 0.9) => { c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = INK; c.stroke(); };
const poly = (c, pts, col, w = 0.9) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fillStyle = col; c.fill(); if (w) ink(c, w); };
const ball = (c, x, y, r, col, w = 0.9) => { c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fillStyle = col; c.fill(); if (w) ink(c, w); };
const oval = (c, x, y, a, b, col, w = 0.9) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 6.283); c.fillStyle = col; c.fill(); if (w) ink(c, w); };
const box = (c, x, y, w, h, r, col, lw = 0.9) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = col; c.fill(); if (lw) ink(c, lw); };
const starP = (c, x, y, r, col, n = 5, k = 0.45, w = 0.9) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = col; c.fill(); if (w) ink(c, w); };

export const WEAPON_LOOKS = { spark: 'Spark', claws: 'Claws', bow: 'Bow', staff: 'Staff', disc: 'Disc', sword: 'Sword', spear: 'Spear', hammer: 'Hammer' };
export const ITEM_LOOKS = { bun: 'Bun', bowl: 'Bowl', roll: 'Roll', jelly: 'Jelly', mint: 'Mint leaf', pie: 'Pie', cookie: 'Cookie', feather: 'Feather', pouch: 'Pouch', charm: 'Charm' };
export const BOOST_KINDS = { heal: 'Heals hearts', healAll: 'Fills both spirits\' hearts', jump: 'Jumps higher', speed: 'Moves faster', recover: 'Moves recover quicker', guard: 'Blocks hits', reveal: 'Shows hidden things', magnet: 'Pulls coins in', flash: 'Stuns enemies close by', revive: 'Saves you once, by itself' };

// Weapons are drawn standing upright: handle at the bottom, business end at the top.
export function drawWeapon(c, w, x, y, t = 0, s = 1, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); const col = w.color || '#ffd95a';
  switch (w.look) {
    case 'claws': for (const k of [-5, 0, 5]) { c.beginPath(); c.moveTo(k - 2, 7); c.quadraticCurveTo(k - 3, -2, k + 2.4, -9); c.quadraticCurveTo(k + 2, 0, k + 1.6, 7); c.closePath(); c.fillStyle = col; c.fill(); ink(c); } break;
    case 'bow': c.beginPath(); c.arc(-4, 0, 9, -1.25, 1.25); c.lineWidth = 3.6; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2; c.strokeStyle = col; c.stroke(); line(c, [-1.2, -8.5, -1.2, 8.5], 0.7, '#fff6df'); line(c, [-7, 0, 7, 0], 1.1, '#8a5a34'); poly(c, [6, -2.4, 10.4, 0, 6, 2.4], '#fff6df', 0.7); break;
    case 'staff': line(c, [0, 10, 0, -3], 3.2, INK); line(c, [0, 10, 0, -3], 1.8, '#8a5a34'); c.globalAlpha = 0.35; ball(c, 0, -6, 6.5 + Math.sin(t * 4) * 0.6, col, 0); c.globalAlpha = 1; box(c, -3.6, -10, 7.2, 8, 1.6, col); line(c, [0, -9.6, 0, -2.4], 0.7, INK); poly(c, [-4.6, -10, 4.6, -10, 0, -13], '#7a4f2a'); break;
    case 'disc': c.rotate(t * 3); ball(c, 0, 0, 8, col); ball(c, 0, 0, 3.4, '#2a1650'); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); poly(c, [6, -2.4, 11, 0, 6, 2.4], '#fff6df', 0.7); } break;
    case 'sword': poly(c, [-2, 4, -2, -8, 0, -12, 2, -8, 2, 4], col); line(c, [0, 2, 0, -8], 0.7, '#fff'); box(c, -5, 3.6, 10, 2.4, 1, '#c9a24a'); box(c, -1.4, 6, 2.8, 5, 1, '#4a2f6e'); break;
    case 'spear': line(c, [0, 12, 0, -5], 3, INK); line(c, [0, 12, 0, -5], 1.7, '#6b4a2f'); poly(c, [-3, -4, 0, -13, 3, -4, 0, -2], col); for (const [k, d] of [[2, 1], [6, -1]]) poly(c, [0, k, d * 4, k - 2.4, 0, k + 2], col, 0.6); break;
    case 'hammer': line(c, [0, 11, 0, -3], 3.4, INK); line(c, [0, 11, 0, -3], 2, '#6b4a2f'); box(c, -8, -11, 16, 9, 2.4, col); starP(c, 0, -6.5, 3, '#ffe07a', 5, 0.45, 0.6); break;
    default: c.globalAlpha = 0.35; ball(c, 0, 0, 9 + Math.sin(t * 5), col, 0); c.globalAlpha = 1; starP(c, 0, 0, 8, col, 4, 0.38); ball(c, 0, 0, 1.8, '#fff', 0);
  }
  c.restore();
}
export function drawBoost(c, b, x, y, t = 0, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s); const col = b.color || '#ffcf7a';
  switch (b.look) {
    case 'bowl': oval(c, 0, -1, 8, 3, '#8a4a2a'); c.beginPath(); c.moveTo(-8, -1); c.quadraticCurveTo(-7, 8, 0, 8); c.quadraticCurveTo(7, 8, 8, -1); c.closePath(); c.fillStyle = '#e9dfc8'; c.fill(); ink(c); oval(c, 0, -1, 6.4, 2.1, col, 0); for (const k of [-3, 2]) line(c, [k, -5, k + Math.sin(t * 3 + k) * 1.4, -9], 1, 'rgba(255,255,255,0.75)'); break;
    case 'roll': for (const [k, a] of [[5, 7], [1, 6], [-3, 5], [-7, 4]]) oval(c, 0, k, a, 2.7, col); ball(c, 0, -8.4, 1.8, '#7fd06a', 0.7); break;
    case 'jelly': { const w = Math.sin(t * 6) * 0.7; c.beginPath(); c.moveTo(-7 - w, 7); c.quadraticCurveTo(-7, -8 + w, 0, -8 + w); c.quadraticCurveTo(7, -8 + w, 7 + w, 7); c.closePath(); c.fillStyle = col; c.fill(); ink(c); oval(c, -2.4, -3, 1.6, 2.6, 'rgba(255,255,255,0.65)', 0); poly(c, [1, -1, 4, -1, 1.6, 2, 4, 2, -1, 6, 0.4, 2.8, -1.4, 2.8], '#fff6df', 0); break; }
    case 'mint': for (const [a, k] of [[-0.7, -4], [0.7, 4], [0, 0]]) { c.save(); c.translate(k * 0.6, 1); c.rotate(a); oval(c, 0, -4, 3, 6.5, col); line(c, [0, 1, 0, -8], 0.6, 'rgba(255,255,255,0.7)'); c.restore(); } line(c, [0, 2, 0, 8], 1.4, '#3f7a48'); break;
    case 'pie': poly(c, [-9, 1, 9, 1, 6.5, 8, -6.5, 8], '#c9ccd6'); c.beginPath(); c.arc(0, 1, 9, Math.PI, 0); c.closePath(); c.fillStyle = col; c.fill(); ink(c); for (const k of [-4, 0, 4]) line(c, [k, -5, k * 1.4, -1], 0.9, '#8a5a34'); break;
    case 'cookie': ball(c, 0, 0, 8, col); for (const k of [-3, 3]) { ball(c, k, -1.6, 2.6, '#fff6df', 0.7); ball(c, k, -1.6, 1.1, '#2b2018', 0); } poly(c, [-1.4, 1.4, 1.4, 1.4, 0, 4], '#f2a33c', 0.6); break;
    case 'feather': c.rotate(0.5); c.globalAlpha = 0.3; ball(c, 0, -1, 9 + Math.sin(t * 4), col, 0); c.globalAlpha = 1; c.beginPath(); c.moveTo(0, 8); c.quadraticCurveTo(-7, -2, 0, -10); c.quadraticCurveTo(7, -2, 0, 8); c.fillStyle = col; c.fill(); ink(c); line(c, [0, 10, 0, -7], 0.9, '#fff6df'); break;
    case 'pouch': c.beginPath(); c.moveTo(-4, -4); c.quadraticCurveTo(-10, 8, 0, 8); c.quadraticCurveTo(10, 8, 4, -4); c.closePath(); c.fillStyle = '#8a5a7a'; c.fill(); ink(c); poly(c, [-5, -8, 5, -8, 3.4, -3.6, -3.4, -3.6], '#a8749a'); starP(c, 0, 2.4, 3.6, col, 4, 0.4, 0.6); break;
    case 'charm': c.beginPath(); c.arc(0, -1, 6, Math.PI, 0); c.lineTo(6, 6); c.lineTo(2.4, 6); c.lineTo(2.4, 0); c.arc(0, -1, 2.4, 0, Math.PI, true); c.lineTo(-2.4, 6); c.lineTo(-6, 6); c.closePath(); c.fillStyle = col; c.fill(); ink(c); box(c, -6, 4, 3.6, 3, 0.4, '#fff', 0.7); box(c, 2.4, 4, 3.6, 3, 0.4, '#fff', 0.7); break;
    default: oval(c, 0, 1, 8.4, 6.6, col); oval(c, -1, -1.6, 5, 2.4, 'rgba(255,255,255,0.4)', 0); for (const [a, b2] of [[-3, 0], [1, -2], [4, 1]]) ball(c, a, b2, 0.8, '#fff6df', 0);
  }
  c.restore();
}
export function drawShard(c, x, y, t = 0, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha = 0.3 + 0.1 * Math.sin(t * 4); ball(c, 0, 0, 10, '#b14dff', 0); c.globalAlpha = 1;
  poly(c, [0, -10, 4, -3, 2.4, 8, -2, 9, -4.4, -1], '#8a4be0'); poly(c, [0, -10, 4, -3, 0, 0], '#e3b8ff', 0); line(c, [0, -9, 0, 7], 0.7, 'rgba(255,255,255,0.7)'); c.restore();
}
// Lying in a level: a soft glow and a slow bob, so it reads as something to pick up.
export function drawPickup(c, o, x, y, t, def) {
  const b = Math.sin(t * 3 + x) * 1.6; oval(c, x, y + 10, 6, 2, 'rgba(0,0,0,0.2)', 0);
  if (o.type === 'shard') return drawShard(c, x, y + b, t, 0.9); if (!def) return;
  c.globalAlpha = 0.28; ball(c, x, y + b, 11, def.color || '#fff', 0); c.globalAlpha = 1;
  if (o.type === 'weapon') drawWeapon(c, def, x, y + b, t, 0.85, 0.5); else drawBoost(c, def, x, y + b, t, 0.85);
}
// In a spirit's hand. k runs 1 to 0 through a swing.
export function drawHeld(c, w, x, y, dir, k, t) {
  if (!w || w.look === 'claws' || w.look === 'spark') return;
  const d = dir < 0 ? -1 : 1, far = w.look === 'spear' ? k * 9 : 0;
  c.save(); c.translate(x + d * (9 + far), y - 8 + Math.sin(t * 3) * 0.6); c.scale(d, 1);
  drawWeapon(c, w, 0, 0, w.look === 'disc' ? t * 0.3 : t, 0.62, w.look === 'bow' ? 0 : w.look === 'spear' && k > 0 ? 1.57 : 0.35 + (k > 0 ? (1 - k) * 1.9 - 0.7 : 0)); c.restore();
}
