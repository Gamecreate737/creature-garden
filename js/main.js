// The game. Content (creatures, items, maps, races, styles) is read from the data folder,
// which the Studio edits. Nothing about content is written into this file.
import { TILE, setStyle, getStyle, drawTile, drawCreature, drawSpirit, drawItem, drawObject, darken, lighten } from './draw.js';
import * as CR from './creature.js';
import { input, initInput, readMove, endFrame } from './input.js';

const W = 480, H = 270, $ = id => document.getElementById(id);
const cv = $('screen'), ctx = cv.getContext('2d');
const FILES = ['styles', 'creatures', 'items', 'characters', 'maps', 'races', 'balance'];
const D = {};
const SAVE_KEY = 'creature-garden-save-v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];

let res = 1, save, scene = null, mode = 'loading', race = null, time = 0, soundOn = true;

// ---------- data, style, save ----------
async function loadData() {
  await Promise.all(FILES.map(async f => { D[f] = await (await fetch(`data/${f}.json?v=${Date.now()}`)).json(); }));
  applyStyle();
}
function applyStyle() {
  const st = D.styles.styles[D.styles.active] || Object.values(D.styles.styles)[0];
  setStyle(st); res = st.res || 1;
  cv.width = W * res; cv.height = H * res;
  cv.style.imageRendering = st.smooth ? 'auto' : 'pixelated';
  const r = document.documentElement.style;
  r.setProperty('--ui-bg', st.palette.uiBg); r.setProperty('--ui-text', st.palette.uiText); r.setProperty('--ui-accent', st.palette.uiAccent);
  fit();
}
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px';
  cv.style.left = (innerWidth - W * s) / 2 + 'px'; cv.style.top = (innerHeight - H * s) / 2 + 'px';
}
addEventListener('resize', fit);

function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && Array.isArray(s.creatures)) return s; } catch { }
  return { creatures: [], bag: {}, charIdx: 0, medals: {}, egg: true };
}
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save, (k, v) => (k[0] === '_' || k === 'cocoon') ? undefined : v)); } catch { }
}
const curChar = () => D.characters[save.charIdx % D.characters.length];
const sideWord = ch => ch.side === 'light' ? 'light' : 'shadow';
function itemById(id) {
  for (const kind of ['foods', 'animals']) { const it = D.items[kind].find(i => i.id === id); if (it) return { ...it, kind }; }
  return null;
}
const bagCount = kind => D.items[kind].reduce((n, i) => n + (save.bag[i.id] || 0), 0);

// ---------- sound (placeholder blips only; no music has been chosen) ----------
let ac;
function beep(f = 660, d = 0.08, type = 'square', v = 0.035) {
  if (!soundOn) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f; g.gain.value = v;
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
  } catch { }
}
const chime = notes => notes.forEach((n, i) => setTimeout(() => beep(n, 0.14, 'triangle', 0.06), i * 110));

