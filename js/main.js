// The game. Content (creatures, items, maps, races, styles) is read from the data folder,
// which the Studio edits. Nothing about content is written into this file.
import { TILE, setStyle, setTheme, getStyle, drawTile, drawCreature, drawSpirit, drawItem, drawObject, darken, lighten, drawAward, setAir, AWARD_COLORS, drawProfessor, drawBubble } from './draw.js';
import * as CR from './creature.js';
import { drawWeapon, drawBoost, drawHeld } from './gear.js';
import { setupTraps, updateTraps, landOnLift, resetTraps, drawFlood, drawStory, drawBackdrop, drawMoss, SCENES } from './rifts.js';
import { drawTrail, drawMyth, drawCastle, grassTuft, treePic, TRAIL_THINGS } from './trails.js';
import { setupTown, layTown, updateTown, townAct, townTouch, flipStreets, gateHours, sayNow, nextRubble, areaAt, drawTownThing, townSky, townAir, TOWN_THINGS } from './towns.js';
import { input, initInput, readMove, endFrame } from './input.js';

const W = 480, H = 270, $ = id => document.getElementById(id);
const cv = $('screen'), ctx = cv.getContext('2d');
const FILES = ['styles', 'creatures', 'items', 'characters', 'maps', 'races', 'balance', 'enemies', 'adventures', 'themes', 'bosses', 'world'];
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
  v3.cache.clear(); v3.pals.clear(); v3.key = '';
  if (scene) setTheme((D.themes[scene.map.theme] || {}).colors);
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
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { }
  if (!s || !Array.isArray(s.creatures)) return { creatures: [], bag: {}, charIdx: 0, medals: {}, eggs: 2, visit: 1, bonds: {}, best: {}, keeps: {}, unlocked: {}, paths: {}, cp: {}, coins: 0, hearts: 0, crystals: {}, built: {}, trees: [], clock: 0 };
  // older saves: fill in what newer versions expect
  if (s.eggs == null) s.eggs = s.egg ? 1 : 0;
  if (s.creatures.length + s.eggs < 2) s.eggs = 2 - s.creatures.length; // the garden now starts with two
  delete s.egg; delete s.eggAt;
  s.coins = s.coins || 0; s.hearts = s.hearts || 0; s.crystals = s.crystals || {}; s.built = s.built || {}; s.trees = s.trees || []; s.clock = s.clock || 0; s.cp = s.cp || {}; s.keeps = s.keeps || {}; s.unlocked = s.unlocked || {}; s.paths = s.paths || {};
  growSave(s);
  s.visit = s.visit || 1; s.bonds = s.bonds || {}; s.best = s.best || {}; s.medals = s.medals || {}; s.bag = s.bag || {};
  return s;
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
// The garden can grow: evolved creatures build new areas. Each creature lives in one area.
const homeOf = c => c.home || 'garden';
const here = () => save.creatures.filter(c => homeOf(c) === scene.id);
const areaDef = id => (D.items.areas || []).find(a => a.id === id);
const matDef = id => (D.items.materials || []).find(m => m.id === id);
const seedDef = id => (D.items.seeds || []).find(q => q.id === id);
function treeLook(t) {
  const G = D.balance.trees, sd = seedDef(t.seed) || {}, age = save.clock - t.t, stage = age < G.growTime * 0.4 ? 0 : age < G.growTime ? 1 : 2;
  const fruits = stage < 2 ? 0 : Math.min(G.maxFruit, Math.floor((save.clock - (t.f || t.t + G.growTime)) / G.fruitEvery));
  return { stage, fruits, color: sd.leaf, fruitColor: (itemById(sd.fruit) || {}).color, sd };
}
const powerDef = id => (D.items.powers || []).find(q => q.id === id);
const CS = () => (D.balance.look || {}).creatureSize || 1; // how big creatures are drawn
// ---------- weapons, trail food and special items ----------
const GD = () => D.items.gear;
const gear = () => save.gear || (save.gear = { own: ['spark', 'claws'], lv: {}, eq: { light: 'spark', dark: 'claws' }, bag: { ...GD().start }, slots: Object.keys(GD().start).slice(0, 3), size: 0, shards: 0, got: {}, paid: {} });
const weaponDef = id => GD().weapons.find(w => w.id === id), boostDef = id => GD().boosts.find(b => b.id === id);
// A weapon as it is right now: level 2 is quicker with a longer reach, level 3 also hits harder.
function weaponNow(id) {
  const w = weaponDef(id), lv = gear().lv[id] || 1, U = GD().upgrade; if (!w) return null;
  return { ...w, lv, cooldown: w.cooldown * (lv > 1 ? U.two.quicker : 1), range: w.range * (lv > 1 ? U.two.reach : 1), damage: w.damage + (lv > 2 ? U.three.damage : 0) };
}
const held = () => weaponNow(gear().eq[curChar().side]) || weaponNow(curChar().side === 'light' ? 'spark' : 'claws');
const carry = () => (GD().bags[gear().size] || GD().bags[0]).carry;
const haveBoost = id => gear().bag[id] || 0;
// Puts one in the bag. False when you already carry as many of it as fit.
function addBoost(id) {
  const g = gear(); if (haveBoost(id) >= carry()) return false;
  g.bag[id] = haveBoost(id) + 1; const b = boostDef(id);
  if (b.kind !== 'revive' && !g.slots.includes(id)) { let i = [0, 1, 2].find(k => !g.slots[k]); if (i == null) i = [0, 1, 2].find(k => !haveBoost(g.slots[k])); if (i != null) g.slots[i] = id; } // goes to a free quick slot by itself
  return true;
}
// Medals pay Rift Shards, each medal once. Medals won before shards existed are paid too.
function owedShards() {
  const g = gear(), P = GD().shards; let n = 0;
  for (const id in save.best) { const w = P[(save.best[id].rank || '').toLowerCase()] || 0, d = w - (g.paid[id] || 0); if (d > 0) { n += d; g.paid[id] = w; } }
  g.shards += n; return n;
}
let boosts = {}; // what is working right now: id -> { t: seconds left, n: hits left }
const boosted = kind => { for (const id in boosts) { const b = boostDef(id); if (b && b.kind === kind) return b; } return null; };
const boostK = kind => { const b = boosted(kind); return b ? b.amount : 1; };
function useBoost(id) {
  const b = boostDef(id), g = gear(), p = scene.player; if (!b) return false;
  if (!haveBoost(id)) { toast(`You have no ${b.name} left.`, 1600); return false; }
  if (scene.kind !== 'level') { toast('Save it for an adventure.', 1600); return false; }
  if (b.kind === 'revive') { toast(`${b.name} works by itself when your hearts run out.`, 2400); return false; }
  if (b.kind === 'heal') { if (scene.hearts >= scene.maxHearts) { toast('Your hearts are already full.', 1600); return false; } scene.hearts = Math.min(scene.maxHearts, scene.hearts + b.amount); burst(p.x, p.y - 10, '#ff5470', 10, 'heart'); }
  else if (b.kind === 'healAll') { if (scene.hps.every(h => h >= scene.maxHearts)) { toast('Your hearts are already full.', 1600); return false; } scene.hps = scene.hps.map(() => scene.maxHearts); burst(p.x, p.y - 10, '#ff5470', 18, 'heart'); }
  else if (b.kind === 'flash') {
    scene.powT = 0.5; scene.powCol = b.color; scene.powR = b.amount;
    for (const o of scene.objs) if (!o.gone && Math.hypot(o.px - p.x, o.py - (p.y - 8)) < b.amount) { if (o.type === 'enemy') { o.stun = Math.max(o.stun || 0, b.time); o.wind = 0; burst(o.px, o.py, b.color, 5); } else if (o.type === 'boss') o.slowT = b.time; }
  } else boosts[id] = { t: b.time, n: b.kind === 'guard' ? b.amount : 0 };
  g.bag[id]--; chime([587, 784, 988]); burst(p.x, p.y - 12, b.color, 10); updateHud(); persist(); return true;
}
function addCoins(n) { save.coins = (save.coins || 0) + n; if (scene && scene.run) scene.run.coins = (scene.run.coins || 0) + n; }
// The weather where you stand. In the open world each biome has its own; a village shelters you from the kinds that push or hurt.
function weatherNow(effects) {
  if (!scene || scene.kind !== 'level') return null;
  if (!scene.map.world) return scene.map.weather || null;
  const b = WD().biomes.find(q => q.id === scene.bio), w = (b && b.weather) || null;
  return effects && scene.vil && WD().rules.villageShelter !== false ? null : w;
}
const WEATHER_TIP = { snow: 'Snow underfoot: once you are up to speed you slide. Short steps keep you steady.', storm: 'A storm: lightning lands where a ring appears. Step out of the ring.', sand: 'A sandstorm: you cannot see far, and gusts push you sideways.' };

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
// Notices: one small line at a time at the top of the screen, never stacked over the play area.
let toastLast = '', toastAt = 0, toastTimer = 0;
function toast(text, ms = 2800) {
  const now = performance.now(), box = $('toasts');
  if (text === toastLast && now - toastAt < 6000) return; // do not repeat the same notice
  toastLast = text; toastAt = now;
  const t = document.createElement('div'); t.className = 'toast' + (text.length > 70 ? ' long' : ''); t.textContent = text;
  box.replaceChildren(t); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, Math.min(ms, text.length > 70 ? 4200 : 2400));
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
// A balanced creature has no element of its own: you pick one for the adventure (scene.bEl). It can then do
// what that element does to the level, with a weaker burst and no runner's speed. Its side (light, dark, neutral) still gives its own perk.
const buddyType = () => scene && scene.buddy ? scene.buddy.form.split('_')[1] : null;
const balancedBuddy = () => buddyType() === 'balanced';
const buddyAlign = () => scene && scene.buddy ? scene.buddy.form.split('_')[0] : null; // angel, devil or neutral: nothing to do with its type
const buddyIs = t => { const ty = buddyType(); return ty === t || (ty === 'balanced' && t !== 'run' && scene.bEl === t); };
function setBuddyElement(t) { scene.bEl = t; if (scene.run) scene.run.bEl = t; }
const EL_WHAT = { swim: 'Crosses water and puts out fires. Soaks enemies to slow them.', run: 'Burns brambles, and burns enemies.', climb: 'Climbs vine walls and cracks boulders. Holds enemies still.', fly: 'Flies over chasms and blows fog away. Pushes enemies back.' };
// Pick the power of a balanced creature. cost 0 at the start of a level or right after it is called.
function elementPanel(cost = 0) {
  const c = scene.buddy; if (!c || !balancedBuddy()) return;
  const els = Object.entries(D.creatures.elements || {}), cur = scene.bEl;
  openPanel(`${c.name}'s power`, `${c.name} is balanced, so you choose its power${cur ? '' : ' for this adventure'}. It can do everything that power does to the world around you. Its burst is weaker than a creature born to it, and it has no runner's speed.` + (cost ? `<div>Changing costs <span class="coin">● ${cost}</span>. You have <span class="coin">● ${save.coins || 0}</span>.</div>` : ''),
    [...els.map(([t, el]) => ({ icon: iconCanvas(26, 26, g => { g.fillStyle = el.color; g.beginPath(); g.arc(13, 13, 9, 0, 6.283); g.fill(); g.strokeStyle = '#2a2533'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(10, 10, 3, 0, 6.283); g.fill(); }), wide: true, disabled: (cost > 0 && (save.coins || 0) < cost) || (cost > 0 && t === cur),
      label: `${el.name}${t === cur ? ' (now)' : ''}<small>${EL_WHAT[t] || 'Clears ' + el.clears + '.'}</small>`,
      fn: () => { if (cost) { save.coins -= cost; persist(); } setBuddyElement(t); closePanel(); unstick(); updateHud(); chime([523, 784, 1047]); burst(scene.bx, scene.by - 12, el.color, 18); toast(`${c.name} takes the power of ${el.name.toLowerCase()}.`, 2200); } })),
    ...(cost ? [{ label: 'Not now', wide: true }] : [])]);
}
const advOf = id => D.adventures.find(a => a.sections.includes(id));
// Reaching a golden arch saves your place: the level you are about to enter, with your score, time, hearts and companion.
function setCheckpoint(mapId, run, hearts, buddy) {
  save.cp[run.root] = { map: mapId, hearts, buddy: buddy ? buddy.id : null, run: { ...run, hearts, sec: null, secSwitches: 0 } };
  persist();
}
const newRun = adv => ({ root: adv.id, adv: adv.id, score: 0, time: 0, switches: 0, kills: 0, finds: 0, found: 0, hearts: null, lightT: 0, darkT: 0, retries: 0, over: 0, sec: null, secSwitches: 0, coins: 0, out: [], buddyHp: null, power: null });
// Levels are numbered along the path: the sections of every stage before this one, then this stage's own.
function levelNo(mapId) {
  const a = advOf(mapId); if (!a) return 1;
  const before = (x, seen) => { const pr = D.adventures.find(q => q.next && Object.values(q.next).includes(x.id) && !seen.includes(q.id)); return pr ? before(pr, [...seen, x.id]) + pr.sections.length : 0; };
  return before(a, []) + a.sections.indexOf(mapId) + 1;
}
// Free spirit switches for a level: a generous number early on that shrinks the farther you go.
function freeSwitches(level) { const S = D.balance.score; return Math.max(S.freeMin, S.freeSwitches - Math.floor((level - 1) / Math.max(1, S.freeDropEvery)) * S.freeDropBy); }
const keepDef = id => (D.items.keepsakes || []).find(k => k.id === id);
const bossAlive = () => scene.objs.find(o => o.type === 'boss' && !o.gone);
function enterMap(id, quiet, buddy, run) {
  const m = D.maps[id];
  if (m.kind !== 'level') { buddy = null; run = null; }
  if (buddy && buddy.stage !== 'adult') buddy = null;
  const adv = m.kind === 'level' ? advOf(id) : null;
  if (adv && !run) run = newRun(adv);
  if (run) { run.out = run.out || []; run.coins = run.coins || 0; if (buddy && run.out.includes(buddy.id)) buddy = null; } // a worn-out creature rests until the next adventure
  const baseHearts = 3 + (save.hearts || 0) + (buddy && buddy.form.startsWith('light_') ? D.balance.companion.lightHearts : 0);
  scene = {
    id, kind: m.kind, map: m, tiles: m.tiles.map(r => r.split('')), w: m.tiles[0].length, h: m.tiles.length,
    objs: [], parts: [], shots: [], buddy: buddy || null, run: run || null, adv,
    hps: D.characters.map((_, i) => run && run.hps && run.hps[i] != null ? run.hps[i] : run && run.hearts != null ? run.hearts : baseHearts), maxHearts: baseHearts, keys: 0,
    side: m.view === 'side', rocks: [], rockCols: [], rings: [], crumbs: [], rockT: 1, jumpBuf: 0, coyote: 0, airDash: true, hoverT: 0, onGround: false, invuln: 0, pushT: 0, found: 0,
    cdA: 0, cdC: 0, cdD: 0, cdE: 0, vx: 0, vy: 0, buddyInv: 0, strikes: [], arcs: [], stT: 2, flashT: 0, gust: { t: 4, on: false, dir: 1 }, powT: 0, shieldT: 0, slashT: 0, glowT: 0, biteT: 1, distT: 3, hudT: 0, bondT: 2,
    player: { x: (m.start.x + 0.5) * TILE, y: (m.start.y + 0.85) * TILE, dirX: 0, fx: 1, fy: 0, moving: false }
  };
  if (m.kind === 'garden') for (const t of save.trees) if (t.map === id) { const o = makeObj({ type: 'gtree', x: t.x, y: t.y }); o.tree = t; scene.objs.push(o); }
  // each spirit has its own hearts; scene.hearts is the hearts of the one you are playing
  Object.defineProperty(scene, 'hearts', { get() { return this.hps[save.charIdx % this.hps.length]; }, set(v) { this.hps[save.charIdx % this.hps.length] = v; } });
  if (scene.side) {
    scene.player.y = (m.start.y + 1) * TILE - 0.01; scene.player.vy = 0; scene.safe = { x: scene.player.x, y: scene.player.y };
    m.tiles.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === 'r' && (m.tiles[y - 1] || '')[x] !== 'r') scene.rockCols.push({ x, y }); }));
  }
  scene.bx = scene.player.x - 12; scene.by = scene.player.y;
  scene.buddyMax = D.balance.companion.hp || 5; scene.buddyHp = scene.buddy ? (run && run.buddyHp != null ? run.buddyHp : scene.buddyMax) : 0;
  scene.power = run && run.power && powerDef(run.power.id) ? { ...run.power } : null;
  scene.bEl = run && run.bEl && balancedBuddy() && (D.creatures.elements || {})[run.bEl] ? run.bEl : null; if (run) run.bEl = scene.bEl;
  if (m.kind === 'level' && balancedBuddy() && !scene.bEl) setTimeout(() => { if (scene && scene.buddy && balancedBuddy() && !scene.bEl && wrap.hidden) elementPanel(0); }, 0); // choose its power as the level begins
  let eggs = id === 'garden' ? save.eggs || 0 : 0;
  if (run && run.sec !== id) { run.sec = id; run.secSwitches = 0; } // the free switches start fresh in each level
  scene.level = adv ? levelNo(id) : 0; scene.free = adv ? freeSwitches(scene.level) : 0;
  setTheme((D.themes[m.theme] || {}).colors);
  for (const o of m.objects) {
    if (o.type === 'egg') { if (eggs <= 0) continue; eggs--; }
    if ((o.type === 'weapon' && gear().own.includes(o.id)) || (o.type === 'shard' && gear().got[id + ':' + o.x + ',' + o.y])) continue; // found once
    if (o.type === 'note' && storyNotes().includes(o.id)) continue; // a story note is read once; the Bag keeps it
    if (o.type === 'barrier' && lockOpen(o)) continue; // the way is open once that adventure is finished
    if (o.type === 'dig' && w3got('digs')[o.id]) continue;
    if (o.when && (o.when === 'calm') !== townCalm(m.town)) continue; // a lost town changes once its knot is undone
    if (o.type === 'take' && townOf(m.town).f[o.id]) continue;
    if (o.type === 'keepsake' && (o.id in save.keeps || !keepDef(o.id))) continue;
    if (o.type === 'crystal' && (save.crystals[id + ':' + o.x + ',' + o.y] || save.hearts >= D.balance.hearts.maxExtra)) continue; // each heart crystal is found once // each keepsake is found once
    if (o.type === 'material' && Math.random() > ((D.balance.build || {}).materialChance ?? 1)) continue; // building materials are not always there
    scene.objs.push(makeObj(o));
  }
  input.flat = scene.side; if (scene.side) setupTraps(scene);
  if (m.town) setupTown(townKit());
  if (m.kind !== 'level') boosts = {};
  if (m.kind === 'garden') {
    for (const id in save.keeps) { const k = save.keeps[id]; if (k && keepDef(id) && (k.map || 'garden') === scene.id) scene.objs.push(makeObj({ type: 'keep', id, x: k.x, y: k.y })); }
    while (eggs-- > 0) spawnEgg();
    for (const c of here()) {
      if (c.x == null || hitAt(c.x, c.y, false)) placeCreature(c);
      if (CR.readyToEvolve(D, c)) c.cocoon = 3.5;
    }
  }
  if (m.world) worldSetup();
  else placeProf(m.kind === 'garden' ? (id === 'garden' ? 'garden' : null) : adv && adv.sections[0] === id ? 'adv:' + adv.id : null);
  mode = 'world'; $('raceHud').hidden = true; $('bagBtn').hidden = false; $('btnB').hidden = false;
  updateHud();
  if (!quiet) toast(adv ? `${adv.name}: ${m.name} (${adv.sections.indexOf(id) + 1} of ${adv.sections.length})` : m.name);
  if (!quiet && WEATHER_TIP[m.weather]) toast(WEATHER_TIP[m.weather], 5200);
  if (!quiet && scene.side) toast(input.touch ? 'Side-on level: Jump button jumps, the stick aims.' : 'Side-on level: Up arrow jumps, hold a direction to aim.', 7000);
}
function makeObj(o) {
  const c = { ...o, tx: o.x, ty: o.y, px: (o.x + 0.5) * TILE, py: (o.y + 0.5) * TILE };
  if (o.type === 'boss') { c.def = D.bosses[o.kind] || Object.values(D.bosses)[0]; c.hp = c.def.hp; c.armored = c.def.style !== 'eclipse'; c.cool = 1.5; c.n = 0; c.face = 'sun'; c.flipT = c.def.flipEvery || 6; c.state = 'fly'; c.hy0 = c.py; }
  if (o.type === 'npc') c.pr = o.traveler ? travelerDef(o.traveler) : personDef(villageDef(o.village), o.person);
  if (o.type === 'stone') c.lit = !!(save.stones || {})[o.id];
  if (o.type === 'enemy') {
    c.kind = o.kind || 'thornling'; c.def = D.enemies[c.kind] || Object.values(D.enemies)[0];
    c.hp = c.def.hp; c.hx = c.px; c.hy = c.py; c.shotT = c.def.shotEvery || 0;
    if (o.to) { c.ax = c.px; c.ay = c.py; c.bx = (o.to.x + 0.5) * TILE; c.by = (o.to.y + 0.5) * TILE; c.goal = 1; }
    c.fa = 0; if (c.def.act === 'burrow') c.buried = true; if (c.def.act === 'drop' && scene && scene.side !== false) c.cling = true; if (c.def.act === 'fog') c.hidden = true; if (c.def.act === 'geyser') c.tm = (c.def.every || 3.5) * (0.4 + Math.random() * 0.6);
  }
  return c;
}
// Put an egg on an empty tile, away from the player and the creatures.
function spawnEgg() {
  const busy = (tx, ty) => tileSolid(tileAt(tx, ty), false) || tileAt(tx, ty) === '=' || solidObjAt(tx, ty) || [scene.player, ...save.creatures].some(q => q.x != null && Math.hypot(q.x - (tx + 0.5) * TILE, q.y - (ty + 0.5) * TILE) < 34);
  let x = 5, y = 5;
  for (let i = 0; i < 80 && busy(x, y); i++) { x = 2 + Math.floor(Math.random() * (scene.w - 4)); y = 2 + Math.floor(Math.random() * (scene.h - 4)); }
  scene.objs.push(makeObj({ type: 'egg', x, y }));
}
// Leaving an adventure. A trip that found something lets the creatures eat again.
function leaveToGarden() {
  if (scene.found > 0 || (scene.run && scene.run.found > 0)) save.visit = (save.visit || 1) + 1;
  if (scene.map.walk) { leaveWalk('a'); return; }
  const r = save.ret; // leaving an adventure you walked into puts you back outside its door
  if (r && !scene.map.world && D.maps.world) { enterWorld(r.x, r.y, true); return; }
  save.ret = null; enterMap('garden', true); persist();
}
function placeCreature(c) {
  for (let i = 0; i < 80; i++) {
    const x = (2 + Math.random() * (scene.w - 4)) * TILE, y = (2 + Math.random() * (scene.h - 4)) * TILE;
    if (!hitAt(x, y, false)) { c.x = x; c.y = y; return; }
  }
  c.x = scene.player.x; c.y = scene.player.y;
}
const tileAt = (tx, ty) => (scene.tiles[ty] && scene.tiles[ty][tx]) || '#';
function tileSolid(ch, forPlayer, overGap) {
  if (ch === '#' || ch === 'T' || ch === '_' || ch === 'V' || ch === 'W') return true; // a ledge is hopped down, see updateWorld
  if (ch === 'o' && overGap) return false;
  // an evolved companion opens new ground: swimmers cross water, climbers scale vines, flyers cross chasms
  if (ch === '~') return !forPlayer || !buddyIs('swim');
  if (ch === 'v') return !forPlayer || !buddyIs('climb');
  if (ch === 'o') return !forPlayer || !buddyIs('fly');
  if (ch === 'L') return !forPlayer || curChar().side !== 'light';
  if (ch === 'S') return !forPlayer || curChar().side !== 'dark';
  return false;
}
const OBSTACLES = ['fire', 'bramble', 'boulder', 'fog'];
const SOLID_OBJ = ['block', 'door', 'egg', 'portal', 'raceGate', 'exit', 'lamp', 'shop', 'swap', 'site', 'dojo', 'house', 'inn', 'well', 'stall', 'stone', 'entrance', 'barrier', 'wgate', 'worldgate', 'exitdoor', 'hearth', 'bed', 'barrel', 'table', 'shelf', 'chest', 'camp', 'find', 'lost', 'tunnel', 'game', 'cache', 'chime', 'crack', 'wdoor', 'dial', 'knot', 'deed', ...OBSTACLES];
const covered = o => scene.objs.some(q => !q.gone && q !== o && OBSTACLES.includes(q.type) && q.tx === o.tx && q.ty === o.ty);
const buddyElement = () => scene && scene.buddy ? (D.creatures.elements || {})[balancedBuddy() ? scene.bEl : buddyType()] || null : null;
function solidObjAt(tx, ty) {
  return scene.objs.find(o => !o.gone && o.tx === tx && o.ty === ty && (SOLID_OBJ.includes(o.type) || (o.type === 'gate' && !o.open)));
}
function hitAt(x, y, forPlayer, overGap) {
  const l = x - 5.5, r = x + 5.5, t = y - 9, b = y - 0.5;
  for (let ty = Math.floor(t / TILE); ty <= Math.floor(b / TILE); ty++)
    for (let tx = Math.floor(l / TILE); tx <= Math.floor(r / TILE); tx++) {
      if (tileSolid(tileAt(tx, ty), forPlayer, overGap)) return { tile: tileAt(tx, ty) };
      const o = solidObjAt(tx, ty); if (o) return { obj: o };
    }
  return null;
}
function inGateTile() {
  const p = scene.player;
  for (const [dx, dy] of scene.side ? [[-4.5, -16], [4.5, -16], [-4.5, -1], [4.5, -1]] : [[-5.5, -9], [5.5, -9], [-5.5, -0.5], [5.5, -0.5]]) {
    if ((scene.side ? 'LSbn' : 'LS').includes(tileAt(Math.floor((p.x + dx) / TILE), Math.floor((p.y + dy) / TILE)))) return true;
  }
  return false;
}

const fmtTime = t => { t = Math.floor(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
function updateHud() {
  const ch = curChar(), lvl = scene && scene.kind === 'level';
  $('who').textContent = lvl ? '' : `${ch.name} · ${sideWord(ch)} spirit`;
  $('btnJ').hidden = !(scene && scene.side);
  const r = lvl && scene.run, a = lvl && scene.adv, coins = `<span class="coin">● ${save.coins || 0}</span>`;
  const pw = lvl && scene.power && powerDef(scene.power.id), bh = Math.max(0, scene ? scene.buddyHp : 0);
  $('status').innerHTML = !scene ? '' : lvl
    ? D.characters.map((c, i) => { const hh = Math.max(0, scene.hps[i]), on = i === save.charIdx % D.characters.length; return `<span style="opacity:${on ? 1 : 0.6}">${on ? '<b>' + c.name + '</b>' : c.name} <span class="heart">${'♥'.repeat(hh)}${'♡'.repeat(Math.max(0, scene.maxHearts - hh))}</span></span>`; }).join(' &nbsp; ') + `${scene.keys ? ` <span class="key">Key ×${scene.keys}</span>` : ''}${scene.buddy ? ` · with ${scene.buddy.name}${balancedBuddy() && buddyElement() ? ` <b style="color:${buddyElement().color}">${buddyElement().name}</b>` : ''} <span class="bhp">${'♥'.repeat(bh)}${'♡'.repeat(Math.max(0, scene.buddyMax - bh))}</span>` : ''}` +
      (r ? `<div class="run">Score ${r.score} · ${fmtTime(r.time)} · Level ${scene.level} · Switches ${r.secSwitches}/${scene.free} · ${coins}</div>` : `<div class="run">${coins}</div>`) +
      (pw ? `<div class="run" style="color:${pw.color}">${pw.name}: ${scene.power.uses} use${scene.power.uses === 1 ? '' : 's'} left</div>` : '') +
      (r && a && a.next ? `<div class="meter" title="Time as the light spirit against time as the shadow spirit"><i style="width:${Math.round(100 * (r.lightT + 0.5) / (r.lightT + r.darkT + 1))}%"></i><b></b></div>` : '') : `<div class="run">${coins} coins</div>`;
  if (scene && scene.vil && villageDef(scene.vil)) $('status').innerHTML += `<div class="run">${villageDef(scene.vil).name} ${MOOD_WORD[moodOf(villageDef(scene.vil))]} ${ch.name}</div>`;
  $('btnC').hidden = !lvl && !shieldHere();
  const elm = lvl && buddyElement(); $('btnD').hidden = !elm; if (elm) $('btnD').textContent = elm.name;
  $('btnE').hidden = !pw; if (pw) $('btnE').textContent = pw.effect.name;
}
function burst(x, y, color, n = 10, kind = 'spark') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, v = 15 + Math.random() * 35;
    scene.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.6 + Math.random() * 0.5, max: 1.1, color, kind });
  }
}

function switchChar() {
  if (D.characters.length < 2) return;
  if (inGateTile()) { toast(scene.side ? "You can't switch while inside a gate or a bridge." : "You can't switch while inside a gate."); return; }
  save.charIdx = (save.charIdx + 1) % D.characters.length;
  if (scene.run) { scene.run.switches++; if (++scene.run.secSwitches > scene.free) scene.run.over++; scene.shieldT = 0; scene.cdA = Math.min(scene.cdA, 0.15); } // each spirit has its own wait
  const ch = curChar(), p = scene.player;
  burst(p.x, p.y - 12, ch.glow, 12); beep(ch.side === 'light' ? 880 : 220, 0.12, 'triangle', 0.06);
  if (scene.run && scene.run.secSwitches === scene.free + 1) toast('Past the free switches for this level: each one now costs points.');
  updateHud(); persist();
}

function nearest() {
  const p = scene.player, px = p.x, py = p.y - 6; let best = null, bd = 31;
  for (const o of scene.objs) {
    if (o.gone || (scene.game && o.type !== 'camp') || !['egg', 'portal', 'raceGate', 'exit', 'keep', 'shop', 'swap', 'site', 'gtree', 'dojo', 'npc', 'stone', 'entrance', 'wgate', 'worldgate', 'inn', 'stall', 'barrier', 'house', 'exitdoor', 'chest', 'prof', 'camp', 'find', 'dig', 'crack', 'lost', 'tunnel', 'game', 'cache', 'chime', 'wayout', 'glimpse', 'wdoor', 'dial', 'knot', 'deed', 'hinge'].includes(o.type) || (o.type === 'deed' && (o.how !== 'use' || townOf(scene.map.town).f[o.id])) || (o.type === 'knot' && o.how === 'strike') || (o.type === 'house' && !o.door) || (o.type === 'prof' && o.st !== 'stand')) continue;
    const d = Math.hypot(o.px - px, o.py - py) - (o.type === 'prof' ? 12 : 0); if (d < bd && (o.type !== 'prof' || d < 19)) { bd = d; best = { kind: o.door ? 'indoor' : o.type, o, x: o.px, y: o.py - (o.type === 'prof' ? 40 : 16) }; }
  }
  if (scene.kind === 'garden') for (const c of here()) {
    if (c.cocoon > 0) continue;
    const d = Math.hypot(c.x - px, c.y - 6 - py) - 8; if (d < Math.min(bd, 21)) { bd = d; best = { kind: 'creature', c, x: c.x, y: c.y - 6 - 24 * CS() }; }
  }
  return best;
}
const A_LABEL = { glimpse: 'Listen', wdoor: 'Go in', dial: 'Turn', knot: 'Touch', deed: 'Look', hinge: 'Turn over', egg: 'Hatch', portal: 'Enter', raceGate: 'Race', creature: 'Care', exit: 'Go on', keep: 'Look', shop: 'Shop', swap: 'Swap', site: 'Build', gtree: 'Tree', dojo: 'Karate', npc: 'Talk', stone: 'Touch', entrance: 'Enter', wgate: 'Garden', worldgate: 'Go out', inn: 'Rest', stall: 'Shop', barrier: 'Look', indoor: 'Go in', exitdoor: 'Leave', chest: 'Open', prof: 'Talk', camp: 'Rest', find: 'Look', dig: 'Dig', crack: 'Look', lost: 'Look', tunnel: 'Go in', game: 'Play', cache: 'Open', chime: 'Touch', wayout: 'Go out' };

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
// Taking a hit knocks you back. At zero hearts the trip ends without a score.
// A hit knocks some coins out of your purse (never below zero).
function spillCoins(x, y, lo, hi) {
  if (buddyAlign() === 'neutral') return 0; // a neutral creature at your side keeps your coins safe
  lo = lo || 0; hi = Math.max(lo, hi || 0);
  const n = Math.min(save.coins || 0, lo + Math.floor(Math.random() * (hi - lo + 1)));
  if (n <= 0) return 0;
  save.coins -= n; if (scene.run) scene.run.coins = (scene.run.coins || 0) - n;
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() * 2 - 1) * 1.1, v = 45 + Math.random() * 30; scene.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.9, color: '#f2c230', kind: 'coin' }); }
  scene.parts.push({ x, y: y - 12, vx: 0, vy: -14, life: 1.2, color: '#ffe27a', kind: 'text', text: '−' + n, float: true });
  updateHud(); return n;
}
function hurt(src) {
  const C = D.balance.combat, p = scene.player, gd = boosted('guard');
  if (gd) { // a guard boost takes the hit
    if (--boosts[gd.id].n <= 0) delete boosts[gd.id];
    scene.invuln = C.hurtInvuln; beep(520, 0.12, 'triangle', 0.06); burst(p.x, p.y - 10, gd.color, 12); return false;
  }
  scene.hearts--; scene.invuln = C.hurtInvuln; beep(110, 0.25, 'sawtooth', 0.06);
  burst(p.x, p.y - 10, '#ff5470', 10);
  spillCoins(p.x, p.y - 12, D.balance.money.hitLossMin, D.balance.money.hitLossMax);
  if (scene.hearts <= 0) {
    const b = GD().boosts.find(q => q.kind === 'revive' && haveBoost(q.id));
    if (b) { gear().bag[b.id]--; scene.hearts = Math.min(scene.maxHearts, b.amount); scene.invuln = 2; burst(p.x, p.y - 10, b.color, 26); chime([523, 659, 988]); toast(`${b.name} caught you!`, 2200); persist(); }
  }
  if (scene.hearts <= 0 && bossAlive() && scene.run) {
    const r = scene.run, cost = D.balance.score.bossRetry, name = bossAlive().def.name;
    r.hearts = null; r.hps = null; r.score = Math.max(0, r.score - cost); r.retries++;
    enterMap(scene.id, true, scene.buddy, r);
    toast(`${name} knocked you out. Back to the start of this room with full hearts (−${cost} points).`, 4200);
    return true;
  }
  if (scene.hearts <= 0 && scene.check && scene.map.walk) { scene.hps = scene.hps.map(() => scene.maxHearts); toCheck(); updateHud(); toast(scene.map.town && (!scene.side || (scene.check && scene.check.start)) ? 'You wake at the way in, with full hearts.' : 'Back to the lamp, with full hearts.', 2600); return false; }
  if (scene.hearts <= 0 && scene.check && scene.run) { // out of hearts past a checkpoint: try again from there
    const cost = D.balance.score.bossRetry; scene.run.score = Math.max(0, scene.run.score - cost); scene.run.retries++;
    scene.hps = scene.hps.map(() => scene.maxHearts); toCheck(); updateHud(); toast(`Back to your checkpoint with full hearts (−${cost} points).`, 3200);
    return false;
  }
  if (scene.hearts <= 0 && (scene.map.world || scene.map.walk || scene.map.room) && wakeAtCamp()) return true;
  if (scene.hearts <= 0) {
    leaveToGarden();
    toast(scene.map.world || scene.map.room || scene.kind === 'garden' ? 'Your spirit faded and woke up safe.' : 'Your spirit faded and drifted home. You kept what you found, but the run was not scored.', 4500);
    return true;
  }
  if (scene.side) p.vy = -110;
  else if (src) {
    const dx = p.x - src.x, dy = p.y - 7 - src.y, d = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < 6; i++) { step(p, dx / d * 3, 0, 0); step(p, 0, dy / d * 3, 0); }
  }
  updateHud();
  return false;
}

// ---------- side-view levels ----------
function sideSolidAt(px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (ty >= scene.h) return false; // below the map is a pit
  const ch = tileAt(tx, ty);
  if (ch === '#' || ch === 'T' || ch === 'x' || ch === 'c' || ch === 'm') return true;
  if (ch === 'b') return curChar().side === 'light';
  if (ch === 'n') return curChar().side === 'dark';
  if (ch === 'L') return curChar().side !== 'light';
  if (ch === 'S') return curChar().side !== 'dark';
  return scene.objs.some(o => !o.gone && o.tx === tx && o.ty === ty && ((o.type === 'gate' && !o.open) || o.type === 'block'));
}
function sideHit(x, y) { for (const [dx, dy] of [[-5, -17], [5, -17], [-5, -9], [5, -9], [-5, 0], [5, 0]]) if (sideSolidAt(x + dx, y + dy)) return true; return false; }
function lightLamp(o) {
  o.lit = true; chime([784, 988, 1319]); burst(o.px, o.py - 4, D.characters[0].glow, 12);
  if (!scene.lampSaid) { scene.lampSaid = true; toast('The lamp wakes up, and something opens.'); }
}
// Back to the last checkpoint, or the last solid ground if there is none yet. Traps start over.
function toCheck() { const p = scene.player, c = scene.check || scene.safe; if (scene.map.town && scene.check && !!c.up !== !!scene.up) flipStreets(townKit(), true); p.x = c.x; p.y = c.y; p.vy = 0; scene.safe = { x: c.x, y: c.y }; scene.invuln = Math.max(scene.invuln, 1.2); resetTraps(scene); }
// What the moving obstacles need to know. hit: a trap touched you; the shield and a dash get you through. True if the level ended.
const trapKit = () => ({ scene, p: scene.player, solid: sideSolidAt, sideHit, beep, chime, burst, toast, back: toCheck, note: notePanel,
  hit: (x, always) => {
    if (!always && scene.shieldT > 0) { if (!(scene.clinkT > time)) { scene.clinkT = time + 0.4; beep(990, 0.05, 'sine', 0.05); burst(scene.player.x, scene.player.y - 9, curChar().glow, 6); } return false; }
    return !always && scene.invuln > 0 ? false : hurt(null);
  } });
// Returns true if the level ended (out of hearts).
function updateSide(dt, sp) {
  const SD = D.balance.side, p = scene.player, light = curChar().side === 'light', at0 = scene;
  if (updateTraps(dt, trapKit()) || scene !== at0) return true;
  p.moving = !!input.x;
  if (!input.x && !input.y) { p.fx = p.dirX || 1; p.fy = 0; } // with nothing held you aim straight ahead
  if (input.jPressed) scene.jumpBuf = 0.12; else if (scene.jumpBuf > 0) scene.jumpBuf -= dt;
  if (scene.hoverT > 0) { scene.hoverT -= dt; p.vy = 0; } else p.vy = Math.min(SD.maxFall, (p.vy || 0) + SD.gravity * dt);
  if (light && tileAt(Math.floor(p.x / TILE), Math.floor((p.y - 9) / TILE)) === 'u') { // an updraft carries the light spirit
    p.vy = Math.max(-SD.updraft, p.vy - SD.gravity * 2.4 * dt);
    if (Math.random() < 0.3) scene.parts.push({ x: p.x + (Math.random() - 0.5) * 12, y: p.y, vx: 0, vy: -50, life: 0.4, color: '#ffffff', kind: 'spark', float: true });
  }
  if (scene.jumpBuf > 0 && scene.coyote > 0) { p.vy = -SD.jump * boostK('jump'); scene.carry = scene.ride ? scene.ride.vx || 0 : 0; scene.jumpBuf = 0; scene.coyote = 0; scene.hoverT = 0; beep(520, 0.06, 'triangle', 0.04); }
  if (scene.onGround && !(p.vy < 0)) scene.carry = 0; // a jump off a moving platform keeps its speed
  const nx = p.x + (input.x * sp + (scene.carry || 0)) * dt; if (!sideHit(nx, p.y)) p.x = nx;
  const ny = p.y + p.vy * dt, feet = p.y; scene.onGround = false;
  if (sideHit(p.x, ny)) {
    if (p.vy > 0) {
      p.y = Math.floor(ny / TILE) * TILE - 0.01; scene.onGround = true; const fy = Math.floor((p.y + 4) / TILE);
      for (const fx of [Math.floor((p.x - 5) / TILE), Math.floor((p.x + 5) / TILE)]) if (tileAt(fx, fy) === 'c' && !scene.crumbs.some(c => c.x === fx && c.y === fy)) scene.crumbs.push({ x: fx, y: fy, t: SD.crumbleTime, gone: false });
      if (tileAt(Math.floor(p.x / TILE), fy) === 'm') { p.vy = -SD.bounce; scene.onGround = false; scene.airDash = true; scene.coyote = 0; chime([392, 784]); burst(p.x, p.y, '#e0508a', 6); }
      else p.vy = 0;
    } else p.vy = 0;
    scene.ride = null;
  } else { p.y = ny; if (landOnLift(scene, p, feet)) scene.onGround = true; }
  for (const c of scene.crumbs) { // crumbling floor: falls away, then grows back
    c.t -= dt;
    if (!c.gone && c.t <= 0) { c.gone = true; c.t = SD.crumbleBack; scene.tiles[c.y][c.x] = '.'; burst((c.x + 0.5) * TILE, (c.y + 0.3) * TILE, getStyle().palette.wall, 8); beep(140, 0.1, 'square', 0.04); }
    else if (c.gone && c.t <= 0 && !(Math.abs(p.x - (c.x + 0.5) * TILE) < 18 && Math.abs(p.y - 9 - (c.y + 0.5) * TILE) < 22)) { scene.tiles[c.y][c.x] = 'c'; c.done = true; }
  }
  scene.crumbs = scene.crumbs.filter(c => !c.done);
  if (scene.onGround) {
    scene.coyote = SD.coyote; scene.airDash = true;
    if (tileAt(Math.floor(p.x / TILE), Math.floor((p.y + 4) / TILE)) === '#' && !sideHit(p.x, p.y) && !scene.objs.some(o => o.type === 'gate' && Math.abs(o.px - p.x) < TILE / 2 + 6 && Math.abs(o.py - (p.y - 9)) < TILE)) scene.safe = { x: p.x, y: p.y }; // never inside a gateway: it could close on you
  } else if (scene.coyote > 0) scene.coyote -= dt;
  // spikes and pits cost a heart and put you back on the last solid ground
  const onSpikes = tileAt(Math.floor(p.x / TILE), Math.floor((p.y - 1) / TILE)) === '^' && (p.y % TILE) > 11, fell = p.y > scene.h * TILE + 30;
  if (fell || (onSpikes && scene.invuln <= 0)) {
    if (scene.invuln <= 0 && hurt(null)) return true;
    p.x = scene.safe.x; p.y = scene.safe.y; p.vy = 0; scene.invuln = Math.max(scene.invuln, 1);
  }
  // rockslides: the light spirit's shield breaks the rocks
  if (scene.rockCols.length) { scene.rockT -= dt; if (scene.rockT <= 0) { scene.rockT = SD.rockEvery; const c = pick(scene.rockCols); scene.rocks.push({ x: (c.x + 0.2 + Math.random() * 0.6) * TILE, y: c.y * TILE, r: 3.5 + Math.random() * 2 }); } }
  for (const k of scene.rocks) {
    k.y += SD.rockSpeed * dt;
    if (sideSolidAt(k.x, k.y + 4) || k.y > scene.h * TILE) { k.dead = true; burst(k.x, k.y, '#b9b9c8', 3); }
    else if (Math.hypot(k.x - p.x, k.y - (p.y - 9)) < 11) {
      if (scene.shieldT > 0) { k.dead = true; burst(k.x, k.y, curChar().glow, 6); beep(990, 0.05, 'sine', 0.04); }
      else if (scene.invuln <= 0) { k.dead = true; if (!scene.rockSaid) { scene.rockSaid = true; toast("Falling rocks! The light spirit's shield stops them.", 3200); } if (hurt(null)) return true; }
    }
  }
  scene.rocks = scene.rocks.filter(k => !k.dead);
  return false;
}
// The shadow spirit's dash in side view: straight ahead, on the ground or once in mid-air.
function sideDash() {
  const C = D.balance.combat, p = scene.player, dir = p.dirX || 1;
  if (!scene.onGround && !scene.airDash) { beep(120, 0.08); return; }
  let best = 0; for (let k = 4; k <= C.dashDistance; k += 4) { if (sideHit(p.x + dir * k, p.y)) break; best = k; }
  if (!best) { beep(120, 0.08); return; }
  for (let k = 0; k < best; k += 8) scene.parts.push({ x: p.x + dir * k, y: p.y - 10, vx: 0, vy: 0, life: 0.35, color: curChar().glow, kind: 'spark', float: true });
  p.x += dir * best; if (p.vy > 0) { p.vy = 0; scene.hoverT = 0.14; } if (!scene.onGround) scene.airDash = false;
  scene.invuln = Math.max(scene.invuln, 0.35); scene.cdC = C.dashCooldown; beep(660, 0.1, 'sawtooth', 0.05);
}

// ---------- combat ----------
function moveEnemy(o, dx, dy) {
  if (scene.side) { // side view: flyers go anywhere open; walkers stay on their ledge
    if (o.def.flies) { let mv = false; if (dx && !sideSolidAt(o.px + dx + Math.sign(dx) * 6, o.py)) { o.px += dx; mv = true; } if (dy && !sideSolidAt(o.px, o.py + dy + Math.sign(dy) * 6)) { o.py += dy; mv = true; } return mv; }
    if (!dx) return false;
    const ax = o.px + dx + Math.sign(dx) * 7;
    if (sideSolidAt(ax, o.py) || !sideSolidAt(ax, o.py + 16)) return false;
    o.px += dx; return true;
  }
  let moved = false;
  if (dx && !hitAt(o.px + dx, o.py + 5, false)) { o.px += dx; moved = true; }
  if (dy && !hitAt(o.px, o.py + 5 + dy, false)) { o.py += dy; moved = true; }
  return moved;
}
// Why a hit does nothing to this bad guy right now, or null if it lands.
function enemyBlocks(o, by, fx, fy) {
  const E = o.def;
  if (o.buried || o.hidden || o.air) return 'miss';
  if (o.cling) return 'cling';
  if (E.act === 'clam' && !o.open) return 'shut';
  if (E.act === 'zap' && o.st !== 'spent') return 'charged';
  if (E.act === 'mimic' && o.side && ((by === 'bolt' && o.side === 'light') || (by === 'strike' && o.side === 'dark'))) return 'mimic';
  if (by === 'strike' && E.only === 'bolt') return 'ghost';
  if (by === 'bolt' && E.only === 'strike') return 'proof';
  if (E.shield && by !== 'power') { let d = Math.abs(Math.atan2(fy - o.py, fx - o.px) - (o.fa || 0)) % 6.283; if (d > Math.PI) d = 6.283 - d; if (d < 1.15) return 'shield'; }
  return null;
}
const BLOCK_SAY = { shut: E => `The ${E.name} is shut tight. Wait for it to open, then hit it.`, charged: E => `The ${E.name} crackles with sparks. Hit it right after it zaps, while it is dim.`, mimic: E => `The ${E.name} has copied your spirit, so that attack does nothing. Switch spirits and hit it before it copies you again.`, ghost: E => `Strikes pass straight through the ${E.name}. The light spirit's bolt hurts it.`, shield: E => `The ${E.name}'s shield stops that. Get behind it.`, cling: E => `The ${E.name} holds tight to the ceiling. Hit it after it drops.`, proof: E => `Bolts glance off the ${E.name}. The shadow spirit's strike gets through.` };
// A beaten bad guy may leave an animal behind. Each kind has its own list; the first roll that lands wins.
function dropAnimal(o, list) {
  let r = Math.random();
  for (const d of list || []) { if (r < d.chance && itemById(d.id)) { spawnDrop(d.id, o.px, o.py); return d.id; } r -= d.chance; }
  return null;
}
function spawnDrop(id, px, py) {
  const c = makeObj({ type: 'animal', id, x: Math.floor(px / TILE), y: Math.floor(py / TILE) });
  c.px = px; c.py = py; c.drop = true; c.pop = 0.45; scene.objs.push(c); burst(px, py, (itemById(id) || {}).color || '#fff', 10); chime([659, 880]);
  if (!scene.dropSaid) { scene.dropSaid = true; toast(`It left a ${(itemById(id) || {}).name} behind. Walk over it to pick it up.`, 3000); }
}
function damageEnemy(o, dmg, fx, fy, by = 'power') {
  const why = enemyBlocks(o, by, fx, fy);
  if (why) {
    if (why !== 'miss') { beep(why === 'ghost' ? 700 : 1400, 0.05, why === 'ghost' ? 'sine' : 'square', 0.04); burst(o.px, o.py, why === 'ghost' ? o.def.color : '#ffffff', 4); o.chase = true; if (!scene['say_' + why]) { scene['say_' + why] = true; toast(BLOCK_SAY[why](o.def), 3800); } }
    return false;
  }
  o.hp -= dmg; o.flash = 0.15; o.stun = Math.max(o.stun || 0, 0.3); o.chase = true; o.asleep = false; beep(240, 0.06, 'square', 0.05);
  const d = Math.hypot(o.px - fx, o.py - fy) || 1; moveEnemy(o, (o.px - fx) / d * 8, (o.py - fy) / d * 8);
  if (o.hp <= 0) {
    o.gone = true; burst(o.px, o.py, o.def.color, 16); chime([330, 262]);
    if (scene.run) { scene.run.kills++; scene.run.score += o.def.points || 0; }
    questKill(o.kind);
    const cn = (o.def.coins != null ? o.def.coins : D.balance.money.enemy) * (buddyAlign() === 'neutral' ? (D.balance.companion.neutralEnemyCoins ?? 2) : 1); addCoins(cn);
    if (o.loot > 0) { save.coins += o.loot; if (scene.run) scene.run.coins = (scene.run.coins || 0) + o.loot; }
    toast(o.loot > 0 ? `You got your ● ${o.loot} back, and ● ${cn} more.` : `${o.def.name} defeated. +${o.def.points || 0}${cn ? ' and ● ' + cn : ''}`, 1500);
    const sp = o.def.splitsInto && D.enemies[o.def.splitsInto];
    if (sp) for (const sg of [-1, 1]) { const c = makeObj({ type: 'enemy', kind: o.def.splitsInto, x: Math.floor(o.px / TILE), y: Math.floor(o.py / TILE) }); c.px = o.px; c.py = o.py; c.chase = true; c.stun = 0.35; c.cling = false; scene.objs.push(c); for (let i = 0; i < 5; i++) moveEnemy(c, sg * 2, 0); c.hx = c.px; c.hy = c.py; }
    dropAnimal(o, o.def.drops); updateHud();
  }
  return true;
}
// ---------- the newer bad guys: each kind of behaviour, by its "act" ----------
const awayFrom = (o, tx, ty, v) => { const d = Math.hypot(o.px - tx, o.py - ty) || 1; return moveEnemy(o, (o.px - tx) / d * v, (o.py - ty) / d * v); };
const canBite = () => scene.invuln <= 0 && scene.shieldT <= 0;
// A trail left on the ground: a sticky web, an ice patch (both slow you) or a hot ember (hurts).
function leaveTrail(o, dt, E) {
  o.trT = (o.trT ?? 1) - dt; if (o.trT > 0) return;
  o.trT = E.webEvery || 2.2; const w = makeObj({ type: 'web', x: Math.floor(o.px / TILE), y: Math.floor(o.py / TILE) });
  w.px = o.px; w.py = o.py + 4; w.life = E.webTime || 7; w.slow = E.webSlow || 0.45; w.look = E.trail; w.hurts = E.trail === 'ember'; scene.objs.push(w);
}
const tipOnce = (key, text) => { if (!scene[key]) { scene[key] = true; toast(text, 3200); } };
const ACTS = {
  leap(o, dt, c) { // crouches, then jumps to where you stand. It cannot be hit in the air; hit it when it lands
    const E = c.E;
    if (o.st === 'crouch') { o.tm -= dt; if (o.tm <= 0) { o.st = 'air'; o.air = true; o.tm = o.airT = E.leapTime || 0.5; o.sx = o.px; o.sy = o.py; o.gx = c.tx; o.gy = c.ty; } return false; }
    if (o.st === 'air') {
      o.tm -= dt; const k = clamp(1 - o.tm / o.airT, 0, 1); o.px = o.sx + (o.gx - o.sx) * k; o.py = o.sy + (o.gy - o.sy) * k; o.jump = Math.sin(k * Math.PI) * 20;
      if (o.tm <= 0) { o.st = 'rest'; o.air = false; o.jump = 0; o.tm = E.restTime || 1.1; burst(o.px, o.py + 6, '#ffffff', 8); beep(140, 0.12, 'square', 0.05); if (c.onPlayer && Math.hypot(c.tx - o.px, c.ty - o.py) < 15 && canBite()) return hurt({ x: o.px, y: o.py }); }
      return false;
    }
    if (o.st === 'rest') { o.tm -= dt; if (o.tm <= 0) o.st = ''; return false; }
    if (!o.chase) return undefined;
    if (c.onPlayer && c.d < (E.leapAt || 110)) { o.st = 'crouch'; o.tm = E.crouchTime || 0.55; tipOnce('leapSaid', `The ${E.name} is about to jump at you. Move, then hit it where it lands.`); return false; }
    return undefined;
  },
  stalk(o, dt, c) { // stands like a statue while you face it, and rushes you when you look away
    if (!o.chase) { o.frozen = false; return undefined; }
    const p = c.p, dot = ((o.px - p.x) * p.fx + (o.py - (p.y - 7)) * (scene.side ? 0 : p.fy)) / c.d;
    o.frozen = dot > 0.35;
    if (o.frozen) { tipOnce('stalkSaid', `The ${c.E.name} only moves when you look away. Face it and it stands still.`); return false; }
    return undefined;
  },
  clam(o, dt, c) { // shut tight most of the time; when it opens it throws shards, and only then can it be hurt
    const E = c.E; o.tm = (o.tm ?? 1.5) - dt;
    if (o.open) { if (o.tm <= 0) { o.open = false; o.tm = E.shutTime || 2.6; } return false; }
    if (o.tm <= 0 && o.chase) {
      o.open = true; o.tm = E.openTime || 1.7; beep(900, 0.08, 'triangle', 0.05);
      const n = E.shards || 4, v = E.shotSpeed || 75, a0 = Math.atan2(c.ty - o.py, c.tx - o.px);
      for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; scene.shots.push({ x: o.px, y: o.py - 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 2.2, color: '#d9c6ff', src: o }); }
      return false;
    }
    return undefined;
  },
  bomb(o, dt, c) { // runs at you, then blows up. Back away, or beat it before the fuse ends
    const E = c.E;
    if (o.st === 'fuse') {
      o.tm -= dt; o.fuseK = 1 - o.tm / (E.fuse || 1);
      if (o.tm <= 0) {
        const R = E.blast || 40; o.gone = true; burst(o.px, o.py, '#ffb347', 26); burst(o.px, o.py, '#ffffff', 10); beep(70, 0.35, 'sawtooth', 0.08); scene.flashT = 0.08;
        for (const q of scene.objs) if (q.type === 'enemy' && !q.gone && q !== o && Math.hypot(q.px - o.px, q.py - o.py) < R) damageEnemy(q, 1, o.px, o.py);
        if (c.onPlayer && c.d < R && canBite()) return hurt({ x: o.px, y: o.py });
      }
      return false;
    }
    if (!o.chase) return undefined;
    if (c.d < (E.fuseAt || 34)) { o.st = 'fuse'; o.tm = E.fuse || 1; beep(1200, 0.06, 'square', 0.04); tipOnce('bombSaid', `The ${E.name} is about to blow. Back away!`); return false; }
    return undefined;
  },
  roll(o, dt, c) { // never stops rolling; bounces off walls and leaves ice behind
    const E = c.E;
    if (o.vx == null) { const a = scene.side ? 0 : Math.floor(Math.random() * 4) * 1.5708 + 0.7854; o.vx = Math.cos(a); o.vy = scene.side ? 0 : Math.sin(a); }
    if (c.d > 330) return false;
    const v = (E.speed || 70) * c.slow * dt;
    if (!moveEnemy(o, o.vx * v, 0)) o.vx = -o.vx;
    if (o.vy && !moveEnemy(o, 0, o.vy * v)) o.vy = -o.vy;
    o.spinA = (o.spinA || 0) + v * 0.12 * Math.sign(o.vx || 1);
    if (E.trail) leaveTrail(o, dt, E);
    if (c.onPlayer && c.d < 13 && canBite()) return hurt({ x: o.px, y: o.py });
    return false;
  },
  aura(o, dt, c) { // the cold around it slows you down
    const E = c.E;
    if (c.onPlayer && c.d < (E.auraR || 56)) { scene.webT = 0.2; scene.webK = E.auraSlow || 0.5; tipOnce('auraSaid', `The cold around the ${E.name} slows you. Hit it from a distance or be quick.`); }
    return undefined;
  },
  zap(o, dt, c) { // builds up a charge, zaps everything close, then sits dim for a moment: that is when to hit it
    const E = c.E;
    if (o.zapT > 0) o.zapT -= dt;
    if (o.st === 'spent') { o.tm -= dt; if (o.tm <= 0) { o.st = ''; o.tm = E.zapEvery || 2.8; } return false; }
    if (!o.chase) { o.warn = false; return undefined; }
    o.tm = (o.tm ?? (E.zapEvery || 2.8)) - dt; o.warn = o.tm < 0.7;
    if (o.tm <= 0) {
      const R = E.zapR || 40; o.st = 'spent'; o.tm = E.spentTime || 2.2; o.warn = false; o.zapT = 0.3; beep(1600, 0.12, 'sawtooth', 0.06); burst(o.px, o.py, '#fff36a', 16);
      if (c.onPlayer && c.d < R && canBite()) return hurt({ x: o.px, y: o.py });
      return false;
    }
    return undefined;
  },
  storm(o, dt, c) { // keeps its distance and calls lightning down where you stand
    const E = c.E; if (!o.chase) return undefined;
    o.tm = (o.tm ?? 1.4) - dt; o.casting = o.tm < 0.5;
    if (o.tm <= 0) { o.tm = E.callEvery || 2.6; scene.strikes.push({ x: c.tx, y: c.ty, t: D.balance.weather.lightningWarn }); tipOnce('stormSaid', `The ${E.name} calls lightning where a ring appears. Step out of the ring.`); }
    const v = E.chaseSpeed * c.slow * dt, away = E.keepAway || 75;
    if (c.d < away) awayFrom(o, c.tx, c.ty, v); else if (c.d > away + 45) moveEnemy(o, (c.tx - o.px) / c.d * v, (c.ty - o.py) / c.d * v);
    return false;
  },
  blink(o, dt, c) { // vanishes and reappears right beside you
    const E = c.E; if (!o.chase || scene.side) return undefined;
    o.tm = (o.tm ?? 1.6) - dt;
    if (o.tm <= 0) {
      o.tm = E.blinkEvery || 2.6;
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * 6.283, r = E.blinkR || 30, x = c.tx + Math.cos(a) * r, y = c.ty + Math.sin(a) * r, tx = Math.floor(x / TILE), ty = Math.floor((y + 5) / TILE);
        if (!'.,='.includes(tileAt(tx, ty)) || solidObjAt(tx, ty)) continue;
        burst(o.px, o.py, c.E.color, 8); o.px = x; o.py = y; burst(x, y, '#ffffff', 8); beep(1300, 0.06, 'sine', 0.05); o.stun = 0.35; break;
      }
    }
    return undefined;
  },
  orbit(o, dt, c) { // circles you, closing in a little each turn
    const E = c.E; if (!o.chase) { o.rad = null; return undefined; }
    if (o.rad == null) { o.rad = Math.min(c.d, 90); o.ang = Math.atan2(o.py - c.ty, o.px - c.tx); }
    o.ang += (E.spin || 2.4) * dt; o.rad = Math.max(6, o.rad - (E.pull || 16) * dt);
    const gx = c.tx + Math.cos(o.ang) * o.rad, gy = c.ty + Math.sin(o.ang) * o.rad, dd = Math.hypot(gx - o.px, gy - o.py) || 1, v = Math.min(dd, E.chaseSpeed * 1.6 * c.slow * dt);
    moveEnemy(o, (gx - o.px) / dd * v, (gy - o.py) / dd * v);
    if (c.onPlayer && c.d < 13 && canBite()) { o.rad = 70; return hurt({ x: o.px, y: o.py }); }
    return false;
  },
  zigzag(o, dt, c) { // darts side to side as it comes, so it is hard to line up a bolt
    const E = c.E; if (!o.chase) return undefined;
    o.zt = (o.zt || 0) + dt; const s = Math.cos(o.zt * (E.zigRate || 8)) * (E.zigWidth || 80) * dt;
    moveEnemy(o, -(c.ty - o.py) / c.d * s, (c.tx - o.px) / c.d * s);
    return undefined;
  },
  burrow(o, dt, c) { // travels underground, pops up under you, can only be hit while it is up
    const E = c.E;
    if (o.st === 'up') { o.tm -= dt; if (o.tm <= 0) { o.st = 'under'; o.buried = true; o.tm = 1.1; burst(o.px, o.py + 6, '#7a5a3a', 8); } return false; }
    if (o.st === 'rise') { o.tm -= dt; if (o.tm <= 0) { o.st = 'up'; o.buried = false; o.tm = E.upTime || 1.6; burst(o.px, o.py + 4, '#7a5a3a', 14); beep(120, 0.15, 'square', 0.05); if (c.onPlayer && c.d < 17 && canBite()) return hurt({ x: o.px, y: o.py }); } return false; }
    o.buried = true; if (o.tm > 0) o.tm -= dt;
    if (!o.chase) return undefined;
    if (c.d < 9 && !(o.tm > 0)) { o.st = 'rise'; o.tm = 0.6; return false; }
    const v = E.chaseSpeed * c.slow * dt; moveEnemy(o, (c.tx - o.px) / c.d * v, (c.ty - o.py) / c.d * v); return false;
  },
  snatch(o, dt, c) { // steals coins and runs; catch it to get them back
    const E = c.E;
    if (o.st === 'flee') {
      o.tm -= dt; awayFrom(o, c.tx, c.ty, (E.fleeSpeed || 66) * c.slow * dt);
      if (o.tm <= 0) { o.gone = true; burst(o.px, o.py, '#d9b25a', 14); beep(300, 0.2, 'sine', 0.05); if (o.loot > 0) toast(`The ${E.name} got away with ● ${o.loot}.`, 2600); }
      return false;
    }
    if (!o.chase) return undefined;
    if (c.onPlayer && c.d < 14) {
      const lo = E.stealMin || 4, hi = Math.max(lo, E.stealMax || 8), n = buddyAlign() === 'neutral' ? 0 : Math.min(save.coins || 0, lo + Math.floor(Math.random() * (hi - lo + 1)));
      if (n > 0) { save.coins -= n; if (scene.run) scene.run.coins = (scene.run.coins || 0) - n; o.loot = n; for (let i = 0; i < n; i++) scene.parts.push({ x: c.tx, y: c.ty, vx: (Math.random() * 2 - 1) * 40, vy: -50 - Math.random() * 30, life: 0.8, color: '#f2c230', kind: 'coin' }); beep(880, 0.1, 'square', 0.05); toast(`The ${E.name} grabbed ● ${n}! Catch it before it gets away.`, 3000); updateHud(); }
      o.st = 'flee'; o.tm = E.fleeTime || 7; return false;
    }
    const v = E.chaseSpeed * c.slow * dt; moveEnemy(o, (c.tx - o.px) / c.d * v, (c.ty - o.py) / c.d * v); return false;
  },
  lure(o, dt, c) { // looks like a coin until the light spirit comes close; bites whoever steps on it
    o.seen = (curChar().side === 'light' && c.d < (c.E.reveal || 72)) || o.showT > 0 || o.hp < c.E.hp;
    if (o.showT > 0) o.showT -= dt;
    if (o.rest > 0) { o.rest -= dt; return false; }
    if (c.onPlayer && c.d < 13 && scene.invuln <= 0) { o.showT = 2.2; o.rest = 1.6; beep(200, 0.15, 'sawtooth', 0.06); if (scene.shieldT <= 0) return hurt({ x: o.px, y: o.py }); }
    return false;
  },
  bell(o, dt, c) { // harmless, but its bell wakes and calls every bad guy around
    const E = c.E; if (o.ring > 0) o.ring -= dt;
    if (!o.chase) return undefined;
    o.tm = (o.tm ?? 1.2) - dt;
    if (o.tm <= 0) {
      o.tm = E.ringEvery || 3; o.ring = 0.5; chime([988, 784, 988]);
      for (const q of scene.objs) if (q.type === 'enemy' && !q.gone && q !== o && Math.hypot(q.px - o.px, q.py - o.py) < (E.ringRadius || 220)) { if (!q.chase || q.asleep) q.alert = 0.7; q.chase = true; q.asleep = false; q.callT = (E.ringEvery || 3) + 1; }
      if (!scene.bellSaid) { scene.bellSaid = true; toast(`The ${E.name}'s bell calls every bad guy nearby. Stop it first.`, 3400); }
    }
    if (c.d < 80) awayFrom(o, c.tx, c.ty, E.chaseSpeed * c.slow * dt);
    return false;
  },
  guard(o, dt, c) { // a shield that always tries to face you, but turns slowly
    if (scene.side) { const want = c.tx > o.px ? 0 : Math.PI; if (o.fw !== want) { o.fw = want; o.ft = 2.2 / (c.E.turn || 1.5); } if (o.ft > 0) { o.ft -= dt; if (o.ft <= 0) o.fa = want; } }
    else if (o.chase) { let df = Math.atan2(c.ty - o.py, c.tx - o.px) - (o.fa || 0); while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283; o.fa = (o.fa || 0) + clamp(df, -(c.E.turn || 1.5) * dt, (c.E.turn || 1.5) * dt); }
    return undefined;
  },
  puff(o, dt, c) { // swells when you come near, then bursts into spines
    const E = c.E;
    if (o.st === 'swell') { o.tm -= dt; o.swellK = 1 - o.tm / 0.9; if (o.tm <= 0) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; scene.shots.push({ x: o.px, y: o.py, vx: Math.cos(a) * 92, vy: Math.sin(a) * 92, life: 0.62, color: E.color, src: o }); } beep(260, 0.12, 'sawtooth', 0.06); o.st = 'rest'; o.tm = E.restTime || 2.2; o.swellK = 0; } return false; }
    if (o.st === 'rest') { o.tm -= dt; if (o.tm <= 0) o.st = ''; return false; }
    if (c.onPlayer && c.d < (E.trigger || 52)) { o.st = 'swell'; o.tm = 0.9; if (!scene.puffSaid) { scene.puffSaid = true; toast(`The ${E.name} is about to burst. Back away, or hit it from a distance.`, 3200); } return false; }
    if (o.chase) { const v = E.chaseSpeed * c.slow * dt; moveEnemy(o, (c.tx - o.px) / c.d * v, (c.ty - o.py) / c.d * v); return false; }
    return undefined;
  },
  mend(o, dt, c) { // heals other bad guys and keeps its distance
    const E = c.E; if (o.heal > 0) o.heal -= dt;
    o.tm = (o.tm ?? (E.healEvery || 2.5)) - dt;
    if (o.tm <= 0) {
      o.tm = E.healEvery || 2.5;
      const q = scene.objs.filter(q => q.type === 'enemy' && !q.gone && q !== o && q.hp < q.def.hp && Math.hypot(q.px - o.px, q.py - o.py) < 135).sort((a, b) => a.hp / a.def.hp - b.hp / b.def.hp)[0];
      if (q) { q.hp = Math.min(q.def.hp, q.hp + 1); o.heal = 0.5; beep(660, 0.12, 'sine', 0.05); for (let i = 0; i <= 6; i++) scene.parts.push({ x: o.px + (q.px - o.px) * i / 6, y: o.py + (q.py - o.py) * i / 6 - 4, vx: 0, vy: -10, life: 0.7, color: '#7fe08a', kind: 'heart', float: true }); if (!scene.mendSaid) { scene.mendSaid = true; toast(`The ${E.name} is healing the others. Beat it first.`, 3200); } }
    }
    if (o.chase && c.d < 78) { awayFrom(o, c.tx, c.ty, E.chaseSpeed * c.slow * dt); return false; }
    return o.chase ? false : undefined;
  },
  drop(o, dt, c) { // side-on only: clings to the ceiling, drops on you, then climbs slowly back
    if (!scene.side) { o.cling = false; return undefined; }
    const p = scene.player, hit = () => Math.hypot(p.x - o.px, p.y - 8 - o.py) < 12 && canBite();
    if (!o.st || o.st === 'cling') { o.cling = true; if (Math.abs(p.x - o.px) < 13 && p.y > o.py && p.y - o.py < (c.E.dropRange || 230)) { let clear = true; for (let y = o.py + 14; y < p.y - 12; y += 10) if (sideSolidAt(o.px, y)) clear = false; if (clear) { o.st = 'shake'; o.tm = 0.3; beep(900, 0.06, 'square', 0.03); } } return false; }
    if (o.st === 'shake') { o.tm -= dt; if (o.tm <= 0) { o.st = 'fall'; o.cling = false; } return false; }
    if (o.st === 'fall') { o.py += 330 * dt; if (hit()) { o.st = 'floor'; o.tm = c.E.floorTime || 1.8; return hurt({ x: o.px, y: o.py - 10 }); } if (sideSolidAt(o.px, o.py + 8) || o.py > scene.h * TILE) { o.py = Math.floor((o.py + 8) / TILE) * TILE - 8; o.st = 'floor'; o.tm = c.E.floorTime || 1.8; burst(o.px, o.py + 6, '#b9b9c8', 6); beep(140, 0.1, 'square', 0.05); } return false; }
    if (o.st === 'floor') { o.tm -= dt; if (o.tm <= 0) o.st = 'climb'; else if (o.tm < (c.E.floorTime || 1.8) - 0.3 && hit()) return hurt({ x: o.px, y: o.py }); return false; }
    o.py -= 36 * dt; if (o.py <= o.hy) { o.py = o.hy; o.st = 'cling'; o.cling = true; } return false;
  },
  hop(o, dt, c) { // side-on only: jumps toward you and knocks you backward
    if (!scene.side) return undefined;
    const E = c.E, p = scene.player, SD = D.balance.side;
    if (o.onG) { if (!sideSolidAt(o.px, o.py + 10)) o.onG = false; else if (o.chase) { o.tm = (o.tm || 0) - dt; if (o.tm <= 0) { const air = 2 * (E.hopPower || 230) / SD.gravity, hs = (E.hopSpeed || 85) * c.slow; o.vx = clamp((c.tx - o.px) / air, -hs, hs); o.vy = -(E.hopPower || 230); o.onG = false; beep(520, 0.06, 'triangle', 0.04); } } }
    else {
      o.vy = Math.min(SD.maxFall, (o.vy || 0) + SD.gravity * dt); const nx = o.px + (o.vx || 0) * dt, ny = o.py + o.vy * dt;
      if (!sideSolidAt(nx + Math.sign(o.vx || 0) * 7, o.py)) o.px = nx; else o.vx = 0;
      if (o.vy > 0 && sideSolidAt(o.px, ny + 9)) { o.py = Math.floor((ny + 9) / TILE) * TILE - 9.01; o.onG = true; o.vy = 0; o.vx = 0; o.tm = E.hopEvery || 1.1; }
      else if (o.vy < 0 && sideSolidAt(o.px, ny - 8)) o.vy = 0; else o.py = ny;
      if (o.py > scene.h * TILE + 40) { o.gone = true; return false; }
    }
    if (c.onPlayer && Math.hypot(p.x - o.px, p.y - 8 - o.py) < 13 && canBite()) { const dir = Math.sign(p.x - o.px) || 1; for (let i = 0; i < 12; i++) if (!sideHit(p.x + dir * 3, p.y)) p.x += dir * 3; p.vy = -130; scene.onGround = false; return hurt({ x: o.px, y: o.py }); }
    return false;
  },
  lob(o, dt, c) { // rooted in place; lobs seeds in an arc. The shield sends them back
    const E = c.E; if (!o.chase) { o.shotT = Math.max(o.shotT || 0, 0.8); return false; }
    o.shotT -= dt;
    if (o.shotT <= 0) {
      o.shotT = E.shotEvery || 2.2; beep(360, 0.08, 'triangle', 0.04);
      if (scene.side) { const T = clamp(c.d / 150, 0.6, 1.1), g = 420; scene.shots.push({ x: o.px, y: o.py - 7, vx: (c.tx - o.px) / T, vy: (c.ty - (o.py - 7)) / T - g * T / 2, g, life: 3, color: '#c9e07a', src: o }); }
      else { const v = E.shotSpeed || 80; scene.shots.push({ x: o.px, y: o.py - 4, vx: (c.tx - o.px) / c.d * v, vy: (c.ty - o.py) / c.d * v, life: 3.5, color: '#c9e07a', src: o }); }
    }
    return false;
  },
  geyser(o, dt, c) { // side-on only: blasts water straight up on a timer. The blast lifts you
    if (!scene.side) return undefined;
    const E = c.E, p = scene.player;
    if (o.st === 'blast') {
      o.bt -= dt; o.colK = Math.min(1, (o.colK || 0) + dt / 0.25);
      const top = o.py - o.colH * o.colK;
      if (Math.abs(p.x - o.px) < 11 && p.y <= o.py + 16 && p.y > top + 6) { p.vy = Math.min(p.vy, -(E.lift || 215)); scene.onGround = false; scene.airDash = true; if (!scene.geySaid) { scene.geySaid = true; toast(`The ${E.name}'s blast carries you up.`, 2400); } }
      if (o.bt <= 0) { o.st = ''; o.tm = E.every || 3.6; o.colK = 0; }
      return false;
    }
    o.tm -= dt; o.warn = o.tm < 0.7;
    if (o.tm <= 0) {
      o.st = 'blast'; o.bt = E.blastTime || 1.7; o.colK = 0; o.warn = false; let h = 0; const max = (E.height || 5) * TILE; while (h < max && !sideSolidAt(o.px, o.py - 10 - h)) h += 6; o.colH = h + 6; beep(200, 0.3, 'sawtooth', 0.05);
      if (Math.abs(p.x - o.px) < 13 && Math.abs(p.y - 12 - o.py) < 22 && canBite()) return hurt({ x: o.px, y: o.py + 10 });
    }
    if (Math.hypot(p.x - o.px, p.y - 8 - o.py) < 11 && canBite() && c.onPlayer) return hurt({ x: o.px, y: o.py });
    return false;
  },
  web(o, dt, c) { // leaves sticky webs (or hot embers) behind it as it chases you
    if (!o.chase) return undefined;
    leaveTrail(o, dt, c.E);
    return undefined;
  },
  charge(o, dt, c) { // lowers its horns, then runs in a straight line. Step aside and it knocks itself silly on a wall
    const E = c.E;
    if (o.st === 'aim') { o.tm -= dt; if (o.tm <= 0) { o.st = 'run'; o.tm = E.chargeTime || 1.1; beep(160, 0.2, 'sawtooth', 0.05); } return false; }
    if (o.st === 'run') {
      o.tm -= dt; const v = (E.chargeSpeed || 190) * c.slow * dt; let ok = true;
      for (let i = 0; i < 3 && ok; i++) ok = moveEnemy(o, o.cx * v / 3, o.cy * v / 3);
      if (c.onPlayer && c.d < 15 && canBite()) { o.st = 'dazed'; o.tm = 0.7; return hurt({ x: o.px, y: o.py }); }
      if (!ok) { o.st = 'dazed'; o.tm = E.dazeTime || 1.6; burst(o.px, o.py, '#ffffff', 8); beep(90, 0.2, 'square', 0.06); }
      else if (o.tm <= 0) { o.st = 'dazed'; o.tm = 0.5; }
      return false;
    }
    if (o.st === 'dazed') { o.tm -= dt; if (o.tm <= 0) o.st = ''; return false; }
    if (!o.chase) return undefined;
    if (c.d < 120) { o.st = 'aim'; o.tm = E.aimTime || 0.7; o.cx = scene.side ? (Math.sign(c.tx - o.px) || 1) : (c.tx - o.px) / c.d; o.cy = scene.side ? 0 : (c.ty - o.py) / c.d; if (!scene.ramSaid) { scene.ramSaid = true; toast(`The ${E.name} is about to charge. Step out of its line.`, 2800); } return false; }
    return undefined;
  },
  mimic(o, dt, c) { // copies the spirit you are, a moment after you switch. Only the other spirit's attack hurts it
    const sd = curChar().side; if (o.side == null) o.side = sd;
    if (o.side !== sd) { o.ct = (o.ct ?? (c.E.copyTime || 1.4)) - dt; if (o.ct <= 0) { o.side = sd; o.ct = null; burst(o.px, o.py, curChar().glow, 8); } } else o.ct = null;
    return undefined;
  },
  fog(o, dt, c) { // cannot be seen or hurt until the light spirit is close, or wind blows its fog away
    if (o.revealT > 0) o.revealT -= dt;
    const was = o.hidden; o.hidden = !((curChar().side === 'light' && c.d < (c.E.reveal || 62)) || o.revealT > 0);
    if (was && !o.hidden) { burst(o.px, o.py, '#dfe6f0', 10); if (!scene.fogSaid) { scene.fogSaid = true; toast(`A ${c.E.name} was hiding in the fog! It can be hit while you can see it.`, 3400); } }
    return undefined;
  },
};
// Enemies notice you, chase, wind up before they hit, and give up if you get far enough away.
function updateEnemy(o, dt) {
  if (o.slowT > 0) o.slowT -= dt;
  const E = o.def, C = D.balance.combat, p = scene.player, slow = (buddyAlign() === 'dark' ? D.balance.companion.darkEnemySlow : 1) * (o.slowT > 0 ? D.balance.elements.waterSlow : 1);
  if (o.flash > 0) o.flash -= dt;
  if (o.alert > 0) o.alert -= dt;
  if (o.stun > 0) { o.stun -= dt; o.wind = 0; return false; }
  if (E.hangs) { // bats sleep upside down until the light spirit comes near
    if (o.asleep === undefined) o.asleep = true;
    if (o.asleep) {
      if (curChar().side === 'light' && Math.hypot(p.x - o.px, p.y - 7 - o.py) < E.sight) { o.asleep = false; o.chase = true; o.alert = 0.7; beep(1500, 0.08, 'square', 0.04); if (!scene.batSaid) { scene.batSaid = true; toast(`The light wakes the ${E.name}s! They stay asleep while you are the shadow spirit.`, 4200); } }
      return false;
    }
    if (!o.chase && Math.hypot(o.hx - o.px, o.hy - o.py) < 3) { o.asleep = true; return false; }
  }
  let tx = p.x, ty = p.y - 7, onPlayer = true;
  if (o.distract > 0) { o.distract -= dt; tx = scene.bx; ty = scene.by - 7; onPlayer = false; }
  const d = Math.hypot(tx - o.px, ty - o.py) || 1;
  if (!o.chase && d < E.sight * (scene.inGrass ? 0.3 : 1) && !(E.hangs && curChar().side !== 'light')) { o.chase = true; if (!o.buried && !o.hidden) { o.alert = 0.7; beep(520, 0.07, 'square', 0.04); } }
  else if (o.chase && d > E.leash && o.st !== 'flee' && !(o.callT > 0)) o.chase = false;
  if (o.callT > 0) o.callT -= dt;
  if (E.act && ACTS[E.act]) { const r = ACTS[E.act](o, dt, { E, p, slow, tx, ty, d, onPlayer }); if (r !== undefined) return r; }
  if (E.shoots) {
    if (!o.chase) { o.shotT = Math.max(o.shotT, 0.9); return false; }
    o.shotT -= dt;
    if (o.shotT <= 0) {
      o.shotT = E.shotEvery; const v = E.shotSpeed || 70;
      scene.shots.push({ x: o.px, y: o.py - 2, vx: (tx - o.px) / d * v, vy: (ty - o.py) / d * v, life: 4, color: E.color, src: o });
      beep(300, 0.08, 'sawtooth', 0.04);
    }
    return false;
  }
  if (o.wind > 0) {
    o.wind -= dt;
    if (o.wind <= 0) { o.rest = 0.7; if (onPlayer && d < 22 && scene.invuln <= 0 && scene.shieldT <= 0) return hurt({ x: o.px, y: o.py }); }
    return false;
  }
  if (o.rest > 0) { o.rest -= dt; return false; }
  if (o.chase) {
    if (d < 17) { if (onPlayer) o.wind = C.windup; return false; }
    const v = E.chaseSpeed * slow * dt; moveEnemy(o, (tx - o.px) / d * v, (ty - o.py) / d * v);
  } else {
    let gx = o.hx, gy = o.hy;
    if (o.ax != null) { gx = o.goal ? o.bx : o.ax; gy = o.goal ? o.by : o.ay; }
    const hd = Math.hypot(gx - o.px, gy - o.py);
    if (hd < 2) { if (o.ax != null) o.goal = o.goal ? 0 : 1; o.stuck = 0; }
    else {
      const v = (E.speed || 30) * slow * dt;
      if (moveEnemy(o, (gx - o.px) / hd * v, (gy - o.py) / hd * v)) o.stuck = 0;
      else { o.stuck = (o.stuck || 0) + dt; if (o.stuck > 2.5) { o.px = gx; o.py = gy; o.stuck = 0; } }
    }
  }
  return false;
}
// ---------- bosses ----------
// A boss is armored. Bounce one of its shots back with the light spirit's shield to crack the armor,
// then strike with the shadow spirit while it is dazed.
function bossPhase(o) { const P = o.def.phases; return Math.min(P.length - 1, Math.floor((1 - o.hp / o.def.hp) * P.length)); }
function crackBoss(o) {
  const st = o.def.style || 'armor';
  if (st === 'roost') { hitBoss(o, 0, o.px, o.py, 'bolt'); return; }
  if (st !== 'armor') return;
  if (!o.armored) return;
  o.armored = false; o.daze = o.def.dazeTime * (buddyAlign() === 'light' ? 1.25 : 1); o.tele = 0; o.charging = false;
  burst(o.px, o.py, o.def.accent, 22); chime([988, 784, 659]);
  if (!scene.crackSaid) { scene.crackSaid = true; toast(`Its armor cracks! Hit it now. The shadow spirit's strike is fastest.`, 3200); }
}
function hitBoss(o, dmg, fx, fy, by = 'strike') {
  const st = o.def.style || 'armor', clang = (key, text) => { beep(1400, 0.05, 'square', 0.04); burst(fx, fy, '#ffffff', 3); if (!scene[key]) { scene[key] = true; toast(text, 4600); } };
  if (st === 'roost' && o.armored) { // in the air: bolts (or a strike mid-swoop) knock it out of the sky
    if (o.state === 'fall') return;
    o.knock = (o.knock || 0) + 1; o.flash = 0.15; beep(500, 0.06, 'square', 0.05); burst(fx, fy, o.def.accent, 6);
    if (o.knock >= (o.def.knock || 2)) { o.knock = 0; o.state = 'fall'; o.vy = 0; o.tele = 0; chime([659, 440, 330]); }
    return;
  }
  if (st === 'eclipse') {
    const need = o.face === 'sun' ? 'strike' : 'bolt';
    if (by !== need && by !== 'power') { clang('ecl' + o.face, o.face === 'sun' ? `${o.def.name} blazes with light. Only the shadow spirit's strike hurts it now.` : `${o.def.name} is wrapped in shadow. Only the light spirit's bolt hurts it now.`); return; }
  }
  if (o.armored) { clang('clangSaid', st === 'slam' ? `Nothing gets through ${o.def.name}'s hide. Dodge its shockwave, then strike with the shadow spirit while it catches its breath.` : `Nothing gets through ${o.def.name}'s armor. Bounce one of its shots back with the light spirit's shield.`); return; }
  if ((st === 'slam' || st === 'roost') && by === 'bolt') { clang('boltSaid', `Bolts glance off ${o.def.name}. Strike it with the shadow spirit.`); return; }
  const before = bossPhase(o);
  o.hp -= dmg; o.flash = 0.15; beep(200, 0.08, 'square', 0.06); burst(o.px, o.py, '#ffffff', 6);
  if (o.hp <= 0) {
    o.gone = true; burst(o.px, o.py, o.def.color, 40); burst(o.px, o.py, o.def.accent, 30); chime([523, 659, 784, 1047, 1319, 1568]);
    scene.shots = []; scene.rings = [];
    if (scene.run) { scene.run.kills++; scene.run.score += o.def.points || 0; }
    const rw = o.def.reward, kd = keepDef(rw);
    if (kd && !(rw in save.keeps)) scene.objs.push(makeObj({ type: 'keepsake', id: rw, x: o.tx, y: o.ty }));
    else scene.objs.push(makeObj({ type: 'food', id: itemById(rw) ? rw : 'starfruit', x: o.tx, y: o.ty }));
    const last = scene.objs[scene.objs.length - 1]; last.px = o.px; last.py = o.py;
    const rare = (o.def.drops && o.def.drops.length ? null : D.items.animals.filter(a => a.rare)); if (rare === null) dropAnimal({ px: o.px + 14, py: o.py }, o.def.drops); else if (rare.length) spawnDrop(pick(rare).id, o.px + 14, o.py);
    toast(`${o.def.name} is defeated! +${o.def.points || 0}. The golden arch is open.`, 4500); updateHud();
  } else if (bossPhase(o) !== before) { o.daze = 0; o.armored = st !== 'eclipse'; o.cool = 0.6; burst(o.px, o.py, o.def.accent, 16); toast(`${o.def.name} grows angrier${st === 'armor' ? ', and its armor closes again' : ''}.`, 2600); } // one third of its health per opening, at most
}
// Shockwave rings from a slamming boss. The shield does not stop them; a dash goes through.
function updateRings(dt) {
  const p = scene.player;
  for (const r of scene.rings) {
    r.r += r.v * dt; const d = Math.hypot(p.x - r.x, p.y - 7 - r.y);
    if (!r.hit && Math.abs(d - r.r) < 7 && scene.invuln <= 0) { r.hit = true; if (!scene.ringSaid) { scene.ringSaid = true; toast('The shockwave goes right through the shield. Dash through it as the shadow spirit, or back away.', 4600); } if (hurt({ x: r.x, y: r.y })) return true; }
  }
  scene.rings = scene.rings.filter(r => r.r < r.max); return false;
}
// A boss for the shadow spirit: it slams the ground, then is winded and open to a strike.
function slamBoss(o, dt, ph, rate, dx, dy, d, pd) {
  const B = o.def, R = B.ringRadius || 95;
  if (o.tele > 0) {
    o.tele -= dt;
    if (o.tele <= 0) {
      scene.rings.push({ x: o.px, y: o.py, r: 16, max: R, v: B.ringSpeed || 105 }); beep(90, 0.3, 'sawtooth', 0.07); burst(o.px, o.py + 8, B.accent, 18);
      o.slams = (o.slams || 0) + 1;
      if (o.slams >= (ph.shots || 1)) { o.slams = 0; o.armored = false; o.daze = B.dazeTime; } else o.tele = 0.75;
    }
    return false;
  }
  o.cool -= dt * rate;
  if (o.cool <= 0 && pd < R * 0.85) { o.cool = ph.every; o.next = 'slam'; o.tele = 0.8; return false; }
  if (d > 26) moveEnemy(o, dx / d * B.speed * rate * dt, dy / d * B.speed * rate * dt);
  if (pd < 20 && scene.invuln <= 0) return hurt({ x: o.px, y: o.py });
  return false;
}
// A flying boss for side-on levels: the light spirit's bolts knock it down, the shadow spirit strikes it on the ground.
function roostBoss(o, dt, ph, rate, pd) {
  const B = o.def, p = scene.player, SD = D.balance.side, open = (x, y) => !sideSolidAt(x, y);
  if (o.state === 'fall') {
    o.vy = Math.min(SD.maxFall, (o.vy || 0) + SD.gravity * dt); const ny = o.py + o.vy * dt;
    if (!open(o.px, ny + 13) || ny > scene.h * TILE - 20) { o.state = 'down'; o.armored = false; o.daze = B.dazeTime * (buddyAlign() === 'light' ? 1.25 : 1); burst(o.px, o.py + 10, '#b9b9c8', 14); beep(110, 0.2, 'square', 0.06); if (!scene.downSaid) { scene.downSaid = true; toast(`${B.name} is down! Strike it with the shadow spirit.`, 3600); } }
    else o.py = ny;
    return false;
  }
  if (o.state === 'down') o.state = 'rise';
  if (o.state === 'rise') { o.py -= 80 * dt; if (o.py <= o.hy0) { o.py = o.hy0; o.state = 'fly'; o.cool = 1; } return false; }
  if (pd < 22 && scene.invuln <= 0 && scene.shieldT <= 0) return hurt({ x: o.px, y: o.py });
  if (o.state === 'swoop') {
    o.sw += dt; const k = o.sw / 0.75;
    let nx, ny;
    if (k < 1) { nx = o.sx + (o.gx - o.sx) * k; ny = o.sy + (o.gy - o.sy) * k; }
    else { nx = o.gx + Math.sign(o.gx - o.sx || 1) * 45 * (k - 1); ny = o.gy + (o.hy0 - o.gy) * (k - 1); }
    if (open(nx, ny)) { o.px = nx; o.py = ny; }
    if (k >= 2) { o.state = 'fly'; o.py = o.hy0; }
    return false;
  }
  if (o.tele > 0) {
    o.tele -= dt;
    if (o.tele <= 0) {
      if (o.next === 'charge') { o.state = 'swoop'; o.sw = 0; o.sx = o.px; o.sy = o.py; o.gx = p.x; o.gy = p.y - 12; beep(160, 0.3, 'sawtooth', 0.06); }
      else { const base = Math.atan2(p.y - 8 - o.py, p.x - o.px), n = ph.shots || 1; for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.32; scene.shots.push({ x: o.px, y: o.py + 6, vx: Math.cos(a) * B.shotSpeed, vy: Math.sin(a) * B.shotSpeed, life: 5, color: B.accent, src: o }); } beep(300, 0.1, 'sawtooth', 0.05); }
    }
    return false;
  }
  const ddx = p.x - o.px; if (Math.abs(ddx) > 30) { const nx = o.px + Math.sign(ddx) * B.speed * rate * dt; if (open(nx + Math.sign(ddx) * 16, o.py)) o.px = nx; }
  o.py = o.hy0 + Math.sin(time * 2.2) * 4;
  o.cool -= dt * rate;
  if (o.cool <= 0) { o.cool = ph.every; o.n++; o.next = ph.charge && o.n % 2 === 0 ? 'charge' : 'shoot'; o.tele = 0.65; }
  return false;
}
function updateBoss(o, dt) {
  const B = o.def, p = scene.player, ph = B.phases[bossPhase(o)], rate = o.slowT > 0 ? 0.55 : 1;
  for (const k of ['flash', 'slowT', 'distract']) if (o[k] > 0) o[k] -= dt;
  if (updateRings(dt)) return true;
  if (B.style === 'eclipse' && o.woke) { o.flipT -= dt; if (o.flipT <= 0) { o.flipT = B.flipEvery || 6; o.face = o.face === 'sun' ? 'moon' : 'sun'; burst(o.px, o.py, o.face === 'sun' ? '#ffd95a' : '#9a5cff', 26); chime(o.face === 'sun' ? [523, 784] : [392, 262]); } }
  if (o.daze > 0) { o.daze -= dt; if (o.daze <= 0) { o.armored = B.style !== 'eclipse'; o.cool = 1; beep(300, 0.2, 'triangle', 0.05); } return false; }
  const onPlayer = !(o.distract > 0), tx = onPlayer ? p.x : scene.bx, ty = onPlayer ? p.y - 7 : scene.by - 7;
  const dx = tx - o.px, dy = ty - o.py, d = Math.hypot(dx, dy) || 1, pd = Math.hypot(p.x - o.px, p.y - 7 - o.py);
  if (pd > 210) return false; // waits until you come close
  if (!o.woke) { o.woke = true; toast(`${B.name} wakes.`, 2200); beep(140, 0.4, 'sawtooth', 0.06); }
  if (B.style === 'slam') return slamBoss(o, dt, ph, rate, dx, dy, d, pd);
  if (B.style === 'roost') return roostBoss(o, dt, ph, rate, pd);
  if (o.charging) {
    o.chT -= dt; const v = B.chargeSpeed * rate * dt, moved = moveEnemy(o, o.cvx * v, o.cvy * v);
    if (pd < 24) {
      if (scene.shieldT > 0) { o.charging = false; o.rest = 1.4; burst(p.x, p.y - 10, curChar().glow, 12); beep(700, 0.15, 'sine', 0.06); }
      else if (scene.invuln <= 0) { o.charging = false; o.rest = 0.8; return hurt({ x: o.px, y: o.py }); }
    }
    if (!moved || o.chT <= 0) { o.charging = false; o.rest = 0.9; }
    return false;
  }
  if (o.tele > 0) {
    o.tele -= dt;
    if (o.tele <= 0) {
      if (o.next === 'charge') { o.charging = true; o.chT = 1.0; o.cvx = dx / d; o.cvy = dy / d; beep(160, 0.3, 'sawtooth', 0.06); }
      else {
        const base = Math.atan2(dy, dx), n = ph.shots || 1;
        for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.38; scene.shots.push({ x: o.px, y: o.py, vx: Math.cos(a) * B.shotSpeed, vy: Math.sin(a) * B.shotSpeed, life: 5, color: B.accent, src: o }); }
        beep(300, 0.1, 'sawtooth', 0.05);
      }
    }
    return false;
  }
  if (o.rest > 0) { o.rest -= dt; return false; }
  o.cool -= dt * rate;
  if (o.cool <= 0) { o.cool = ph.every; o.n++; o.next = ph.charge && o.n % 3 === 0 ? 'charge' : 'shoot'; o.tele = 0.65; return false; }
  if (d > 70) moveEnemy(o, dx / d * B.speed * rate * dt, dy / d * B.speed * rate * dt);
  if (pd < 20 && scene.invuln <= 0 && scene.shieldT <= 0) return hurt({ x: o.px, y: o.py });
  return false;
}

// ---------- creature health, power items ----------
// If the creature leaves while it is carrying you over water, vines or a chasm, you are set back on the last solid ground.
function unstick() { const p = scene.player; if (hitAt(p.x, p.y, true) && scene.safe) { p.x = scene.safe.x; p.y = scene.safe.y; scene.vx = scene.vy = 0; } }
function hurtBuddy(n = 1) {
  if (!scene.buddy || scene.buddyInv > 0) return;
  scene.buddyHp -= n; scene.buddyInv = D.balance.companion.hurtInvuln || 1.5;
  burst(scene.bx, scene.by - 8, '#ff9db0', 8); beep(160, 0.15, 'triangle', 0.05);
  spillCoins(scene.bx, scene.by - 10, D.balance.money.buddyHitLossMin, D.balance.money.buddyHitLossMax);
  if (scene.buddyHp <= 0) {
    const c = scene.buddy; if (scene.run) scene.run.out.push(c.id);
    scene.buddy = null; scene.buddyHp = 0; unstick(); chime([392, 330, 262]);
    toast(`${c.name} is worn out and heads home to the garden to rest. You go on without it.`, 5200);
  } else if (scene.buddyHp === 1) toast(`${scene.buddy.name} is nearly worn out.`, 2200);
  updateHud();
}
function usePower(n) {
  const pd = powerDef(scene.power.id); scene.power.uses -= n;
  if (scene.power.uses <= 0) { scene.power = null; toast(`The ${pd.name} is used up. Your own attack is back.`, 2800); }
  updateHud();
}
// A power item replaces the action attack of whichever spirit you are playing.
function powerAttack() {
  const pd = powerDef(scene.power.id), a = pd.attack, p = scene.player;
  scene.cdA = a.cooldown;
  if (a.kind === 'chain') {
    const hit = [], pts = [p.x, p.y - 9]; let fx = p.x, fy = p.y - 9, reach = a.range;
    for (let i = 0; i < (a.count || 1); i++) {
      let best = null, bd = reach;
      for (const o of scene.objs) { if (o.gone || hit.includes(o) || (o.type !== 'enemy' && o.type !== 'boss')) continue; const d = Math.hypot(o.px - fx, o.py - fy); if (d < bd) { bd = d; best = o; } }
      if (!best) break;
      hit.push(best); pts.push(best.px, best.py); fx = best.px; fy = best.py; reach = a.range * 0.8;
    }
    if (!hit.length) { scene.cdA = 0.2; beep(140, 0.06); return; } // nothing in reach: no use is spent
    scene.arcs.push({ pts, life: 0.22, color: pd.color }); beep(1500, 0.09, 'sawtooth', 0.05);
    for (const o of hit) { if (o.type === 'boss') hitBoss(o, a.damage, p.x, p.y - 9, 'power'); else damageEnemy(o, a.damage, p.x, p.y - 9); }
  } else {
    const n = a.count || 1, base = Math.atan2(p.fy, p.fx);
    for (let i = 0; i < n; i++) {
      const ang = base + (i - (n - 1) / 2) * 0.26, c = Math.cos(ang), sn = Math.sin(ang);
      scene.shots.push({ x: p.x + c * 8, y: p.y - 9 + sn * 8, vx: c * a.speed, vy: sn * a.speed, life: a.range / a.speed, color: pd.color, mine: true, bolt: true, power: true, dmg: a.damage, freeze: a.freeze || 0 });
    }
    beep(a.kind === 'freeze' ? 1500 : 700, 0.08, 'triangle', 0.05);
  }
  usePower(1);
}
// The extra move a power item adds, on its own button.
function doEffect() {
  if (!scene.power || scene.cdE > 0) return;
  const pd = powerDef(scene.power.id), e = pd.effect, p = scene.player, cy = p.y - 7;
  scene.cdE = e.cooldown; scene.powT = 0.5; scene.powCol = pd.color; scene.powR = e.radius;
  burst(p.x, cy, pd.color, 18); beep(e.kind === 'ring' ? 200 : 900, 0.3, 'triangle', 0.06);
  for (const o of scene.objs) {
    if (o.gone) continue;
    const dx = o.px - p.x, dy = o.py - cy, d = Math.hypot(dx, dy) || 1;
    if (o.type === 'enemy' && d < e.radius) {
      if (e.kind === 'ring') damageEnemy(o, e.damage, p.x, cy);
      else if (e.kind === 'freezeAll') { o.stun = Math.max(o.stun || 0, e.time); o.wind = 0; burst(o.px, o.py, pd.color, 6); }
      else if (e.kind === 'gust') { for (let i = 0; i < 8; i++) moveEnemy(o, dx / d * e.push / 8, dy / d * e.push / 8); o.stun = Math.max(o.stun || 0, 0.6); o.wind = 0; }
    } else if (o.type === 'boss' && d < e.radius + 16) { if (e.kind === 'ring') hitBoss(o, e.damage, p.x, cy, 'power'); else o.slowT = e.time || 2; }
  }
  if (e.kind === 'gust') { scene.invuln = Math.max(scene.invuln, e.time); scene.shots = scene.shots.filter(q => q.mine || Math.hypot(q.x - p.x, q.y - cy) > e.radius); }
  usePower(e.cost || 1);
}

// Action button with nothing to interact with: the shadow spirit strikes, the light spirit shields.
function doPrimary() {
  const C = D.balance.combat, p = scene.player;
  if (scene.cdA > 0) return;
  if (scene.power) { powerAttack(); return; }
  if (scene.map.town) townAct('time', townKit());
  if (curChar().side === 'dark') {
    const w = held(), y0 = p.y - 7, R = Math.max(w.range, C.strikeRange) * 0.75; // a weapon never reaches less than bare claws
    scene.cdA = w.cooldown; scene.slashT = 0.18; beep(w.stun ? 95 : 180, w.stun ? 0.16 : 0.08, 'sawtooth', 0.05);
    const cx = p.x + p.fx * 12, cy = y0 + p.fy * 12;
    const spots = w.shape === 'thrust' ? [12, 12 + (w.range - 20) / 2, w.range - 8].map(k => [p.x + p.fx * k, y0 + p.fy * k, C.strikeRange * 0.6]).concat([[cx, cy, C.strikeRange * 0.75]]) : [[cx, cy, R]];
    const inReach = (o, more = 0) => spots.some(([x, y, q]) => Math.hypot(o.px - x, o.py - y) < q + more);
    for (const o of scene.objs) {
      if (o.gone) continue;
      if (o.type === 'enemy' && inReach(o)) { if (damageEnemy(o, w.damage, p.x, y0, 'strike') && w.stun && !o.gone) { o.stun = Math.max(o.stun || 0, w.stun); o.wind = 0; } }
      else if (o.type === 'boss' && inReach(o, 12)) hitBoss(o, w.damage, p.x, y0);
    }
    if (w.cuts) for (const q of scene.shots) if (!q.mine && Math.hypot(q.x - cx, q.y - cy) < R + 6) { q.life = 0; burst(q.x, q.y, w.color, 5); beep(1200, 0.04, 'triangle', 0.04); }
    for (const o of scene.objs) if (o.type === 'gong' && inReach(o, 10)) { o.rung = o.time > 0 ? o.time : 1e9; o.shake = 0.5; chime([196, 147, 196]); burst(o.px, o.py, '#d9a23c', 10); if (!scene.gongSaid) { scene.gongSaid = true; toast(o.time > 0 ? `The gong opens a gate, but only for ${o.time} seconds. Hurry!` : 'The gong rings, and a gate opens.', 3200); } }
    if (scene.map.town) { const at0 = scene; townAct('strike', townKit(), inReach); if (scene !== at0) return; }
    if (scene.side) { // a strike breaks cracked blocks: ahead, above, or under your feet when you hold down
      const bx = Math.floor(cx / TILE), by = Math.floor(cy / TILE);
      for (let ty = by - 1; ty <= by + 1; ty++) for (let tx = bx - 1; tx <= bx + 1; tx++) if (tileAt(tx, ty) === 'x' && Math.hypot((tx + 0.5) * TILE - cx, (ty + 0.5) * TILE - cy) < 21) {
        scene.tiles[ty][tx] = '.'; burst((tx + 0.5) * TILE, (ty + 0.5) * TILE, getStyle().palette.block, 14); beep(110, 0.15, 'square', 0.06);
      }
    }
  } else {
    // the light spirit fires a bolt: long reach, light damage
    const w = held(), n = w.shape === 'fan' ? w.count || 3 : 1, base = Math.atan2(p.fy, p.fx);
    scene.cdA = w.cooldown; beep(1100, 0.07, 'triangle', 0.05);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.3, c = Math.cos(a), sn = Math.sin(a), life = w.range / w.speed;
      scene.shots.push({ x: p.x + c * 8, y: p.y - 9 + sn * 8, vx: c * w.speed, vy: sn * w.speed, life: w.shape === 'disc' ? life * 2.4 : life, turn: w.shape === 'disc' ? life : 0, color: w.id === 'spark' ? curChar().glow : w.color, mine: true, bolt: true, dmg: w.damage, pierce: w.shape === 'disc' ? 9 : w.pierce || 0, look: w.look });
    }
  }
}
// Skill button: the shadow spirit dashes (through enemies, over a one-tile gap); the light spirit's glow wakes lamps.
function doSkill() {
  const C = D.balance.combat, p = scene.player;
  if (scene.cdC > 0) return;
  if (curChar().side === 'dark') {
    if (scene.side) { sideDash(); return; }
    let best = 0;
    for (let d = C.dashDistance; d >= 16 && !best; d -= 4) {
      if (hitAt(p.x + p.fx * d, p.y + p.fy * d, true)) continue;
      let ok = true;
      for (let k = 6; k < d && ok; k += 6) if (hitAt(p.x + p.fx * k, p.y + p.fy * k, true, true)) ok = false;
      if (ok) best = d;
    }
    if (!best) { beep(120, 0.08); return; }
    for (let k = 0; k < best; k += 8) scene.parts.push({ x: p.x + p.fx * k, y: p.y - 10 + p.fy * k, vx: 0, vy: 0, life: 0.35, color: curChar().glow, kind: 'spark', float: true });
    p.x += p.fx * best; p.y += p.fy * best; scene.invuln = Math.max(scene.invuln, 0.35); scene.cdC = C.dashCooldown; beep(660, 0.1, 'sawtooth', 0.05);
  } else {
    // one move: a shield that blocks and bounces shots, and a glow that wakes lamps
    scene.shieldT = C.shieldTime * (buddyAlign() === 'light' ? C.lightShieldBonus : 1);
    scene.glowT = 0.45; scene.cdC = scene.shieldT + C.shieldCooldown; beep(1200, 0.25, 'sine', 0.05);
    for (const o of scene.objs) if (o.type === 'lamp' && !o.lit && Math.hypot(o.px - p.x, o.py - (p.y - 7)) < C.glowRadius) {
      lightLamp(o);
    }
    if (scene.map.town) townAct('glow', townKit());
  }
}

// The companion's element: clears the obstacle it matches and has a small effect on enemies close by.
function doPower() {
  const el = buddyElement(), E = D.balance.elements, p = scene.player, wk = balancedBuddy() ? (D.balance.companion.balancedPower ?? 0.6) : 1;
  if (!el && balancedBuddy()) { elementPanel(0); return; }
  if (!el) { if (!scene.powHint) { scene.powHint = true; toast(scene.buddy ? `${scene.buddy.name} has no element. Runners, swimmers, climbers and flyers do.` : 'Element powers come from an evolved creature at your side.', 2600); } return; }
  if (scene.cdD > 0) return;
  scene.cdD = E.cooldown; scene.powT = 0.5; scene.powCol = el.color; scene.powR = E.radius; beep(el.clears === 'boulder' ? 90 : 500, 0.25, el.clears === 'fog' ? 'sine' : 'triangle', 0.06);
  burst(scene.bx, scene.by - 12, el.color, 14);
  const near = o => Math.hypot(o.px - p.x, o.py - (p.y - 7)) < E.radius + (o.type === 'boss' ? 16 : 0);
  let cleared = 0, wrong = null;
  for (const o of scene.objs) {
    if (o.gone || !near(o)) continue;
    if (o.type === el.clears) { o.gone = true; cleared++; burst(o.px, o.py, el.color, 16); if (scene.run) scene.run.score += E.clearPoints; }
    else if (OBSTACLES.includes(o.type)) wrong = o.type;
    else if (o.type === 'boss') { o.slowT = E.waterSlowTime * wk; burst(o.px, o.py, el.color, 14); if (!scene.bossElSaid) { scene.bossElSaid = true; toast(`${scene.buddy.name}'s ${el.name.toLowerCase()} slows ${o.def.name} down.`, 2400); } if (el.clears === 'bramble' && !o.armored) hitBoss(o, E.fireDamage * wk, p.x, p.y - 7, 'power'); }
    else if (o.type === 'enemy') {
      const dx = o.px - p.x, dy = o.py - (p.y - 7), d = Math.hypot(dx, dy) || 1;
      if (el.clears === 'fog' && o.def.act === 'fog') { o.revealT = 6; o.hidden = false; }
      burst(o.px, o.py, el.color, 6); o.chase = true;
      if (el.clears === 'fire') o.slowT = E.waterSlowTime * wk;                            // water soaks and slows
      else if (el.clears === 'bramble') damageEnemy(o, E.fireDamage * wk, p.x, p.y - 7);     // fire burns
      else if (el.clears === 'boulder') { o.stun = Math.max(o.stun || 0, E.earthHold * wk); o.wind = 0; } // earth holds in place
      else if (el.clears === 'fog') for (let i = 0; i < 8; i++) moveEnemy(o, dx / d * E.windPush * wk / 8, dy / d * E.windPush * wk / 8); // wind pushes back
    }
  }
  if (cleared) { chime([523, 784, 1047]); toast(`${scene.buddy.name}'s ${el.name.toLowerCase()} clears the way.${scene.run ? ' +' + E.clearPoints * cleared : ''}`, 1800); updateHud(); }
  else if (wrong) { const need = Object.values(D.creatures.elements).find(x => x.clears === wrong); toast(`${el.name} does nothing to this. It needs ${need ? need.name.toLowerCase() : 'another element'}.`, 2200); }
}

function updateWorld(dt) {
  save.clock = (save.clock || 0) + dt; // play time: trees grow by it
  const p = scene.player, lvl = scene.kind === 'level';
  if (input.bPressed) switchChar();
  scene.blockHit = false;
  const CO = D.balance.companion, C = D.balance.combat;
  if (scene.webT > 0) scene.webT -= dt;
  const sp = 74 * boostK('speed') * (curChar().speed || 1) * (buddyIs('run') ? CO.runSpeed : 1) * (scene.webT > 0 ? scene.webK || 0.45 : 1);
  if (scene.map.world) { worldTick(); worldNear(); }
  if (scene.game) gameTick(dt);
  if (scene.map.town && updateTown(dt, townKit())) return;
  if (scene.tune) { const T = scene.tune; if (T.play && (T.t -= dt) <= 0) { if (T.i >= T.seq.length) { T.play = false; T.i = 0; } else { const o = T.all.find(q => q.n === T.seq[T.i]); if (o) ringStone(o); T.i++; T.t = 0.55; } } if (Math.hypot(T.all[0].px - scene.player.x, T.all[0].py - scene.player.y) > 200) scene.tune = null; }
  p.moving = !!(input.x || input.y);
  if (input.x) p.dirX = Math.sign(input.x);
  if (p.moving) { const l = Math.hypot(input.x, input.y); p.fx = input.x / l; p.fy = input.y / l; if (scene.up) p.fy = -p.fy; }
  const wz = lvl && !scene.side ? weatherNow(true) : null, WB = D.balance.weather;
  if (scene.side) { if (updateSide(dt, sp)) return; } else if (scene.hop) { // over a ledge, two tiles south
    const h = scene.hop; h.t += dt / 0.34; const k = Math.min(1, h.t); p.y = h.y0 + (h.y1 - h.y0) * k; if (k >= 1) { scene.hop = null; beep(150, 0.07, 'triangle', 0.05); burst(p.x, p.y, '#c9b08a', 6); }
  } else {
  let mx = input.x * sp, my = input.y * sp;
  if (wz === 'snow') {
    // on snow you keep your speed: quick to get going, slow to stop or turn once you are moving fast
    const cur = Math.hypot(scene.vx, scene.vy), fast = cur > sp * WB.snowSlideAbove, speedingUp = Math.hypot(mx, my) > cur && scene.vx * mx + scene.vy * my > 0;
    const k = Math.min(1, dt * (fast ? WB.snowGrip * (speedingUp ? 3 : 1) : 14));
    scene.vx += (mx - scene.vx) * k; scene.vy += (my - scene.vy) * k; mx = scene.vx; my = scene.vy;
    if (fast && !p.moving && Math.random() < 0.4) scene.parts.push({ x: p.x, y: p.y, vx: 0, vy: -6, life: 0.4, color: '#ffffff', kind: 'spark', float: true });
  }
  if (wz === 'sand') {
    const G = scene.gust; G.t -= dt;
    if (G.t <= 0) { if (G.on) { G.on = false; G.t = WB.gustEvery; } else { G.on = true; G.t = WB.gustTime; G.dir = Math.random() < 0.5 ? -1 : 1; beep(90, 0.5, 'sawtooth', 0.03); } }
    if (G.on) mx += G.dir * WB.gustPush;
  }
  if (input.y > 0.35 && tileAt(Math.floor(p.x / TILE), Math.floor((p.y + 2) / TILE)) === '_') { const y1 = (Math.floor((p.y + 2) / TILE) + 1.75) * TILE; if (!hitAt(p.x, y1, true)) { scene.hop = { t: 0, y0: p.y, y1 }; scene.vx = scene.vy = 0; beep(440, 0.08, 'triangle', 0.05); tipOnce('ledge', 'You hop down the ledge. There is no hopping back up, so take the road around.'); } }
  const ox = p.x, oy = p.y;
  step(p, mx * dt, 0, dt); step(p, 0, my * dt, dt);
  if (wz === 'snow') { if (p.x === ox) scene.vx = 0; if (p.y === oy) scene.vy = 0; }
  if (lvl) { const b = scene.buddy; scene.buddy = null; if (!hitAt(p.x, p.y, true)) scene.safe = { x: p.x, y: p.y }; scene.buddy = b; }
  }
  if (!scene.blockHit) scene.pushT = 0;
  for (const k of ['invuln', 'cdA', 'cdC', 'cdD', 'cdE', 'buddyInv', 'flashT', 'powT', 'shieldT', 'slashT', 'glowT']) if (scene[k] > 0) scene[k] -= dt * (k[0] === 'c' ? boostK('recover') : 1);
  for (const id in boosts) if ((boosts[id].t -= dt) <= 0) { delete boosts[id]; beep(330, 0.08, 'triangle', 0.03); }
  if (input.slot && lvl) { const id = gear().slots[input.slot - 1]; if (id) useBoost(id); }
  if (scene.run) {
    // time as each spirit decides the next stage; a companion of the same side makes its seconds count for more
    const side = curChar().side, bonus = buddyAlign() === side ? D.balance.path.companionBonus : 1;
    if (side === 'light') scene.run.lightT += dt * bonus; else if (side === 'dark') scene.run.darkT += dt * bonus;
  }
  if (scene.run) { scene.run.time += dt; scene.hudT -= dt; if (scene.hudT <= 0) { scene.hudT = 0.25; updateHud(); } }

  const ptx = Math.floor(p.x / TILE), pty = Math.floor((p.y - 4) / TILE), magnet = boosted('magnet'), p0map = scene.map;
  scene.inGrass = !scene.side && tileAt(ptx, pty) === '"'; scene.enemyNear = scene.objs.some(e => e.type === 'enemy' && !e.gone && e.chase && Math.hypot(e.px - p.x, e.py - p.y) < 150);
  for (const o of scene.objs) {
    if (o.gone) continue;
    if (o.type === 'myth') { mythTick(o, dt); if (!scene || scene.map !== p0map) return; }
    else if (o.type === 'chime') { if (o.lit > 0) o.lit -= dt * 2.2; }
    else if (o.type === 'block') { const gx = (o.tx + 0.5) * TILE, gy = (o.ty + 0.5) * TILE, k = Math.min(1, dt * 16); o.px += (gx - o.px) * k; o.py += (gy - o.py) * k; }
    else if (o.type === 'plate') {
      const was = o.pressed;
      const down = (ptx === o.tx && pty === o.ty) || scene.objs.some(b => b.type === 'block' && b.tx === o.tx && b.ty === o.ty);
      // a timed plate keeps its gate open for a few seconds after you step off
      if (down) o.hold = (o.timer || 0) * (scene.buddy ? CO.timerBonus : 1); else if (o.hold > 0) o.hold -= dt;
      o.pressed = down || o.hold > 0;
      if (o.pressed && !was) { beep(330, 0.08); if (o.timer && !o.said) { o.said = true; toast('A gate opens somewhere ahead, but not for long. Run!'); } }
    }
    else if (o.type === 'food' || o.type === 'animal') {
      if (covered(o)) continue;
      if (o.drop) { // an animal a bad guy left behind: it lands, then trots to you when you come near
        if (o.pop > 0) o.pop -= dt;
        const dd = Math.hypot(p.x - o.px, p.y - 6 - o.py) || 1;
        if (scene.side && !o.home) { if (!sideSolidAt(o.px, o.py + 11)) { o.py += 150 * dt; if (o.py > scene.h * TILE - 14) o.home = true; } }
        else if (!scene.side && o.home == null) o.home = !!hitAt(o.px, o.py + 5, false);
        if (o.home || dd < 44) { const v = (o.home ? 90 : 60) * dt; o.px += (p.x - o.px) / dd * v; o.py += (p.y - 6 - o.py) / dd * v; }
      }
      o.dx = o.type === 'animal' && !o.drop ? Math.sin(time * 1.3 + o.px) * 5 : 0;
      if (Math.hypot(o.px + o.dx - p.x, o.py - (p.y - 6)) < 13) {
        const it = itemById(o.id); o.gone = true; scene.found++;
        const lucky = Math.random() < (buddyIs('balanced') ? CO.balancedDouble : 0);
        if (it) {
          save.bag[o.id] = (save.bag[o.id] || 0) + (lucky ? 2 : 1);
          const pts = it.points || D.balance.score.find; if (scene.run) { scene.run.finds++; scene.run.score += pts; }
          toast(lucky ? `${scene.buddy.name} sniffed out a second one! Found: ${it.name} ×2` : `Found: ${it.name}${scene.run ? ' +' + pts : ''}`, lucky ? 2400 : 1500);
          burst(o.px, o.py, it.color, 8); chime([784, 1047]); persist(); updateHud();
        }
      }
    }
    else if (o.type === 'boss') { if (updateBoss(o, dt)) return; }
    else if (o.type === 'keepsake') {
      if (!covered(o) && Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 14) {
        const kd = keepDef(o.id); o.gone = true; scene.found++; save.keeps[o.id] = null;
        if (scene.run) scene.run.score += D.balance.score.keepsake;
        burst(o.px, o.py, kd.color, 18); chime([659, 784, 988, 1319]); persist(); updateHud();
        toast(`Keepsake found: ${kd.name}! Place it in your garden from the Bag.${scene.run ? ' +' + D.balance.score.keepsake : ''}`, 4200);
      }
    }
    else if (o.type === 'heal' || o.type === 'treat' || o.type === 'crystal') {
      if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 13) {
        const HB = D.balance.hearts;
        if (o.type === 'heal') {
          if (scene.hearts < scene.maxHearts) { o.gone = true; scene.hearts = Math.min(scene.maxHearts, scene.hearts + HB.heal); burst(o.px, o.py, '#ff5470', 10, 'heart'); chime([659, 880]); updateHud(); }
          else if (!scene.fullSaid) { scene.fullSaid = true; toast('Your hearts are full. The heart stays here for when you need it.', 2600); }
        } else if (o.type === 'treat') {
          if (scene.buddy && scene.buddyHp < scene.buddyMax) { o.gone = true; scene.buddyHp = Math.min(scene.buddyMax, scene.buddyHp + HB.treat); burst(scene.bx, scene.by - 10, '#7fe08a', 10, 'heart'); chime([587, 784]); toast(`${scene.buddy.name} eats the healing leaf and feels better.`, 2200); updateHud(); }
          else if (!scene.treatSaid) { scene.treatSaid = true; toast(scene.buddy ? `${scene.buddy.name} is at full health. The healing leaf stays here.` : 'A healing leaf. It heals a creature at your side.', 2600); }
        } else {
          o.gone = true; save.crystals[scene.id + ':' + o.tx + ',' + o.ty] = true; save.hearts = (save.hearts || 0) + 1; scene.maxHearts++; scene.hps = scene.hps.map(() => scene.maxHearts);
          burst(o.px, o.py, '#ff7ad1', 24, 'heart'); chime([523, 659, 784, 1047, 1319]); persist(); updateHud();
          toast(`A heart crystal! Each spirit now has ${scene.maxHearts} hearts, for good.`, 4600);
        }
      }
    }
    else if (o.type === 'material') {
      if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 13) {
        const md = matDef(o.id), ar = (D.items.areas || []).find(a => a.material === o.id); o.gone = true; scene.found++;
        if (md) { save.bag[o.id] = (save.bag[o.id] || 0) + 1; burst(o.px, o.py, md.color, 10); chime([587, 880]); persist();
          toast(`Found: ${md.name}${ar ? ` (${save.bag[o.id]} of ${ar.need} for the ${ar.name}${save.built[ar.id] ? ', already built' : ''})` : ''}`, 2400); }
      }
    }
    else if (o.type === 'boost' || o.type === 'weapon' || o.type === 'shard') {
      if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 14) {
        if (o.type === 'boost') {
          const b = boostDef(o.id); if (!b) { o.gone = true; continue; }
          if (addBoost(o.id)) { o.gone = true; scene.found++; burst(o.px, o.py, b.color, 8); chime([784, 1047]); toast(`Found: ${b.name}`, 1500); persist(); updateHud(); }
          else if (!o.said) { o.said = true; toast(`You cannot carry more ${b.name}. A bigger bag holds more.`, 2400); }
        } else if (o.type === 'shard') { o.gone = true; gear().got[scene.id + ':' + o.tx + ',' + o.ty] = 1; gear().shards++; scene.found++; burst(o.px, o.py, '#d9a2ff', 16); chime([659, 988, 1319]); toast('A Rift Shard! It upgrades weapons, in your Bag.', 2600); persist(); }
        else { const w = weaponDef(o.id); o.gone = true; if (w) { gainWeapon(w); burst(o.px, o.py, w.color, 24); } }
      }
    }
    else if (o.type === 'coin') { if (magnet) { const d = Math.hypot(o.px - p.x, o.py - (p.y - 6)) || 1; if (d < magnet.amount) { o.px += (p.x - o.px) / d * 170 * dt; o.py += (p.y - 6 - o.py) / d * 170 * dt; } } if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 13) { o.gone = true; addCoins(o.value || D.balance.money.coin); beep(1320, 0.06, 'triangle', 0.05); burst(o.px, o.py, '#ffd84a', 5); updateHud(); } }
    else if (o.type === 'power') {
      if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 13) {
        const pd = powerDef(o.id); o.gone = true;
        if (pd) { scene.power = { id: pd.id, uses: pd.uses }; chime([523, 784, 1175]); burst(o.px, o.py, pd.color, 16); updateHud();
          toast(`${pd.name}! Your attack becomes ${pd.attack.name} for ${pd.uses} uses. ${input.touch ? 'The purple button' : 'The R key'} does ${pd.effect.name} (costs ${pd.effect.cost}).`, 5600); }
      }
    }
    else if (o.type === 'web') { o.life -= dt; if (o.life <= 0) o.gone = true; else if (Math.hypot(o.px - p.x, o.py - (p.y - 3)) < 12) { if (o.hurts) { if (canBite() && hurt({ x: o.px, y: o.py })) return; } else { scene.webT = 0.25; scene.webK = o.slow; } if (!o.look && !scene.webSaid) { scene.webSaid = true; toast('A sticky web! You move slowly until you are out of it.', 2600); } } }
    else if (o.type === 'key') { if (Math.hypot(o.px - p.x, o.py - (p.y - 6)) < 13) { o.gone = true; scene.keys++; toast('You found a key.'); chime([880, 1175]); updateHud(); } }
    else if (o.type === 'enemy') {
      if (scene.shieldT > 0) {
        const dx = o.px - p.x, dy = o.py - (p.y - 7), d = Math.hypot(dx, dy) || 1;
        if (d < 27) { moveEnemy(o, dx / d * 90 * dt, dy / d * 90 * dt); o.stun = C.shieldStun; }
      }
      if (updateEnemy(o, dt)) return;
    }
  }
  for (const o of scene.objs) if (o.type === 'gong') { if (o.shake > 0) o.shake -= dt; if (o.rung > 0 && o.rung < 1e8) { o.rung -= dt; if (o.rung <= 0) beep(200, 0.15, 'triangle', 0.05); } }
  for (const g of scene.objs) {
    if (g.type !== 'gate') continue;
    const was = g.open, held = scene.objs.some(q => (q.type === 'plate' && q.opens === g.id && q.pressed) || (q.type === 'lamp' && q.opens === g.id && q.lit) || (q.type === 'gong' && q.opens === g.id && q.rung > 0)) || (scene.map.town ? gateHours(scene, g, townCalm(scene.map.town), townOf(scene.map.town).f) : false);
    const standing = Math.abs(p.x - g.px) < 18.5 && Math.abs(p.y - 5 - g.py) < 18.5;
    g.open = held || (was && standing);
    if (g.open !== was) { beep(g.open ? 440 : 200, 0.15, 'triangle', 0.06); if (g.open && !g.said) { g.said = true; toast('A gate rumbles open.'); } }
  }
  // shots: walls stop them; the shield bounces them back at whoever fired
  for (const q of scene.shots) {
    if (q.g && !q.mine) q.vy += q.g * dt; // a lobbed seed falls in an arc
    if (q.turn > 0 && (q.turn -= dt) <= 0) { q.back = true; q.seen = []; }
    if (q.back) { const d = Math.hypot(p.x - q.x, p.y - 9 - q.y) || 1, v = Math.hypot(q.vx, q.vy); q.vx = (p.x - q.x) / d * v; q.vy = (p.y - 9 - q.y) / d * v; if (d < 9) { q.life = 0; scene.cdA = Math.min(scene.cdA, 0.1); continue; } } // the disc comes home
    q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
    const tx = Math.floor(q.x / TILE), ty = Math.floor(q.y / TILE);
    if (q.mine && q.bolt && !q.power) { const lamp = scene.objs.find(o => o.type === 'lamp' && !o.lit && Math.hypot(o.px - q.x, o.py - q.y) < 12); if (lamp) { lightLamp(lamp); q.life = 0; } } // a bolt wakes a lamp from far away
    if (q.mine && q.bolt) { const mr = scene.objs.find(o => o.type === 'mirror' && o !== q.lastM && Math.hypot(o.px - q.x, o.py - q.y) < 9); if (mr) { const v = mr.flip === 'down' ? [q.vy, q.vx] : [-q.vy, -q.vx]; q.vx = v[0]; q.vy = v[1]; q.x = mr.px; q.y = mr.py; q.lastM = mr; q.life += 0.5; if (q.turn > 0) q.turn += 0.5; beep(1300, 0.04, 'sine', 0.04); burst(mr.px, mr.py, '#dff6ff', 4); } } // a mirror turns the bolt
    if ('#TvLSx'.includes(tileAt(tx, ty)) || (scene.side ? sideSolidAt(q.x, q.y) : solidObjAt(tx, ty))) q.life = 0;
    if (q.mine) {
      for (const o of scene.objs) {
        if (o.gone || q.life <= 0 || (q.seen && q.seen.includes(o))) continue;
        const had = q.life;
        if (o.type === 'enemy' && Math.hypot(o.px - q.x, o.py - q.y) < 11) {
          q.life = 0;
          if (o.buried || o.hidden) { q.life = 1; continue; }
          if (q.bolt && !q.power && o.def.boltProof) { beep(1400, 0.05, 'square', 0.04); o.chase = true; burst(q.x, q.y, '#ffffff', 4); if (o.def.reflects) { const v = Math.hypot(q.vx, q.vy) * 0.75, dd = Math.hypot(p.x - q.x, p.y - 8 - q.y) || 1; scene.shots.push({ x: q.x, y: q.y, vx: (p.x - q.x) / dd * v, vy: (p.y - 8 - q.y) / dd * v, life: 2.5, color: '#dff6ff', src: o }); if (!scene.mirSaid) { scene.mirSaid = true; scene.proofSaid = true; toast(`The ${o.def.name} bounces your bolt straight back! Use the shadow spirit's strike.`, 3600); } } if (!scene.proofSaid) { scene.proofSaid = true; toast(`Bolts glance off the ${o.def.name}'s shell. The shadow spirit's strike gets through.`, 3200); } }
          else { damageEnemy(o, q.dmg || (q.bolt ? D.balance.combat.boltDamage : 1), q.x - q.vx, q.y - q.vy, q.bolt && !q.power ? 'bolt' : 'power'); if (q.freeze && !o.gone) { o.stun = Math.max(o.stun || 0, q.freeze); o.wind = 0; burst(o.px, o.py, q.color, 6); } }
          if (q.pierce > 0 && !o.def.boltProof) { q.pierce--; (q.seen = q.seen || []).push(o); q.life = had; } // goes on through
        }
        else if (o.type === 'boss' && Math.hypot(o.px - q.x, o.py - q.y) < 20) { q.life = 0; if (q.bolt) hitBoss(o, q.dmg || D.balance.combat.boltDamage, q.x, q.y, q.power ? 'power' : 'bolt'); else crackBoss(o); }
      }
      continue;
    }
    if (scene.buddy && scene.buddyInv <= 0 && q.life > 0 && Math.hypot(q.x - scene.bx, q.y - (scene.by - 7)) < 8) { q.life = 0; hurtBuddy(); continue; }
    const d = Math.hypot(q.x - p.x, q.y - (p.y - 8));
    if (scene.shieldT > 0 && d < 18) {
      const v = Math.hypot(q.vx, q.vy) * 1.5, s = q.src && !q.src.gone ? q.src : null;
      let ax = -q.vx, ay = -q.vy; if (s) { ax = s.px - q.x; ay = s.py - q.y; }
      const al = Math.hypot(ax, ay) || 1; q.vx = ax / al * v; q.vy = ay / al * v; q.mine = true; q.life = 3; q.color = curChar().glow;
      burst(q.x, q.y, curChar().glow, 6); beep(990, 0.07, 'sine', 0.05);
    }
    else if (q.life > 0 && d < 8 && scene.invuln <= 0) { q.life = 0; if (hurt({ x: q.x - q.vx, y: q.y - q.vy })) return; }
  }
  scene.shots = scene.shots.filter(q => q.life > 0);

  if (scene.kind === 'garden') updateCreatures(dt);
  if (scene.buddy) {
    const gx = p.x - (p.dirX || 1) * 15, gy = p.y + 1, k = Math.min(1, dt * 5);
    scene.bx += (gx - scene.bx) * k; scene.by += (gy - scene.by) * k;
    const foes = scene.objs.filter(o => o.type === 'enemy' && !o.gone), al = buddyAlign();
    if (al === 'dark') {       // a dark companion bites whatever comes close
      scene.biteT -= dt;
      if (scene.biteT <= 0) {
        const t = foes.find(o => Math.hypot(o.px - scene.bx, o.py - (scene.by - 7)) < C.biteRange);
        const bs = bossAlive();
        if (t) { scene.biteT = C.biteEvery; burst(t.px, t.py, D.creatures.alignment.darkAccent, 6); damageEnemy(t, 1, scene.bx, scene.by - 7); }
        else if (bs && !bs.armored && Math.hypot(bs.px - scene.bx, bs.py - (scene.by - 7)) < C.biteRange + 14) { scene.biteT = C.biteEvery * 1.5; burst(bs.px, bs.py, D.creatures.alignment.darkAccent, 8); hitBoss(bs, 1, scene.bx, scene.by - 7); }
        else scene.biteT = 0.2;
      }
    } else if (al === 'neutral') { // a neutral companion draws chasers off for a moment
      scene.distT -= dt;
      if (scene.distT <= 0) {
        const t = foes.find(o => o.chase && !o.def.shoots && Math.hypot(o.px - p.x, o.py - p.y) < 90);
        const bs = bossAlive();
        if (!t && bs && bs.woke && !(bs.daze > 0)) { scene.distT = C.distractEvery; bs.distract = C.distractTime; if (!scene.distSaid) { scene.distSaid = true; toast(`${scene.buddy.name} draws its aim away from you!`, 2000); } }
        else if (t) { scene.distT = C.distractEvery; t.distract = C.distractTime; t.wind = 0; if (!scene.distSaid) { scene.distSaid = true; toast(`${scene.buddy.name} draws it away from you!`, 1800); } } else scene.distT = 0.3;
      }
    }
  }

  // the creature can be hurt too: by anything that touches it
  if (scene.buddy && scene.buddyInv <= 0) {
    const bx = scene.bx, by = scene.by - 7;
    if (scene.objs.some(o => !o.gone && ((o.type === 'enemy' && !(o.stun > 0) && !o.def.shoots && !o.def.harmless && !o.buried && !o.cling && !['lure', 'lob', 'geyser'].includes(o.def.act) && Math.hypot(o.px - bx, o.py - by) < 11) || (o.type === 'boss' && o.woke && !(o.daze > 0) && Math.hypot(o.px - bx, o.py - by) < 20)))) hurtBuddy();
  }
  if (wz === 'storm' || scene.strikes.length) {
    if (wz === 'storm') scene.stT -= dt;
    if (scene.stT <= 0) { scene.stT = WB.lightningEvery * (0.7 + Math.random() * 0.6) * (scene.map.world ? WD().rules.worldStormSlow || 1.8 : 1); scene.strikes.push({ x: p.x + (Math.random() - 0.5) * 90, y: p.y - 7 + (Math.random() - 0.5) * 70, t: WB.lightningWarn }); }
    for (const st of scene.strikes) {
      st.t -= dt;
      if (st.t <= 0 && !st.done) {
        st.done = true; st.fade = 0.25; scene.flashT = 0.12; beep(70, 0.3, 'sawtooth', 0.07); burst(st.x, st.y, '#fff7b0', 14);
        const R = WB.lightningRadius;
        for (const o of scene.objs) if (!o.gone && o.type === 'enemy' && Math.hypot(o.px - st.x, o.py - st.y) < R) damageEnemy(o, 1, st.x, st.y);
        if (scene.buddy && Math.hypot(scene.bx - st.x, scene.by - 7 - st.y) < R) hurtBuddy();
        if (Math.hypot(p.x - st.x, p.y - 7 - st.y) < R && scene.invuln <= 0 && scene.shieldT <= 0 && hurt({ x: st.x, y: st.y })) return;
      } else if (st.done) st.fade -= dt;
    }
    scene.strikes = scene.strikes.filter(st => !st.done || st.fade > 0);
  }
  for (const a of scene.arcs) a.life -= dt; scene.arcs = scene.arcs.filter(a => a.life > 0);

  const near = nearest();
  scene.near = near;
  if (input.aPressed) {
    if (near) interact(near);
    else if (lvl) doPrimary();
    else if (!save.creatures.length) toast('Walk up to a blue egg, then press A.');
  }
  if (input.cPressed && (lvl || shieldHere())) doSkill();
  updateProf(dt);
  if (input.dPressed && lvl) doPower();
  if (input.ePressed && lvl) doEffect();
}

// ---------- relationships between creatures ----------
const bondKey = (a, b) => [a.id, b.id].sort().join('|');
const bondOf = (a, b) => save.bonds[bondKey(a, b)] || 0;
function sideOf(c) {
  const op = D.balance.bonds.opposeAlign;
  if (c.stage === 'adult') return c.form.split('_')[0];
  return c.align >= op ? 'light' : c.align <= -op ? 'dark' : 'neutral';
}
const opposed = (a, b) => { const x = sideOf(a), y = sideOf(b); return (x === 'light' && y === 'dark') || (x === 'dark' && y === 'light'); };
function bondLabel(v) {
  const B = D.balance.bonds;
  return v >= 70 ? 'Best friends' : v >= B.friendAt ? 'Friends' : v > 5 ? 'Getting along' : v <= -70 ? 'Bitter rivals' : v <= B.rivalAt ? 'Rivals' : v < -5 ? 'Wary of each other' : 'Just met';
}
const friendNear = c => save.creatures.find(o => o !== c && homeOf(o) === homeOf(c) && !(o.cocoon > 0) && bondOf(c, o) >= D.balance.bonds.friendAt && Math.hypot(o.x - c.x, o.y - c.y) < D.balance.bonds.near * 1.6);
const rivalOf = c => save.creatures.find(o => o !== c && !(o.cocoon > 0) && bondOf(c, o) <= D.balance.bonds.rivalAt);

function updateCreatures(dt) {
  const B = D.balance.bonds, all = here();
  // time spent near each other builds a friendship; a light and a dark creature grow apart instead
  scene.bondT -= dt;
  if (scene.bondT <= 0) {
    scene.bondT = B.tick;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.cocoon > 0 || b.cocoon > 0 || Math.hypot(a.x - b.x, a.y - b.y) > B.near) continue;
      if ([[a, b], [b, a]].some(([x, y]) => x._act && x._act.kind === 'brag' && x._act.rival && x._act.to === y)) continue; // showing off to a rival is not time spent as friends
      const opp = opposed(a, b), k = bondKey(a, b);
      const toy = placedKeeps().map(o => ({ o, e: keepDef(o.id).effect || {} })).find(q => q.e.kind === 'friend' && Math.hypot(q.o.px - a.x, q.o.py - a.y) < D.balance.keepsakes.radius);
      save.bonds[k] = clamp((save.bonds[k] || 0) + (opp ? -B.rivalRate : B.friendRate * (toy ? toy.e.mult : 1)), -100, 100);
      for (const c of [a, b]) scene.parts.push({ x: c.x, y: c.y - 30, vx: 0, vy: -9, life: 1.3, color: opp ? '#e0263c' : '#ff7aa8', kind: opp ? 'cross' : 'heart', float: true });
    }
  }
  for (const c of all) {
    if (c.cocoon > 0) { c.cocoon -= dt; if (c.cocoon <= 0) finishEvolve(c); continue; }
    if (c._act) { playStep(c, dt); continue; }
    c._t = (c._t || 0) - dt;
    if (c._t <= 0) {
      c._t = 2 + Math.random() * 4; c._gx = null; c._go = null;
      let nx = null, ny = null;
      const others = all.filter(o => o !== c && !(o.cocoon > 0)), o = others.length ? pick(others) : null;
      if ((c.awards || []).length && Math.random() < (c.newAward ? 1 : D.balance.awards.showChance)) { // go and show off a medal or trophy, to a rival first
        const free = others.filter(q => !q._act), rivals = free.filter(q => opposed(c, q) || bondOf(c, q) < -10);
        const to = rivals.length && Math.random() < D.balance.awards.rivalFirst ? pick(rivals) : free.length ? pick(free) : null;
        if (!to) { bragStart(c, null); continue; }
        const sx = c.x < to.x ? -1 : 1, bx = to.x + sx * 20, by = to.y + 1;
        if (!hitAt(bx, by, false)) { c._gx = bx; c._gy = by; c._go = { brag: to }; c._t = 14; continue; }
      }
      if (o) {
        const d = Math.hypot(o.x - c.x, o.y - c.y) || 1, rival = opposed(c, o) || bondOf(c, o) < -10;
        if (rival && d < 70 && Math.random() < 0.7) { nx = c.x + (c.x - o.x) / d * 45; ny = c.y + (c.y - o.y) / d * 45; }      // keep away
        else if (Math.random() < (rival ? 0.25 : 0.55)) { nx = o.x + (Math.random() * 2 - 1) * 20; ny = o.y + (Math.random() * 2 - 1) * 16; } // go and see them
      }
      const kp = [...placedKeeps(), ...scene.objs.filter(o => o.type === 'gtree' && !o.gone && treeLook(o.tree).stage === 2)].filter(o => !all.some(q => q !== c && (q._go === o || (q._act && q._act.o === o))));
      if (nx == null && kp.length && Math.random() < D.balance.play.chance) { const o = pick(kp); nx = o.px + (Math.random() * 2 - 1) * 8; ny = o.py + 13 + Math.random() * 4; c._go = o; c._t = 14; } // go and play with something in the garden
      if (nx == null && Math.random() < 0.7) { const a = Math.random() * 6.283, d = 20 + Math.random() * 50; nx = c.x + Math.cos(a) * d; ny = c.y + Math.sin(a) * d; }
      if (nx != null && !hitAt(nx, ny, false)) { c._gx = nx; c._gy = ny; }
    }
    if (c._gx != null) {
      if (c._go && c._go.brag) { const o = c._go.brag, sx = c.x < o.x ? -1 : 1; c._gx = o.x + sx * 20; c._gy = o.y + 1; }
      const dx = c._gx - c.x, dy = c._gy - c.y, d = Math.hypot(dx, dy);
      if (d < 1) { c._gx = null; if (c._go && c._go.brag) { const o = c._go.brag; bragStart(c, homeOf(o) === homeOf(c) && !(o.cocoon > 0) && Math.hypot(o.x - c.x, o.y - c.y) < 60 ? o : null); } else if (c._go && !c._go.gone) playStart(c, c._go); c._go = null; }
      else { const nx = c.x + dx / d * 16 * dt, ny = c.y + dy / d * 16 * dt; if (hitAt(nx, ny, false)) c._gx = null; else { c.x = nx; c.y = ny; } }
    }
  }
}

// ---------- medals and trophies ----------
const TIER = ['bronze', 'silver', 'gold', 'trophy'], TIER_NAME = { trophy: 'trophy', gold: 'gold medal', silver: 'silver medal', bronze: 'bronze medal' };
function giveAward(c, kind, id, name, tier, ribbon) {
  c.awards = c.awards || [];
  const a = c.awards.find(q => q.kind === kind && q.id === id && q.tier === tier);
  if (a) a.n = (a.n || 1) + 1; else c.awards.push({ kind, id, name, tier, ribbon, n: 1 });
  c.newAward = true; // it will want to show this one off soon
  return `<div class="award"><b>${c.name}</b> earns the <b>${name} ${TIER_NAME[tier]}</b>!</div>`;
}
const bestAward = c => (c.awards || []).reduce((b, a) => !b || TIER.indexOf(a.tier) > TIER.indexOf(b.tier) ? a : b, null);
const awardText = a => `the ${a.name} ${TIER_NAME[a.tier]}`;
// A creature walks up to another one (a rival, if it has one here) and shows off what it won.
function bragStart(c, o) {
  const A = D.balance.awards, a = c.newAward ? c.awards[c.awards.length - 1] : (Math.random() < 0.6 ? bestAward(c) : pick(c.awards));
  const rival = o && (opposed(c, o) || bondOf(c, o) < -10);
  c._act = { kind: 'brag', o: o || c, to: o, rival, award: a, t: A.showTime * (0.8 + Math.random() * 0.4), x0: c.x, y0: c.y, ph: Math.random() * 6 };
  c.newAward = false; c.happy = Math.min(100, (c.happy || 0) + A.happy);
  if (o) { const k = bondKey(c, o); save.bonds[k] = clamp((save.bonds[k] || 0) + (rival ? -A.rivalBond : A.friendBond), -100, 100); o._gx = null; o._t = Math.max(o._t || 0, A.showTime); }
  if (!scene.bragSaid && Math.hypot(c.x - scene.player.x, c.y - scene.player.y) < 170) { scene.bragSaid = true; toast(o ? `${c.name} shows off ${awardText(a)} to ${rival ? 'its rival ' : ''}${o.name}.` : `${c.name} shows off ${awardText(a)}.`, 3000); }
}

// ---------- garden actions ----------
// What a creature does with each thing in the garden, by the thing's shape.
const PLAY = { bench: 'sit', stone: 'sit', ball: 'bounce', hoop: 'hop', post: 'climb', perch: 'perch', fountain: 'splash', flowers: 'sniff', tree: 'nap', lantern: 'warm', crystal: 'dance', banner: 'dance', statue: 'gaze', crown: 'gaze' };
const PLAY_WORD = { sit: 'is having a sit on', bounce: 'is playing with', hop: 'is jumping through', climb: 'is climbing', perch: 'is perched on', splash: 'is splashing in', sniff: 'is smelling', nap: 'is napping under', warm: 'is warming up by', dance: 'is dancing by', gaze: 'is admiring' };
function playStart(c, o) {
  const kd = o.type === 'gtree' ? null : keepDef(o.id), kind = o.type === 'gtree' ? 'nap' : PLAY[(kd || {}).shape] || 'gaze', B = D.balance.play;
  c._act = { kind, o, t: B.time * (0.7 + Math.random() * 0.6), x0: c.x, y0: c.y, ph: Math.random() * 6 };
  if (kind === 'sit' || kind === 'perch' || kind === 'climb') { c.x = o.px; c.y = o.py + 9; }
  if (!scene.playSaid && Math.hypot(c.x - scene.player.x, c.y - scene.player.y) < 150) { scene.playSaid = true; toast(`${c.name} ${PLAY_WORD[kind]} the ${kd ? kd.name : (itemById(treeLook(o.tree).sd.fruit) || { name: 'fruit' }).name + ' tree'}.`, 2600); }
}
function playStep(c, dt) {
  const a = c._act, o = a.o, puff = (color, kind = 'spark', n = 0.06) => { if (Math.random() < n) scene.parts.push({ x: c.x + (Math.random() * 2 - 1) * 8, y: c.y - 16 - (c._lift || 0), vx: (Math.random() * 2 - 1) * 8, vy: -14, life: 0.9, color, kind, float: true }); };
  a.t -= dt; const w = time * 6 + a.ph; c._lift = 0; c._tilt = 0;
  if (a.kind === 'brag') { // hold the prize up high; a rival fumes, a friend cheers
    c._lift = Math.abs(Math.sin(w * 0.7)) * 4; puff('#ffd95a', 'spark', 0.08);
    const o = a.to; if (o && Math.random() < 0.035) scene.parts.push({ x: o.x, y: o.y - 28, vx: 0, vy: -9, life: 1.1, color: a.rival ? '#e0263c' : '#ff7aa8', kind: a.rival ? 'cross' : 'heart', float: true });
    if (o && a.rival) o._tilt = Math.sin(time * 18) * 0.12; // the rival shakes with envy
    if (o && (homeOf(o) !== homeOf(c) || o.cocoon > 0)) a.t = 0;
    if (a.t <= 0) { if (o) o._tilt = 0; c._act = null; c._lift = 0; c._t = 1 + Math.random() * 3; }
    return;
  }
  if (a.kind === 'sit') { c._lift = 5; puff('#ff7aa8', 'heart', 0.012); }
  else if (a.kind === 'perch') { c._lift = 17 + Math.sin(w * 0.4) * 0.8; puff('#ffffff', 'spark', 0.02); }
  else if (a.kind === 'climb') { c._lift = 4 + (Math.sin(w * 0.35) * 0.5 + 0.5) * 12; }
  else if (a.kind === 'bounce') { const h = Math.abs(Math.sin(w * 0.8)); c._lift = h * 5; o._lift = Math.abs(Math.cos(w * 0.8)) * 11; puff('#ffd95a', 'spark', 0.03); }
  else if (a.kind === 'hop') { c.x = o.px + Math.sin(w * 0.45) * 13; c.y = o.py + 12; c._lift = Math.abs(Math.cos(w * 0.45)) * 12; }
  else if (a.kind === 'splash') { c._lift = Math.abs(Math.sin(w)) * 3; puff('#8fd8ff', 'spark', 0.25); }
  else if (a.kind === 'sniff') { c._tilt = 0.25; puff('#ff7aa8', 'heart', 0.03); }
  else if (a.kind === 'nap') { c._tilt = 0.9; puff('#dfe8ff', 'spark', 0.03); }
  else if (a.kind === 'warm') { c._lift = Math.sin(w * 0.3) * 1; puff('#ffd95a', 'spark', 0.05); }
  else if (a.kind === 'dance') { c._tilt = Math.sin(w) * 0.3; c._lift = Math.abs(Math.sin(w)) * 4; puff('#ffd95a', 'spark', 0.05); }
  else puff('#ffffff', 'spark', 0.015);
  if (a.t <= 0 || o.gone) { c.x = a.x0; c.y = a.y0; c._act = null; c._lift = 0; c._tilt = 0; o._lift = 0; c._t = 1 + Math.random() * 3; c.happy = Math.min(100, (c.happy || 0) + D.balance.play.happy); }
}

// ---------- seeds and fruit trees ----------
function plantPanel(c) {
  const G = D.balance.trees, seeds = (D.items.seeds || []).filter(q => save.bag[q.id] > 0), tx = Math.floor(c.x / TILE), ty = Math.floor((c.y - 3) / TILE);
  const nHere = save.trees.filter(t => t.map === scene.id).length;
  const blocked = tileSolid(tileAt(tx, ty), false) || '~='.includes(tileAt(tx, ty)) || scene.objs.some(o => !o.gone && o.tx === tx && o.ty === ty);
  const why = nHere >= G.max ? `This part of the garden already has ${G.max} trees. Dig one up to plant another.` : blocked ? `There is no room where ${c.name} is standing. Wait until it wanders onto open grass.` : '';
  openPanel(`${c.name} plants a seed`, why || `${c.name} will plant it right where it stands. A seed grows into a tree that gives fruit again and again.`, [
    ...seeds.map(sd => ({ icon: itemIcon({ icon: 'leaf', color: (itemById(sd.fruit) || {}).color }, 26), wide: true, disabled: !!why, label: `${sd.name} ×${save.bag[sd.id]}<small>Grows ${(itemById(sd.fruit) || {}).name || 'fruit'}</small>`, fn: () => {
      save.bag[sd.id]--; const t = { seed: sd.id, map: scene.id, x: tx, y: ty, t: save.clock }; save.trees.push(t); const o = makeObj({ type: 'gtree', x: tx, y: ty }); o.tree = t; scene.objs.push(o);
      c.happy = Math.min(100, (c.happy || 0) + 5); persist(); closePanel(); burst(o.px, o.py + 6, '#7a5a3a', 12); chime([523, 659, 784]); toast(`${c.name} plants the ${sd.name}. It will sprout, then grow into a tree as you play.`, 4200); } })),
    { label: 'Back', wide: true, fn: () => carePanel(c) }]);
}
function treePanel(o) {
  const L = treeLook(o.tree), G = D.balance.trees, fr = itemById(L.sd.fruit) || { name: 'fruit' }, left = Math.max(0, G.growTime - (save.clock - o.tree.t));
  const body = L.stage < 2 ? `A young ${fr.name} tree. About ${Math.ceil(left / 60)} more minute${Math.ceil(left / 60) === 1 ? '' : 's'} of play until it is grown.` : L.fruits ? `It has ${L.fruits} ${fr.name}${L.fruits > 1 ? ' fruits' : ''} ready.` : `No fruit right now. A new ${fr.name} grows every ${Math.round(G.fruitEvery / 60 * 10) / 10} minutes of play, up to ${G.maxFruit}.`;
  openPanel(`${fr.name} tree`, body, [
    ...(L.fruits ? [{ icon: fr.icon ? itemIcon(fr, 26) : null, wide: true, label: `Pick the fruit (${L.fruits})`, fn: () => { save.bag[fr.id] = (save.bag[fr.id] || 0) + L.fruits; o.tree.f = save.clock; persist(); closePanel(); chime([659, 880, 1047]); burst(o.px, o.py - 10, fr.color, 10); toast(`Picked ${L.fruits} ${fr.name}.`); } }] : []),
    { label: 'Dig it up', fn: () => openPanel('Dig up this tree?', 'It will be gone for good.', [{ label: 'Yes, dig it up', fn: () => { save.trees = save.trees.filter(t => t !== o.tree); o.gone = true; persist(); closePanel(); } }, { label: 'Keep it', fn: closePanel }]) },
    { label: 'Close' }]);
}

// ---------- karate ----------
let karate = null;
function karatePanel(c) {
  const ready = here().filter(x => !(x.cocoon > 0));
  if (!ready.length) { openPanel('Karate mat', 'You need a hatched creature here in the garden to spar.', [{ label: 'OK', wide: true }]); return; }
  if (!c && ready.length > 1) { openPanel('Who will spar?', null, [...ready.map(x => ({ icon: creatureIcon(x, 34), label: `${x.name}<small>${CR.formName(D, x)}</small>`, fn: () => karatePanel(x) })), { label: 'Cancel', wide: true }]); return; }
  c = c || ready[0];
  openPanel('Karate', `<b>${c.name}</b> steps onto the mat. A marker slides along a bar: ${input.touch ? 'tap the big button' : 'press Space'} while it is in the green to land a strike, and again to block when the rival strikes. The bright middle is a perfect hit.<div class="dim">Its best moving skill makes strikes stronger, Endurance gives more health, Intelligence makes the green wider, and Luck adds lucky hits.</div>`, [
    ...D.races.karate.belts.map(b => ({ label: `${b.name}${save.medals['karate_' + b.id] ? ' ★' : ''}<small>Rival around level ${b.rivalLevel} · prize ● ${b.prize}</small>`, fn: () => { closePanel(); startKarate(c, b); } })),
    { label: 'Cancel' }]);
}
function startKarate(c, belt) {
  const K = D.balance.karate, lvOf = x => Object.fromEntries(CR.STATS.map(s => [s, CR.level(D, x.stats[s])])), lv = lvOf(c);
  const fl = Object.fromEntries(CR.STATS.map(s => [s, Math.max(0, Math.round(belt.rivalLevel + (Math.random() * 2 - 1)))]));
  const mk = (name, lc, lv) => { const best = Math.max(lv.run, lv.swim, lv.climb, lv.fly, lv.jump), hp = Math.round(K.hpBase + lv.endurance * K.hpPerLevel); return { name, lc, lv, hp, max: hp, dmg: K.damageBase + best * K.damagePerLevel, zw: Math.min(K.zoneMax, K.zoneBase + lv.intelligence * K.zonePerLevel) }; };
  karate = { c, belt, me: mk(c.name, c, lv), foe: mk(pick(D.races.rivalNames), CR.sample('adult', 0, pick(Object.keys(D.creatures.forms))), fl), phase: 'intro', t: 0, round: 0, mark: 0, zc: 0.5, zw: 0.2, msg: 'Bow…', anim: null, over: false };
  mode = 'karate'; $('raceHud').hidden = false; $('bagBtn').hidden = true; $('who').textContent = ''; $('status').textContent = ''; $('btnA').textContent = 'Tap';
  for (const id of ['btnB', 'btnC', 'btnD', 'btnE', 'btnJ']) $(id).hidden = true;
}
function karatePhase(ph) {
  const k = karate; k.phase = ph; k.t = 0;
  if (ph === 'attack') k.round++;
  k.zw = k.me.zw * (ph === 'defend' ? 0.85 : 1); k.zc = clamp(0.3 + Math.random() * 0.55, k.zw / 2 + 0.12, 1 - k.zw / 2);
  k.msg = ph === 'attack' ? 'Strike!' : 'Block!';
}
function karateResolve(res) {
  const k = karate, K = D.balance.karate, me = k.me, foe = k.foe; let d = 0;
  if (k.phase === 'attack') {
    if (res === 'miss') { k.msg = 'Missed!'; beep(160, 0.1); k.anim = { who: 'me', t: 0, hit: false }; }
    else { const lucky = Math.random() < me.lv.luck * K.luckCrit; d = me.dmg * (res === 'perfect' ? K.perfectMult : 1) * (lucky ? 1.5 : 1); foe.hp = Math.max(0, foe.hp - d); k.msg = (lucky ? 'Lucky hit! ' : res === 'perfect' ? 'Perfect! ' : 'Hit! ') + '−' + Math.round(d * 10) / 10; chime(res === 'perfect' ? [659, 988] : [659]); k.anim = { who: 'me', t: 0, hit: true }; }
    k.next = 'defend';
  } else {
    if (res === 'miss') { d = foe.dmg; me.hp = Math.max(0, me.hp - d); k.msg = 'Ouch! −' + Math.round(d * 10) / 10; beep(140, 0.15, 'sawtooth', 0.05); k.anim = { who: 'foe', t: 0, hit: true }; }
    else { k.msg = res === 'perfect' ? 'Perfect block! Counter!' : 'Blocked!'; if (res === 'perfect') foe.hp = Math.max(0, foe.hp - me.dmg * 0.5); chime([523, 784]); k.anim = { who: 'foe', t: 0, hit: false }; }
    k.next = 'attack';
  }
  k.phase = 'show'; k.t = 0;
}
function karateEnd() {
  const k = karate, K = D.balance.karate, { c, belt, me, foe } = k, win = foe.hp <= 0 || (me.hp > 0 && me.hp / me.max >= foe.hp / foe.max);
  k.over = true;
  for (const st of ['endurance', 'jump']) c.stats[st].xp += win ? K.winXp : K.loseXp;
  let aw = '';
  if (win) { aw = giveAward(c, 'karate', belt.id, 'Karate ' + belt.name, belt.trophy ? 'trophy' : 'gold', belt.color); addCoins(belt.prize); save.medals['karate_' + belt.id] = true; c.happy = Math.min(100, (c.happy || 0) + 10); chime([523, 659, 784, 1047]); }
  persist();
  const back = () => { closePanel(); karate = null; mode = 'world'; $('raceHud').hidden = true; $('bagBtn').hidden = false; $('btnB').hidden = false; updateHud(); };
  openPanel(win ? `${me.name} wins the ${belt.name} match!` : `${foe.name} wins this time`, win ? `<div>Prize: <span class="coin">● ${belt.prize}</span> coins.</div>${aw}<div class="dim">${me.name} also trained its Endurance and Jump.</div>` : `<div class="dim">${me.name} still trained a little. Feed it fruit to raise its stats, then try again.</div>`, [
    { label: 'Spar again', fn: () => { closePanel(); startKarate(c, belt); } }, { label: 'Back to the garden', fn: back }]);
}
function updateKarate(dt) {
  const k = karate, K = D.balance.karate; if (!k || k.over) return;
  k.t += dt; if (k.anim) { k.anim.t += dt; if (k.anim.t > 0.7) k.anim = null; }
  if (k.phase === 'intro') { if (k.t > 1.5) karatePhase('attack'); }
  else if (k.phase === 'show') { if (k.t > 1.1) { if (k.me.hp <= 0 || k.foe.hp <= 0 || (k.next === 'attack' && k.round >= K.rounds)) karateEnd(); else karatePhase(k.next); } }
  else {
    const m = k.t / (K.sweep / k.belt.speed); k.mark = m <= 1 ? m : 2 - m; // the marker goes across and back once
    if (input.aPressed && k.t > 0.12) { const d = Math.abs(k.mark - k.zc); karateResolve(d <= k.zw / 2 * K.perfect ? 'perfect' : d <= k.zw / 2 ? 'good' : 'miss'); }
    else if (m >= 2) karateResolve('miss');
  }
  $('raceHud').textContent = `${k.belt.name} · Round ${Math.max(1, k.round)} of ${K.rounds} · ${k.msg}`;
}
function renderKarate() {
  const k = karate; if (!k) return;
  ctx.fillStyle = '#2b2233'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#efe2bd'; ctx.fillRect(0, 48, W, 124); ctx.fillStyle = '#b98d62'; for (let i = 0; i < 8; i++) ctx.fillRect(12 + i * 65, 48, 4, 124); ctx.fillRect(0, 48, W, 5); ctx.fillRect(0, 108, W, 3);
  ctx.fillStyle = '#7a9a5a'; ctx.fillRect(0, 172, W, H - 172); ctx.fillStyle = '#6a8a4c'; for (let i = 0; i < 9; i++) ctx.fillRect(i * 60, 172, 2, H - 172); ctx.fillRect(0, 172, W, 3);
  const lunge = who => k.anim && k.anim.who === who ? Math.sin(Math.min(1, k.anim.t / 0.45) * Math.PI) * 70 : 0;
  const shake = who => k.anim && k.anim.who !== who && k.anim.hit && k.anim.t > 0.18 && k.anim.t < 0.5 ? Math.sin(time * 70) * 3 : 0;
  const hop = k.phase === 'intro' ? 0 : Math.abs(Math.sin(time * 5)) * 2;
  drawCreature(ctx, CR.look(D, k.me.lc), 165 + lunge('me') + shake('me'), 205 - hop, 2.1, time * 2, { tilt: k.phase === 'intro' && k.t < 1 ? 0.35 : 0 });
  ctx.save(); ctx.translate(315 - lunge('foe') + shake('foe'), 0); ctx.scale(-1, 1); drawCreature(ctx, CR.look(D, k.foe.lc), 0, 205 - hop, 2.1, time * 2 + 1, { tilt: k.phase === 'intro' && k.t < 1 ? 0.35 : 0 }); ctx.restore();
  ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  const bar = (x, f, name, col, right) => { ctx.fillStyle = '#14101c'; ctx.fillRect(x - 1, 21, 162, 12); ctx.fillStyle = '#4a4458'; ctx.fillRect(x, 22, 160, 10); ctx.fillStyle = col; const w = 160 * clamp(f.hp / f.max, 0, 1); ctx.fillRect(right ? x + 160 - w : x, 22, w, 10); ctx.fillStyle = '#fff'; ctx.textAlign = right ? 'right' : 'left'; ctx.fillText(name, right ? x + 160 : x, 13); };
  bar(30, k.me, k.me.name, '#5ad27a', false); bar(290, k.foe, k.foe.name, '#ff6a5a', true);
  if (k.phase === 'attack' || k.phase === 'defend') {
    const bx = 90, bw = 300, by = 236;
    ctx.fillStyle = '#14101c'; ctx.fillRect(bx - 2, by - 2, bw + 4, 18); ctx.fillStyle = '#4a4458'; ctx.fillRect(bx, by, bw, 14);
    ctx.fillStyle = k.phase === 'attack' ? '#5ad27a' : '#5aa8ff'; ctx.fillRect(bx + (k.zc - k.zw / 2) * bw, by, k.zw * bw, 14);
    const pw = k.zw * D.balance.karate.perfect; ctx.fillStyle = '#fff6b0'; ctx.fillRect(bx + (k.zc - pw / 2) * bw, by, pw * bw, 14);
    ctx.fillStyle = '#fff'; ctx.fillRect(bx + k.mark * bw - 1.5, by - 4, 3, 22);
  }
  ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillStyle = '#14101c'; ctx.fillText(k.msg, W / 2 + 1, 71); ctx.fillStyle = k.phase === 'defend' ? '#2a6ad0' : '#c0453a'; ctx.fillText(k.msg, W / 2, 70);
  ctx.textAlign = 'left';
}

function interact(n) {
  if (n.kind === 'egg') {
    openPanel('A blue egg', 'It is warm, and something inside is tapping back.', [
      { label: 'Hatch it', fn: () => hatch(n.o) }, { label: 'Not yet' }]);
  } else if (n.kind === 'creature') carePanel(n.c);
  else if (n.kind === 'portal') {
    if (scene.kind === 'garden') { if ((D.maps[n.o.to] || {}).kind === 'garden') { enterMap(n.o.to); persist(); } else portalPanel(n.o.to); }
    else openPanel('Leave for the garden?', `You keep the ${scene.found + (scene.run ? scene.run.found : 0)} thing(s) you found, but this run will not be scored. Reach the golden arch to finish a section.`, [
      { label: 'Go home', fn: () => { closePanel(); leaveToGarden(); } }, { label: 'Keep exploring' }]);
  } else if (n.kind === 'exit') { const bs = bossAlive(); if (bs) toast(`The arch is sealed until ${bs.def.name} falls.`, 2400); else exitPanel(); }
  else if (n.kind === 'keep') {
    const kd = keepDef(n.o.id);
    openPanel(kd.name, keepText(kd), [{ label: 'Put it away', fn: () => { save.keeps[kd.id] = null; n.o.gone = true; persist(); closePanel(); toast(`${kd.name} is back in your Bag.`); } }, { label: 'Leave it here' }]);
  }
  else if (n.kind === 'raceGate') racePanel();
  else if (n.kind === 'shop') shopPanel();
  else if (n.kind === 'site') sitePanel(n.o);
  else if (n.kind === 'gtree') treePanel(n.o);
  else if (n.kind === 'dojo') karatePanel();
  else if (n.kind === 'swap') swapPanel();
  else if (n.kind === 'worldgate') gatePanel();
  else if (n.kind === 'wgate') { save.ret = null; enterMap('garden'); persist(); }
  else if (n.kind === 'entrance') { const p = scene.player; save.ret = { x: Math.floor(p.x / TILE), y: Math.floor((p.y - 4) / TILE) }; portalPanel(n.o.adv); }
  else if (n.kind === 'stone') stonePanel(n.o);
  else if (n.kind === 'barrier') touchLock(n.o);
  else if (n.kind === 'camp') campRest(n.o);
  else if (n.kind === 'find') findPanel(n.o);
  else if (n.kind === 'dig') digUp(n.o);
  else if (n.kind === 'cache') openCache(n.o);
  else if (n.kind === 'chime') touchChime(n.o);
  else if (n.kind === 'game') gamePanel(n.o.game, n.o.id, n.o);
  else if (n.kind === 'crack') toast(TL('crack'), 3000);
  else if (n.kind === 'lost') lostPanel(villageDef(n.o.id));
  else if (n.kind === 'glimpse') glimpsePanel(n.o);
  else if (TOWN_THINGS[n.kind]) townTouch(townKit(), n.o);
  else if (n.kind === 'tunnel') enterWalk(n.o);
  else if (n.kind === 'wayout') { leaveWalk(n.o.end); }
  else if (n.kind === 'npc') talkPanel(n.o);
  else if (n.kind === 'prof') profPanel(n.o);
  else if (n.kind === 'inn') innPanel(villageDef(n.o.village));
  else if (n.kind === 'indoor') enterRoom(n.o.door);
  else if (n.kind === 'exitdoor') leaveRoom();
  else if (n.kind === 'chest') openChest(n.o);
  else if (n.kind === 'stall') { const v = villageDef(n.o.village); if (v) shopPanel(v); }
}

// ---------- the wide world: biomes, villages, people and quests ----------
const WD = () => D.world;
const villageDef = id => WD().villages.find(v => v.id === id);
const personDef = (v, id) => v && v.people.find(q => q.id === id);
const questState = id => (save.quests = save.quests || {})[id];
function feeling(v, side) { const r = (save.rep = save.rep || {})[v.id]; return clamp(r && r[side] != null ? r[side] : v[side] || 0, -100, 100); }
function addFeeling(v, side, n) { const r = (save.rep = save.rep || {})[v.id] = save.rep[v.id] || {}; r[side] = clamp(feeling(v, side) + n, -100, 100); }
const moodOf = (v, side = curChar().side) => { const f = feeling(v, side), R = WD().rules; return f >= R.like ? 'like' : f <= R.hate ? 'hate' : 'neutral'; };
const MOOD_WORD = { like: 'likes', neutral: 'does not mind', hate: 'hates' };
const signed = n => (n > 0 ? '+' : '') + n;
const feelLine = v => D.characters.map(c => `${MOOD_WORD[moodOf(v, c.side)]} ${c.name} (${signed(feeling(v, c.side))})`).join(', ');
const priceFor = (v, price) => Math.max(1, Math.round(price * ({ like: WD().rules.likePrice, hate: WD().rules.hatePrice }[moodOf(v)] || 1)));
const spiritName = side => (D.characters.find(c => c.side === side) || {}).name || side;
// Sets up the world map: each part takes its biome's look, and its biome's bad guys wander in.
let ztCache = null;
function worldSetup() {
  const m = scene.map, theme = {}; for (const b of WD().biomes) theme[b.id] = b.theme || '';
  if (!ztCache || ztCache.m !== m) { const open = {}; ztCache = { m, open, zt: m.tiles.map((r, y) => [...r].map((ch, x) => { const l = landAt(x, y, m); if (l && (ch === '.' || ch === ',' || ch === '"')) (open[l] = open[l] || []).push([x, y]); return l == null ? '' : l === 'king' ? 'rift' : theme[l] || ''; })) }; }
  scene.zt = ztCache.zt;
  const taken = new Set(scene.objs.map(o => o.tx + ',' + o.ty)), QUIET = { npc: 5, camp: 6, myth: 7, chime: 4, game: 7, entrance: 4, tunnel: 5, gate: 6, gong: 5, lamp: 5, stone: 5, wgate: 9, lost: 5, barrier: 4 }, calm = new Map();
  const inV = (x, y) => (m.villages || []).some(v => x >= v.x0 - 3 && x <= v.x1 + 3 && y >= v.y0 - 3 && y <= v.y1 + 3);
  for (const o of scene.objs) { const r = QUIET[o.type]; if (r) for (let y = o.ty - r; y <= o.ty + r; y++) for (let x = o.tx - r; x <= o.tx + r; x++) calm.set(x + ',' + y, 1); }
  for (const b of WD().biomes) {
    const land = ztCache.open[b.id]; if (!land) continue;
    const kinds = [...b.own, ...WD().common].filter(k => D.enemies[k] && !['drop', 'hop', 'geyser'].includes(D.enemies[k].act) && !D.enemies[k].hangs);
    const sure = kinds.filter(k => b.own.includes(k)); // one of each of the land's own first, then a random mix
    let n = kinds.length ? Math.round((b.spawns || 0) * land.length / 1000) : 0, tries = n * 12;
    while (n > 0 && tries-- > 0) {
      const [x, y] = pick(land), key = x + ',' + y; if (taken.has(key) || calm.has(key) || inV(x, y)) continue;
      taken.add(key); scene.objs.push(makeObj({ type: 'enemy', kind: sure.length ? sure.shift() : pick(kinds), x, y })); n--;
    }
  }
  scene.all = scene.objs.slice(); scene.allSet = new Set(scene.all); worldNear(true);
}
function enterWorld(tx, ty, quiet) {
  enterMap('world', true); const p = scene.player;
  if (tx != null) { p.x = (tx + 0.5) * TILE; p.y = (ty + 0.85) * TILE; scene.bx = p.x - 12; scene.by = p.y; }
  worldNear(true); if (w3().grew) { w3().grew = false; persist(); setTimeout(() => toast('The world has grown. You keep all you have earned, but the portal stones have moved.', 5200), 1900); }
  for (const o of scene.objs) if (o.type === 'enemy' && Math.hypot(o.px - p.x, o.py - p.y) < 7 * TILE) o.gone = true; // nothing waits right where you arrive
  save.ret = null; persist();
}
// Each frame in the world: notice which village you are standing in.
// Going into a building. Hearts carry in and out, so a doorway is never a free refill.
function enterRoom(id) {
  const m = D.maps[id]; if (!m) return; const hps = scene.hps.slice();
  enterMap(id, true); scene.hps = hps; scene.vil = m.inside || null; updateHud(); persist();
}
function leaveRoom() {
  const b = scene.map.back, hps = scene.hps.slice();
  if (b && b.map && D.maps[b.map]) { enterTown(D.maps[b.map].town, b); return; }
  if (!b || !D.maps.world) { enterMap('garden', true); return; }
  enterWorld(b.x, b.y, true); scene.hps = hps; updateHud();
}
function openChest(o) {
  const v = villageDef(scene.map.inside), got = (save.chests = save.chests || {})[o.id];
  if (got) return toast('The chest is empty now.', 1800);
  if (v && moodOf(v) === 'hate') return toast(`The chest is locked. ${v.name} does not trust ${curChar().name}.`, 2800);
  save.chests[o.id] = 1; addCoins(o.coins || 10); persist(); chime([659, 880, 1047]); toast(`A gift from the house: ● ${o.coins || 10}.`, 2400);
}
function worldTick() {
  const p = scene.player, tx = Math.floor(p.x / TILE), ty = Math.floor((p.y - 4) / TILE);
  const vz = (scene.map.villages || []).find(v => tx >= v.x0 && tx <= v.x1 && ty >= v.y0 && ty <= v.y1), id = vz ? vz.id : null;
  if (id !== scene.vil) { scene.vil = id; updateHud(); const v = id && villageDef(id); if (v) toast(`${v.name}: ${feelLine(v)}.`, 3600); }
  if (tx >> 2 !== scene.seeX || ty >> 2 !== scene.seeY) { scene.seeX = tx >> 2; scene.seeY = ty >> 2; seeAround(tx, ty); }
  const land = landAt(tx, ty), b = land && WD().biomes.find(q => q.id === land);
  if (b && b.id !== scene.bio) { toast(b.name, 2200); scene.bio = b.id; placeProf(b.id); scene.vx = scene.vy = 0; if (WEATHER_TIP[b.weather]) tipOnce('wx_' + b.weather, WEATHER_TIP[b.weather]); }
}
const besideObj = o => { for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) { const x = o.x + dx, y = o.y + dy, ch = (D.maps.world.tiles[y] || '')[x]; if ('.,='.includes(ch) && !D.maps.world.objects.some(q => q.x === x && q.y === y && SOLID_OBJ.includes(q.type))) return { x, y }; } return { x: o.x, y: o.y + 1 }; };
function gatePanel() {
  const stones = D.maps.world.objects.filter(o => o.type === 'stone' && (save.stones || {})[o.id]);
  openPanel('The garden gate', `Beyond the gate lies the wide world: woods, a ridge, villages and the old adventures.<div class="dim">${stones.length ? 'You can also step straight to any portal stone you have touched.' : 'Touch a portal stone out there and you can travel straight to it from here.'}</div>`, [
    { label: 'Walk out the gate', wide: true, fn: () => { closePanel(); enterWorld(); } },
    ...stones.map(o => ({ label: `Travel to ${o.name}`, wide: true, fn: () => { closePanel(); const q = besideObj(o); enterWorld(q.x, q.y); } })),
    { label: 'Stay' }]);
}
function stonePanel(o) {
  save.stones = save.stones || {};
  if (!save.stones[o.id]) { save.stones[o.id] = true; o.lit = true; persist(); chime([523, 784, 1047]); burst(o.px, o.py - 4, '#8fe6ff', 16); }
  openPanel(`${o.name} portal stone`, 'The stone hums. It will take you home to the garden, and the garden gate can send you back here.', [
    { label: 'Go to the garden', wide: true, fn: () => { closePanel(); save.ret = null; enterMap('garden'); persist(); } }, { label: 'Stay' }]);
}
function innPanel(v) {
  if (!v) return; const price = priceFor(v, v.inn || 5), full = scene.hps.every(h => h >= scene.maxHearts);
  openPanel(`The ${v.name} inn`, `A bed and a hot meal fill every heart, for both spirits.<div class="dim">${v.name} ${MOOD_WORD[moodOf(v)]} ${curChar().name}, so a night costs ● ${price}. You have ● ${save.coins}.</div>`, [
    { label: full ? 'Your hearts are full' : `Rest · ● ${price}`, wide: true, disabled: full || save.coins < price, fn: () => { save.coins -= price; scene.hps = scene.hps.map(() => scene.maxHearts); persist(); closePanel(); chime([392, 523, 659]); updateHud(); toast('You wake rested, with every heart full.', 2400); } },
    { label: 'Leave' }]);
}
// ----- quests -----
const rewardText = q => { const r = q.reward || {}, it = r.item && itemById(r.item), kd = r.keepsake && keepDef(r.keepsake), own = kd && kd.id in save.keeps && !(questState(q.id) || {}).gave; return [r.coins ? `● ${r.coins}` : '', kd ? (own ? `● ${KEEP_SWAP} more (you already have the ${kd.name})` : `the ${kd.name} for your garden`) : '', it ? `${it.name}${r.count > 1 ? ' ×' + r.count : ''}` : ''].filter(Boolean).join(' and ') || 'their thanks'; };
const KEEP_SWAP = 25; // coins paid instead of a keepsake you already own
// Quests finished before keepsake rewards worked: hand over what was owed.
function owedKeepsakes() { for (const q of allQuests()) { const id = (q.reward || {}).keepsake; if (id && keepDef(id) && (questState(q.id) || {}).state === 'done' && !(id in save.keeps)) { save.keeps[id] = null; persist(); } } }
function questClosed(q, v) {
  const ch = curChar(), md = moodOf(v);
  if (q.spirit && q.spirit !== ch.side) return `Only ${spiritName(q.spirit)} may take this. Switch spirits and ask again.`;
  if (md === 'hate') return `${v.name} hates ${ch.name} and will not offer this.`;
  if (q.needsLike && md !== 'like') return `Offered only to a spirit ${v.name} likes.`;
  return '';
}
function questReady(q) {
  const st = questState(q.id); if (!st || st.state !== 'active') return false;
  if (q.kind === 'defeat') return st.n >= q.n;
  if (q.kind === 'bring') return (save.bag[q.target] || 0) >= (q.n || 1);
  if (q.kind === 'finish' || q.kind === 'seek') return !!st.ok;
  if (q.kind === 'raise') return save.creatures.some(c => c.stage === 'adult' && (c.form || '').split('_')[1] === q.target);
  return q.kind === 'deliver' || q.kind === 'carry';
}
function questProgress(q) {
  const st = questState(q.id) || {}, it = itemById(q.target), tv = q.toVillage && villageDef(q.toVillage), tp = personDef(tv, q.to);
  if (q.kind === 'defeat') return `${Math.min(st.n || 0, q.n)} of ${q.n} ${(D.enemies[q.target] || {}).name || ''}s beaten`;
  if (q.kind === 'bring') return `${Math.min(save.bag[q.target] || 0, q.n || 1)} of ${q.n || 1} ${it ? it.name : ''} in your Bag`;
  if (q.kind === 'seek') return st.ok ? 'You found it. Go and tell them.' : 'Still looking';
  if (q.kind === 'carry') return `Take it to ${(travelerDef(q.to) || {}).name || 'them'}`;
  if (q.kind === 'finish') return st.ok ? 'Done. Go and tell them.' : 'Not finished yet';
  if (q.kind === 'raise') return questReady(q) ? 'You have one. Go and tell them.' : `No full-grown ${CR.TYPE_NAMES[q.target] || q.target} creature yet`;
  if (q.kind === 'deliver') return `Take it to ${tp ? tp.name : 'them'} in ${tv ? townNow(tv) : 'the other village'}`;
  return '';
}
function questKill(kind) {
  if (!D.world) return;
  for (const q of allQuests()) { const st = questState(q.id); if (q.kind !== 'defeat' || q.target !== kind || !st || st.state !== 'active' || st.n >= q.n || (q.spirit && q.spirit !== curChar().side)) continue; st.n++; if (st.n >= q.n) { const v = villageDef(q.village), g = personDef(v, q.giver); setTimeout(() => toast(v ? `Quest ready: ${q.name}. Go back to ${g ? g.name : 'the giver'} in ${townNow(v)}.` : `Quest ready: ${q.name}. ${q.traveler ? `Go back to ${(travelerDef(q.traveler) || {}).name}` : `${prof().name} is waiting in your garden`}.`, 3600), 1700); } persist(); }
}
function questFinish(advId) { if (!D.world) return; for (const q of allQuests()) { const st = questState(q.id); if (q.kind === 'finish' && q.target === advId && st && st.state === 'active') st.ok = true; } }
function finishQuest(q) {
  const st = questState(q.id), v = villageDef(q.village), R = WD().rules, r = q.reward || {}, ch = curChar();
  if (q.kind === 'bring') { save.bag[q.target] -= q.n || 1; if (save.bag[q.target] <= 0) delete save.bag[q.target]; }
  st.state = 'done';
  if (r.coins) addCoins(r.coins);
  if (r.item && itemById(r.item)) save.bag[r.item] = (save.bag[r.item] || 0) + (r.count || 1);
  if (r.keepsake && keepDef(r.keepsake)) { if (r.keepsake in save.keeps) addCoins(KEEP_SWAP); else { save.keeps[r.keepsake] = null; st.gave = true; } }
  if (v) addFeeling(v, ch.side, R.questFeeling || 0);
  const av = q.anger && villageDef(q.anger.village); if (av) for (const c of D.characters) addFeeling(av, c.side, -q.anger.amount);
  const pv = q.please && villageDef(q.please.village); if (pv) for (const c of D.characters) addFeeling(pv, c.side, q.please.amount);
  persist(); closePanel(); chime([523, 659, 784, 1047]); updateHud();
  toast(`Quest done: ${q.name}. You got ${rewardText(q)}.${st.gave ? ' Place it from the Bag, under Finds.' : ''}${v ? ` ${v.name} thinks better of ${ch.name}.` : ''}${av ? ` ${av.name} is angry.` : ''}`, 4600);
}
function offerQuest(q, v, o) {
  const av = q.anger && villageDef(q.anger.village);
  openPanel(q.name, `${q.text}<div style="margin-top:4px"><b>Reward: ${rewardText(q)}</b>, and ${v.name} will think better of ${curChar().name}.</div>${av ? `<div style="margin-top:4px"><b>Careful:</b> finishing this will anger ${av.name} (${signed(-q.anger.amount)} for both spirits).</div>` : ''}${q.please && villageDef(q.please.village) ? `<div style="margin-top:4px">${villageDef(q.please.village).name} will think better of you too (${signed(q.please.amount)} for both spirits).</div>` : ''}`, [
    { label: 'Accept', fn: () => { save.quests[q.id] = { state: 'active', n: 0 }; persist(); closePanel(); chime([659, 880]); toast(`Quest taken: ${q.name}. The Map button shows what to do.`, 3200); } },
    { label: 'Not now', fn: () => talkPanel(o) }]);
}
function talkPanel(o) {
  if (o.traveler) return travelerPanel(o);
  const v = villageDef(o.village), pr = personDef(v, o.person); if (!pr) return;
  const md = moodOf(v), ch = curChar(), btns = [], shut = md === 'hate' && pr.silent;
  let line = pr.lines[md] || pr.lines.neutral || '…';
  if (md !== 'hate' && WD().quests.some(q => q.giver === pr.id && q.village === v.id && (questState(q.id) || {}).state === 'done')) line = `You did right by us, ${ch.name}. ` + line;
  const rude = md === 'hate';
  if (!rude && pr.info) line += `<div style="margin-top:5px">${pr.info}</div>`;
  if (shut) line = `${pr.name} pulls the hood low and turns away without a word.`;
  else for (const q of WD().quests) {
    const st = questState(q.id);
    if (q.kind === 'deliver' && q.to === pr.id && st && st.state === 'active') { const wrong = q.spirit && q.spirit !== ch.side; btns.push({ label: `Hand over: ${q.name}<small>${wrong ? 'Only ' + spiritName(q.spirit) + ' carries it. Switch spirits.' : 'Reward: ' + rewardText(q)}</small>`, wide: true, disabled: !!wrong, fn: () => finishQuest(q) }); }
    if (q.giver !== pr.id || q.village !== v.id || (st && st.state === 'done')) continue;
    if (!st && rude) continue; // someone who dislikes you offers nothing
    if (!st) { const why = questClosed(q, v); btns.push({ label: `Quest: ${q.name}<small>${why || q.text}</small>`, wide: true, disabled: !!why, fn: () => offerQuest(q, v, o) }); }
    else { const ready = questReady(q) && q.kind !== 'deliver', wrong = q.spirit && q.spirit !== ch.side; btns.push({ label: `${ready && !wrong ? 'Finish' : 'In progress'}: ${q.name}<small>${ready && wrong ? 'Come back as ' + spiritName(q.spirit) + '.' : questProgress(q)}</small>`, wide: true, disabled: !ready || !!wrong, fn: () => finishQuest(q) }); }
  }
  if (v.town && pr.id === v.town.elder) btns.push(...elderButtons(v));
  if (!shut && pr.job === 'innkeeper') btns.push({ label: `Rest for the night<small>Fills every heart · ● ${priceFor(v, v.inn || 5)}</small>`, wide: true, fn: () => innPanel(v) });
  if (!shut && pr.job === 'merchant' && (v.shop || []).length) btns.push({ label: 'See the wares', wide: true, fn: () => shopPanel(v) });
  btns.push({ label: 'Goodbye' });
  openPanel(`${pr.name} the ${pr.job}`, `${line}<div class="dim">${v.name} ${feelLine(v)}.${rude && !shut ? ` ${pr.name} has no time for ${ch.name}. Come back as the other spirit, or earn a better name here.` : ''}${shut ? ` Come back as the other spirit, or earn a better name here.` : ''}</div>`, btns);
}
// '!' over someone with a quest to give, '?' over someone you can finish one with
function npcMark(o) {
  if (o.traveler) return travelerMark(o);
  const v = villageDef(o.village), pr = o.pr; if (!v || !pr || (moodOf(v) === 'hate' && pr.silent)) return '';
  let mark = v.town && pr.id === v.town.elder && !townOf(v.id).key ? '!' : '';
  for (const q of WD().quests) {
    const st = questState(q.id), wrong = q.spirit && q.spirit !== curChar().side;
    if (st && st.state === 'active' && !wrong && ((q.kind === 'deliver' && q.to === pr.id) || (q.kind !== 'deliver' && q.giver === pr.id && q.village === v.id && questReady(q)))) return '?';
    if (!st && q.giver === pr.id && q.village === v.id && !questClosed(q, v) && moodOf(v) !== 'hate') mark = '!';
  }
  return mark;
}
// ---------- the trails: camps, discoveries, travelers, treasure, chime stones, games, mythical creatures, side-on roads ----------
// What stands where is in maps.json. What people say, and what every find is called, is in world.json (Studio: Trails tab).
const w3 = () => save.w3 || (save.w3 = {});
const w3got = kind => w3()[kind] || (w3()[kind] = {});
const travelerDef = id => (WD().travelers || []).find(q => q.id === id);
const findDef = id => (WD().finds || []).find(q => q.id === id), mythDef = id => (WD().myths || []).find(q => q.id === id);
const trailQuests = () => WD().trailQuests || [], TL = k => (WD().trailLines || {})[k] || '';
const landName = id => (WD().biomes.find(b => b.id === id) || {}).name || '';
// Which land a tile belongs to. The world map has one letter for every 2 by 2 tiles.
function landAt(tx, ty, m = D.maps.world) { const r = (m.zoneGrid || [])[ty >> 1]; return r ? m.zoneKey[r[tx >> 1]] || null : ((m.zones || []).find(z => tx >= z.x0 && tx <= z.x1 && ty >= z.y0 && ty <= z.y1) || {}).biome || null; }
// The world grew: old saves keep everything they earned, but the portal stones moved, so those are found again.
function growSave(s) { if (s.w3) return; const old = Object.keys(s.stones || {}).length || s.ret; s.w3 = {}; if (old) { s.stones = {}; s.ret = null; s.w3.grew = true; } }
// The world holds far more than a phone could move at once, so only things near you are awake.
function worldNear(force) {
  if (!scene.all) return; const p = scene.player, tx = p.x / TILE, ty = p.y / TILE, c = scene.nearAt;
  if (!force && c && Math.abs(tx - c.x) < 3 && Math.abs(ty - c.y) < 3) return;
  for (const o of scene.objs) if (!scene.allSet.has(o)) { scene.allSet.add(o); scene.all.push(o); }
  scene.all = scene.all.filter(o => !o.gone || (scene.allSet.delete(o), false)); scene.nearAt = { x: tx, y: ty };
  scene.objs = scene.all.filter(o => Math.abs(o.px / TILE - tx) < 31 && o.py / TILE - ty > -33 && o.py / TILE - ty < 17);
}
// The parts of the map you have seen: one mark for every 8 by 8 tiles.
const FOG = 8;
function seeAround(tx, ty) {
  const m = D.maps.world, w = Math.ceil(m.tiles[0].length / FOG), h = Math.ceil(m.tiles.length / FOG), s = w3(), cx = Math.floor(tx / FOG), cy = Math.floor(ty / FOG);
  if (!s.fog || s.fog.length !== w * h) s.fog = '0'.repeat(w * h); let f = null;
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) if (x >= 0 && y >= 0 && x < w && y < h && s.fog[y * w + x] === '0') { f = f || s.fog.split(''); f[y * w + x] = '1'; }
  if (f) { s.fog = f.join(''); persist(); }
}
const seenAt = (tx, ty) => { const s = w3(), w = Math.ceil(D.maps.world.tiles[0].length / FOG); return !!s.fog && s.fog[Math.floor(ty / FOG) * w + Math.floor(tx / FOG)] === '1'; };
// Marks a "find this" quest as ready, and says so.
function questSeek(id) {
  w3got('seen')[id] = 1;
  for (const q of trailQuests()) { const st = questState(q.id); if (q.kind === 'seek' && q.target === id && st && st.state === 'active' && !st.ok) { st.ok = true; const g = travelerDef(q.traveler); setTimeout(() => toast(`Quest ready: ${q.name}. Go back to ${g ? g.name : 'them'}.`, 3400), 1500); } }
  persist();
}
function trailGift(g) { // gives what a dig, a chest or a creature leaves, and says what it was
  const out = [];
  if (g.coins) { addCoins(g.coins); out.push(`● ${g.coins}`); }
  if (g.shard) { gear().shards += g.shard; out.push(g.shard > 1 ? `${g.shard} Rift Shards` : 'a Rift Shard'); }
  if (g.item && itemById(g.item)) { save.bag[g.item] = (save.bag[g.item] || 0) + (g.count || 1); out.push(itemById(g.item).name + (g.count > 1 ? ` ×${g.count}` : '')); }
  if (g.boost && boostDef(g.boost)) { let n = 0; for (let i = 0; i < (g.count || 1); i++) if (addBoost(g.boost)) n++; if (n) out.push(boostDef(g.boost).name + (n > 1 ? ` ×${n}` : '')); else { addCoins(15); out.push('● 15'); } }
  persist(); updateHud(); return out.join(' and ') || 'nothing much';
}
const CAMP_WAIT = 180;
const campCold = o => (save.clock || 0) - (w3got('camps')[o.id] ?? -1e9) < CAMP_WAIT;
function campRest(o) {
  const cold = campCold(o), s = w3(); s.camp = { x: o.tx, y: o.ty + 1 };
  if (!cold && scene.hps.some(h => h < scene.maxHearts)) { w3got('camps')[o.id] = save.clock || 0; scene.hps = scene.hps.map(() => scene.maxHearts); burst(o.px, o.py, '#ff5470', 14, 'heart'); chime([392, 523, 659]); updateHud(); }
  else beep(330, 0.1, 'triangle', 0.04);
  persist(); toast(TL(cold ? 'campCold' : 'camp'), 3800);
}
// Out of hearts on the trails: wake beside the last fire you sat at.
function wakeAtCamp() { if (!D.maps.world) return false; const c = w3().camp || D.maps.world.start; enterWorld(c.x, c.y, true); toast(w3().camp ? 'Your spirit faded, and woke beside the fire.' : 'Your spirit faded, and woke by the garden gate.', 3600); return true; }
function findPanel(o) {
  const d = findDef(o.id); if (!d) return; const got = w3got('finds'), first = !got[d.id]; got[d.id] = 1; let gift = '';
  if (first) { gift = trailGift({ coins: 10 }); chime([523, 659, 880]); questSeek(d.id); }
  openPanel(d.name, `<p class="storyText">${d.text}</p><div class="dim">${first ? `New in your Journal: ${Object.keys(got).length} of ${WD().finds.length} discoveries. ${gift}` : 'It is in your Journal.'}</div>`, [{ label: 'Walk on', wide: true }]);
}
function digUp(o) { const g = w3got('digs'); if (g[o.id]) return; g[o.id] = 1; o.gone = true; burst(o.px, o.py, '#b98a5a', 14); chime([392, 587, 784]); toast(`You dig up ${trailGift(o)}!`, 2600); }
function openCache(o) {
  const g = w3got('caches'); if (g[o.id]) return toast('The chest is empty now.', 1600);
  if (o.lock && !w3got('tunes')[o.lock]) return toast('No keyhole, and it hums. The four stones beside it hum too.', 3000);
  g[o.id] = 1; burst(o.px, o.py, '#ffd84a', 18); chime([523, 659, 784, 1047]); toast(`Inside the chest: ${trailGift(o)}!`, 3000);
}
// ----- chime stones: they play a tune, you play it back -----
const TONES = [392, 523, 659, 880];
function ringStone(o) { o.lit = 1; beep(TONES[o.n % 4], 0.32, 'triangle', 0.07); }
function touchChime(o) {
  const all = scene.objs.filter(q => q.type === 'chime' && q.set === o.set); if (w3got('tunes')[o.set]) return ringStone(o);
  let T = scene.tune; if (!T || T.set !== o.set) { const seq = [0, 1, 2, 3].sort(() => Math.random() - 0.5); seq.push(Math.floor(Math.random() * 4)); if (seq[4] === seq[3]) seq[4] = (seq[4] + 1) % 4; scene.tune = { set: o.set, seq, i: 0, t: 0.5, play: true, all }; toast('The stones hum a tune. Listen, then touch them in the same order.', 3400); return; }
  if (T.play) return; ringStone(o);
  if (o.n === T.seq[T.i]) { if (++T.i >= T.seq.length) { w3got('tunes')[o.set] = 1; scene.tune = null; persist(); setTimeout(() => chime([523, 659, 784, 1047, 1319]), 350); for (const q of all) q.lit = 1; toast('The tune is whole. The chest clicks open.', 3000); } }
  else { setTimeout(() => beep(130, 0.3, 'sawtooth', 0.04), 200); T.i = 0; T.t = 1.1; T.play = true; toast('Not quite. Listen again.', 1800); }
}
// ----- games beside the road -----
function gamePanel(kind, id, o) {
  const G = (WD().games || {})[kind]; if (!G) return; const best = w3got('games')[id];
  openPanel(G.name, `${G.how}<div class="dim">${best ? `Your best: ${kind === 'cups' || kind === 'fish' ? `won ${best.n} time${best.n > 1 ? 's' : ''}` : best.t.toFixed(1) + ' seconds'}. Winning again pays a little.` : 'The first win pays ● 25 and a Rift Shard.'}</div>`, [
    { label: 'Play', wide: true, fn: () => { closePanel(); if (kind === 'cups') cupsGame(id); else if (kind === 'fish') fishGame(id); else startRun(kind, id, o); } }, { label: 'Not now', wide: true }]);
}
function gameWon(id, t) {
  const g = w3got('games'), b = g[id], first = !b; g[id] = { n: (b ? b.n : 0) + 1, t: b ? Math.min(b.t, t || 0) : t || 0 }; const got = trailGift(first ? { coins: 25, shard: 1 } : { coins: 8 }); questSeek(id); chime([523, 659, 784, 1047]);
  toast(`${t ? `${t.toFixed(1)} seconds${b && t < b.t ? ', a new best' : ''}! ` : 'You win! '}You get ${got}.`, 3400);
}
function startRun(kind, id, o) {
  const G = WD().games[kind], g = { kind, id, t: 0, x: o.px, y: o.py, next: 0 };
  if (kind === 'wisps') { g.list = []; for (let n = 0; n < G.count; n++) for (let k = 0; k < 40; k++) { const a = Math.random() * 6.283, d = 45 + Math.random() * 85, x = o.px + Math.cos(a) * d, y = o.py + Math.sin(a) * d; if (hitAt(x, y + 6, false)) continue; const q = makeObj({ type: 'gwisp', x: 0, y: 0, n }); q.px = x; q.py = y; g.list.push(q); scene.objs.push(q); break; } g.limit = G.time; g.need = g.list.length; }
  else { g.list = scene.objs.filter(q => q.type === 'flag' && q.set === id).sort((a, b) => a.n - b.n); let len = 0, a = scene.player; for (const q of [...g.list, ...g.list.slice(0, 1)]) { len += Math.hypot(q.px - (a.px ?? a.x), q.py - (a.py ?? a.y)); a = q; } g.need = g.list.length; g.limit = len / 74 * 1.45 * (G.time || 1) + 2; }
  if (!g.need) return; for (const e of scene.objs) if (e.type === 'enemy' && Math.hypot(e.px - o.px, e.py - o.py) < 220) e.gone = true; scene.game = g; toast('Go!', 900); chime([659, 880]);
}
function gameTick(dt) {
  const g = scene.game, p = scene.player; if (!g) return; g.t += dt; const q = g.list[g.next];
  const over = () => { for (const o of g.list) if (o.type === 'gwisp') o.gone = true; scene.game = null; };
  if (g.kind === 'wisps') { for (const o of g.list) { if (o.gone) continue; const dx = o.px - p.x, dy = o.py - p.y + 6, d = Math.hypot(dx, dy) || 1, sp = d < 62 ? 46 : 10; const nx = o.px + (dx / d * sp + Math.sin(g.t * 2 + o.n) * 16) * dt, ny = o.py + (dy / d * sp + Math.cos(g.t * 1.7 + o.n) * 16) * dt; if (!hitAt(nx, ny + 6, false) && Math.hypot(nx - g.x, ny - g.y) < 165) { o.px = nx; o.py = ny; } if (d < 15) { o.gone = true; g.next++; beep(700 + g.next * 70, 0.09, 'triangle', 0.06); burst(o.px, o.py, '#8fe6ff', 9); } } }
  else if (q && Math.hypot(q.px - p.x, q.py - p.y + 4) < 17) { g.next++; beep(600 + g.next * 70, 0.09, 'triangle', 0.06); burst(q.px, q.py - 8, '#ffe14a', 8); }
  if (g.next >= g.need) { over(); gameWon(g.id, g.t); }
  else if (g.t > g.limit) { over(); beep(160, 0.3, 'sawtooth', 0.04); toast('Out of time. The sign is still there if you want another go.', 2800); }
  else if (Math.hypot(g.x - p.x, g.y - p.y) > 330) { over(); toast('You left the game behind.', 1600); }
}
function gameCanvas(w, h) { const k = document.createElement('canvas'); k.width = w * 2; k.height = h * 2; k.className = 'storyPic'; k.style.maxWidth = `min(${w}px, 78vh)`; const g = k.getContext('2d'); g.scale(2, 2); return [k, g]; }
function cupsGame(id, round = 0) {
  const rounds = (WD().games.cups || {}).rounds || 3, [k, g] = gameCanvas(360, 120), body = document.createElement('div'), say = document.createElement('div'); say.className = 'storyText'; body.append(k, say); say.textContent = `Round ${round + 1} of ${rounds}. Watch the coin.`;
  const pos = [0, 1, 2]; let coin = Math.floor(Math.random() * 3), t0 = performance.now(), sw = [], shown = false, phase = 'show', pickd = -1; const N = 4 + round * 2, each = 560 - round * 130; { let a = -1; for (let i = 0; i < N; i++) { let q; do q = Math.floor(Math.random() * 3); while (q === a); a = q; sw.push([[0, 1], [1, 2], [0, 2]][q]); } }
  const X = s => 70 + s * 110, cup = (x, y) => { g.beginPath(); g.moveTo(x - 27, y); g.lineTo(x - 19, y - 48); g.lineTo(x + 19, y - 48); g.lineTo(x + 27, y); g.closePath(); g.fillStyle = '#c0702a'; g.fill(); g.strokeStyle = '#2b2018'; g.lineWidth = 2.4; g.stroke(); g.fillStyle = '#ffd84a'; g.fillRect(x - 24.5, y - 14, 49, 5); };
  let done = 0; const choose = s => { if (phase !== 'pick') return; phase = 'end'; pickd = s; const ok = pos[coin] === s; beep(ok ? 880 : 150, 0.2, ok ? 'triangle' : 'sawtooth', 0.06); setTimeout(() => { if (wrap.hidden || !k.isConnected) return; closePanel(); if (!ok) return toast('The coin was somewhere else. Ask to play again.', 2600); if (round + 1 < rounds) cupsGame(id, round + 1); else gameWon(id); }, 1100); };
  const paint = () => {
    if (!k.isConnected || wrap.hidden) return; const t = performance.now() - t0; g.fillStyle = '#5a3d28'; g.fillRect(0, 0, 360, 120); g.fillStyle = '#7a5434'; g.fillRect(0, 84, 360, 36); const at = pos.map(X), lift = pos.map(() => 0);
    if (phase === 'show') { lift[coin] = Math.max(0, Math.sin(Math.min(1, t / 1200) * Math.PI)) * 34; if (t > 1300) { phase = 'mix'; t0 = performance.now(); } }
    else if (phase === 'mix') { const i = Math.floor(t / each), f = (t % each) / each; while (done < Math.min(i, N)) { const [a, b] = sw[done++], p = pos.indexOf(a), q = pos.indexOf(b); pos[p] = b; pos[q] = a; } pos.forEach((s, j) => { at[j] = X(s); }); if (i >= N) { phase = 'pick'; say.textContent = 'Where is the coin?'; for (const b of btns.querySelectorAll('button')) b.disabled = false; } else { const [a, b] = sw[i], e = f * f * (3 - 2 * f), p = pos.indexOf(a), q = pos.indexOf(b); at[p] = X(a) + (X(b) - X(a)) * e; at[q] = X(b) + (X(a) - X(b)) * e; } }
    else { pos.forEach((s, j) => { at[j] = X(s); }); if (phase === 'end') pos.forEach((s, j) => { if (s === pickd || j === coin) lift[j] = 30; }); }
    if (lift[coin] > 3) { g.beginPath(); g.ellipse(at[coin], 97, 11, 6, 0, 0, 6.283); g.fillStyle = '#ffd84a'; g.fill(); g.strokeStyle = '#2b2018'; g.lineWidth = 2; g.stroke(); }
    at.forEach((x, j) => cup(x, 104 - lift[j] - (phase === 'mix' && Math.abs(x - X(pos[j])) > 1 ? 4 : 0))); requestAnimationFrame(paint);
  };
  openPanel('The three cups', body, ['Left', 'Middle', 'Right'].map((label, s) => ({ label, disabled: true, fn: () => choose(s) }))); const btns = $('panel'); btns.querySelector('.btns')?.classList.add('three'); paint();
}
function fishGame(id) {
  const need = (WD().games.fish || {}).need || 3, [k, g] = gameCanvas(360, 116), body = document.createElement('div'), say = document.createElement('div'); say.className = 'storyText'; say.textContent = 'Pull when the marker is in the pale part.'; body.append(k, say);
  let hit = 0, miss = 0, x = 0, w = 0.24, c = 0.5, last = performance.now(), ph = 0, end = false, fl = 0; const move = () => { c = 0.2 + Math.random() * 0.6; w = 0.25 - hit * 0.045; }; move();
  const pull = () => { if (end) return; const ok = Math.abs(x - c) < w / 2; fl = ok ? 1 : -1; if (ok) hit++; else miss++; beep(ok ? 660 + hit * 110 : 170, 0.12, ok ? 'triangle' : 'sawtooth', 0.06); say.textContent = ok ? ['A bite!', 'It is pulling back!', 'Got it!'][Math.min(hit - 1, 2)] : ['Too soon. Try again.', 'It nearly slipped away.', 'It got away.'][Math.min(miss - 1, 2)]; move(); if (hit >= need || miss >= 3) { end = true; setTimeout(() => { if (wrap.hidden || !k.isConnected) return; closePanel(); if (hit >= need) gameWon(id); else toast('It got away. There are more in there.', 2200); }, 900); } };
  const paint = () => {
    if (!k.isConnected || wrap.hidden) return; const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n; if (!end) ph += dt * (2 + hit * 0.55); x = 0.5 + 0.5 * Math.sin(ph); fl *= 0.93;
    g.fillStyle = '#8fd0ee'; g.fillRect(0, 0, 360, 34); g.fillStyle = '#2f7fae'; g.fillRect(0, 34, 360, 82); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(30 + i * 62 + Math.sin(n / 600 + i) * 6, 36, 11, 3.4, 6); g.stroke(); }
    const fx = 180 + Math.sin(n / 500) * (46 - hit * 13), fy = 66 - hit * 9; g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(180, 0); g.lineTo(180, 34); g.lineTo(fx + 15, fy); g.stroke(); g.fillStyle = '#173d5c'; g.beginPath(); g.ellipse(fx, fy, 17, 7, 0, 0, 6.283); g.fill(); g.beginPath(); g.moveTo(fx - 14, fy); g.lineTo(fx - 27, fy - 8 + Math.sin(n / 90) * 2); g.lineTo(fx - 27, fy + 8); g.fill(); g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(180, 34, 5, 0, 6.283); g.fill();
    g.fillStyle = '#14283a'; g.beginPath(); g.roundRect(20, 88, 320, 18, 9); g.fill(); g.fillStyle = fl > 0.1 ? '#b8ffb0' : '#eaf6d0'; g.beginPath(); g.roundRect(20 + (c - w / 2) * 320, 88, w * 320, 18, 6); g.fill(); g.fillStyle = fl < -0.1 ? '#ff5470' : '#ffb52e'; g.strokeStyle = '#2b2018'; g.lineWidth = 2; g.beginPath(); g.roundRect(20 + x * 320 - 4, 83, 8, 28, 3); g.fill(); g.stroke();
    for (let i = 0; i < need; i++) { g.fillStyle = i < hit ? '#ffd84a' : 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(320 - i * 16, 14, 5.5, 0, 6.283); g.fill(); } for (let i = 0; i < miss; i++) { g.strokeStyle = '#c0303a'; g.lineWidth = 3; g.beginPath(); g.moveTo(18 + i * 16, 9); g.lineTo(27 + i * 16, 19); g.moveTo(27 + i * 16, 9); g.lineTo(18 + i * 16, 19); g.stroke(); } requestAnimationFrame(paint);
  };
  openPanel('Fishing', body, [{ label: 'Pull!', wide: true, fn: pull }, { label: 'Stop fishing', wide: true }]); paint();
}
// ----- the mythical creatures: stand still and they come to you -----
function mythTick(o, dt) {
  const p = scene.player, d = Math.hypot(o.px - p.x, o.py - p.y), still = !input.x && !input.y && !(scene.cdA > 0) && !(scene.slashT > 0), S = w3got('mythAt'), wait = (save.clock || 0) < (S[o.id] || 0);
  if (!o.st) o.st = 'away';
  if (o.st === 'away') { if (wait || d > 128 || scene.enemyNear) { o.t = 0; return; } if (!o.hint) { o.hint = true; toast(TL('watching'), 3000); beep(740, 0.4, 'sine', 0.03); } o.t = still ? (o.t || 0) + dt : 0; if (o.t > 1.8) { o.st = 'come'; o.t = 0; o.a = 0; o.mx = p.x + (o.px > p.x ? 105 : -105); o.my = p.y - 12; o.face = o.mx > p.x ? -1 : 1; chime([523, 784, 1047]); } return; }
  o.t += dt;
  if (o.st === 'come') { if (still) { o.sx = p.x; o.sy = p.y; } if (scene.cdA > 0 || scene.slashT > 0 || (!still && Math.hypot(p.x - (o.sx ?? (o.sx = p.x)), p.y - (o.sy ?? (o.sy = p.y))) > 26)) { o.st = 'flee'; o.t = 0; o.sx = o.sy = null; S[o.id] = (save.clock || 0) + 40; o.hint = false; toast(TL('fled'), 3200); return; } o.a = Math.min(1, o.t / 1.3); const gx = p.x - o.face * 40, k = Math.min(1, dt * 0.9); o.mx += (gx - o.mx) * k; if (o.t > 3.4) { o.st = 'bow'; o.t = 0; } }
  else if (o.st === 'bow') { o.bow = Math.sin(Math.min(1, o.t / 1.6) * Math.PI); if (o.t > 1.7) { o.st = 'leave'; o.t = 0; o.sx = o.sy = null; S[o.id] = (save.clock || 0) + 420; o.hint = false; mythMet(o.id); } }
  else { o.a = Math.max(0, (o.st === 'flee' ? 1 : 1) - o.t / (o.st === 'flee' ? 0.6 : 2.2)); o.mx -= o.face * (o.st === 'flee' ? 190 : 14) * dt; if (o.a <= 0) { o.st = 'away'; o.t = 0; } }
}
function mythMet(id) {
  const d = mythDef(id), got = w3got('myths'), first = !got[id]; if (!d) return; got[id] = 1;
  if (!first) { toast(`${d.name} remembers you. ${trailGift({ coins: 10 })}.`, 3000); return; }
  const gift = trailGift(d.gift || {}); questSeek(id); chime([523, 659, 784, 1047, 1319]);
  const [k, g] = gameCanvas(300, 130), b = document.createElement('div'), t0 = performance.now(); b.append(k); b.insertAdjacentHTML('beforeend', `<p class="storyText">${d.text}</p><div class="dim">It leaves you ${gift}. Creatures of legend met: ${Object.keys(got).length} of ${WD().myths.length}.</div>`);
  const paint = () => { if (!k.isConnected || wrap.hidden) return; const gr = g.createLinearGradient(0, 0, 0, 130); gr.addColorStop(0, '#2a2450'); gr.addColorStop(1, darken(d.color, 0.55)); g.fillStyle = gr; g.fillRect(0, 0, 300, 130); drawMythIn(g, d, 150, 118, 1.5, (performance.now() - t0) / 1000); requestAnimationFrame(paint); };
  openPanel(d.name, b, [{ label: 'Walk on', wide: true }]); paint();
}
const drawMythIn = (g, d, x, y, s, t) => { g.save(); g.translate(x, y); g.scale(s, s); drawMyth(g, d.id, 0, 0, t, { def: d }); g.restore(); };
// ----- roads that go through the rock, and pocket tears -----
function enterWalk(o) {
  const m = D.maps[o.to]; if (!m) return; const hps = scene.hps.slice(); enterMap(o.to, true); scene.hps = hps;
  if (o.end === 'b' && m.startB) { const p = scene.player; p.x = (m.startB.x + 0.5) * TILE; p.y = (m.startB.y + 1) * TILE - 0.01; p.dirX = -1; scene.safe = { x: p.x, y: p.y }; scene.bx = p.x + 12; scene.by = p.y; }
  updateHud(); toast(m.name, 2200); tipOnce('sideRoad', input.touch ? 'A road seen from the side. The Jump button jumps, and the arch at each end leads out.' : 'A road seen from the side. Up arrow jumps, and the arch at each end leads out.');
}
function leaveWalk(end) { const q = (scene.map.ends || {})[end] || w3().camp, hps = scene.hps.slice(); if (!q) { enterMap('garden', true); return; } enterWorld(q.x, q.y, true); scene.hps = hps; updateHud(); }
// ----- the five lost towns -----
// What you have done in a town is kept for good: key (the elder's gift), f (what you changed or found), done.
const townOf = id => { const t = w3got('towns'); return t[id] || (t[id] = { f: {} }); };
const townCalm = id => !!(id && townOf(id).done);
const lostTowns = () => WD().villages.filter(v => v.town);
const townKit = () => {
  const m = scene.map, st = townOf(m.town);
  return { scene, p: scene.player, flags: st.f, calm: !!st.done, sideHit, beep, chime, burst, toast, note: notePanel, tip: tipOnce, redraw: () => { v3.key = ''; },
    mark: (id, quiet) => { st.f[id] = 1; for (const o of scene.townAll) if (o.type === 'take' && o.id === id) o.gone = true; layTown(townKit(), true); persist(); }, solve: () => solveTown(m.town),
    again: () => { const hps = scene.hps.slice(); enterTown(m.town, null, true); scene.hps = hps; scene.warp = 0.7; updateHud(); chime([262, 262]); toast('The bell rings. The same minute starts again.', 2600); } };
};
function enterTown(id, at, again) {
  const v = villageDef(id), m = v && v.town && D.maps[v.town.map]; if (!m) return; const hps = scene.hps.slice(), st = townOf(id);
  enterMap(v.town.map, true); scene.hps = hps; const p = scene.player;
  if (at && at.x != null) { p.x = (at.x + 0.5) * TILE; p.y = scene.side ? (at.y + 1) * TILE - 0.01 : (at.y + 0.85) * TILE; scene.safe = { x: p.x, y: p.y }; }
  scene.check = { x: p.x, y: p.y, up: false, start: true }; scene.vil = st.done ? id : null; scene.warp = 0.6; updateHud(); if (again) return;
  toast(v.name, 2200); const first = !st.in; st.in = 1; persist();
  if (first) openPanel(`${v.name}: ${v.town.name}`, `<p class="storyText">${v.town.tip}</p>`, [{ label: 'Look around', wide: true }]);
}
function lostPanel(v) {
  if (!v) return; const st = townOf(v.id), t = v.town, e = t && personDef(v, t.elder), place = v.now && villageDef(v.now) ? villageDef(v.now).name : '';
  if (!t || !D.maps[t.map]) { openPanel(v.name, `<p class="storyText">${v.lostText || ''}</p>`, [{ label: 'Step back', wide: true }]); return; }
  if (!st.key) { openPanel(v.name, `<p class="storyText">${v.lostText || ''}</p><div class="dim">You push, and the tear pushes back. It does not know you. ${e ? `${e.name}, the elder, is in ${place} and may have something from home that it would know.` : ''}</div>`, [{ label: 'Step back', wide: true }]); return; }
  openPanel(v.name, `<p class="storyText">${st.done ? t.calm : v.lostText || ''}</p><div class="dim">${st.done ? 'The town is calm. The inn and the shop are open.' : `The tear knows ${t.key}. You can come back out whenever you like.`}</div>`, [{ label: 'Step through', fn: () => { closePanel(); enterTown(v.id); } }, { label: 'Step back' }]);
}
function elderButtons(v) {
  const st = townOf(v.id), t = v.town;
  if (!st.key) return [{ label: `Ask about ${v.name}<small>The town inside the tear</small>`, wide: true, fn: () => { st.key = 1; persist(); chime([523, 659, 988]); openPanel(`From home: ${t.key}`, `<p class="storyText">${t.give}</p><div class="dim">You can now step into the tear where ${v.name} stood. It is marked on your map once you have seen it.</div>`, [{ label: 'Take it', wide: true }]); } }];
  return [{ label: st.done ? `Tell of ${v.name}` : `Ask about ${v.name} again`, wide: true, fn: () => openPanel(personDef(v, t.elder).name, `<p class="storyText">${st.done ? t.thanks : t.hint}</p>`, [{ label: 'Goodbye', wide: true }]) }];
}
function glimpsePanel(o) {
  const v = villageDef(o.village), pr = personDef(v, o.person); if (!pr) return; const say = sayNow(o, scene.loopT);
  openPanel(`${pr.name}, or an echo`, `<p class="storyText">${o.line || say || '…'}</p>`, [{ label: 'Step back', wide: true }]);
}
function solveTown(id) {
  const v = villageDef(id), st = townOf(id), t = v.town, p = scene.player, at = { x: p.x, y: p.y, up: scene.up, era: scene.era }; if (st.done) return;
  st.done = 1; const gift = trailGift({ coins: 60, shard: 2, ...(t.reward || {}) }); for (const c of D.characters) addFeeling(v, c.side, t.feeling || 25);
  const hps = scene.hps.map(() => scene.maxHearts); enterMap(t.map, true); scene.hps = hps; scene.vil = id;
  if (at.up) flipStreets(townKit(), true); scene.player.x = at.x; scene.player.y = at.y; scene.player.vy = 0; if (at.up) scene.player.y = at.y; scene.check = scene.safe = { x: at.x, y: at.y, up: at.up }; if (!scene.side && hitAt(at.x, at.y, true)) { const s = scene.map.start; scene.player.x = (s.x + 0.5) * TILE; scene.player.y = (s.y + 0.85) * TILE; scene.safe = { x: scene.player.x, y: scene.player.y }; }
  scene.warp = 1; persist(); updateHud(); chime([392, 523, 659, 784, 1047]); burst(p.x, p.y - 10, '#ffe07a', 26);
  openPanel(`${v.name} is calm`, `<p class="storyText">${t.calm}</p><div class="dim">You got ${gift}. ${v.name} thinks better of both spirits. ${lostTowns().filter(q => townCalm(q.id)).length} of ${lostTowns().length} lost towns are calm.</div>`, [{ label: 'Look around', wide: true }]);
}
// Lists one town thing for drawing, with what it needs to know.
function drawTownObj(o, list) {
  const st = townOf(scene.map.town), f = st.f, v = villageDef(o.village), ex = { calm: !!st.done };
  if (o.type === 'glimpse') { ex.person = personDef(v, o.person); if (!ex.person) return; ex.look = v.look; ex.say = Math.hypot(o.px - scene.player.x, o.py - scene.player.y) < 230 ? sayNow(o, scene.loopT) : ''; }
  else if (o.type === 'deed') ex.done = !!f[o.id];
  else if (o.type === 'knot') ex.has = k => !!f[k];
  else if (o.type === 'wdoor') { const a = f['door_' + o.id] && areaAt(scene.map, (o.to || o).x, (o.to || o).y); ex.color = a ? a.color || '#c9b8ff' : null; }
  else if (o.type === 'rubble') { Object.assign(ex, nextRubble(o, scene.sec)); const P = getStyle().palette; ex.color = P.wall; ex.top = P.wallTop; }
  else if (o.type === 'dial') ex.clock = scene.map.loop ? scene.loopT / scene.map.loop : 0.1;
  list.push({ x: o.px, y: o.py + 10, f: () => drawTownThing(ctx, o, o.px, o.py, time, ex) });
}
// ----- people on the road -----
function travelerPanel(o) {
  const pr = travelerDef(o.traveler), ch = curChar(), btns = []; if (!pr) return; w3got('met')[pr.id] = 1;
  for (const q of trailQuests()) {
    const st = questState(q.id), done = st && st.state === 'done'; if (done) continue;
    if (q.kind === 'carry' && q.to === pr.id && st) btns.push({ label: `Hand over: ${q.name}<small>Reward: ${rewardText(q)}</small>`, wide: true, fn: () => finishQuest(q) });
    if (q.traveler !== pr.id) continue;
    if (!st) btns.push({ label: `Quest: ${q.name}<small>${q.text} Reward: ${rewardText(q)}.</small>`, wide: true, fn: () => { (save.quests = save.quests || {})[q.id] = { state: 'active', n: 0, ok: q.kind === 'seek' && !!w3got('seen')[q.target] }; persist(); closePanel(); chime([659, 880]); toast(`Quest taken: ${q.name}. The Map button shows your quests.`, 3000); } });
    else if (q.kind !== 'carry') { const ready = questReady(q); btns.push({ label: `${ready ? 'Finish' : 'In progress'}: ${q.name}<small>${questProgress(q)}</small>`, wide: true, disabled: !ready, fn: () => finishQuest(q) }); }
  }
  if (pr.game) btns.push({ label: `Play: ${((WD().games || {})[pr.game] || {}).name || 'a game'}`, wide: true, fn: () => { closePanel(); gamePanel(pr.game, pr.game + '_' + pr.id, o); } });
  btns.push({ label: 'Goodbye' }); persist();
  openPanel(`${pr.name} the ${pr.job}`, `${(pr.lines || {})[ch.side] || ''}${pr.tip ? `<div class="advice">${pr.tip}</div>` : ''}`, btns);
}
function travelerMark(o) {
  let m = ''; for (const q of trailQuests()) { const st = questState(q.id); if (st && st.state === 'active' && ((q.kind === 'carry' && q.to === o.traveler) || (q.kind !== 'carry' && q.traveler === o.traveler && questReady(q)))) return '?'; if (!st && q.traveler === o.traveler) m = '!'; } return m;
}
// ----- locked passes -----
const lockOpen = o => o.side ? !!w3().short : !!(o.needs && save.best[o.needs]);
function lockWhy(o) {
  if (o.look === 'chains') return TL('chains');
  if (o.side) return `This shortcut is barred from the other side. Walk around to ${landName(o.side)} and you can open it for good.`;
  const a = D.adventures.find(x => x.id === o.needs), e = a && D.maps.world.objects.find(q => q.type === 'entrance' && q.adv === a.id); let near = '', bd = 1e9;
  if (e) for (const v of D.maps.world.villages) { const d = Math.hypot((v.x0 + v.x1) / 2 - e.x, (v.y0 + v.y1) / 2 - e.y); if (d < bd) { bd = d; near = (villageDef(v.id) || {}).name; } }
  return `The pass is shut. It opens when you finish ${a ? a.name : 'the adventure before it'}${near ? `, near ${near}` : ''}.`;
}
function touchLock(o) { if (o.side && landAt(Math.floor(scene.player.x / TILE), Math.floor(scene.player.y / TILE)) === o.side) { w3().short = 1; o.gone = true; persist(); burst(o.px, o.py, '#c9a070', 20); chime([330, 440, 659]); toast('You lift the bar. The shortcut home stays open now.', 3400); } else toast(lockWhy(o), 3800); }
// ----- the Map, Quests and Journal panel -----
let logTab = 'map', mapPic = null;
function mapBase(m) {
  if (mapPic && mapPic.m === m) return mapPic.k; const k = document.createElement('canvas'), w = m.tiles[0].length, h = m.tiles.length; k.width = w; k.height = h; const g = k.getContext('2d'), base = { grass: '#7ec46a', path: '#e6d2a0', water: '#5ab0e0', wall: '#6f6f78', tree: '#3f8a4a' }, cols = {};
  for (const b of WD().biomes) cols[b.id] = Object.assign({}, base, (D.themes[b.theme] || {}).colors);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = cols[landAt(x, y, m)], ch = m.tiles[y][x]; g.fillStyle = !c ? '#3a2850' : ch === '#' ? darken(mixTo(c.wall, c.grass), 0.12) : ch === '~' ? c.water : ch === '=' ? '#f6e6b8' : ch === 'T' ? c.tree : ch === '"' ? darken(c.grass, 0.12) : c.grass; g.fillRect(x, y, 1, 1); }
  mapPic = { m, k }; return k;
}
const mixTo = (a, b) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), q = p(b); return '#' + p(a).map((v, i) => Math.round(v * 0.55 + q[i] * 0.45).toString(16).padStart(2, '0')).join(''); };
function drawWorldMap(cv, all) {
  const m = D.maps.world; if (!cv || !m) return; const K = 4, w = m.tiles[0].length, h = m.tiles.length; cv.width = w * K; cv.height = h * K;
  const g = cv.getContext('2d'), see = (x, y) => all || seenAt(x, y); g.fillStyle = '#e8d8b0'; g.fillRect(0, 0, w * K, h * K);
  g.strokeStyle = 'rgba(120,90,50,0.16)'; g.lineWidth = 2; for (let i = 0; i < 60; i++) { const x = (i * 337) % (w * K), y = (i * 211) % (h * K); g.beginPath(); g.arc(x, y, 10 + i % 5 * 5, 3.5, 5.9); g.stroke(); }
  g.imageSmoothingEnabled = false; const base = mapBase(m); for (let y = 0; y < h; y += FOG) for (let x = 0; x < w; x += FOG) if (see(x, y)) g.drawImage(base, x, y, FOG, FOG, x * K, y * K, FOG * K, FOG * K);
  const ring = (x, y, r, c, o = '#241a2a') => { g.beginPath(); g.arc((x + 0.5) * K, (y + 0.5) * K, r, 0, 6.283); g.fillStyle = c; g.fill(); g.lineWidth = 3; g.strokeStyle = o; g.stroke(); };
  const txt = (t, x, y, s, c = '#fff') => { g.font = `800 ${s}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = s * 0.28; g.strokeStyle = '#241a2a'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  if (m.castle) { const X = m.castle.x * K, Y = m.castle.y * K; for (const q of m.captains || []) { g.setLineDash([14, 9]); g.lineWidth = 6; g.strokeStyle = 'rgba(45,28,70,0.75)'; g.beginPath(); g.moveTo(X, Y); g.lineTo(q.x * K, q.y * K); g.stroke(); g.setLineDash([]); } g.save(); g.translate(X, Y + 30); drawCastle(g, 0, 0, 3.1, 1); g.restore(); txt('The castle', X, Y + 66, 30, '#ffe9a0'); }
  for (const o of m.objects) {
    if (!see(o.x, o.y)) continue; const X = (o.x + 0.5) * K, Y = (o.y + 0.5) * K;
    if (o.type === 'stone') ring(o.x, o.y, 9, (save.stones || {})[o.id] ? '#6fe0ff' : '#9a9fae');
    else if (o.type === 'entrance') { const b = save.best[o.adv]; ring(o.x, o.y, 11, b ? AWARD_COLORS[(b.rank || '').toLowerCase()] || '#ffffff' : '#a64dff', b ? '#241a2a' : '#fff'); }
    else if (o.type === 'crack') ring(o.x, o.y, 6, '#d9c2f0', '#7b3fd0');
    else if (o.type === 'tunnel' && o.look !== 'rip') ring(o.x, o.y, 9, '#2a2230', '#ffd76a');
    else if (o.type === 'camp') { g.beginPath(); g.moveTo(X, Y - 15); g.quadraticCurveTo(X + 13, Y, X, Y + 9); g.quadraticCurveTo(X - 13, Y, X, Y - 15); g.fillStyle = '#ff8a2a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#241a2a'; g.stroke(); }
    else if (o.type === 'find' && w3got('finds')[o.id]) ring(o.x, o.y, 7, '#ffe14a');
    else if (o.type === 'npc' && o.traveler) { const mk = w3got('met')[o.traveler] ? travelerMark(o) : ''; if (mk) txt(mk, X, Y + 10, 34, mk === '?' ? '#8fe6ff' : '#ffd84a'); }
    else if (o.type === 'lost') { g.beginPath(); g.ellipse(X, Y, 15, 30, 0, 0, 6.283); g.fillStyle = '#5a2090'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#d9a2ff'; g.stroke(); txt(((villageDef(o.id) || {}).name || '') + (townCalm(o.id) ? ' ✓' : ''), X, Y + 62, 27, '#e8ccff'); }
  }
  for (const o of m.objects) if (o.type === 'barrier' && !lockOpen(o) && see(o.x, o.y)) { const X = (o.x + 0.5) * K, Y = (o.y + 0.5) * K; g.beginPath(); g.arc(X, Y - 13, 9, 3.14, 0); g.lineWidth = 11; g.strokeStyle = '#241a2a'; g.stroke(); g.lineWidth = 5; g.strokeStyle = '#ddd'; g.stroke(); g.beginPath(); g.roundRect(X - 17, Y - 13, 34, 30, 6); g.fillStyle = '#d6402f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#241a2a'; g.stroke(); txt(o.n, X, Y + 11, 23); }
  for (const v of m.villages || []) { const x = (v.x0 + v.x1) / 2, y = (v.y0 + v.y1) / 2; if (see(x, y)) { const X = x * K, Y = y * K; for (const [a, b, s] of [[-18, 6, 13], [18, 8, 12], [0, -4, 16]]) { g.fillStyle = '#f3e3c2'; g.strokeStyle = '#241a2a'; g.lineWidth = 3; g.fillRect(X + a - s, Y + b - s * 0.2, s * 2, s); g.strokeRect(X + a - s, Y + b - s * 0.2, s * 2, s); g.beginPath(); g.moveTo(X + a - s * 1.3, Y + b - s * 0.2); g.lineTo(X + a, Y + b - s * 1.3); g.lineTo(X + a + s * 1.3, Y + b - s * 0.2); g.closePath(); g.fillStyle = ((villageDef(v.id) || {}).look || {}).cloak || '#c0453a'; g.fill(); g.stroke(); } txt((villageDef(v.id) || {}).name || v.id, X, Y + 47, 31); } }
  const at = scene && scene.map === m ? { x: scene.player.x / TILE, y: scene.player.y / TILE } : scene && (scene.map.back && !scene.map.back.map && scene.map.back) || (scene && scene.map.ends && scene.map.ends.a) || (scene && scene.map.inside && (m.lost || []).find(q => q.id === scene.map.inside)) || m.start; ring(at.x - 0.5, at.y - 0.5, 13, '#ffffff', '#e0263c');
}
function questLog(tab) {
  logTab = tab || logTab; const body = document.createElement('div'), add = t => body.insertAdjacentHTML('beforeend', t), S = w3(), Q = allQuests(), act = Q.filter(q => (questState(q.id) || {}).state === 'active'), done = Q.filter(q => (questState(q.id) || {}).state === 'done');
  body.append(tabRow([['map', 'Map'], ['quests', `Quests${act.length ? ` (${act.length})` : ''}`], ['journal', 'Journal']], logTab, t => questLog(t)));
  if (logTab === 'map') {
    const k = document.createElement('canvas'); k.className = 'wmap'; k.onclick = () => { const big = k.classList.toggle('big'); if (big) { const r = k.parentElement, w = D.maps.world, p = scene.map === w ? scene.player : { x: w.start.x * TILE, y: w.start.y * TILE }, bx = k.parentElement; bx.scrollLeft = p.x / (w.tiles[0].length * TILE) * k.offsetWidth - bx.clientWidth / 2; bx.scrollTop = p.y / (w.tiles.length * TILE) * k.offsetHeight - bx.clientHeight / 2; } };
    const box = document.createElement('div'); box.className = 'wmapBox'; box.append(k); body.append(box);
    const shut = D.maps.world.objects.filter(o => o.type === 'barrier' && !lockOpen(o) && seenAt(o.x, o.y)).sort((a, b) => (a.n === 'S' ? 99 : a.n) - (b.n === 'S' ? 99 : b.n));
    add(`<div class="dim">Tap the map to look closer. White dot: you. Purple: levels. Dots with gold, silver or bronze: your medals. Dark with gold: roads through the rock.</div>${shut.map(o => `<div style="margin-top:4px"><b>Lock ${o.n}.</b> ${lockWhy(o)}</div>`).join('')}`); drawWorldMap(k);
  } else if (logTab === 'quests') {
    const row = q => { const v = villageDef(q.village), g = personDef(v, q.giver), tr = q.traveler && travelerDef(q.traveler); return `<div style="margin-top:6px"><b>${q.name}</b> · from ${tr ? tr.name : v ? `${g ? g.name : '?'} in ${townNow(v)}` : prof().name}${q.spirit ? ` · ${spiritName(q.spirit)} only` : ''}<div class="dim">${q.text}</div><div>${questReady(q) && !['deliver', 'carry'].includes(q.kind) ? '<b>Ready.</b> ' : ''}${questProgress(q)}</div></div>`; };
    const vs = WD().villages.filter(v => (S.stones || save.stones || {})[v.id] || (save.rep || {})[v.id] || Q.some(q => q.village === v.id && questState(q.id)));
    add((act.length ? act.map(row).join('') : 'No quests yet. Look for a <b>!</b> over a hooded head, in villages and beside the roads.') + (done.length ? `<div class="dim" style="margin-top:8px">Done: ${done.map(q => q.name).join(', ')}</div>` : '') + (vs.length ? `<div class="dim" style="margin-top:8px">${vs.map(v => `${v.name} ${feelLine(v)}`).join('<br>')}</div>` : ''));
  } else {
    const LT = lostTowns(); if (LT.length) add(`<h3 class="jh">Lost towns, ${LT.filter(v => townCalm(v.id)).length} of ${LT.length} calm</h3>${LT.map(v => { const q = townOf(v.id), l = (D.maps.world.objects.find(o => o.type === 'lost' && o.id === v.id)), seen = q.key || (l && seenAt(l.x, l.y)); return `<div style="margin-top:3px"><b>${seen ? v.name : '???'}</b> <span class="dim">${q.done ? 'Calm. The inn and the shop are open inside the tear.' : q.key ? `Step into the tear where it stood. ${v.town.hint}` : seen ? `Talk to ${personDef(v, v.town.elder).name}, the elder, in ${(villageDef(v.now) || {}).name}.` : 'Not found yet.'}</span></div>`; }).join('')}`);
    const F = w3got('finds'), M = w3got('myths'), G = w3got('games'), chests = [...Object.values(D.maps)].flatMap(m => (m && m.objects || []).filter(o => o.type === 'cache')), n = o => Object.keys(o).length, digs = Object.values(D.maps).flatMap(m => (m && m.objects || []).filter(o => o.type === 'dig')).length;
    add(`<div class="dim">Trail chests ${n(w3got('caches'))} of ${chests.length} · Buried treasure ${n(w3got('digs'))} of ${digs}</div><h3 class="jh">Creatures of legend, ${n(M)} of ${WD().myths.length}</h3>`); const box = document.createElement('div'); box.className = 'mythRow';
    for (const d of WD().myths) { const c = document.createElement('button'), k = document.createElement('canvas'), g = k.getContext('2d'); k.width = 176; k.height = 160; g.scale(2, 2); c.type = 'button'; const met = M[d.id]; drawMythIn(g, d, 42, 74, d.id === 'dunestrider' ? 0.7 : 0.85, 1.3); if (!met) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0c0a18'; g.fillRect(0, 0, 176, 160); } c.append(k, met ? d.name : '???'); c.onclick = () => { beep(520, 0.05); openPanel(met ? d.name : 'Not met yet', met ? `<p class="storyText">${d.text}</p>` : `Something lives in ${landName(d.land)}. When you feel watched, stand very still.`, [{ label: 'Back', wide: true, fn: () => questLog('journal') }]); }; box.append(c); }
    body.append(box); add(`<h3 class="jh">Discoveries, ${n(F)} of ${WD().finds.length}</h3>`); const fb = document.createElement('div'); fb.className = 'chips'; for (const d of WD().finds) if (F[d.id]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chipBtn'; b.textContent = d.name; b.onclick = () => openPanel(d.name, `<p class="storyText">${d.text}</p>`, [{ label: 'Back', wide: true, fn: () => questLog('journal') }]); fb.append(b); } body.append(fb); if (!n(F)) add('<div class="dim">Nothing yet. Strange things stand a little way off the roads.</div>');
    if (n(G)) add(`<h3 class="jh">Trail games won</h3>${Object.entries(G).map(([id, b]) => `<div>${((WD().games || {})[id.split('_')[0]] || {}).name || id}: ${b.t ? `best ${b.t.toFixed(1)} s` : `${b.n} win${b.n > 1 ? 's' : ''}`}</div>`).join('')}`);
  }
  openPanel({ map: 'The world', quests: 'Quests', journal: 'Journal' }[logTab], body, [{ label: 'Close', wide: true }]);
}
const townNow = v => v.now && villageDef(v.now) ? `${villageDef(v.now).name} (from ${v.name})` : v.name;
$('questBtn').onclick = () => { if (mode === 'world' && !input.locked && D.world) { beep(520, 0.05); questLog(); } };
window.addEventListener('keydown', e => { if ((e.code === 'KeyL' || e.code === 'KeyM') && mode === 'world' && !input.locked && D.world) questLog(e.code === 'KeyM' ? 'map' : 'quests'); });

// ---------- Professor Notaboy: two boys in one long coat, sharing true advice ----------
// Everything he says, teaches, asks for and gives is in world.json under "professor" (Studio: Professor tab).
const prof = () => WD().professor || { boys: [], tips: [], quests: [], spots: {}, chatter: [], nervous: [], gags: [] };
const allQuests = () => [...WD().quests, ...prof().quests, ...(WD().trailQuests || [])];
const profSave = () => (save.prof = save.prof || { heard: {}, met: false, hush: false });
const PROF_WHEN = { egg: () => !save.creatures.length, baby: () => save.creatures.some(c => c.stage === 'baby'), adult: () => save.creatures.some(c => c.stage === 'adult'), two: () => save.creatures.length > 1 };
const profOk = q => !q.when || !PROF_WHEN[q.when] || PROF_WHEN[q.when]();
const profTips = place => prof().tips.filter(q => q.where === place && profOk(q));
const profNew = place => profTips(place).find(q => !profSave().heard[q.id]);
const profOffer = place => prof().quests.find(q => q.where === place && !questState(q.id));
const profReady = () => prof().quests.find(q => questReady(q));
const profObj = () => scene && scene.objs.find(o => o.type === 'prof' && !o.gone);
// In the garden the shield is only useful near him, so that is the only time its button shows there.
const shieldHere = () => { const o = scene && scene.kind === 'garden' && curChar().side === 'light' && profObj(); return !!o && Math.hypot(o.px - scene.player.x, o.py - scene.player.y) < 90; };
// The numbers in his advice are read from the real rules, so they stay right when the Studio changes them.
function profFill(s) {
  const B = D.balance, C = B.companion, pct = v => Math.round(v * 100) + '%', T = { baby: D.creatures.base.babyName, perVisit: B.care.perVisit, growth: D.creatures.evolution.growthNeeded, visits: B.care.minVisits, typeMin: D.creatures.evolution.typeMin, forms: Object.keys(D.creatures.forms).length, light: spiritName('light'), dark: spiritName('dark'), runPct: pct(C.runSpeed - 1), lightHearts: C.lightHearts, darkPct: pct(C.darkEnemySlow), neutralX: C.neutralEnemyCoins ?? 2, cheerWait: B.race.cheerCooldown, need: ((D.items.areas || [])[0] || {}).need };
  return String(s || '').replace(/\{(\w+)\}/g, (m, k) => T[k] != null ? T[k] : m);
}
// He is only ever in one place, never on every visit, and never where he would block the way.
function placeProf(place) {
  scene.objs = scene.objs.filter(o => o.type !== 'prof'); if (scene.all) scene.all = scene.all.filter(o => o.type !== 'prof' || (scene.allSet.delete(o), false)); if (!place || !D.world || !WD().professor) return;
  const P = prof(), S = profSave(), fresh = profNew(place) || profOffer(place), sure = !S.met || (profReady() && !place.startsWith('adv:')) || prof().quests.some(q => q.where === place && (questState(q.id) || {}).state === 'active');
  if (place.startsWith('adv:') && !fresh) return;
  if (!sure && Math.random() > (fresh ? P.often : P.again)) return;
  const at = profSpot(place); if (!at) return;
  const o = makeObj({ type: 'prof', x: at.x, y: at.y }); Object.assign(o, { st: 'stand', t: 0, wait: 0, place, nerv: 3 + Math.random() * 4 }); scene.objs.push(o);
  for (const e of scene.objs) if (e.type === 'enemy' && scene.map.world && Math.hypot(e.px - o.px, e.py - o.py) < 5 * TILE) e.gone = true; // a quiet spot to talk
}
function profSpot(place) {
  const loose = ['enemy', 'coin', 'food', 'animal', 'heal', 'treat', 'power', 'egg']; // things you just walk over: only their own tile is taken
  const free = (x, y) => (scene.side ? '.,d' : '.,').includes(tileAt(x, y)) && !solidObjAt(x, y) && !scene.objs.some(o => !o.gone && (loose.includes(o.type) ? o.tx === x && o.ty === y : Math.abs(o.tx - x) < 2 && Math.abs(o.ty - y) < 2));
  const set = (prof().spots || {})[place];
  if (set) return pick(set.filter(q => free(q.x, q.y))) || null;
  const s = scene.map.start, ok = [];
  for (let y = s.y - 3; y <= s.y + 3; y++) for (let x = s.x - 6; x <= s.x + 6; x++) {
    if (!free(x, y) || Math.hypot(x - s.x, y - s.y) < 2) continue;
    if (scene.side && !(y === s.y && tileAt(x, y + 1) === '#' && '.,d'.includes(tileAt(x, y - 1)) && [...Array(Math.abs(x - s.x))].every((_, i) => { const q = s.x + Math.sign(x - s.x) * i; return '.,d'.includes(tileAt(q, y)) && tileAt(q, y + 1) === '#'; }))) continue;
    ok.push({ x, y, d: Math.hypot(x - s.x, y - s.y) });
  }
  return ok.sort((a, b) => a.d - b.d)[0] || null;
}
// Two mumbling voices and a giggle, made from blips.
function profBabble(n = 9) {
  for (let i = 0; i < n; i++) setTimeout(() => beep((i % 3 ? 330 : 470) + Math.random() * 90, 0.07, 'triangle', 0.035), i * 75 + (i % 2) * 22);
  for (let i = 0; i < 4; i++) setTimeout(() => beep(820 - i * 55, 0.05, 'sine', 0.03), n * 75 + 120 + i * 70);
}
function profTalk(text) {
  const B = prof().boys;
  return profFill(text).split('\n').map(l => { const m = l.match(/^\s*([AB]):\s*(.*)$/); if (!m) return `<div>${l}</div>`; const i = m[1] === 'A' ? 0 : 1; return `<div class="boy${i ? ' low' : ''}" style="color:${(B[i] || {}).voice || '#fff'}">${m[2]}</div>`; }).join('');
}
function profGive(g) { const it = g && itemById(g.item) || g && seedDef(g.item); if (!it) return ''; save.bag[g.item] = (save.bag[g.item] || 0) + (g.count || 1); return `${it.name}${g.count > 1 ? ' ×' + g.count : ''}`; }
function profPanel(o, tip, again) {
  const P = prof(), S = profSave(), btns = []; S.met = true;
  if (!tip) tip = profNew(o.place);
  let body, got = '';
  if (tip) {
    if (!S.heard[tip.id]) { S.heard[tip.id] = 1; got = profGive(tip.gift); }
    body = profTalk(tip.talk) + `<div class="advice">${profFill(tip.advice)}</div>` + (got ? `<div><b>He hands you: ${got}.</b></div>` : '');
  } else body = profTalk(pick(P.chatter) || 'A: Hmm.');
  persist(); updateHud(); profBabble();
  for (const q of P.quests) {
    const st = questState(q.id); if (st && st.state === 'done') continue;
    if (st) { const ok = questReady(q); btns.push({ label: `${ok ? 'Finish' : 'In progress'}: ${q.name}<small>${questProgress(q)}</small>`, wide: true, disabled: !ok, fn: () => finishQuest(q) }); }
    else if (q.where === o.place) btns.push({ label: `Quest: ${q.name}<small>${q.text}</small>`, wide: true, fn: () => profQuest(q, o) });
  }
  if (profNew(o.place)) btns.push({ label: 'Anything else?', fn: () => profPanel(o) });
  const old = profTips(o.place).filter(q => S.heard[q.id] && q !== tip); if (old.length) btns.push({ label: 'Remind me about…', fn: () => profRemind(o, old) });
  btns.push({ label: 'Goodbye' });
  openPanel(P.name, body, btns);
}
function profRemind(o, list) { openPanel('Remind me about…', '', [...list.map(q => ({ label: q.title, fn: () => profPanel(o, q) })), { label: 'Never mind', wide: true }]); }
function profQuest(q, o) {
  profBabble(6);
  openPanel(q.name, profTalk(q.talk) + `<div class="advice">${q.text}</div><div><b>Reward: ${rewardText(q)}</b></div>`, [
    { label: 'Accept', fn: () => { (save.quests = save.quests || {})[q.id] = { state: 'active', n: 0 }; persist(); closePanel(); chime([659, 880]); toast(`Quest taken: ${q.name}. The Map button shows what to do.`, 3200); } },
    { label: 'Not now', fn: closePanel }]);
}
// The light shield dazzles them: wobble, fall, heap, scramble, and back up as if nothing happened. You can walk around the whole time.
const PROF_GAG = [['wobble', 0.6], ['fall', 0.4], ['heap', 2], ['scramble', 1.5], ['pose', 1.5]];
function dazzleProf(o) {
  const G = prof().gags; if (!G.length) return;
  o.gi = o.gi == null ? Math.floor(Math.random() * G.length) : (o.gi + 1) % G.length; o.gag = G[o.gi];
  o.st = 'wobble'; o.t = 0; o.say = o.gag.hit; o.swapNext = !o.swap && Math.random() < 0.25;
  beep(900, 0.3, 'triangle', 0.05); setTimeout(() => beep(1150, 0.25, 'triangle', 0.05), 90);
}
function updateProf(dt) {
  const o = profObj(), sh = !shieldHere() && scene.kind === 'garden'; if (scene.kind === 'garden' && $('btnC').hidden !== sh) $('btnC').hidden = sh;
  if (!o) return;
  const p = scene.player, d = Math.hypot(o.px - p.x, o.py - (p.y - 7)); o.t += dt; if (o.wait > 0) o.wait -= dt; if (o.sayT > 0) { o.sayT -= dt; if (o.sayT <= 0 && o.st === 'stand') o.say = ''; }
  if (o.st === 'stand') {
    if (scene.shieldT > 0 && d < D.balance.combat.glowRadius && o.wait <= 0) return dazzleProf(o);
    o.nervous = curChar().side === 'dark' && d < 70;
    if (o.nervous) { o.nerv -= dt; if (o.nerv <= 0 && prof().nervous.length) { o.nerv = 14 + Math.random() * 8; o.say = pick(prof().nervous); o.sayT = 2.4; profBabble(3); } }
    return;
  }
  const i = PROF_GAG.findIndex(g => g[0] === o.st); if (o.t < PROF_GAG[i][1]) return;
  o.t = 0; const nx = PROF_GAG[i + 1];
  if (!nx) {
    o.st = 'stand'; o.say = ''; o.wait = prof().gagWait || 10; const S = profSave();
    if (!S.hush) { S.hush = true; const got = profGive(prof().hushGift); persist(); if (got) { o.say = prof().hushLine; o.sayT = 3; chime([784, 1047]); toast(`${prof().name} slips you a ${got}.`, 2600); } }
    return;
  }
  o.st = nx[0];
  if (o.st === 'fall') { o.say = ''; beep(500, 0.35, 'sawtooth', 0.03); }
  if (o.st === 'heap') { o.say = o.gag.heap; beep(95, 0.2, 'square', 0.06); burst(o.px, o.py + 6, '#efe6d2', 14); }
  if (o.st === 'scramble') { o.say = o.gag.hurry || ''; o.swap = o.swapNext; profBabble(12); }
  if (o.st === 'pose') { o.say = o.swap ? prof().swapLine || o.gag.after : o.gag.after; chime([392, 523]); }
}
function drawProf(o) {
  const g = PROF_GAG.find(q => q[0] === o.st), ready = profReady(), mark = ready ? '?' : profOffer(o.place) ? '!' : profNew(o.place) ? '…' : '';
  drawProfessor(ctx, o.px, o.py, time, { P: prof(), st: o.st, k: g ? clamp(o.t / g[1], 0, 1) : 0, swap: o.swap, nervous: o.nervous, talking: !!o.say, mark: o.say || (scene.near && scene.near.o === o) ? '' : mark });
  if (o.say) drawBubble(ctx, o.say, o.px + (o.st === 'heap' ? 8 : 0), o.py - (o.st === 'heap' ? 16 : o.st === 'scramble' ? 24 : 42));
}

// ---------- growing the garden ----------
const BUILDER_WORD = { light: 'light (angel)', dark: 'dark (devil)', neutral: 'neutral' };
function sitePanel(o) {
  const a = areaDef(o.area); if (!a || !D.maps[a.map]) { toast('Nothing can be built here yet.'); return; }
  if (save.built[a.id]) { enterMap(a.map); persist(); return; }
  const md = matDef(a.material) || { name: 'material' }, have = save.bag[a.material] || 0;
  const builders = save.creatures.filter(c => c.stage === 'adult' && !(c.cocoon > 0) && c.form.split('_')[0] === a.builder);
  const pct = v => Math.round((v - 1) * 100) + '%', tn = (a.types || []).map(t => CR.TYPE_NAMES[t].toLowerCase() + 's').join(' and ');
  const body = `${a.about}<div style="margin-top:6px"><b>Needs ${a.need} ${md.name}.</b> You have ${have}.</div>` +
    `<div><b>Needs a builder:</b> a fully evolved ${BUILDER_WORD[a.builder] || a.builder} creature. ${builders.length ? 'You have ' + builders.map(c => c.name).join(', ') + '.' : 'You do not have one yet.'}</div>` +
    `<div class="dim">Once built: creatures can live there, and ${a.align} creatures${tn ? ' and ' + tn : ''} grow ${pct(a.mult)} faster when fed there. ${md.name} is found on adventures, and the shop sells it.</div>`;
  const btns = builders.map(c => ({ icon: creatureIcon(c, 34), wide: true, disabled: have < a.need, label: `Ask ${c.name} to build it<small>${have < a.need ? `${a.need - have} more ${md.name} needed` : `Uses ${a.need} ${md.name}`}</small>`,
    fn: () => { save.bag[a.material] -= a.need; save.built[a.id] = true; persist(); closePanel(); chime([523, 659, 784, 1047, 1319]); burst(o.px, o.py, a.color, 30); toast(`${c.name} builds the way ${a.way === 'up' ? 'up to' : a.way === 'down' ? 'down to' : 'out to'} the ${a.name}! Walk up to it to go there.`, 5200); } }));
  btns.push({ label: 'Not now', wide: true });
  openPanel(`Build site: ${a.name}`, body, btns);
}
function areaBoost(c) {
  const a = (D.items.areas || []).find(x => x.map === scene.id); if (!a) return 1;
  const type = c.stage === 'adult' ? c.form.split('_')[1] : Object.entries(c.aff || {}).sort((x, y) => y[1] - x[1]).filter(e => e[1] > 0).map(e => e[0])[0];
  return sideOf(c) === a.align || (a.types || []).includes(type) ? a.mult : 1;
}
function movePanel(c) {
  const places = [['garden', D.maps.garden.name], ...(D.items.areas || []).filter(a => save.built[a.id] && D.maps[a.map]).map(a => [a.map, a.name])].filter(p => p[0] !== homeOf(c));
  openPanel(`Move ${c.name}`, `${c.name} lives in ${D.maps[homeOf(c)].name}. Where should it live?`, [
    ...places.map(([id, name]) => ({ label: name, wide: true, fn: () => { c.home = id; c.x = null; c._gx = null; persist(); closePanel(); toast(`${c.name} moves to ${name}.`, 2600); } })),
    { label: 'Stay here', wide: true, fn: () => carePanel(c) }]);
}

// ---------- money: the garden shop and the swap arches ----------
let shopTab = 'trip';
function shopPanel(v) {
  const M = D.balance.money, btns = [], nextBag = GD().bags[gear().size + 1], cost = sh => { const c = sh.kind === 'bag' ? (nextBag ? nextBag.price : 0) : sh.price; return v ? priceFor(v, c) : c; }, trip = k => ['boost', 'weapon', 'bag', 'heart'].includes(k);
  for (const sh of (v ? v.shop : D.items.shop) || []) {
    if (v ? sh.kind === 'egg' : trip(sh.kind) !== (shopTab === 'trip')) continue;
    let name, desc, icon, owned = false, why = 'owned', buy;
    if (sh.kind === 'keepsake') { const kd = keepDef(sh.id); if (!kd) continue; name = kd.name; desc = keepText(kd); owned = sh.id in save.keeps; icon = iconCanvas(30, 26, g => drawObject(g, { type: 'keep' }, 13, 13, 0, { def: kd })); buy = () => { save.keeps[sh.id] = null; }; }
    else if (sh.kind === 'food') { const it = itemById(sh.id); if (!it) continue; name = it.name; desc = `Food for your creatures. You have ${save.bag[sh.id] || 0}.`; icon = itemIcon(it, 26); buy = () => { save.bag[sh.id] = (save.bag[sh.id] || 0) + 1; }; }
    else if (sh.kind === 'egg') { name = 'A new egg'; desc = 'Another creature to raise.'; owned = save.creatures.length + (save.eggs || 0) >= (M.maxCreatures || 4); why = 'the garden is full'; icon = iconCanvas(30, 34, g => drawCreature(g, { stage: 'egg', body: D.creatures.base.color }, 17, 30, 1, 0)); buy = () => { save.eggs = (save.eggs || 0) + 1; spawnEgg(); }; }
    else if (sh.kind === 'material') { const md = matDef(sh.id), ar = (D.items.areas || []).find(a => a.material === sh.id); if (!md) continue; name = md.name; desc = `Building material${ar ? ' for the ' + ar.name : ''}. You have ${save.bag[sh.id] || 0}${ar ? ' of ' + ar.need : ''}.`; icon = iconCanvas(26, 24, g => drawObject(g, { type: 'material' }, 12, 11, 0, { def: md })); buy = () => { save.bag[sh.id] = (save.bag[sh.id] || 0) + 1; }; }
    else if (sh.kind === 'seed') { const sd = seedDef(sh.id), fr = sd && itemById(sd.fruit); if (!fr) continue; name = sd.name; desc = `A creature plants it and it grows into a ${fr.name} tree. You have ${save.bag[sh.id] || 0}.`; icon = itemIcon({ icon: 'leaf', color: fr.color }, 26); buy = () => { save.bag[sh.id] = (save.bag[sh.id] || 0) + 1; }; }
    else if (sh.kind === 'boost') { const b = boostDef(sh.id); if (!b) continue; name = b.name; desc = `${b.about}${b.time && b.kind !== 'flash' ? ` Lasts ${b.time} seconds.` : ''} You have ${haveBoost(b.id)} of ${carry()}.`; owned = haveBoost(b.id) >= carry(); why = 'your bag is full'; icon = boostIcon(b, 26); buy = () => addBoost(b.id); }
    else if (sh.kind === 'weapon') { const w = weaponDef(sh.id); if (!w) continue; name = w.name; desc = `A weapon for ${spiritName(w.side)}. ${w.about}`; owned = gear().own.includes(w.id); icon = weaponIcon(w, 26); buy = () => gainWeapon(w, true); }
    else if (sh.kind === 'bag') { name = nextBag ? nextBag.name : 'Bag'; desc = nextBag ? `Carry ${nextBag.carry} of each food and special item. You carry ${carry()} now.` : `You carry ${carry()} of each.`; owned = !nextBag; why = 'you have the biggest one'; icon = iconCanvas(26, 24, g => drawBoost(g, { look: 'pouch', color: '#ffe07a' }, 12, 12)); buy = () => { gear().size++; }; }
    else if (sh.kind === 'heart') { name = 'Heart crystal'; desc = 'One more heart on every adventure, for good.'; owned = !!save.shopHeart || save.hearts >= D.balance.hearts.maxExtra; why = save.shopHeart ? 'owned' : 'you have every heart'; icon = iconCanvas(30, 26, g => drawObject(g, { type: 'crystal' }, 13, 12, 0)); buy = () => { save.shopHeart = true; save.hearts = (save.hearts || 0) + 1; }; }
    else continue;
    btns.push({ icon, wide: true, disabled: owned || save.coins < cost(sh), label: `${name} · ${owned ? why : '● ' + cost(sh)}<small>${desc}</small>`,
      fn: () => { save.coins -= cost(sh); buy(); if (v) addFeeling(v, curChar().side, WD().rules.buyFeeling || 0); persist(); chime([784, 1047]); updateHud(); shopPanel(v); toast(`Bought: ${name}.${sh.kind === 'keepsake' ? ' Place it from the Bag, under Finds.' : sh.kind === 'seed' ? ' Walk up to a creature and choose Plant a seed.' : ''}`, 2800); } });
  }
  btns.push({ label: 'Leave', wide: true });
  if (!v) { const b = document.createElement('div'); b.append(tabRow([['trip', 'For adventures'], ['garden', 'For the garden']], shopTab, t => { shopTab = t; shopPanel(); })); b.insertAdjacentHTML('beforeend', `<b>You have <span class="coin">● ${save.coins}</span> coins.</b><div class="dim">${shopTab === 'trip' ? 'Food and items for you to use. Villages sell more kinds, and weapons.' : 'Garden pieces go to your Bag under Finds, and you place them where you like.'}</div>`); openPanel('Garden shop', b, btns); return; }
  if (v) { const md = moodOf(v); openPanel(`${v.name} market`, `<b>You have <span class="coin">● ${save.coins}</span> coins.</b><div class="dim">${v.name} ${MOOD_WORD[md]} ${curChar().name}${md === 'like' ? ', so prices are lower' : md === 'hate' ? ', so prices are higher' : ''}. Buying here warms them to you a little.</div>`, btns); return; }
}
function swapPanel() {
  const M = D.balance.money, out = (scene.run && scene.run.out) || [];
  const adults = save.creatures.filter(c => c.stage === 'adult' && !(c.cocoon > 0) && c !== scene.buddy);
  let body = `Call a different creature to your side for <span class="coin">● ${M.swap}</span>. You have <span class="coin">● ${save.coins}</span>.<div class="dim">${scene.buddy ? scene.buddy.name + ' goes home safely.' : 'No creature is with you right now.'} The one you call arrives at full health. A creature whose health ran out is resting until your next adventure.</div>`;
  if (!adults.length) body += '<div style="margin-top:6px"><b>You have no other fully evolved creature to call.</b></div>';
  const btns = adults.map(c => { const tired = out.includes(c.id); return { icon: creatureIcon(c, 34), wide: true, disabled: tired || save.coins < M.swap,
    label: `Call ${c.name}${tired ? ' (resting)' : ' · ● ' + M.swap}<small>${CR.companionPerks(D, c).join(' ')}</small>`,
    fn: () => { save.coins -= M.swap; scene.buddy = c; scene.buddyHp = scene.buddyMax; scene.buddyInv = 1; scene.bx = scene.player.x - 12; scene.by = scene.player.y; setBuddyElement(null); unstick(); closePanel(); persist(); updateHud(); chime([523, 659, 880]); toast(`${c.name} arrives at full health.`, 2600); if (balancedBuddy()) elementPanel(0); } }; });
  if (scene.buddy && balancedBuddy()) { const cp = M.changePower ?? 10, el = buddyElement(); btns.unshift({ icon: creatureIcon(scene.buddy, 34), wide: true, disabled: save.coins < cp, label: `Change ${scene.buddy.name}'s power · ● ${cp}<small>${el ? 'It has ' + el.name.toLowerCase() + ' now.' : 'It has no power yet.'} Pick any other element.</small>`, fn: () => { closePanel(); elementPanel(el ? cp : 0); } }); }
  btns.push({ label: 'Not now', wide: true });
  openPanel('Swap arch', body, btns);
}

// ---------- keepsakes in the garden ----------
function keepText(kd) {
  const e = kd.effect || {}, pct = v => Math.round((v - 1) * 100) + '%';
  return e.kind === 'growth' ? `Creatures fed close to it grow ${pct(e.mult)} faster${e.type ? ' from ' + CR.TYPE_NAMES[e.type].toLowerCase() + ' animals' : ''}.`
    : e.kind === 'friend' ? `Creatures near it make friends ${pct(e.mult)} faster.` : 'A decoration. Creatures like to gather around it.';
}
const placedKeeps = () => scene.objs.filter(o => o.type === 'keep' && !o.gone);
function keepBoost(c, it) {
  let m = 1;
  for (const o of placedKeeps()) { const e = keepDef(o.id).effect || {}; if (e.kind === 'growth' && (!e.type || e.type === it.type) && Math.hypot(o.px - c.x, o.py - c.y) < D.balance.keepsakes.radius) m *= e.mult; }
  return m;
}
function placeKeep(id) {
  const p = scene.player, tx = Math.floor(p.x / TILE), ty = Math.floor((p.y - 4) / TILE), kd = keepDef(id);
  if (scene.kind !== 'garden') { toast('Keepsakes can only be placed in the garden.'); return; }
  if (tileSolid(tileAt(tx, ty), false) || scene.objs.some(o => !o.gone && o.tx === tx && o.ty === ty)) { toast('There is no room on this spot. Stand on open ground.'); return; }
  for (const o of scene.objs) if (o.type === 'keep' && o.id === id) o.gone = true;
  save.keeps[id] = { x: tx, y: ty, map: scene.id }; scene.objs.push(makeObj({ type: 'keep', id, x: tx, y: ty })); persist();
  burst((tx + 0.5) * TILE, (ty + 0.5) * TILE, kd.color, 12); chime([659, 880]); closePanel(); toast(`${kd.name} placed. ${keepText(kd)}`, 3600);
}
function keepsPanel() {
  const own = Object.keys(save.keeps).map(keepDef).filter(Boolean), inGarden = scene.kind === 'garden';
  const btns = own.map(kd => ({ icon: iconCanvas(30, 26, g => drawObject(g, { type: 'keep' }, 13, 13, 0, { def: kd })), wide: true,
    label: `${kd.name}${save.keeps[kd.id] ? ` (in ${(D.maps[save.keeps[kd.id].map || 'garden'] || {}).name || 'the garden'})` : ''}<small>${keepText(kd)}${inGarden ? ' Tap to place it where you stand.' : ''}</small>`, fn: () => inGarden ? placeKeep(kd.id) : keepsPanel() }));
  btns.push({ label: 'Back', fn: bagPanel, wide: true });
  openPanel('Keepsakes', own.length ? (inGarden ? 'Stand where you want one, then choose it. Choosing one that is already out moves it. Walk up to a placed keepsake to put it away.' : 'You can place these when you are back in the garden.') : 'None yet. Some are hidden in the adventures, and the garden shop sells others.', btns);
}

// Choose who comes along. Only fully evolved creatures can leave the garden.
function portalPanel(to) {
  const a = D.adventures.find(x => x.id === to) || advOf(to);
  if (!a) { toast('This arch does not lead anywhere yet.'); return; }
  const ch = curChar(), adults = save.creatures.filter(c => c.stage === 'adult' && !(c.cocoon > 0));
  const need = a.requires === 'creature', best = save.best[a.id];
  let body = `${a.about || 'Explore to find food and animals for your creatures.'}` +
    `<div class="dim">${a.sections.length} section${a.sections.length === 1 ? '' : 's'}. ${freeSwitches(levelNo(a.sections[0]))} free spirit switches in each level, then each one costs points. Finish under ${fmtTime(a.parTime)} for a time bonus.</div>` +
    `<div style="margin-top:4px"><b>Best: ${best ? `${best.score} points (${best.rank}), ${fmtTime(best.time)}, ${best.switches} switches` : 'not finished yet'}</b></div>` +
    `<div class="dim">You are going in as ${ch.name} (${sideWord(ch)}).</div>`;
  if (a.next) {
    const seen = save.paths[a.id] || {}, nm = k => { const n = D.adventures.find(x => x.id === a.next[k]); return n ? (seen[k] ? `${n.name} ✓` : '???') : null; };
    body += `<div class="dim">Where it leads depends on how long you play as each spirit. Light: ${nm('light')} · Even: ${nm('tie')} · Dark: ${nm('dark')}</div>`;
  }
  if (need) body += `<div style="margin-top:6px"><b>This place needs a fully evolved creature at your side.</b>${adults.length ? '' : ' None of yours has evolved yet. Keep caring for one until it changes.'}</div>`;
  else body += `<div class="dim">${adults.length ? 'A creature is never required. It reaches side areas, clears obstacles that hide prizes, and makes the way a little easier.' : 'Once a creature has fully evolved, it can come with you and help. None is ever required.'}</div>`;
  const go = c => () => { closePanel(); delete save.cp[a.id]; persist(); enterMap(a.sections[0], false, c); if (c) setTimeout(() => toast(`${c.name} is with you. ${CR.companionPerks(D, c).join(' ')}`, 5000), 1200); };
  // a saved place from the last golden arch reached
  const cp = save.cp[a.id], cpAdv = cp && D.maps[cp.map] && advOf(cp.map), btns = [];
  if (cpAdv) {
    const cb = cp.buddy && save.creatures.find(c => c.id === cp.buddy && c.stage === 'adult' && !(c.cocoon > 0));
    body += `<div style="margin-top:6px"><b>You have a saved place: ${cpAdv.name}, ${D.maps[cp.map].name} (level ${levelNo(cp.map)}).</b> Score ${cp.run.score}, ${cp.hearts} heart${cp.hearts === 1 ? '' : 's'}, ${fmtTime(cp.run.time)} so far.</div>`;
    btns.push({ label: `Continue where you left off<small>${D.maps[cp.map].name}${cb ? ' with ' + cb.name : cp.buddy ? ' (your companion is no longer available)' : ''}</small>`, wide: true,
      fn: () => { closePanel(); persist(); enterMap(cp.map, false, cb || null, { ...cp.run }); } });
  }
  const fromStart = cpAdv ? '<small>From the beginning. This clears the saved place.</small>' : '';
  btns.push(...adults.map(c => ({ icon: creatureIcon(c, 34), label: `Bring ${c.name}<small>${CR.companionPerks(D, c).join(' ')}${cpAdv ? ' From the beginning.' : ''}</small>`, wide: true, fn: go(c) })));
  if (!need) btns.push({ label: (cpAdv ? 'Start from the beginning' : adults.length ? 'Go alone' : 'Enter') + (adults.length && cpAdv ? ' alone' : '') + fromStart, fn: go(null) });
  for (const k of ['light', 'tie', 'dark']) { const n = a.next && D.adventures.find(x => x.id === a.next[k]); if (n && save.unlocked[n.id]) btns.push({ label: `Go straight to ${n.name}<small>${save.best[n.id] ? 'Best ' + save.best[n.id].score : 'Reached, not finished'}</small>`, fn: () => portalPanel(n.id) }); }
  btns.push({ label: 'Stay' });
  openPanel(a.name, body, btns);
}

// The golden arch at the end of a section.
function exitPanel() {
  const a = scene.adv, r = scene.run;
  if (!a || !r) { leaveToGarden(); return; }
  const i = a.sections.indexOf(scene.id), next = a.sections[i + 1];
  if (!next) { finishRun(); return; }
  openPanel(`${scene.map.name} cleared`, `Section ${i + 1} of ${a.sections.length} done. Your score, time, both spirits' hearts and switches carry on.<div class="dim">Next: ${D.maps[next].name}. Going home now keeps what you found, but the run is not scored.</div>`, [
    { label: 'Continue', fn: () => { closePanel(); r.hearts = scene.hearts; r.hps = [...scene.hps]; r.found += scene.found; r.buddyHp = scene.buddyHp; r.power = scene.power; r.bEl = scene.bEl; setCheckpoint(next, r, scene.hearts, scene.buddy); enterMap(next, false, scene.buddy, r); toast('Your place is saved here.', 2200); } },
    { label: 'Go home', fn: () => { closePanel(); leaveToGarden(); } },
    { label: 'Stay here', wide: true }]);
}
function finishRun() {
  const a = scene.adv, r = scene.run, S = D.balance.score;
  const heartPts = Math.round(scene.hps.reduce((x, y) => x + Math.max(0, y), 0) * S.heart / scene.hps.length), timePts = Math.max(0, Math.round((a.parTime - r.time) * S.timePoint));
  const over = r.over || 0, pen = over * S.switchPenalty;
  const total = Math.max(0, r.score + heartPts + timePts - pen);
  const rank = total >= a.ranks.gold ? 'Gold' : total >= a.ranks.silver ? 'Silver' : total >= a.ranks.bronze ? 'Bronze' : 'No medal';
  const old = save.best[a.id], isBest = !old || total > old.score;
  if (isBest) save.best[a.id] = { score: total, time: Math.round(r.time), switches: r.switches, rank };
  const shards = owedShards();
  questFinish(a.id);
  const M = D.balance.money, medal = M[rank.toLowerCase()] || 0, pay = Math.round(total * M.scoreRate) + medal; addCoins(pay); updateHud();
  chime(rank === 'No medal' ? [523, 659] : [523, 659, 784, 1047, 1319]);
  const row = (l, v) => `<span>${l}</span><b>${v}</b>`;
  let body = `<div class="score">${row(`Finds (${r.finds}), enemies (${r.kills}) and secrets`, r.score)}${row(`Hearts left (${D.characters.map((c, i) => c.name + ' ' + scene.hps[i]).join(', ')})`, '+' + heartPts)}${row(`Time ${fmtTime(r.time)} (par ${fmtTime(a.parTime)})`, '+' + timePts)}${row(`Switches ${r.switches} (${over} past the free ones)`, pen ? '−' + pen : '0')}${row('<b>Total</b>', total)}${row(`Coins for this finish${medal ? ' (with the ' + rank + ' bonus)' : ''}`, '● +' + pay)}${shards ? row('Rift Shards for a new medal', '<span class="shardc">◆ +' + shards + '</span>') : ''}</div>` +
    `<div style="margin-top:6px">${isBest ? '<b>New best!</b>' : `Your best is ${old.score}.`} Bronze ${a.ranks.bronze} · Silver ${a.ranks.silver} · Gold ${a.ranks.gold}</div>`;
  r.found += scene.found; scene.found = 1;
  const btns = []; let saved = false;
  // which way next: more light time, more dark time, or close to even
  if (a.next) {
    const L = r.lightT, K = r.darkT, diff = (L - K) / ((L + K) || 1), side = Math.abs(diff) < D.balance.path.tieMargin ? 'tie' : diff > 0 ? 'light' : 'dark';
    const nx = D.adventures.find(x => x.id === (a.next[side] || a.next.tie || a.next.light || a.next.dark));
    if (nx) {
      (save.paths[a.id] = save.paths[a.id] || {})[side] = true; save.unlocked[nx.id] = true;
      const al = buddyAlign(), bonus = scene.buddy && (al === 'light' || al === 'dark') ? ` ${scene.buddy.name} made every ${al} second count as ${D.balance.path.companionBonus}.` : '';
      const why = side === 'tie' ? 'You walked evenly between light and dark' : side === 'light' ? 'You spent more time in the light' : 'You spent more time in the dark';
      body += `<div class="meter big"><i style="width:${Math.round(100 * L / ((L + K) || 1))}%"></i><b></b></div><div class="dim">Light ${fmtTime(L)} · Dark ${fmtTime(K)}.${bonus}</div>` +
        `<div style="margin-top:4px"><b>${why}, so the path leads to ${nx.name}.</b></div>`;
      const buddy = scene.buddy, hearts = scene.hearts, run = newRun(nx); run.root = r.root; run.hearts = hearts; run.hps = [...scene.hps]; run.found = r.found; run.out = r.out || []; run.buddyHp = scene.buddyHp; run.power = scene.power; run.bEl = scene.bEl;
      setCheckpoint(nx.sections[0], run, hearts, buddy); saved = true;
      body += `<div class="dim">Your place is saved at the start of ${nx.name}.</div>`;
      btns.push({ label: `Go on to ${nx.name}`, wide: true, fn: () => { closePanel(); persist(); enterMap(nx.sections[0], false, buddy, { ...run }); } });
    }
  }
  if (!saved) delete save.cp[r.root]; // the end of the path: nothing left to continue
  persist();
  btns.push({ label: 'Back to the garden', wide: true, fn: () => { closePanel(); leaveToGarden(); } });
  openPanel(`${a.name} complete: ${rank}`, body, btns);
}

function hatch(eggObj) {
  closePanel();
  const used = save.creatures.map(c => c.name), name = D.creatures.names.find(n => !used.includes(n)) || 'Creature ' + (used.length + 1);
  const c = CR.newCreature(D, name);
  c.x = eggObj.px; c.y = eggObj.py + 9; eggObj.gone = true; save.eggs = Math.max(0, (save.eggs || 1) - 1);
  save.creatures.push(c); persist();
  burst(c.x, c.y - 8, D.creatures.base.color, 18); chime([523, 659, 784, 1047]);
  toast(`The egg hatched! Meet ${name}, a ${D.creatures.base.babyName}.`, 3600);
  if (save.creatures.length === 1) setTimeout(() => toast('Press A next to it to care for it. Then visit a stone arch to find food.', 4500), 1800);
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
  const info = document.createElement('div'), R = CR.careRules(D), left = CR.careLeft(D, c, save.visit);
  const waits = c.stage === 'baby' && c.growth >= R.growthNeeded && (c.visits || 0) < R.minVisits;
  const rel = save.creatures.filter(o => o !== c).map(o => `${o.name}: ${bondLabel(bondOf(c, o))}`).join(' · ');
  info.innerHTML = `<b>${CR.formName(D, c)}</b><div>${moodLine(c)}</div>` +
    (c.stage === 'baby' ? `<div class="dim" style="margin-top:6px">Growth</div><div class="bar"><i style="width:${Math.min(100, c.growth / R.growthNeeded * 100)}%"></i></div>` : '') +
    (waits ? `<div class="dim">It needs more time with you. Come back after another adventure.</div>` : '') +
    `<div class="dim" style="margin-top:4px">${left.food > 0 ? `Will take ${left.food} more food or animals this visit.` : 'Full for now. An adventure will make it hungry again.'}</div>` +
    (rel ? `<div class="dim">${rel}</div>` : '');
  info.style.flex = '1'; body.append(creatureIcon(c), info);
  const nf = bagCount('foods'), na = bagCount('animals'), ch = curChar();
  openPanel(c.name, body, [
    { label: `Pet<small>as ${ch.name} (${sideWord(ch)})</small>`, fn: () => doPet(c) },
    { label: `Feed<small>${nf} food in bag</small>`, fn: () => choosePanel(c, 'foods') },
    { label: `Give an animal<small>${na} in bag</small>`, fn: () => choosePanel(c, 'animals') },
    ...((D.items.seeds || []).some(q => save.bag[q.id] > 0) ? [{ label: 'Plant a seed', fn: () => plantPanel(c) }] : []),
    { label: 'Stats', fn: () => statsPanel(c) },
    ...(Object.keys(save.built).length ? [{ label: 'Move<small>to another part of the garden</small>', fn: () => movePanel(c) }] : []),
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
  if (!CR.pet(D, c, ch, { visit: save.visit })) { toast(`${c.name} has had enough petting for now.`, 1800); carePanel(c); return; }
  burst(c.x, c.y - 18, '#ff7aa8', 6, 'heart'); beep(700, 0.1, 'triangle', 0.05);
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
  const friend = friendNear(c);
  const ab = areaBoost(c), boost = keepBoost(c, it) * ab;
  const res = CR.applyItem(D, c, it, curChar(), { visit: save.visit, friend: !!friend, boost });
  if (res.full) { toast(`${c.name} is full for now. Go on an adventure and come back.`, 2600); carePanel(c); return; }
  save.bag[it.id]--;
  burst(c.x, c.y - 14, it.color, 10); chime([659, 880]);
  const ups = res.gains.filter(g => g.leveled).map(g => CR.STAT_NAMES[g.stat]);
  toast(`${c.name} ${it.kind === 'animals' ? 'plays with the' : 'eats the'} ${it.name}. ${res.gains.map(g => CR.STAT_NAMES[g.stat]).join(' and ')} went up${res.mult < 0.6 ? ' a little (it has had a lot of these today)' : ''}.` +
    (ups.length ? ` Level up: ${ups.join(', ')}!` : '') + (friend ? ` Having ${friend.name} close by helped it grow.` : '') + (boost > ab ? ' The keepsake nearby helped too.' : '') + (ab > 1 ? ` ${c.name} grows faster in ${scene.map.name}.` : ''), 3200);
  afterCare(c);
}
function statsPanel(c) {
  const body = document.createElement('div'); body.className = 'stats';
  body.innerHTML = CR.STATS.map(s => `<span>${CR.STAT_NAMES[s]}</span><b>Lv ${CR.level(D, c.stats[s])}</b><div class="bar"><i style="width:${CR.levelProgress(D, c.stats[s]) * 100}%"></i></div>`).join('');
  const wrap = document.createElement('div'); wrap.append(body);
  const aw = [...(c.awards || [])].sort((a, b) => TIER.indexOf(b.tier) - TIER.indexOf(a.tier)), sh = document.createElement('div'); sh.className = 'awards';
  sh.innerHTML = `<div class="dim">Medals and trophies</div>` + (aw.length ? '' : `<div class="dim">None yet. Place in the top three of a race, or win a karate match.</div>`);
  for (const a of aw) { const row = document.createElement('div'); row.className = 'awardRow'; const cv = document.createElement('canvas'); cv.width = 44; cv.height = 44; drawAward(cv.getContext('2d'), a.tier, 22, 23, 2.2, a.ribbon); const tx = document.createElement('span'); tx.innerHTML = `<b>${a.name}</b> ${TIER_NAME[a.tier]}${a.n > 1 ? ' ×' + a.n : ''}`; row.append(cv, tx); sh.append(row); }
  wrap.append(sh);
  openPanel(`${c.name} · ${CR.formName(D, c)}`, wrap, [{ label: 'Back', fn: () => carePanel(c), wide: true }]);
}
function finishEvolve(c) {
  c.cocoon = 0;
  const form = CR.evolve(D, c), [al, ty] = form.split('_'), L = CR.look(D, c);
  burst(c.x, c.y - 12, L.accent, 26); burst(c.x, c.y - 12, L.body, 14); chime([523, 659, 784, 1047, 1319]);
  toast(`${c.name} evolved into ${CR.formName(D, c)}: a ${al} ${CR.TYPE_NAMES[ty].toLowerCase()} form!`, 5000);
  if ((save.eggs || 0) + save.creatures.length < 6) {
    save.eggs = (save.eggs || 0) + 1; spawnEgg();
    setTimeout(() => toast('A new egg has appeared in the garden.', 3500), 2500);
  }
  persist();
}

// Every control in one list, most used first. Shows buttons on a phone and keys on a computer.
function controlsPanel() {
  const t = input.touch, rows = [
    ['Moving'], [t ? 'Stick' : 'Arrows or WASD', 'Walk around'], [t ? 'Jump' : 'Up or W', 'Jump, in side-on levels'],
    ['Actions'], [t ? 'Big button' : 'Space', 'Talk, open or attack. Hold a direction to aim.'], [t ? 'Shield or Dash' : 'C', `${spiritName('light')} raises a light shield. ${spiritName('dark')} dashes.`], [t ? 'Switch' : 'X', `Change between ${spiritName('light')} and ${spiritName('dark')}`],
    ['Extras, when you have them'], [t ? 'Small squares' : '1, 2, 3', 'Use the food or item in that quick slot. Choose them in the Bag.'], [t ? '<i style="color:#7fe08a">●</i> Green' : 'V', 'Your creature\'s element, like water or wind'], [t ? '<i style="color:#e6a8ff">●</i> Purple' : 'R', 'The special move of a power item']];
  openPanel('Controls', `<div class="keys">${rows.map(r => r.length === 1 ? `<h3>${r[0]}</h3>` : `<kbd>${r[0]}</kbd><span>${r[1]}</span>`).join('')}</div>`, [{ label: 'Back to the Bag', fn: bagPanel }, { label: 'Close' }]);
}
// ---------- the story: short pages with a moving picture, always skippable ----------
const STORY = () => (D.world.story || {});
function storyNotes() { return ((save.story = save.story || {}).notes = save.story.notes || []); }
function storyPages(title, pages, done, i = 0) {
  if (!pages.length) return done && done();
  const pg = pages[i], body = document.createElement('div'), k = document.createElement('canvas'), g = k.getContext('2d'), tx = document.createElement('p');
  k.width = 960; k.height = 400; k.className = 'storyPic'; g.scale(2, 2); tx.className = 'storyText'; tx.textContent = pg.text; body.append(k, tx);
  const A = { spirit: (n, x, y, s, t, dir = 0) => { const c = D.characters[n % D.characters.length]; g.save(); g.translate(x, y); g.scale(s, s); drawSpirit(g, c, 0, 0, t, { moving: !!dir, dirX: dir }); g.restore(); },
    egg: (x, y, s, t) => drawCreature(g, { stage: 'egg', body: D.creatures.base.color }, x, y, s, t, { wobble: 1 }) };
  const t0 = performance.now(), paint = () => { drawStory(g, pg.scene in SCENES ? pg.scene : 'tear', (performance.now() - t0) / 1000, 480, 200, A); if (k.isConnected && !wrap.hidden) requestAnimationFrame(paint); };
  const end = () => { closePanel(); if (done) done(); }, last = i === pages.length - 1;
  openPanel(title, body, [{ label: last ? 'Begin' : 'Next', fn: () => last ? end() : storyPages(title, pages, done, i + 1) }, ...(last ? [] : [{ label: 'Skip', fn: end }])]);
  paint();
}
function storyOpening(done) { storyPages(STORY().title || 'The story', STORY().opening || [], () => { (save.story = save.story || {}).seen = true; persist(); if (done) done(); }); }
function notePanel(id) {
  const n = (STORY().notes || []).find(q => q.id === id); if (!n) return;
  if (!storyNotes().includes(id)) { storyNotes().push(id); persist(); } chime([523, 659]);
  const b = document.createElement('p'); b.className = 'storyText'; b.textContent = n.text; openPanel(n.name, b, [{ label: 'Keep going', wide: true }]);
}
function storyPanel() {
  const got = (STORY().notes || []).filter(n => storyNotes().includes(n.id));
  openPanel('The story so far', got.length ? 'Notes you have found. Pick one to read it again.' : 'You have not found any notes yet. Look for pages inside the tears.', [
    { label: 'Watch the opening again', wide: true, fn: () => storyOpening() }, ...got.map(n => ({ label: n.name, fn: () => notePanel(n.id) })), { label: 'Back', wide: true, fn: bagPanel }]);
}
const weaponIcon = (w, px = 34) => iconCanvas(px, 28, g => drawWeapon(g, w, 14, 14, 0.4, 0.95, w.look === 'spark' || w.look === 'disc' ? 0 : 0.5));
const boostIcon = (b, px = 30) => iconCanvas(px, 24, g => drawBoost(g, b, 12, 12, 0, 0.95));
function tabRow(tabs, cur, fn) {
  const d = document.createElement('div'); d.className = 'tabs';
  for (const [id, name] of tabs) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; if (id === cur) b.className = 'on'; b.onclick = () => { beep(520, 0.05); fn(id); }; d.append(b); }
  return d;
}
function gainWeapon(w, bought) {
  const g = gear(); if (g.own.includes(w.id)) return; g.own.push(w.id); g.eq[w.side] = w.id; chime([523, 659, 784, 1047]); persist();
  if (!bought) toast(`${w.name}! ${spiritName(w.side)} is holding it now.`, 3000);
}
// ---------- the Bag, in five parts ----------
let bagTab = 'weapons';
function bagPanel() {
  const body = document.createElement('div'), g = gear(), btns = [], note = t => body.insertAdjacentHTML('beforeend', t);
  const sec = title => { const h = document.createElement('div'); h.className = 'dim'; h.textContent = title; body.append(h); const d = document.createElement('div'); d.className = 'chips'; body.append(d); return d; };
  const chip = (box, icon, text) => { const ch = document.createElement('span'); ch.className = 'chip'; if (icon) ch.append(icon); ch.append(text); box.append(ch); };
  body.append(tabRow([['weapons', 'Weapons'], ['food', 'Food'], ['special', 'Special'], ['finds', 'Finds'], ['more', 'More']], bagTab, t => { bagTab = t; bagPanel(); }));
  if (bagTab === 'weapons') {
    note(`<div class="dim"><span class="coin">● ${save.coins || 0}</span> · <span class="shardc">◆ ${g.shards}</span> Rift Shards. You have ${g.own.length} of ${GD().weapons.length} weapons. Villages sell some, and some are hidden.</div>`);
    for (const c of D.characters) for (const w0 of GD().weapons) if (w0.side === c.side && g.own.includes(w0.id)) { const w = weaponNow(w0.id); btns.push({ icon: weaponIcon(w), wide: true, label: `${w.name} · level ${w.lv}${g.eq[w.side] === w.id ? ' · <b>in hand</b>' : ''}<small>${c.name}: ${w.about}</small>`, fn: () => weaponPanel(w.id) }); }
  } else if (bagTab === 'food' || bagTab === 'special') {
    const list = GD().boosts.filter(b => b.group === bagTab && haveBoost(b.id));
    note(`<div class="dim">${(GD().bags[g.size] || {}).name}: carries ${carry()} of each. ${GD().bags[g.size + 1] ? 'The garden shop sells a bigger one.' : ''}</div>`);
    if (!list.length) note(`<div>Nothing here yet. Shops sell ${bagTab === 'food' ? 'trail food' : 'special items'}, and you can find some on adventures.</div>`);
    for (const b of list) { const i = g.slots.indexOf(b.id); btns.push({ icon: boostIcon(b), wide: true, label: `${b.name} ×${haveBoost(b.id)}${i >= 0 ? ` · quick slot ${i + 1}` : ''}<small>${b.about}${b.time && b.kind !== 'flash' ? ` Lasts ${b.time} seconds.` : ''}</small>`, fn: () => boostPanel(b.id) }); }
    if (bagTab === 'food') { const f = D.items.foods.filter(i => save.bag[i.id] > 0); if (f.length) { const box = sec('Food for your creatures (feed them in the garden)'); for (const it of f) chip(box, itemIcon(it, 22), `${it.name} ×${save.bag[it.id]}`); } }
  } else if (bagTab === 'finds') {
    const cs = sec('Creatures'); if (!save.creatures.length) cs.textContent = 'None yet.';
    for (const c of save.creatures) chip(cs, creatureIcon(c, 30), `${c.name} (${CR.formName(D, c)}${homeOf(c) !== 'garden' && D.maps[homeOf(c)] ? ', ' + D.maps[homeOf(c)].name : ''})`);
    const an = D.items.animals.filter(i => save.bag[i.id] > 0), as = sec('Animals'); if (!an.length) as.textContent = 'None yet.'; for (const it of an) chip(as, itemIcon(it, 22), `${it.name} ×${save.bag[it.id]}`);
    const mats = (D.items.materials || []).filter(m => save.bag[m.id] > 0); if (mats.length) { const ms = sec('Building materials'); for (const m of mats) chip(ms, iconCanvas(22, 24, k => drawObject(k, { type: 'material' }, 12, 11, 0, { def: m })), `${m.name} ×${save.bag[m.id]}`); }
    const sds = (D.items.seeds || []).filter(q => save.bag[q.id] > 0); if (sds.length) { const ss = sec('Seeds'); for (const q of sds) chip(ss, itemIcon({ icon: 'leaf', color: (itemById(q.fruit) || {}).color }, 22), `${q.name} ×${save.bag[q.id]}`); }
    btns.push({ label: `Keepsakes<small>${Object.keys(save.keeps).length} of ${(D.items.keepsakes || []).length} owned</small>`, wide: true, fn: keepsPanel });
  } else {
    sec('Coins and hearts').innerHTML = `<span class="chip coin">● ${save.coins || 0}</span><span class="chip">♥ ${3 + (save.hearts || 0)} hearts</span><span class="chip shardc">◆ ${g.shards}</span>`;
    const won = D.races.courses.flatMap(co => D.races.difficulties.filter(d => save.medals[co.id + '_' + d.id]).map(d => `${co.name}: ${d.name}`)); sec('Race medals').textContent = won.length ? won.join(' · ') : 'None yet.';
    if (Object.keys(save.best).length) sec('Best adventure scores').textContent = D.adventures.filter(a => save.best[a.id]).map(a => `${a.name}: ${save.best[a.id].score} (${save.best[a.id].rank})`).join(' · ');
    btns.push({ label: 'Controls', fn: controlsPanel }, { label: 'The story so far', fn: storyPanel }, { label: `Sound: ${soundOn ? 'on' : 'off'}`, fn: () => { soundOn = !soundOn; bagPanel(); } },
      { label: 'Start over', fn: () => openPanel('Start over?', 'This erases your creatures, weapons, bag and medals on this device.', [
        { label: 'Erase everything', fn: () => { localStorage.removeItem(SAVE_KEY); save = loadSave(); closePanel(); enterMap('garden'); } }, { label: 'Cancel', fn: bagPanel }]) });
  }
  btns.push({ label: 'Close', wide: true });
  openPanel('Bag', body, btns);
}
function weaponPanel(id) {
  const w = weaponNow(id), g = gear(), U = GD().upgrade, up = w.lv === 1 ? U.two : w.lv === 2 ? U.three : null, here = g.eq[w.side] === id, body = document.createElement('div');
  const all = GD().weapons.filter(q => q.side === w.side), top = f => Math.max(...all.map(f)), hit = q => q.damage * (q.count || 1), bar = (n, v) => `<span>${n}</span><b></b><div class="bar"><i style="width:${Math.round(clamp(v, 0.05, 1) * 100)}%"></i></div>`;
  body.innerHTML = `<div>${w.about}</div><div class="stats" style="margin-top:6px">${bar('Power', hit(w) / (top(hit) + 1))}${bar('Reach', w.range / (top(q => q.range) * U.two.reach))}${bar('Speed', Math.min(...all.map(q => q.cooldown)) * U.two.quicker / w.cooldown)}</div>` +
    `<div class="dim" style="margin-top:6px">Level ${w.lv} of 3. You have <span class="coin">● ${save.coins}</span> and <span class="shardc">◆ ${g.shards}</span>. Rift Shards come from medals and hidden places.</div>`;
  openPanel(`${w.name} · ${spiritName(w.side)}`, body, [
    { label: here ? 'In hand' : `Give it to ${spiritName(w.side)}`, disabled: here, fn: () => { g.eq[w.side] = id; persist(); chime([784, 1047]); weaponPanel(id); } },
    up ? { label: `Upgrade to level ${w.lv + 1} · ● ${up.coins} ◆ ${up.shards}<small>${w.lv === 1 ? 'Quicker, with a longer reach.' : 'Hits harder.'}</small>`, disabled: save.coins < up.coins || g.shards < up.shards, fn: () => { save.coins -= up.coins; g.shards -= up.shards; g.lv[id] = w.lv + 1; persist(); updateHud(); chime([523, 659, 784, 1047]); weaponPanel(id); } } : { label: 'Fully upgraded', disabled: true },
    { label: 'Back', wide: true, fn: bagPanel }]);
}
function boostPanel(id) {
  const b = boostDef(id), g = gear(), n = haveBoost(id), at0 = g.slots.indexOf(id);
  const put = i => { const old = g.slots[i]; if (at0 >= 0) g.slots[at0] = old || null; g.slots[i] = id; persist(); beep(700, 0.06, 'triangle'); boostPanel(id); };
  openPanel(b.name, `${b.about}${b.time && b.kind !== 'flash' ? ` Lasts ${b.time} seconds.` : ''}<div class="dim">You have ${n} of ${carry()}.</div>`, [
    ...(b.kind === 'revive' ? [] : [{ label: 'Use it now', wide: true, disabled: !n || scene.kind !== 'level', fn: () => { closePanel(); useBoost(id); } },
      ...[0, 1, 2].map(i => { const o = g.slots[i] && boostDef(g.slots[i]); return { label: at0 === i ? `In quick slot ${i + 1}` : `Put in quick slot ${i + 1}<small>${o ? 'Now: ' + o.name : 'Empty'}</small>`, disabled: at0 === i, fn: () => put(i) }; })]),
    { label: 'Back', wide: b.kind === 'revive', fn: bagPanel }]);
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
  const rv = rivalOf(c);
  openPanel(course.name, `<b>${c.name}</b> will race. You watch, and can cheer to give a short burst of speed.<div class="dim">${parts}</div>` + (rv ? `<div>Its rival ${rv.name} will race too. Both push harder and run ${Math.round((D.balance.bonds.rivalRaceTogether - 1) * 100)}% faster.</div>` : ''), [
    ...D.races.difficulties.map(d => ({ label: `${d.name}${save.medals[course.id + '_' + d.id] ? ' ★' : ''}<small>Rivals around level ${d.rivalLevel}</small>`, fn: () => { closePanel(); startRace(c, course, d); } })),
    { label: 'Cancel' }]);
}
function startRace(c, course, diff) {
  const R = D.balance.race; let x = 0;
  const secs = course.sections.map((s, i) => { const o = { ...s, i, x0: x, x1: x + s.len }; x += s.len; return o; });
  const rv = rivalOf(c), boost = rv ? D.balance.bonds.rivalRaceTogether : 1, lvOf = x => Object.fromEntries(CR.STATS.map(s => [s, CR.level(D, x.stats[s])]));
  const mk = (name, lc, lv, isPlayer, boost = 1) => ({ name, lc, lv, isPlayer, boost, pos: 0, energy: R.energyBase + lv.endurance * R.energyPerLevel, maxE: R.energyBase + lv.endurance * R.energyPerLevel, stall: 0, solved: {}, tripT: 1, trip: 0, think: false, cheer: 0, done: false, time: 0 });
  const racers = [mk(c.name, c, lvOf(c), true, boost)];
  if (rv) racers.push(mk(rv.name, rv, lvOf(rv), false, boost));
  const names = [...D.races.rivalNames].sort(() => Math.random() - 0.5), forms = Object.keys(D.creatures.forms);
  for (let i = 0; i < (rv ? 2 : 3); i++) {
    const lv = Object.fromEntries(CR.STATS.map(s => [s, Math.max(0, Math.round(diff.rivalLevel + (Math.random() * 2 - 1) * diff.spread))]));
    racers.push(mk(names[i], CR.sample('adult', 0, pick(forms)), lv, false));
  }
  racers.sort(() => Math.random() - 0.5);
  race = { c, course, diff, secs, total: x, racers, me: racers.find(r => r.isPlayer), t: -3.2, order: [], cheerCd: 0, parts: [], lastCount: 4 };
  mode = 'race'; $('raceHud').hidden = false; $('bagBtn').hidden = true; for (const id of ['btnB', 'btnC', 'btnD', 'btnE', 'btnJ']) $(id).hidden = true; $('who').textContent = ''; $('status').textContent = '';
}
const sectionAt = pos => race.secs.find(s => pos < s.x1) || race.secs[race.secs.length - 1];
function racerStep(r, dt) {
  const R = D.balance.race;
  if (r.done) return;
  if (r.trip > 0) r.trip -= dt;
  if (r.stall > 0) { r.stall -= dt; if (r.stall <= 0) r.think = false; return; }
  const sec = sectionAt(r.pos), stat = D.races.sectionTypes[sec.type].stat;
  if (sec.type === 'puzzle' && !r.solved[sec.i]) { r.solved[sec.i] = true; r.think = true; r.stall = Math.max(0.5, R.puzzleBase - r.lv.intelligence * R.puzzlePerLevel); return; }
  let v = R.baseSpeed * (1 + (sec.type === 'puzzle' ? r.lv.run : r.lv[stat]) * R.speedPerLevel) * (r.boost || 1);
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
  if (place < 3) prize += giveAward(race.c, 'race', key, race.diff.name, place === 0 ? (race.diff.trophy ? 'trophy' : 'gold') : place === 1 ? 'silver' : 'bronze', '#d6455a');
  persist();
  const { c, course, diff } = race;
  openPanel(place === 0 ? `${me.name} wins the ${diff.name}!` : `${me.name} came ${PLACE[place]}`,
    `<div>${rank.map((r, i) => `${PLACE[i]} ${r.isPlayer ? '<b>' + r.name + '</b>' : r.name}`).join(' · ')}</div>${prize}<div class="dim">${place === 0 ? 'Try a harder cup next.' : 'Raise the stats this course uses, then try again.'}</div>`, [
    { label: 'Race again', fn: () => { closePanel(); startRace(c, course, diff); } },
    { label: 'Back to the garden', fn: () => { closePanel(); race = null; mode = 'world'; $('raceHud').hidden = true; $('bagBtn').hidden = false; $('btnB').hidden = false; updateHud(); } }]);
}

// ---------- drawing ----------
function heart(x, y, s) { ctx.beginPath(); ctx.moveTo(x, y + s); ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.6, y - s * 1.3, x, y - s * 0.4); ctx.bezierCurveTo(x + s * 0.6, y - s * 1.3, x + s * 1.6, y - s * 0.2, x, y + s); ctx.fill(); }

// ---------- the tilted 3D view (open world and garden) ----------
// The ground is drawn flat into a hidden picture, then laid down in perspective one screen row at a time.
// Everything that stands on it (trees, walls, houses, people, bad guys, you) is drawn upright at its own distance.
let V3cur = null;
const BS = 2, v3 = { buf: null, key: '', cache: new Map(), pals: new Map() };
function v3Begin(p) {
  const B = D.balance.view3d; V3cur = null;
  if (!B || !B.on || scene.side || !(scene.map.town || scene.map.world || scene.map.room || scene.kind === 'garden')) return null;
  const f = B.focal || 260, h = B.height || 130, hor = B.horizon ?? 10, far = B.far || 640, back = B.back || 178;
  const near = f * h / (H - hor), half = W / 2 * back / f, mw = scene.w * TILE;
  return V3cur = { f, h, hor, far, near, wall: scene.map.room ? 34 : B.wall || 16, camX: mw < half * 2 ? mw / 2 : clamp(p.x, half, mw - half), camY: p.y + back };
}
// Draws fn (which uses world positions) standing at ground point (x, gy), at the right size for its distance.
function at(x, gy, fn) {
  const V = V3cur; if (!V) return fn();
  const z = V.camY - gy; if (z < V.near * 0.55 || z > V.far) return;
  const s = V.f / z, sx = W / 2 + (x - V.camX) * s; if (sx < -70 * s - 30 || sx > W + 70 * s + 30) return;
  ctx.save(); ctx.translate(sx, V.hor + V.f * V.h / z); ctx.scale(s, s); ctx.translate(-x, -gy); fn(); ctx.restore();
}
const v3Theme = (tx, ty) => scene.zt ? (scene.zt[ty] || [])[tx] || '' : scene.map.theme || '';
function v3Pal(k) { let q = v3.pals.get(k); if (!q) { q = { ...getStyle().palette, ...((D.themes[k] || {}).colors || {}) }; v3.pals.set(k, q); } return q; }
function v3Tile(ch, tx, ty, k, tick) {
  const water = ch === '~', vx = water ? tx & 1 : tx & 3, vy = water ? ty & 1 : ty & 3, fr = water ? tick % 18 : 0, key = k + '|' + ch + vx + vy + '_' + fr;
  let c = v3.cache.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = TILE * BS; const g = c.getContext('2d'); g.scale(BS, BS); g.translate(-(vx + 4) * TILE, -(vy + 4) * TILE); drawTile(g, ch, vx + 4, vy + 4, fr * 0.2493, false); v3.cache.set(key, c); }
  return c;
}
function v3Range(V) { const T = TILE, hw = W / 2 * V.far / V.f; return { x0: Math.floor((V.camX - hw) / T) - 1, x1: Math.ceil((V.camX + hw) / T) + 1, y0: Math.floor((V.camY - V.far) / T) - 1, y1: Math.ceil((V.camY - V.near) / T) + 1 }; }
function v3Ground(V) {
  const T = TILE, { x0, x1, y0, y1 } = v3Range(V), tick = Math.floor(time * 4), key = [scene.id, x0, y0, tick].join(), bw = (x1 - x0 + 1) * T * BS, bh = (y1 - y0 + 1) * T * BS, p = scene.player;
  if (!v3.buf) v3.buf = document.createElement('canvas');
  const b = v3.buf; if (b.width !== bw || b.height !== bh) { b.width = bw; b.height = bh; v3.key = ''; }
  const here = v3Pal(v3Theme(clamp(Math.floor(p.x / T), 0, scene.w - 1), clamp(Math.floor(p.y / T), 0, scene.h - 1)));
  V.fog = scene.map.fog || (scene.map.room ? darken(here.wall, 0.55) : lighten(here.grass, 0.5));
  if (v3.key !== key) {
    v3.key = key; const g = b.getContext('2d'); g.fillStyle = scene.map.fog ? '#241a3e' : darken(here.wall, 0.55); g.fillRect(0, 0, bw, bh); let cur = null;
    for (let ty = Math.max(0, y0); ty <= Math.min(scene.h - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(scene.w - 1, x1); tx++) {
      const k = v3Theme(tx, ty); let ch = scene.tiles[ty][tx];
      if (ch === '#') { g.fillStyle = darken(v3Pal(k).wall, 0.35); g.fillRect((tx - x0) * T * BS, (ty - y0) * T * BS, T * BS, T * BS); continue; }
      if (ch === 'T') ch = '.';
      if (scene.zt && k !== cur) { cur = k; setTheme((D.themes[k] || {}).colors); }
      g.drawImage(v3Tile(ch, tx, ty, scene.zt ? k : scene.id, tick), (tx - x0) * T * BS, (ty - y0) * T * BS);
    }
    if (scene.zt) setTheme((D.themes[v3Theme(clamp(Math.floor(p.x / T), 0, scene.w - 1), clamp(Math.floor(p.y / T), 0, scene.h - 1))] || {}).colors);
  }
  const yF = Math.max(0, Math.floor(V.hor + V.f * V.h / V.far)); V.yF = yF;
  const sky = ctx.createLinearGradient(0, 0, 0, yF + 2); sky.addColorStop(0, scene.map.fog ? darken(scene.map.fog, 0.45) : scene.map.room ? darken(here.wall, 0.7) : lighten(here.water || '#6fb6ff', 0.35)); sky.addColorStop(1, V.fog); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, yF + 2);
  ctx.imageSmoothingEnabled = true;
  for (let y = yF; y < H; y++) {
    const z = V.f * V.h / (y + 0.5 - V.hor), z2 = V.f * V.h / (y + 1.5 - V.hor), sw = W * z / V.f;
    ctx.drawImage(b, (V.camX - sw / 2 - x0 * T) * BS, (V.camY - z - y0 * T) * BS, sw * BS, Math.max(1, (z - z2) * BS), 0, y, W, 1.06);
  }
  ctx.imageSmoothingEnabled = false;
}
// Walls become solid blocks and trees stand up. They join the same back-to-front list as everything else.
function v3Solids(V, list) {
  const T = TILE, { x0, x1, y0, y1 } = v3Range(V), X = (x, s) => W / 2 + (x - V.camX) * s, Yg = z => V.hor + V.f * V.h / z;
  const wall = (tx, ty) => tx < 0 || ty < 0 || tx >= scene.w || ty >= scene.h ? false : scene.tiles[ty][tx] === '#';
  const veil = (x, gy, w, d) => { const p = scene.player, k = gy - p.y; return k > 0 && k < d && Math.abs(x - p.x) < w; }; // stands between you and the camera, so it goes see-through
  const quad = (a, b, c, d, e, f2, g, h) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f2); ctx.lineTo(g, h); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  for (let ty = Math.max(0, y0); ty <= Math.min(scene.h - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(scene.w - 1, x1); tx++) {
    const ch = scene.tiles[ty][tx];
    if (ch === 'T') { const P = v3Pal(v3Theme(tx, ty)), x = tx * T + 12, gy = ty * T + 23, sway = Math.sin(time * 1.3 + tx * 2.1 + ty) * 0.6;
      list.push({ x, y: gy, f: () => {
        ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(x, gy, 9, 3, 0, 0, 6.283); ctx.fill();
        ctx.save(); if (veil(x, gy, 20, 62)) ctx.globalAlpha = 0.4; ctx.translate(x, gy); ctx.transform(1, 0, -sway / 22, 1, 0, 0); ctx.drawImage(treePic(P), -16, -37, 32, 40); ctx.restore();
      } }); continue; }
    if (ch === '"') { const P = v3Pal(v3Theme(tx, ty)), x = tx * T + 12, gy = ty * T + 23; list.push({ x, y: gy, f: () => { const v = veil(x, gy, 22, 34); if (v) ctx.globalAlpha = 0.55; ctx.drawImage(grassTuft(P, (tx * 7 + ty * 3) & 3), x - 16, gy - 27, 32, 29.3); if (v) ctx.globalAlpha = 1; } }); continue; }
    if (ch !== '#') continue;
    if (wall(tx, ty + 1) && wall(tx - 1, ty) && wall(tx + 1, ty)) { // deep rock: one long slab instead of many blocks
      const zb = V.camY - (ty + 1) * T, zt = zb + T; if (zt < V.near * 0.6 || zb > V.far) continue; const k = v3Theme(tx, ty); let e = tx; while (e < x1 && e < scene.w - 1 && wall(e + 1, ty) && wall(e + 1, ty + 1) && wall(e + 2, ty) && v3Theme(e + 1, ty) === k) e++;
      const zc = Math.max(zb, V.near * 0.5), s1 = V.f / zc, s0 = V.f / zt, xl = tx * T, xr = (e + 1) * T, yb = Yg(zc) - V.wall * s1, yt = Yg(zt) - V.wall * s0, c = v3Pal(k).wallTop; tx = e;
      list.push({ raw: true, y: (ty + 1) * T - 0.5, f: () => { ctx.fillStyle = (ty & 1) ? c : lighten(c, 0.035); ctx.beginPath(); ctx.moveTo(X(xl, s1), yb + 0.4); ctx.lineTo(X(xr, s1), yb + 0.4); ctx.lineTo(X(xr, s0), yt); ctx.lineTo(X(xl, s0), yt); ctx.closePath(); ctx.fill(); } }); continue;
    }
    const z1 = V.camY - (ty + 1) * T, z0 = z1 + T; if (z0 < V.near * 0.6 || z1 > V.far) continue;
    const zc = Math.max(z1, V.near * 0.5), s1 = V.f / zc, s0 = V.f / z0, xl = tx * T, xr = xl + T, a = X(xl, s1), b = X(xr, s1), c = X(xr, s0), d = X(xl, s0);
    if (Math.max(b, c) < -2 || Math.min(a, d) > W + 2) continue;
    const hw = scene.map.room && ty === scene.h - 1 ? 3 : V.wall, P = v3Pal(v3Theme(tx, ty)), yb = Yg(zc), y1t = yb - hw * s1, y0b = Yg(z0), y0t = y0b - hw * s0, south = wall(tx, ty + 1), left = xl > V.camX && !wall(tx - 1, ty), right = xr < V.camX && !wall(tx + 1, ty);
    list.push({ raw: true, y: (ty + 1) * T - 0.5, f: () => {
      ctx.strokeStyle = 'rgba(20,20,35,0.35)'; ctx.lineWidth = 0.6;
      if (left) { ctx.fillStyle = darken(P.wall, 0.28); quad(a, yb, a, y1t, d, y0t, d, y0b); }
      if (right) { ctx.fillStyle = darken(P.wall, 0.28); quad(b, yb, b, y1t, c, y0t, c, y0b); }
      if (!south) { ctx.fillStyle = P.wall; quad(a, yb, b, yb, b, y1t, a, y1t); }
      ctx.fillStyle = P.wallTop; quad(a, y1t, b, y1t, c, y0t, d, y0t);
    } });
  }
}
// Far-off ground fades into haze, so things do not pop in at the edge of sight.
function v3Fog(V) { if (scene.map.room) return;
  const C = scene.map.castle; if (C && scene.player.y > C.y * TILE) { const d = Math.hypot(C.x * TILE - scene.player.x, C.y * TILE - scene.player.y) / TILE, x = W / 2 + clamp((C.x * TILE - scene.player.x) / TILE * 1.6, -W * 0.42, W * 0.42); V.castle = [x, V.yF + 3, clamp(90 / d, 0.6, 1.2)]; } ctx.fillStyle = V.fog; for (let i = 0; i < 14; i++) { ctx.globalAlpha = 1 - i / 14; ctx.fillRect(0, V.yF + i * 2 - 1, W, 2.05); } ctx.globalAlpha = 1; if (V.castle) { ctx.globalAlpha = 0.75; drawCastle(ctx, ...V.castle, time); ctx.globalAlpha = 1; } }

function drawTrailObj(o, list) {
  if (o.type === 'myth') { if (o.a > 0) list.push({ x: o.mx, y: o.my + 10, f: () => drawMyth(ctx, o.id, o.mx, o.my + 10, time, { def: mythDef(o.id), a: o.a, bow: o.bow || 0, face: o.face }) }); return; }
  const g = scene.game, ex = o.type === 'camp' ? { cold: campCold(o) } : o.type === 'find' ? { def: findDef(o.id) } : o.type === 'cache' ? { open: !!w3got('caches')[o.id], locked: o.lock && !w3got('tunes')[o.lock] } : o.type === 'chime' ? { lit: o.lit, done: w3got('tunes')[o.set] } : o.type === 'flag' ? { next: g && g.list[g.next] === o, done: g && g.list.indexOf(o) >= 0 && g.list.indexOf(o) < g.next } : o.type === 'wayout' ? { rip: scene.map.pocket } : {};
  if (o.type === 'dig') { at(o.px, o.py + 10, () => drawTrail(ctx, o, o.px, o.py, time, ex)); return; }
  list.push({ x: o.px, y: o.py + 10, f: () => drawTrail(ctx, o, o.px, o.py, time, ex) });
}
function renderWorld(dt) {
  const p = scene.player, mw = scene.w * TILE, mh = scene.h * TILE, P = getStyle().palette;
  let cx = mw < W ? (mw - W) / 2 : clamp(p.x - W / 2, 0, mw - W), cy = mh < H ? (mh - H) / 2 : clamp(p.y - 12 - H / 2, 0, mh - H);
  cx = Math.round(cx * res) / res; cy = Math.round(cy * res) / res;
  const V3 = v3Begin(p); // the open world and the garden are drawn as a tilted 3D view
  ctx.fillStyle = darken(P.wall, 0.6); ctx.fillRect(0, 0, W, H);
  const sky = scene.side && (D.themes[scene.map.theme] || {}).backdrop === 'beyond'; setAir(sky || !!scene.map.sky); if (sky) drawBackdrop(ctx, W, H, cx, cy, time); else if (scene.map.sky) townSky(ctx, W, H, scene.map.sky, cx, cy, time);
  ctx.save(); if (scene.up) { ctx.translate(0, H); ctx.scale(1, -1); } // the other street is down now, but the picture stays as it was
  if (!V3) ctx.translate(-cx, -cy);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(scene.w - 1, Math.floor((cx + W) / TILE)), y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(scene.h - 1, Math.floor((cy + H) / TILE));
  if (V3) v3Ground(V3);
  else if (scene.zt) { let cur = null; for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { const k = scene.zt[ty][tx]; if (k !== cur) { cur = k; setTheme((D.themes[k] || {}).colors); } drawTile(ctx, scene.tiles[ty][tx], tx, ty, time, false); } setTheme((D.themes[scene.zt[clamp(Math.floor(p.y / TILE), 0, scene.h - 1)][clamp(Math.floor(p.x / TILE), 0, scene.w - 1)]] || {}).colors); }
  else for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { const over = scene.map.streets && ty < scene.h / 2; if (over) { ctx.save(); ctx.translate(0, (2 * ty + 1) * TILE); ctx.scale(1, -1); } drawTile(ctx, scene.tiles[ty][tx], tx, ty, time, scene.side); if (over) ctx.restore(); }
  if (sky) drawMoss(ctx, tileAt, x0, y0, x1, y1);
  const list = []; let cur = null; if (scene.map.streets) { const add = list.push.bind(list); list.push = e => { e.o = cur; return add(e); }; }
  for (const o of scene.objs) {
    if (o.gone) continue; cur = o;
    if (TOWN_THINGS[o.type]) { drawTownObj(o, list); continue; }
    if (o.type === 'rug') { at(o.px, o.py + 10, () => drawObject(ctx, o, o.px, o.py, time)); continue; }
    if (o.type === 'chest') { list.push({ x: o.px, y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py, time, { open: !!(save.chests || {})[o.id] }) }); continue; }
    if (o.type === 'plate') { at(o.px, o.py + 10, () => drawObject(ctx, o, o.px, o.py, time, { pressed: o.pressed })); continue; }
    if (o.type === 'gate' && o.open) { at(o.px, o.py + 10, () => drawObject(ctx, o, o.px, o.py, time)); continue; }
    if (o.type === 'egg') { list.push({ x: o.px, y: o.py + 9, f: () => drawCreature(ctx, { stage: 'egg', body: D.creatures.base.color }, o.px, o.py + 9, 1.15, time, { wobble: scene.near && scene.near.o === o ? 3 : 1 }) }); continue; }
    if ((o.type === 'food' || o.type === 'animal' || o.type === 'keepsake') && covered(o)) continue;
    if (o.type === 'keepsake' || o.type === 'keep') { list.push({ x: o.px, y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py - (o._lift || 0), time, { def: keepDef(o.id) }) }); continue; }
    if (o.type === 'boss') {
      const swell = o.tele > 0 ? 1 - o.tele / 0.65 : 0;
      list.push({ x: o.px, y: o.py + 16, f: () => {
        if (o.tele > 0 && o.next === 'charge') { ctx.strokeStyle = 'rgba(255,84,112,0.7)'; ctx.lineWidth = 3; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(o.px, o.py); ctx.lineTo(p.x, p.y - 7); ctx.stroke(); ctx.setLineDash([]); }
        drawObject(ctx, o, o.px, o.py, time, { def: o.def, armored: o.armored, dazed: o.daze > 0, swell, flash: o.flash > 0 || (swell > 0 && Math.floor(time * 14) % 2 === 0) });
        if (o.def.style === 'eclipse') { const sun = o.face === 'sun', soon = o.flipT < 1 && Math.floor(time * 10) % 2 === 0; ctx.globalAlpha = soon ? 0.35 : 0.8; ctx.strokeStyle = sun ? '#ffd95a' : '#9a5cff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.px, o.py, 25 + Math.sin(time * 5) * 1.5, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 0.16; ctx.fillStyle = sun ? '#ffd95a' : '#5a2fb0'; ctx.fill(); ctx.globalAlpha = 1; }
        if (o.def.style === 'slam' && o.tele > 0) { ctx.globalAlpha = 0.25 + 0.2 * Math.sin(time * 24); ctx.fillStyle = '#c0453a'; ctx.beginPath(); ctx.arc(o.px, o.py, 30, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
        const w = 44, k = Math.max(0, o.hp / o.def.hp);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(o.px - w / 2 - 1, o.py - 34, w + 2, 6); ctx.fillStyle = o.armored ? '#b9b9c8' : '#ff5470'; ctx.fillRect(o.px - w / 2, o.py - 33, w * k, 4);
        ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(o.def.name, o.px + 0.6, o.py - 36.4); ctx.fillStyle = '#fff'; ctx.fillText(o.def.name, o.px, o.py - 37);
      } });
      continue;
    }
    if (o.type === 'enemy') {
      const C = D.balance.combat, swell = o.wind > 0 ? 1 - o.wind / C.windup : (o.def.shoots && o.chase && o.shotT < 0.5 ? 1 - o.shotT / 0.5 : 0);
      list.push({ x: o.px, y: o.py + 10, f: () => {
        if (o.def.act === 'lure' && !o.seen) { drawObject(ctx, { type: 'coin' }, o.px, o.py, time, {}); return; } // a Lanternjaw looks like a coin
        if (o.st === 'blast' && o.colH) { const h = o.colH * (o.colK || 0), w = 9 + Math.sin(time * 30) * 1.5; ctx.globalAlpha = 0.8; ctx.fillStyle = '#6fb6ff'; ctx.fillRect(o.px - w, o.py - h, w * 2, h); ctx.fillStyle = '#d6efff'; ctx.fillRect(o.px - w * 0.45, o.py - h, w * 0.9, h); ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(o.px, o.py - h, w + 4, 4, 0, 0, 6.283); ctx.fill(); }
        drawObject(ctx, o, o.px, o.py, time, { def: o.def, o, flash: o.flash > 0 || (swell > 0 && Math.floor(time * 14) % 2 === 0), stun: o.stun > 0, swell, sleep: o.asleep });
        if (o.buried || o.hidden) return;
        if (o.hp < o.def.hp) for (let i = 0; i < o.def.hp; i++) { ctx.fillStyle = i < o.hp ? '#ff5470' : 'rgba(0,0,0,0.45)'; ctx.fillRect(o.px - o.def.hp * 2.5 + i * 5, o.py - 17, 4, 2.5); }
        if (o.alert > 0) { ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText('!', o.px + 0.8, o.py - 19.2); ctx.fillStyle = '#ffd84a'; ctx.fillText('!', o.px, o.py - 20); }
      } });
      continue;
    }
    if (TRAIL_THINGS[o.type] || o.type === 'gwisp') { drawTrailObj(o, list); continue; }
    if (o.type === 'npc' && o.traveler) { if (o.pr) list.push({ x: o.px, y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py, time, { person: o.pr, look: o.pr.look, mark: npcMark(o) }) }); continue; }
    if (o.type === 'npc') { const v = villageDef(o.village); if (v && o.pr) list.push({ x: o.px, y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py, time, { person: o.pr, look: v.look, mark: npcMark(o) }) }); continue; }
    if (o.type === 'prof') { list.push({ x: o.px, y: o.py + 10, f: () => drawProf(o) }); continue; }
    if (o.type === 'boost' || o.type === 'weapon' || o.type === 'shard') { list.push({ x: o.px, y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py, time, { def: o.type === 'weapon' ? weaponDef(o.id) : boostDef(o.id) }) }); continue; }
    if (o.type === 'web') { at(o.px, o.py + 10, () => drawObject(ctx, o, o.px, o.py, time)); continue; }
    list.push({ x: o.px, y: o.py + 10, f: () => drawObject(ctx, o, o.px, o.py, time, { item: o.type !== 'gate' && o.id ? itemById(o.id) : null, dx: o.dx, lit: o.lit, ...(o.type === 'gtree' ? treeLook(o.tree) : {}), def: o.type === 'power' ? powerDef(o.id) : o.type === 'material' ? matDef(o.id) : o.type === 'site' ? areaDef(o.area) : null, built: o.type === 'site' && !!save.built[o.area] }) });
  }
  cur = null; if (scene.kind === 'garden') for (const c of here()) list.push({ x: c.x, y: c.y, f: () => {
    drawCreature(ctx, CR.look(D, c), c.x, c.y - (c._lift || 0), 1.15 * CS(), time, { phase: c.x, tilt: c._tilt || 0 });
    if (c.cocoon > 0 || !(c.awards || []).length) return;
    const br = c._act && c._act.kind === 'brag' ? c._act : null, b = bestAward(c), L = CR.look(D, c), big = L.stage === 'baby' ? 0.8 : 1;
    if (br) drawAward(ctx, br.award.tier, c.x, c.y - (c._lift || 0) - 31 * big * CS() - Math.abs(Math.sin(time * 5)) * 2, 1.25, br.award.ribbon, time);
    else if (!(c._tilt > 0.5)) drawAward(ctx, b.tier === 'trophy' ? 'gold' : b.tier, c.x, c.y - (c._lift || 0) - 6.5 * big * CS(), 0.78, b.ribbon);
  } });
  if (scene.buddy) list.push({ x: scene.bx, y: scene.by - 0.1, f: () => {
    if (scene.buddyInv > 0 && Math.floor(time * 12) % 2) return; // blinks after a hit
    drawCreature(ctx, CR.look(D, scene.buddy), scene.bx, scene.by, 1.05 * CS(), time * (p.moving ? 2.4 : 1), { noShadow: tileAt(Math.floor(scene.bx / TILE), Math.floor((scene.by - 3) / TILE)) === '~' });
    if (scene.buddyHp < scene.buddyMax) for (let i = 0; i < scene.buddyMax; i++) { ctx.fillStyle = i < scene.buddyHp ? '#7fe08a' : 'rgba(0,0,0,0.45)'; ctx.fillRect(scene.bx - scene.buddyMax * 2 + i * 4, scene.by - 8 - 22 * CS(), 3, 2.2); }
  } });
  const lvl0 = scene.kind === 'level', blink = scene.invuln > 0 && Math.floor(time * 12) % 2;
  const inHand = lvl0 && !scene.power ? held() : null;
  const hopY = scene.hop ? Math.sin(Math.min(1, scene.hop.t) * Math.PI) * 15 : 0;
  list.push({ x: p.x, y: p.y, f: () => { drawSpirit(ctx, curChar(), p.x, p.y - hopY, time, { moving: p.moving, dirX: p.dirX * 0.8, alpha: blink ? 0.35 : 1 }); if (inHand && !(inHand.shape === 'disc' && scene.shots.some(q => q.look === 'disc'))) drawHeld(ctx, inHand, p.x, p.y, p.dirX || 1, clamp(scene.slashT / 0.18, 0, 1), time); } });
  if (V3) v3Solids(V3, list);
  list.sort((a, b) => a.y - b.y); for (const e of list) if (e.o && e.o.hang) { ctx.save(); ctx.translate(0, e.o.py * 2); ctx.scale(1, -1); e.f(); ctx.restore(); } else e.raw ? e.f() : at(e.x, e.y, e.f);

  for (const q of scene.parts) {
    q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; if (!q.float) q.vy += 60 * dt;
    at(q.x, q.y, () => {
    ctx.globalAlpha = clamp(q.life / 0.5, 0, 1); ctx.fillStyle = q.color;
    if (q.kind === 'heart') heart(q.x, q.y, 2.6);
    else if (q.kind === 'coin') { ctx.beginPath(); ctx.arc(q.x, q.y, 2.2, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#8a6a12'; ctx.lineWidth = 0.7; ctx.stroke(); }
    else if (q.kind === 'text') { ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 2; ctx.strokeText(q.text, q.x, q.y); ctx.fillText(q.text, q.x, q.y); }
    else if (q.kind === 'cross') { ctx.strokeStyle = q.color; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q.x - 2.5, q.y - 2.5); ctx.lineTo(q.x + 2.5, q.y + 2.5); ctx.moveTo(q.x + 2.5, q.y - 2.5); ctx.lineTo(q.x - 2.5, q.y + 2.5); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(q.x, q.y, 1.6, 0, 6.283); ctx.fill(); }
    });
  }
  ctx.globalAlpha = 1; scene.parts = scene.parts.filter(q => q.life > 0);

  // combat effects
  const glowCol = curChar().glow;
  if (boosted('reveal')) { // hidden things glow
    const glint = (x, y) => at(x, y + 10, () => { const k = (time * 0.9 + x * 0.01) % 1; ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffe07a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5 + k * 15, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; });
    for (const o of scene.objs) if (!o.gone && Math.hypot(o.px - p.x, o.py - p.y) < 340 && (['keepsake', 'crystal', 'material', 'shard', 'weapon', 'boost'].includes(o.type) || (['food', 'animal'].includes(o.type) && covered(o)))) glint(o.px, o.py);
    if (scene.side) for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, ty) === 'x') glint((tx + 0.5) * TILE, (ty + 0.5) * TILE);
  }
  for (const q of scene.shots) at(q.x, q.y + 9, () => { if (q.look === 'disc') { drawWeapon(ctx, { look: 'disc', color: q.color }, q.x, q.y, time * 5, 0.7); return; } if (q.look === 'bow') { const a = Math.atan2(q.vy, q.vx), c = Math.cos(a), sn = Math.sin(a); ctx.lineCap = 'round'; ctx.strokeStyle = '#2b2018'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(q.x - c * 9, q.y - sn * 9); ctx.lineTo(q.x + c * 4, q.y + sn * 4); ctx.stroke(); ctx.strokeStyle = q.color; ctx.lineWidth = 1.8; ctx.stroke(); } ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, 3.2, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(q.x, q.y, 1.3, 0, 6.283); ctx.fill(); });
  at(p.x, p.y, () => {
  if (scene.slashT > 0) {
    const w = held(), a = Math.atan2(p.fy, p.fx), c = Math.cos(a), sn = Math.sin(a), r = Math.max(18, w.range * 0.62); ctx.globalAlpha = clamp(scene.slashT / 0.18, 0, 1); ctx.strokeStyle = w.id === 'claws' ? glowCol : w.color; ctx.lineWidth = w.stun ? 6 : 3.5; ctx.lineCap = 'round'; ctx.beginPath();
    if (w.shape === 'thrust') { ctx.moveTo(p.x + c * 14, p.y - 8 + sn * 14); ctx.lineTo(p.x + c * w.range, p.y - 8 + sn * w.range); } else ctx.arc(p.x, p.y - 8, r, a - 0.95, a + 0.95);
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (scene.shieldT > 0) { ctx.globalAlpha = 0.18; ctx.fillStyle = glowCol; ctx.beginPath(); ctx.arc(p.x, p.y - 11, 16, 0, 6.283); ctx.fill(); ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 18); ctx.strokeStyle = glowCol; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1; }
  if (scene.powT > 0) { const k = 1 - scene.powT / 0.5; ctx.globalAlpha = (1 - k) * 0.9; ctx.strokeStyle = scene.powCol; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y - 8, (scene.powR || D.balance.elements.radius) * k, 0, 6.283); ctx.stroke(); ctx.globalAlpha = (1 - k) * 0.25; ctx.fillStyle = scene.powCol; ctx.fill(); ctx.globalAlpha = 1; }
  if (scene.glowT > 0) { const k = 1 - scene.glowT / 0.45; ctx.globalAlpha = 1 - k; ctx.strokeStyle = glowCol; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y - 8, D.balance.combat.glowRadius * k, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
  });

  if (scene.side) {
    for (const k of scene.rocks) { ctx.fillStyle = '#8b8f9c'; ctx.beginPath(); ctx.arc(k.x, k.y, k.r, 0, 6.283); ctx.fill(); ctx.fillStyle = '#b9bdc9'; ctx.beginPath(); ctx.arc(k.x - 1, k.y - 1, k.r * 0.4, 0, 6.283); ctx.fill(); }
    drawFlood(ctx, scene, tileAt, time);
    // darkness: the light spirit sees far, the shadow spirit only a step
    const SD = D.balance.side, R = (curChar().side === 'light' ? SD.lightRadius : SD.darkRadius) * (scene.glowT > 0 ? 1.4 : 1), lamps = scene.objs.filter(o => o.type === 'lamp' && o.lit), H2 = TILE / 2;
    ctx.fillStyle = '#05040a';
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const ch = scene.tiles[ty][tx]; if (!(ch === 'd' || (ch === '^' && tileAt(tx, ty - 1) === 'd'))) continue;
      for (let j = 0; j < 4; j++) {
        const qx = tx * TILE + (j % 2) * H2, qy = ty * TILE + (j >> 1) * H2, mx = qx + H2 / 2, my = qy + H2 / 2;
        let a = clamp((Math.hypot(mx - p.x, my - (p.y - 9)) - R * 0.55) / (R * 0.45), 0, 1);
        for (const l of lamps) a = Math.min(a, clamp((Math.hypot(mx - l.px, my - l.py) - 34) / 26, 0, 1));
        if (a > 0.02) { ctx.globalAlpha = a * 0.97; ctx.fillRect(qx, qy, H2 + 0.5, H2 + 0.5); }
      }
    }
    ctx.globalAlpha = 1;
  }
  for (const a of scene.arcs) at(a.pts[0], a.pts[1] + 9, () => { ctx.globalAlpha = clamp(a.life / 0.22, 0, 1); ctx.strokeStyle = a.color; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(a.pts[0], a.pts[1]); for (let i = 2; i < a.pts.length; i += 2) ctx.lineTo(a.pts[i] + Math.sin(time * 60 + i) * 2, a.pts[i + 1] + Math.cos(time * 50 + i) * 2); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1; });
  for (const r of scene.rings) at(r.x, r.y, () => { ctx.globalAlpha = clamp((r.max - r.r) / 30, 0, 1) * 0.9; ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.283); ctx.stroke(); ctx.strokeStyle = '#c0453a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + 3, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; });
  for (const st of scene.strikes) at(st.x, st.y, () => {
    const R = D.balance.weather.lightningRadius;
    if (!st.done) { const k = 1 - st.t / D.balance.weather.lightningWarn; ctx.globalAlpha = 0.25 + 0.2 * Math.sin(time * 24); ctx.fillStyle = '#fff36a'; ctx.beginPath(); ctx.arc(st.x, st.y, R, 0, 6.283); ctx.fill(); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#fff36a'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.beginPath(); ctx.arc(st.x, st.y, R * k, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
    else { ctx.globalAlpha = clamp(st.fade / 0.25, 0, 1); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(st.x + 14, st.y - 150); ctx.lineTo(st.x - 6, st.y - 90); ctx.lineTo(st.x + 8, st.y - 50); ctx.lineTo(st.x, st.y); ctx.stroke(); ctx.globalAlpha = 1; }
  });
  if (scene.near && !input.locked) at(scene.near.x, scene.near.o && scene.near.o.py != null ? scene.near.o.py + 10 : scene.near.y + 22, () => {
    const n = scene.near, yy = n.y + Math.sin(time * 6) * 1.5;
    ctx.fillStyle = P.uiAccent; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(n.x - 4, yy - 5); ctx.lineTo(n.x + 4, yy - 5); ctx.lineTo(n.x, yy); ctx.closePath(); ctx.fill(); ctx.stroke();
  });
  if (V3) v3Fog(V3);
  V3cur = null;
  ctx.restore();
  // weather, drawn over the whole screen
  const wz = weatherNow(false), calm = scene.map.world && scene.vil; // in a village the storm and the sand ease off
  const flecks = (n, col, fn) => { ctx.fillStyle = col; for (let i = 0; i < n; i++) fn(i); };
  if (wz === 'leaves') flecks(16, 'rgba(214,150,60,0.8)', i => { const fx = ((i * 97.1 + time * (14 + i % 4 * 5)) % (W + 20)) - 10, fy = (i * 61.7 + time * (9 + i % 3 * 5) + Math.sin(time * 1.6 + i) * 9) % H; ctx.save(); ctx.translate(fx, fy); ctx.rotate(time * 2 + i); ctx.beginPath(); ctx.ellipse(0, 0, 2.4, 1.1, 0, 0, 6.283); ctx.fill(); ctx.restore(); });
  else if (wz === 'wind') { ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 12; i++) { const fx = ((i * 131.3 + time * (150 + i % 3 * 50)) % (W + 80)) - 40, fy = (i * 47.9 + Math.sin(time * 0.7 + i) * 6 + H) % H, l = 14 + i % 4 * 6; ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + l / 2, fy - 2, fx + l, fy); } ctx.stroke(); }
  else if (wz === 'rain') { ctx.fillStyle = 'rgba(40,60,90,0.10)'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(200,225,255,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 46; i++) { const fx = ((i * 71.3 - time * 40) % W + W) % W, fy = (i * 37.9 + time * 330) % H; ctx.moveTo(fx, fy); ctx.lineTo(fx - 1.5, fy + 7); } ctx.stroke(); }
  else if (wz === 'mist') { for (let i = 0; i < 5; i++) { const fx = ((i * 173 + time * (5 + i * 2)) % (W + 240)) - 120, fy = 70 + i * 42 + Math.sin(time * 0.3 + i) * 8, gr = ctx.createRadialGradient(fx, fy, 4, fx, fy, 120); gr.addColorStop(0, 'rgba(215,205,235,0.22)'); gr.addColorStop(1, 'rgba(215,205,235,0)'); ctx.fillStyle = gr; ctx.fillRect(fx - 120, fy - 60, 240, 120); }
    flecks(9, '#f2ffb0', i => { const fx = (i * 113.7 + Math.sin(time * 0.6 + i * 2) * 26 + W) % W, fy = (i * 67.3 + Math.cos(time * 0.5 + i) * 18 + H) % H; ctx.globalAlpha = 0.35 + 0.45 * Math.sin(time * 2.4 + i * 1.7) ** 2; ctx.beginPath(); ctx.arc(fx, fy, 1.3, 0, 6.283); ctx.fill(); }); ctx.globalAlpha = 1; }
  else if (wz === 'motes') { flecks(18, '#a8e8ff', i => { const fx = (i * 89.3 + Math.sin(time * 0.4 + i) * 14 + W) % W, fy = ((i * 53.1 - time * (4 + i % 3 * 3)) % H + H) % H; ctx.globalAlpha = 0.25 + 0.4 * Math.sin(time * 1.5 + i) ** 2; ctx.beginPath(); ctx.arc(fx, fy, 1 + (i % 3) * 0.4, 0, 6.283); ctx.fill(); }); ctx.globalAlpha = 1; }
  else if (wz === 'embers') { ctx.fillStyle = 'rgba(255,120,40,0.06)'; ctx.fillRect(0, 0, W, H); flecks(22, '#ffb04a', i => { const fx = (i * 101.9 + Math.sin(time * 1.1 + i) * 10 + time * 8 + W) % W, fy = ((i * 59.3 - time * (16 + i % 4 * 7)) % H + H) % H; ctx.globalAlpha = 0.4 + 0.5 * Math.sin(time * 3 + i) ** 2; ctx.fillRect(fx, fy, 1.6, 1.6); }); ctx.globalAlpha = 1; }
  if (wz === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 70; i++) { const fx = ((i * 97.13 + time * (6 + i % 4 * 3) + Math.sin(time * 0.8 + i) * 8) % W + W) % W, fy = (i * 53.7 + time * (22 + i % 5 * 7)) % H; ctx.beginPath(); ctx.arc(fx, fy, 0.8 + (i % 3) * 0.45, 0, 6.283); ctx.fill(); }
  } else if (wz === 'storm') {
    ctx.fillStyle = `rgba(18,22,60,${calm ? 0.12 : 0.24})`; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(190,210,255,0.5)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < 60; i++) { const fx = ((i * 71.3 - time * 80) % W + W) % W, fy = (i * 37.9 + time * 430) % H; ctx.moveTo(fx, fy); ctx.lineTo(fx - 3, fy + 9); }
    ctx.stroke();
    if (scene.flashT > 0) { ctx.fillStyle = `rgba(255,255,255,${clamp(scene.flashT / 0.12, 0, 1) * 0.5})`; ctx.fillRect(0, 0, W, H); }
  } else if (wz === 'sand') {
    const ps = V3 ? V3.f / (V3.camY - p.y) : 1, G = calm ? { on: false, t: 9, dir: 1 } : scene.gust, sx = V3 ? W / 2 + (p.x - V3.camX) * ps : p.x - cx, sy = V3 ? V3.hor + V3.h * ps - 12 * ps : p.y - 12 - cy, sight = D.balance.weather.sandSight * (scene.map.world ? (WD().rules.worldSandSight || 1.7) * (calm ? 1.6 : 1) : 1), soon = !G.on && G.t < 0.9;
    const gr = ctx.createRadialGradient(sx, sy, sight * 0.55, sx, sy, sight * 1.5); gr.addColorStop(0, 'rgba(170,120,70,0.10)'); gr.addColorStop(1, 'rgba(150,100,55,0.93)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = `rgba(255,225,170,${G.on ? 0.7 : soon ? 0.45 : 0.2})`; ctx.lineWidth = 1; ctx.beginPath();
    const dir = G.on || soon ? G.dir : 1, spd = G.on ? 420 : soon ? 160 : 40, len = G.on ? 16 : 7;
    for (let i = 0; i < (G.on ? 50 : 24); i++) { const fx = ((i * 83.7 + dir * time * spd) % W + W) % W, fy = (i * 41.3 + Math.sin(time + i) * 4 + H) % H; ctx.moveTo(fx, fy); ctx.lineTo(fx - dir * len, fy); }
    ctx.stroke();
  }
  if (scene.map.town) townAir(ctx, W, H, townKit(), time);
  if (scene.game) { const g = scene.game, t = Math.max(0, g.limit - g.t); ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(20,16,36,0.72)'; ctx.beginPath(); ctx.roundRect(W / 2 - 62, 40, 124, 24, 9); ctx.fill(); ctx.fillStyle = t < 5 ? '#ff9a8a' : '#fff'; ctx.fillText(`${g.next} of ${g.need}   ${t.toFixed(1)}`, W / 2, 57); }
  const dark = curChar().side === 'dark', lvl = scene.kind === 'level';
  const label = scene.near ? (scene.near.kind === 'site' && save.built[scene.near.o.area] ? 'Go' : scene.near.kind === 'portal' && lvl ? 'Leave' : A_LABEL[scene.near.kind]) : lvl ? (scene.power ? powerDef(scene.power.id).attack.name : held().move) : 'A';
  if ($('btnA').textContent !== label) $('btnA').textContent = label;
  drawGearBar(lvl);
  const skill = dark ? 'Dash' : 'Shield'; if ($('btnC').textContent !== skill) $('btnC').textContent = skill;
}

// The three quick slots, and the boosts that are running with their seconds left. Rebuilt only when something changes.
let slotSig = '', boostSig = '';
function drawGearBar(show) {
  const g = gear(), ids = show ? g.slots.map(id => id && boostDef(id) ? id : null) : [], a = ids.map(id => id + ':' + haveBoost(id)).join() + input.touch, on = show ? Object.keys(boosts) : [], b = on.map(id => id + Math.ceil(boosts[id].t) + '/' + boosts[id].n).join();
  if (a !== slotSig) {
    slotSig = a; document.body.classList.toggle('touching', input.touch);
    $('slots').replaceChildren(...ids.map((id, i) => { if (!id) return ''; const d = boostDef(id), k = document.createElement('button'); k.type = 'button'; k.setAttribute('aria-label', d.name); if (!haveBoost(id)) k.className = 'none'; k.append(iconCanvas(28, 24, c => drawBoost(c, d, 12, 12, 0, 0.95))); k.insertAdjacentHTML('beforeend', `<b>${haveBoost(id)}</b>${input.touch ? '' : `<i>${i + 1}</i>`}`); k.addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.slot = i + 1; }); return k; }).filter(Boolean));
  }
  if (b !== boostSig) { boostSig = b; $('boosts').replaceChildren(...on.map(id => { const d = boostDef(id), k = document.createElement('span'); k.append(iconCanvas(20, 24, c => drawBoost(c, d, 12, 12, 0, 0.95)), d.kind === 'guard' ? `×${boosts[id].n}` : `${Math.ceil(boosts[id].t)}`); return k; })); }
}
function hideGearBar() { if (slotSig || boostSig) { slotSig = boostSig = ''; $('slots').replaceChildren(); $('boosts').replaceChildren(); } }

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
  { const qb = $('questBtn'), h = $('bagBtn').hidden; if (qb.hidden !== h) qb.hidden = h; }
  if (mode === 'world') { if (!input.locked) updateWorld(dt); renderWorld(dt); }
  else if (mode === 'race') { hideGearBar(); if (!input.locked) updateRace(dt); if (race) renderRace(); }
  else if (mode === 'karate') { hideGearBar(); if (!input.locked) updateKarate(dt); renderKarate(); }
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
        const sig = () => JSON.stringify([D.maps, D.enemies, D.adventures, D.bosses, D.themes]), oldMaps = sig();
        await loadData();
        if (sig() !== oldMaps && mode === 'world') enterMap(D.maps[scene.id] ? scene.id : 'garden', true, scene.buddy, scene.run);
        updateHud(); toast('Updated from the Studio.', 1400);
      }
      seen = v;
    } catch { if (++fails > 5) seen = null; }
  }, 1500);
}

async function start() {
  await loadData();
  save = loadSave(); owedKeepsakes(); owedShards();
  initInput(panelKey);
  enterMap('garden', true);
  const hello = () => { if (!save.creatures.length && save.eggs) toast(input.touch ? 'Move with the stick. Walk to a blue egg and press A.' : 'Move with the arrow keys. Walk to a blue egg and press Space.', 5000); };
  if ((STORY().opening || []).length && !(save.story || {}).seen) storyOpening(hello); else hello();
  addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  watchStudio();
  if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  requestAnimationFrame(frame);
}
start().catch(e => { document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;margin:0;padding:20px;background:#200;color:#fff;white-space:pre-wrap;z-index:99">The game could not start.\n${e && e.stack || e}</pre>`); });

// Handy for testing from the Studio or the browser console.
function tick(n = 1, dt = 1 / 60) {
  for (let i = 0; i < n; i++) { time += dt; readMove(); if (!input.locked) { if (mode === 'world') updateWorld(dt); else if (mode === 'race') updateRace(dt); else if (mode === 'karate') updateKarate(dt); } endFrame(); }
}
window.__game = { draw: () => { ctx.setTransform(res, 0, 0, res, 0, 0); renderWorld(0); }, tick, get save() { return save; }, get scene() { return scene; }, get race() { return race; }, get karate() { return karate; }, get mode() { return mode; }, D, persist, enterMap: (id, buddy) => enterMap(id, true, buddy), CR, get input() { return input; } };
