// Keyboard (Mac) and touch (iPhone) controls.
export const input = { x: 0, y: 0, aPressed: false, bPressed: false, cPressed: false, dPressed: false, ePressed: false, jPressed: false, slot: 0, locked: false, touch: false };
const keys = new Set();
const MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const A_KEYS = ['Space', 'Enter', 'KeyZ', 'KeyE'], B_KEYS = ['KeyX', 'ShiftLeft', 'ShiftRight', 'Tab'], C_KEYS = ['KeyC', 'KeyF'], D_KEYS = ['KeyV', 'KeyQ'], E_KEYS = ['KeyR', 'KeyG'];
let stickX = 0, stickY = 0;

export function initInput(onPanelKey) {
  addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (MOVE[e.code] || A_KEYS.includes(e.code) || B_KEYS.includes(e.code) || C_KEYS.includes(e.code) || D_KEYS.includes(e.code) || E_KEYS.includes(e.code) || e.code === 'Escape') e.preventDefault();
    if (input.locked) { if (!e.repeat) onPanelKey(e.code); return; }
    if (e.repeat) return;
    keys.add(e.code);
    if (A_KEYS.includes(e.code)) input.aPressed = true;
    if (B_KEYS.includes(e.code)) input.bPressed = true;
    if (C_KEYS.includes(e.code)) input.cPressed = true;
    if (D_KEYS.includes(e.code)) input.dPressed = true;
    if (E_KEYS.includes(e.code)) input.ePressed = true;
    if (/^Digit[123]$/.test(e.code)) input.slot = +e.code[5]; // the three quick slots
    if (e.code === 'ArrowUp' || e.code === 'KeyW') input.jPressed = true; // jump, in side-view levels
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (A_KEYS.includes(e.code)) e.preventDefault();
  });
  addEventListener('blur', () => keys.clear());

  const touchUI = document.getElementById('touch'), stick = document.getElementById('stick'), knob = document.getElementById('knob');
  const showTouch = () => { if (!input.touch) { input.touch = true; touchUI.hidden = false; } };
  if (matchMedia('(pointer: coarse)').matches) showTouch();
  addEventListener('touchstart', showTouch, { passive: true });

  let sid = null;
  const moveStick = e => {
    const r = stick.getBoundingClientRect(), max = r.width / 2;
    let dx = e.clientX - (r.left + max), dy = e.clientY - (r.top + max);
    const len = Math.hypot(dx, dy); if (len > max) { dx *= max / len; dy *= max / len; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    stickX = Math.abs(dx) < max * 0.18 ? 0 : dx / max; stickY = Math.abs(dy) < max * 0.18 ? 0 : dy / max;
  };
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; try { stick.setPointerCapture(sid); } catch { } moveStick(e); e.preventDefault(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) moveStick(e); });
  const end = e => { if (e.pointerId === sid) { sid = null; stickX = stickY = 0; knob.style.transform = ''; } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  document.getElementById('btnA').addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.aPressed = true; });
  document.getElementById('btnB').addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.bPressed = true; });
  document.getElementById('btnD').addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.dPressed = true; });
  document.getElementById('btnC').addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.cPressed = true; });
  document.getElementById('btnE').addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.ePressed = true; });
  document.getElementById('btnJ').addEventListener('pointerdown', e => { e.preventDefault(); if (!input.locked) input.jPressed = true; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
}

export function readMove() {
  let x = stickX, y = stickY;
  for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
  if (input.flat) { x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y)); } // side view: holding Up to jump must not slow you down
  else { const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; } }
  input.x = input.locked ? 0 : x; input.y = input.locked ? 0 : y;
}
export function endFrame() { input.aPressed = false; input.bPressed = false; input.cPressed = false; input.dPressed = false; input.ePressed = false; input.jPressed = false; input.slot = 0; }