// ---------- toasts and panels ----------
function toast(text, ms = 2800) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  $('toasts').append(t); while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), ms);
}
const wrap = $('panelWrap'), pan = $('panel');
function openPanel(title, body, buttons) {
  pan.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = title; pan.append(h);
  if (body) { const b = document.createElement('div'); b.className = 'body'; if (typeof body === 'string') b.innerHTML = body; else b.append(body); pan.append(b); }
  const grid = document.createElement('div'); grid.className = 'btns';
  for (const b of buttons) {
    const btn = document.createElement('button'); btn.type = 'button';
    if (b.icon) btn.append(b.icon);
    const span = document.createElement('span'); span.innerHTML = b.label; btn.append(span);
    if (b.wide) btn.className = 'wide';
    if (b.disabled) btn.disabled = true;
    btn.onclick = () => { beep(520, 0.05); (b.fn || closePanel)(); };
    grid.append(btn);
  }
  pan.append(grid);
  wrap.hidden = false; input.locked = true; pan.scrollTop = 0;
  const first = grid.querySelector('button:not(:disabled)'); if (first && !input.touch) first.focus();
}
function closePanel() { wrap.hidden = true; input.locked = false; if (document.activeElement) document.activeElement.blur(); }
function panelKey(code) {
  const btns = [...pan.querySelectorAll('button:not(:disabled)')]; if (!btns.length) return;
  let i = btns.indexOf(document.activeElement);
  if (code === 'ArrowDown' || code === 'ArrowRight' || code === 'KeyS' || code === 'KeyD' || code === 'Tab') btns[(i + 1 + btns.length) % btns.length].focus();
  else if (code === 'ArrowUp' || code === 'ArrowLeft' || code === 'KeyW' || code === 'KeyA') btns[(i - 1 + btns.length) % btns.length].focus();
  else if (code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyE') (i >= 0 ? btns[i] : btns[0]).click();
  else if (code === 'Escape') btns[btns.length - 1].click();
}

function iconCanvas(px, units, draw) {
  const k = document.createElement('canvas'); k.width = k.height = px * 2; k.style.width = k.style.height = px + 'px';
  const g = k.getContext('2d'); g.scale(px * 2 / units, px * 2 / units); draw(g); return k;
}
const creatureIcon = (c, px = 88) => iconCanvas(px, 34, g => drawCreature(g, CR.look(D, c), 17, 31, 1, 0));
const itemIcon = (it, px = 30) => iconCanvas(px, 20, g => drawItem(g, it, 10, 10, 0));

// ---------- scenes ----------
const buddyAlign = () => scene && scene.buddy ? scene.buddy.form.split('_')[0] : null;
const buddyIs = t => !!(scene && scene.buddy) && scene.buddy.form.split('_')[1] === t;
function enterMap(id, quiet, buddy) {
  const m = D.maps[id];
  if (buddy && (m.kind !== 'level' || buddy.stage !== 'adult')) buddy = null;
  scene = {
    id, kind: m.kind, map: m, tiles: m.tiles.map(r => r.split('')), w: m.tiles[0].length, h: m.tiles.length,
    objs: [], parts: [], buddy: buddy || null, hearts: 3 + (buddy && buddy.form.startsWith('light_') ? D.balance.companion.lightHearts : 0), keys: 0, invuln: 0, pushT: 0, found: 0,
    player: { x: (m.start.x + 0.5) * TILE, y: (m.start.y + 0.85) * TILE, dirX: 0, moving: false }
  };
  scene.bx = scene.player.x - 12; scene.by = scene.player.y;
  for (const o of m.objects) {
    if (o.type === 'egg' && !save.egg) continue;
    scene.objs.push(makeObj(o.type === 'egg' && save.eggAt ? { ...o, ...save.eggAt } : o));
  }
  if (m.kind === 'garden') {
    for (const c of save.creatures) {
      if (c.x == null || hitAt(c.x, c.y, false)) placeCreature(c);
      if (CR.readyToEvolve(D, c)) c.cocoon = 3.5;
    }
  }
  mode = 'world'; $('raceHud').hidden = true; $('bagBtn').hidden = false;
  updateHud();
  if (!quiet) toast(m.name);
}
function makeObj(o) {
  const c = { ...o, tx: o.x, ty: o.y, px: (o.x + 0.5) * TILE, py: (o.y + 0.5) * TILE };
  if (o.type === 'enemy') { c.ax = c.px; c.ay = c.py; c.bx = (o.to.x + 0.5) * TILE; c.by = (o.to.y + 0.5) * TILE; c.k = 0; c.dir = 1; }
  return c;
}
function placeCreature(c) {
  for (let i = 0; i < 80; i++) {
    const x = (2 + Math.random() * (scene.w - 4)) * TILE, y = (2 + Math.random() * (scene.h - 4)) * TILE;
    if (!hitAt(x, y, false)) { c.x = x; c.y = y; return; }
  }
  c.x = scene.player.x; c.y = scene.player.y;
}
const tileAt = (tx, ty) => (scene.tiles[ty] && scene.tiles[ty][tx]) || '#';
function tileSolid(ch, forPlayer) {
  if (ch === '#' || ch === 'T') return true;
  // an evolved companion opens new ground: swimmers cross water, climbers scale vines, flyers cross chasms
  if (ch === '~') return !forPlayer || !buddyIs('swim');
  if (ch === 'v') return !forPlayer || !buddyIs('climb');
  if (ch === 'o') return !forPlayer || !buddyIs('fly');
  if (ch === 'L') return !forPlayer || curChar().side !== 'light';
  if (ch === 'S') return !forPlayer || curChar().side !== 'dark';
  return false;
}
const SOLID_OBJ = ['block', 'door', 'egg', 'portal', 'raceGate'];
function solidObjAt(tx, ty) {
  return scene.objs.find(o => !o.gone && o.tx === tx && o.ty === ty && (SOLID_OBJ.includes(o.type) || (o.type === 'gate' && !o.open)));
}
function hitAt(x, y, forPlayer) {
  const l = x - 5.5, r = x + 5.5, t = y - 9, b = y - 0.5;
  for (let ty = Math.floor(t / TILE); ty <= Math.floor(b / TILE); ty++)
    for (let tx = Math.floor(l / TILE); tx <= Math.floor(r / TILE); tx++) {
      if (tileSolid(tileAt(tx, ty), forPlayer)) return { tile: tileAt(tx, ty) };
      const o = solidObjAt(tx, ty); if (o) return { obj: o };
    }
  return null;
}
function inGateTile() {
  const p = scene.player;
  for (const [dx, dy] of [[-5.5, -9], [5.5, -9], [-5.5, -0.5], [5.5, -0.5]]) {
    if ('LS'.includes(tileAt(Math.floor((p.x + dx) / TILE), Math.floor((p.y + dy) / TILE)))) return true;
  }
  return false;
}

function updateHud() {
  const ch = curChar();
  $('who').textContent = `${ch.name} · ${sideWord(ch)} spirit`;
  $('status').innerHTML = scene && scene.kind === 'level'
    ? `<span class="heart">${'♥'.repeat(Math.max(0, scene.hearts))}</span>${scene.keys ? ` <span class="key">Key ×${scene.keys}</span>` : ''}${scene.buddy ? ` · with ${scene.buddy.name}` : ''}` : '';
}
function burst(x, y, color, n = 10, kind = 'spark') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, v = 15 + Math.random() * 35;
    scene.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.6 + Math.random() * 0.5, max: 1.1, color, kind });
  }
}

function switchChar() {
  if (D.characters.length < 2) return;
  if (inGateTile()) { toast("You can't switch while inside a gate."); return; }
  save.charIdx = (save.charIdx + 1) % D.characters.length;
  const ch = curChar(), p = scene.player;
  burst(p.x, p.y - 12, ch.glow, 12); beep(ch.side === 'light' ? 880 : 220, 0.12, 'triangle', 0.06);
  toast(`Now playing ${ch.name}, a ${sideWord(ch)} spirit. ${ch.ability}`);
  updateHud(); persist();
}

function nearest() {
  const p = scene.player, px = p.x, py = p.y - 6; let best = null, bd = 31;
  for (const o of scene.objs) {
    if (o.gone || !['egg', 'portal', 'raceGate'].includes(o.type)) continue;
    const d = Math.hypot(o.px - px, o.py - py); if (d < bd) { bd = d; best = { kind: o.type, o, x: o.px, y: o.py - 16 }; }
  }
  if (scene.kind === 'garden') for (const c of save.creatures) {
    if (c.cocoon > 0) continue;
    const d = Math.hypot(c.x - px, c.y - 6 - py) - 8; if (d < Math.min(bd, 21)) { bd = d; best = { kind: 'creature', c, x: c.x, y: c.y - 30 }; }
  }
  return best;
}
const A_LABEL = { egg: 'Hatch', portal: 'Enter', raceGate: 'Race', creature: 'Care' };

