/* ═══════════════════════════════════════════════════════════════
   PRISM CLASH: OVERDRIVE
   A neon-anime arcade puzzle-fighter. Vanilla JS + Canvas 2D.
   ═══════════════════════════════════════════════════════════════ */
(() => {
'use strict';

// ── Constants & data ────────────────────────────────────────────
const COLS = 6, ROWS = 12, HEAD = 1;
const COLORS = ['ruby', 'sapphire', 'emerald', 'topaz'];
const COLOR_OFFSET = { ruby: 0, sapphire: 3, emerald: 7, topaz: 10, wild: 12 };
const PALETTE = {
  ruby:     { base:'#ff2f6d', mid:'#ff4f86', light:'#ffb5ce', dark:'#8f0a3c', deep:'#43041d', glow:'#ff2f6d', spark:'#ffd0de', css:'#ff2f6d' },
  sapphire: { base:'#2f7bff', mid:'#4e99ff', light:'#bfe4ff', dark:'#0c2a9c', deep:'#06124f', glow:'#3d8bff', spark:'#cfe9ff', css:'#3d8bff' },
  emerald:  { base:'#15e58d', mid:'#4bffb5', light:'#c4ffe4', dark:'#06764d', deep:'#023a27', glow:'#2dffab', spark:'#d0ffec', css:'#2dffab' },
  topaz:    { base:'#ffbd1f', mid:'#ffd95a', light:'#fff6b8', dark:'#b26400', deep:'#5e3200', glow:'#ffc531', spark:'#fff3bf', css:'#ffc531' },
  wild:     { base:'#ff5fd9', mid:'#9af8ff', light:'#ffffff', dark:'#5d2bb8', deep:'#1d0a53', glow:'#ff8fe8', spark:'#ffffff', css:'#ff8fe8' },
};
const OFFS = [[0,-1],[1,0],[0,1],[-1,0]]; // rotation 0=above, 1=right, 2=below, 3=left
const PLAYER_BASE_HP = 520;
const BOSSES = [
  { name:'GLITCH NOVA',  title:'STREET SAMURAI', color:'topaz',    hp:560,  interval:6, count:2, attack:26, fall:670, css:['#ff9a3d','#ffd84a'], taunt:'GLITCH NOVA broke your guard.' },
  { name:'HEX VIPER',    title:'VENOM HACKER',   color:'emerald',  hp:800,  interval:6, count:3, attack:34, fall:625, css:['#2dff9b','#48e8ff'], taunt:'HEX VIPER short-circuited your run.' },
  { name:'NULL REAPER',  title:'VOID SHOGUN',    color:'ruby',    hp:1060, interval:5, count:3, attack:44, fall:580, css:['#ff3f78','#b06bff'], taunt:'NULL REAPER erased your last life.' },
  { name:'OMEGA SERAPH', title:'SKY BREAKER',    color:'sapphire', hp:1360, interval:5, count:4, attack:56, fall:540, css:['#4b8cff','#ff5fe0'], taunt:'OMEGA SERAPH shattered your defense.' },
  { name:'PRISM EMPEROR',title:'FINAL OVERLORD', color:'topaz',    hp:1700, interval:4, count:4, attack:66, fall:500, css:['#ff7ad9','#5ef2ff'], taunt:'PRISM EMPEROR rules the final gate.' },
];
const PERKS = [
  { id:'prism',     name:'PRISM WILDCARD', glyph:'✦', color:'#ff8bf0', max:1, desc:'Every 10th gem becomes a rainbow Crash Gem that shatters against any color cluster.' },
  { id:'surge',     name:'POWER SURGE',    glyph:'⚡', color:'#ffd44d', max:2, desc:'Power Gems deal +50% damage per rank.' },
  { id:'guard',     name:'GUARD BREAK',    glyph:'⛓', color:'#62e8ff', max:2, desc:'Boss Counter Gems gain +2 countdown turns; boss attacks charge 2 turns slower per rank.' },
  { id:'overclock', name:'OVERCLOCK CORE', glyph:'◈', color:'#ff8a3d', max:2, desc:'Chain damage +25% per rank. Start each stage with +20% Super Meter per rank.' },
  { id:'aegis',     name:'AEGIS FRAME',    glyph:'⬢', color:'#8dffb5', max:2, desc:'+100 max HP, heal 100 HP and take 15% less damage from boss attacks per rank.' },
  { id:'prismedge', name:'PRISM EDGE',     glyph:'✧', color:'#9a8cff', max:2, desc:'Crash Gems deal +30% damage and build +15% more Super Meter per rank.' },
  { id:'wildfire',  name:'CHAIN REACTOR',  glyph:'∞', color:'#ff5d8f', max:2, desc:'Every extra chain step adds +5% bonus damage per rank.' },
  { id:'secondwind',name:'SECOND WIND',    glyph:'♥', color:'#ff9ab5', max:1, desc:'Once per run, survive a lethal boss hit with 1 HP and gain 25% Super Meter.' },
];
const PERK_BY_ID = Object.fromEntries(PERKS.map(p => [p.id, p]));
const STORE = { high:'pc_overdrive_high_v1', best:'pc_overdrive_best_v1', muted:'pc_overdrive_muted_v1', pad:'pc_overdrive_pad_v1' };

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = t => Math.pow(clamp(t, 0, 1), 2);
const fmtScore = n => String(Math.max(0, Math.floor(n))).padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const storeGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } };
const storeSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch {} };

// ── DOM references ──────────────────────────────────────────────
const shell = $('gameShell'), topbar = $('topbar'), arena = $('arena'), arenaStage = $('arenaStage'), fxLayer = $('fxLayer');
const playerFighter = $('playerFighter'), bossFighter = $('bossFighter'), arenaCallout = $('arenaCallout');
const boardArea = $('boardArea'), boardFrame = $('boardFrame'), canvas = $('board'), ctx = canvas.getContext('2d');
const perkDock = $('perkDock'), dangerVeil = $('dangerVeil');
const overdriveBtn = $('overdriveBtn'), odStatus = $('odStatus'), gamepad = $('gamepad'), controls = $('controls');
const scoreEl = $('scoreEl'), highEl = $('highEl');
const playerHpText = $('playerHpText'), playerHpFill = $('playerHpFill'), playerHpGhost = $('playerHpGhost');
const bossHpText = $('bossHpText'), bossHpFill = $('bossHpFill'), bossHpGhost = $('bossHpGhost');
const miniMeterFill = $('miniMeterFill'), miniMeterPct = $('miniMeterPct');
const bossNameEl = $('bossNameEl'), bossTimerEl = $('bossTimerEl'), bossTitleEl = $('bossTitleEl'), stageNumEl = $('stageNumEl');
const stageBanner = $('stageBanner'), odBanner = $('odBanner');
const titleOverlay = $('titleOverlay'), perkOverlay = $('perkOverlay'), endOverlay = $('endOverlay'), pauseOverlay = $('pauseOverlay'), helpOverlay = $('helpOverlay');

// ── Synthesized arcade audio ────────────────────────────────────
const Sound = (() => {
  let ac = null, master = null, noiseBuf = null;
  let muted = storeGet(STORE.muted, '0') === '1';
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -15; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { ac = null; }
    return ac;
  }
  function unlock() { init(); if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); }
  function setMuted(v) {
    muted = !!v; storeSet(STORE.muted, muted ? '1' : '0');
    if (master && ac) { try { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(muted ? 0 : 0.5, ac.currentTime, 0.015); } catch {} }
  }
  function isMuted() { return muted; }
  function route(node, pan) {
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan || 0, -1, 1); node.connect(p); p.connect(master); }
    else node.connect(master);
  }
  function tone(o) {
    if (!ac || muted) return;
    const t0 = ac.currentTime + (o.delay || 0);
    const dur = o.dur || 0.15;
    const osc = ac.createOscillator();
    osc.type = o.type || 'sine';
    const f = Math.max(20, o.freq || 440);
    osc.frequency.setValueAtTime(f, t0);
    if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.endFreq), t0 + dur);
    const g = ac.createGain();
    const vol = Math.max(0.0002, o.vol || 0.1);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); route(g, o.pan || 0);
    osc.start(t0); osc.stop(t0 + dur + 0.04);
  }
  function noise(o) {
    if (!ac || muted) return;
    const t0 = ac.currentTime + (o.delay || 0);
    const dur = o.dur || 0.25;
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const filt = ac.createBiquadFilter();
    filt.type = o.type || 'bandpass';
    filt.frequency.setValueAtTime(Math.max(30, o.freq || 1200), t0);
    if (o.endFreq) filt.frequency.exponentialRampToValueAtTime(Math.max(30, o.endFreq), t0 + dur);
    filt.Q.value = o.q == null ? 0.8 : o.q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol || 0.15), t0 + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); route(g, o.pan || 0);
    src.start(t0, Math.random() * 1.2); src.stop(t0 + dur + 0.04);
  }
  const hz = (semi, base) => (base || 440) * Math.pow(2, semi / 12);
  const api = {
    unlock, init, setMuted, isMuted,
    move() { tone({ freq: 200, endFreq: 250, dur: 0.045, type: 'triangle', vol: 0.055 }); },
    rotate() { tone({ freq: 420, endFreq: 640, dur: 0.055, type: 'triangle', vol: 0.075 }); tone({ freq: 840, dur: 0.045, type: 'sine', vol: 0.04, delay: 0.02 }); },
    soft() { tone({ freq: 150, endFreq: 105, dur: 0.03, type: 'square', vol: 0.026 }); },
    hardDrop() {
      noise({ dur: 0.17, type: 'bandpass', freq: 1300, endFreq: 160, q: 1.4, vol: 0.17 });
      tone({ freq: 125, endFreq: 48, dur: 0.16, type: 'sine', vol: 0.2 });
      noise({ dur: 0.05, type: 'highpass', freq: 3200, vol: 0.05, delay: 0.06 });
    },
    lock() { tone({ freq: 165, endFreq: 86, dur: 0.1, type: 'triangle', vol: 0.11 }); noise({ dur: 0.04, type: 'highpass', freq: 2600, vol: 0.045 }); },
    counterLock() {
      tone({ freq: 110, endFreq: 70, dur: 0.14, type: 'sawtooth', vol: 0.075 });
      tone({ freq: 760, endFreq: 610, dur: 0.12, type: 'square', vol: 0.035, delay: 0.02 });
      noise({ dur: 0.08, type: 'bandpass', freq: 2600, q: 3, vol: 0.07 });
    },
    tick() { tone({ freq: 680, dur: 0.035, type: 'square', vol: 0.04 }); },
    convert() { [0, 5, 9].forEach((s, i) => tone({ freq: hz(s, 660), dur: 0.18, type: 'sine', vol: 0.06, delay: i * 0.04 })); },
    chime(chain, color) {
      if (!ac || muted) return;
      const shift = (chain - 1) * 2 + (COLOR_OFFSET[color] || 0);
      const root = 523.25;
      const notes = [0, 4, 7, 12, 16];
      const count = chain >= 3 ? 5 : 4;
      for (let i = 0; i < count; i++) {
        const f = hz(shift + notes[i], root);
        tone({ freq: f, dur: 0.42 + i * 0.04, type: 'sine', vol: 0.085, delay: i * 0.052 });
        tone({ freq: f * 2, dur: 0.22, type: 'triangle', vol: 0.028, delay: i * 0.052 + 0.01 });
        tone({ freq: f * 3.01, dur: 0.14, type: 'sine', vol: 0.018, delay: i * 0.052 + 0.02 });
      }
      noise({ dur: 0.3, type: 'highpass', freq: 6500, vol: 0.025, delay: 0.05 });
    },
    shatter(chain, power, overdrive) {
      const boost = 1 + Math.min(0.7, (chain - 1) * 0.16) + (overdrive ? 0.45 : 0) + (power ? 0.2 : 0);
      noise({ dur: 0.26, type: 'highpass', freq: 2400, vol: 0.2 * boost, q: 0.7 });
      noise({ dur: 0.22, type: 'bandpass', freq: 1900, endFreq: 420, q: 0.9, vol: 0.17 * boost, delay: 0.015 });
      noise({ dur: 0.34, type: 'lowpass', freq: 460, endFreq: 110, q: 0.8, vol: 0.2 * boost });
      tone({ freq: overdrive ? 150 : 120, endFreq: 42, dur: 0.28, type: 'sine', vol: 0.24 * Math.min(1.3, boost) });
      const pings = overdrive ? 7 : 5;
      for (let i = 0; i < pings; i++) {
        const f = rand(1700, 5200) * (1 + Math.min(0.5, (chain - 1) * 0.07));
        tone({ freq: f, endFreq: f * rand(0.6, 0.86), dur: rand(0.09, 0.2), type: i % 2 ? 'triangle' : 'sine', vol: 0.035 + Math.random() * 0.03, delay: 0.02 + i * rand(0.018, 0.04), pan: rand(-0.6, 0.6) });
      }
    },
    slash(heavy) {
      noise({ dur: 0.18, type: 'bandpass', freq: 360, endFreq: 4200, q: 1.8, vol: 0.2 });
      tone({ freq: 180, endFreq: 1500, dur: 0.13, type: 'sawtooth', vol: 0.04 });
      noise({ dur: 0.24, type: 'lowpass', freq: 2600, endFreq: 160, q: 0.8, vol: heavy ? 0.28 : 0.22, delay: 0.1 });
      tone({ freq: heavy ? 150 : 125, endFreq: 40, dur: 0.24, type: 'sine', vol: heavy ? 0.34 : 0.27, delay: 0.1 });
      tone({ freq: 2100, endFreq: 1300, dur: 0.12, type: 'triangle', vol: 0.05, delay: 0.11 });
    },
    laser(heavy) {
      tone({ freq: 980, endFreq: 110, dur: 0.48, type: 'sawtooth', vol: 0.09 });
      tone({ freq: 1480, endFreq: 160, dur: 0.42, type: 'square', vol: 0.035, delay: 0.02 });
      noise({ dur: 0.5, type: 'bandpass', freq: 3600, endFreq: 500, q: 1.1, vol: 0.16 });
      noise({ dur: 0.3, type: 'lowpass', freq: 2400, endFreq: 130, q: 0.8, vol: heavy ? 0.31 : 0.23, delay: 0.2 });
      tone({ freq: heavy ? 165 : 135, endFreq: 38, dur: 0.32, type: 'sine', vol: heavy ? 0.36 : 0.28, delay: 0.2 });
    },
    overdrive() {
      const root = 392;
      [0, 4, 7, 12, 16, 19, 24, 28].forEach((s, i) => {
        tone({ freq: hz(s, root), dur: 0.3, type: 'triangle', vol: 0.09, delay: i * 0.05 });
        tone({ freq: hz(s, root) * 2, dur: 0.2, type: 'sine', vol: 0.045, delay: i * 0.05 + 0.01 });
      });
      noise({ dur: 0.55, type: 'bandpass', freq: 280, endFreq: 5200, q: 1.2, vol: 0.16 });
      noise({ dur: 0.7, type: 'highpass', freq: 5200, vol: 0.09, delay: 0.3 });
      tone({ freq: 70, endFreq: 34, dur: 0.7, type: 'sine', vol: 0.38, delay: 0.3 });
    },
    bossAttack() {
      tone({ freq: 240, endFreq: 52, dur: 0.42, type: 'sawtooth', vol: 0.14 });
      tone({ freq: 120, endFreq: 40, dur: 0.42, type: 'square', vol: 0.07, delay: 0.03 });
      noise({ dur: 0.4, type: 'bandpass', freq: 520, endFreq: 110, q: 1.2, vol: 0.22 });
      noise({ dur: 0.28, type: 'lowpass', freq: 1900, endFreq: 120, vol: 0.28, delay: 0.17 });
      tone({ freq: 110, endFreq: 34, dur: 0.34, type: 'sine', vol: 0.32, delay: 0.17 });
    },
    odReady() { [0, 7, 12, 16, 19, 24].forEach((s, i) => { tone({ freq: hz(s, 523.25), dur: 0.3, type: 'triangle', vol: 0.07, delay: i * 0.055 }); tone({ freq: hz(s, 1046.5), dur: 0.2, type: 'sine', vol: 0.035, delay: i * 0.055 + 0.01 }); }); },
    perkPick() {
      [0, 4, 7, 12, 16].forEach((s, i) => { tone({ freq: hz(s, 523.25), dur: 0.38, type: 'triangle', vol: 0.09, delay: i * 0.06 }); tone({ freq: hz(s, 1046.5), dur: 0.26, type: 'sine', vol: 0.045, delay: i * 0.06 + 0.01 }); });
      noise({ dur: 0.4, type: 'highpass', freq: 6000, vol: 0.04, delay: 0.1 });
    },
    stageClear() {
      const seq = [0, 4, 7, 12, 7, 12, 16, 19, 24];
      const delays = [0, 0.09, 0.18, 0.27, 0.4, 0.49, 0.58, 0.67, 0.8];
      seq.forEach((s, i) => { tone({ freq: hz(s, 523.25), dur: 0.42, type: 'triangle', vol: 0.1, delay: delays[i] }); tone({ freq: hz(s + 12, 523.25), dur: 0.28, type: 'sine', vol: 0.05, delay: delays[i] + 0.01 }); });
      noise({ dur: 0.8, type: 'highpass', freq: 6500, vol: 0.035, delay: 0.3 });
    },
    victory() {
      const seq = [0, 4, 7, 12, 16, 19, 24, 28, 24, 28, 31, 36];
      seq.forEach((s, i) => { tone({ freq: hz(s, 523.25), dur: 0.5, type: 'triangle', vol: 0.1, delay: i * 0.11 }); tone({ freq: hz(s + 12, 523.25), dur: 0.32, type: 'sine', vol: 0.05, delay: i * 0.11 + 0.01 }); });
      [0, 7, 12, 16].forEach(s => tone({ freq: hz(s, 523.25), dur: 1.1, type: 'triangle', vol: 0.055, delay: 1.32 }));
    },
    gameOver() {
      [0, -3, -7, -12, -17].forEach((s, i) => { tone({ freq: hz(s, 440), endFreq: hz(s - 2, 440), dur: 0.45, type: 'sawtooth', vol: 0.085, delay: i * 0.18 }); tone({ freq: hz(s, 220), dur: 0.5, type: 'sine', vol: 0.1, delay: i * 0.18 }); });
      noise({ dur: 0.8, type: 'lowpass', freq: 500, endFreq: 80, vol: 0.2, delay: 0.5 });
    },
    gameStart() {
      noise({ dur: 0.45, type: 'bandpass', freq: 300, endFreq: 4800, q: 1.1, vol: 0.15 });
      [0, 7, 12, 19, 24].forEach((s, i) => tone({ freq: hz(s, 392), dur: 0.35, type: 'triangle', vol: 0.09, delay: 0.08 + i * 0.05 }));
      tone({ freq: 80, endFreq: 40, dur: 0.3, type: 'sine', vol: 0.28, delay: 0.34 });
    },
    secondWind() { [0, 7, 12, 19, 24, 31].forEach((s, i) => tone({ freq: hz(s, 392), dur: 0.42, type: 'sine', vol: 0.1, delay: i * 0.06 })); },
    deny() { tone({ freq: 140, endFreq: 110, dur: 0.09, type: 'square', vol: 0.04 }); },
  };
  return api;
})();

