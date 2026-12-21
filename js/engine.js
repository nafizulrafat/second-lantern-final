// The Second Lantern — small canvas engine (no libraries, runs from file://).
'use strict';
const GW = 480, GH = 270, TS = 16;
const FONT = '"Noto Sans Bengali","Nirmala UI","Vrinda","Shonar Bangla","Kohinoor Bangla",sans-serif';
const SAVE_KEY = 'second_lantern_save_v1';

// ---------------------------------------------------------------- canvas
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const low = document.createElement('canvas'); low.width = GW; low.height = GH;
const lctx = low.getContext('2d');
const lightCv = document.createElement('canvas'); lightCv.width = GW; lightCv.height = GH;
const lightCtx = lightCv.getContext('2d');
let SCALE = 2, DPR = 1;

const stage = document.getElementById('stage');
function resize() {
  DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const touch = document.body.classList.contains('touch');
  const W = window.innerWidth, Hfull = window.innerHeight;
  const portrait = Hfull > W;
  let H = Hfull;
  if (touch && portrait) { H = Math.min(Math.round(W * GH / GW), Math.round(Hfull * 0.6)); stage.style.height = H + 'px'; }
  else stage.style.height = '';
  const s = Math.min(W / GW, H / GH);
  SCALE = (!touch && s >= 1) ? Math.floor(s) : s; // phones fill the screen, desktops keep crisp whole-number scaling
  screen.style.width = Math.floor(GW * SCALE) + 'px'; screen.style.height = Math.floor(GH * SCALE) + 'px';
  screen.width = Math.round(GW * SCALE * DPR); screen.height = Math.round(GH * SCALE * DPR);
}
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
window.addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- assets
const IMG = {};
function loadAll(onProgress) {
  const names = Object.keys(SHEETS);
  let done = 0;
  return Promise.all(names.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { IMG[n] = im; done++; onProgress && onProgress(done / names.length); res(); };
    im.onerror = () => { console.warn('missing asset', n); done++; res(); };
    im.src = (window.EMBED && window.EMBED[n]) || ('assets/' + n + '.png');
  })));
}
function frame(ctx, sheet, i, x, y, flip = false, alpha = 1) {
  const im = IMG[sheet]; if (!im) return;
  const [fw, fh] = SHEETS[sheet];
  const cols = Math.max(1, Math.floor(im.width / fw));
  const sx = (i % cols) * fw, sy = Math.floor(i / cols) * fh;
  x = Math.round(x); y = Math.round(y);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save(); ctx.translate(x + fw, y); ctx.scale(-1, 1);
    ctx.drawImage(im, sx, sy, fw, fh, 0, 0, fw, fh); ctx.restore();
  } else ctx.drawImage(im, sx, sy, fw, fh, x, y, fw, fh);
  if (alpha !== 1) ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- input
const keys = {}; const pressed = {};
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'a', Enter: 'a', KeyE: 'a', KeyZ: 'a', Escape: 'b', KeyX: 'b', Backspace: 'b', KeyN: 'book', KeyI: 'book', Tab: 'book',
  KeyM: 'mute',
};
window.addEventListener('keydown', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!keys[k]) pressed[k] = true;
  keys[k] = true;
  if (k === 'mute' && !e.repeat) toggleMute();
});
window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function hit(k) { if (pressed[k]) { pressed[k] = false; return true; } return false; }
function clearPressed() { for (const k in pressed) pressed[k] = false; }
// touch buttons (pointer events: several fingers at once work)
document.querySelectorAll('[data-key]').forEach(btn => {
  const k = btn.dataset.key;
  const down = e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) { } if (!keys[k]) pressed[k] = true; keys[k] = true; btn.classList.add('on'); };
  const up = e => { e.preventDefault(); keys[k] = false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
});
// analogue-style d-pad: drag a thumb anywhere on it, 8 directions
(function () {
  const pad = document.getElementById('dpad'), knob = document.getElementById('knob');
  if (!pad) return;
  let id = null;
  const set = (k, v) => { if (v && !keys[k]) pressed[k] = true; keys[k] = v; };
  const clear = () => { id = null; ['up', 'down', 'left', 'right'].forEach(k => keys[k] = false); knob.style.transform = ''; };
  const move = e => {
    const r = pad.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width * 0.32;
    if (len > max) { dx *= max / len; dy *= max / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = r.width * 0.09, on = len > dead;
    set('right', on && dx > len * 0.38); set('left', on && dx < -len * 0.38);
    set('down', on && dy > len * 0.38); set('up', on && dy < -len * 0.38);
  };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch (_) { } move(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  pad.addEventListener('pointerup', e => { if (e.pointerId === id) clear(); });
  pad.addEventListener('pointercancel', clear);
  const fb = document.getElementById('fullBtn');
  if (fb) fb.addEventListener('pointerdown', e => {
    e.preventDefault();
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el);
    setTimeout(resize, 300);
  });
  document.addEventListener('fullscreenchange', () => setTimeout(resize, 100));
})();
// tap on the screen = A (handy on phones for dialogue)
screen.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || G.mode !== 'play') pressed.a = true; });

// ---------------------------------------------------------------- state
const G = {
  mode: 'loading', t: 0, map: null, cam: { x: 0, y: 0 },
  fade: 0, fadeTarget: 0, banner: null, toast: null,
  state: null, busy: false, ui: null,
};

// ---------------------------------------------------------------- audio
const AUDIO = {
  music: new Audio(),
  amb: new Audio(),
  muted: false,
  musicName: '',
  ambName: '',
  unlocked: false,
};
AUDIO.music.loop = true;
AUDIO.amb.loop = true;
AUDIO.music.volume = 0.55;
AUDIO.amb.volume = 0.45;
try { AUDIO.muted = localStorage.getItem('second_lantern_mute') === '1'; } catch (e) { }
function unlockAudio() {
  AUDIO.unlocked = true;
  if (AUDIO.muted) return;
  if (AUDIO.music.paused && AUDIO.musicName) AUDIO.music.play().catch(() => {});
  if (AUDIO.amb.paused && AUDIO.ambName) AUDIO.amb.play().catch(() => {});
}
window.addEventListener('keydown', unlockAudio, { capture: true });
window.addEventListener('pointerdown', unlockAudio, { capture: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { AUDIO.music.pause(); AUDIO.amb.pause(); }
  else unlockAudio();
});
function setLoopTrack(element, slot, name) {
  if (AUDIO[slot + 'Name'] === name) return;
  AUDIO[slot + 'Name'] = name;
  if (!name) { element.pause(); return; }
  element.src = 'audio/' + name + '.mp3';
  element.volume = slot === 'music' ? 0.55 : 0.45;
  if (AUDIO.unlocked && !AUDIO.muted) element.play().catch(() => {});
}
function updateAudio() {
  if (AUDIO.muted) {
    AUDIO.music.pause();
    AUDIO.amb.pause();
    return;
  }

  let music = 'music_ch' + Math.min(4, Math.max(1, (G.state && G.state.chapter) || 1));
  if (G.mode === 'title') music = 'music_title';
  if (G.mode === 'end') music = 'music_end';
  if (G.mode === 'loading') music = '';
  setLoopTrack(AUDIO.music, 'music', music);

  let amb = '';
  if (G.mode === 'title') amb = 'amb_river';
  else if (G.mode === 'boat') amb = 'amb_birds';
  else if (G.mode === 'ride') amb = G.rideS && G.rideS.water ? 'amb_river' : 'amb_wind';
  else if (G.mode === 'travel' || G.mode === 'card' || G.mode === 'cut' || G.mode === 'end' || G.mode === 'loading') amb = '';
  else if (G.map) {
    const light = currentLight();
    if (light === 'indoor') amb = 'amb_room';
    else if (light === 'night') amb = 'amb_night';
    else if (G.state && G.state.chapter === 1) amb = 'amb_river';
    else if (G.state && G.state.chapter === 2) amb = 'amb_birds';
    else if (G.state && G.state.chapter === 3) amb = 'amb_wind';
    else amb = light === 'dusk' ? 'amb_night' : 'amb_birds';
  }
  setLoopTrack(AUDIO.amb, 'amb', amb);
  if (AUDIO.unlocked) {
    AUDIO.music.volume = (G.mode === 'dialog' || G.mode === 'cut') ? 0.18 : 0.55;
  }
}
function toggleMute() {
  AUDIO.muted = !AUDIO.muted;
  try { localStorage.setItem('second_lantern_mute', AUDIO.muted ? '1' : '0'); } catch (e) { }
  if (AUDIO.muted) { AUDIO.music.pause(); AUDIO.amb.pause(); G.toast = { text: 'শব্দ বন্ধ (M)', t: 1.4 }; }
  else { unlockAudio(); G.toast = { text: 'শব্দ চালু (M)', t: 1.4 }; }
}
function newState() {
  return { chapter: 1, map: 'c1_ghat', x: 0, y: 0, dir: 'up', flags: {}, items: ['lantern', 'notebook'], tickets: [], clues: [], goal: '' };
}
function save() {
  if (!G.state) return;
  const p = G.player;
  if (p && G.map) { G.state.map = G.map.id; G.state.x = Math.round(p.x); G.state.y = Math.round(p.y); G.state.dir = p.dir; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.state)); } catch (e) { }
}
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
const F = n => !!(G.state && G.state.flags[n]);
const has = n => G.state.items.includes(n);
function cond(c) {
  if (!c) return true;
  if (Array.isArray(c)) return c.every(cond);
  if (c[0] === '!') return !cond(c.slice(1));
  if (c.startsWith('item:')) return has(c.slice(5));
  return F(c);
}