// ---------- world update ----------
function step(p, dx, dy, dt) {
  if (!dx && !dy) return;
  const h = hitAt(p.x + dx, p.y + dy, true);
  if (!h) { p.x += dx; p.y += dy; return; }
  const o = h.obj; if (!o) return;
  if (o.type === 'block') {
    // A block that lands on a plate clicks into place, so a puzzle can't be overshot.
    if (scene.objs.some(q => q.type === 'plate' && q.tx === o.tx && q.ty === o.ty)) return;
    scene.blockHit = true; scene.pushT += dt;
    if (scene.pushT > 0.22) {
      scene.pushT = 0;
      const nx = o.tx + Math.sign(dx), ny = o.ty + Math.sign(dy), ch = tileAt(nx, ny);
      const free = !tileSolid(ch, false) && !'LS'.includes(ch) && !scene.objs.some(q => !q.gone && q !== o && q.tx === nx && q.ty === ny && q.type !== 'plate' && q.type !== 'enemy');
      if (free) { o.tx = nx; o.ty = ny; beep(170, 0.07); }
    }
  } else if (o.type === 'door') {
    if (scene.keys > 0) { scene.keys--; o.gone = true; toast('The key turns. The vault is open.'); chime([660, 880]); updateHud(); }
    else if (!scene.doorHint) { scene.doorHint = true; toast('Locked. There must be a key somewhere.'); }
  }
}
function hurt() {
  scene.hearts--; scene.invuln = 1.8; beep(110, 0.25, 'sawtooth', 0.06);
  const p = scene.player;
  burst(p.x, p.y - 10, '#ff5470', 10);
  if (scene.hearts <= 0) {
    enterMap('garden', true); persist();
    toast('Your spirit faded and drifted home. You kept what you found.', 4000);
    return true;
  }
  p.x = (scene.map.start.x + 0.5) * TILE; p.y = (scene.map.start.y + 0.85) * TILE;
  toast('Ouch! A thornling sent you back to the entrance.'); updateHud();
  return false;
}

function updateWorld(dt) {
  const p = scene.player;
  if (input.bPressed) switchChar();
  scene.blockHit = false;
  const CO = D.balance.companion;
  const sp = 74 * (curChar().speed || 1) * (buddyIs('run') ? CO.runSpeed : 1);
  p.moving = !!(input.x || input.y);
  if (input.x) p.dirX = Math.sign(input.x);
  step(p, input.x * sp * dt, 0, dt); step(p, 0, input.y * sp * dt, dt);
  if (!scene.blockHit) scene.pushT = 0;
  if (scene.invuln > 0) scene.invuln -= dt;

  const ptx = Math.floor(p.x / TILE), pty = Math.floor((p.y - 4) / TILE);
  for (const o of scene.objs) {
    if (o.gone) continue;
    if (o.type === 'block') { const gx = (o.tx + 0.5) * TILE, gy = (o.ty + 0.5) * TILE, k = Math.min(1, dt * 16); o.px += (gx - o.px) * k; o.py += (gy - o.py) * k; }
    else if (o.type === 'plate') {
      const was = o.pressed;
      const down = (ptx === o.tx && pty === o.ty) || scene.objs.some(b => b.type === 'block' && b.tx === o.tx && b.ty === o.ty);
      // a timed plate keeps its gate open for a few seconds after you step off
      if (down) o.hold = o.timer || 0; else if (o.hold > 0) o.hold -= dt;
      o.pressed = down || o.hold > 0;
      if (o.pressed && !was) { beep(330, 0.08); if (o.timer && !o.said) { o.said = true; toast('A gate opens somewhere ahead, but not for long. Run!'); } }
    }
    else if (o.type === 'food' || o.type === 'animal') {
      o.dx = o.type === 'animal' ? Math.sin(time * 1.3 + o.px) * 5 : 0;
      if (Math.hypot(o.px + o.dx - p.x, o.py - (p.y - 6)) < 13) {
        const it = itemById(o.id); o.gone = true; scene.found++;
        const al = buddyAlign(), lucky = Math.random() < (al === 'neutral' ? CO.neutralDouble : 0) + (buddyIs('balanced') ? CO.balancedDouble : 0);
        if (it) { save.bag[o.id] = (save.bag[o.id] || 0) + (lucky ? 2 : 1); toast(lucky ? `${scene.buddy.name} sniffed out a second one! Found: ${it.name} ×2` : `Found: ${it.name}`, lucky ? 2400 : 1600); burst(o.px, o.py, it.color, 8); chime([784, 1047]); persist(); }
      }
    }
    else if (o.type === 'key') { if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 13) { o.gone = true; scene.keys++; toast('You found a key.'); chime([880, 1175]); updateHud(); } }
    else if (o.type === 'enemy') {
      const len = Math.hypot(o.bx - o.ax, o.by - o.ay) || 1;
      o.k += o.dir * (o.speed || 40) * (buddyAlign() === 'dark' ? CO.darkEnemySlow : 1) * dt / len;
      if (o.k >= 1) { o.k = 1; o.dir = -1; } if (o.k <= 0) { o.k = 0; o.dir = 1; }
      o.px = o.ax + (o.bx - o.ax) * o.k; o.py = o.ay + (o.by - o.ay) * o.k;
      if (scene.invuln <= 0 && Math.hypot(o.px - p.x, o.py - (p.y - 7)) < 13) { if (hurt()) return; }
    }
  }
  for (const g of scene.objs) {
    if (g.type !== 'gate') continue;
    const was = g.open, held = scene.objs.some(pl => pl.type === 'plate' && pl.opens === g.id && pl.pressed);
    const standing = Math.abs(p.x - g.px) < 18.5 && Math.abs(p.y - 5 - g.py) < 18.5;
    g.open = held || (was && standing);
    if (g.open !== was) { beep(g.open ? 440 : 200, 0.15, 'triangle', 0.06); if (g.open && !g.said) { g.said = true; toast('A gate rumbles open.'); } }
  }
  if (scene.kind === 'garden') updateCreatures(dt);
  if (scene.buddy) {
    const gx = p.x - (p.dirX || 1) * 15, gy = p.y + 1, k = Math.min(1, dt * 5);
    scene.bx += (gx - scene.bx) * k; scene.by += (gy - scene.by) * k;
  }

  const near = nearest();
  scene.near = near;
  if (input.aPressed) {
    if (near) interact(near);
    else if (scene.kind === 'garden' && !save.creatures.length) toast('Walk up to the blue egg, then press A.');
  }
}