// ── Run / board state ───────────────────────────────────────────
function newRunState() {
  const high = parseInt(storeGet(STORE.high, '0'), 10) || 0;
  const best = parseInt(storeGet(STORE.best, '1'), 10) || 1;
  return { stageIndex:0, score:0, high, highAtStart:high, maxChain:0, bossesDefeated:0, perks:[], gemSerial:0, secondWindUsed:false, turnCount:0, bestStage:best, endReason:'hp' };
}
let run = newRunState();
let player = { hp: PLAYER_BASE_HP, maxHp: PLAYER_BASE_HP, meter: 0 };
let boss = { ...BOSSES[0], hp: BOSSES[0].hp, maxHp: BOSSES[0].hp, turnsLeft: BOSSES[0].interval };
let grid = emptyGrid();
let active = null;
let nextGemId = 1;
let phase = 'title';
let paused = false;
let bossDefeated = false;
let dropTimer = 0;
let simTime = 0, ambient = 0;
let hitstop = 0;
let timers = [], epoch = 0;
let particles = [], floaters = [], rings = [];
let shake = { t: 0, dur: 0, mag: 0 };
let currentPerkChoices = [];
let overdriveAnimating = false;
let view = { w: 300, h: 650, cell: 50, dpr: 1 };
let lastTs = 0;

function emptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}
function perkCount(id) { let n = 0; for (const p of run.perks) if (p === id) n++; return n; }
function makeCell(kind, color, extra) {
  return Object.assign({ id: nextGemId++, kind, color, power:false, pg:null, countdown:null }, extra || {});
}
function randomColor() { return COLORS[Math.floor(Math.random() * COLORS.length)]; }
function makeGem() {
  run.gemSerial++;
  const wild = perkCount('prism') > 0 && run.gemSerial % 10 === 0;
  if (wild) return makeCell('crash', 'wild');
  if (Math.random() < 0.105) return makeCell('crash', randomColor());
  return makeCell('normal', randomColor());
}
function makePair() {
  const a = makeGem(), b = makeGem();
  if (a.kind === 'crash' && b.kind === 'crash') {
    if (b.color === 'wild') { a.kind = 'normal'; a.color = randomColor(); }
    else if (a.color === 'wild') { b.kind = 'normal'; b.color = randomColor(); }
    else { const t = Math.random() < 0.5 ? a : b; t.kind = 'normal'; t.color = randomColor(); }
  }
  return { a, b };
}
function after(ms, fn) { timers.push({ at: simTime + ms / 1000, fn, epoch }); }
function resetTimers() { timers.length = 0; epoch++; }
function updateTimers() {
  let guard = 0;
  while (guard++ < 24) {
    let idx = -1, bestAt = Infinity;
    for (let i = 0; i < timers.length; i++) {
      const t = timers[i];
      if (t.epoch === epoch && t.at <= simTime && t.at < bestAt) { bestAt = t.at; idx = i; }
    }
    if (idx < 0) break;
    const t = timers.splice(idx, 1)[0];
    t.fn();
  }
}
function cellKey(r, c) { return r * COLS + c; }
function parseKey(k) { return { r: Math.floor(k / COLS), c: k % COLS }; }

// ── Active pair ─────────────────────────────────────────────────
function getPairCells(a, x, y, rot) {
  const o = OFFS[rot];
  return [
    { x: x, y: y, gem: a.a, pivot: true },
    { x: x + o[0], y: y + o[1], gem: a.b, pivot: false },
  ];
}
function canPlace(x, y, rot) {
  for (let i = 0; i < 2; i++) {
    const o = OFFS[rot];
    const cx = x + (i ? o[0] : 0), cy = y + (i ? o[1] : 0);
    if (cx < 0 || cx >= COLS || cy >= ROWS) return false;
    if (cy >= 0 && grid[cy][cx]) return false;
  }
  return true;
}
function ghostY() {
  if (!active) return 0;
  let gy = active.y;
  while (canPlace(active.x, gy + 1, active.rot)) gy++;
  return gy;
}
function gravityInterval() { return (boss.fall || 620) / 1000; }
function spawnPair() {
  if (phase === 'gameover' || phase === 'victory') return false;
  const pair = makePair();
  const canSpawnAt = c => c >= 0 && c < COLS && !grid[0][c] && !grid[1][c];
  let x = 2;
  if (!canSpawnAt(x)) {
    const opts = [1, 3, 0, 4, 5];
    x = -1;
    for (const c of opts) if (canSpawnAt(c)) { x = c; break; }
    if (x < 0) { triggerGameOver('jam'); return false; }
  }
  // Pivot starts in the hidden spawn row (y = -1) so the partner cell enters row 0.
  active = { x, y: -1, rot: 0, a: pair.a, b: pair.b, born: simTime };
  phase = 'falling'; dropTimer = 0; hitstop = 0;
  updateDanger();
  return true;
}
function moveActive(dx) {
  if (phase !== 'falling' || paused || !active) return false;
  if (helpOpen() || !titleOverlay.classList.contains('hidden')) return false;
  if (canPlace(active.x + dx, active.y, active.rot)) {
    active.x += dx; Sound.move(); haptic(6); return true;
  }
  return false;
}
function rotateActive(dir) {
  if (phase !== 'falling' || paused || !active) return false;
  if (helpOpen() || !titleOverlay.classList.contains('hidden')) return false;
  const nr = (active.rot + (dir < 0 ? 3 : 1)) % 4;
  const tries = [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1]];
  for (const [dx, dy] of tries) {
    if (canPlace(active.x + dx, active.y + dy, nr)) {
      active.x += dx; active.y += dy; active.rot = nr;
      Sound.rotate(); haptic(5); return true;
    }
  }
  return false;
}
function softDrop(lockAtFloor) {
  if (phase !== 'falling' || paused || !active) return false;
  if (helpOpen() || !titleOverlay.classList.contains('hidden')) return false;
  if (canPlace(active.x, active.y + 1, active.rot)) {
    active.y++; dropTimer = 0; Sound.soft(); spawnSoftDust(); return true;
  }
  if (lockAtFloor) { lockPiece(); return true; }
  return false;
}
function hardDrop() {
  if (phase !== 'falling' || paused || !active) return false;
  if (helpOpen() || !titleOverlay.classList.contains('hidden')) return false;
  const gy = ghostY();
  const before = active.y;
  active.y = gy;
  if (gy > before) spawnDropTrail(before, gy);
  Sound.hardDrop(); haptic(18);
  dropTimer = 0;
  lockPiece();
  return true;
}

// ── Board mechanics ─────────────────────────────────────────────
function lockPiece() {
  if (phase !== 'falling' || !active) return;
  const cells = getPairCells(active, active.x, active.y, active.rot);
  for (const c of cells) {
    if (c.y < 0 || c.y >= ROWS || c.x < 0 || c.x >= COLS || grid[c.y][c.x]) { triggerGameOver('jam'); return; }
  }
  for (const c of cells) {
    c.gem.power = false; c.gem.pg = null; c.gem.anim = null;
    grid[c.y][c.x] = c.gem;
  }
  active = null;
  phase = 'resolving';
  softHeld = false; heldMove = 0;
  run.turnCount++;
  try { Sound.lock(); } catch {}
  blurActive();
  refreshMeterUI();
  updateDanger();
  tickCountersAndConvert();
  after(130, () => { if (phase === 'resolving') resolveStep(1); });
}
function tickCountersAndConvert() {
  let converted = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = grid[r][c];
    if (!cell || cell.kind !== 'counter') continue;
    cell.countdown--;
    cell.tickAt = simTime;
    if (cell.countdown <= 0) {
      cell.kind = 'normal'; cell.countdown = null; cell.convertAt = simTime;
      cell.power = false; cell.pg = null;
      converted++;
      const p = cellCenter(c, r);
      burstSparks(p.x, p.y, PALETTE[cell.color].spark, 5, 0.7);
    }
  }
  if (converted > 0) {
    Sound.convert();
    addFloater('UNLOCK!', 3, 2.2, '#ffd44d', 0.34, 0.95);
    haptic(8);
  }
}
function isFusable(cell, color) {
  return !!cell && cell.kind === 'normal' && cell.color === color && COLORS.includes(color);
}
function computeFusions() {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = grid[r][c]; if (cell) { cell.power = false; cell.pg = null; }
  }
  const candidates = [];
  for (let r = 0; r <= ROWS - 2; r++) {
    for (let c = 0; c <= COLS - 2; c++) {
      const first = grid[r][c];
      if (!first || first.kind !== 'normal' || !COLORS.includes(first.color)) continue;
      const color = first.color;
      for (let h = 2; r + h <= ROWS; h++) {
        if (!isFusable(grid[r + h - 1][c], color)) break;
        for (let w = 2; c + w <= COLS; w++) {
          if (!isFusable(grid[r + h - 1][c + w - 1], color)) break;
          let ok = true;
          for (let rr = r; rr < r + h && ok; rr++) for (let cc = c; cc < c + w; cc++) {
            if (!isFusable(grid[rr][cc], color)) { ok = false; break; }
          }
          if (ok) candidates.push({ r, c, h, w, area: h * w });
        }
      }
    }
  }
  candidates.sort((a, b) => b.area - a.area || Math.max(b.h, b.w) - Math.max(a.h, a.w));
  const used = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  let gid = 0;
  for (const cand of candidates) {
    let overlap = false;
    for (let rr = cand.r; rr < cand.r + cand.h && !overlap; rr++) for (let cc = cand.c; cc < cand.c + cand.w; cc++) {
      if (used[rr][cc]) { overlap = true; break; }
    }
    if (overlap) continue;
    gid++;
    const pg = 'pg' + gid + '_' + (grid[cand.r][cand.c] ? grid[cand.r][cand.c].id : 0);
    for (let rr = cand.r; rr < cand.r + cand.h; rr++) for (let cc = cand.c; cc < cand.c + cand.w; cc++) {
      const cell = grid[rr][cc]; cell.power = true; cell.pg = pg; used[rr][cc] = true;
    }
  }
  return gid;
}
function findClearSet() {
  const comps = [], compByCell = new Map(), seen = new Set();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = grid[r][c];
    if (!cell || cell.kind === 'counter' || cell.color === 'wild') continue;
    const startK = cellKey(r, c);
    if (seen.has(startK)) continue;
    const color = cell.color;
    const cells = [];
    const stack = [[r, c]];
    seen.add(startK);
    while (stack.length) {
      const [cr, cc] = stack.pop();
      const cur = grid[cr][cc];
      cells.push({ r: cr, c: cc, cell: cur });
      const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
      for (const [dr, dc] of dirs) {
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const nk = cellKey(nr, nc);
        if (seen.has(nk)) continue;
        const n = grid[nr][nc];
        if (!n || n.kind === 'counter' || n.color !== color || n.color === 'wild') continue;
        seen.add(nk); stack.push([nr, nc]);
      }
    }
    const comp = { cells, color, hasCrash:false, hasNormal:false, selected:false };
    for (const e of cells) {
      if (e.cell.kind === 'crash') comp.hasCrash = true;
      else if (e.cell.kind === 'normal') comp.hasNormal = true;
      compByCell.set(cellKey(e.r, e.c), comp);
    }
    if (comp.hasCrash && comp.hasNormal) comp.selected = true;
    comps.push(comp);
  }
  const selected = new Set();
  for (const comp of comps) if (comp.selected) for (const e of comp.cells) selected.add(cellKey(e.r, e.c));
  // Rainbow wildcard crash gems trigger against any adjacent normal cluster (or an already-triggered crash).
  let changed = true, safety = 0;
  while (changed && safety++ < 40) {
    changed = false;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const wild = grid[r][c];
      if (!wild || wild.kind !== 'crash' || wild.color !== 'wild') continue;
      const wk = cellKey(r, c);
      if (selected.has(wk)) continue;
      let take = false;
      const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const n = grid[nr][nc];
        if (!n || n.kind === 'counter') continue;
        const nk = cellKey(nr, nc);
        if (selected.has(nk)) { take = true; }
        else if (n.kind === 'normal') {
          const comp = compByCell.get(nk);
          if (comp && !comp.selected) {
            comp.selected = true;
            for (const e of comp.cells) selected.add(cellKey(e.r, e.c));
            changed = true; take = true;
          }
        }
      }
      if (take) { selected.add(wk); changed = true; }
    }
  }
  // Counter gems adjacent to any exploded cell shatter instantly.
  const shatter = new Set();
  for (const k of selected) {
    const { r, c } = parseKey(k);
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const n = grid[nr][nc];
      if (n && n.kind === 'counter') shatter.add(cellKey(nr, nc));
    }
  }
  for (const k of shatter) selected.add(k);
  return selected;
}
function settleGravity(animate) {
  let moved = 0;
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const cell = grid[r][c];
      if (!cell) continue;
      if (write !== r) {
        grid[write][c] = cell; grid[r][c] = null; moved++;
        if (animate) cell.anim = { fromRow: r, start: simTime };
      } else if (cell.anim && animate) {
        // keep the older animation only if it is still fresh
      }
      write--;
    }
  }
  // prune stale animations that didn't move this settle
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = grid[r][c];
    if (cell && cell.anim && cell.anim.start !== simTime) delete cell.anim;
  }
  return moved;
}
function chainMultiplier(chain) {
  const step = 0.5 + 0.25 * perkCount('overclock') + 0.05 * perkCount('wildfire');
  return 1 + step * (chain - 1);
}
function computeClearDamage(clearSet, chain, opts) {
  let base = 0, cellsCount = 0, counters = 0, hasPower = false, hasWild = false, hasCounter = false;
  const colorWeight = {}, center = { x:0, y:0, w:0 };
  const surge = perkCount('surge'), edge = perkCount('prismedge');
  for (const k of clearSet) {
    const { r, c } = parseKey(k);
    const cell = grid[r][c];
    if (!cell) continue;
    cellsCount++;
    let wgt = 1;
    if (cell.kind === 'counter') {
      base += 10; counters++; hasCounter = true; wgt = 0.8;
      center.x += (c + 0.5) * wgt; center.y += (r + HEAD + 0.5) * wgt; center.w += wgt;
    } else if (cell.kind === 'normal') {
      if (cell.power) { base += 10 * 3 * (1 + 0.5 * surge); hasPower = true; wgt = 2.2; }
      else base += 10;
      colorWeight[cell.color] = (colorWeight[cell.color] || 0) + (cell.power ? 2.2 : 1);
      center.x += (c + 0.5) * wgt; center.y += (r + HEAD + 0.5) * wgt; center.w += wgt;
    } else if (cell.kind === 'crash') {
      base += 10 * (1 + 0.3 * edge);
      if (cell.color === 'wild') hasWild = true;
      else colorWeight[cell.color] = (colorWeight[cell.color] || 0) + 1;
      center.x += (c + 0.5) * wgt; center.y += (r + HEAD + 0.5) * wgt; center.w += wgt;
    }
  }
  if (opts && opts.overdrive) base *= 1.5;
  const mult = chainMultiplier(chain);
  const dmg = Math.max(1, Math.round(base * mult));
  const scoreGain = Math.round(dmg * 10 * (1 + 0.15 * (chain - 1)));
  let meterGain = cellsCount * 3.2 * (1 + 0.15 * edge) + Math.max(0, chain - 1) * 5 + counters * 1.5;
  if (opts && opts.overdrive) meterGain *= 0.55;
  let dom = 'ruby', bestW = -1;
  for (const col of Object.keys(colorWeight)) if (colorWeight[col] > bestW) { bestW = colorWeight[col]; dom = col; }
  if (bestW < 0) dom = hasWild ? 'wild' : (boss ? boss.color : 'ruby');
  if (center.w === 0) { center.x = COLS / 2; center.y = 6; center.w = 1; }
  return { dmg, base:Math.round(base), mult, cells: cellsCount, counters, hasPower, hasWild, hasCounter, domColor: dom, scoreGain, meterGain: Math.round(meterGain), col: center.x / center.w, row: center.y / center.w };
}