// ---------------------------------------------------------------- map
function tileInfo(map, n) {
  if (n < 0) return null;
  n = n % 10000;
  const ts = map.tilesets[Math.floor(n / 100)], idx = n % 100;
  return { ts, idx, rule: TILE_RULES[ts] };
}
function tileBlocked(map, tx, ty, canoe) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  if (!canoe && map.solid && map.solid[ty][tx] === '1') return true;
  const layers = map.layers;
  for (let L = layers.length - 1; L >= 0; L--) {
    const n = layers[L][ty][tx];
    if (n < 0) continue;
    const info = tileInfo(map, n);
    const r = info.rule;
    if (canoe) return !(r && r.water);
    if (!r || !r.block) return false;
    return r.block === 'all' || r.block.includes(info.idx);
  }
  return true;
}
function solidAt(px, py, canoe) {
  const m = G.map;
  if (tileBlocked(m, Math.floor(px / TS), Math.floor(py / TS), canoe)) return true;
  if (m.walls) for (const r of m.walls) if (px >= r[0] && px < r[0] + r[2] && py >= r[1] && py < r[1] + r[3]) return true;
  if (canoe) return false;
  for (const e of G.ents) {
    if (!e.box || e.hidden) continue;
    const [bw, bh] = e.box;
    if (px >= e.x - bw / 2 && px < e.x + bw / 2 && py >= e.y - bh && py < e.y) return true;
  }
  return false;
}
function boxFree(x, y, w, h, canoe) {
  return !solidAt(x - w / 2, y - h, canoe) && !solidAt(x + w / 2 - 0.01, y - h, canoe) &&
    !solidAt(x - w / 2, y - 0.01, canoe) && !solidAt(x + w / 2 - 0.01, y - 0.01, canoe) &&
    !solidAt(x, y - 0.01, canoe) && !solidAt(x, y - h, canoe);
}

function buildEntities(map) {
  const ents = [];
  for (const p of map.props || []) {
    if (p.cond && !cond(p.cond)) continue;
    ents.push(Object.assign({ kind: 'prop' }, p));
  }
  for (const n of map.npcs || []) {
    if (n.cond && !cond(n.cond)) continue;
    ents.push(Object.assign({ kind: 'npc', box: [12, 6], anim: 0, frames: n.frames || [0, 1], fps: n.fps || 1.6 }, n));
  }
  for (const v of map.vehicles || []) {
    if (v.cond && !cond(v.cond)) continue;
    const fw = SHEETS[v.sheet][0];
    ents.push(Object.assign({ kind: 'veh', x: v.dir > 0 ? -fw - Math.random() * 200 : map.w * TS + fw + Math.random() * 200, fw }, v));
  }
  return ents;
}

function enterMap(id, x, y, dir) {
  const map = MAPS[id];
  if (!map) { console.error('no map', id); return; }
  G.map = map;
  G.ents = buildEntities(map);
  const canoe = !!map.canoe;
  G.player = { x, y, dir: dir || 'down', moving: false, anim: 0, canoe, pose: null };
  G.state.map = id;
  if (map.chapter) G.state.chapter = map.chapter;
  G.fx = []; G.orbs = (map.orbs || []).filter(o => !o.cond || cond(o.cond)).map(o => Object.assign({}, o, { t: 0 }));
  centerCam(true);
  G.banner = { text: map.name, t: 3.2 };
  save();
  checkOnEnter();
}
function checkOnEnter() {
  if (G.busy || !G.map || !G.map.onEnter) return;
  for (const tr of G.map.onEnter) if (!F('seen_' + tr.id) && cond(tr.cond)) { runScript(DIALOG[tr.script], 'seen_' + tr.id); break; }
}

function centerCam(snap) {
  const m = G.map, p = G.player;
  const mw = m.w * TS, mh = m.h * TS;
  let tx = p.x - GW / 2, ty = p.y - 16 - GH / 2;
  tx = mw <= GW ? (mw - GW) / 2 : Math.max(0, Math.min(mw - GW, tx));
  ty = mh <= GH ? (mh - GH) / 2 : Math.max(0, Math.min(mh - GH, ty));
  if (snap) { G.cam.x = tx; G.cam.y = ty; } else { G.cam.x += (tx - G.cam.x) * 0.15; G.cam.y += (ty - G.cam.y) * 0.15; }
}

// ---------------------------------------------------------------- update (play)
const SPEED = 72;
function updatePlay(dt) {
  const p = G.player, m = G.map;
  if (hit('book')) { openNotebook(); return; }
  let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  p.moving = !!(dx || dy);
  if (p.moving) {
    if (Math.abs(dx) > Math.abs(dy) || (dx && !dy)) p.dir = dx > 0 ? 'right' : 'left'; else if (dy) p.dir = dy > 0 ? 'down' : 'up';
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    const sp = (p.canoe ? 56 : SPEED) * dt;
    const bw = p.canoe ? 26 : 10, bh = p.canoe ? 10 : 5;
    if (dx) { // corner forgiveness: when blocked, nudge sideways past edges (up to 7px)
      const nx = p.x + dx * sp;
      if (boxFree(nx, p.y, bw, bh, p.canoe)) p.x = nx; else if (!dy) slide(p, 'y', nx, sp, bw, bh);
    }
    if (dy) {
      const ny = p.y + dy * sp;
      if (boxFree(p.x, ny, bw, bh, p.canoe)) p.y = ny; else if (!dx) slide(p, 'x', ny, sp, bw, bh);
    }
    p.anim += dt * (p.canoe ? 5 : 8);
    if (p.canoe && Math.random() < dt * 6) G.fx.push({ sheet: 'fx_travel', f0: 0, n: 4, x: p.x - (p.dir === 'right' ? 24 : p.dir === 'left' ? -8 : 8), y: p.y - 8, t: 0, life: 0.7 });
  } else p.anim += dt * 2;
  p.pose = null;

  // exits
  for (const ex of m.exits || []) {
    if (p.x >= ex.x * TS && p.x < (ex.x + ex.w) * TS && p.y >= ex.y * TS && p.y < (ex.y + ex.h) * TS) {
      if (!cond(ex.cond)) {
        if (ex.msg && !G.exitMsgCooldown) { G.exitMsgCooldown = 1; runScript(DIALOG[ex.msg] || [{ s: 'moon', t: ex.msg }]); }
        // push back
        p.x -= dx * SPEED * dt * 2; p.y -= dy * SPEED * dt * 2;
        return;
      }
      if (ex.script) { runScript(DIALOG[ex.script]); return; }
      transition(ex.to, ex.tx * TS + 8, ex.ty * TS + 12, ex.dir || p.dir);
      return;
    }
  }
  G.exitMsgCooldown = Math.max(0, (G.exitMsgCooldown || 0) - dt);
  // step triggers
  for (const tr of m.triggers || []) {
    if (tr.once !== false && F('seen_' + tr.id)) continue;
    if (!cond(tr.cond)) continue;
    if (p.x >= tr.x * TS && p.x < (tr.x + tr.w) * TS && p.y >= tr.y * TS && p.y < (tr.y + tr.h) * TS) {
      runScript(DIALOG[tr.script] || tr.script, tr.once === false ? null : 'seen_' + tr.id); return;
    }
  }
  // interact
  const target = findTarget();
  G.target = target;
  if (hit('a') && target) {
    clearPressed();
    if (target.kind === 'npc') { faceEach(target); }
    const scr = pickTalk(target.talk);
    if (scr) runScript(scr);
  }
}