function updateCreatures(dt) {
  for (const c of save.creatures) {
    if (c.cocoon > 0) { c.cocoon -= dt; if (c.cocoon <= 0) finishEvolve(c); continue; }
    c._t = (c._t || 0) - dt;
    if (c._t <= 0) {
      c._t = 2 + Math.random() * 4; c._gx = null;
      if (Math.random() < 0.7) {
        const a = Math.random() * 6.283, d = 20 + Math.random() * 50, nx = c.x + Math.cos(a) * d, ny = c.y + Math.sin(a) * d;
        if (!hitAt(nx, ny, false)) { c._gx = nx; c._gy = ny; }
      }
    }
    if (c._gx != null) {
      const dx = c._gx - c.x, dy = c._gy - c.y, d = Math.hypot(dx, dy);
      if (d < 1) c._gx = null;
      else { const nx = c.x + dx / d * 14 * dt, ny = c.y + dy / d * 14 * dt; if (hitAt(nx, ny, false)) c._gx = null; else { c.x = nx; c.y = ny; } }
    }
  }
}

// ---------- garden actions ----------
function interact(n) {
  if (n.kind === 'egg') {
    openPanel('A blue egg', 'It is warm, and something inside is tapping back.', [
      { label: 'Hatch it', fn: () => hatch(n.o) }, { label: 'Not yet' }]);
  } else if (n.kind === 'creature') carePanel(n.c);
  else if (n.kind === 'portal') {
    if (scene.kind === 'garden') portalPanel(n.o.to);
    else {
      openPanel('Return to the garden?', `You found ${scene.found} thing${scene.found === 1 ? '' : 's'} on this trip. This place resets when you come back.`, [
        { label: 'Go home', fn: () => { closePanel(); enterMap(n.o.to); persist(); } }, { label: 'Keep exploring' }]);
    }
  } else if (n.kind === 'raceGate') racePanel();
}

// Choose who comes along. Only fully evolved creatures can leave the garden.
function portalPanel(to) {
  const m = D.maps[to], ch = curChar(), adults = save.creatures.filter(c => c.stage === 'adult' && !(c.cocoon > 0));
  const need = m.requires === 'creature';
  let body = `${m.about || 'Explore to find food and animals for your creatures.'}<div class="dim">You are going in as ${ch.name} (${sideWord(ch)}). You can switch spirits inside.</div>`;
  if (need) body += `<div style="margin-top:6px"><b>This place needs a fully evolved creature at your side.</b>${adults.length ? '' : ' None of yours has evolved yet. Keep caring for one until it changes.'}</div>`;
  else if (!adults.length) body += `<div class="dim">Once a creature has fully evolved, it can come with you and help.</div>`;
  const go = c => () => { closePanel(); persist(); enterMap(to, false, c); if (c) setTimeout(() => toast(`${c.name} is with you. ${CR.companionPerks(D, c).join(' ')}`, 5000), 900); };
  const btns = adults.map(c => ({ icon: creatureIcon(c, 34), label: `Bring ${c.name}<small>${CR.companionPerks(D, c).join(' ')}</small>`, wide: true, fn: go(c) }));
  if (!need) btns.push({ label: adults.length ? 'Go alone' : 'Enter', fn: go(null) });
  btns.push({ label: 'Stay' });
  openPanel(m.name, body, btns);
}

function hatch(eggObj) {
  closePanel();
  const used = save.creatures.map(c => c.name), name = D.creatures.names.find(n => !used.includes(n)) || 'Creature ' + (used.length + 1);
  const c = CR.newCreature(D, name);
  c.x = eggObj.px; c.y = eggObj.py + 9; eggObj.gone = true; save.egg = false;
  save.creatures.push(c); persist();
  burst(c.x, c.y - 8, D.creatures.base.color, 18); chime([523, 659, 784, 1047]);
  toast(`The egg hatched! Meet ${name}, a ${D.creatures.base.babyName}.`, 3600);
  if (save.creatures.length === 1) setTimeout(() => toast('Press A next to it to care for it. Then visit the stone arch to find food.', 4500), 1800);
}