// ── HUD / perks / overlays helpers ──────────────────────────────
const helpOpen = () => !helpOverlay.classList.contains('hidden');
const scoreBox = topbar.querySelector('.score-box');

function updateHudScore(bump) {
  scoreEl.textContent = fmtScore(run.score);
  highEl.textContent = fmtScore(Math.max(run.high, run.score, run.highAtStart));
  const th = $('titleHigh'); if (th) th.textContent = fmtScore(Math.max(run.high, run.highAtStart));
  const tb = $('titleBest'); if (tb) tb.textContent = `${clamp(run.bestStage || 1, 1, BOSSES.length)} / ${BOSSES.length}`;
  if (bump) { scoreBox.classList.remove('bump'); void scoreBox.offsetWidth; scoreBox.classList.add('bump'); }
}
function addScore(n) {
  if (n > 0) {
    run.score += n;
    if (run.score > run.high) { run.high = run.score; storeSet(STORE.high, run.high); }
    updateHudScore(true);
  }
}
function saveHigh() {
  const best = Math.max(run.high, run.score, run.highAtStart);
  run.high = best; storeSet(STORE.high, best);
  const reached = clamp(run.stageIndex + 1, 1, BOSSES.length);
  if (reached > (run.bestStage || 1)) { run.bestStage = reached; storeSet(STORE.best, run.bestStage); }
  updateHudScore(false);
}
function heroBar(fill, ghost, ratio) {
  const p = clamp(ratio, 0, 1) * 100;
  fill.style.width = p + '%';
  ghost.style.width = p + '%';
}
function updateHudPlayer() {
  player.hp = clamp(player.hp, 0, player.maxHp);
  playerHpText.textContent = `${Math.ceil(player.hp)}/${player.maxHp}`;
  heroBar(playerHpFill, playerHpGhost, player.hp / player.maxHp);
  arena.classList.toggle('player-low', player.hp / player.maxHp <= 0.28 && player.hp > 0);
  refreshMeterUI();
}
function refreshMeterUI() {
  const m = clamp(player.meter, 0, 100);
  const pct = Math.floor(m + 0.0001);
  miniMeterFill.style.width = m + '%';
  miniMeterPct.textContent = pct + '%';
  miniMeterFill.parentElement.parentElement.classList.toggle('full', m >= 100);
  overdriveBtn.style.setProperty('--charge', m + '%');
  const ready = m >= 100;
  overdriveBtn.classList.toggle('ready', ready);
  const canUse = ready && phase === 'falling' && !paused && !helpOpen() && titleOverlay.classList.contains('hidden') && pauseOverlay.classList.contains('hidden') && perkOverlay.classList.contains('hidden') && endOverlay.classList.contains('hidden');
  overdriveBtn.disabled = !canUse;
  odStatus.textContent = ready ? (canUse ? 'READY — TAP!' : 'READY') : `CHARGE ${pct}%`;
}
function addMeter(n) {
  const before = player.meter;
  player.meter = clamp(player.meter + n, 0, 100);
  if (before < 100 && player.meter >= 100) {
    Sound.odReady(); haptic(30);
    addFloater('OVERDRIVE READY!', 3, 3.0, '#ffd44d', 0.4, 1.25);
  }
  refreshMeterUI();
}
function updateHudBoss() {
  boss.hp = clamp(boss.hp, 0, boss.maxHp);
  bossHpText.textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
  heroBar(bossHpFill, bossHpGhost, boss.hp / boss.maxHp);
  updateBossTimerHud();
}
function updateBossTimerHud() {
  const t = boss.turnsLeft;
  bossTimerEl.textContent = t <= 0 ? 'ATTACK NOW' : `ATTACK IN ${t}`;
  bossTimerEl.parentElement.classList.toggle('urgent', t <= 1);
}
function updatePerksDock() {
  if (!run.perks.length) { perkDock.innerHTML = ''; return; }
  perkDock.innerHTML = run.perks.map(id => {
    const p = PERK_BY_ID[id];
    const used = id === 'secondwind' && run.secondWindUsed;
    return `<span class="perk-chip${used ? ' dim' : ''}" style="--pc:${p.color}" title="${p.name}">${p.glyph}</span>`;
  }).join('');
}
function setBossTheme() {
  const b = BOSSES[run.stageIndex];
  arena.style.setProperty('--boss', b.css[0]);
  arena.style.setProperty('--boss2', b.css[1]);
  bossNameEl.textContent = b.name;
  bossTitleEl.textContent = b.title;
  stageNumEl.textContent = `${run.stageIndex + 1}/${BOSSES.length}`;
}
function haptic(ms) {
  try { if (navigator.vibrate && window.matchMedia('(pointer: coarse)').matches) navigator.vibrate(ms); } catch {}
}

