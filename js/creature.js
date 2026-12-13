// Creature rules: stats, feeding, alignment, evolution and how a creature looks.
// Every number used here comes from the data files the Studio edits.
import { mix, lighten, darken } from './draw.js';

export const STATS = ['run', 'swim', 'climb', 'fly', 'jump', 'endurance', 'intelligence', 'luck'];
export const STAT_NAMES = { run: 'Running', swim: 'Swimming', climb: 'Climbing', fly: 'Flying', jump: 'Jumping', endurance: 'Endurance', intelligence: 'Intelligence', luck: 'Luck' };
export const TYPES = ['run', 'swim', 'climb', 'fly'];
export const TYPE_NAMES = { run: 'Runner', swim: 'Swimmer', climb: 'Climber', fly: 'Flyer', balanced: 'Balanced' };
export const ALIGNS = ['light', 'neutral', 'dark'];

function rollGrade(D) {
  const ch = D.balance.gradeChances; let total = 0;
  for (const g in ch) total += ch[g];
  let r = Math.random() * total;
  for (const g in ch) { r -= ch[g]; if (r <= 0) return g; }
  return 'C';
}

export function newCreature(D, name) {
  const stats = {};
  for (const s of STATS) stats[s] = { xp: 0, grade: rollGrade(D) };
  return { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 999), name, stage: 'baby', form: null, align: 0, aff: { run: 0, swim: 0, climb: 0, fly: 0 }, stats, growth: 0, happy: 50 };
}

export function level(D, st) { return Math.min(D.balance.maxLevel, Math.floor(st.xp / D.balance.xpPerLevel)); }
export function levelProgress(D, st) { return (st.xp % D.balance.xpPerLevel) / D.balance.xpPerLevel; }

function nudgeAlign(c, char, amt) {
  if (c.stage !== 'baby') return;
  c.align = Math.max(-1, Math.min(1, c.align + (char.side === 'light' ? amt : char.side === 'dark' ? -amt : 0)));
}

// Pacing rules. "Fast test mode" (set in the Studio) removes the limits so evolutions can be checked quickly.
export function careRules(D) {
  const c = D.balance.care, e = D.creatures.evolution;
  return c.fastTest ? { perVisit: 999, petsPerVisit: 999, repeatDecay: 1, repeatMin: 1, minVisits: 0, growthNeeded: Math.min(3, e.growthNeeded) } : { ...c, growthNeeded: e.growthNeeded };
}
// Track how much care a creature has had this garden visit and today.
function touch(c, visit) {
  const day = new Date().toDateString();
  if (c.fedDay !== day || !c.fed) { c.fedDay = day; c.fed = {}; }
  if (c.lastVisit !== visit) { c.lastVisit = visit; c.visitFed = 0; c.visitPets = 0; c.visits = (c.visits || 0) + 1; }
}
export function careLeft(D, c, visit) {
  const R = careRules(D), same = c.lastVisit === visit;
  return { food: Math.max(0, R.perVisit - (same ? c.visitFed || 0 : 0)), pets: Math.max(0, R.petsPerVisit - (same ? c.visitPets || 0 : 0)), perVisit: R.perVisit };
}

// Returns false when the creature has had enough petting for this visit.
export function pet(D, c, char, ctx = {}) {
  const R = careRules(D); touch(c, ctx.visit);
  if (c.visitPets >= R.petsPerVisit) return false;
  c.visitPets++;
  nudgeAlign(c, char, D.balance.petAlign);
  c.happy = Math.min(100, c.happy + 3);
  return true;
}

// Feed a food or give an animal. Returns what went up, or { full: true } when it will not take more this visit.
// The same item given again and again in one day is worth less each time.
export function applyItem(D, c, item, char, ctx = {}) {
  const R = careRules(D); touch(c, ctx.visit);
  if (c.visitFed >= R.perVisit) return { full: true, gains: [] };
  const n = c.fed[item.id] || 0, mult = Math.max(R.repeatMin, Math.pow(R.repeatDecay, n));
  c.fed[item.id] = n + 1; c.visitFed++;
  const gains = [];
  for (const s in item.stats || {}) {
    if (!c.stats[s]) continue;
    const before = level(D, c.stats[s]);
    c.stats[s].xp += item.stats[s] * (D.balance.grades[c.stats[s].grade] || 1) * mult;
    gains.push({ stat: s, leveled: level(D, c.stats[s]) > before });
  }
  if (item.type && c.aff[item.type] != null && c.stage === 'baby') c.aff[item.type] += mult;
  c.growth += (item.growth || 1) * mult * (ctx.friend ? D.balance.bonds.friendGrowth : 1) * (ctx.boost || 1);
  c.happy = Math.min(100, c.happy + 5);
  nudgeAlign(c, char, D.balance.feedAlign * mult);
  return { gains, mult };
}

export function readyToEvolve(D, c) { const R = careRules(D); return c.stage === 'baby' && c.growth >= R.growthNeeded && (c.visits || 0) >= R.minVisits; }