function moodLine(c) {
  const ch = curChar();
  if (c.stage === 'adult') return `A ${CR.ALIGNS.includes(c.form.split('_')[0]) ? c.form.split('_')[0] : ''} ${CR.TYPE_NAMES[c.form.split('_')[1]].toLowerCase()} form. It can still grow stronger.`;
  const left = D.creatures.evolution.growthNeeded - c.growth;
  const lean = c.align > 0.15 ? 'It is growing brighter.' : c.align < -0.15 ? 'It is growing darker.' : `It watches ${ch.name} closely.`;
  return `${lean} ${left <= 3 ? 'It looks close to changing.' : left <= 7 ? 'It is growing well.' : 'It is still very young.'}`;
}
function carePanel(c) {
  const body = document.createElement('div'); body.className = 'row';
  const info = document.createElement('div');
  info.innerHTML = `<b>${CR.formName(D, c)}</b><div>${moodLine(c)}</div>` +
    (c.stage === 'baby' ? `<div class="dim" style="margin-top:6px">Growth</div><div class="bar"><i style="width:${Math.min(100, c.growth / D.creatures.evolution.growthNeeded * 100)}%"></i></div>` : '');
  info.style.flex = '1'; body.append(creatureIcon(c), info);
  const nf = bagCount('foods'), na = bagCount('animals'), ch = curChar();
  openPanel(c.name, body, [
    { label: `Pet<small>as ${ch.name} (${sideWord(ch)})</small>`, fn: () => doPet(c) },
    { label: `Feed<small>${nf} food in bag</small>`, fn: () => choosePanel(c, 'foods') },
    { label: `Give an animal<small>${na} in bag</small>`, fn: () => choosePanel(c, 'animals') },
    { label: 'Stats', fn: () => statsPanel(c) },
    { label: 'Rename', fn: () => { const n = prompt('New name', c.name); if (n && n.trim()) { c.name = n.trim().slice(0, 14); persist(); } carePanel(c); } },
    { label: 'Close' }]);
}
function afterCare(c) {
  persist();
  if (CR.readyToEvolve(D, c)) {
    closePanel(); c.cocoon = 3.5; c._gx = null;
    toast(`${c.name} curls up inside a glowing shell...`, 3200); chime([392, 494, 587]);
  } else carePanel(c);
}
function doPet(c) {
  const ch = curChar();
  CR.pet(D, c, ch); burst(c.x, c.y - 18, '#ff7aa8', 6, 'heart'); beep(700, 0.1, 'triangle', 0.05);
  toast(`${c.name} leans into ${ch.name}'s ${ch.side === 'light' ? 'glow' : 'shadow'}.`, 1800);
  afterCare(c);
}
function choosePanel(c, kind) {
  const have = D.items[kind].filter(i => save.bag[i.id] > 0);
  if (!have.length) {
    openPanel(kind === 'foods' ? 'No food' : 'No animals', `Your bag has no ${kind === 'foods' ? 'food' : 'animals'}. Go through the stone arch to find some.`, [{ label: 'Back', fn: () => carePanel(c), wide: true }]);
    return;
  }
  const btns = have.map(it => ({
    icon: itemIcon(it),
    label: `${it.name} ×${save.bag[it.id]}<small>${Object.keys(it.stats).map(s => CR.STAT_NAMES[s]).join(', ')}${it.type ? ' · ' + CR.TYPE_NAMES[it.type] + ' type' : ''}</small>`,
    fn: () => give(c, it)
  }));
  btns.push({ label: 'Back', fn: () => carePanel(c), wide: true });
  openPanel(kind === 'foods' ? `Feed ${c.name}` : `Give ${c.name} an animal`, null, btns);
}
function give(c, it) {
  save.bag[it.id]--;
  const gains = CR.applyItem(D, c, it, curChar());
  burst(c.x, c.y - 14, it.color, 10); chime([659, 880]);
  const ups = gains.filter(g => g.leveled).map(g => CR.STAT_NAMES[g.stat]);
  toast(`${c.name} ${it.kind === 'animals' ? 'plays with the' : 'eats the'} ${it.name}. ${gains.map(g => CR.STAT_NAMES[g.stat]).join(' and ')} went up.` + (ups.length ? ` Level up: ${ups.join(', ')}!` : ''), 3000);
  afterCare(c);
}
function statsPanel(c) {
  const body = document.createElement('div'); body.className = 'stats';
  body.innerHTML = CR.STATS.map(s => `<span>${CR.STAT_NAMES[s]}</span><b>Lv ${CR.level(D, c.stats[s])}</b><div class="bar"><i style="width:${CR.levelProgress(D, c.stats[s]) * 100}%"></i></div>`).join('');
  openPanel(`${c.name} · ${CR.formName(D, c)}`, body, [{ label: 'Back', fn: () => carePanel(c), wide: true }]);
}
function finishEvolve(c) {
  c.cocoon = 0;
  const form = CR.evolve(D, c), [al, ty] = form.split('_'), L = CR.look(D, c);
  burst(c.x, c.y - 12, L.accent, 26); burst(c.x, c.y - 12, L.body, 14); chime([523, 659, 784, 1047, 1319]);
  toast(`${c.name} evolved into ${CR.formName(D, c)}: a ${al} ${CR.TYPE_NAMES[ty].toLowerCase()} form!`, 5000);
  if (!save.egg && save.creatures.length < 6) {
    let e = scene.map.objects.find(o => o.type === 'egg');
    if (e) {
      // put the new egg on an empty tile, away from the player and the creatures
      const busy = (tx, ty) => tileSolid(tileAt(tx, ty), false) || solidObjAt(tx, ty) || [scene.player, ...save.creatures].some(q => Math.hypot(q.x - (tx + 0.5) * TILE, q.y - (ty + 0.5) * TILE) < 34);
      for (let i = 0; i < 60 && busy(e.x, e.y); i++) e = { ...e, x: 2 + Math.floor(Math.random() * (scene.w - 4)), y: 2 + Math.floor(Math.random() * (scene.h - 4)) };
      save.egg = true; save.eggAt = { x: e.x, y: e.y }; scene.objs.push(makeObj(e)); setTimeout(() => toast('A new egg has appeared in the garden.', 3500), 2500); }
  }
  persist();
}

function bagPanel() {
  const body = document.createElement('div');
  const sec = (title) => { const h = document.createElement('div'); h.className = 'dim'; h.textContent = title; body.append(h); const d = document.createElement('div'); d.className = 'chips'; body.append(d); return d; };
  const items = sec('Food and animals');
  let any = false;
  for (const kind of ['foods', 'animals']) for (const it of D.items[kind]) if (save.bag[it.id] > 0) { any = true; const ch = document.createElement('span'); ch.className = 'chip'; ch.append(itemIcon(it, 22), `${it.name} ×${save.bag[it.id]}`); items.append(ch); }
  if (!any) items.textContent = 'Empty. Explore through the stone arch.';
  const cs = sec('Creatures');
  if (!save.creatures.length) cs.textContent = 'None yet.';
  for (const c of save.creatures) { const ch = document.createElement('span'); ch.className = 'chip'; ch.append(creatureIcon(c, 30), `${c.name} (${CR.formName(D, c)})`); cs.append(ch); }
  const md = sec('Race medals');
  const won = D.races.courses.flatMap(co => D.races.difficulties.filter(d => save.medals[co.id + '_' + d.id]).map(d => `${co.name}: ${d.name}`));
  md.textContent = won.length ? won.join(' · ') : 'None yet.';
  const help = document.createElement('div'); help.className = 'dim';
  help.textContent = input.touch ? 'Stick: move. A: act. Switch: change spirit.' : 'Arrow keys or WASD: move. Space: act. X: change spirit.';
  body.append(help);
  openPanel('Bag', body, [
    { label: 'Close' },
    { label: `Sound: ${soundOn ? 'on' : 'off'}`, fn: () => { soundOn = !soundOn; bagPanel(); } },
    { label: 'Start over', wide: true, fn: () => openPanel('Start over?', 'This erases your creatures, bag and medals on this device.', [
      { label: 'Erase everything', fn: () => { localStorage.removeItem(SAVE_KEY); save = loadSave(); closePanel(); enterMap('garden'); } }, { label: 'Cancel', fn: bagPanel }]) }]);
}
$('bagBtn').onclick = () => { if (mode === 'world' && !input.locked) { beep(520, 0.05); bagPanel(); } };