// ── Arena action FX ─────────────────────────────────────────────
const animTimers = new Map();
function pulseClass(el, cls, ms) {
  const key = el.id + ':' + cls;
  const prev = animTimers.get(key);
  if (prev) clearTimeout(prev);
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  const id = window.setTimeout(() => { el.classList.remove(cls); animTimers.delete(key); }, ms);
  animTimers.set(key, id);
}
function appendFx(html, ms) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html.trim();
  const el = tmp.firstElementChild;
  if (!el) return null;
  fxLayer.appendChild(el);
  window.setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, ms);
  return el;
}
function arenaCalloutShow(text, color) {
  arenaCallout.textContent = text;
  arenaCallout.style.setProperty('--fx', color || '#5ef2ff');
  arenaCallout.classList.remove('show'); void arenaCallout.offsetWidth; arenaCallout.classList.add('show');
}
function spawnSlashFx(color, fromLeft, double, delayMs) {
  const cls = (fromLeft ? 'boss ' : '') + (double ? 'two' : 'one');
  const delay = delayMs ? `animation-delay:${delayMs}ms;` : '';
  appendFx(`<svg class="fx-slash ${cls}" style="--fx:${color};${delay}" viewBox="0 0 110 100" aria-hidden="true">
    <path class="s1" d="M8 78 Q46 0 104 27"/><path class="s2" d="M14 83 Q53 12 106 33"/><path class="s3" d="M4 64 Q32 18 74 8"/><path class="s4" d="M22 86 Q64 36 108 44"/>
  </svg>`, 900 + (delayMs || 0));
}
function spawnLaserFx(color, overdrive) {
  appendFx(`<div class="fx-laser${overdrive ? ' od' : ''}" style="--fx:${color}"><i class="l-aura"></i><i class="l-core"></i><i class="l-muzzle"></i><i class="l-flare"></i></div>`, overdrive ? 1150 : 900);
}
function spawnImpactFx(color, onPlayer) {
  appendFx(`<svg class="fx-impact${onPlayer ? ' boss' : ''}" style="--fx:${color}" viewBox="0 0 100 100" aria-hidden="true">
    <circle class="ring" cx="50" cy="50" r="31"/><circle class="ring2" cx="50" cy="50" r="21"/>
    <polygon class="star" points="50,1 58,32 86,12 68,42 99,50 68,58 86,88 58,68 50,99 42,68 14,88 32,58 1,50 32,42 14,12 42,32"/>
    <polygon class="star-core" points="50,25 57,43 75,50 57,57 50,75 43,57 25,50 43,43"/>
  </svg>`, 750);
}
function spawnDamageNumber(text, color, onPlayer) {
  fxLayer.querySelectorAll('.fx-dmg' + (onPlayer ? '.boss' : ':not(.boss)')).forEach(el => el.remove());
  appendFx(`<div class="fx-dmg${onPlayer ? ' boss' : ''}" style="--fx:${color}">${text}</div>`, 900);
}
function burstArenaShards(n) {
  for (let i = 0; i < n; i++) {
    const color = pick(COLORS.map(c => PALETTE[c].css).concat(['#ff8fe8', '#5ef2ff', '#ffd44d']));
    appendFx(`<i class="fx-prism-shard" style="left:${(64 + rand(-5, 9)).toFixed(1)}%;top:${(26 + rand(-10, 26)).toFixed(1)}%;--dx:${rand(-75, 80).toFixed(0)}px;--dy:${rand(-70, 40).toFixed(0)}px;--rot:${rand(-220, 220).toFixed(0)}deg;color:${color};background:linear-gradient(140deg,#fff,${color} 45%,#1b0f4a)"></i>`, 760);
  }
}
function arenaAttack(meta, chain, type, opts) {
  const color = PALETTE[meta.domColor] ? PALETTE[meta.domColor].css : '#5ef2ff';
  arena.classList.add('is-attacking');
  window.setTimeout(() => arena.classList.remove('is-attacking'), 540);
  let label = '';
  if (opts && opts.overdrive) label = 'PRISM OVERDRIVE!';
  else if (chain >= 4) label = 'MEGA CHAIN!';
  else if (chain === 3) label = 'CHAIN ×3!';
  else if (chain === 2) label = 'CHAIN ×2!';
  else if (meta.hasPower) label = 'POWER BREAK!';
  else if (meta.hasCounter) label = 'COUNTER BREAK!';
  else if (meta.hasWild) label = 'PRISM CRASH!';
  else label = 'CRASH!';

  if (type === 'overdrive' || (opts && opts.overdrive)) {
    if (!(opts && opts.introDone)) {
      pulseClass(playerFighter, 'atk-overdrive', 920);
      Sound.overdrive();
    }
    arena.classList.add('overdrive-on');
    window.setTimeout(() => arena.classList.remove('overdrive-on'), 1500);
    appendFx('<div class="fx-od-flash"></div>', 950);
    appendFx('<div class="fx-od-rings"></div>', 950);
    spawnLaserFx('#ff8fe8', true);
    Sound.laser(true);
    arenaCalloutShow(label, '#ff8fe8');
    window.setTimeout(() => {
      spawnImpactFx('#ff8fe8', false); pulseClass(bossFighter, 'is-hit', 460);
      spawnDamageNumber(`-${meta.dmg}`, '#ff8fe8', false); burstArenaShards(14);
    }, 250);
    return;
  }
  if (type === 'laser') {
    pulseClass(playerFighter, 'atk-laser', 680);
    spawnLaserFx(color, false);
    Sound.laser(chain >= 4);
    arenaCalloutShow(label, color);
    window.setTimeout(() => {
      spawnImpactFx(color, false); pulseClass(bossFighter, 'is-hit', 390);
      spawnDamageNumber(`-${meta.dmg}`, color, false);
    }, 240);
    return;
  }
  if (type === 'power') {
    pulseClass(playerFighter, 'atk-power', 660);
    spawnSlashFx('#ffd44d', false, true, 0);
    spawnSlashFx(color, false, false, 65);
    Sound.slash(true);
    arenaCalloutShow(label, '#ffd44d');
    window.setTimeout(() => {
      spawnImpactFx('#ffd44d', false); pulseClass(bossFighter, 'is-hit', 410);
      spawnDamageNumber(`-${meta.dmg}`, '#ffd44d', false); burstArenaShards(8);
    }, 160);
    return;
  }
  pulseClass(playerFighter, 'atk-slash', 600);
  spawnSlashFx(color, false, chain >= 2, 0);
  if (chain >= 2) spawnSlashFx(color, false, true, 58);
  Sound.slash(chain >= 2);
  arenaCalloutShow(label, color);
  window.setTimeout(() => {
    spawnImpactFx(color, false); pulseClass(bossFighter, 'is-hit', 380);
    spawnDamageNumber(`-${meta.dmg}`, color, false);
  }, 155);
}
function arenaBossStrike(dmg) {
  const b = BOSSES[run.stageIndex];
  arena.classList.add('is-attacking');
  window.setTimeout(() => arena.classList.remove('is-attacking'), 620);
  pulseClass(bossFighter, 'boss-strike', 720);
  spawnSlashFx(b.css[0], true, true, 0);
  Sound.bossAttack();
  arenaCalloutShow('COUNTER RAID!', b.css[0]);
  window.setTimeout(() => {
    spawnImpactFx('#ff3d71', true); pulseClass(playerFighter, 'is-hit', 460);
    spawnDamageNumber(`-${dmg}`, '#ff3d71', true);
  }, 205);
  haptic(35);
}
function arenaStageClear() {
  const b = BOSSES[run.stageIndex];
  pulseClass(bossFighter, 'is-ko', 1000);
  pulseClass(playerFighter, 'victory', 1150);
  appendFx('<div class="fx-od-flash"></div>', 900);
  spawnImpactFx('#ffd44d', false);
  burstArenaShards(12);
  arenaCalloutShow('K.O.!!', '#ffd44d');
  triggerShake(5, false, true);
}
function showStageBanner() {
  const b = BOSSES[run.stageIndex];
  stageBanner.querySelector('.sb-kicker').textContent = run.stageIndex === BOSSES.length - 1 ? 'FINAL GATE' : `STAGE ${run.stageIndex + 1} // BOSS APPROACHING`;
  stageBanner.querySelector('.sb-title').textContent = `STAGE ${run.stageIndex + 1}`;
  stageBanner.querySelector('.sb-name').textContent = b.name;
  stageBanner.classList.remove('show'); void stageBanner.offsetWidth; stageBanner.classList.add('show');
}
function triggerShake(chain, overdrive, power) {
  const mag = 2 + Math.min(8.5, Math.max(0, chain - 1) * 2.2) + (overdrive ? 4 : 0) + (power ? 1.1 : 0);
  const dur = clamp(0.16 + 0.035 * chain, 0.16, 0.42) + (overdrive ? 0.12 : 0);
  const remain = shake.t > 0 ? shake.t / shake.dur : 0;
  if (remain > 0) { shake.mag = Math.max(shake.mag * remain, mag); shake.dur = Math.max(shake.dur, dur); shake.t = Math.max(shake.t, dur); }
  else shake = { t: dur, dur, mag };
}
function updateShake(dt) {
  if (shake.t > 0) {
    shake.t -= dt;
    if (shake.t <= 0) { shell.style.transform = ''; shake.mag = 0; shake.t = 0; return; }
    const p = shake.t / shake.dur;
    const amp = shake.mag * p * p;
    const tt = ambient * 1000;
    const x = (Math.sin(tt * 0.093 + 1.3) + Math.sin(tt * 0.041) * 0.45) * amp * 0.62;
    const y = (Math.cos(tt * 0.081 + 0.4) + Math.sin(tt * 0.057) * 0.4) * amp * 0.5;
    const r = Math.sin(tt * 0.069 + 2.1) * amp * 0.085;
    shell.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(2)}deg)`;
  }
}

// ── Core resolution flow ────────────────────────────────────────
function executeClear(clearSet, chain, opts) {
  opts = opts || {};
  const meta = computeClearDamage(clearSet, chain, opts);
  const fxColor = PALETTE[meta.domColor] ? PALETTE[meta.domColor].css : '#ff8fe8';
  spawnClearEffects(clearSet, meta, chain, opts);
  for (const k of clearSet) { const { r, c } = parseKey(k); grid[r][c] = null; }
  run.maxChain = Math.max(run.maxChain, chain);
  let type = 'slash';
  if (opts.overdrive) type = 'overdrive';
  else if (chain === 1) type = meta.hasPower ? 'power' : 'slash';
  else if (chain === 2) type = 'slash';
  else type = 'laser';

  const cx = clamp(meta.col, 1.1, COLS - 1.1), cy = clamp(meta.row, HEAD + 1.25, HEAD + ROWS - 1.5);
  if (chain >= 4) {
    addFloater('MEGA!', 3, Math.max(HEAD + 1.7, meta.row - 1.0), '#ffd44d', 0.82, 1.35, { glow:'#ff4fd8', mega:true });
    addFloater(`CHAIN ×${chain}`, 3, Math.max(HEAD + 2.5, meta.row + 0.1), '#ffffff', 0.44, 1.15, { glow:'#ff4fd8' });
  } else if (chain >= 2) {
    addFloater(`CHAIN ×${chain}`, 3, clamp(meta.row, HEAD + 2.0, HEAD + ROWS - 2.2), chain === 2 ? '#9af8ff' : '#ff9df1', chain === 3 ? 0.68 : 0.56, 1.2, { glow: chain === 2 ? '#5ef2ff' : '#ff4fd8', mega: chain === 3 });
  } else if (opts.overdrive) {
    addFloater(`+${meta.dmg}`, cx, cy, '#ffffff', 0.46, 1.05, { glow:'#ff8fe8' });
  } else {
    addFloater(`+${meta.dmg}`, cx, cy, fxColor, 0.54, 1.0, { glow:fxColor, mega: meta.hasPower });
    if (meta.hasPower) addFloater('POWER ×3', 3, Math.max(HEAD + 1.7, meta.row - 0.9), '#ffd44d', 0.35, 1.15, { glow:'#ffd44d' });
  }

  addScore(meta.scoreGain);
  addMeter(meta.meterGain);
  boss.hp = Math.max(0, boss.hp - meta.dmg);
  updateHudBoss();
  if (!bossDefeated && boss.hp <= 0) bossDefeated = true;

  Sound.chime(chain, meta.domColor === 'wild' ? 'ruby' : meta.domColor);
  Sound.shatter(chain, meta.hasPower, !!opts.overdrive);
  if (chain >= 3) hitstop = Math.max(hitstop, Math.min(0.3, 0.13 + (chain - 3) * 0.045));
  triggerShake(chain, !!opts.overdrive, meta.hasPower);
  haptic(chain >= 3 ? 28 : chain === 2 ? 16 : 7);
  arenaAttack(meta, chain, type, opts);
  updateDanger();
  return meta;
}

function resolveStep(chain, opts) {
  opts = opts || {};
  if (phase !== 'resolving') return;
  if (bossDefeated) { finishTurn(); return; }
  computeFusions();
  const clearSet = findClearSet();
  if (!clearSet.size) { computeFusions(); finishTurn(); return; }
  executeClear(clearSet, chain, opts);
  if (bossDefeated) {
    after(520, () => {
      if (phase !== 'resolving') return;
      settleGravity(true);
      after(190, () => { if (phase === 'resolving') finishTurn(); });
    });
    return;
  }
  after(400, () => {
    if (phase !== 'resolving') return;
    settleGravity(true);
    after(190, () => { if (phase === 'resolving') resolveStep(chain + 1, {}); });
  });
}

function finishTurn() {
  if (phase !== 'resolving') return;
  computeFusions();
  if (bossDefeated) { completeStage(); return; }
  boss.turnsLeft--;
  updateBossTimerHud();
  if (boss.turnsLeft <= 0) { runBossAttack(); return; }
  beginNextTurn();
}

function beginNextTurn() {
  if (phase !== 'resolving') return;
  overdriveAnimating = false;
  phase = 'falling';
  active = null;
  if (!spawnPair()) return;
  refreshMeterUI();
  updateDanger();
}

function runBossAttack() {
  const def = BOSSES[run.stageIndex];
  const dmg = Math.max(1, Math.round(def.attack * Math.max(0.4, 1 - 0.15 * perkCount('aegis'))));
  boss.turnsLeft = def.interval + 2 * perkCount('guard');
  updateBossTimerHud();
  arenaBossStrike(dmg);
  const myEpoch = epoch;
  after(215, () => {
    if (epoch !== myEpoch || (phase !== 'resolving' && phase !== 'gameover')) return;
    applyPlayerDamage(dmg);
    if (phase === 'gameover') return;
    spawnBossCounters();
    after(560, () => { if (epoch === myEpoch && phase === 'resolving') beginNextTurn(); });
  });
}

function applyPlayerDamage(dmg) {
  if (phase === 'gameover' || phase === 'victory') return;
  player.hp = Math.max(0, player.hp - dmg);
  if (player.hp <= 0) {
    if (perkCount('secondwind') > 0 && !run.secondWindUsed) {
      run.secondWindUsed = true;
      player.hp = 1;
      addMeter(25);
      pulseClass(playerFighter, 'second-wind', 900);
      Sound.secondWind();
      arenaCalloutShow('SECOND WIND!', '#7dffb2');
      addFloater('SECOND WIND!', 3, 6.2, '#7dffb2', 0.46, 1.35, { glow:'#7dffb2', mega:true });
      updateHudPlayer(); updatePerksDock(); refreshMeterUI();
      return;
    }
    updateHudPlayer();
    triggerGameOver('hp');
    return;
  }
  updateHudPlayer();
}

function spawnBossCounters() {
  if (phase === 'gameover' || phase === 'victory') return;
  const def = BOSSES[run.stageIndex];
  let count = def.count + (Math.random() < 0.3 && def.count < 5 ? 1 : 0);
  const ttl = 3 + 2 * perkCount('guard');
  const avail = [];
  for (let c = 0; c < COLS; c++) if (!grid[0][c]) avail.push(c);
  for (let i = avail.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [avail[i], avail[j]] = [avail[j], avail[i]]; }
  let placed = 0;
  for (const c of avail) {
    if (placed >= count) break;
    let r = 0; while (r < ROWS && grid[r][c]) r++;
    if (r >= ROWS) continue;
    const cell = makeCell('counter', def.color, { countdown: ttl, tickAt: simTime, dropAt: simTime });
    grid[r][c] = cell; placed++;
    const p = cellCenter(c, r);
    burstSparks(p.x, p.y, PALETTE[def.color].spark, 4, 0.7);
  }
  if (placed > 0) {
    Sound.counterLock();
    addFloater('LOCKED!', 3, 1.85, PALETTE[def.color].css, 0.34, 0.95, { glow:PALETTE[def.color].css });
    updateDanger();
  }
}

function triggerOverdrive() {
  if (phase !== 'falling' || paused || !active || player.meter < 100 || overdriveAnimating || helpOpen()) return false;
  for (const ov of [titleOverlay, pauseOverlay, perkOverlay, endOverlay, helpOverlay]) if (!ov.classList.contains('hidden')) return false;
  overdriveAnimating = true;
  active = null;
  phase = 'resolving';
  player.meter = 0;
  refreshMeterUI();
  hitstop = 0;

  odBanner.classList.remove('show'); void odBanner.offsetWidth; odBanner.classList.add('show');
  arena.classList.add('overdrive-on');
  window.setTimeout(() => arena.classList.remove('overdrive-on'), 1700);
  appendFx('<div class="fx-od-flash"></div>', 1000);
  appendFx('<div class="fx-od-rings"></div>', 1000);
  pulseClass(playerFighter, 'atk-overdrive', 920);
  Sound.overdrive();
  haptic(55);

  // Pick a weighted random color that exists on the board.
  const counts = {};
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = grid[r][c];
    if (!cell) continue;
    if (cell.kind === 'normal' || (cell.kind === 'crash' && cell.color !== 'wild')) counts[cell.color] = (counts[cell.color] || 0) + 1;
  }
  let total = 0; for (const col of COLORS) total += counts[col] || 0;
  let chosenColor = pick(COLORS);
  if (total > 0) {
    let roll = Math.random() * total;
    for (const col of COLORS) { roll -= counts[col] || 0; if (roll <= 0) { chosenColor = col; break; } }
  }

  // Convert every normal/crash gem of that color into a Crash Gem (Power frames dissolve).
  // Every Counter Gem and every wildcard is marked for the detonation too.
  const targets = new Set();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const cell = grid[r][c];
    if (!cell) continue;
    if (cell.kind === 'counter') { targets.add(cellKey(r, c)); continue; }
    if (cell.kind === 'crash' && cell.color === 'wild') { targets.add(cellKey(r, c)); continue; }
    if ((cell.kind === 'normal' || cell.kind === 'crash') && cell.color === chosenColor) {
      if (cell.kind === 'normal') {
        cell.kind = 'crash'; cell.power = false; cell.pg = null; cell.convertAt = simTime;
        const p = cellCenter(c, r);
        burstSparks(p.x, p.y, PALETTE[chosenColor].spark, 3, 0.75);
        addRing(p.x, p.y, PALETTE[chosenColor].glow, view.cell * 0.8, 0.45);
      }
      targets.add(cellKey(r, c));
    }
  }
  addFloater(chosenColor.toUpperCase() + ' → CRASH!', 3, 2.5, PALETTE[chosenColor].css, 0.36, 1.15, { glow:PALETTE[chosenColor].css });
  Sound.convert();

  const myEpoch = epoch;
  after(310, () => {
    if (epoch !== myEpoch || phase !== 'resolving') { overdriveAnimating = false; return; }
    if (targets.size === 0) {
      addFloater('NO TARGETS', 3, 3, '#9af8ff', 0.36, 0.9, { glow:'#5ef2ff' });
      after(240, () => { if (epoch === myEpoch && phase === 'resolving') finishTurn(); });
      overdriveAnimating = false;
      return;
    }
    const clearSet = new Set(targets);
    executeClear(clearSet, 1, { overdrive:true, introDone:true });
    after(430, () => {
      if (epoch !== myEpoch || phase !== 'resolving') return;
      settleGravity(true);
      after(190, () => {
        if (epoch !== myEpoch || phase !== 'resolving') return;
        if (bossDefeated) finishTurn(); else resolveStep(2, {});
      });
    });
  });
  return true;
}

function shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

function completeStage() {
  if (phase === 'transition' || phase === 'victory') return;
  phase = 'transition';
  clearHeld();
  resetTimers();
  updateDanger();
  const idx = run.stageIndex;
  const last = idx >= BOSSES.length - 1;
  run.bossesDefeated++;
  if (idx + 1 > (run.bestStage || 1)) { run.bestStage = idx + 1; storeSet(STORE.best, run.bestStage); }
  const bonus = 5000 * (idx + 1) + (last ? 25000 + Math.round(player.hp * 20) : 0);
  addScore(bonus);
  player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.30));
  updateHudPlayer();
  saveHigh();
  arena.classList.remove('overdrive-on');
  arenaStageClear();
  Sound.stageClear();
  const myEpoch = epoch;
  if (last) window.setTimeout(() => { if (phase === 'transition' && epoch === myEpoch) Sound.victory(); }, 520);
  after(900, () => {
    if (epoch !== myEpoch) return;
    if (last) showEnd(true); else showPerkOverlay();
  });
}

function showPerkOverlay() {
  phase = 'perk';
  paused = false;
  overdriveAnimating = false;
  const avail = shuffle(PERKS.filter(p => perkCount(p.id) < p.max));
  currentPerkChoices = avail.slice(0, 3);
  const cardsEl = $('perkCards');
  cardsEl.innerHTML = currentPerkChoices.map((p, i) => {
    const lvl = perkCount(p.id);
    const badge = lvl > 0 ? `LV ${lvl} → ${lvl + 1}` : 'NEW';
    return `<button class="perk-card" type="button" data-perk="${p.id}" style="--pc:${p.color};--i:${i}">
      <span class="perk-icon" aria-hidden="true">${p.glyph}</span>
      <span class="perk-info"><span class="perk-name">${p.name}<em class="perk-lvl">${badge}</em></span><span class="perk-desc">${p.desc}</span></span>
      <span class="perk-key" aria-hidden="true">${i + 1}</span>
    </button>`;
  }).join('');
  cardsEl.querySelectorAll('.perk-card').forEach(btn => btn.addEventListener('click', () => choosePerk(btn.dataset.perk)));
  $('perkEyebrow').textContent = `BOSS BREAKER // STAGE ${run.stageIndex + 1} CLEAR`;
  $('nextBossName').textContent = BOSSES[run.stageIndex + 1] ? BOSSES[run.stageIndex + 1].name : '—';
  perkOverlay.classList.remove('hidden');
  refreshMeterUI();
  Sound.chime(3, BOSSES[run.stageIndex].color);
}