function slide(p, axis, target, sp, bw, bh) {
  for (let off = 1; off <= 7; off++) for (const sg of [-1, 1]) {
    const o = sg * off;
    const ok = axis === 'y' ? boxFree(p.x, p.y + o, bw, bh, p.canoe) && boxFree(target, p.y + o, bw, bh, p.canoe)
                            : boxFree(p.x + o, p.y, bw, bh, p.canoe) && boxFree(p.x + o, target, bw, bh, p.canoe);
    if (ok) { p[axis] += sg * Math.min(sp, off); return true; }
  }
  return false;
}

function pickTalk(talk) {
  if (!talk) return null;
  if (typeof talk === 'string') return TALK[talk] ? pickTalk(TALK[talk]) : (DIALOG[talk] || null);
  for (const opt of talk) if (cond(opt.if)) return DIALOG[opt.s] || opt.s;
  return null;
}

function faceEach(npc) {
  const p = G.player;
  const dx = npc.x - p.x, dy = npc.y - p.y;
  if (!p.canoe) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

function findTarget() {
  const p = G.player;
  const fx = p.x + (p.dir === 'right' ? 12 : p.dir === 'left' ? -12 : 0);
  const fy = p.y - 4 + (p.dir === 'down' ? 12 : p.dir === 'up' ? -12 : 0);
  let best = null, bd = 1e9;
  for (const e of G.ents) {
    if (!e.talk || e.hidden) continue;
    if (!pickTalk(e.talk)) continue;
    const ex = e.x, ey = e.y - (e.ty || 4);
    const d = Math.hypot(ex - fx, ey - fy);
    const reach = e.reach || (e.kind === 'npc' ? 20 : 22);
    if (d < reach && d < bd) { bd = d; best = e; }
  }
  for (const h of G.map.spots || []) {
    if (h.cond && !cond(h.cond)) continue;
    const cx = (h.x + h.w / 2) * TS, cy = (h.y + h.h / 2) * TS;
    if (fx > h.x * TS - 9 && fx < (h.x + h.w) * TS + 9 && fy > h.y * TS - 9 && fy < (h.y + h.h) * TS + 9) {
      const d = Math.hypot(cx - fx, cy - fy);
      if (d < bd) { bd = d; best = Object.assign({ kind: 'spot', x: cx, y: cy + 4 }, h); }
    }
  }
  return best;
}

function updateWorld(dt) {
  for (const e of G.ents) {
    if (e.kind === 'npc') e.anim += dt * e.fps;
    if (e.kind === 'veh') {
      e.anim = (e.anim || 0) + dt * 8;
      e.x += e.dir * e.speed * dt;
      const mw = G.map.w * TS;
      if (e.dir > 0 && e.x > mw + 40) e.x = -e.fw - 40 - Math.random() * 300;
      if (e.dir < 0 && e.x < -e.fw - 40) e.x = mw + 40 + Math.random() * 300;
      if (e.dust && Math.random() < dt * 5) G.fx.push({ sheet: 'fx_travel', f0: 4, n: 4, x: e.x + (e.dir > 0 ? -e.fw / 2 + 4 : e.fw / 2 - 18), y: e.y - 14, t: 0, life: 0.5 });
      if (e.wake && Math.random() < dt * 4) G.fx.push({ sheet: 'fx_travel', f0: 0, n: 4, x: e.x + (e.dir > 0 ? -e.fw / 2 - 4 : e.fw / 2 - 10), y: e.y - 12, t: 0, life: 0.7 });
    }
  }
  G.fx = G.fx.filter(f => (f.t += dt) < f.life);
  for (const o of G.orbs) {
    o.t += dt;
    if (o.path) { // drift along a loop of points
      const P = o.path, seg = (o.t * (o.speed || 0.15)) % P.length;
      const i = Math.floor(seg), f = seg - i, a = P[i], b = P[(i + 1) % P.length];
      o.x = (a[0] + (b[0] - a[0]) * f) * TS; o.y = (a[1] + (b[1] - a[1]) * f) * TS;
    }
  }
}

// ---------------------------------------------------------------- draw world
function playerSprite() {
  const p = G.player;
  if (p.canoe) {
    const f = Math.floor(p.anim) % 4;
    if (p.dir === 'right' || p.dir === 'left') return { sheet: 'veh_ch4_canoe_right', f: p.moving ? f : 0, flip: p.dir === 'left', ox: 24, oy: 40 };
    return { sheet: 'veh_ch4_canoe_updown', f: (p.dir === 'down' ? 0 : 2) + (p.moving ? Math.floor(p.anim) % 2 : 0), flip: false, ox: 24, oy: 42 };
  }
  if (p.pose) return { sheet: p.pose.sheet, f: p.pose.f, flip: false, ox: 16, oy: 31 };
  const f4 = Math.floor(p.anim) % 4, f2 = Math.floor(p.anim) % 2;
  if (p.moving) {
    if (p.dir === 'down') return { sheet: 'moon_walk_down', f: f4, ox: 16, oy: 31 };
    if (p.dir === 'up') return { sheet: 'moon_walk_up', f: f4, ox: 16, oy: 31 };
    return { sheet: 'moon_walk_right', f: f4, flip: p.dir === 'left', ox: 16, oy: 31 };
  }
  const base = p.dir === 'down' ? 0 : p.dir === 'up' ? 2 : 4;
  return { sheet: 'moon_idle', f: base + f2, flip: p.dir === 'left', ox: 16, oy: 31 };
}

function drawShadow(ctx, x, y, w) {
  ctx.fillStyle = 'rgba(20,10,30,0.28)';
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y - 1), w, 2.5, 0, 0, Math.PI * 2); ctx.fill();
}

function drawWorld(ctx) {
  const m = G.map, cx = Math.round(G.cam.x), cy = Math.round(G.cam.y);
  ctx.fillStyle = m.bg || '#1b1424'; ctx.fillRect(0, 0, GW, GH);
  ctx.save(); ctx.translate(-cx, -cy);
  const x0 = Math.max(0, Math.floor(cx / TS)), y0 = Math.max(0, Math.floor(cy / TS));
  const x1 = Math.min(m.w, x0 + GW / TS + 2), y1 = Math.min(m.h, y0 + GH / TS + 2);
  const af = Math.floor(G.t * 3) % 4;
  for (const L of m.layers) for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
    let n = L[ty][tx]; if (n < 0) continue;
    const fl = n >= 10000; n = n % 10000;
    const ts = m.tilesets[Math.floor(n / 100)], idx = n % 100, r = TILE_RULES[ts];
    frame(ctx, ts, r && r.anim ? (idx + af + tx + ty) % r.anim : idx, tx * TS, ty * TS, fl);
  }
  // flat props (rugs, jetties drawn under characters)
  const list = [];
  for (const e of G.ents) if (!e.hidden) (e.flat ? drawEnt(ctx, e) : list.push(e));
  list.push({ kind: 'player', y: G.player.y });
  list.sort((a, b) => (a.y + (a.dz || 0)) - (b.y + (b.dz || 0)));
  for (const e of list) e.kind === 'player' ? drawPlayer(ctx) : drawEnt(ctx, e);
  for (const f of G.fx) frame(ctx, f.sheet, f.f0 + Math.min(f.n - 1, Math.floor(f.t / f.life * f.n)), f.x, f.y);
  for (const o of G.orbs) {
    const bob = Math.sin(G.t * 2 + (o.ph || 0)) * 2;
    frame(ctx, 'fx_lights', 4 + Math.floor(G.t * 5) % 4, o.x - 8, o.y - 8 + bob);
    ctx.fillStyle = 'rgba(255,210,120,0.25)'; ctx.fillRect(Math.round(o.x - 1), Math.round(o.y + 6), 2, 10 + Math.sin(G.t * 3) * 2);
  }
  // interaction hint
  if (G.mode === 'play' && G.target && !G.busy) {
    const t = G.target, bob = Math.sin(G.t * 6) > 0 ? 0 : 1;
    const hx = Math.round(t.x), hy = Math.round(t.y - (t.kind === 'npc' ? 38 : (t.hintY || 30))) + bob;
    ctx.fillStyle = '#2a1f3d'; ctx.fillRect(hx - 4, hy - 5, 9, 9);
    ctx.fillStyle = '#f7d27a'; ctx.fillRect(hx - 3, hy - 4, 7, 7);
    ctx.fillStyle = '#2a1f3d'; ctx.fillRect(hx, hy - 3, 1, 3); ctx.fillRect(hx, hy + 1, 1, 1);
  }
  ctx.restore();
}