// ---------- races ----------
function racePanel(c) {
  const ready = save.creatures.filter(x => !(x.cocoon > 0));
  if (!ready.length) { openPanel('Race gate', 'You need a hatched creature to enter a race.', [{ label: 'OK', wide: true }]); return; }
  if (!c && ready.length > 1) {
    openPanel('Who will race?', null, [...ready.map(x => ({ icon: creatureIcon(x, 34), label: `${x.name}<small>${CR.formName(D, x)}</small>`, fn: () => racePanel(x) })), { label: 'Cancel', wide: true }]);
    return;
  }
  c = c || ready[0];
  const course = D.races.courses[0];
  const parts = course.sections.map(s => D.races.sectionTypes[s.type].name).join(' → ');
  openPanel(course.name, `<b>${c.name}</b> will race. You watch, and can cheer to give a short burst of speed.<div class="dim">${parts}</div>`, [
    ...D.races.difficulties.map(d => ({ label: `${d.name}${save.medals[course.id + '_' + d.id] ? ' ★' : ''}<small>Rivals around level ${d.rivalLevel}</small>`, fn: () => { closePanel(); startRace(c, course, d); } })),
    { label: 'Cancel' }]);
}
function startRace(c, course, diff) {
  const R = D.balance.race; let x = 0;
  const secs = course.sections.map((s, i) => { const o = { ...s, i, x0: x, x1: x + s.len }; x += s.len; return o; });
  const mk = (name, lc, lv, isPlayer) => ({ name, lc, lv, isPlayer, pos: 0, energy: R.energyBase + lv.endurance * R.energyPerLevel, maxE: R.energyBase + lv.endurance * R.energyPerLevel, stall: 0, solved: {}, tripT: 1, trip: 0, think: false, cheer: 0, done: false, time: 0 });
  const racers = [mk(c.name, c, Object.fromEntries(CR.STATS.map(s => [s, CR.level(D, c.stats[s])])), true)];
  const names = [...D.races.rivalNames].sort(() => Math.random() - 0.5), forms = Object.keys(D.creatures.forms);
  for (let i = 0; i < 3; i++) {
    const lv = Object.fromEntries(CR.STATS.map(s => [s, Math.max(0, Math.round(diff.rivalLevel + (Math.random() * 2 - 1) * diff.spread))]));
    racers.push(mk(names[i], CR.sample('adult', 0, pick(forms)), lv, false));
  }
  racers.sort(() => Math.random() - 0.5);
  race = { c, course, diff, secs, total: x, racers, me: racers.find(r => r.isPlayer), t: -3.2, order: [], cheerCd: 0, parts: [], lastCount: 4 };
  mode = 'race'; $('raceHud').hidden = false; $('bagBtn').hidden = true; $('who').textContent = ''; $('status').textContent = '';
}
const sectionAt = pos => race.secs.find(s => pos < s.x1) || race.secs[race.secs.length - 1];
function racerStep(r, dt) {
  const R = D.balance.race;
  if (r.done) return;
  if (r.trip > 0) r.trip -= dt;
  if (r.stall > 0) { r.stall -= dt; if (r.stall <= 0) r.think = false; return; }
  const sec = sectionAt(r.pos), stat = D.races.sectionTypes[sec.type].stat;
  if (sec.type === 'puzzle' && !r.solved[sec.i]) { r.solved[sec.i] = true; r.think = true; r.stall = Math.max(0.5, R.puzzleBase - r.lv.intelligence * R.puzzlePerLevel); return; }
  let v = R.baseSpeed * (1 + (sec.type === 'puzzle' ? r.lv.run : r.lv[stat]) * R.speedPerLevel);
  r.energy -= dt * R.drain; if (r.energy <= 0) v *= R.tiredMult;
  if (r.cheer > 0) { r.cheer -= dt; v *= R.cheerBoost; }
  r.tripT -= dt;
  if (r.tripT <= 0) { r.tripT = 1; if (Math.random() < R.tripChance * Math.max(0.1, 1 - r.lv.luck / 20)) { r.stall = 0.6; r.trip = 0.6; } }
  r.pos += v * dt;
  if (r.pos >= race.total) { r.pos = race.total; r.done = true; r.time = race.t; race.order.push(r); if (r.isPlayer) chime(race.order.length === 1 ? [784, 988, 1175, 1568] : [523, 659]); }
}
const PLACE = ['1st', '2nd', '3rd', '4th'];
function updateRace(dt) {
  const R = D.balance.race, me = race.me;
  race.t += dt;
  $('btnA').textContent = 'Cheer';
  if (race.t < 0) {
    const n = Math.ceil(-race.t); if (n !== race.lastCount && n <= 3) { race.lastCount = n; beep(440, 0.12); }
    $('raceHud').textContent = `${race.course.name} · ${race.diff.name} · ${n > 3 ? 'Ready' : n}`;
    return;
  }
  if (race.lastCount !== 0) { race.lastCount = 0; beep(880, 0.3); }
  race.cheerCd -= dt;
  if (input.aPressed && race.cheerCd <= 0 && !me.done) { me.cheer = R.cheerTime; race.cheerCd = R.cheerCooldown; beep(990, 0.1, 'triangle', 0.06); race.parts.push({ pos: me.pos, life: 0.8 }); }
  for (const r of race.racers) racerStep(r, dt);
  for (const p of race.parts) p.life -= dt; race.parts = race.parts.filter(p => p.life > 0);
  const rank = [...race.racers].sort((a, b) => (a.done && b.done) ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.pos - a.pos);
  const sec = sectionAt(me.pos), st = D.races.sectionTypes[sec.type];
  $('raceHud').textContent = me.done ? `${me.name} finished ${PLACE[rank.indexOf(me)]}!`
    : `${st.name} (uses ${CR.STAT_NAMES[st.stat]}) · ${me.name}: ${PLACE[rank.indexOf(me)]}${me.energy <= 0 ? ' · tired' : ''}${race.cheerCd <= 0 ? ' · cheer ready' : ''}`;
  if (me.done && !race.over && (race.racers.every(r => r.done) || race.t > me.time + 2.5)) { race.over = true; raceResults(rank); }
}
function raceResults(rank) {
  const me = race.me, place = rank.indexOf(me), key = race.course.id + '_' + race.diff.id;
  let prize = '';
  const n = place === 0 ? race.diff.prize : place === 1 ? 1 : 0, got = [];
  for (let i = 0; i < n; i++) { const it = pick(D.items.foods); save.bag[it.id] = (save.bag[it.id] || 0) + 1; got.push(it.name); }
  if (place === 0) save.medals[key] = true;
  if (got.length) prize = `<div>Prize: ${got.join(', ')}</div>`;
  persist();
  const { c, course, diff } = race;
  openPanel(place === 0 ? `${me.name} wins the ${diff.name}!` : `${me.name} came ${PLACE[place]}`,
    `<div>${rank.map((r, i) => `${PLACE[i]} ${r.isPlayer ? '<b>' + r.name + '</b>' : r.name}`).join(' · ')}</div>${prize}<div class="dim">${place === 0 ? 'Try a harder cup next.' : 'Raise the stats this course uses, then try again.'}</div>`, [
    { label: 'Race again', fn: () => { closePanel(); startRace(c, course, diff); } },
    { label: 'Back to the garden', fn: () => { closePanel(); race = null; mode = 'world'; $('raceHud').hidden = true; $('bagBtn').hidden = false; updateHud(); } }]);
}