function choosePerk(id) {
  if (phase !== 'perk') return;
  const p = PERK_BY_ID[id];
  if (!p || perkCount(id) >= p.max) return;
  phase = 'transition';
  run.perks.push(id);
  if (id === 'aegis') {
    player.maxHp += 100;
    player.hp = Math.min(player.maxHp, player.hp + 100);
    updateHudPlayer();
  }
  if (id === 'secondwind') run.secondWindUsed = false;
  updatePerksDock();
  perkOverlay.classList.add('hidden');
  Sound.perkPick();
  haptic(22);
  run.stageIndex++;
  currentPerkChoices = [];
  resetTimers();
  const myEpoch = epoch;
  after(280, () => { if (epoch === myEpoch && phase === 'transition') startStage(); });
}

function startStage() {
  resetTimers();
  paused = false;
  phase = 'transition';
  active = null; bossDefeated = false; overdriveAnimating = false; hitstop = 0; dropTimer = 0;
  grid = emptyGrid();
  particles = []; floaters = []; rings = [];
  const def = BOSSES[run.stageIndex];
  boss = { ...def, hp: def.hp, maxHp: def.hp, turnsLeft: def.interval + 2 * perkCount('guard') };
  if (run.stageIndex > 0) player.meter = clamp(player.meter + 20 * perkCount('overclock'), 0, 100);
  else player.meter = 0;
  setBossTheme();
  for (const el of [playerFighter, bossFighter]) el.classList.remove('is-ko', 'victory', 'is-hit', 'atk-slash', 'atk-laser', 'atk-overdrive', 'atk-power', 'boss-strike', 'second-wind');
  fxLayer.innerHTML = '';
  arena.classList.remove('is-attacking', 'overdrive-on');
  arenaCallout.classList.remove('show');
  odBanner.classList.remove('show');
  dangerVeil.classList.remove('on');
  hideAllOverlaysExcept(null);
  if (run.stageIndex + 1 > (run.bestStage || 1)) { run.bestStage = run.stageIndex + 1; storeSet(STORE.best, run.bestStage); }
  updateHudPlayer();
  updateHudBoss();
  updatePerksDock();
  updateHudScore(false);
  refreshMeterUI();
  showStageBanner();
  Sound.gameStart();
  const myEpoch = epoch;
  after(470, () => {
    if (epoch !== myEpoch || phase !== 'transition') return;
    phase = 'resolving';
    beginNextTurn();
  });
}

function hideAllOverlaysExcept(keep) {
  for (const ov of [titleOverlay, perkOverlay, endOverlay, pauseOverlay, helpOverlay]) {
    if (ov !== keep) ov.classList.add('hidden');
  }
}

function startNewRun() {
  Sound.unlock();
  resetTimers();
  paused = false; overdriveAnimating = false; hitstop = 0;
  run = newRunState();
  player = { hp: PLAYER_BASE_HP, maxHp: PLAYER_BASE_HP, meter: 0 };
  grid = emptyGrid(); active = null; particles = []; floaters = []; rings = []; bossDefeated = false;
  hideAllOverlaysExcept(null);
  odBanner.classList.remove('show'); stageBanner.classList.remove('show');
  updatePerksDock(); updateHudScore(false);
  startStage();
}

function triggerGameOver(reason) {
  if (phase === 'gameover' || phase === 'victory') return;
  run.endReason = reason || 'hp';
  const wasPhase = phase;
  phase = 'gameover'; paused = false; active = null; overdriveAnimating = false;
  clearHeld();
  resetTimers();
  updateDanger();
  saveHigh();
  if (run.endReason === 'jam') {
    arenaCalloutShow('GRID JAMMED!', '#ff3d71');
    triggerShake(4, false, false);
  } else {
    pulseClass(playerFighter, 'is-hit', 450);
  }
  updateHudPlayer();
  Sound.gameOver();
  refreshMeterUI();
  window.setTimeout(() => { if (phase === 'gameover') showEnd(false, run.endReason); }, 560);
}

function showEnd(won, reason) {
  phase = won ? 'victory' : 'gameover';
  paused = false;
  const isRecord = run.score > run.highAtStart && run.score > 0;
  saveHigh();
  endOverlay.classList.remove('hidden');
  endOverlay.classList.toggle('win', !!won);
  endOverlay.classList.toggle('lose', !won);
  $('endEyebrow').textContent = won ? 'BOSS RUSH COMPLETE // ALL 5 RIVALS DOWN' : 'CONNECTION LOST // RUN TERMINATED';
  $('endTitle').textContent = won ? 'RUSH CLEARED' : 'SYSTEM BREAK';
  $('endSub').textContent = won ? 'PRISM EMPEROR falls. NOVA-7 owns the neon skyline.' : (reason === 'jam' ? 'The grid jammed shut. Keep your stack low and shatter counters early!' : BOSSES[run.stageIndex].taunt);
  $('recordBadge').classList.toggle('hidden', !isRecord);
  $('endScore').textContent = run.score.toLocaleString('en-US');
  $('endHigh').textContent = fmtScore(run.high);
  $('endBosses').textContent = `${run.bossesDefeated} / ${BOSSES.length}`;
  $('endChain').textContent = '×' + Math.max(1, run.maxChain);
  $('endStage').textContent = `${clamp(run.stageIndex + 1, 1, BOSSES.length)} / ${BOSSES.length}`;
  $('endPerks').textContent = run.perks.length;
  refreshMeterUI();
  if (won) Sound.victory();
}

// ── Canvas sprite cache + gem art ───────────────────────────────
const spriteCache = new Map();
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function drawSparkle(c, x, y, r, alpha, rot) {
  c.save(); c.translate(x, y); c.rotate(rot || 0); c.globalAlpha = alpha == null ? 1 : alpha;
  c.fillStyle = '#fff'; c.shadowColor = '#fff'; c.shadowBlur = r * 0.7;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, rad = i % 2 === 0 ? r : r * 0.2;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath(); c.fill(); c.restore();
}

const CRYSTAL_OUTER = [[.5,.02],[.84,.12],[.98,.40],[.92,.74],[.68,.96],[.32,.96],[.08,.74],[.02,.40],[.16,.12]];

function drawCrystalBase(c, W, H, color, isPower) {
  const pal = PALETTE[color];
  const margin = Math.min(W, H) * (isPower ? 0.052 : 0.045);
  const x0 = margin, y0 = margin, w = W - margin * 2, h = H - margin * 2;
  const P = (p) => [x0 + p[0] * w, y0 + p[1] * h];
  const trace = (pts) => { c.beginPath(); pts.forEach((p, i) => { const q = P(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.closePath(); };
  // luminous outer aura
  const glow = c.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.08, W / 2, H * 0.52, Math.max(W, H) * 0.58);
  glow.addColorStop(0, hexA(pal.glow, isPower ? 0.56 : 0.36));
  glow.addColorStop(0.55, hexA(pal.glow, isPower ? 0.24 : 0.14));
  glow.addColorStop(1, hexA(pal.glow, 0));
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  if (isPower) {
    // prismatic power halo ring
    c.save(); c.translate(W / 2, H * 0.5);
    const hg = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.3, pal.light); hg.addColorStop(0.55, '#ffe28a'); hg.addColorStop(0.8, pal.mid); hg.addColorStop(1, '#ffffff');
    trace(CRYSTAL_OUTER); c.lineWidth = Math.min(W, H) * 0.07; c.strokeStyle = hg; c.globalAlpha = 0.55; c.stroke();
    c.restore();
  }
  // body
  trace(CRYSTAL_OUTER);
  const og = c.createLinearGradient(x0 + w * 0.1, y0, x0 + w * 0.82, y0 + h);
  og.addColorStop(0, pal.light); og.addColorStop(0.22, pal.mid); og.addColorStop(0.56, pal.base); og.addColorStop(0.84, pal.dark); og.addColorStop(1, pal.deep);
  c.fillStyle = og; c.fill();
  c.save(); trace(CRYSTAL_OUTER); c.clip();
  // inner radiance
  const ig = c.createRadialGradient(x0 + w * 0.5, y0 + h * 0.62, w * 0.02, x0 + w * 0.5, y0 + h * 0.56, w * 0.62);
  ig.addColorStop(0, 'rgba(255,255,255,.4)'); ig.addColorStop(0.36, hexA(pal.base, 0.3)); ig.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = ig; c.fillRect(x0, y0, w, h);
  const facet = (pts, fill) => { trace(pts); c.fillStyle = fill; c.fill(); };
  // pavilion (lower facets)
  facet([[.5,.46],[.66,.41],[.92,.74],[.68,.96]], 'rgba(6,3,35,.24)');
  facet([[.5,.46],[.34,.41],[.08,.74],[.32,.96]], 'rgba(255,255,255,.12)');
  facet([[.5,.46],[.68,.96],[.5,.84],[.32,.96]], 'rgba(255,255,255,.2)');
  facet([[.34,.41],[.5,.46],[.5,.84],[.32,.96],[.08,.74]], 'rgba(255,255,255,.075)');
  facet([[.66,.41],[.92,.74],[.68,.96],[.5,.84],[.5,.46]], 'rgba(3,2,28,.13)');
  // crown facets
  facet([[.16,.12],[.5,.02],[.28,.21],[.35,.41],[.02,.40]], 'rgba(255,255,255,.22)');
  facet([[.5,.02],[.84,.12],[.98,.40],[.65,.41],[.72,.19]], 'rgba(0,0,0,.14)');
  // table facet
  trace([[.28,.20],[.5,.08],[.72,.20],[.66,.34],[.5,.41],[.34,.34]]);
  const tg = c.createLinearGradient(x0 + w * 0.3, y0 + h * 0.05, x0 + w * 0.68, y0 + h * 0.46);
  tg.addColorStop(0, 'rgba(255,255,255,.82)'); tg.addColorStop(0.42, hexA(pal.light, 0.6)); tg.addColorStop(1, hexA(pal.light, 0.1));
  c.fillStyle = tg; c.fill();
  // crisp facet lines
  c.strokeStyle = 'rgba(255,255,255,.36)'; c.lineWidth = Math.max(0.7, W * 0.011); c.lineJoin = 'round';
  const line = (a, b) => { const A = P(a), B = P(b); c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); };
  line([.16,.12],[.28,.20]); line([.84,.12],[.72,.20]); line([.02,.40],[.35,.41]); line([.98,.40],[.65,.41]);
  line([.35,.41],[.5,.46]); line([.65,.41],[.5,.46]); line([.5,.46],[.5,.84]); line([.5,.46],[.34,.41]); line([.5,.46],[.66,.41]);
  line([.32,.96],[.5,.84]); line([.68,.96],[.5,.84]); line([.28,.20],[.35,.41]); line([.72,.20],[.65,.41]);
  // bottom depth
  const bg = c.createLinearGradient(0, y0 + h * 0.52, 0, y0 + h);
  bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, hexA(pal.deep, 0.55)); c.fillStyle = bg; c.fillRect(x0, y0 + h * 0.48, w, h * 0.52);
  // glossy diagonal sheen
  const sheen = c.createLinearGradient(x0, y0, x0 + w * 0.8, y0 + h * 0.7);
  sheen.addColorStop(0.0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.33, 'rgba(255,255,255,0)'); sheen.addColorStop(0.40, 'rgba(255,255,255,.28)'); sheen.addColorStop(0.46, 'rgba(255,255,255,.06)'); sheen.addColorStop(0.6, 'rgba(255,255,255,0)');
  c.fillStyle = sheen; c.fillRect(x0, y0, w, h);
  c.restore();
  // rim
  trace(CRYSTAL_OUTER);
  c.lineWidth = Math.max(1.1, Math.min(W, H) * (isPower ? 0.04 : 0.028));
  c.strokeStyle = hexA(pal.light, 0.66); c.stroke();
  if (isPower) { trace(CRYSTAL_OUTER); c.lineWidth = Math.max(0.8, Math.min(W, H) * 0.016); c.strokeStyle = 'rgba(255,255,255,.82)'; c.stroke(); }
  // thick specular crescent on top-left crown
  c.save();
  c.strokeStyle = 'rgba(255,255,255,.96)'; c.lineWidth = Math.max(1.8, Math.min(W, H) * 0.06); c.lineCap = 'round'; c.lineJoin = 'round';
  c.shadowColor = '#fff'; c.shadowBlur = Math.min(W, H) * 0.07;
  const a = P([.175,.15]), b = P([.25,.085]), d = P([.37,.048]);
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.stroke();
  c.restore();
  // glints
  drawSparkle(c, x0 + w * 0.31, y0 + h * 0.255, Math.min(W, H) * 0.11, 0.95, 0.24);
  c.fillStyle = 'rgba(255,255,255,.72)';
  c.beginPath(); c.ellipse(x0 + w * 0.72, y0 + h * 0.30, w * 0.04, h * 0.022, -0.6, 0, Math.PI * 2); c.fill();
}

function drawNormalSprite(c, W, H, color) {
  drawCrystalBase(c, W, H, color, false);
}