function drawEnt(ctx, e) {
  if (e.kind === 'prop') {
    const [fw, fh] = SHEETS[e.sheet];
    if (e.shadow) drawShadow(ctx, e.x, e.y, fw / 3);
    frame(ctx, e.sheet, e.f || 0, e.x - fw / 2, e.y - fh + (e.oy || 0), e.flip);
  } else if (e.kind === 'npc') {
    drawShadow(ctx, e.x, e.y, 6);
    let f = e.frames[Math.floor(e.anim) % e.frames.length];
    if (e.talking && e.talkFrames) f = e.talkFrames[Math.floor(G.t * 2) % e.talkFrames.length];
    frame(ctx, e.sheet, f, e.x - 16, e.y - 31, e.flip, e.alpha || 1);
  } else if (e.kind === 'veh') {
    const [fw, fh] = SHEETS[e.sheet];
    if (!e.wake) drawShadow(ctx, e.x, e.y, fw / 3);
    frame(ctx, e.sheet, Math.floor(e.anim) % 4, e.x - fw / 2, e.y - fh + 2, e.dir < 0);
  }
}
function drawPlayer(ctx) {
  const p = G.player, s = playerSprite();
  if (!p.canoe) drawShadow(ctx, p.x, p.y, 6);
  frame(ctx, s.sheet, s.f, p.x - s.ox, p.y - s.oy, s.flip);
}

// ---------------------------------------------------------------- light, fog, colour
let fogCv = null;
function makeFog() {
  fogCv = document.createElement('canvas'); fogCv.width = 256; fogCv.height = 160;
  const c = fogCv.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const x = rnd() * 256, y = rnd() * 160, r = 14 + rnd() * 34;
    for (const ox of [-256, 0, 256]) for (const oy of [-160, 0, 160]) {
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, 'rgba(225,225,240,0.16)'); g.addColorStop(1, 'rgba(225,225,240,0)');
      c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}