export function alignName(D, c) {
  const cut = D.creatures.evolution.alignCutoff;
  return c.align >= cut ? 'light' : c.align <= -cut ? 'dark' : 'neutral';
}
export function decideForm(D, c) {
  let best = 'balanced', bv = D.creatures.evolution.typeMin - 0.001;
  for (const t of TYPES) if (c.aff[t] > bv) { bv = c.aff[t]; best = t; }
  return alignName(D, c) + '_' + best;
}
export function evolve(D, c) { c.form = decideForm(D, c); c.stage = 'adult'; return c.form; }

export function formName(D, c) {
  if (c.stage === 'adult') return (D.creatures.forms[c.form] || {}).name || c.form;
  return D.creatures.base.babyName;
}

// Work out colors and features. Used by the game and by the Studio previews.
export function look(D, c) {
  const C = D.creatures, b = C.base, A = C.alignment;
  const L = { stage: c.stage, round: b.round, tip: b.tip, eyeSize: b.eyeSize, wispShape: b.wisp, eye: '#1b2233', hornColor: A.darkAccent, accent: A.lightAccent };
  if (c.stage === 'egg') { L.body = b.color; return L; }
  if (c.stage !== 'adult') {
    let body = b.color, dom = null, dv = 0;
    for (const t of TYPES) if ((c.aff[t] || 0) > dv) { dv = c.aff[t]; dom = t; }
    if (dom) body = mix(body, C.typeColors[dom], Math.min(0.45, dv / (C.evolution.typeMin * 2.5)));
    const a = c.align || 0;
    body = a > 0 ? mix(body, A.lightTint, Math.min(0.5, a * 0.5)) : mix(body, A.darkBody, Math.min(0.6, -a * 0.6));
    L.body = body; L.belly = lighten(body, 0.35); L.feet = darken(body, 0.18);
    L.wisp = a > 0.15 ? A.lightAccent : a < -0.15 ? A.darkAccent : lighten(body, 0.55);
    L.hornNubs = a <= -C.evolution.alignCutoff; L.haloFaint = a >= C.evolution.alignCutoff;
    if (c.cocoon > 0) { L.stage = 'cocoon'; }
    return L;
  }
  const [al, ty] = c.form.split('_');
  const tc = ty === 'balanced' ? b.color : C.typeColors[ty];
  L.align = al; L.type = ty;
  if (al === 'light') {
    L.body = mix(tc, A.lightTint, 0.6); L.accent = A.lightAccent; L.halo = true;
    L.wings = 'feather'; L.wingSize = ty === 'fly' ? 1.35 : 0.75; L.wingColor = '#ffffff';
    L.belly = '#ffffff'; L.feet = mix(tc, A.lightAccent, 0.5);
  } else if (al === 'dark') {
    L.body = A.darkBody; L.accent = A.darkAccent; L.horns = true; L.marks = true; L.stripe = tc; L.eye = A.darkAccent;
    L.belly = lighten(A.darkBody, 0.14); L.feet = darken(A.darkAccent, 0.35);
    if (ty === 'fly') { L.wings = 'bat'; L.wingSize = 1.3; L.wingColor = darken(A.darkAccent, 0.3); }
  } else {
    L.body = tc; L.accent = darken(tc, 0.3); L.belly = lighten(tc, 0.4); L.feet = darken(tc, 0.2);
    if (ty === 'fly') { L.wings = 'feather'; L.wingSize = 1.2; L.wingColor = lighten(tc, 0.55); }
  }
  L.wisp = L.accent;
  L.fins = ty === 'swim'; L.legs = ty === 'run'; L.ears = ty === 'run'; L.claws = ty === 'climb';
  L.tail = ty === 'climb' ? 'curl' : ty === 'swim' ? 'fin' : null;
  return L;
}

// A pretend creature for previews: sample('baby', 0.5) or sample('adult', 0, 'dark_fly')
export function sample(stage, align = 0, form = null, aff = {}) {
  return { stage, align, form, aff: { run: 0, swim: 0, climb: 0, fly: 0, ...aff } };
}

// What an evolved creature does for you when it comes along on an adventure.
export function companionPerks(D, c) {
  if (c.stage !== 'adult') return [];
  const [al, ty] = c.form.split('_'), CO = D.balance.companion, pct = v => Math.round(v * 100) + '%';
  const type = { run: `Runner: you move ${pct(CO.runSpeed - 1)} faster.`, swim: 'Swimmer: carries you across water to side areas.', climb: 'Climber: pulls you up vine walls to side areas.', fly: 'Flyer: lifts you over chasms to side areas.', balanced: `Balanced: you pick its power (water, fire, earth or wind) each adventure, with a weaker burst. ${pct(CO.balancedDouble)} chance each find is doubled. No other bonus.` }[ty];
  if (ty === 'balanced') return [type];
  const side = { light: `Light: +${CO.lightHearts} heart.`, dark: `Dark: enemies move at ${pct(CO.darkEnemySlow)} speed.`, neutral: `Neutral: ${pct(CO.neutralDouble)} chance each find is doubled.` }[al];
  const el = (D.creatures.elements || {})[ty], WHAT = { fire: 'puts out fires', bramble: 'burns brambles', boulder: 'cracks boulders', fog: 'blows fog away' };
  return el ? [type, `${el.name} power: ${WHAT[el.clears] || 'clears ' + el.clears}.`, side] : [type, side];
}