function drawPowerSprite(c, W, H, color, cell) {
  drawCrystalBase(c, W, H, color, true);
  const pal = PALETTE[color];
  const m = Math.min(W, H);
  // crown pips above the fused crystal
  for (let i = -1; i <= 1; i++) {
    const px = W / 2 + i * m * 0.09, py = H * 0.115 - Math.abs(i) * m * 0.012;
    c.save(); c.translate(px, py); c.rotate(Math.PI / 4);
    c.fillStyle = i === 0 ? '#fff' : '#ffe28a'; c.shadowColor = '#ffe28a'; c.shadowBlur = m * 0.07;
    c.fillRect(-m * 0.025, -m * 0.025, m * 0.05, m * 0.05); c.restore();
  }
  // ×3 damage badge
  const bw = Math.min(W * 0.4, m * 0.62), bh = Math.max(m * 0.2, 14);
  const bx = W / 2 - bw / 2, by = H * 0.775 - bh / 2;
  rr(c, bx, by, bw, bh, bh * 0.42);
  const bg = c.createLinearGradient(bx, by, bx, by + bh);
  bg.addColorStop(0, 'rgba(121,84,12,.95)'); bg.addColorStop(1, 'rgba(34,18,8,.95)'); c.fillStyle = bg; c.fill();
  c.strokeStyle = '#fff0a8'; c.lineWidth = Math.max(1.2, m * 0.024); c.stroke();
  c.font = `italic 900 ${Math.round(Math.min(bh * 0.68, m * 0.2))}px Orbitron, "Arial Black", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#fff8cf'; c.shadowColor = '#ffb01f'; c.shadowBlur = m * 0.08;
  c.fillText('×3', W / 2, by + bh * 0.53); c.shadowBlur = 0;
  // corner power arrows on big gems
  c.strokeStyle = 'rgba(255,255,255,.72)'; c.lineWidth = Math.max(1.2, m * 0.02); c.lineCap = 'round';
  for (const [sx, sy] of [[0.2,0.2],[0.8,0.8]]) {
    c.beginPath(); c.arc(W * sx, H * sy, m * 0.12, 0, Math.PI * 2); c.stroke();
  }
}

function drawCrashSprite(c, W, H, color) {
  const wild = color === 'wild';
  const pal = PALETTE[wild ? 'ruby' : color];
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.335;
  // aura
  const glow = c.createRadialGradient(cx, cy, R * 0.3, cx, cy, Math.min(W, H) * 0.58);
  glow.addColorStop(0, wild ? 'rgba(255,255,255,.75)' : hexA(pal.glow, 0.72));
  glow.addColorStop(0.45, wild ? 'rgba(255,120,220,.42)' : hexA(pal.glow, 0.3));
  glow.addColorStop(1, wild ? 'rgba(94,242,255,0)' : hexA(pal.glow, 0));
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  // sphere
  c.save();
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
  if (wild && c.createConicGradient) {
    const cg = c.createConicGradient(-Math.PI / 2, cx, cy);
    ['#ff2f6d', '#ffbd1f', '#15e58d', '#2f7bff', '#a65cff', '#ff4fd8', '#ff2f6d'].forEach((col, i, arr) => cg.addColorStop(i / (arr.length - 1), col));
    c.fillStyle = cg; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  } else {
    const sg = c.createRadialGradient(cx - R * 0.36, cy - R * 0.4, R * 0.06, cx, cy, R * 1.12);
    sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.16, pal.light); sg.addColorStop(0.42, pal.mid); sg.addColorStop(0.72, pal.base); sg.addColorStop(1, pal.deep);
    c.fillStyle = sg; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  // depth shade bottom-right
  const shade = c.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.15, cx + R * 0.2, cy + R * 0.25, R * 1.25);
  shade.addColorStop(0, 'rgba(255,255,255,0)'); shade.addColorStop(0.55, 'rgba(10,4,48,.06)'); shade.addColorStop(1, 'rgba(8,3,40,.66)');
  c.fillStyle = shade; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  // hot core ring
  const core = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.58);
  core.addColorStop(0, 'rgba(255,255,255,.72)'); core.addColorStop(0.38, wild ? 'rgba(255,255,255,.22)' : hexA(pal.spark, 0.28)); core.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = core; c.beginPath(); c.arc(cx, cy, R * 0.6, 0, Math.PI * 2); c.fill();
  c.restore();
  // rim
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2);
  c.lineWidth = Math.max(1.4, W * 0.032); c.strokeStyle = wild ? 'rgba(255,255,255,.9)' : hexA(pal.light, 0.82); c.stroke();
  // orbit rings
  c.save();
  c.strokeStyle = 'rgba(255,255,255,.86)'; c.lineWidth = Math.max(1.4, W * 0.036);
  c.beginPath(); c.ellipse(cx, cy, R * 1.18, R * 0.40, -0.5, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = wild ? 'rgba(255,255,255,.6)' : hexA(pal.light, 0.55); c.lineWidth = Math.max(1, W * 0.022);
  c.beginPath(); c.ellipse(cx, cy, R * 1.0, R * 0.34, 0.72, 0, Math.PI * 2); c.stroke();
  // orbit beads
  const ba = -0.5, bx = cx + Math.cos(ba) * R * 1.18, by = cy + Math.sin(ba) * R * 0.40;
  c.fillStyle = '#fff'; c.shadowColor = '#fff'; c.shadowBlur = W * 0.08;
  c.beginPath(); c.arc(bx - R * 0.06, by - R * 0.02, Math.max(1.4, W * 0.038), 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(cx + Math.cos(ba) * R * 1.18, cy - Math.sin(ba) * R * 0.40, Math.max(1.2, W * 0.028), 0, Math.PI * 2); c.fill();
  c.restore();
  // glossy highlights
  c.fillStyle = 'rgba(255,255,255,.95)';
  c.beginPath(); c.ellipse(cx - R * 0.36, cy - R * 0.42, R * 0.26, R * 0.15, -0.62, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,.66)';
  c.beginPath(); c.arc(cx + R * 0.34, cy + R * 0.26, R * 0.075, 0, Math.PI * 2); c.fill();
  drawSparkle(c, cx + R * 0.7, cy - R * 0.68, W * 0.09, 0.96, 0.3);
}

function drawCounterSprite(c, W, H, color, count) {
  const pal = PALETTE[color];
  const m = W * 0.065, x = m, y = m, w = W - m * 2, h = H - m * 2, rad = W * 0.17;
  // outer glow
  c.save(); rr(c, x, y, w, h, rad);
  const mg = c.createLinearGradient(x, y, x + w, y + h);
  mg.addColorStop(0, '#eef2ff'); mg.addColorStop(0.16, '#9aa3ca'); mg.addColorStop(0.42, '#565c89'); mg.addColorStop(0.72, '#282c56'); mg.addColorStop(1, '#10122e');
  c.fillStyle = mg; c.shadowColor = count <= 1 ? '#ff3d71' : hexA(pal.glow, 0.85); c.shadowBlur = W * 0.1; c.fill();
  c.restore();
  // etched bevel
  rr(c, x + W * 0.058, y + W * 0.058, w - W * 0.116, h - W * 0.116, rad * 0.72);
  c.lineWidth = Math.max(1, W * 0.02); c.strokeStyle = 'rgba(255,255,255,.36)'; c.stroke();
  rr(c, x + W * 0.075, y + W * 0.08, w - W * 0.15, h - W * 0.15, rad * 0.62);
  c.strokeStyle = 'rgba(4,5,20,.6)'; c.stroke();
  // colored core recess
  rr(c, x + W * 0.10, y + W * 0.10, w - W * 0.20, h - W * 0.20, rad * 0.55);
  const rg = c.createLinearGradient(x, y + h * 0.2, x, y + h * 0.8);
  rg.addColorStop(0, hexA(pal.dark, 0.88)); rg.addColorStop(0.55, 'rgba(22,16,54,.92)'); rg.addColorStop(1, 'rgba(7,8,28,.95)');
  c.fillStyle = rg; c.fill();
  c.lineWidth = Math.max(1, W * 0.025); c.strokeStyle = hexA(pal.mid, 0.55); c.stroke();
  // diagonal warning slashes at top & bottom
  c.save(); rr(c, x + W * 0.10, y + W * 0.10, w - W * 0.20, h - W * 0.20, rad * 0.55); c.clip();
  c.strokeStyle = hexA(pal.spark, 0.16); c.lineWidth = W * 0.045;
  for (let i = -2; i < 4; i++) { c.beginPath(); c.moveTo(x + i * W * 0.19, y + h); c.lineTo(x + i * W * 0.19 + W * 0.36, y); c.stroke(); }
  c.restore();
  // corner bolts
  for (const [bx, by] of [[x + w * 0.1, y + h * 0.1], [x + w * 0.9, y + h * 0.1], [x + w * 0.1, y + h * 0.9], [x + w * 0.9, y + h * 0.9]]) {
    c.beginPath(); c.arc(bx, by, W * 0.026, 0, Math.PI * 2); c.fillStyle = '#dfe6ff'; c.fill();
    c.lineWidth = Math.max(0.7, W * 0.012); c.strokeStyle = '#141736'; c.stroke();
  }
  // countdown numeral
  c.font = `italic 900 ${Math.round(W * 0.47)}px Orbitron, "Arial Black", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const ty = H / 2 + W * 0.018;
  c.lineJoin = 'round'; c.lineWidth = W * 0.075; c.strokeStyle = 'rgba(5,6,24,.92)'; c.strokeText(String(count), W / 2, ty);
  c.shadowColor = count <= 1 ? '#ff3d71' : pal.glow; c.shadowBlur = W * 0.2; c.fillStyle = '#ffffff'; c.fillText(String(count), W / 2, ty);
  c.shadowBlur = 0;
  // lock notch
  c.fillStyle = 'rgba(255,255,255,.42)'; rr(c, W / 2 - W * 0.085, y + W * 0.055, W * 0.17, W * 0.028, W * 0.012); c.fill();
}

function getSprite(kind, color, wCells, hCells, extra) {
  const ckey = Math.round(view.cell * 4) + '|' + Math.round(view.dpr * 10) + '|' + wCells + 'x' + hCells;
  const key = kind + '|' + color + '|' + (extra == null ? '' : extra) + '|' + ckey;
  let sp = spriteCache.get(key);
  if (sp) return sp;
  sp = document.createElement('canvas');
  const W = wCells * view.cell, H = hCells * view.cell, dpr = view.dpr;
  sp.width = Math.max(2, Math.ceil(W * dpr)); sp.height = Math.max(2, Math.ceil(H * dpr));
  const c = sp.getContext('2d'); c.scale(dpr, dpr);
  if (kind === 'power') drawPowerSprite(c, W, H, color, view.cell);
  else if (kind === 'crash') drawCrashSprite(c, W, H, color);
  else if (kind === 'counter') drawCounterSprite(c, W, H, color, extra);
  else drawNormalSprite(c, W, H, color);
  spriteCache.set(key, sp);
  if (spriteCache.size > 280) { const first = spriteCache.keys().next().value; spriteCache.delete(first); }
  return sp;
}

// ── Board layout & static backdrop ──────────────────────────────
let bgCanvas = null;
let layoutSig = '';
let boardFlash = 0;
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function buildBoardBg() {
  if (!bgCanvas) bgCanvas = document.createElement('canvas');
  bgCanvas.width = canvas.width; bgCanvas.height = canvas.height;
  const b = bgCanvas.getContext('2d');
  const { w, h, cell, dpr } = view;
  b.setTransform(dpr, 0, 0, dpr, 0, 0);
  const top = HEAD * cell;

  const base = b.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#0b0e3a'); base.addColorStop(0.45, '#070925'); base.addColorStop(1, '#04051a');
  b.fillStyle = base; b.fillRect(0, 0, w, h);

  const spawn = b.createLinearGradient(0, 0, 0, top);
  spawn.addColorStop(0, 'rgba(94,242,255,.16)'); spawn.addColorStop(0.55, 'rgba(94,242,255,.05)'); spawn.addColorStop(1, 'rgba(94,242,255,0)');
  b.fillStyle = spawn; b.fillRect(0, 0, w, top);

  const field = b.createLinearGradient(0, top, 0, h);
  field.addColorStop(0, 'rgba(15,18,58,.52)'); field.addColorStop(1, 'rgba(4,5,22,.72)');
  b.fillStyle = field; b.fillRect(0, top, w, h - top);

  const rg = b.createRadialGradient(w * 0.5, top + (h - top) * 0.72, 0, w * 0.5, top + (h - top) * 0.72, Math.max(w, h) * 0.55);
  rg.addColorStop(0, 'rgba(139,107,255,.16)'); rg.addColorStop(1, 'rgba(139,107,255,0)');
  b.fillStyle = rg; b.fillRect(0, top, w, h - top);

  const inset = cell * 0.058, rad = cell * 0.2;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * cell + inset, y = (r + HEAD) * cell + inset;
      const cw = cell - inset * 2;
      const light = (r + c) % 2 === 0;
      rr(b, x, y, cw, cw, rad);
      const cg = b.createLinearGradient(0, y, 0, y + cw);
      if (light) { cg.addColorStop(0, 'rgba(32,38,96,.6)'); cg.addColorStop(1, 'rgba(13,15,48,.56)'); }
      else { cg.addColorStop(0, 'rgba(23,28,78,.55)'); cg.addColorStop(1, 'rgba(10,12,40,.58)'); }
      b.fillStyle = cg; b.fill();
      b.strokeStyle = light ? 'rgba(140,165,255,.13)' : 'rgba(115,140,235,.09)';
      b.lineWidth = 1; b.stroke();
      rr(b, x + 1.5, y + 1.5, cw - 3, cw * 0.34, Math.max(2, rad * 0.7));
      b.fillStyle = 'rgba(255,255,255,.035)'; b.fill();
    }
  }

  for (let c = 0; c < COLS; c++) {
    const x = c * cell + cell * 0.2, y = cell * 0.2, cw = cell * 0.6;
    rr(b, x, y, cw, cw, cell * 0.16);
    b.fillStyle = 'rgba(94,242,255,.045)'; b.fill();
    b.strokeStyle = 'rgba(94,242,255,.12)'; b.lineWidth = 1; b.stroke();
    b.fillStyle = 'rgba(154,248,255,.18)';
    b.beginPath(); b.arc(c * cell + cell / 2, cell * 0.5, Math.max(1, cell * 0.035), 0, Math.PI * 2); b.fill();
  }

  const line = b.createLinearGradient(0, 0, w, 0);
  line.addColorStop(0, 'rgba(94,242,255,0)'); line.addColorStop(0.16, 'rgba(94,242,255,.7)'); line.addColorStop(0.5, 'rgba(255,255,255,.9)');
  line.addColorStop(0.82, 'rgba(255,79,216,.75)'); line.addColorStop(1, 'rgba(255,79,216,0)');
  b.save(); b.shadowColor = 'rgba(94,242,255,.85)'; b.shadowBlur = cell * 0.22;
  b.fillStyle = line; b.fillRect(0, top - Math.max(1, cell * 0.02), w, Math.max(1.5, cell * 0.04)); b.restore();

  b.save();
  b.setLineDash([cell * 0.18, cell * 0.16]);
  b.strokeStyle = 'rgba(255,80,120,.22)'; b.lineWidth = 1;
  b.beginPath(); b.moveTo(0, top + 2 * cell); b.lineTo(w, top + 2 * cell); b.stroke();
  b.restore();

  b.strokeStyle = 'rgba(160,185,255,.18)'; b.lineWidth = 1.5;
  rr(b, 1, 1, w - 2, h - 2, 16); b.stroke();
}

function resizeBoard() {
  const aw = boardArea.clientWidth || 0, ah = boardArea.clientHeight || 0;
  if (aw < 40 || ah < 60) return;
  const cell = Math.max(10, Math.floor(Math.min((aw - 6) / COLS, (ah - 8) / (ROWS + HEAD))));
  if (!cell) return;
  const w = cell * COLS, h = cell * (ROWS + HEAD);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const sig = `${cell}|${dpr}|${w}|${h}`;
  if (sig === layoutSig) return;
  layoutSig = sig;
  view = { w, h, cell, dpr };
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  boardFrame.style.width = w + 'px'; boardFrame.style.height = h + 'px';
  canvas.width = Math.max(2, Math.round(w * dpr));
  canvas.height = Math.max(2, Math.round(h * dpr));
  spriteCache.clear();
  buildBoardBg();
  render();
}

let resizeRaf = 0;
function scheduleResize() {
  if (resizeRaf) return;
  resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; resizeBoard(); });
}