// ---------- drawing ----------
function heart(x, y, s) { ctx.beginPath(); ctx.moveTo(x, y + s); ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.6, y - s * 1.3, x, y - s * 0.4); ctx.bezierCurveTo(x + s * 0.6, y - s * 1.3, x + s * 1.6, y - s * 0.2, x, y + s); ctx.fill(); }

function renderWorld(dt) {
  const p = scene.player, mw = scene.w * TILE, mh = scene.h * TILE, P = getStyle().palette;
  let cx = mw < W ? (mw - W) / 2 : clamp(p.x - W / 2, 0, mw - W), cy = mh < H ? (mh - H) / 2 : clamp(p.y - 12 - H / 2, 0, mh - H);
  cx = Math.round(cx * res) / res; cy = Math.round(cy * res) / res;
  ctx.fillStyle = darken(P.wall, 0.6); ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(-cx, -cy);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(scene.w - 1, Math.floor((cx + W) / TILE)), y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(scene.h - 1, Math.floor((cy + H) / TILE));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) drawTile(ctx, scene.tiles[ty][tx], tx, ty, time);
  const list = [];
  for (const o of scene.objs) {
    if (o.gone) continue;
    if (o.type === 'plate') { drawObject(ctx, o, o.px, o.py, time, { pressed: o.pressed }); continue; }
    if (o.type === 'gate' && o.open) { drawObject(ctx, o, o.px, o.py, time); continue; }
    if (o.type === 'egg') { list.push({ y: o.py + 9, f: () => drawCreature(ctx, { stage: 'egg', body: D.creatures.base.color }, o.px, o.py + 9, 1.15, time, { wobble: scene.near && scene.near.o === o ? 3 : 1 }) }); continue; }
    list.push({ y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py, time, { item: o.id ? itemById(o.id) : null, dx: o.dx }) });
  }
  if (scene.kind === 'garden') for (const c of save.creatures) list.push({ y: c.y, f: () => drawCreature(ctx, CR.look(D, c), c.x, c.y, 1.15, time, { phase: c.x }) });
  if (scene.buddy) list.push({ y: scene.by - 0.1, f: () => drawCreature(ctx, CR.look(D, scene.buddy), scene.bx, scene.by, 1.05, time * (p.moving ? 2.4 : 1), { noShadow: tileAt(Math.floor(scene.bx / TILE), Math.floor((scene.by - 3) / TILE)) === '~' }) });
  const blink = scene.invuln > 0 && Math.floor(time * 12) % 2;
  list.push({ y: p.y, f: () => drawSpirit(ctx, curChar(), p.x, p.y, time, { moving: p.moving, dirX: p.dirX * 0.8, alpha: blink ? 0.35 : 1 }) });
  list.sort((a, b) => a.y - b.y); for (const e of list) e.f();

  for (const q of scene.parts) {
    q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 60 * dt;
    ctx.globalAlpha = clamp(q.life / 0.5, 0, 1); ctx.fillStyle = q.color;
    if (q.kind === 'heart') heart(q.x, q.y, 2.6); else { ctx.beginPath(); ctx.arc(q.x, q.y, 1.6, 0, 6.283); ctx.fill(); }
  }
  ctx.globalAlpha = 1; scene.parts = scene.parts.filter(q => q.life > 0);

  if (scene.near && !input.locked) {
    const n = scene.near, yy = n.y + Math.sin(time * 6) * 1.5;
    ctx.fillStyle = P.uiAccent; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(n.x - 4, yy - 5); ctx.lineTo(n.x + 4, yy - 5); ctx.lineTo(n.x, yy); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  const label = scene.near ? (scene.near.kind === 'portal' && scene.kind === 'level' ? 'Leave' : A_LABEL[scene.near.kind]) : 'A';
  if ($('btnA').textContent !== label) $('btnA').textContent = label;
}