const LIGHT = {
  day: null,
  dusk: { tint: 'rgba(255,120,80,0.18)', dark: 'rgba(40,18,70,0.42)', lamp: 62 },
  dawn: { tint: 'rgba(255,200,170,0.14)', dark: 'rgba(60,50,90,0.18)', lamp: 50 },
  night: { tint: null, dark: 'rgba(8,10,34,0.72)', lamp: 70 },
  indoor: { tint: 'rgba(90,40,120,0.12)', dark: 'rgba(20,8,30,0.55)', lamp: 70 },
  memory: { tint: 'rgba(160,120,60,0.25)', dark: 'rgba(30,20,10,0.35)', lamp: 60 },
};
function currentLight() { const m = G.map; return (m.lightIf && cond(m.lightIf[0])) ? m.lightIf[1] : m.light || 'day'; }
function drawLight(ctx) {
  const L = LIGHT[currentLight()];
  const cx = G.cam.x, cy = G.cam.y;
  if (L) {
    if (L.tint) { ctx.fillStyle = L.tint; ctx.fillRect(0, 0, GW, GH); }
    const lc = lightCtx;
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, GW, GH); lc.fillStyle = L.dark; lc.fillRect(0, 0, GW, GH);
    lc.globalCompositeOperation = 'destination-out';
    const flick = 1 + Math.sin(G.t * 9) * 0.03 + Math.sin(G.t * 23) * 0.02;
    const lights = [];
    const p = G.player;
    lights.push([p.x + (p.dir === 'left' ? -4 : p.dir === 'right' ? 4 : -3), p.y - 12, L.lamp * flick, 1]);
    for (const e of G.ents) if (e.light && !e.hidden) lights.push([e.x + (e.lx || 0), e.y - (e.ly || 16), e.light * flick, 0.55]);
    for (const l of G.map.lights || []) if (!l.cond || cond(l.cond)) lights.push([l[0] * TS, l[1] * TS, l[2] * flick, 0.55]);
    for (const o of G.orbs) lights.push([o.x, o.y, 46 + Math.sin(G.t * 2) * 6, 0.9]);
    for (const [x, y, r, k] of lights) {
      const g = lc.createRadialGradient(x - cx, y - cy, 0, x - cx, y - cy, r);
      g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(0.5, `rgba(0,0,0,${0.75 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g; lc.fillRect(x - cx - r, y - cy - r, r * 2, r * 2);
    }
    ctx.drawImage(lightCv, 0, 0);
    // warm glow
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, k] of lights) {
      if (k < 1 && currentLight() === 'dusk') continue;
      const g = ctx.createRadialGradient(x - cx, y - cy, 0, x - cx, y - cy, r * 0.55);
      g.addColorStop(0, 'rgba(255,170,70,0.12)'); g.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = g; ctx.fillRect(x - cx - r, y - cy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (G.map.fog) {
    if (!fogCv) makeFog();
    const a = G.map.fog;
    ctx.globalAlpha = a;
    for (const [sp, off] of [[6, 0], [11, 80]]) {
      const ox = -((G.t * sp + cx * 0.6 + off) % 256), oy = -((cy * 0.6 + off) % 160);
      for (let x = ox; x < GW; x += 256) for (let y = oy; y < GH; y += 160) ctx.drawImage(fogCv, Math.round(x), Math.round(y));
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- UI helpers (drawn on hi-res canvas, 480x270 units)
function U() { const s = SCALE * DPR; sctx.setTransform(s, 0, 0, s, 0, 0); sctx.imageSmoothingEnabled = false; }
function nine(x, y, w, h) {
  const im = IMG.ui_dialog; if (!im) { sctx.fillStyle = '#1a1840'; sctx.fillRect(x, y, w, h); return; }
  const c = 16, s = 0.75, cs = c * s; // draw corners at 12px
  const sx = [0, 16, 32], dx = [x, x + cs, x + w - cs], dw = [cs, w - 2 * cs, cs];
  const dy = [y, y + cs, y + h - cs], dh = [cs, h - 2 * cs, cs];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sctx.drawImage(im, sx[i], sx[j], 16, 16, dx[i], dy[j], dw[i], dh[j]);
}
function wrap(text, maxW, size) {
  sctx.font = `${size}px ${FONT}`;
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(' '); let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (sctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}
function txt(s, x, y, size, color = '#fff6e0', align = 'left', shadow = true) {
  sctx.font = `${size}px ${FONT}`; sctx.textAlign = align; sctx.textBaseline = 'top';
  if (shadow) { sctx.fillStyle = 'rgba(10,6,20,0.85)'; sctx.fillText(s, x + 0.6, y + 0.6); }
  sctx.fillStyle = color; sctx.fillText(s, x, y);
  sctx.textAlign = 'left';
}
function panel(x, y, w, h, a = 0.85) { sctx.fillStyle = `rgba(22,18,52,${a})`; sctx.fillRect(x, y, w, h); sctx.strokeStyle = '#c9a24a'; sctx.lineWidth = 1; sctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
function icon(name, x, y, s = 1) {
  const it = ITEMS[name]; if (!it) return;
  const [sh, i] = it.icon; const im = IMG[sh]; if (!im) return;
  sctx.drawImage(im, (i % 4) * 16, Math.floor(i / 4) * 16, 16, 16, x, y, 16 * s, 16 * s);
}

// ---------------------------------------------------------------- script runner
let waitResolve = null;
function waitA() { return new Promise(r => { waitResolve = r; }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function fadeTo(v, speed = 2.5) { G.fadeTarget = v; G.fadeSpeed = speed; return new Promise(r => { const chk = () => (Math.abs(G.fade - v) < 0.01 ? r() : setTimeout(chk, 16)); chk(); }); }

async function runScript(script, doneFlag) {
  if (!script || G.busy) return;
  G.busy = true; clearPressed();
  if (doneFlag) { G.state.flags[doneFlag] = true; G.ents = mergeEnts(); }
  try { await execList(script); } catch (e) { console.error(e); }
  G.ui = null; G.busy = false; clearPressed();
  for (const e of G.ents) e.talking = false;
  if (G.mode !== 'title' && G.mode !== 'end') { G.mode = G.mode === 'play' || G.mode === 'dialog' || G.mode === 'cut' ? 'play' : G.mode; save(); }
  if (G.mode === 'play') setTimeout(checkOnEnter, 0);
}
async function execList(list) {
  for (const c of list) { const r = await exec(c); if (r === 'stop') return 'stop'; }
}
function findNpc(id) { return G.ents.find(e => e.id === id); }

async function exec(c) {
  if (typeof c === 'string') c = { s: 'moon', t: c };
  if (c.if !== undefined) { if (cond(c.if)) return execList(c.then || []); else return execList(c.else || []); }
  if (c.t !== undefined) return say(c.s, c.f || 0, c.t);
  if (c.give) { for (const it of [].concat(c.give)) if (!has(it)) { G.state.items.push(it); G.toast = { item: it, t: 2.6 }; } save(); return; }
  if (c.take) { G.state.items = G.state.items.filter(i => ![].concat(c.take).includes(i)); return; }
  if (c.flag) { for (const f of [].concat(c.flag)) G.state.flags[f] = true; G.ents = mergeEnts(); return; }
  if (c.unflag) { delete G.state.flags[c.unflag]; G.ents = mergeEnts(); return; }
  if (c.goal) { G.state.goal = c.goal; G.toast = { text: 'নতুন কাজ: ' + c.goal, t: 3 }; return; }
  if (c.clue) { if (!G.state.clues.includes(c.clue)) G.state.clues.push(c.clue); G.toast = { text: 'খাতায় লেখা হলো', t: 2 }; return; }
  if (c.ticket) { if (!G.state.tickets.includes(c.ticket)) G.state.tickets.push(c.ticket); return; }
  if (c.cut) {
    if (!IMG[c.cut]) { if (c.fallback) return cutscene(c.fallback, c.lines || [], c.night, c.extra); if (c.optional) return; }
    return cutscene(c.cut, c.lines || [], c.night, c.fallback && !IMG[c.cut] ? c.extra : null);
  }
  if (c.fadeOut) return fadeTo(1);
  if (c.fadeIn) return fadeTo(0);
  if (c.wait) return sleep(c.wait);
  if (c.goto) {
    await fadeTo(1);
    enterMapQuiet(c.goto, c.x * TS + 8, c.y * TS + 12, c.dir || 'down');
    await sleep(120); await fadeTo(0); return;
  }
  if (c.pose) { G.poseHold = c.pose; G.player.pose = { sheet: c.pose[0], f: c.pose[1] }; return; }
  if (c.anim) { // play frames on the player
    const [sheet, frames, ms] = c.anim;
    for (const f of frames) { G.player.pose = { sheet, f }; G.poseHold = [sheet, f]; await sleep(ms || 260); }
    return;
  }
  if (c.unpose) { G.poseHold = null; G.player.pose = null; return; }
  if (c.npcAnim) { const n = findNpc(c.npcAnim[0]); if (n) { n.frames = c.npcAnim[1]; n.anim = 0; n.fps = c.npcAnim[2] || 2; } return; }
  if (c.show) { const n = findNpc(c.show); if (n) n.hidden = false; return; }
  if (c.hide) { const n = findNpc(c.hide); if (n) n.hidden = true; return; }
  if (c.face) { G.player.dir = c.face; return; }
  if (c.travel) return travel(c.travel);
  if (c.ride) return ride(c.ride);
  if (c.boatride) return boatride();
  if (c.chapterCard) return chapterCard(c.chapterCard);
  if (c.save) { save(); return; }
  if (c.ending) { G.mode = 'end'; G.endT = 0; return 'stop'; }
  if (c.stop) return 'stop';
}
function mergeEnts() {
  // rebuild entities when flags change, keeping animation state and positions of existing ones
  const old = G.ents || [];
  const fresh = buildEntities(G.map);
  for (const e of fresh) { const o = old.find(x => x.id && x.id === e.id && x.kind === e.kind); if (o) { e.anim = o.anim; if (e.kind === 'veh') e.x = o.x; e.hidden = o.hidden; } }
  return fresh;
}
function enterMapQuiet(id, x, y, dir) {
  const map = MAPS[id];
  G.map = map; G.ents = buildEntities(map);
  G.player = { x, y, dir, moving: false, anim: 0, canoe: !!map.canoe, pose: null };
  G.state.map = id; if (map.chapter) G.state.chapter = map.chapter;
  G.fx = []; G.orbs = (map.orbs || []).filter(o => !o.cond || cond(o.cond)).map(o => Object.assign({}, o, { t: 0 }));
  centerCam(true); G.banner = { text: map.name, t: 3 };
}

async function say(who, f, text) {
  G.mode = 'dialog';
  const n = G.ents.find(e => e.kind === 'npc' && e.speaker === who);
  for (const e of G.ents) e.talking = false;
  if (n) n.talking = true;
  G.ui = { type: 'say', who, f, text, shown: 0 };
  clearPressed();
  while (true) {
    await waitA();
    if (G.ui.shown < G.ui.text.length) { G.ui.shown = G.ui.text.length; continue; }
    break;
  }
  G.mode = 'play';
}

async function transition(to, x, y, dir) {
  G.busy = true;
  await fadeTo(1, 4);
  enterMap(to, x, y, dir);
  await sleep(80);
  G.busy = false;
  fadeTo(0, 3);
}

// ---------------------------------------------------------------- cutscenes, cards, travel, rides
async function cutscene(img, lines, night, extra) {
  await fadeTo(1, 3);
  G.mode = 'cut'; G.cut = { img, line: '', extra, t: 0 };
  await fadeTo(0, 2);
  if (!lines.length) { await waitA(); }
  for (const l of lines) {
    const [who, t] = typeof l === 'string' ? ['', l] : l;
    G.cut.who = who; G.cut.line = t; G.cut.shown = 0;
    while (true) { await waitA(); if (G.cut.shown < G.cut.line.length) { G.cut.shown = G.cut.line.length; continue; } break; }
  }
  await fadeTo(1, 3);
  G.mode = 'play'; G.cut = null;
  await fadeTo(0, 3);
}
async function chapterCard(cc) {
  await fadeTo(1, 3);
  G.mode = 'card'; G.card = { title: cc[0], sub: cc[1], t: 0 };
  await fadeTo(0, 2); await sleep(900); await waitA(); await fadeTo(1, 3);
  G.mode = 'play'; G.card = null; await fadeTo(0, 3);
}

const PLACES = { goalundo: [76, 41], gopalganj: [77, 97], bandarban: [275, 125], rangamati: [257, 61], dhaka: [165, 72] };
async function travel(tr) {
  await fadeTo(1, 3);
  G.mode = 'travel';
  G.trav = { from: PLACES[tr.from], to: PLACES[tr.to], via: tr.via ? PLACES[tr.via] : null, icons: tr.icons, ticket: tr.ticket, t: 0, done: false, fromName: tr.fromName, toName: tr.toName };
  await fadeTo(0, 2);
  await sleep(3200);
  G.trav.showTicket = true;
  if (tr.ticket) G.state.tickets.includes(tr.ticket) || G.state.tickets.push(tr.ticket);
  await sleep(500);
  await waitA();
  await fadeTo(1, 3);
  G.mode = 'play'; G.trav = null;
  await fadeTo(0, 3);
}
async function ride(r) {
  await fadeTo(1, 3);
  G.mode = 'ride'; G.rideS = Object.assign({ t: 0 }, r);
  await fadeTo(0, 2); await sleep(r.ms || 3400); await fadeTo(1, 3);
  G.mode = 'play'; G.rideS = null;
  await fadeTo(0, 3);
}

// boat ride on the beel: press A when the blue lily is at the bow
async function boatride() {
  await fadeTo(1, 3);
  G.mode = 'boat';
  const lilies = [];
  const seq = ['p', 'p', 'b', 'p', 'p', 'p', 'b', 'p', 'p', 'b', 'p', 'b'];
  seq.forEach((k, i) => lilies.push({ k, x: 520 + i * 95 + (i % 3) * 17, y: 200 + (i % 2) * 14, done: false }));
  G.boat = { t: 0, lilies, msg: 'নীল শাপলাটা নৌকার সামনে এলে বোতাম চাপো', msgT: 4, got: false, miss: 0 };
  await fadeTo(0, 2);
  while (!G.boat.got) {
    await sleep(16);
    if (G.boat.restart) {
      G.boat.restart = false;
      lilies.forEach((l, i) => { l.x = 520 + i * 95 + (i % 3) * 17; l.done = false; });
    }
  }
  await sleep(900);
  await fadeTo(1, 3); G.mode = 'play'; G.boat = null; await fadeTo(0, 3);
}
function updateBoat(dt) {
  const B = G.boat; B.t += dt; B.msgT -= dt;
  const bowX = 196, sp = 52;
  for (const l of B.lilies) l.x -= sp * dt;
  if (hit('a')) {
    let near = null;
    for (const l of B.lilies) if (!l.done && Math.abs(l.x - bowX) < 20) near = l;
    if (near && near.k === 'b') { near.done = true; B.got = true; B.msg = 'পেয়েছি! নীল শাপলা।'; B.msgT = 3; }
    else if (near) { near.done = true; B.msg = 'এটা তো গোলাপি শাপলা।'; B.msgT = 1.6; }
    else { B.msg = 'হাত ফসকে গেল, পানিতে ছলাৎ!'; B.msgT = 1.3; }
  }
  const last = B.lilies[B.lilies.length - 1];
  if (!B.got && last.x < -40) { B.restart = true; B.msg = 'টুনু: "চিন্তা নাই আপা, আরেক চক্কর দেই!"'; B.msgT = 2.5; }
}
function drawBoat(ctx) {
  const B = G.boat, bg = IMG.bg_village_dawn;
  if (bg) { const off = (B.t * 14) % bg.width; ctx.drawImage(bg, -off, -40); ctx.drawImage(bg, bg.width - off, -40); }
  // water band
  for (let x = 0; x < GW + 16; x += 16) for (let y = 168; y < GH; y += 16) frame(ctx, 'tiles_ch2_water', (Math.floor(G.t * 3) + x / 16) % 4, x - ((B.t * 52) % 16), y);
  for (const l of B.lilies) {
    if (l.done && l.k === 'b') continue;
    if (l.k === 'b') { frame(ctx, 'items_ch2', 7, l.x - 8, l.y - 10); frame(ctx, 'props_ch2_b', 0, l.x - 16 + 10, l.y - 20, false, 0.7); }
    else frame(ctx, 'props_ch2_b', 0, l.x - 16, l.y - 24);
  }
  frame(ctx, 'veh_ch2_boatride', Math.floor(B.t * 6) % 4, 150, 166);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(196, 214, 1, 10);
}

// ---------------------------------------------------------------- notebook
function openNotebook() { G.prevMode = G.mode; G.mode = 'book'; G.book = { tab: 0, sel: 0 }; clearPressed(); }
function updateBook() {
  const B = G.book, items = G.state.items;
  if (hit('b') || hit('book')) { G.mode = 'play'; clearPressed(); return; }
  if (hit('right')) { B.tab = (B.tab + 1) % 3; B.sel = 0; }
  if (hit('left')) { B.tab = (B.tab + 2) % 3; B.sel = 0; }
  if (hit('down') && B.tab === 0) B.sel = Math.min(items.length - 1, B.sel + 1);
  if (hit('up') && B.tab === 0) B.sel = Math.max(0, B.sel - 1);
  if (hit('a')) { if (B.tab !== 0) { B.tab = (B.tab + 1) % 3; } }
}
function drawBook() {
  const B = G.book, S = G.state;
  sctx.fillStyle = 'rgba(10,6,24,0.6)'; sctx.fillRect(0, 0, GW, GH);
  const bx = 30, by = 18, bw = 420, bh = 236;
  if (IMG.ui_notebook) sctx.drawImage(IMG.ui_notebook, bx, by, bw, bh);
  const ink = '#4a2c1a', soft = '#7a5236';
  const tabs = ['জিনিসপত্র', 'সূত্র', 'টিকিট'];
  tabs.forEach((t, i) => {
    sctx.fillStyle = i === B.tab ? '#c9a24a' : '#6b4630'; sctx.fillRect(70 + i * 62, 6, 58, 16);
    txt(t, 99 + i * 62, 7, 9, i === B.tab ? '#2a1a10' : '#f3dfb8', 'center', false);
  });
  const L = { x: bx + 46, y: by + 24, w: 150 }, R = { x: bx + 226, y: by + 24, w: 150 };
  if (B.tab === 0) {
    txt('আমার কাছে যা আছে', L.x, L.y, 10, ink, 'left', false);
    S.items.forEach((it, i) => {
      const x = L.x + (i % 4) * 37, y = L.y + 20 + Math.floor(i / 4) * 34;
      sctx.fillStyle = i === B.sel ? 'rgba(201,162,74,0.55)' : 'rgba(120,80,40,0.15)'; sctx.fillRect(x - 2, y - 2, 36, 36);
      icon(it, x, y, 2);
    });
    const it = ITEMS[S.items[B.sel]];
    if (it) {
      txt(it.name, R.x, R.y, 11, ink, 'left', false);
      wrap(it.note, R.w, 9).forEach((l, i) => txt(l, R.x, R.y + 20 + i * 14, 9, soft, 'left', false));
    }
    txt('এখন যা করতে হবে:', R.x, R.y + 116, 9, ink, 'left', false);
    wrap(S.goal || '...', R.w, 9).forEach((l, i) => txt(l, R.x, R.y + 130 + i * 13, 9, '#8a2b1a', 'left', false));
  } else if (B.tab === 1) {
    txt('সূত্র', L.x, L.y, 11, ink, 'left', false);
    let y = L.y + 18, col = L;
    for (const c of S.clues) {
      const lines = wrap('• ' + (CLUES[c] || c), 160, 9);
      if (y + lines.length * 13 > by + bh - 26 && col === L) { col = R; y = R.y; }
      lines.forEach(l => { txt(l, col.x, y, 9, soft, 'left', false); y += 13; }); y += 3;
    }
    if (!S.clues.length) txt('এখনো কিছু লিখিনি।', L.x, y, 9, soft, 'left', false);
  } else {
    txt('যাত্রার টিকিট', L.x, L.y, 11, ink, 'left', false);
    let k = 0;
    if (has('ticket1960')) { drawOldTicket(L.x, L.y + 18); k = 1; }
    S.tickets.forEach((t, i) => { const j = i + k; drawTicket(t, (j % 2 ? R.x : L.x), (j % 2 ? R.y : L.y + 18) + Math.floor(j / 2) * 60 + (j % 2 ? 18 : 0)); });
    if (!S.tickets.length && !has('ticket1960')) txt('এখনো কোনো টিকিট নেই।', L.x, L.y + 20, 9, soft, 'left', false);
  }
  txt('← → পাতা বদলাও  ·  ↑ ↓ জিনিস বাছাই  ·  X / খাতা: বন্ধ', GW / 2, GH - 13, 8, '#f3dfb8', 'center');
}
function drawTicket(id, x, y) {
  const T = TICKETS[id]; if (!T || !IMG.ui_tickets) return;
  sctx.drawImage(IMG.ui_tickets, T.cell * 96, 0, 96, 48, x, y, 144, 72 * 0.75);
  txt(T.from + ' → ' + T.to, x + 72, y + 8, 8, '#3a2410', 'center', false);
  txt(T.by + ' · যাত্রী: মুন · ' + T.date, x + 72, y + 20, 7, '#5a3a20', 'center', false);
}
function drawOldTicket(x, y) {
  sctx.fillStyle = '#e8d29a'; sctx.fillRect(x, y, 144, 54); sctx.strokeStyle = '#8a6a3a'; sctx.strokeRect(x + 2.5, y + 2.5, 139, 49);
  icon('ticket1960', x + 6, y + 15, 1.5);
  txt('স্টিমার · মালপত্র', x + 84, y + 8, 8, '#3a2410', 'center', false);
  txt('গোয়ালন্দ ঘাট, ১৯৬০', x + 84, y + 21, 8, '#3a2410', 'center', false);
  txt('যাত্রী: অনু', x + 84, y + 34, 7, '#5a3a20', 'center', false);
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!window.__manual) frameStep(dt);
  requestAnimationFrame(loop);
}
window.__step = (dt) => frameStep(dt); // used by the trailer recorder for exact frames
function frameStep(dt) {
  G.t += dt;
  updateAudio();
  // fade
  if (G.fade !== G.fadeTarget) { const s = (G.fadeSpeed || 2.5) * dt; G.fade = G.fade < G.fadeTarget ? Math.min(G.fadeTarget, G.fade + s) : Math.max(G.fadeTarget, G.fade - s); }
  // A presses resolve script waits
  if (waitResolve && G.fade < 0.05 && hit('a')) { const r = waitResolve; waitResolve = null; r(); }
  if (G.ui && G.ui.type === 'say') G.ui.shown = Math.min(G.ui.text.length, G.ui.shown + dt * 45);
  if (G.cut && G.cut.line) G.cut.shown = Math.min(G.cut.line.length, (G.cut.shown || 0) + dt * 40);
  if (G.poseHold && G.player) G.player.pose = { sheet: G.poseHold[0], f: G.poseHold[1] };

  if (G.mode === 'title') updateTitle(dt);
  else if (G.mode === 'play' && !G.busy) { updatePlay(dt); }
  else if (G.mode === 'book') updateBook();
  else if (G.mode === 'boat') updateBoat(dt);
  else if (G.mode === 'end') { G.endT += dt; if (G.endT > 4 && hit('a')) { G.mode = 'title'; G.titleSel = 0; } }
  if (G.map && ['play', 'dialog', 'book'].includes(G.mode)) { updateWorld(dt); centerCam(false); }
  if (G.banner) G.banner.t -= dt;
  if (G.toast) { G.toast.t -= dt; if (G.toast.t <= 0) G.toast = null; }

  render();
}

function render() {
  // world -> low-res canvas
  lctx.imageSmoothingEnabled = false;
  if (G.map && ['play', 'dialog', 'book'].includes(G.mode)) { drawWorld(lctx); drawLight(lctx); }
  else if (G.mode === 'cut' && G.cut) { lctx.fillStyle = '#000'; lctx.fillRect(0, 0, GW, GH); if (IMG[G.cut.img]) lctx.drawImage(IMG[G.cut.img], 0, 0); drawCutExtra(lctx); }
  else if (G.mode === 'title' || G.mode === 'loading') { lctx.fillStyle = '#0b0a1a'; lctx.fillRect(0, 0, GW, GH); if (IMG.title) lctx.drawImage(IMG.title, 0, 0); drawTitleFx(lctx); }
  else if (G.mode === 'boat') drawBoat(lctx);
  else if (G.mode === 'ride') drawRide(lctx);
  else if (G.mode === 'travel') drawTravelLow(lctx);
  else if (G.mode === 'end') { lctx.fillStyle = '#000'; lctx.fillRect(0, 0, GW, GH); if (IMG.cut_ch4_dawn) { lctx.globalAlpha = Math.min(1, G.endT / 2); lctx.drawImage(IMG.cut_ch4_dawn, 0, 0); lctx.globalAlpha = 1; } }
  else { lctx.fillStyle = '#0b0a1a'; lctx.fillRect(0, 0, GW, GH); }

  sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.imageSmoothingEnabled = false;
  sctx.drawImage(low, 0, 0, screen.width, screen.height);
  U();
  drawUI();
  if (G.fade > 0) { sctx.fillStyle = `rgba(6,4,14,${G.fade})`; sctx.fillRect(0, 0, GW, GH); }
}

function drawUI() {
  const m = G.mode;
  if (m === 'loading') { txt('লোড হচ্ছে… ' + Math.round((G.loadP || 0) * 100) + '%', GW / 2, GH - 30, 12, '#fff', 'center'); return; }
  if (m === 'title') return drawTitleUI();
  if (m === 'book') return drawBook();
  if (m === 'card') { sctx.fillStyle = '#0b0a1a'; sctx.fillRect(0, 0, GW, GH); txt(G.card.title, GW / 2, 100, 22, '#f7d27a', 'center'); txt(G.card.sub, GW / 2, 138, 12, '#d9cfe8', 'center'); txt('বোতাম চাপো', GW / 2, 230, 8, '#8a80a8', 'center'); return; }
  if (m === 'travel') return drawTravelUI();
  if (m === 'ride' && G.rideS) { txt(G.rideS.text || '', GW / 2, 16, 11, '#fff6e0', 'center'); return; }
  if (m === 'boat') { const B = G.boat; if (B.msgT > 0) { panel(90, 14, 300, 24); txt(B.msg, GW / 2, 19, 10, '#fff6e0', 'center', false); } return; }
  if (m === 'end') return drawEndUI();
  if (m === 'cut' && G.cut) {
    if (G.cut.line) {
      sctx.fillStyle = 'rgba(8,6,20,0.72)'; sctx.fillRect(0, GH - 52, GW, 52);
      const sp = SPEAKERS[G.cut.who];
      const shown = G.cut.line.slice(0, Math.floor(G.cut.shown || 0));
      let y = GH - 46;
      if (sp && sp[0]) { txt(sp[0], 20, y, 9, '#f7d27a'); y += 12; }
      wrap(shown, GW - 40, 10).forEach((l, i) => txt(l, 20, y + i * 14, 10));
    }
    return;
  }
  if (!G.map) return;
  // location banner
  if (G.banner && G.banner.t > 0) {
    const a = Math.min(1, G.banner.t, 3.2 - G.banner.t + 0.2);
    sctx.globalAlpha = Math.max(0, a); panel(GW / 2 - 90, 10, 180, 22); txt(G.banner.text, GW / 2, 14, 10, '#f7d27a', 'center', false); sctx.globalAlpha = 1;
  }
  // toast
  if (G.toast) {
    const t = G.toast; sctx.globalAlpha = Math.min(1, t.t * 2);
    if (t.item) { panel(GW - 176, 40, 168, 26); icon(t.item, GW - 171, 45); txt('পেলাম: ' + ITEMS[t.item].name, GW - 150, 46, 9, '#fff6e0', 'left', false); }
    else {
      const lines = wrap(t.text, 220, 9), w = Math.min(236, 16 + Math.max(...lines.map(l => sctx.measureText(l).width)));
      panel(GW - w - 8, 40, w, 10 + lines.length * 12); lines.forEach((l, i) => txt(l, GW - w - 2, 44 + i * 12, 9, '#fff6e0', 'left', false));
    }
    sctx.globalAlpha = 1;
  }
  // corner hint
  if (m === 'play' && !G.busy && G.state && !window.__manual && !document.body.classList.contains('touch')) {
    sctx.globalAlpha = 0.75; txt('খাতা: N', GW - 6, GH - 12, 7, '#e8e0ff', 'right'); sctx.globalAlpha = 1;
  }
  if (m === 'dialog' && G.ui && G.ui.type === 'say') drawSay();
}

function drawSay() {
  const u = G.ui, sp = SPEAKERS[u.who] || [u.who, null];
  const x = 8, y = 192, w = GW - 16, h = 72;
  nine(x, y, w, h);
  let tx = x + 14;
  if (sp[1] && IMG[sp[1]]) {
    sctx.fillStyle = 'rgba(255,240,210,0.10)'; sctx.fillRect(x + 8, y + 5, 62, 62);
    sctx.drawImage(IMG[sp[1]], (u.f || 0) * 64, 0, 64, 64, x + 7, y + 4, 64, 64);
    tx = x + 80;
  }
  if (sp[0]) txt(sp[0], tx, y + 8, 9, '#f7d27a');
  const shown = u.text.slice(0, Math.floor(u.shown));
  wrap(shown, w - (tx - x) - 16, 10).slice(0, 3).forEach((l, i) => txt(l, tx, y + 22 + i * 14, 10));
  if (u.shown >= u.text.length && Math.floor(G.t * 3) % 2) { sctx.fillStyle = '#f7d27a'; sctx.fillRect(x + w - 18, y + h - 14, 6, 4); sctx.fillRect(x + w - 17, y + h - 10, 4, 2); }
}

// travel map
function drawTravelLow(ctx) {
  ctx.fillStyle = '#2b1d3a'; ctx.fillRect(0, 0, GW, GH);
  if (IMG.ui_bdmap) ctx.drawImage(IMG.ui_bdmap, 0, 0, GW, GH);
}
function drawTravelUI() {
  const T = G.trav; T.t += 1 / 60;
  const K = GW / 320; // map pixels -> screen
  const P = p => [p[0] * K, p[1] * K];
  const names = { goalundo: 'গোয়ালন্দ', gopalganj: 'গোপালগঞ্জ', bandarban: 'বান্দরবান', rangamati: 'রাঙ্গামাটি' };
  const offs = { goalundo: [12, -6], gopalganj: [12, -6], bandarban: [12, -6], rangamati: [12, -6] };
  for (const [k, p] of Object.entries(PLACES)) {
    if (!names[k]) continue;
    const [x, y] = P(p), [ox, oy] = offs[k], w = sctx.measureText ? 0 : 0;
    sctx.font = `9px ${FONT}`; const tw = sctx.measureText(names[k]).width;
    sctx.fillStyle = 'rgba(40,24,12,0.72)'; sctx.fillRect(x + ox - 3, y + oy - 1, tw + 6, 13);
    txt(names[k], x + ox, y + oy, 9, '#fff3d6', 'left', false);
  }
  const pts = [T.from]; if (T.via) pts.push(T.via); pts.push(T.to);
  const total = pts.length - 1, prog = Math.min(1, T.t / 3) * total;
  sctx.strokeStyle = '#b3261e'; sctx.setLineDash([5, 4]); sctx.lineWidth = 2.2; sctx.lineCap = 'round';
  sctx.beginPath();
  let cur = P(pts[0]); sctx.moveTo(cur[0], cur[1]);
  for (let i = 0; i < total; i++) {
    const a = P(pts[i]), b = P(pts[i + 1]), f = Math.max(0, Math.min(1, prog - i));
    if (f <= 0) break;
    cur = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    sctx.lineTo(cur[0], cur[1]);
  }
  sctx.stroke(); sctx.setLineDash([]); sctx.lineWidth = 1;
  const seg = Math.min(total - 1, Math.floor(prog));
  const ic = T.icons[Math.min(seg, T.icons.length - 1)];
  const im = IMG.ui_travel_icons;
  if (im) {
    sctx.drawImage(im, (ic % 4) * 16, Math.floor(ic / 4) * 16, 16, 16, cur[0] - 14, cur[1] - 26, 28, 28);
    const [tx, ty] = P(T.to);
    sctx.drawImage(im, 3 * 16, 16, 16, 16, tx - 7, ty - 26 + Math.sin(G.t * 4) * 1.5, 14, 14);
  }
  if (T.showTicket && T.ticket) { drawTicket(T.ticket, 168, 206); txt('টিকিট খাতায় রাখা হলো', GW / 2, 258, 8, '#fff6e0', 'center'); }
}
function drawRide(ctx) {
  const R = G.rideS; R.t += 1 / 60;
  const bg = IMG[R.bg];
  if (bg) { const off = (R.t * (R.bgSpeed || 40)) % bg.width; ctx.drawImage(bg, -off, R.bgY || 0); ctx.drawImage(bg, bg.width - off, R.bgY || 0); }
  if (R.ground) {
    const [ts, idx, y0] = R.ground;
    for (let x = -16; x < GW + 16; x += 16) for (let y = y0; y < GH; y += 16) frame(ctx, ts, TILE_RULES[ts] && TILE_RULES[ts].anim ? (Math.floor(G.t * 3) + x / 16) % 4 : idx, x - ((R.t * 80) % 16), y);
  }
  const [fw, fh] = SHEETS[R.sheet];
  const x = 190 - fw / 2, y = (R.y || 222) - fh;
  frame(ctx, R.sheet, Math.floor(R.t * 8) % 4, x, y);
  if (Math.random() < 0.3) G.fx.push({ sheet: 'fx_travel', f0: R.water ? 0 : 4, n: 4, x: x - 8 - Math.random() * 6, y: y + fh - 16, t: 0, life: 0.6 });
  G.fx = (G.fx || []).filter(f => (f.t += 1 / 60) < f.life); for (const f of G.fx) { f.x -= 1.5; frame(ctx, f.sheet, f.f0 + Math.min(3, Math.floor(f.t / f.life * 4)), f.x, f.y); }
  if (R.night) { ctx.fillStyle = 'rgba(10,12,40,0.45)'; ctx.fillRect(0, 0, GW, GH); }
}
function drawCutExtra(ctx) {
  const e = G.cut.extra; if (!e) return;
  if (e === 'answer') { // night version of the dawn shore with two lanterns and a far third light
    ctx.fillStyle = 'rgba(10,14,50,0.72)'; ctx.fillRect(0, 0, GW, GH);
    const fl = 1 + Math.sin(G.t * 9) * 0.05;
    for (const [x, y, r] of [[343, 220, 34], [356, 220, 34], [120, 112, 10]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * fl);
      g.addColorStop(0, 'rgba(255,200,110,0.9)'); g.addColorStop(0.25, 'rgba(255,160,70,0.45)'); g.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
    }
    ctx.fillStyle = 'rgba(255,200,120,0.5)'; ctx.fillRect(119, 114, 2, 40 + Math.sin(G.t * 2) * 4);
  }
}

// ---------------------------------------------------------------- title & ending
G.titleSel = 0;
function titleOptions() { return loadSave() ? ['আবার শুরু করো', 'নতুন খেলা'] : ['নতুন খেলা']; }
function updateTitle() {
  const opts = titleOptions();
  if (hit('down') || hit('right')) G.titleSel = (G.titleSel + 1) % opts.length;
  if (hit('up') || hit('left')) G.titleSel = (G.titleSel + opts.length - 1) % opts.length;
  if (hit('a')) {
    const o = opts[G.titleSel];
    if (o === 'নতুন খেলা') startNew(); else continueGame();
  }
}
function drawTitleFx(ctx) {
  // the floating light over the water
  const x = 330 + Math.sin(G.t * 0.3) * 6, y = 168 + Math.sin(G.t * 1.7) * 2;
  const g = ctx.createRadialGradient(x, y, 0, x, y, 22);
  g.addColorStop(0, 'rgba(255,220,140,0.55)'); g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 22, y - 22, 44, 44);
}
function drawTitleUI() {
  sctx.fillStyle = 'rgba(8,6,24,0.35)'; sctx.fillRect(0, 0, GW, 80);
  txt('দ্বিতীয় লণ্ঠন', GW / 2, 16, 28, '#f7d27a', 'center');
  txt('THE SECOND LANTERN', GW / 2, 56, 9, '#d9cfe8', 'center');
  const opts = titleOptions();
  opts.forEach((o, i) => {
    const y = 186 + i * 22, x = 96;
    panel(x - 62, y - 3, 124, 19, i === G.titleSel ? 0.85 : 0.45);
    txt((i === G.titleSel ? '▸ ' : '') + o, x, y, 11, i === G.titleSel ? '#f7d27a' : '#e8e0ff', 'center', false);
  });
  txt('চলা: তীর / WASD · কথা ও বাছাই: Space / E · খাতা: N', GW / 2, GH - 12, 7, '#b8b0d0', 'center');
}
function drawEndUI() {
  const t = G.endT;
  const lines = ENDING_LINES;
  lines.forEach((l, i) => { const a = Math.max(0, Math.min(1, t - 2.2 - i * 1.4)); if (a > 0) { sctx.globalAlpha = a; txt(l, GW / 2, 24 + i * 18, 11, '#fff6e0', 'center'); } });
  sctx.globalAlpha = 1;
  if (t > 4 + lines.length * 1.4) txt('— শেষ —', GW / 2, GH - 30, 12, '#f7d27a', 'center');
}

function startNew() {
  G.state = newState();
  G.mode = 'play';
  const st = START;
  enterMapQuiet(st.map, st.x * TS + 8, st.y * TS + 12, st.dir);
  G.fade = 1; G.fadeTarget = 0;
  runScript(DIALOG.intro, 'seen_intro');
}
function continueGame() {
  const s = loadSave(); if (!s) return startNew();
  G.state = s; G.mode = 'play';
  enterMapQuiet(s.map, s.x, s.y, s.dir);
  G.fade = 1; fadeTo(0);
}

// ---------------------------------------------------------------- boot
(async function boot() {
  G.mode = 'loading';
  requestAnimationFrame(loop);
  if (document.fonts && document.fonts.load) { try { await Promise.race([document.fonts.load('12px "Noto Sans Bengali"', 'অআ'), sleep(2500)]); } catch (e) { } }
  await loadAll(p => G.loadP = p);
  G.mode = 'title';
  window.__ready = true;
})();