// ── Board-space effect helpers ──────────────────────────────────
function cellCenter(c, r) {
  return { x: (c + 0.5) * view.cell, y: (r + HEAD + 0.5) * view.cell };
}
function addRing(x, y, color, radius, life) {
  const lf = life || 0.42;
  rings.push({ x, y, color: color || '#fff', r0: Math.max(3, (radius || view.cell) * 0.22), r1: radius || view.cell, life: lf, max: lf });
  if (rings.length > 64) rings.shift();
}
function addFloater(text, col, row, color, life, scale, opts) {
  opts = opts || {};
  const lf = life || 0.45;
  floaters.push({ text, col, row, color: color || '#ffffff', glow: opts.glow || color || '#ffffff', life: lf, max: lf, scale: scale || 1, mega: !!opts.mega });
  if (floaters.length > 22) floaters.shift();
}
function burstSparks(x, y, color, count, power) {
  const base = REDUCED ? Math.max(1, Math.round(count * 0.5)) : count;
  const pw = power || 1;
  for (let i = 0; i < base; i++) {
    const a = rand(0, Math.PI * 2), sp = rand(50, 200) * pw;
    const life = rand(0.22, 0.48);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 26, g: rand(140, 260), drag: 2.4, life, max: life, size: rand(1.8, 4.2) * pw, color, shape: 'spark', rot: 0, vr: 0 });
  }
  if (particles.length > 620) particles.splice(0, particles.length - 620);
}
function spawnClearEffects(clearSet, meta, chain, opts) {
  const cell = view.cell;
  const chainBoost = 1 + Math.min(0.75, (chain - 1) * 0.16);
  const domPal = PALETTE[meta.domColor] || PALETTE.ruby;
  let idx = 0;
  for (const k of clearSet) {
    const { r, c } = parseKey(k);
    const cd = grid[r][c];
    if (!cd) continue;
    const p = cellCenter(c, r);
    const isCounter = cd.kind === 'counter';
    const isCrash = cd.kind === 'crash';
    const isWild = cd.color === 'wild';
    const pal = isWild ? PALETTE.wild : (PALETTE[cd.color] || domPal);
    const power = cd.power ? 1.6 : 1;
    let n = isCounter ? 7 : isCrash ? 8 : 5;
    n += Math.min(4, chain - 1);
    if (cd.power) n += 4;
    if (REDUCED) n = Math.max(2, Math.round(n * 0.45));
    for (let i = 0; i < n && particles.length < 560; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(46, 235) * chainBoost * power;
      const life = rand(0.3, 0.68);
      const roll = Math.random();
      const shape = roll < 0.5 ? 'shard' : roll < 0.8 ? 'spark' : 'dot';
      const col = isWild ? PALETTE[pick(COLORS)].css : pick([pal.css, pal.css, pal.light, pal.mid, '#ffffff']);
      particles.push({
        x: p.x + rand(-cell * 0.24, cell * 0.24), y: p.y + rand(-cell * 0.24, cell * 0.24),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(30, 100),
        g: rand(170, 360), drag: 1.55, life, max: life,
        size: rand(cell * 0.055, cell * 0.14) * (shape === 'shard' ? 1.55 : 1) * (isCounter ? 1.15 : 1),
        color: col, shape, rot: rand(0, Math.PI * 2), vr: rand(-13, 13),
      });
    }
    if (cd.power) addRing(p.x, p.y, pal.css, cell * 1.75, 0.46);
    else if (isCrash) addRing(p.x, p.y, pal.css, cell * 1.45, 0.4);
    else if (isCounter) addRing(p.x, p.y, '#ffd44d', cell * 1.3, 0.38);
    else if (chain >= 2 || idx % 3 === 0) addRing(p.x, p.y, pal.css, cell * 1.0, 0.34);
    idx++;
  }
  const cp = { x: clamp(meta.col, 0.5, COLS - 0.5) * cell, y: clamp(meta.row, HEAD + 0.5, HEAD + ROWS - 0.5) * cell };
  addRing(cp.x, cp.y, (opts && opts.overdrive) ? '#ff8fe8' : domPal.css, cell * (2.1 + Math.min(1.3, chain * 0.3)), 0.52);
  if (opts && opts.overdrive) { addRing(cp.x, cp.y, '#5ef2ff', cell * 3.4, 0.62); boardFlash = 0.55; }
  if (meta.hasWild) addRing(cp.x, cp.y, '#ffffff', cell * 2.6, 0.5);
}
function spawnSoftDust() {
  if (!active) return;
  const cells = getPairCells(active, active.x, active.y, active.rot);
  const low = cells[0].y >= cells[1].y ? cells[0] : cells[1];
  const p = cellCenter(low.x, low.y);
  const n = REDUCED ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const life = rand(0.16, 0.28);
    particles.push({ x: p.x + rand(-view.cell * 0.3, view.cell * 0.3), y: p.y + view.cell * 0.36, vx: rand(-26, 26), vy: rand(-55, -18), g: 60, drag: 2.6, life, max: life, size: rand(1.6, 3), color: '#b9e9ff', shape: 'dot', rot: 0, vr: 0 });
  }
}
function spawnDropTrail(fromRow, toRow) {
  if (!active) return;
  const cell = view.cell;
  const startRow = Math.min(fromRow, toRow);
  for (const cc of getPairCells(active, active.x, active.y, active.rot)) {
    if (cc.x < 0 || cc.x >= COLS) continue;
    const pal = PALETTE[cc.gem.color] || PALETTE.ruby;
    const xBase = (cc.x + 0.5) * cell;
    const y0 = (startRow + HEAD + 0.3) * cell;
    const y1 = (cc.y + HEAD + 0.65) * cell;
    const count = Math.max(4, Math.min(12, Math.round((cc.y - fromRow + 1) * 2.2)));
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      const life = rand(0.14, 0.26);
      particles.push({ x: xBase + rand(-cell * 0.22, cell * 0.22), y: lerp(y0, y1, t), vx: rand(-14, 14), vy: rand(110, 230), g: 0, drag: 2.2, life, max: life, size: rand(1.4, 3.2), color: i % 3 === 0 ? '#ffffff' : pal.light, shape: 'streak', rot: 0, vr: 0 });
    }
    const pp = cellCenter(cc.x, cc.y);
    addRing(pp.x, pp.y + cell * 0.22, pal.css, cell * 0.9, 0.28);
  }
}
function updateDanger() {
  let danger = false;
  for (let r = 0; r < 2 && !danger; r++) for (let c = 0; c < COLS; c++) if (grid[r][c]) { danger = true; break; }
  const live = phase === 'falling' || phase === 'resolving';
  dangerVeil.classList.toggle('on', danger && live);
}
function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    const dragK = Math.exp(-(p.drag || 0) * dt);
    p.vx *= dragK; p.vy = p.vy * dragK + (p.g || 0) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += (p.vr || 0) * dt;
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    rings[i].life -= dt;
    if (rings[i].life <= 0) rings.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    floaters[i].life -= dt;
    if (floaters[i].life <= 0) floaters.splice(i, 1);
  }
  if (boardFlash > 0) boardFlash = Math.max(0, boardFlash - dt);
}

// ── Canvas rendering ────────────────────────────────────────────
function cellAnimOffset(cd, finalRow) {
  if (!cd || !cd.anim) return 0;
  const p = clamp((simTime - cd.anim.start) / 0.2, 0, 1);
  if (p >= 1) return 0;
  const delta = cd.anim.fromRow - finalRow;
  return delta ? delta * view.cell * (1 - easeOut(p)) : 0;
}