function renderRace() {
  const P = getStyle().palette, me = race.me, LH = 46, top = 62, n = race.racers.length;
  const camX = clamp(me.pos - 150, -60, race.total - W + 90);
  ctx.fillStyle = P.sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = lighten(P.sky, 0.6); for (let i = 0; i < 5; i++) { const x = ((i * 137 - camX * 0.3) % (W + 120) + W + 120) % (W + 120) - 60; ctx.beginPath(); ctx.ellipse(x, 22 + (i % 3) * 9, 22, 7, 0, 0, 6.283); ctx.fill(); }
  ctx.fillStyle = P.grass; ctx.fillRect(0, top - 8, W, H);
  for (const s of race.secs) {
    const x = s.x0 - camX; if (x > W || x + s.len < 0) continue;
    const col = D.races.sectionTypes[s.type].color;
    ctx.fillStyle = col; ctx.fillRect(x, top, s.len + 0.5, LH * n);
    ctx.strokeStyle = darken(col, 0.2); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (let l = 0; l < n; l++) {
      const ly = top + l * LH;
      if (s.type === 'water') for (let k = 6; k < s.len - 6; k += 18) { const o = Math.sin(time * 2 + k + l) * 3; ctx.beginPath(); ctx.moveTo(x + k + o, ly + 24); ctx.quadraticCurveTo(x + k + 5 + o, ly + 20, x + k + 10 + o, ly + 24); ctx.stroke(); }
      if (s.type === 'climb') for (let k = 8; k < s.len; k += 12) { ctx.beginPath(); ctx.moveTo(x + k, ly + 8); ctx.lineTo(x + k, ly + LH - 6); ctx.stroke(); }
      if (s.type === 'hurdles') for (let k = 16; k < s.len - 6; k += 26) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + k, ly + 28, 3, 12); ctx.fillStyle = '#e0263c'; ctx.fillRect(x + k, ly + 28, 3, 4); }
      if (s.type === 'glide') { ctx.fillStyle = '#ffffff'; for (let k = 14; k < s.len - 10; k += 34) { ctx.beginPath(); ctx.ellipse(x + k + (l % 2) * 12, ly + 36, 11, 4, 0, 0, 6.283); ctx.fill(); } }
      if (s.type === 'puzzle') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(x + s.len / 2 - 7, ly + 10, 14, 14, 3); ctx.fill(); ctx.fillStyle = darken(col, 0.5); ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', x + s.len / 2, ly + 21); }
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
  for (let l = 0; l <= n; l++) { ctx.beginPath(); ctx.moveTo(0, top + l * LH); ctx.lineTo(W, top + l * LH); ctx.stroke(); }
  for (const [lx, chk] of [[0, false], [race.total, true]]) {
    const x = lx - camX;
    if (chk) for (let j = 0; j < LH * n / 5; j++) for (let i = 0; i < 2; i++) { ctx.fillStyle = (i + j) % 2 ? '#fff' : '#222233'; ctx.fillRect(x + i * 5, top + j * 5, 5, 5); }
    else { ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 2, top, 3, LH * n); }
  }
  race.racers.forEach((r, l) => {
    const sec = sectionAt(r.pos), x = r.pos - camX - 8, by = top + l * LH + 40;
    const lift = r.done ? 0 : sec.type === 'glide' ? -9 - Math.sin(time * 5 + l) * 2 : sec.type === 'water' ? 4 : sec.type === 'hurdles' ? -Math.abs(Math.sin(r.pos / 26 * Math.PI)) * 9 : 0;
    drawCreature(ctx, CR.look(D, r.lc), x, by + lift, 1.5, time * (r.stall > 0 ? 0.4 : 2), { phase: l * 2, tilt: r.trip > 0 ? 0.9 : 0, noShadow: sec.type === 'water' });
    ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(r.name, x + 0.6, by - 37.4); ctx.fillStyle = r.isPlayer ? P.uiAccent : '#ffffff'; ctx.fillText(r.name, x, by - 38);
    if (r.think) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + 15, by - 30, 6, 0, 6.283); ctx.fill(); ctx.fillStyle = '#333'; ctx.fillText('?', x + 15, by - 27); }
    if (r.isPlayer && !r.done) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 13, by + 2.5, 26, 3.5);
      ctx.fillStyle = r.energy > 0 ? '#59d98e' : '#e0263c'; ctx.fillRect(x - 12.5, by + 3, 25 * clamp(r.energy / r.maxE, 0, 1), 2.5);
      if (r.cheer > 0) { ctx.fillStyle = P.uiAccent; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x - 16 - i * 6, by - 14 + Math.sin(time * 20 + i) * 3, 1.6, 0, 6.283); ctx.fill(); } }
    }
  });
}

// ---------- main loop ----------
let last = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; time += dt;
  ctx.setTransform(res, 0, 0, res, 0, 0); ctx.imageSmoothingEnabled = false;
  readMove();
  if (mode === 'world') { if (!input.locked) updateWorld(dt); renderWorld(dt); }
  else if (mode === 'race') { if (!input.locked) updateRace(dt); if (race) renderRace(); }
  endFrame();
  requestAnimationFrame(frame);
}

// When the Studio saves a change, pick it up without losing your place (only works on your Mac).
async function watchStudio() {
  if (!/^(localhost|127\.|192\.168\.|10\.|.*\.local$)/.test(location.hostname)) return;
  let seen = null, fails = 0;
  setInterval(async () => {
    try {
      const v = (await (await fetch('/api/version')).json()).version; fails = 0;
      if (seen != null && v !== seen) {
        const oldMaps = JSON.stringify(D.maps);
        await loadData();
        if (JSON.stringify(D.maps) !== oldMaps && mode === 'world') enterMap(scene.id, true, scene.buddy);
        updateHud(); toast('Updated from the Studio.', 1400);
      }
      seen = v;
    } catch { if (++fails > 5) seen = null; }
  }, 1500);
}

async function start() {
  await loadData();
  save = loadSave();
  initInput(panelKey);
  enterMap('garden', true);
  if (!save.creatures.length && save.egg) toast(input.touch ? 'Move with the stick. Walk to the blue egg and press A.' : 'Move with the arrow keys. Walk to the blue egg and press Space.', 5000);
  addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  watchStudio();
  if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  requestAnimationFrame(frame);
}
start().catch(e => { document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;margin:0;padding:20px;background:#200;color:#fff;white-space:pre-wrap;z-index:99">The game could not start.\n${e && e.stack || e}</pre>`); });

// Handy for testing from the Studio or the browser console.
function tick(n = 1, dt = 1 / 60) {
  for (let i = 0; i < n; i++) { time += dt; readMove(); if (!input.locked) { if (mode === 'world') updateWorld(dt); else if (mode === 'race') updateRace(dt); } endFrame(); }
}
window.__game = { tick, get save() { return save; }, get scene() { return scene; }, get race() { return race; }, get mode() { return mode; }, D, persist, enterMap: id => enterMap(id) };