function drawGhost() {
  if (!active || phase !== 'falling') return;
  const cell = view.cell;
  const gy = ghostY();
  for (const cc of getPairCells(active, active.x, gy, active.rot)) {
    if (cc.y + HEAD < 0) continue;
    const pal = PALETTE[cc.gem.color] || PALETTE.ruby;
    const x = cc.x * cell + cell * 0.1, y = (cc.y + HEAD) * cell + cell * 0.1, s = cell * 0.8;
    ctx.save();
    rr(ctx, x, y, s, s, cell * 0.2);
    ctx.fillStyle = hexA(pal.css, 0.1); ctx.fill();
    ctx.setLineDash([cell * 0.16, cell * 0.12]);
    ctx.lineWidth = Math.max(1.5, cell * 0.045);
    ctx.strokeStyle = hexA(pal.css, 0.72);
    ctx.shadowColor = pal.css; ctx.shadowBlur = cell * 0.2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawLocked() {
  const cell = view.cell;
  const drawnPower = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cd = grid[r][c];
      if (!cd) continue;
      if (cd.kind === 'normal' && cd.power && cd.pg) {
        if (drawnPower.has(cd.pg)) continue;
        let minR = r, maxR = r, minC = c, maxC = c;
        for (let rr2 = 0; rr2 < ROWS; rr2++) for (let cc2 = 0; cc2 < COLS; cc2++) {
          const g2 = grid[rr2][cc2];
          if (g2 && g2.pg === cd.pg) {
            if (rr2 < minR) minR = rr2; if (rr2 > maxR) maxR = rr2;
            if (cc2 < minC) minC = cc2; if (cc2 > maxC) maxC = cc2;
          }
        }
        drawnPower.add(cd.pg);
        const sp = getSprite('power', cd.color, maxC - minC + 1, maxR - minR + 1, null);
        const x = minC * cell, y = (minR + HEAD) * cell + cellAnimOffset(grid[minR][minC], minR);
        const w = (maxC - minC + 1) * cell, h = (maxR - minR + 1) * cell;
        ctx.drawImage(sp, x, y, w, h);
        const pulse = 0.22 + 0.16 * Math.sin(ambient * 5.2 + minC * 0.7);
        ctx.save();
        rr(ctx, x + cell * 0.06, y + cell * 0.06, w - cell * 0.12, h - cell * 0.12, cell * 0.22);
        ctx.strokeStyle = `rgba(255,241,170,${pulse.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, cell * 0.045); ctx.stroke();
        ctx.restore();
        continue;
      }
      const kind = cd.kind === 'counter' ? 'counter' : cd.kind === 'crash' ? 'crash' : 'normal';
      const extra = kind === 'counter' ? cd.countdown : null;
      const sp = getSprite(kind, cd.color, 1, 1, extra);
      const x = c * cell;
      let y = (r + HEAD) * cell + cellAnimOffset(cd, r);
      if (cd.dropAt != null) {
        const a = simTime - cd.dropAt;
        if (a >= 0 && a < 0.38) y -= (1 - easeOut(a / 0.38)) * cell * 1.15;
      }
      let scale = 1, flash = 0;
      if (cd.tickAt != null) {
        const a = simTime - cd.tickAt;
        if (a >= 0 && a < 0.28) scale += 0.13 * Math.sin((a / 0.28) * Math.PI);
      }
      if (cd.convertAt != null) {
        const a = simTime - cd.convertAt;
        if (a >= 0 && a < 0.42) { const q = 1 - a / 0.42; scale += 0.22 * q * q; flash = q * 0.85; }
      }
      if (kind === 'counter' && cd.countdown <= 1) scale += 0.025 * Math.sin(ambient * 9 + r + c);
      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2); ctx.scale(scale, scale);
      ctx.drawImage(sp, -cell / 2, -cell / 2, cell, cell);
      if (flash > 0.02) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,255,255,${(flash * 0.75).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(0, 0, cell * 0.38, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      if (kind === 'counter' && cd.countdown <= 1) {
        const glow = Math.max(0, 0.38 + 0.28 * Math.sin(ambient * 8 + r));
        ctx.save();
        rr(ctx, x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.2);
        ctx.strokeStyle = `rgba(255,72,112,${glow.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, cell * 0.055); ctx.stroke();
        ctx.restore();
      }
    }
  }
}

function drawActive() {
  if (!active) return;
  const cell = view.cell;
  const bob = phase === 'falling' ? Math.sin(ambient * 7) * cell * 0.012 : 0;
  for (const cc of getPairCells(active, active.x, active.y, active.rot)) {
    if (cc.y + HEAD < 0) continue;
    const sp = getSprite(cc.gem.kind === 'crash' ? 'crash' : 'normal', cc.gem.color, 1, 1, null);
    const x = cc.x * cell, y = (cc.y + HEAD) * cell + bob;
    ctx.save();
    ctx.shadowColor = (PALETTE[cc.gem.color] || PALETTE.ruby).css;
    ctx.shadowBlur = cell * 0.24;
    ctx.drawImage(sp, x, y, cell, cell);
    ctx.restore();
  }
}

function drawRings() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of rings) {
    const t = 1 - clamp(r.life / r.max, 0, 1);
    const rad = lerp(r.r0, r.r1, easeOut(t));
    ctx.globalAlpha = Math.pow(1 - t, 1.35) * 0.85;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = Math.max(1, view.cell * 0.09 * (1 - t * 0.65));
    ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawParticles() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = Math.min(1, a * 1.25);
    ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
    if (p.shape === 'spark' || p.shape === 'streak') {
      const mag = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / mag, uy = p.vy / mag;
      const len = p.shape === 'streak' ? Math.max(5, view.cell * 0.3) : clamp(mag * 0.035, 3, view.cell * 0.3);
      ctx.lineWidth = Math.max(1, p.size * 0.85); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      if (p.shape === 'streak') ctx.lineTo(p.x + ux * len * 0.1, p.y - len);
      else ctx.lineTo(p.x - ux * len, p.y - uy * len);
      ctx.stroke();
    } else if (p.shape === 'shard') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      const s = p.size;
      ctx.beginPath(); ctx.moveTo(0, -s * 1.25); ctx.lineTo(s * 0.72, 0); ctx.lineTo(0, s * 1.25); ctx.lineTo(-s * 0.72, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.8, p.size * 0.62), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawFloaters() {
  const cell = view.cell;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of floaters) {
    const t = 1 - clamp(f.life / f.max, 0, 1);
    const x = clamp(f.col * cell, cell * 1.1, view.w - cell * 1.1);
    const y = f.row * cell - easeOut(Math.min(1, t * 1.1)) * cell * 1.35;
    const popIn = easeOut(Math.min(1, t / 0.2));
    const alpha = t < 0.12 ? t / 0.12 : t > 0.68 ? clamp((1 - t) / 0.32, 0, 1) : 1;
    const size = cell * (f.mega ? 0.74 : 0.56) * f.scale * (0.55 + 0.45 * popIn);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = `italic 900 ${Math.max(9, size).toFixed(1)}px Orbitron, "Arial Black", sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.16);
    ctx.strokeStyle = 'rgba(5,6,24,.9)';
    ctx.strokeText(f.text, x, y);
    ctx.shadowColor = f.glow; ctx.shadowBlur = size * 0.55;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function render() {
  if (!view || !view.cell) return;
  const { w, h, dpr } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, w, h);
  else { ctx.fillStyle = '#070822'; ctx.fillRect(0, 0, w, h); }
  drawGhost();
  drawLocked();
  drawActive();
  drawRings();
  drawParticles();
  if (boardFlash > 0) {
    const q = clamp(boardFlash / 0.55, 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, h * 0.6);
    g.addColorStop(0, `rgba(255,255,255,${(q * 0.5).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(255,79,216,${(q * 0.3).toFixed(3)})`);
    g.addColorStop(1, 'rgba(94,242,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  drawFloaters();
}

// ── Input, focus & overlay flow ─────────────────────────────────
const soundBtn = $('soundBtn'), padBtn = $('padBtn'), pauseBtn = $('pauseBtn');
let softHeld = false, heldMove = 0, softAcc = 0, moveAcc = 0;
let lastPadPointerTs = -9999;

function blurActive() {
  try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch {}
}
function clearHeld() {
  softHeld = false; heldMove = 0; softAcc = 0; moveAcc = 0;
  for (const id of ['btnLeft', 'btnRight', 'btnDown']) { const el = $(id); if (el) el.classList.remove('active'); }
}
function interactable() {
  return phase === 'falling' && !paused && !helpOpen() && titleOverlay.classList.contains('hidden') &&
    pauseOverlay.classList.contains('hidden') && perkOverlay.classList.contains('hidden') && endOverlay.classList.contains('hidden');
}
function updateFalling(dt) {
  if (phase !== 'falling' || !active || paused) return;
  if (heldMove) {
    moveAcc += dt;
    while (moveAcc >= 0.085 && heldMove && phase === 'falling') {
      moveAcc -= 0.085;
      if (!moveActive(heldMove)) break;
    }
  } else moveAcc = 0;
  if (softHeld) {
    softAcc += dt;
    while (softAcc >= 0.045 && softHeld && phase === 'falling') {
      softAcc -= 0.045;
      if (!softDrop(true)) break;
    }
  } else softAcc = 0;
  if (phase !== 'falling' || !active) return;
  dropTimer += dt;
  const interval = gravityInterval();
  let guard = 0;
  while (dropTimer >= interval && phase === 'falling' && active && guard++ < 4) {
    dropTimer -= interval;
    if (canPlace(active.x, active.y + 1, active.rot)) active.y++;
    else { lockPiece(); break; }
  }
}

// Canvas swipe / tap controls
let boardPointer = null;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  Sound.unlock();
  if (!interactable() || !active) return;
  e.preventDefault();
  boardPointer = {
    id: e.pointerId, sx: e.clientX, sy: e.clientY, ax: e.clientX, ay: e.clientY,
    start: performance.now(), moved: false,
  };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', e => {
  if (!boardPointer || e.pointerId !== boardPointer.id) return;
  e.preventDefault();
  const p = boardPointer;
  if (!interactable() || !active) return;
  const stepX = Math.max(14, view.cell * 0.68);
  const stepY = Math.max(14, view.cell * 0.7);
  let dx = e.clientX - p.ax;
  while (Math.abs(dx) >= stepX && phase === 'falling') {
    const dir = dx > 0 ? 1 : -1;
    if (moveActive(dir)) p.moved = true;
    p.ax += dir * stepX; dx = e.clientX - p.ax;
  }
  let dy = e.clientY - p.ay;
  if (dy > stepY && Math.abs(e.clientX - p.sx) < stepX * 1.5) {
    while (dy >= stepY && phase === 'falling') {
      if (softDrop(false)) p.moved = true;
      p.ay += stepY; dy = e.clientY - p.ay;
    }
  }
});
function endBoardPointer(e, cancelled) {
  if (!boardPointer || e.pointerId !== boardPointer.id) return;
  const p = boardPointer;
  boardPointer = null;
  try { canvas.releasePointerCapture(e.pointerId); } catch {}
  if (cancelled || !interactable() || !active) return;
  const dx = e.clientX - p.sx, dy = e.clientY - p.sy;
  const dt = performance.now() - p.start;
  if (dy > Math.max(44, view.cell * 1.4) && dy > Math.abs(dx) * 1.3 && dt < 340) {
    hardDrop();
    return;
  }
  if (!p.moved && Math.hypot(dx, dy) < Math.max(10, view.cell * 0.28) && dt < 380) {
    rotateActive(1);
  }
}
canvas.addEventListener('pointerup', e => endBoardPointer(e, false));
canvas.addEventListener('pointercancel', e => endBoardPointer(e, true));
canvas.addEventListener('contextmenu', e => e.preventDefault());

function wirePadButton(btn, onDown, onUp) {
  if (!btn) return;
  const release = () => { btn.classList.remove('active'); if (onUp) onUp(); };
  btn.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    lastPadPointerTs = performance.now();
    Sound.unlock();
    btn.classList.add('active');
    try { btn.setPointerCapture(e.pointerId); } catch {}
    onDown();
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('click', e => {
    if (performance.now() - lastPadPointerTs < 550) return;
    Sound.unlock();
    btn.classList.add('active');
    onDown();
    if (onUp) onUp();
    window.setTimeout(() => btn.classList.remove('active'), 110);
  });
}
wirePadButton($('btnLeft'),
  () => { heldMove = -1; moveAcc = 0; moveActive(-1); },
  () => { if (heldMove < 0) heldMove = 0; });
wirePadButton($('btnRight'),
  () => { heldMove = 1; moveAcc = 0; moveActive(1); },
  () => { if (heldMove > 0) heldMove = 0; });
wirePadButton($('btnRotate'), () => rotateActive(1), null);
wirePadButton($('btnDown'),
  () => { softHeld = true; softAcc = 0; softDrop(true); },
  () => { softHeld = false; });
wirePadButton($('btnDrop'), () => hardDrop(), null);
window.addEventListener('blur', () => { boardPointer = null; clearHeld(); });

// Pause / help / title navigation
function canPause() {
  return (phase === 'falling' || phase === 'resolving' || phase === 'transition') &&
    titleOverlay.classList.contains('hidden') && endOverlay.classList.contains('hidden') &&
    perkOverlay.classList.contains('hidden') && helpOverlay.classList.contains('hidden');
}
function setPaused(v) {
  if (v) {
    if (paused || !canPause()) return;
    paused = true; clearHeld(); boardPointer = null;
    pauseOverlay.classList.remove('hidden');
    refreshMeterUI();
    try { Sound.tick(); } catch {}
  } else {
    if (!paused) return;
    paused = false;
    pauseOverlay.classList.add('hidden');
    refreshMeterUI();
  }
}
function openHelp() {
  helpOverlay.classList.remove('hidden');
  clearHeld(); boardPointer = null;
  refreshMeterUI();
}
function closeHelp() {
  helpOverlay.classList.add('hidden');
  refreshMeterUI();
}
function goToTitle() {
  resetTimers();
  paused = false; overdriveAnimating = false; hitstop = 0; active = null; bossDefeated = false;
  phase = 'title';
  clearHeld(); boardPointer = null;
  grid = emptyGrid(); particles = []; floaters = []; rings = []; boardFlash = 0;
  dangerVeil.classList.remove('on');
  hideAllOverlaysExcept(titleOverlay);
  titleOverlay.classList.remove('hidden');
  odBanner.classList.remove('show'); stageBanner.classList.remove('show');
  arena.classList.remove('is-attacking', 'overdrive-on', 'player-low');
  fxLayer.innerHTML = ''; arenaCallout.classList.remove('show');
  for (const el of [playerFighter, bossFighter]) el.classList.remove('is-ko', 'victory', 'is-hit', 'atk-slash', 'atk-laser', 'atk-overdrive', 'atk-power', 'boss-strike', 'second-wind');
  shell.style.transform = ''; shake = { t: 0, dur: 0, mag: 0 };
  saveHigh(); updateHudScore(false); updatePerksDock(); refreshMeterUI();
  blurActive();
}

// ── Top bar icons & toggles ─────────────────────────────────────
const ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7M18.8 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16 9l5 6M21 9l-5 6"/></svg>';
const ICON_PAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 10h2M11 10h2M15 10h2M7 14h2M11 14h2M15 14h2" stroke-linecap="round"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.4"/><rect x="14" y="5" width="4" height="14" rx="1.4"/></svg>';

function updateTopIcons() {
  if (!soundBtn || !padBtn || !pauseBtn) return;
  const muted = Sound.isMuted();
  soundBtn.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
  soundBtn.classList.toggle('off', muted);
  soundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  soundBtn.title = muted ? 'Unmute (M)' : 'Mute (M)';
  const padOn = !controls.classList.contains('no-pad');
  padBtn.innerHTML = ICON_PAD;
  padBtn.classList.toggle('off', !padOn);
  padBtn.setAttribute('aria-pressed', padOn ? 'true' : 'false');
  padBtn.setAttribute('aria-label', padOn ? 'Hide on-screen buttons' : 'Show on-screen buttons');
  padBtn.title = padOn ? 'Hide on-screen buttons' : 'Show on-screen buttons';
  pauseBtn.innerHTML = ICON_PAUSE;
}
function applyPadPref() {
  const show = storeGet(STORE.pad, '1') !== '0';
  controls.classList.toggle('no-pad', !show);
  padBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
  updateTopIcons();
  scheduleResize();
}
function toggleMute() {
  Sound.unlock();
  Sound.setMuted(!Sound.isMuted());
  updateTopIcons();
  if (!Sound.isMuted()) { try { Sound.tick(); } catch {} }
}
function togglePad() {
  const hidden = controls.classList.toggle('no-pad');
  storeSet(STORE.pad, hidden ? '0' : '1');
  Sound.tick();
  updateTopIcons();
  scheduleResize();
}
function onBtn(id, fn) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('click', e => { Sound.unlock(); fn(e); });
}

// Keyboard controls
window.addEventListener('keydown', e => {
  const key = e.key;
  const lower = key.length === 1 ? key.toLowerCase() : key;
  const tag = e.target && e.target.tagName;
  Sound.unlock();
  if (helpOpen()) {
    if (key === 'Escape') { e.preventDefault(); closeHelp(); }
    return;
  }
  if (tag === 'BUTTON' && (key === ' ' || key === 'Enter')) return;
  if (phase === 'perk') {
    if (key === '1' || key === '2' || key === '3') {
      const p = currentPerkChoices[Number(key) - 1];
      if (p) { e.preventDefault(); choosePerk(p.id); }
    }
    return;
  }
  if (phase === 'title') {
    if (key === 'Enter' || key === ' ') { e.preventDefault(); startNewRun(); }
    return;
  }
  if (phase === 'gameover' || phase === 'victory') {
    if (key === 'Enter') { e.preventDefault(); startNewRun(); }
    else if (key === 'Escape') { e.preventDefault(); goToTitle(); }
    return;
  }
  if (paused) {
    if (key === 'Escape' || lower === 'p' || key === 'Enter') { e.preventDefault(); setPaused(false); }
    return;
  }
  if (key === 'Escape' || lower === 'p') { e.preventDefault(); setPaused(true); return; }
  if (lower === 'm') { e.preventDefault(); toggleMute(); return; }
  if (key === 'ArrowLeft' || lower === 'a') { e.preventDefault(); moveActive(-1); }
  else if (key === 'ArrowRight' || lower === 'd') { e.preventDefault(); moveActive(1); }
  else if (key === 'ArrowUp' || lower === 'x' || lower === 'z') { e.preventDefault(); if (!e.repeat) rotateActive(lower === 'z' ? -1 : 1); }
  else if (key === 'ArrowDown' || lower === 's') { e.preventDefault(); if (!softHeld) { softHeld = true; softAcc = 0; softDrop(true); } }
  else if (key === ' ') { e.preventDefault(); if (!e.repeat) hardDrop(); }
  else if (lower === 'o' || lower === 'e') { e.preventDefault(); triggerOverdrive(); }
});
window.addEventListener('keyup', e => {
  const lower = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.key === 'ArrowDown' || lower === 's') softHeld = false;
});

// ── Main loop & boot ────────────────────────────────────────────
let lastFrame = 0;
function tick(ts) {
  if (!lastFrame) lastFrame = ts;
  let dt = (ts - lastFrame) / 1000;
  lastFrame = ts;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(0.05, dt);
  ambient += dt;
  if (!paused) {
    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - dt);
      updateEffects(dt * 0.35);
    } else {
      simTime += dt;
      updateTimers();
      if (interactable()) updateFalling(dt);
      updateEffects(dt);
    }
  }
  updateShake(dt);
  render();
  requestAnimationFrame(tick);
}

function init() {
  applyPadPref();
  updateHudScore(false);
  updateHudPlayer();
  setBossTheme();
  updateHudBoss();
  updatePerksDock();
  refreshMeterUI();
  updateTopIcons();

  onBtn('startBtn', () => { blurActive(); startNewRun(); });
  onBtn('titleHelpBtn', openHelp);
  onBtn('helpCloseBtn', closeHelp);
  onBtn('helpDoneBtn', closeHelp);
  onBtn('resumeBtn', () => setPaused(false));
  onBtn('pauseHelpBtn', openHelp);
  onBtn('restartBtn', () => { pauseOverlay.classList.add('hidden'); paused = false; startNewRun(); });
  onBtn('quitBtn', goToTitle);
  onBtn('playAgainBtn', () => { blurActive(); startNewRun(); });
  onBtn('endTitleBtn', goToTitle);
  onBtn('soundBtn', toggleMute);
  onBtn('padBtn', togglePad);
  onBtn('pauseBtn', () => { if (paused) setPaused(false); else setPaused(true); });
  overdriveBtn.addEventListener('click', () => { Sound.unlock(); triggerOverdrive(); });
  helpOverlay.addEventListener('click', e => { if (e.target === helpOverlay) closeHelp(); });

  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', () => window.setTimeout(resizeBoard, 280));
  window.addEventListener('load', scheduleResize);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(boardArea); ro.observe(controls);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { spriteCache.clear(); scheduleResize(); render(); }).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && canPause() && !paused) setPaused(true); });

  resizeBoard();
  scheduleResize();
  requestAnimationFrame(tick);
}

if (new URLSearchParams(location.search).has('debug')) {
  window.__PC = {
    snap() {
      return {
        phase, paused, simTime, stage: run.stageIndex, score: run.score, high: run.high,
        hp: player.hp, maxHp: player.maxHp, meter: player.meter,
        bossHp: boss.hp, bossMaxHp: boss.maxHp, turnsLeft: boss.turnsLeft, bossName: boss.name,
        maxChain: run.maxChain, bossesDefeated: run.bossesDefeated, perks: [...run.perks],
        secondWindUsed: run.secondWindUsed,
        active: active ? { x: active.x, y: active.y, rot: active.rot, a: { kind: active.a.kind, color: active.a.color }, b: { kind: active.b.kind, color: active.b.color } } : null,
        grid: grid.map(row => row.map(c => c ? { kind: c.kind, color: c.color, power: !!c.power, pg: c.pg, countdown: c.countdown } : null)),
      };
    },
    fill(rows) {
      grid = emptyGrid();
      for (const x of rows) grid[x.r][x.c] = makeCell(x.kind || 'normal', x.color || 'ruby', x.countdown != null ? { countdown: x.countdown } : null);
      computeFusions(); render();
    },
    resolve(chain) { phase = 'resolving'; active = null; resolveStep(chain || 1, {}); },
    setMeter(v) { player.meter = clamp(v, 0, 100); refreshMeterUI(); },
    setBossHp(v) { boss.hp = clamp(v, 0, boss.maxHp); updateHudBoss(); },
    setHp(v) { player.hp = clamp(v, 0, player.maxHp); updateHudPlayer(); },
    forceOverdrive() {
      if (phase !== 'falling') phase = 'falling';
      if (!active) spawnPair();
      return triggerOverdrive();
    },
    advance(sec) {
      let left = Math.max(0, Number(sec) || 0);
      let guard = 0;
      while (left > 0.0001 && guard++ < 2000) {
        const dt = Math.min(0.05, left); left -= dt;
        ambient += dt;
        if (hitstop > 0) { hitstop = Math.max(0, hitstop - dt); updateEffects(dt * 0.35); }
        else {
          simTime += dt; updateTimers();
          if (interactable()) updateFalling(dt);
          updateEffects(dt);
        }
        updateShake(dt);
      }
      render();
      return { phase, simTime, active: !!active, bossHp: boss.hp, hp: player.hp };
    },
    choosePerk, completeStage, spawnBossCounters, startNewRun, goToTitle,
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
