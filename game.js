/* ============================================================
   NEON PARRY: OVERDRIVE — game engine
   No guns. Just reflexes.
   ============================================================ */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const REDUCED_MOTION = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmt = (n) => Math.round(n).toString().padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtTime = (s) => `${pad2(Math.floor(s / 60))}:${pad2(Math.floor(s % 60))}`;
  const angleLerp = (a, b, t) => {
    let d = (b - a + Math.PI) % TAU;
    if (d < 0) d += TAU;
    d -= Math.PI;
    return a + d * t;
  };
  const angleDiff = (a, b) => {
    let d = (b - a + Math.PI) % TAU;
    if (d < 0) d += TAU;
    return d - Math.PI;
  };
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
  }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // ---------- DOM ----------
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const el = {
    titleScreen: $('titleScreen'), upgradeScreen: $('upgradeScreen'), pauseScreen: $('pauseScreen'),
    gameoverScreen: $('gameoverScreen'), hud: $('hud'), hint: $('arenaHint'), waveBanner: $('waveBanner'),
    startBtn: $('startBtn'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), quitBtn: $('quitBtn'),
    againBtn: $('againBtn'), menuBtn: $('menuBtn'), pauseBtn: $('pauseBtn'), soundBtn: $('soundBtn'),
    scoreValue: $('scoreValue'), bestValue: $('bestValue'), waveValue: $('waveValue'),
    upgradeFill: $('upgradeFill'), upgradeSecs: $('upgradeSecs'), comboBox: $('comboBox'),
    comboValue: $('comboValue'), comboFill: $('comboFill'), odBox: $('odBox'), odState: $('odState'),
    odBar: $('odBar'), shieldPips: $('shieldPips'), titleHigh: $('titleHigh'),
    upgradeSub: $('upgradeSub'), upgradeCards: $('upgradeCards'),
    finalScore: $('finalScore'), newBestBadge: $('newBestBadge'), goBest: $('goBest'), goWave: $('goWave'),
    goCombo: $('goCombo'), goParries: $('goParries'), goTime: $('goTime'), goLoadout: $('goLoadout'),
    slowmoFx: $('slowmoFx')
  };
  const odSegs = Array.from(el.odBar.children);

  // ---------- Config ----------
  const CFG = {
    upgradeEvery: 25,
    dashCd: 0.8,
    dashTime: 0.14,
    dashInvuln: 0.27,
    deflectRadius: 24,
    comboTime: 5.0,
    slowmoBase: 0.65,
    slowmoWorld: 0.3,
    slowmoEnter: 0.3,
    entryTime: 0.55,
    warnTime: 0.42,
    novaBaseNeed: 12,
    baseShields: 1,
    maxShields: 3,
    maxHostileBullets: 95,
    comboHealEvery: 15,
    storageKey: 'neon-parry-overdrive.v1.highscore',
    soundKey: 'neon-parry-overdrive.v1.sound'
  };

  const COLORS = {
    tri: { main: '#ff315f', light: '#ff9bb8', dark: '#3a0a1e', bullet: '#ff3d6e' },
    hex: { main: '#b458ff', light: '#e3b8ff', dark: '#24103f', bullet: '#c15cff' },
    sniper: { main: '#ff9f2e', light: '#ffe0a8', dark: '#3c2208', bullet: '#ffab3d' },
    gold: '#ffd84a', goldLight: '#fff2b0', cyan: '#5ef2ff', white: '#ffffff', magenta: '#ff4fd8', green: '#7dffb2', red: '#ff4d6d'
  };

  function loadHigh() {
    try { return Math.max(0, parseInt(localStorage.getItem(CFG.storageKey) || '0', 10) || 0); } catch (e) { return 0; }
  }
  function saveHigh() {
    try { localStorage.setItem(CFG.storageKey, String(Math.round(state.highScore))); } catch (e) { /* ignore */ }
  }
  function loadSoundPref() {
    try { return localStorage.getItem(CFG.soundKey) !== 'off'; } catch (e) { return true; }
  }

  // ---------- State ----------
  const state = {
    mode: 'title',
    W: 390, H: 844, dpr: 1,
    time: 0, playTime: 0,
    score: 0, shownScore: 0, highScore: loadHigh(), highAtStart: 0, isNewBest: false,
    combo: 0, comboTimer: 0, maxCombo: 0, totalParries: 0,
    overdrive: 0, novaPending: false,
    shields: CFG.baseShields, maxShields: CFG.baseShields, shieldPipDirty: true, comboPulse: 0,
    upgrades: { splitter: 0, emp: 0, chrono: 0, vampiric: 0, nova: 0 },
    wave: 1, waveElapsed: 0, wavePlan: [], spawnIdx: 0, clearHold: 0,
    upgradeTimer: 0, upgradeCtx: null, upgradeChoices: [], upgradeLocked: false,
    slowmo: 0, hitstop: 0, shake: 0, flash: 0, flashColor: '#ffffff', parryFlash: 0, damageFlash: 0, novaFlash: 0,
    enemies: [], bullets: [], shards: [], particles: [], floaters: [], shockwaves: [], warnings: [], ghosts: [], motes: [],
    player: null,
    pointer: null,
    keys: new Set(),
    lastDir: { x: 0, y: -1 },
    idSeq: 1,
    lastHud: { score: -1, best: -1, wave: -1, secs: -1, combo: -1, comboState: '', od: -1, odState: '', odMode: '' },
    bg: { scroll: 0, stars: [], buildings: [] },
    bannerTimer: 0,
    hintHideAt: 0,
    gameoverShownAt: 0
  };

  function newPlayer() {
    return {
      x: state.W * 0.5, y: state.H * 0.72,
      tx: state.W * 0.5, ty: state.H * 0.72,
      px: state.W * 0.5, py: state.H * 0.72,
      vx: 0, vy: 0, tilt: 0,
      dashCd: 0, dashing: 0, dashInvuln: 0, invuln: 0, dashDir: { x: 0, y: -1 },
      dashReadyFlash: 0, trailTimer: 0, empPending: 0, alive: true, touchPhase: 0
    };
  }

  // ---------- Audio ----------
  const Sound = (() => {
    let ac = null, master = null, noiseBuf = null;
    let muted = !loadSoundPref();
    let musicNext = 0, musicStep = 0, lastEnemyShot = 0;
    const BASS = [55, 0, 55, 55, 0, 55, 65.41, 0, 55, 0, 55, 55, 0, 73.42, 65.41, 0, 49, 0, 49, 49, 0, 49, 61.74, 0, 49, 0, 49, 55, 0, 65.41, 61.74, 55, 82.41, 0, 82.41, 82.41, 0, 82.41, 73.42, 0, 65.41, 0, 65.41, 65.41, 0, 61.74, 55, 0];
    const ARP = [220, 0, 261.63, 329.63, 0, 392, 329.63, 0, 293.66, 0, 349.23, 440, 0, 392, 329.63, 0, 261.63, 0, 329.63, 392, 0, 493.88, 440, 0, 329.63, 0, 392, 493.88, 0, 440, 392, 0];

    function init() {
      if (ac) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = muted ? 0 : 0.55;
        master.connect(ac.destination);
        const len = Math.floor(ac.sampleRate * 1.0);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      } catch (e) { ac = null; }
    }
    function unlock() {
      init();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    }
    function setMuted(v) {
      muted = v;
      if (master && ac) master.gain.setTargetAtTime(muted ? 0 : 0.55, ac.currentTime, 0.02);
    }
    function isMuted() { return muted; }
    function tone(f1, f2, dur, type = 'sine', vol = 0.1, delay = 0, attack = 0.006) {
      if (!ac || muted || !ac.currentTime && ac.currentTime !== 0) return;
      if (muted) return;
      const t = ac.currentTime + delay;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f1), t);
      if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.04);
    }
    function noise(dur, vol, f1, f2, delay = 0, type = 'lowpass', q = 0.8) {
      if (!ac || muted || !noiseBuf) return;
      const t = ac.currentTime + delay;
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = ac.createBiquadFilter();
      flt.type = type;
      flt.Q.value = q;
      flt.frequency.setValueAtTime(Math.max(40, f1), t);
      if (f2 && f2 !== f1) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt).connect(g).connect(master);
      src.start(t);
      src.stop(t + dur + 0.05);
    }
    function scheduleStep(step, when) {
      const now = ac.currentTime;
      const d = Math.max(0, when - now);
      const sd = 60 / 124 / 4;
      if (step % 8 === 0) { tone(118, 42, 0.16, 'sine', 0.13, d); noise(0.05, 0.035, 3500, 1400, d, 'lowpass', 0.6); }
      if (step % 4 === 2) noise(0.035, 0.022, 6500, 5000, d, 'highpass', 0.8);
      if (step % 2 === 0) noise(0.02, 0.008, 8000, 7000, d, 'highpass', 0.8);
      const bass = BASS[step % BASS.length];
      if (bass) {
        tone(bass, bass, sd * 3.4, 'triangle', 0.055, d, 0.012);
        tone(bass * 2, bass * 2, sd * 1.6, 'sawtooth', 0.014, d, 0.01);
      }
      const arp = ARP[step % ARP.length];
      if (arp) {
        tone(arp, arp, sd * 1.4, 'triangle', 0.025, d, 0.004);
        tone(arp * 2, arp * 2, sd * 0.8, 'sine', 0.009, d, 0.004);
      }
    }
    function tickMusic() {
      if (!ac || muted) return;
      if (state.mode !== 'playing') { musicNext = 0; return; }
      const now = ac.currentTime;
      const sd = 60 / 124 / 4;
      if (!musicNext || musicNext < now - 0.08) musicNext = now + 0.06;
      let guard = 0;
      while (musicNext < now + 0.12 && guard++ < 8) {
        scheduleStep(musicStep, musicNext);
        musicStep = (musicStep + 1) % 48;
        musicNext += sd;
      }
    }
    const later = (fn, ms) => { if (ac) setTimeout(fn, ms); };

    const api = {
      unlock, setMuted, isMuted, tickMusic,
      click() { tone(520, 760, 0.07, 'triangle', 0.055); },
      start() { [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.075, i * 0.065)); noise(0.25, 0.05, 500, 4000, 0, 'bandpass', 0.9); },
      dash() { noise(0.18, 0.1, 2600, 500, 0, 'bandpass', 1.3); tone(720, 190, 0.16, 'sine', 0.075); },
      deny() { tone(150, 95, 0.09, 'square', 0.04); },
      parry(combo = 1) {
        const base = 620 * Math.pow(1.045, Math.min(18, combo));
        tone(base, base * 1.015, 0.17, 'triangle', 0.105);
        tone(base * 2, base * 2.02, 0.1, 'sine', 0.042);
        tone(115, 50, 0.15, 'sine', 0.16);
        noise(0.075, 0.06, 5500, 2600, 0, 'highpass', 0.9);
      },
      explode() { noise(0.28, 0.14, 1200, 160, 0, 'lowpass', 0.8); tone(135, 40, 0.24, 'sine', 0.12); },
      enemyShot() {
        if (!ac) return;
        if (ac.currentTime - lastEnemyShot < 0.055) return;
        lastEnemyShot = ac.currentTime;
        tone(410, 210, 0.075, 'square', 0.022);
      },
      sniperShot() { tone(1400, 210, 0.16, 'sawtooth', 0.055); noise(0.12, 0.06, 4200, 700, 0, 'bandpass', 1.5); },
      sniperLock() { tone(880, 880, 0.07, 'square', 0.025); },
      hurt() {
        tone(185, 42, 0.4, 'sawtooth', 0.125);
        noise(0.32, 0.15, 1700, 180, 0, 'lowpass', 0.8);
        tone(72, 36, 0.36, 'square', 0.075);
      },
      shieldUp() { [659.25, 987.77, 1318.5].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.07, i * 0.06)); },
      waveClear() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.055, i * 0.055)); },
      nova() {
        tone(64, 27, 0.95, 'sine', 0.27);
        noise(0.9, 0.22, 3600, 110, 0, 'lowpass', 0.9);
        tone(430, 1800, 0.45, 'sawtooth', 0.04);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f * 1.01, 0.32, 'triangle', 0.052, 0.05 + i * 0.055));
      },
      upgradeOpen() { [392, 523.25, 659.25].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.068, i * 0.06)); noise(0.35, 0.035, 800, 5000, 0, 'bandpass', 0.8); },
      upgradePick() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.075, i * 0.062)); [130.81, 196].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.07, i * 0.06)); },
      pulse() { tone(880, 1320, 0.12, 'sine', 0.04); },
      gameover() {
        [440, 349.23, 293.66, 220, 146.83].forEach((f, i) => tone(f, f * 0.97, 0.42, 'sawtooth', 0.055, i * 0.12));
        noise(0.85, 0.15, 1100, 70, 0, 'lowpass', 0.8);
      },
      alive() { return !!ac; }
    };
    return api;
  })();

  // ---------- Glow sprites ----------
  const glowCache = new Map();
  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function getGlow(color) {
    let sp = glowCache.get(color);
    if (sp) return sp;
    const S = 96;
    sp = document.createElement('canvas');
    sp.width = S; sp.height = S;
    const c = sp.getContext('2d');
    const [r, g, b] = hexToRgb(color);
    const grad = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.95)`);
    grad.addColorStop(0.22, `rgba(${r},${g},${b},0.62)`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},0.2)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, S, S);
    glowCache.set(color, sp);
    return sp;
  }
  function drawGlow(color, x, y, radius, alpha = 1) {
    const sp = getGlow(color);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  // ---------- Background scene data ----------
  function initSceneData() {
    state.bg.stars = Array.from({ length: 42 }, () => ({
      x: Math.random(), y: Math.random() * 0.115, r: rand(0.5, 1.5), tw: rand(0, TAU), sp: rand(0.6, 2.2)
    }));
    state.bg.buildings = [];
    let bx = 0;
    while (bx < 1) {
      const w = rand(0.035, 0.09);
      const h = rand(0.22, 0.82);
      state.bg.buildings.push({ x: bx, w, h, lights: Math.floor(rand(1, 5)) });
      bx += w + rand(0.004, 0.018);
    }
    state.motes = Array.from({ length: 20 }, () => ({
      x: Math.random(), y: Math.random(), r: rand(0.8, 2.2), sp: rand(0.012, 0.04),
      ph: rand(0, TAU), color: Math.random() < 0.55 ? COLORS.cyan : '#c58bff'
    }));
  }

  function drawBackground(dt, calm = false) {
    const W = state.W, H = state.H, t = state.time;
    const hy = H * 0.112;
    const cx = W * 0.5;

    // Deep base gradient
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#050714');
    base.addColorStop(0.32, '#08071a');
    base.addColorStop(0.7, '#0a0518');
    base.addColorStop(1, '#130623');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // Ambient top glow
    let rg = ctx.createRadialGradient(cx, hy, 0, cx, hy, W * 0.78);
    rg.addColorStop(0, 'rgba(255,47,146,0.24)');
    rg.addColorStop(0.42, 'rgba(112,52,255,0.12)');
    rg.addColorStop(1, 'rgba(5,7,20,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H * 0.62);

    // Synthwave sun sitting on the horizon
    const sunR = Math.min(W * 0.2, 108);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, hy + 2);
    ctx.clip();
    const sun = ctx.createLinearGradient(0, hy - sunR, 0, hy);
    sun.addColorStop(0, 'rgba(255,230,120,0.72)');
    sun.addColorStop(0.32, 'rgba(255,155,62,0.7)');
    sun.addColorStop(0.66, 'rgba(255,56,142,0.66)');
    sun.addColorStop(1, 'rgba(140,50,255,0.55)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(cx, hy + 2, sunR, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#080617';
    for (let i = 0; i < 6; i++) {
      const y = hy - sunR * 0.62 + i * sunR * 0.145;
      const h = 2.5 + i * 1.35;
      ctx.fillRect(cx - sunR, y, sunR * 2, h);
    }
    ctx.restore();
    // Soften the sun under a dark haze
    rg = ctx.createLinearGradient(0, 0, 0, hy + 20);
    rg.addColorStop(0, 'rgba(5,7,20,0.5)');
    rg.addColorStop(1, 'rgba(5,7,20,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, hy + 20);

    // Stars above horizon
    for (const s of state.bg.stars) {
      const a = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * s.sp + s.tw));
      ctx.fillStyle = `rgba(190,225,255,${a.toFixed(3)})`;
      ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
    }

    // Skyline silhouette
    const skyH = Math.min(H * 0.085, 70);
    for (const b of state.bg.buildings) {
      const x = b.x * W, w = b.w * W + 1, h = b.h * skyH;
      ctx.fillStyle = '#060410';
      ctx.fillRect(x, hy - h, w, h);
      ctx.fillStyle = 'rgba(94,242,255,0.14)';
      ctx.fillRect(x, hy - h, w, 1);
      for (let k = 0; k < b.lights; k++) {
        const lx = x + ((k * 0.37 + b.h) % 0.82 + 0.09) * w;
        const ly = hy - h + ((k * 0.29 + b.x) % 0.78 + 0.12) * h;
        ctx.fillStyle = k % 2 ? 'rgba(255,63,180,0.36)' : 'rgba(255,210,74,0.32)';
        ctx.fillRect(lx, ly, 2, 2);
      }
    }

    // Horizon bloom
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createRadialGradient(cx, hy, 0, cx, hy, W * 0.62);
    hg.addColorStop(0, 'rgba(255,80,180,0.28)');
    hg.addColorStop(0.38, 'rgba(90,80,255,0.11)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, hy - 55, W, 150);
    const line = ctx.createLinearGradient(0, 0, W, 0);
    line.addColorStop(0, 'rgba(69,243,255,0.05)');
    line.addColorStop(0.25, 'rgba(69,243,255,0.75)');
    line.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    line.addColorStop(0.75, 'rgba(255,63,180,0.8)');
    line.addColorStop(1, 'rgba(255,63,180,0.05)');
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(W, hy); ctx.stroke();
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(W, hy); ctx.stroke();
    ctx.restore();

    // Perspective synthwave floor grid
    const floorH = H - hy;
    const scroll = state.bg.scroll % 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const N = 9;
    for (let i = -N; i <= N; i++) {
      const xb = cx + (i / N) * W * 1.48;
      const col = i === 0 ? '210,235,255' : i < 0 ? '69,243,255' : '255,63,180';
      const lg = ctx.createLinearGradient(cx, hy, xb, H);
      lg.addColorStop(0, `rgba(${col},0.02)`);
      lg.addColorStop(0.35, `rgba(${col},0.12)`);
      lg.addColorStop(1, `rgba(${col},${i === 0 ? 0.17 : 0.24})`);
      ctx.strokeStyle = lg;
      ctx.lineWidth = Math.abs(i) === 0 ? 1.2 : 0.85;
      ctx.beginPath();
      ctx.moveTo(cx, hy);
      ctx.lineTo(xb, H);
      ctx.stroke();
    }
    const M = 13;
    for (let k = 0; k <= M; k++) {
      const tt = (k + scroll) / M;
      if (tt <= 0.015) continue;
      const y = hy + floorH * Math.pow(tt, 2.12);
      const a = 0.035 + 0.24 * tt;
      const hlg = ctx.createLinearGradient(0, 0, W, 0);
      hlg.addColorStop(0, `rgba(69,243,255,${(a * 0.65).toFixed(3)})`);
      hlg.addColorStop(0.5, `rgba(150,125,255,${(a * 0.95).toFixed(3)})`);
      hlg.addColorStop(1, `rgba(255,63,180,${a.toFixed(3)})`);
      ctx.strokeStyle = hlg;
      ctx.lineWidth = 0.75 + tt * 0.95;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    // Bottom color wash
    const bottom = ctx.createLinearGradient(0, H * 0.62, 0, H);
    bottom.addColorStop(0, 'rgba(6,4,18,0)');
    bottom.addColorStop(1, 'rgba(40,8,78,0.26)');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, H * 0.62, W, H * 0.38);

    // Side rails
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const railL = ctx.createLinearGradient(0, H * 0.1, 0, H);
    railL.addColorStop(0, 'rgba(69,243,255,0)');
    railL.addColorStop(0.4, 'rgba(69,243,255,0.28)');
    railL.addColorStop(1, 'rgba(69,243,255,0.55)');
    ctx.fillStyle = railL; ctx.fillRect(0, 0, 1.5, H);
    const railR = ctx.createLinearGradient(0, H * 0.1, 0, H);
    railR.addColorStop(0, 'rgba(255,63,180,0)');
    railR.addColorStop(0.4, 'rgba(255,63,180,0.28)');
    railR.addColorStop(1, 'rgba(255,63,180,0.55)');
    ctx.fillStyle = railR; ctx.fillRect(W - 1.5, 0, 1.5, H);
    ctx.restore();
  }

  // ---------- Particle helpers ----------
  function addParticle(p) {
    if (state.particles.length > 640) state.particles.splice(0, 24);
    state.particles.push(p);
  }
  function spawnBurst(x, y, color, count, opts = {}) {
    const {
      speed = [70, 360], size = [1.3, 2.8], life = [0.28, 0.68], spread = TAU,
      angle = 0, gravity = 0, drag = 0.92, shape = 'spark', colors = null, glowEvery = 5, vr = 7
    } = opts;
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const sp = rand(speed[0], speed[1]);
      const lf = rand(life[0], life[1]);
      const c = colors ? colors[i % colors.length] : color;
      addParticle({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: lf, max: lf, size: rand(size[0], size[1]), color: c,
        shape: i % glowEvery === 0 ? 'glow' : shape, drag, gravity,
        rot: rand(0, TAU), vr: rand(-vr, vr)
      });
    }
  }
  function spawnRingParticles(x, y, color, count, radius, speed, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.08, 0.08);
      const sp = rand(speed[0], speed[1]);
      const lf = rand(0.28, 0.55);
      addParticle({
        x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: lf, max: lf, size: rand(1.4, 2.8), color, shape: 'spark',
        drag: 0.9, gravity: 0, rot: 0, vr: 0
      });
    }
  }
  function addFloater(x, y, text, color = '#fff', size = 15, opts = {}) {
    state.floaters.push({
      x, y, text, color, size, life: opts.life || 0.85, max: opts.life || 0.85,
      vy: opts.vy === undefined ? -46 : opts.vy, vx: opts.vx || 0, bold: opts.bold !== false
    });
    if (state.floaters.length > 45) state.floaters.shift();
  }
  function addShockwave(o) {
    state.shockwaves.push(Object.assign({ type: 'parry', x: 0, y: 0, r0: 8, r1: 56, dur: 0.36, t: 0, color: COLORS.gold, color2: COLORS.cyan }, o));
    if (state.shockwaves.length > 40) state.shockwaves.shift();
  }

  // ---------- FX updates & draws ----------
  function updateFx(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) { state.particles.splice(i, 1); continue; }
      const f = Math.pow(p.drag, dt * 60);
      p.vx *= f; p.vy *= f;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (let i = state.floaters.length - 1; i >= 0; i--) {
      const f = state.floaters[i];
      f.life -= dt;
      if (f.life <= 0) { state.floaters.splice(i, 1); continue; }
      f.y += f.vy * dt; f.x += f.vx * dt; f.vy *= Math.pow(0.93, dt * 60);
    }
    for (let i = state.ghosts.length - 1; i >= 0; i--) {
      state.ghosts[i].life -= dt;
      if (state.ghosts[i].life <= 0) state.ghosts.splice(i, 1);
    }
    for (let i = state.warnings.length - 1; i >= 0; i--) {
      state.warnings[i].age += dt;
      if (state.warnings[i].age >= state.warnings[i].dur) state.warnings.splice(i, 1);
    }
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const w = state.shockwaves[i];
      w.t += dt / w.dur;
      if (w.t >= 1) state.shockwaves.splice(i, 1);
    }
  }

  function updateMotes(dt) {
    for (const m of state.motes) {
      m.y -= m.sp * dt;
      m.x += Math.sin(state.time * 0.35 + m.ph) * 0.0009;
      if (m.y < -0.03) { m.y = 1.03; m.x = Math.random(); }
    }
  }

  function drawMotes() {
    const W = state.W, H = state.H, t = state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of state.motes) {
      const x = m.x * W + Math.sin(t * 0.3 + m.ph) * 12;
      const y = m.y * H;
      const a = 0.18 + 0.48 * (0.5 + 0.5 * Math.sin(t * 1.1 + m.ph));
      drawGlow(m.color, x, y, m.r * 5.5, a * 0.55);
      ctx.globalAlpha = a;
      ctx.fillStyle = m.color;
      ctx.fillRect(x - m.r * 0.5, y - m.r * 0.5, m.r, m.r);
    }
    ctx.restore();
  }

  function drawParticles() {
    const arr = state.particles;
    if (!arr.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const k = clamp(p.life / p.max, 0, 1);
      if (p.shape === 'glow') {
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(p.color, p.x, p.y, p.size * 8 * (0.55 + k * 0.5), k * 0.62);
        continue;
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = k;
      if (p.shape === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * (0.45 + k * 0.75);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.shape === 'dot') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.35 + k * 0.65), 0, TAU);
        ctx.fill();
      } else if (p.shape === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        const s = p.size * (0.5 + k);
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      } else if (p.shape === 'tri') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        const s = p.size * (0.7 + k * 0.9);
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.2); ctx.lineTo(s, s * 0.8); ctx.lineTo(-s, s * 0.8); ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawFloaters() {
    if (!state.floaters.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of state.floaters) {
      const k = clamp(f.life / f.max, 0, 1);
      const age = 1 - k;
      const alpha = k < 0.22 ? k / 0.22 : age < 0.1 ? age / 0.1 : 1;
      const scale = 0.75 + 0.25 * easeOutCubic(clamp(age * 5, 0, 1)) + (1 - k) * 0.06;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${f.size}px Orbitron, sans-serif`;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(4,5,16,0.88)';
      ctx.lineWidth = Math.max(3, f.size * 0.24);
      ctx.strokeText(f.text, 0, 0);
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawShockwaves() {
    if (!state.shockwaves.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const w of state.shockwaves) {
      const t = clamp(w.t, 0, 1);
      const fade = Math.pow(1 - t, 0.85);
      const e = easeOutCubic(t);
      const r = lerp(w.r0, w.r1, e);
      if (w.type === 'emp') {
        drawGlow(w.color2, w.x, w.y, r * 0.95, 0.16 * fade);
        ctx.globalAlpha = fade * 0.95;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 1.5 + 4.5 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = w.color2;
        ctx.lineWidth = 1.2 + 2.4 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r * 0.75, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = w.color2;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 9]);
        ctx.lineDashOffset = -state.time * 90;
        ctx.beginPath(); ctx.arc(w.x, w.y, r * 0.52, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        // electric spokes
        ctx.globalAlpha = fade * 0.8;
        ctx.strokeStyle = '#f4d6ff';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU + w.x * 0.01;
          const r1 = r * 0.82, r2 = r * (1.03 + (i % 3) * 0.03);
          ctx.beginPath();
          ctx.moveTo(w.x + Math.cos(a) * r1, w.y + Math.sin(a) * r1);
          ctx.lineTo(w.x + Math.cos(a + 0.05) * r2, w.y + Math.sin(a + 0.05) * r2);
          ctx.stroke();
        }
      } else if (w.type === 'nova') {
        drawGlow('#ffd24a', w.x, w.y, r * 0.9, 0.28 * fade);
        drawGlow('#ff4fd8', w.x, w.y, r * 0.62, 0.2 * fade);
        const rings = [[1, '#fff5c8', 10], [0.86, '#ffd24a', 6], [0.7, '#ff6ad5', 4], [0.52, '#5ef2ff', 2.5]];
        for (const [rs, col, lw] of rings) {
          ctx.globalAlpha = fade * 0.85;
          ctx.strokeStyle = col;
          ctx.lineWidth = lw * (0.35 + fade);
          ctx.beginPath(); ctx.arc(w.x, w.y, Math.max(1, r * rs), 0, TAU); ctx.stroke();
        }
        // radial rays
        ctx.globalAlpha = fade * 0.7;
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * TAU + t * 0.5;
          const r1 = r * (0.88 + (i % 4) * 0.035);
          const r2 = r * (0.99 + (i % 3) * 0.04);
          ctx.strokeStyle = i % 2 ? '#ffd24a' : '#ff8be3';
          ctx.beginPath();
          ctx.moveTo(w.x + Math.cos(a) * r1, w.y + Math.sin(a) * r1);
          ctx.lineTo(w.x + Math.cos(a) * r2, w.y + Math.sin(a) * r2);
          ctx.stroke();
        }
      } else if (w.type === 'parry') {
        ctx.globalAlpha = fade * 0.95;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 1 + 2.4 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade * 0.6;
        ctx.strokeStyle = w.color2;
        ctx.lineWidth = 1.4 * fade + 0.5;
        ctx.beginPath(); ctx.arc(w.x, w.y, r * 0.62, 0, TAU); ctx.stroke();
      } else if (w.type === 'shieldGain') {
        drawGlow(w.color, w.x, w.y, r * 0.8, 0.16 * fade);
        ctx.globalAlpha = fade;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 1.5 + 2.5 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 7]);
        ctx.beginPath(); ctx.arc(w.x, w.y, r * 0.78, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      } else if (w.type === 'shieldBreak') {
        ctx.globalAlpha = fade;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 2 + 5 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = w.color2;
        ctx.lineWidth = 1 + 2.5 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r * 0.82, 0, TAU); ctx.stroke();
      } else {
        ctx.globalAlpha = fade * 0.7;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 2 * fade;
        ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawWarnings() {
    if (!state.warnings.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const w of state.warnings) {
      const C = COLORS[w.type];
      const k = clamp(w.age / w.dur, 0, 1);
      const a = Math.sin(k * Math.PI) * 0.85 + 0.15 * k;
      const r = 40 - 14 * easeOutQuad(k);
      drawGlow(C.main, w.x, w.y, 44, 0.2 * a);
      ctx.globalAlpha = a;
      ctx.strokeStyle = C.main;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = state.time * 30;
      ctx.beginPath(); ctx.arc(w.x, w.y, r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        const ang = i * Math.PI / 2 + state.time * 1.5;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        ctx.beginPath();
        ctx.moveTo(w.x + ca * (r - 6), w.y + sa * (r - 6));
        ctx.lineTo(w.x + ca * (r + 6), w.y + sa * (r + 6));
        ctx.stroke();
      }
      ctx.globalAlpha = a * 0.35;
      ctx.strokeStyle = C.light;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w.x, w.y - 16);
      ctx.lineTo(w.x, w.y - r - 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSniperAim(e) {
    if (!e.alive || e.type !== 'sniper' || !e.telegraphing) return;
    const p = clamp(1 - e.telegraphT / e.telegraphMax, 0, 1);
    const a = e.aimAngle;
    const sx = e.x + Math.cos(a) * (e.r + 8), sy = e.y + Math.sin(a) * (e.r + 8);
    const len = Math.hypot(state.W, state.H) * 1.15;
    const ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    ctx.setLineDash([11, 12]);
    ctx.lineDashOffset = -state.time * 180;
    ctx.strokeStyle = `rgba(255,140,36,${(0.12 + 0.24 * p * p).toFixed(3)})`;
    ctx.lineWidth = 6 + 6 * p;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = `rgba(255,205,120,${(0.45 + 0.5 * p * p).toFixed(3)})`;
    ctx.lineWidth = 1.1 + 1.5 * p;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    drawGlow('#ff9f2e', sx, sy, 26 + 14 * p, 0.5 + 0.4 * p);
    // target reticle where the beam crosses the player's row
    if (Math.sin(a) > 0.08) {
      const d = clamp((state.player.y - sy) / Math.sin(a), 30, len);
      const rx = sx + Math.cos(a) * d, ry = sy + Math.sin(a) * d;
      const rs = 13 - 4 * p;
      ctx.globalAlpha = 0.35 + 0.6 * p;
      ctx.strokeStyle = p > 0.86 ? '#fff2cf' : '#ffab3d';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const ang = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(rx, ry, rs, ang - 0.5, ang + 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath(); ctx.arc(rx, ry, 1.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,159,46,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(rx, ry, rs + 7 + (1 - p) * 8, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGhosts() {
    if (!state.ghosts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of state.ghosts) {
      const k = clamp(g.life / g.max, 0, 1);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.tilt);
      const s = 0.9 + (1 - k) * 0.15;
      ctx.globalAlpha = k * 0.7;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -27 * s); ctx.lineTo(18 * s, 0); ctx.lineTo(0, 25 * s); ctx.lineTo(-18 * s, 0); ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(94,242,255,0.12)';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPlayer() {
    const p = state.player;
    if (!p || !p.alive) return;
    const t = state.time;
    let alpha = 1;
    if (p.invuln > 0 && p.dashInvuln <= 0) alpha = 0.6 + 0.4 * Math.sin(t * 38);
    ctx.save();
    ctx.translate(p.x, p.y);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(COLORS.cyan, 0, 0, 66 + Math.sin(t * 4.2) * 4, 0.36 + (p.dashing > 0 ? 0.32 : 0));
    if (p.dashing > 0) drawGlow('#ffffff', 0, 0, 46, 0.46);
    if (p.dashReadyFlash > 0) {
      ctx.globalAlpha = p.dashReadyFlash / 0.3;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 30 + (1 - p.dashReadyFlash / 0.3) * 14, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Dash cooldown / readiness ring
    ctx.save();
    if (p.dashCd > 0) {
      const frac = 1 - p.dashCd / CFG.dashCd;
      ctx.strokeStyle = 'rgba(94,242,255,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(94,242,255,0.85)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 31, -Math.PI / 2, -Math.PI / 2 + frac * TAU); ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(94,242,255,${0.16 + (p.dashReadyFlash > 0 ? 0.45 : 0)})`;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 7]);
      ctx.lineDashOffset = -t * 12;
      ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Shield aura while recovering
    if (p.invuln > 0.25 && p.dashing <= 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(94,242,255,${0.25 + 0.2 * Math.sin(t * 15)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU); ctx.stroke();
      ctx.setLineDash([10, 12]);
      ctx.lineDashOffset = t * 35;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.rotate(p.tilt + (p.dashing > 0 ? clamp(p.dashDir.x * 0.36, -0.36, 0.36) : 0));
    const stretch = p.dashing > 0 ? 1.18 : 1;
    ctx.scale(p.dashing > 0 ? 0.9 : 1, stretch);

    // Engine flame
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fl = 12 + Math.sin(t * 40) * 3 + (p.dashing > 0 ? 22 : 0);
    const fg = ctx.createLinearGradient(0, 16, 0, 28 + fl);
    fg.addColorStop(0, 'rgba(255,255,255,0.95)');
    fg.addColorStop(0.35, 'rgba(94,242,255,0.85)');
    fg.addColorStop(1, 'rgba(255,63,180,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-7, 18); ctx.lineTo(0, 28 + fl); ctx.lineTo(7, 18); ctx.closePath(); ctx.fill();
    drawGlow(COLORS.cyan, 0, 26 + fl * 0.35, 22, 0.7);
    ctx.restore();

    // Diamond hull
    ctx.globalAlpha = alpha;
    const hull = (s) => {
      ctx.beginPath();
      ctx.moveTo(0, -27 * s); ctx.lineTo(18 * s, 0); ctx.lineTo(0, 25 * s); ctx.lineTo(-18 * s, 0); ctx.closePath();
    };
    ctx.lineJoin = 'round';
    hull(1);
    ctx.fillStyle = 'rgba(5,25,48,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94,242,255,0.2)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 2.3;
    ctx.stroke();
    hull(0.6);
    ctx.fillStyle = 'rgba(94,242,255,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(205,253,255,0.9)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(94,242,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-18, 0); ctx.lineTo(-8, 9); ctx.moveTo(18, 0); ctx.lineTo(8, 9);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(4.5, 0); ctx.lineTo(0, 7); ctx.lineTo(-4.5, 0); ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawShard(s) {
    if (!s.alive) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < s.trail.length; i++) {
      const pt = s.trail[i];
      const k = 1 - i / s.trail.length;
      ctx.globalAlpha = k * 0.5;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1 + k * 2.2;
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - s.vx * 0.012, pt.y - s.vy * 0.012); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawGlow(s.color, s.x, s.y, 22, 0.75);
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#fff7cf';
    ctx.beginPath();
    ctx.moveTo(9, 0); ctx.lineTo(0, 4.6); ctx.lineTo(-8, 0); ctx.lineTo(0, -4.6); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBullet(b) {
    const spd = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / spd, uy = b.vy / spd;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    if (b.kind === 'laser') {
      const hx = b.x + ux * 8, hy = b.y + uy * 8;
      const tx = b.x - ux * 46, ty = b.y - uy * 46;
      ctx.strokeStyle = 'rgba(255,196,60,0.16)';
      ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,90,0.55)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = '#fff8d6';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      drawGlow('#ffd84a', b.x, b.y, 32, 0.9);
      drawGlow('#ffffff', b.x, b.y, 12, 0.9);
    } else if (b.kind === 'lance') {
      const hx = b.x + ux * 10, hy = b.y + uy * 10;
      const tx = b.x - ux * 40, ty = b.y - uy * 40;
      ctx.strokeStyle = 'rgba(255,140,36,0.18)';
      ctx.lineWidth = 17;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,170,60,0.7)';
      ctx.lineWidth = 5.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = '#fff2d4';
      ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.moveTo(b.x - ux * 22, b.y - uy * 22); ctx.lineTo(hx, hy); ctx.stroke();
      drawGlow(b.color, b.x, b.y, 26, 0.85);
    } else {
      // glowing trail ghosts
      const tl = b.trail;
      for (let i = tl.length - 1; i >= 0; i -= 1) {
        const k = 1 - i / tl.length;
        drawGlow(b.color, tl[i].x, tl[i].y, b.r * (1.6 + k * 2.0), 0.18 * k + 0.05);
      }
      drawGlow(b.color, b.x, b.y, b.r * 4.6, 0.82);
      ctx.translate(b.x, b.y);
      if (b.kind === 'hex') {
        ctx.save();
        ctx.rotate(b.age * 3.2 + b.wobble);
        ctx.strokeStyle = b.light || '#f1dcff';
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          const px = Math.cos(a) * b.r * 1.45, py = Math.sin(a) * b.r * 1.45;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = b.light || '#ffd0dc';
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(0, 0, b.r * 1.55 + Math.sin(b.age * 7 + b.wobble) * 0.8, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff8f2';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.46, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemy(e) {
    const C = COLORS[e.type];
    const t = state.time;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(C.main, 0, 0, e.r * 3.2, 0.38 + 0.08 * Math.sin(t * 3 + e.phase));
    ctx.restore();

    ctx.globalAlpha = e.alpha;
    ctx.lineJoin = 'round';
    if (e.type === 'tri') {
      ctx.rotate(Math.sin(e.age * 2.1 + e.phase) * 0.12);
      const r = e.r;
      const shape = (s) => {
        ctx.beginPath();
        ctx.moveTo(0, r * 1.24 * s);
        ctx.lineTo(-r * 1.06 * s, -r * 0.86 * s);
        ctx.lineTo(r * 1.06 * s, -r * 0.86 * s);
        ctx.closePath();
      };
      shape(1);
      ctx.fillStyle = C.dark;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,49,95,0.22)';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = C.main;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      shape(0.56);
      ctx.strokeStyle = C.light;
      ctx.globalAlpha = e.alpha * 0.8;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.globalAlpha = e.alpha;
      // corner ticks
      ctx.strokeStyle = C.light;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.46); ctx.lineTo(0, r * 0.44); ctx.lineTo(r * 0.36, -r * 0.46);
      ctx.stroke();
      ctx.fillStyle = C.light;
      ctx.beginPath(); ctx.arc(0, r * 0.22, 2.8, 0, TAU); ctx.fill();
    } else if (e.type === 'hex') {
      ctx.rotate(e.age * 0.35 + e.phase + Math.sin(e.age * 1.2) * 0.18);
      const r = e.r;
      const hex = (s, rot = 0) => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = rot + i * TAU / 6;
          const px = Math.cos(a) * r * s, py = Math.sin(a) * r * s;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
      hex(1.12, Math.PI / 6);
      ctx.fillStyle = C.dark;
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,88,255,0.24)';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = C.main;
      ctx.lineWidth = 2.3;
      ctx.stroke();
      hex(0.67, Math.PI / 6 + Math.PI / 6);
      ctx.fillStyle = 'rgba(180,88,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = C.light;
      ctx.lineWidth = 1.25;
      ctx.globalAlpha = e.alpha * 0.85;
      ctx.stroke();
      ctx.globalAlpha = e.alpha;
      ctx.strokeStyle = C.light;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, TAU); ctx.stroke();
      ctx.fillStyle = C.light;
      ctx.beginPath(); ctx.arc(0, 0, 2.9, 0, TAU); ctx.fill();
    } else {
      // Sniper turret: rotating barrel + armored octagon core
      const r = e.r;
      const charge = e.telegraphing ? clamp(1 - e.telegraphT / e.telegraphMax, 0, 1) : 0;
      ctx.save();
      ctx.rotate(e.aimAngle - Math.PI / 2);
      ctx.fillStyle = 'rgba(255,159,46,0.3)';
      ctx.strokeStyle = C.main;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-4.2, -3, 8.4, r + 17, 2.5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = charge > 0.85 ? '#fff5dc' : C.light;
      ctx.globalAlpha = e.alpha * (0.55 + charge * 0.45);
      ctx.fillRect(-1.1, 2, 2.2, r + 9);
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = C.main;
      ctx.beginPath(); ctx.arc(0, r + 12, 2.7 + charge * 1.8, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(e.age * 0.25 + e.phase);
      const oct = (s) => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8 + Math.PI / 8;
          const px = Math.cos(a) * r * s, py = Math.sin(a) * r * s;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
      oct(1.08);
      ctx.fillStyle = C.dark;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,159,46,0.24)';
      ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = C.main;
      ctx.lineWidth = 2.3; ctx.stroke();
      oct(0.58);
      ctx.fillStyle = 'rgba(255,159,46,0.2)';
      ctx.fill();
      ctx.strokeStyle = C.light;
      ctx.globalAlpha = e.alpha * 0.85;
      ctx.lineWidth = 1.2; ctx.stroke();
      ctx.globalAlpha = e.alpha;
      ctx.restore();
      // crosshair marks
      ctx.strokeStyle = C.light;
      ctx.globalAlpha = e.alpha * (0.55 + 0.4 * Math.sin(t * 6 + e.phase));
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.42, 0, TAU); ctx.stroke();
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = charge > 0.85 ? '#ffffff' : C.light;
      ctx.beginPath(); ctx.arc(0, 0, 3.2 + charge * 1.5, 0, TAU); ctx.fill();
      if (charge > 0) {
        ctx.strokeStyle = C.light;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.42, -Math.PI / 2, -Math.PI / 2 + charge * TAU); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function render() {
    const W = state.W, H = state.H;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    let sx = 0, sy = 0;
    if (state.shake > 0.05 && state.mode !== 'paused' && state.mode !== 'upgrade' && !REDUCED_MOTION.matches) {
      const amp = state.shake;
      sx = (Math.random() * 2 - 1) * amp + Math.sin(state.time * 91) * amp * 0.3;
      sy = (Math.random() * 2 - 1) * amp + Math.cos(state.time * 77) * amp * 0.3;
    }
    ctx.save();
    ctx.translate(sx, sy);

    drawBackground(1 / 60, state.mode === 'title');
    drawMotes();

    if (state.mode !== 'title') {
      drawWarnings();
      // sniper telegraph lines underneath the actors
      for (const e of state.enemies) drawSniperAim(e);
      drawShockwaves();
      for (const s of state.shards) if (s.alive) drawShard(s);
      for (const b of state.bullets) drawBullet(b);
      for (const e of state.enemies) drawEnemy(e);
      drawGhosts();
      if (state.player && state.player.alive) drawPlayer();
      drawParticles();
      drawFloaters();
    } else {
      drawParticles();
    }
    ctx.restore();

    // Screen-space overlays (no shake)
    if (state.flash > 0.005) {
      const [r, g, b] = state.mode === 'playing' || state.mode === 'gameover' ? hexToRgb(state.flashColor) : [255, 255, 255];
      ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(0.9, state.flash).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (state.damageFlash > 0.01 && state.mode === 'playing') {
      ctx.save();
      const rg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
      rg.addColorStop(0, 'rgba(255,40,95,0)');
      rg.addColorStop(1, `rgba(255,40,95,${(state.damageFlash * 0.55).toFixed(3)})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // Vignette
    const vg = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.34, W / 2, H * 0.5, Math.max(W, H) * 0.74);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.46)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    if (state.mode === 'title') drawTitleDecor();
  }

  function drawTitleDecor() {
    // Faint decorative orbit rings behind the title lockup
    const W = state.W, H = state.H, t = state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(W / 2, H * 0.39);
    for (let i = 0; i < 3; i++) {
      const r = Math.min(W * 0.34, 160) + i * 24 + Math.sin(t * 0.8 + i) * 3;
      ctx.strokeStyle = i % 2 ? 'rgba(255,63,180,0.1)' : 'rgba(69,243,255,0.1)';
      ctx.lineWidth = 1;
      ctx.setLineDash(i === 1 ? [3, 10] : []);
      ctx.beginPath(); ctx.arc(0, 0, r, t * (i % 2 ? -0.06 : 0.05) + i, t * (i % 2 ? -0.06 : 0.05) + i + Math.PI * 1.35); ctx.stroke();
    }
    ctx.setLineDash([]);
    // tiny floating glyph diamonds
    for (let i = 0; i < 6; i++) {
      const a = t * 0.12 + i * TAU / 6;
      const rr = Math.min(W * 0.37, 172);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.72;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + t * 0.4);
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 2 + i);
      ctx.strokeStyle = i % 2 ? COLORS.magenta : COLORS.cyan;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- Upgrade definitions ----------
  const UPGRADES = {
    splitter: {
      name: 'SPLITTER', accent: '#5ef2ff', rgb: '94,242,255', max: 4,
      icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M32 56V36"/><path d="M32 36 13 15M32 36V9M32 36l19-21"/><circle cx="13" cy="13" r="3.2" fill="currentColor"/><circle cx="32" cy="8" r="3.2" fill="currentColor"/><circle cx="51" cy="13" r="3.2" fill="currentColor"/><path d="m32 28 8 8-8 8-8-8z" fill="currentColor" fill-opacity=".22"/></svg>',
      desc(level) {
        const n = 2 * level + 1;
        return `Deflected bullets split into <b>${n} homing shards</b> that burst outward and hunt down targets.`;
      },
      tag(level) { return level === 1 ? '3 SHARDS' : `${2 * level + 1} SHARDS`; }
    },
    emp: {
      name: 'EMP DASH', accent: '#ff65e0', rgb: '255,101,224', max: 4,
      icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="32" cy="32" r="24" stroke-dasharray="6 6"/><circle cx="32" cy="32" r="15"/><path d="M35 13 23 34h9l-3 17 13-22h-9z" fill="currentColor" stroke="none"/></svg>',
      desc(level) {
        const r = 70 + 30 * level;
        return `Dashing leaves an EMP shockwave with a <b>${r}px radius</b> that vaporizes incoming bullets.`;
      },
      tag(level) { return `${70 + 30 * level}px EMP`; }
    },
    chrono: {
      name: 'CHRONO REFLEX', accent: '#7dffb2', rgb: '125,255,178', max: 3,
      icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="36" cy="35" r="17"/><path d="M36 24v11l8 5"/><path d="M8 25h10M5 33h11M8 41h8"/><path d="M30 12h12M36 12v6"/></svg>',
      desc(level) {
        const bonus = 0.325 * level;
        return `Chrono slow-motion window is <b>50% longer</b> (+${bonus.toFixed(2)}s). Stacks for longer bullet-time.`;
      },
      tag(level) { return `+${(0.325 * level).toFixed(2)}s SLOW-MO`; }
    },
    vampiric: {
      name: 'VAMPIRIC SHIELD', accent: '#ff5a78', rgb: '255,90,120', max: 1,
      icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M32 7 52 15v16c0 12-8 20-20 26C20 51 12 43 12 31V15z"/><path d="M32 25v16M24 33h16"/></svg>',
      desc() { return 'Every <b>×15 combo</b> restores <b>1 shield</b> (max 3 shields). Unlocks 3 shield slots and grants +1 shield now.'; },
      tag() { return 'UNLOCK 3 SHIELDS' }
    },
    nova: {
      name: 'OVERDRIVE NOVA', accent: '#ffc23d', rgb: '255,194,61', max: 4,
      icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="32" cy="32" r="7" fill="currentColor"/><path d="M32 7v10M32 47v10M7 32h10M47 32h10M14 14l7 7M43 43l7 7M50 14l-7 7M21 43l-7 7"/><circle cx="32" cy="32" r="19" stroke-dasharray="4 6"/></svg>',
      desc(level) {
        if (level === 1) return 'Filling the Overdrive meter triggers a <b>screen-clearing nova</b> that wipes bullets and enemies.';
        const charge = Math.round(15 * (level - 1));
        const score = Math.round(50 * (level - 1));
        return `Nova +${charge}% charge rate and +${score}% nova score. Wipes every bullet and enemy on screen.`;
      },
      tag(level) { return level === 1 ? 'NOVA UNLOCKED' : `LV ${level} OVERCHARGE`; }
    }
  };
  const UPGRADE_KEYS = Object.keys(UPGRADES);
  const empRadius = () => 70 + 30 * state.upgrades.emp;
  const slowmoDuration = () => CFG.slowmoBase * (1 + 0.5 * state.upgrades.chrono);
  const splitterCount = () => (state.upgrades.splitter > 0 ? 2 * state.upgrades.splitter + 1 : 0);
  const novaRate = () => (state.upgrades.nova > 0 ? 1 + 0.15 * (state.upgrades.nova - 1) : 1);
  const novaScoreMult = () => (state.upgrades.nova > 0 ? 1 + 0.5 * (state.upgrades.nova - 1) : 1);

  // ---------- Wave building ----------
  function targetFor(type, xf) {
    const W = state.W, H = state.H;
    const margin = clamp(W * 0.115, 40, 58);
    const x = margin + clamp(xf, 0, 1) * (W - margin * 2);
    const hudFloor = clamp(H * 0.16, 128, 150);
    let y;
    if (type === 'tri') y = clamp(H * rand(0.255, 0.4), hudFloor + 36, H * 0.44);
    else if (type === 'hex') y = clamp(H * rand(0.205, 0.31), hudFloor + 18, H * 0.36);
    else y = clamp(H * rand(0.185, 0.25), hudFloor + 14, H * 0.3);
    return { x, y };
  }

  function buildWavePlan(n) {
    const count = Math.min(4 + n, 11);
    const gap = Math.max(1.25, 2.15 - n * 0.07);
    const plan = [];
    let t = n === 1 ? 0.16 : 0.34;
    for (let i = 0; i < count; i++) {
      let type = 'tri';
      if (n === 2) type = i % 3 === 2 ? 'hex' : 'tri';
      else if (n >= 3) {
        const r = (i * 0.6180339887 + n * 0.381966) % 1;
        type = r < 0.38 ? 'tri' : r < 0.69 ? 'hex' : 'sniper';
        if (n === 3 && i === 0) type = 'tri';
        if (n === 3 && i === 1) type = 'hex';
        if (n === 3 && i === count - 1 && !plan.some((p) => p.type === 'sniper')) type = 'sniper';
      }
      let xf = i % 2 === 0
        ? 0.16 + ((i * 0.37 + n * 0.13) % 0.3)
        : 0.56 + ((i * 0.29 + n * 0.17) % 0.28);
      xf += rand(-0.05, 0.05);
      if (i > 0 && Math.abs(xf - plan[i - 1].xf) < 0.16) xf += xf < 0.5 ? 0.2 : -0.2;
      xf = clamp(xf, 0.04, 0.96);
      plan.push({ t, type, xf, spawned: false, warned: false, target: null });
      if (i === 0) t += Math.max(0.62, gap * (n === 1 ? 0.48 : 0.58));
      else t += gap * rand(0.88, 1.12);
    }
    return plan;
  }

  function waveSubtitle(n) {
    if (n === 1) return 'STINGERS // READ THE PATTERN';
    if (n === 2) return 'HEX WEAVERS // THREAD THE FAN';
    if (n === 3) return 'SNIPER ONLINE // WATCH THE LINE';
    if (n < 6) return 'THREAT ESCALATING // STAY SHARP';
    if (n < 10) return 'NEON DISTRICT OVERLOAD';
    return 'OVERDRIVE PROTOCOL // NO MERCY';
  }

  function startWave(n) {
    state.wave = n;
    state.waveElapsed = 0;
    state.clearHold = 0;
    state.wavePlan = buildWavePlan(n);
    state.spawnIdx = 0;
    state.warnings = [];
    state.enemies = [];
    state.bullets = state.bullets.filter((b) => !b.hostile);
    showWaveBanner(n);
    updateHud(true);
  }

  function showWaveBanner(n) {
    el.waveBanner.innerHTML = `<span class="wb-kicker">// INCOMING //</span><span class="wb-title">WAVE ${pad2(n)}</span><span class="wb-sub">${waveSubtitle(n)}</span>`;
    el.waveBanner.classList.remove('show');
    void el.waveBanner.offsetWidth;
    el.waveBanner.classList.add('show');
  }

  function spawnEnemy(item) {
    const n = state.wave;
    const target = item.target || targetFor(item.type, item.xf);
    const side = target.x < state.W * 0.5 ? -1 : 1;
    const startX = clamp(target.x + side * rand(55, 85), 24, state.W - 24);
    const e = {
      id: state.idSeq++, type: item.type, alive: true, state: 'enter',
      x: startX, y: -48, startX, baseX: target.x, baseY: target.y, targetY: target.y,
      phase: rand(0, TAU), age: 0, enterT: 0, entryDur: CFG.entryTime, alpha: 0,
      driftAmp: 18, driftSpeed: 1, retreatT: 0, retreatTimer: 0.7,
      aimAngle: Math.PI / 2, telegraphing: false, telegraphT: 0, telegraphMax: 0.85,
      volleysLeft: 3, burstLeft: 0, burstTimer: 0, burstDelay: 0.15, burstCount: 1,
      cooldown: 0.1, fireInterval: 1.5, aimJitter: 0.05, fanCount: 3, fanSpread: 0.27,
      r: 17, hitRadius: 19
    };
    if (item.type === 'tri') {
      e.r = 17;
      e.volleysLeft = 3 + (n >= 5 ? 1 : 0);
      e.burstCount = n >= 4 ? 2 : 1;
      e.cooldown = rand(0.06, 0.16);
      e.fireInterval = Math.max(0.88, 1.62 - n * 0.045);
      e.driftAmp = rand(17, 30); e.driftSpeed = rand(0.8, 1.25);
      e.aimJitter = Math.max(0.025, 0.075 - n * 0.005);
      e.retreatTimer = 0.65;
    } else if (item.type === 'hex') {
      e.r = 19;
      e.volleysLeft = 2 + (n >= 6 ? 1 : 0);
      e.cooldown = rand(0.16, 0.3);
      e.fireInterval = Math.max(1.32, 2.28 - n * 0.06);
      e.fanCount = Math.min(5, 3 + Math.floor(Math.max(0, n - 2) / 5));
      e.fanSpread = 0.27;
      e.driftAmp = rand(10, 20); e.driftSpeed = rand(0.5, 0.85);
      e.retreatTimer = 0.65;
    } else {
      e.r = 20;
      e.volleysLeft = 2 + (n >= 5 ? 1 : 0);
      e.cooldown = rand(0.2, 0.36);
      e.telegraphMax = Math.max(0.62, 0.94 - n * 0.024);
      e.aimAngle = Math.atan2(state.player.y - e.baseY, state.player.x - e.baseX);
      e.driftAmp = rand(5, 11); e.driftSpeed = 0.6;
      e.retreatTimer = 0.5;
    }
    state.enemies.push(e);
  }

  // ---------- Enemy firing ----------
  function countHostile() {
    let n = 0;
    for (const b of state.bullets) if (b.hostile) n++;
    return n;
  }
  function addBullet(x, y, vx, vy, kind, color, light, r, ownerId, extra = {}) {
    state.bullets.push(Object.assign({
      x, y, vx, vy, kind, color, light, r, ownerId, hostile: true, age: 0,
      wobble: rand(0, TAU), baseSpeed: Math.hypot(vx, vy), trail: [], dead: false
    }, extra));
  }
  function muzzleBurst(e, color, count = 5, angle = null) {
    const a = angle === null ? e.aimAngle : angle;
    spawnBurst(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, color, count, {
      speed: [30, 150], size: [1, 2.2], life: [0.12, 0.28], angle: a, spread: 1.1, drag: 0.88, glowEvery: 4
    });
  }
  function fireAimed(e) {
    if (countHostile() >= CFG.maxHostileBullets) return;
    const p = state.player;
    const a = Math.atan2(p.y - e.y, p.x - e.x) + rand(-e.aimJitter, e.aimJitter);
    const sp = Math.min(290, 152 + state.wave * 7.5);
    addBullet(e.x + Math.cos(a) * e.r * 0.75, e.y + Math.sin(a) * e.r * 0.75, Math.cos(a) * sp, Math.sin(a) * sp,
      'orb', COLORS.tri.bullet, COLORS.tri.light, 6.5, e.id);
    muzzleBurst(e, COLORS.tri.main, 4, a);
    Sound.enemyShot();
  }
  function fireFan(e) {
    const n = e.fanCount;
    if (countHostile() + n > CFG.maxHostileBullets) return;
    const p = state.player;
    const center = Math.atan2(p.y - e.y, p.x - e.x);
    const sp = Math.min(215, 124 + state.wave * 6.2);
    const offset = (e.volleysLeft % 2 === 0) ? e.fanSpread * 0.5 : -e.fanSpread * 0.5;
    for (let i = 0; i < n; i++) {
      const a = center + (i - (n - 1) / 2) * e.fanSpread + offset + rand(-0.02, 0.02);
      addBullet(e.x + Math.cos(a) * e.r * 0.7, e.y + Math.sin(a) * e.r * 0.7, Math.cos(a) * sp, Math.sin(a) * sp,
        'hex', COLORS.hex.bullet, COLORS.hex.light, 6.8, e.id);
    }
    muzzleBurst(e, COLORS.hex.main, 6, center);
    Sound.enemyShot();
  }
  function fireLance(e) {
    if (countHostile() < CFG.maxHostileBullets) {
      const a = e.aimAngle;
      const sp = Math.min(575, 430 + state.wave * 13);
      addBullet(e.x + Math.cos(a) * (e.r + 13), e.y + Math.sin(a) * (e.r + 13), Math.cos(a) * sp, Math.sin(a) * sp,
        'lance', COLORS.sniper.bullet, '#fff0d0', 7.2, e.id);
      muzzleBurst(e, COLORS.sniper.main, 12, a);
      state.shake = Math.min(12, state.shake + 1.2);
      Sound.sniperShot();
    }
    e.telegraphing = false;
  }
  function beginRetreat(e) {
    if (e.state === 'retreat' || !e.alive) return;
    e.state = 'retreat';
    e.retreatT = 0;
    e.telegraphing = false;
  }

  function updateEnemies(dt) {
    const p = state.player;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (e.state === 'enter') {
        e.enterT += dt / e.entryDur;
        const k = clamp(e.enterT, 0, 1), ek = easeOutCubic(k);
        e.x = lerp(e.startX, e.baseX, ek);
        e.y = lerp(-48, e.baseY, ek);
        e.alpha = clamp(k * 2.6, 0, 1);
        if (k >= 1) {
          e.state = 'active'; e.x = e.baseX; e.y = e.baseY; e.alpha = 1; e.age = 0;
          if (e.type === 'sniper') e.aimAngle = Math.atan2(p.y - e.y, p.x - e.x);
        }
        continue;
      }
      if (e.state === 'retreat') {
        e.retreatT += dt;
        e.y -= (150 + e.retreatT * 130) * dt;
        e.x += Math.sin(e.age * 2 + e.phase) * 14 * dt;
        e.alpha = Math.max(0, e.alpha - dt * 1.9);
        if (e.y < -70 || e.alpha <= 0.01) e.gone = true;
        continue;
      }
      e.age += dt;
      if (e.type === 'tri') {
        e.x = e.baseX + Math.sin(e.age * e.driftSpeed + e.phase) * e.driftAmp;
        e.y = e.baseY + Math.sin(e.age * 1.25 + e.phase) * 5;
        if (e.burstLeft > 0) {
          e.burstTimer -= dt;
          if (e.burstTimer <= 0) { fireAimed(e); e.burstLeft--; e.burstTimer = e.burstDelay; }
        } else if (e.volleysLeft > 0) {
          e.cooldown -= dt;
          if (e.cooldown <= 0) {
            e.volleysLeft--;
            e.burstLeft = e.burstCount;
            e.burstTimer = 0;
            e.cooldown = e.fireInterval * rand(0.9, 1.12);
          }
        } else {
          e.retreatTimer -= dt;
          if (e.retreatTimer <= 0) beginRetreat(e);
        }
      } else if (e.type === 'hex') {
        e.x = e.baseX + Math.sin(e.age * e.driftSpeed + e.phase) * e.driftAmp;
        e.y = e.baseY + Math.sin(e.age * 1.1 + e.phase) * 5;
        if (e.volleysLeft > 0) {
          e.cooldown -= dt;
          if (e.cooldown <= 0) {
            fireFan(e);
            e.volleysLeft--;
            e.cooldown = e.fireInterval * rand(0.92, 1.1);
            if (e.volleysLeft <= 0) e.retreatTimer = 0.62;
          }
        } else {
          e.retreatTimer -= dt;
          if (e.retreatTimer <= 0) beginRetreat(e);
        }
      } else {
        // Sniper turret
        e.x = e.baseX + Math.sin(e.age * e.driftSpeed + e.phase) * e.driftAmp;
        e.y = e.baseY + Math.sin(e.age * 1.05 + e.phase) * 3.5;
        const ta = Math.atan2(p.y - e.y, p.x - e.x);
        if (e.telegraphing) {
          e.aimAngle = angleLerp(e.aimAngle, ta, 1 - Math.exp(-6.5 * dt));
          e.telegraphT -= dt;
          if (e.telegraphT <= 0) {
            e.aimAngle = angleLerp(e.aimAngle, ta, 0.35);
            fireLance(e);
            e.volleysLeft--;
            if (e.volleysLeft <= 0) e.retreatTimer = 0.55;
            else e.cooldown = Math.max(1.5, 2.7 - state.wave * 0.06);
          }
        } else if (e.volleysLeft > 0) {
          e.aimAngle = angleLerp(e.aimAngle, ta, 1 - Math.exp(-3 * dt));
          e.cooldown -= dt;
          if (e.cooldown <= 0) {
            e.telegraphing = true;
            e.telegraphT = e.telegraphMax;
            Sound.sniperLock();
          }
        } else {
          e.retreatTimer -= dt;
          if (e.retreatTimer <= 0) beginRetreat(e);
        }
      }
    }
    state.enemies = state.enemies.filter((e) => e.alive && !e.gone);
  }

  function updateBullets(dt) {
    const W = state.W, H = state.H;
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      if (b.dead) { state.bullets.splice(i, 1); continue; }
      b.age += dt;
      b.px = b.x; b.py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const maxTrail = b.kind === 'laser' ? 6 : b.kind === 'lance' ? 8 : 5;
      b.trail.unshift({ x: b.x, y: b.y });
      if (b.trail.length > maxTrail) b.trail.length = maxTrail;
      if (b.kind === 'laser' && Math.random() < dt * 34) {
        const spd = Math.hypot(b.vx, b.vy) || 1;
        const ux = b.vx / spd, uy = b.vy / spd;
        const back = rand(6, 34);
        const lf = rand(0.16, 0.32);
        addParticle({
          x: b.x - ux * back + rand(-3, 3), y: b.y - uy * back + rand(-3, 3),
          vx: -ux * rand(10, 70) + rand(-30, 30), vy: -uy * rand(10, 70) + rand(-30, 30),
          life: lf, max: lf, size: rand(1, 2.2), color: Math.random() < 0.4 ? '#fff5c2' : '#ffd84a',
          shape: 'spark', drag: 0.9, gravity: 0, rot: 0, vr: 0
        });
      }
      if (b.x < -80 || b.x > W + 80 || b.y < -100 || b.y > H + 100) {
        state.bullets.splice(i, 1);
      }
    }
  }

  function nearestEnemy(x, y, includeRetreat = false) {
    let best = null, bd = Infinity;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (!includeRetreat && e.state === 'retreat') continue;
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d < bd) { bd = d; best = e; }
    }
    if (!best && !includeRetreat) return nearestEnemy(x, y, true);
    return best;
  }

  function spawnShards(x, y, baseAngle, count, targetId) {
    if (count <= 0) return;
    for (let i = 0; i < count; i++) {
      const spread = count > 1 ? (i / (count - 1) - 0.5) * 2.05 : rand(-0.2, 0.2);
      const a = baseAngle + spread;
      const sp = 330;
      state.shards.push({
        x, y, angle: a, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, speed: 400, turn: 8.6,
        targetId, life: 1.7, age: 0, alive: true, trail: [], color: i % 2 ? '#fff2b0' : '#ffd84a'
      });
    }
    addShockwave({ type: 'parry', x, y, r0: 4, r1: 36, dur: 0.25, color: COLORS.cyan, color2: COLORS.gold });
  }

  function updateShards(dt) {
    for (const s of state.shards) {
      if (!s.alive) continue;
      s.age += dt;
      s.life -= dt;
      if (s.life <= 0) { s.alive = false; continue; }
      let target = null;
      for (const e of state.enemies) {
        if (e.alive && e.id === s.targetId && e.state !== 'retreat') { target = e; break; }
      }
      if (!target) {
        target = nearestEnemy(s.x, s.y);
        if (target) s.targetId = target.id;
      }
      if (target) {
        const desired = Math.atan2(target.y - s.y, target.x - s.x);
        const diff = angleDiff(s.angle, desired);
        s.angle += clamp(diff, -s.turn * dt, s.turn * dt);
        s.speed = Math.min(560, s.speed + 520 * dt);
        s.vx = Math.cos(s.angle) * s.speed;
        s.vy = Math.sin(s.angle) * s.speed;
      }
      const ox = s.x, oy = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.trail.unshift({ x: s.x, y: s.y });
      if (s.trail.length > 5) s.trail.length = 5;
      if (Math.random() < dt * 26) {
        const lf = rand(0.15, 0.3);
        addParticle({ x: s.x, y: s.y, vx: rand(-25, 25), vy: rand(-25, 25), life: lf, max: lf, size: rand(1, 1.9), color: '#ffe27a', shape: 'dot', drag: 0.92, gravity: 0, rot: 0, vr: 0 });
      }
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (segDist(e.x, e.y, ox, oy, s.x, s.y) <= e.r + 9) {
          killEnemy(e, 'shard');
          s.alive = false;
          break;
        }
      }
      if (s.x < -70 || s.x > state.W + 70 || s.y < -80 || s.y > state.H + 80) s.alive = false;
    }
    if (state.shards.length) state.shards = state.shards.filter((s) => s.alive);
  }

  function addScore(points) {
    if (points <= 0) return;
    state.score += Math.round(points);
    if (state.score > state.highScore) state.highScore = state.score;
  }
  function addOverdrive(amount) {
    state.overdrive = clamp(state.overdrive + amount, 0, 1);
    if (state.overdrive >= 1 && state.upgrades.nova > 0) state.novaPending = true;
  }

  function explodeEnemy(e) {
    const C = COLORS[e.type];
    spawnBurst(e.x, e.y, C.main, 18, {
      speed: [70, 390], size: [1.4, 3.1], life: [0.32, 0.8],
      colors: [C.main, C.light, '#ffffff'], shape: 'spark', drag: 0.915
    });
    spawnBurst(e.x, e.y, C.light, 8, {
      speed: [50, 190], size: [2.2, 4.2], life: [0.45, 1.0],
      colors: [C.main, C.light], shape: 'tri', gravity: 110, drag: 0.95, glowEvery: 99, vr: 9
    });
    spawnBurst(e.x, e.y, C.light, 3, { speed: [20, 100], size: [2, 3.5], life: [0.35, 0.6], shape: 'glow', glowEvery: 1, drag: 0.9 });
    addShockwave({ type: 'pulse', x: e.x, y: e.y, r0: 8, r1: 62, dur: 0.42, color: C.main, color2: C.light });
  }

  function killEnemy(e, source) {
    if (!e.alive) return;
    e.alive = false;
    const mult = Math.max(1, state.combo);
    const base = source === 'nova' ? 180 * novaScoreMult() : source === 'shard' ? 100 : 200;
    const pts = Math.round(base * mult);
    addScore(pts);
    addFloater(e.x, e.y - 8, `+${pts}`, '#ffe27a', source === 'nova' ? 13 : 15, { life: 0.82 });
    explodeEnemy(e);
    if (source !== 'nova') {
      state.shake = Math.min(34, state.shake + (source === 'laser' ? 5.5 : 3.6));
      if (source === 'laser') state.hitstop = Math.max(state.hitstop, 0.035);
      Sound.explode();
    }
  }

  function deflectBullet(b) {
    if (!b.hostile) return;
    b.hostile = false;
    b.deflected = true;
    b.kind = 'laser';
    b.color = '#ffd84a';
    b.light = '#fff8d6';
    b.r = 9;
    b.trail = [];
    let target = state.enemies.find((e) => e.alive && e.id === b.ownerId && e.state !== 'retreat');
    if (!target) target = nearestEnemy(b.x, b.y);
    const lens = Math.hypot(b.vx, b.vy) || 1;
    let dx, dy;
    if (target) { dx = target.x - b.x; dy = target.y - b.y; }
    else { dx = -b.vx / lens; dy = -b.vy / lens; }
    const dl = Math.hypot(dx, dy) || 1;
    const sp = b.baseSpeed * 3;
    b.vx = (dx / dl) * sp;
    b.vy = (dy / dl) * sp;
    b.targetId = target ? target.id : null;

    state.combo += 1;
    state.comboTimer = CFG.comboTime;
    state.comboPulse = 0.2;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    state.totalParries += 1;
    const bonusPts = 50 * state.combo;
    addScore(bonusPts);
    addOverdrive(novaRate() / CFG.novaBaseNeed);

    // upgrade: splitter
    const shardCount = splitterCount();
    if (shardCount > 0) spawnShards(b.x, b.y, Math.atan2(dy, dx), shardCount, target ? target.id : null);

    // upgrade: vampiric shield
    if (state.combo % CFG.comboHealEvery === 0) {
      if (state.upgrades.vampiric > 0) {
        if (state.shields < state.maxShields) {
          state.shields++;
          state.shieldPipDirty = true;
          addShockwave({ type: 'shieldGain', x: state.player.x, y: state.player.y, r0: 16, r1: 86, dur: 0.55, color: COLORS.cyan, color2: COLORS.green });
          spawnRingParticles(state.player.x, state.player.y, COLORS.cyan, 14, 16, [70, 190]);
          addFloater(state.player.x, state.player.y - 48, 'SHIELD +1', COLORS.cyan, 17, { life: 1.05 });
          Sound.shieldUp();
        } else {
          const bonus = 300 * state.combo;
          addScore(bonus);
          addFloater(state.player.x, state.player.y - 48, `SHIELD FULL +${bonus}`, COLORS.cyan, 14, { life: 0.95 });
        }
      } else {
        addFloater(state.player.x, state.player.y - 46, `×${state.combo} COMBO`, COLORS.gold, 17, { life: 0.95 });
      }
    } else if (state.combo % 10 === 0) {
      addFloater(state.player.x, state.player.y - 46, `×${state.combo} COMBO`, COLORS.gold, 17, { life: 0.95 });
    }

    // dash refund + lingering invulnerability window
    const p = state.player;
    p.dashCd = 0;
    p.dashInvuln = Math.max(p.dashInvuln, 0.13);
    p.dashReadyFlash = 0.3;
    state.slowmo = Math.max(state.slowmo, Math.min(slowmoDuration(), 0.34));

    // hit-stop, shake and sparks
    state.hitstop = Math.max(state.hitstop, 0.06);
    state.shake = Math.min(34, state.shake + 8 + Math.min(5, state.combo * 0.12));
    state.flash = Math.max(state.flash, 0.13 + Math.min(0.12, state.combo * 0.003));
    state.flashColor = '#ffe27a';
    state.parryFlash = 0.32;
    addShockwave({ type: 'parry', x: b.x, y: b.y, r0: 8, r1: 62, dur: 0.34, color: COLORS.gold, color2: COLORS.cyan });
    spawnBurst(b.x, b.y, COLORS.gold, 16, {
      speed: [110, 420], size: [1.3, 2.8], life: [0.24, 0.58], colors: [COLORS.gold, COLORS.goldLight, COLORS.cyan, '#ffffff'], shape: 'spark', drag: 0.9
    });
    spawnBurst(b.x, b.y, COLORS.goldLight, 4, { speed: [20, 120], size: [2, 3.5], life: [0.25, 0.5], shape: 'glow', glowEvery: 1 });
    addFloater(b.x, b.y - 16, `+${bonusPts}`, COLORS.goldLight, 13, { life: 0.6, vy: -38 });
    if (state.combo === 1 || state.combo % 5 === 0) addFloater(b.x, b.y - 38, 'PARRY', '#ffffff', 12, { life: 0.55, vy: -54 });
    Sound.parry(state.combo);
  }

  // ---------- Player movement & combat resolution ----------
  const playerMinY = () => clamp(state.H * 0.185, 152, 182);
  const playerMaxY = () => state.H - 44;

  function tryDash(dx, dy) {
    if (state.mode !== 'playing') return false;
    const p = state.player;
    if (!p || !p.alive) return false;
    let len = Math.hypot(dx, dy);
    if (len < 0.05) {
      dx = state.lastDir.x; dy = state.lastDir.y;
      len = Math.hypot(dx, dy) || 1;
    }
    dx /= len; dy /= len;
    if (p.dashCd > 0) {
      Sound.deny();
      addShockwave({ type: 'pulse', x: p.x, y: p.y, r0: 29, r1: 35, dur: 0.16, color: '#ff5a78', color2: '#ff5a78' });
      return false;
    }
    const dist = clamp(state.W * 0.21, 84, 112);
    const W = state.W;
    p.tx = clamp(p.x + dx * dist, 24, W - 24);
    p.ty = clamp(p.y + dy * dist, playerMinY(), playerMaxY());
    p.dashDir.x = dx; p.dashDir.y = dy;
    p.dashing = CFG.dashTime;
    p.dashInvuln = Math.max(p.dashInvuln, CFG.dashInvuln);
    p.dashCd = CFG.dashCd;
    p.dashReadyFlash = 0;
    p.trailTimer = 0;
    state.lastDir.x = dx; state.lastDir.y = dy;
    state.slowmo = Math.max(state.slowmo, slowmoDuration());
    if (state.upgrades.emp > 0) p.empPending++;
    state.ghosts.push({ x: p.x, y: p.y, tilt: p.tilt, life: 0.26, max: 0.26 });
    state.shake = Math.min(26, state.shake + 2.2);
    addShockwave({ type: 'pulse', x: p.x, y: p.y, r0: 14, r1: 46, dur: 0.3, color: COLORS.cyan, color2: COLORS.magenta });
    spawnRingParticles(p.x, p.y, COLORS.cyan, 11, 14, [60, 190]);
    for (let i = 0; i < 5; i++) {
      const lf = rand(0.18, 0.4);
      addParticle({
        x: p.x - dx * rand(4, 18) + rand(-6, 6), y: p.y - dy * rand(4, 18) + rand(-6, 6),
        vx: -dx * rand(40, 150) + rand(-40, 40), vy: -dy * rand(40, 150) + rand(-40, 40),
        life: lf, max: lf, size: rand(1.2, 2.4), color: i % 2 ? COLORS.cyan : '#d6fdff', shape: 'spark', drag: 0.9, gravity: 0, rot: 0, vr: 0
      });
    }
    Sound.dash();
    if (state.totalParries === 0) hideHint(2600);
    return true;
  }

  function releaseEmp() {
    const p = state.player;
    if (!p || p.empPending <= 0) return;
    const stacks = p.empPending;
    p.empPending = 0;
    const radius = empRadius();
    for (let i = 0; i < stacks; i++) {
      addShockwave({ type: 'emp', x: p.x, y: p.y, r0: 16 + i * 6, r1: radius + i * 8, dur: 0.34, color: '#ff4fd8', color2: COLORS.cyan });
    }
    spawnRingParticles(p.x, p.y, '#ff65e0', 20, 18, [120, 360]);
    spawnBurst(p.x, p.y, COLORS.cyan, 8, { speed: [60, 250], size: [1.2, 2.6], life: [0.25, 0.5], shape: 'spark', drag: 0.9, glowEvery: 99 });
    Sound.pulse();
  }

  function updatePlayer(dt) {
    const p = state.player;
    if (!p || !p.alive) return;
    const W = state.W;
    p.px = p.x; p.py = p.y;

    // Keyboard movement
    let kx = 0, ky = 0;
    if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) kx -= 1;
    if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) kx += 1;
    if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) ky -= 1;
    if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) ky += 1;
    if (kx || ky) {
      const kl = Math.hypot(kx, ky) || 1;
      kx /= kl; ky /= kl;
      p.tx = clamp(p.tx + kx * 580 * dt, 24, W - 24);
      p.ty = clamp(p.ty + ky * 580 * dt, playerMinY(), playerMaxY());
      state.lastDir.x = kx; state.lastDir.y = ky;
    }

    p.tx = clamp(p.tx, 24, W - 24);
    p.ty = clamp(p.ty, playerMinY(), playerMaxY());
    const follow = p.dashing > 0 ? 36 : 17;
    const k = 1 - Math.exp(-follow * dt);
    p.x += (p.tx - p.x) * k;
    p.y += (p.ty - p.y) * k;
    if (Math.abs(p.x - p.tx) < 0.03) p.x = p.tx;
    if (Math.abs(p.y - p.ty) < 0.03) p.y = p.ty;
    p.vx = (p.x - p.px) / Math.max(dt, 0.0001);
    p.vy = (p.y - p.py) / Math.max(dt, 0.0001);
    const targetTilt = clamp((p.tx - p.x) * 0.0042 + (p.dashDir.x * 0.12), -0.3, 0.3);
    p.tilt = lerp(p.tilt, p.dashing > 0 ? targetTilt : clamp((p.tx - p.x) * 0.0042, -0.26, 0.26), 1 - Math.exp(-14 * dt));

    if (p.dashCd > 0) {
      p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.dashCd === 0) {
        p.dashReadyFlash = 0.3;
        addShockwave({ type: 'pulse', x: p.x, y: p.y, r0: 27, r1: 37, dur: 0.24, color: COLORS.cyan, color2: COLORS.cyan });
      }
    }
    if (p.dashReadyFlash > 0) p.dashReadyFlash = Math.max(0, p.dashReadyFlash - dt);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.dashInvuln > 0) p.dashInvuln = Math.max(0, p.dashInvuln - dt);

    if (p.dashing > 0) {
      p.dashing -= dt;
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.02;
        state.ghosts.push({ x: p.x, y: p.y, tilt: p.tilt, life: 0.22, max: 0.22 });
        const lf = rand(0.18, 0.34);
        addParticle({
          x: p.x + rand(-8, 8), y: p.y + rand(-6, 10), vx: -p.dashDir.x * rand(30, 90) + rand(-20, 20), vy: -p.dashDir.y * rand(30, 90) + rand(-20, 20),
          life: lf, max: lf, size: rand(1.1, 2.2), color: Math.random() < 0.3 ? '#ffffff' : COLORS.cyan, shape: 'dot', drag: 0.9, gravity: 0, rot: 0, vr: 0
        });
      }
      if (p.dashing <= 0) {
        p.dashing = 0;
        releaseEmp();
        if (state.ghosts.length < 30) state.ghosts.push({ x: p.x, y: p.y, tilt: p.tilt, life: 0.2, max: 0.2 });
      }
    }
  }

  function hitPlayer(b) {
    const p = state.player;
    if (!p.alive || state.mode !== 'playing' || p.invuln > 0) return;
    b.dead = true;
    state.combo = 0;
    state.comboTimer = 0;
    state.shields = Math.max(0, state.shields - 1);
    state.shieldPipDirty = true;
    state.damageFlash = 1;
    state.flash = Math.max(state.flash, 0.3);
    state.flashColor = '#ff2f6e';
    state.shake = Math.min(40, state.shake + 24);
    state.hitstop = Math.max(state.hitstop, 0.085);
    state.novaPending = false;
    addShockwave({ type: 'shieldBreak', x: p.x, y: p.y, r0: 14, r1: 168, dur: 0.5, color: '#ff4d7d', color2: COLORS.cyan });
    spawnBurst(p.x, p.y, COLORS.cyan, 22, { speed: [80, 380], size: [1.3, 2.8], life: [0.3, 0.65], colors: [COLORS.cyan, '#ffffff', COLORS.cyan], shape: 'spark', drag: 0.91 });
    spawnBurst(p.x, p.y, '#ff3d6e', 16, { speed: [60, 300], size: [1.4, 3], life: [0.3, 0.7], shape: 'spark', drag: 0.91 });
    spawnBurst(p.x, p.y, COLORS.cyan, 4, { speed: [10, 70], size: [2.4, 4], life: [0.3, 0.6], shape: 'glow', glowEvery: 1 });
    // shield burst clears bullets in the immediate blast radius
    for (const bb of state.bullets) {
      if (!bb.hostile || bb.dead) continue;
      if (Math.hypot(bb.x - p.x, bb.y - p.y) < 150) {
        bb.dead = true;
        spawnBurst(bb.x, bb.y, bb.color, 3, { speed: [20, 100], size: [1, 2.2], life: [0.15, 0.3], shape: 'dot', glowEvery: 99 });
      }
    }
    if (state.shields > 0) {
      p.invuln = Math.max(p.invuln, 1.7);
      state.slowmo = Math.max(state.slowmo, 0.34);
      addFloater(p.x, p.y - 48, 'SHIELD DOWN', '#ff6a8f', 17, { life: 1.0 });
      Sound.hurt();
    } else {
      p.alive = false;
      doGameOver();
    }
  }

  function resolvePlayerBulletCollisions() {
    const p = state.player;
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      if (!b.hostile || b.dead) continue;
      if (p.dashInvuln > 0 && p.alive) {
        if (segDist(b.x, b.y, p.px, p.py, p.x, p.y) <= b.r + CFG.deflectRadius) {
          deflectBullet(b);
        }
      } else if (p.invuln <= 0 && p.alive) {
        if (Math.hypot(b.x - p.x, b.y - p.y) <= b.r + 11) {
          hitPlayer(b);
          if (state.mode !== 'playing') break;
        }
      }
    }
  }

  function resolveLaserCollisions() {
    for (const b of state.bullets) {
      if (b.hostile || b.dead) continue;
      const ox = b.px === undefined ? b.x : b.px, oy = b.py === undefined ? b.y : b.py;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (segDist(e.x, e.y, ox, oy, b.x, b.y) <= e.r + b.r + 4) {
          killEnemy(e, 'laser');
          b.dead = true;
          break;
        }
      }
    }
  }

  function isWaveCleared() {
    if (state.spawnIdx < state.wavePlan.length) return false;
    for (const e of state.enemies) if (e.alive && e.state !== 'retreat') return false;
    return true;
  }

  function updateWave(dt) {
    state.waveElapsed += dt;
    const plan = state.wavePlan;
    while (state.spawnIdx < plan.length) {
      const idx = state.spawnIdx;
      const item = plan[idx];
      if (!item.warned) {
        if (item.t - state.waveElapsed <= CFG.warnTime) {
          item.warned = true;
          item.target = targetFor(item.type, item.xf);
          state.warnings.push({ x: item.target.x, y: item.target.y, type: item.type, age: 0, dur: CFG.warnTime, idx });
        } else break;
      }
      if (state.waveElapsed >= item.t) {
        state.warnings = state.warnings.filter((w) => w.idx !== idx);
        spawnEnemy(item);
        state.spawnIdx++;
      } else break;
    }
  }

  function completeWave() {
    const bonus = 250 * state.wave;
    addScore(bonus);
    Sound.waveClear();
    triggerUpgrade('wave', bonus);
  }

  function triggerNova() {
    if (state.mode !== 'playing' || state.upgrades.nova <= 0 || state.overdrive < 1) return;
    state.overdrive = 0;
    state.novaPending = false;
    const p = state.player;
    const W = state.W, H = state.H;
    for (const b of state.bullets) {
      if (!b.hostile || b.dead) continue;
      b.dead = true;
      spawnBurst(b.x, b.y, COLORS.gold, 4, { speed: [40, 190], size: [1, 2.3], life: [0.2, 0.45], shape: 'spark', drag: 0.9, glowEvery: 99 });
    }
    for (const e of state.enemies) {
      if (e.alive) killEnemy(e, 'nova');
    }
    const maxR = Math.hypot(W, H) * 0.82;
    for (let i = 0; i < 3; i++) {
      addShockwave({ type: 'nova', x: p.x, y: p.y, r0: 26 + i * 12, r1: maxR * (1 - i * 0.12), dur: 0.62 + i * 0.13, color: '#ffd24a', color2: '#ff4fd8' });
    }
    spawnRingParticles(p.x, p.y, '#ffd24a', 28, 22, [160, 540]);
    spawnRingParticles(p.x, p.y, '#ff7ad9', 20, 12, [100, 430]);
    spawnBurst(p.x, p.y, '#fff3bf', 32, {
      speed: [120, 620], size: [1.4, 3.2], life: [0.4, 0.95],
      colors: ['#ffd24a', '#ff7ad9', '#5ef2ff', '#ffffff'], shape: 'spark', drag: 0.912
    });
    state.shake = Math.min(42, state.shake + 28);
    state.flash = Math.max(state.flash, 0.82);
    state.flashColor = '#fff0b8';
    state.hitstop = Math.max(state.hitstop, 0.085);
    state.slowmo = Math.max(state.slowmo, 0.46);
    state.novaFlash = 0.6;
    addFloater(p.x, p.y - 66, 'OVERDRIVE NOVA', '#ffe27a', 21, { life: 1.35, vy: -26 });
    Sound.nova();
  }

  function resolveEmpShockwaves() {
    for (const w of state.shockwaves) {
      if (w.type !== 'emp') continue;
      const rr = lerp(w.r0, w.r1, easeOutCubic(clamp(w.t, 0, 1)));
      for (const b of state.bullets) {
        if (!b.hostile || b.dead) continue;
        const dx = b.x - w.x, dy = b.y - w.y;
        const reach = rr + b.r;
        if (dx * dx + dy * dy <= reach * reach) {
          b.dead = true;
          spawnBurst(b.x, b.y, '#ff7ae4', 4, { speed: [30, 140], size: [1, 2.2], life: [0.16, 0.34], shape: 'dot', colors: ['#ff7ae4', '#5ef2ff', '#ffffff'], glowEvery: 99 });
        }
      }
    }
  }

  function decayScreenFx(dt) {
    state.shake = Math.max(0, state.shake - dt * (20 + state.shake * 4.2));
    state.flash = Math.max(0, state.flash - dt * 2.7);
    state.parryFlash = Math.max(0, state.parryFlash - dt * 2.7);
    state.damageFlash = Math.max(0, state.damageFlash - dt * 1.75);
    state.novaFlash = Math.max(0, state.novaFlash - dt * 1.4);
  }

  function updatePlaying(dt) {
    state.playTime += dt;
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      decayScreenFx(dt * 0.45);
      return;
    }
    if (state.slowmo > 0) state.slowmo = Math.max(0, state.slowmo - dt);
    const worldDt = dt * (state.slowmo > 0 ? CFG.slowmoWorld : 1);

    state.upgradeTimer += dt;
    updatePlayer(dt);
    updateWave(dt);
    updateEnemies(worldDt);
    updateBullets(worldDt);
    updateFx(dt);
    resolveEmpShockwaves();
    updateShards(dt);
    resolvePlayerBulletCollisions();
    if (state.mode !== 'playing') {
      state.slowmo = 0;
      el.slowmoFx.classList.remove('active');
      decayScreenFx(dt);
      return;
    }
    resolveLaserCollisions();
    if (state.novaPending) {
      state.novaPending = false;
      if (state.upgrades.nova > 0 && state.overdrive >= 1) triggerNova();
    }

    state.bullets = state.bullets.filter((b) => !b.dead);
    state.enemies = state.enemies.filter((e) => e.alive && !e.gone);
    state.shards = state.shards.filter((s) => s.alive);

    if (state.combo > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) { state.combo = 0; state.comboTimer = 0; }
    }
    decayScreenFx(dt);

    if (state.playTime > 11 && state.totalParries === 0) hideHint(0);

    if (isWaveCleared()) {
      state.clearHold += dt;
      if (state.clearHold >= 0.55) {
        completeWave();
        return;
      }
    } else {
      state.clearHold = 0;
    }

    if (state.upgradeTimer >= CFG.upgradeEvery) {
      triggerUpgrade('time');
      return;
    }
  }

  // ---------- HUD & flow ----------
  function hideHint(delay = 0) {
    if (state.hintTimer) { clearTimeout(state.hintTimer); state.hintTimer = 0; }
    if (delay > 0) {
      state.hintTimer = setTimeout(() => {
        if (state.mode === 'playing' && state.totalParries === 0) el.hint.classList.add('hidden');
      }, delay);
    } else {
      el.hint.classList.add('hidden');
    }
  }

  function updateShownScore(dt) {
    const diff = state.score - state.shownScore;
    if (diff <= 0) { state.shownScore = state.score; return; }
    state.shownScore += diff * Math.min(1, dt * 10.5);
    if (state.score - state.shownScore < 1) state.shownScore = state.score;
  }

  function resetHudCache() {
    const L = state.lastHud;
    L.score = -1; L.best = -1; L.wave = -1; L.secs = -1; L.combo = -1; L.comboState = '';
    L.comboClass = ''; L.od = -1; L.odState = ''; L.odMode = ''; L.shieldSig = '';
  }

  function updateHud(force = false) {
    const L = state.lastHud;
    const sc = Math.round(state.shownScore);
    if (force || sc !== L.score) { el.scoreValue.textContent = fmt(sc); L.score = sc; }
    const best = Math.round(state.highScore);
    if (force || best !== L.best) { el.bestValue.textContent = fmt(best); L.best = best; el.titleHigh.textContent = fmt(best); }
    if (force || state.wave !== L.wave) { el.waveValue.textContent = `WAVE ${pad2(Math.max(1, state.wave))}`; L.wave = state.wave; }
    const frac = clamp(state.upgradeTimer / CFG.upgradeEvery, 0, 1);
    el.upgradeFill.style.width = `${(frac * 100).toFixed(1)}%`;
    const secs = Math.max(0, Math.ceil(CFG.upgradeEvery - state.upgradeTimer));
    if (force || secs !== L.secs) { el.upgradeSecs.textContent = `${secs}s`; L.secs = secs; }

    const combo = Math.max(1, state.combo);
    const cstate = state.combo > 0 ? (state.combo >= 30 ? 'active ultra' : state.combo >= 20 ? 'active fire' : state.combo >= 10 ? 'active hot' : 'active') : '';
    if (force || combo !== L.combo || cstate !== L.comboState) {
      el.comboValue.textContent = String(combo);
      L.combo = combo; L.comboState = cstate;
    }
    const cclass = `combo-box ${cstate}${state.comboPulse > 0 ? ' bump' : ''}`;
    if (force || cclass !== L.comboClass) { el.comboBox.className = cclass; L.comboClass = cclass; }
    el.comboFill.style.width = `${(state.combo > 0 ? clamp(state.comboTimer / CFG.comboTime, 0, 1) * 100 : 0).toFixed(1)}%`;

    const filled = Math.floor(state.overdrive * 10 + 0.0001);
    if (force || filled !== L.od) {
      for (let i = 0; i < odSegs.length; i++) odSegs[i].classList.toggle('on', i < filled);
      L.od = filled;
    }
    const online = state.upgrades.nova > 0;
    const full = state.overdrive >= 0.999;
    const odMode = `${online ? 'online' : 'off'} ${full ? 'full' : 'dim'}`;
    if (force || odMode !== L.odMode) {
      el.odBox.classList.toggle('online', online);
      el.odBox.classList.toggle('full', full);
      L.odMode = odMode;
    }
    const odText = online ? (full ? 'NOVA READY' : `NOVA LV${state.upgrades.nova}`) : (full ? 'NOVA LOCKED' : 'NOVA OFFLINE');
    if (force || odText !== L.odState) { el.odState.textContent = odText; L.odState = odText; }

    const sig = `${state.shields}/${state.maxShields}`;
    if (force || sig !== L.shieldSig) {
      const prevFull = L.shieldSig ? parseInt(L.shieldSig.split('/')[0], 10) : 0;
      let html = '';
      for (let i = 0; i < CFG.maxShields; i++) {
        const cls = i < state.shields ? 'filled' : (i >= state.maxShields ? 'locked' : '');
        html += `<i class="pip ${cls}"></i>`;
      }
      el.shieldPips.innerHTML = html;
      if (prevFull > 0 && state.shields > prevFull) {
        el.shieldPips.classList.remove('gain');
        void el.shieldPips.offsetWidth;
        el.shieldPips.classList.add('gain');
      }
      L.shieldSig = sig;
    }
  }

  function updateHudVisibility() {
    const show = state.mode === 'playing' || state.mode === 'upgrade' || state.mode === 'paused';
    el.hud.classList.toggle('hud-hidden', !show);
  }

  // ---------- Upgrade offers ----------
  function rollUpgradeChoices() {
    const eligible = UPGRADE_KEYS.filter((k) => state.upgrades[k] < UPGRADES[k].max);
    shuffle(eligible);
    let keys = eligible.slice(0, 3);
    if (keys.length < 3) {
      const rest = shuffle(UPGRADE_KEYS.filter((k) => !keys.includes(k)));
      keys = keys.concat(rest.slice(0, 3 - keys.length));
    }
    return keys.map((k) => ({ key: k, level: state.upgrades[k], maxed: state.upgrades[k] >= UPGRADES[k].max }));
  }

  function upgradeCardHtml(choice, index) {
    const def = UPGRADES[choice.key];
    const next = Math.min(def.max, choice.level + 1);
    const maxed = choice.maxed;
    const desc = maxed ? 'System at maximum output. <b>Overclock for +1,000 score.</b>' : def.desc(next);
    const tag = maxed ? 'MAXED' : def.tag(next);
    const lvLabel = maxed ? 'MAX' : choice.level === 0 ? 'NEW' : `LV ${next}/${def.max}`;
    return `<button class="up-card" type="button" data-index="${index}" style="--i:${index};--accent:${def.accent};--accent-rgb:${def.rgb}">
      <span class="up-icon">${def.icon}</span>
      <span class="up-body">
        <span class="up-head"><span class="up-name">${def.name}</span><span class="up-lv">${lvLabel}</span><span class="up-lv">${tag}</span></span>
        <span class="up-desc">${desc}</span>
        <span class="up-cta">${maxed ? 'OVERCLOCK' : 'INSTALL UPGRADE'} <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h8M6 2l4 4-4 4"/></svg></span>
      </span>
    </button>`;
  }

  function triggerUpgrade(source, bonus = 0) {
    if (state.mode !== 'playing') return;
    state.mode = 'upgrade';
    state.upgradeCtx = { source, bonus };
    state.upgradeLocked = false;
    state.upgradeChoices = rollUpgradeChoices();
    state.slowmo = 0;
    state.hitstop = 0;
    state.shake = 0;
    state.pointer = null;
    state.keys.clear();
    el.slowmoFx.classList.remove('active');
    const sub = source === 'wave'
      ? `WAVE ${pad2(state.wave)} CLEARED <b>+${bonus}</b> // PICK 1 OF 3`
      : `25s TIME DILATION <b>//</b> PICK 1 OF 3`;
    el.upgradeSub.innerHTML = sub;
    el.upgradeCards.classList.remove('chosen');
    el.upgradeCards.innerHTML = state.upgradeChoices.map(upgradeCardHtml).join('');
    el.waveBanner.classList.remove('show');
    el.upgradeScreen.classList.remove('hidden');
    Sound.upgradeOpen();
    updateHudVisibility();
  }

  function chooseUpgrade(index) {
    if (state.mode !== 'upgrade' || state.upgradeLocked) return;
    const choice = state.upgradeChoices[index];
    if (!choice) return;
    state.upgradeLocked = true;
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    Sound.click();
    const cards = Array.from(el.upgradeCards.children);
    cards.forEach((c, i) => { if (i === index) c.classList.add('selected'); });
    el.upgradeCards.classList.add('chosen');
    Sound.upgradePick();
    setTimeout(() => finishUpgrade(choice), 260);
  }

  function finishUpgrade(choice) {
    if (state.mode !== 'upgrade') return;
    const def = UPGRADES[choice.key];
    const p = state.player;
    const wasCleared = (state.upgradeCtx && state.upgradeCtx.source === 'wave') || isWaveCleared();
    if (choice.maxed) {
      addScore(1000);
      addFloater(p.x, p.y - 54, 'OVERCLOCK +1,000', COLORS.gold, 15, { life: 1.0 });
    } else {
      state.upgrades[choice.key]++;
      if (choice.key === 'vampiric') {
        state.maxShields = CFG.maxShields;
        if (state.shields < state.maxShields) state.shields++;
        addShockwave({ type: 'shieldGain', x: p.x, y: p.y, r0: 18, r1: 96, dur: 0.6, color: COLORS.cyan, color2: COLORS.green });
        spawnRingParticles(p.x, p.y, COLORS.cyan, 16, 16, [80, 230]);
        Sound.shieldUp();
      }
      addFloater(p.x, p.y - 56, `${def.name} LV ${state.upgrades[choice.key]}`, def.accent, 13, { life: 1.15 });
    }
    el.upgradeScreen.classList.add('hidden');
    el.upgradeCards.classList.remove('chosen');
    state.mode = 'playing';
    state.upgradeLocked = false;
    state.upgradeCtx = null;
    state.upgradeTimer = 0;
    state.clearHold = 0;
    if (p) { p.invuln = Math.max(p.invuln, 1.3); }
    state.slowmo = Math.max(state.slowmo, CFG.slowmoEnter);
    state.flash = Math.max(state.flash, 0.2);
    state.flashColor = '#c4fbff';
    state.shake = 0;
    if (wasCleared) startWave(state.wave + 1);
    updateHud(true);
    updateHudVisibility();
    if (state.upgrades.nova > 0 && state.overdrive >= 1 && state.mode === 'playing') triggerNova();
    Sound.pulse();
  }

  // ---------- Run lifecycle ----------
  function startGame() {
    Sound.unlock();
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    if (state.hintTimer) { clearTimeout(state.hintTimer); state.hintTimer = 0; }
    state.mode = 'playing';
    state.score = 0; state.shownScore = 0;
    state.highAtStart = state.highScore;
    state.isNewBest = false;
    state.combo = 0; state.comboTimer = 0; state.maxCombo = 0; state.totalParries = 0; state.comboPulse = 0;
    state.overdrive = 0; state.novaPending = false;
    state.shields = CFG.baseShields; state.maxShields = CFG.baseShields;
    state.upgrades = { splitter: 0, emp: 0, chrono: 0, vampiric: 0, nova: 0 };
    state.wave = 0; state.waveElapsed = 0; state.wavePlan = []; state.spawnIdx = 0; state.clearHold = 0;
    state.upgradeTimer = 0; state.upgradeCtx = null; state.upgradeChoices = []; state.upgradeLocked = false;
    state.slowmo = 0; state.hitstop = 0; state.shake = 0; state.flash = 0; state.parryFlash = 0;
    state.damageFlash = 0; state.novaFlash = 0;
    state.enemies = []; state.bullets = []; state.shards = []; state.particles = []; state.floaters = [];
    state.shockwaves = []; state.warnings = []; state.ghosts = [];
    state.playTime = 0; state.idSeq = 1;
    state.keys.clear(); state.pointer = null; state.lastDir = { x: 0, y: -1 };
    state.bg.scroll = 0;
    state.player = newPlayer();

    [el.titleScreen, el.upgradeScreen, el.pauseScreen, el.gameoverScreen].forEach((o) => o.classList.add('hidden'));
    el.upgradeCards.classList.remove('chosen');
    el.upgradeCards.innerHTML = '';
    el.waveBanner.classList.remove('show');
    el.slowmoFx.classList.remove('active');
    el.newBestBadge.classList.add('hidden');
    el.hint.classList.remove('hidden');
    state.hintTimer = setTimeout(() => {
      if (state.mode === 'playing' && state.totalParries === 0) el.hint.classList.add('hidden');
    }, 10500);

    resetHudCache();
    updateHudVisibility();
    updateHud(true);
    startWave(1);
    Sound.start();
  }

  function showTitle() {
    if (state.hintTimer) { clearTimeout(state.hintTimer); state.hintTimer = 0; }
    saveHigh();
    state.mode = 'title';
    state.pointer = null; state.keys.clear();
    state.player = null;
    state.enemies = []; state.bullets = []; state.shards = []; state.particles = []; state.floaters = [];
    state.shockwaves = []; state.warnings = []; state.ghosts = [];
    state.slowmo = 0; state.hitstop = 0; state.flash = 0; state.shake = 0; state.damageFlash = 0;
    state.combo = 0; state.comboTimer = 0; state.score = 0; state.shownScore = 0;
    state.upgrades = { splitter: 0, emp: 0, chrono: 0, vampiric: 0, nova: 0 };
    state.overdrive = 0; state.novaPending = false;
    state.shields = CFG.baseShields; state.maxShields = CFG.baseShields;
    el.upgradeScreen.classList.add('hidden');
    el.pauseScreen.classList.add('hidden');
    el.gameoverScreen.classList.add('hidden');
    el.titleScreen.classList.remove('hidden');
    el.waveBanner.classList.remove('show');
    el.hint.classList.add('hidden');
    el.slowmoFx.classList.remove('active');
    el.titleHigh.textContent = fmt(state.highScore);
    state.bg.scroll = 0;
    updateHudVisibility();
  }

  function doGameOver() {
    const p = state.player;
    state.mode = 'gameover';
    state.pointer = null; state.keys.clear();
    state.slowmo = 0; state.hitstop = 0; state.novaPending = false;
    state.shownScore = state.score;
    if (state.score > state.highScore) state.highScore = state.score;
    state.isNewBest = state.score > state.highAtStart && state.score > 0;
    state.gameoverShownAt = performance.now();
    saveHigh();

    spawnBurst(p.x, p.y, COLORS.cyan, 40, {
      speed: [100, 560], size: [1.5, 3.4], life: [0.5, 1.25],
      colors: [COLORS.cyan, '#ffffff', COLORS.magenta, '#ffd24a'], shape: 'spark', drag: 0.918
    });
    spawnBurst(p.x, p.y, COLORS.cyan, 12, {
      speed: [30, 210], size: [2.5, 4.5], life: [0.45, 0.95],
      colors: [COLORS.cyan, '#ffffff', COLORS.magenta], shape: 'tri', gravity: 160, drag: 0.95, glowEvery: 99, vr: 10
    });
    spawnBurst(p.x, p.y, COLORS.cyan, 6, { speed: [0, 100], size: [3, 5], life: [0.45, 0.85], shape: 'glow', glowEvery: 1 });
    const minDim = Math.min(state.W, state.H);
    for (let i = 0; i < 3; i++) {
      addShockwave({
        type: 'nova', x: p.x, y: p.y, r0: 14, r1: minDim * (0.55 + i * 0.17), dur: 0.72 + i * 0.14,
        color: i % 2 ? '#5ef2ff' : '#ff4fbf', color2: '#ffffff'
      });
    }
    state.flash = Math.max(state.flash, 0.55);
    state.flashColor = '#8ff6ff';
    state.shake = 34;
    state.novaFlash = 0.5;

    el.slowmoFx.classList.remove('active');
    el.hint.classList.add('hidden');
    if (state.hintTimer) { clearTimeout(state.hintTimer); state.hintTimer = 0; }
    el.waveBanner.classList.remove('show');

    el.finalScore.textContent = fmt(state.score);
    el.newBestBadge.classList.toggle('hidden', !state.isNewBest);
    el.goBest.textContent = fmt(state.highScore);
    el.goWave.textContent = pad2(state.wave);
    el.goCombo.textContent = `×${Math.max(1, state.maxCombo)}`;
    el.goParries.textContent = String(state.totalParries);
    el.goTime.textContent = fmtTime(state.playTime);
    const chips = UPGRADE_KEYS.filter((k) => state.upgrades[k] > 0).map((k) =>
      `<span class="go-chip" style="--accent:${UPGRADES[k].accent};--accent-rgb:${UPGRADES[k].rgb}"><i></i>${UPGRADES[k].name} LV${state.upgrades[k]}</span>`
    ).join('');
    el.goLoadout.innerHTML = chips || '<span class="go-none">NO AUGMENTS INSTALLED</span>';
    el.gameoverScreen.classList.remove('hidden');
    updateHudVisibility();
    Sound.gameover();
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    state.pointer = null;
    state.keys.clear();
    el.slowmoFx.classList.remove('active');
    el.pauseScreen.classList.remove('hidden');
    Sound.click();
    updateHudVisibility();
  }
  function resumeGame() {
    if (state.mode !== 'paused') return;
    state.mode = 'playing';
    el.pauseScreen.classList.add('hidden');
    Sound.click();
    updateHudVisibility();
  }
  function restartRun() {
    el.pauseScreen.classList.add('hidden');
    startGame();
  }
  function quitToTitle() {
    el.pauseScreen.classList.add('hidden');
    Sound.click();
    showTitle();
  }
  function toggleSound() {
    const nextMuted = !Sound.isMuted();
    Sound.setMuted(nextMuted);
    if (!nextMuted) Sound.unlock();
    el.soundBtn.classList.toggle('muted', nextMuted);
    el.soundBtn.setAttribute('aria-label', nextMuted ? 'Unmute sound' : 'Mute sound');
    el.soundBtn.setAttribute('aria-pressed', String(!nextMuted));
    try { localStorage.setItem(CFG.soundKey, nextMuted ? 'off' : 'on'); } catch (e) { /* ignore */ }
    if (!nextMuted) Sound.click();
  }

  // ---------- Resize ----------
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(240, Math.round(rect.width || 390));
    const H = Math.max(360, Math.round(rect.height || 844));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const oldW = state.W, oldH = state.H;
    const targetW = Math.max(1, Math.round(W * dpr));
    const targetH = Math.max(1, Math.round(H * dpr));
    if (W === state.W && H === state.H && dpr === state.dpr && canvas.width === targetW && canvas.height === targetH) return;
    const sx = oldW > 0 ? W / oldW : 1;
    const sy = oldH > 0 ? H / oldH : 1;
    state.W = W; state.H = H; state.dpr = dpr;
    canvas.width = targetW;
    canvas.height = targetH;
    if (state.player) {
      const p = state.player;
      p.x = clamp(p.x * sx, 24, W - 24);
      p.y = clamp(p.y * sy, playerMinY(), playerMaxY());
      p.px = clamp(p.px * sx, 24, W - 24);
      p.py = clamp(p.py * sy, playerMinY(), playerMaxY());
      p.tx = clamp(p.tx * sx, 24, W - 24);
      p.ty = clamp(p.ty * sy, playerMinY(), playerMaxY());
    }
    for (const b of state.bullets) { b.x *= sx; b.y *= sy; }
    for (const e of state.enemies) {
      e.x *= sx; e.y *= sy;
      if (e.baseX !== undefined) e.baseX *= sx;
      if (e.baseY !== undefined) e.baseY *= sy;
      if (e.startX !== undefined) e.startX *= sx;
      if (e.targetY !== undefined) e.targetY *= sy;
    }
    for (const w of state.warnings) { w.x *= sx; w.y *= sy; }
  }

  // ---------- Input ----------
  const DASH_KEYS = new Set(['Space', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyJ', 'Enter']);
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  function eventPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (state.W / (rect.width || state.W)),
      y: (e.clientY - rect.top) * (state.H / (rect.height || state.H))
    };
  }

  function keyDir() {
    let kx = 0, ky = 0;
    if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) kx -= 1;
    if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) kx += 1;
    if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) ky -= 1;
    if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) ky += 1;
    return { x: kx, y: ky };
  }

  function onPointerDown(e) {
    if (state.mode !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.pointer) return;
    const p = state.player;
    if (!p || !p.alive) return;
    const pos = eventPos(e);
    const now = performance.now();
    state.pointer = {
      id: e.pointerId, type: e.pointerType || 'mouse',
      startX: pos.x, startY: pos.y, lastX: pos.x, lastY: pos.y,
      offsetX: clamp(p.tx, 24, state.W - 24) - pos.x,
      offsetY: clamp(p.ty, playerMinY(), playerMaxY()) - pos.y,
      startT: now, lastMoveT: now, moved: 0, dashed: false, lastDashTry: 0,
      samples: [{ x: pos.x, y: pos.y, t: now }]
    };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  }

  function onPointerMove(e) {
    const ptr = state.pointer;
    if (!ptr || e.pointerId !== ptr.id) return;
    if (state.mode !== 'playing') { state.pointer = null; return; }
    const pos = eventPos(e);
    const now = performance.now();
    const p = state.player;
    const dx = pos.x - ptr.lastX, dy = pos.y - ptr.lastY;
    ptr.moved += Math.hypot(dx, dy);
    ptr.lastX = pos.x; ptr.lastY = pos.y; ptr.lastMoveT = now;
    ptr.samples.push({ x: pos.x, y: pos.y, t: now });
    while (ptr.samples.length > 2 && now - ptr.samples[0].t > 120) ptr.samples.shift();

    if (ptr.dashed) { e.preventDefault(); return; }

    // Drag the ship relative to wherever the finger landed so it never hides under it.
    if (p && p.alive) {
      p.tx = clamp(pos.x + ptr.offsetX, 24, state.W - 24);
      p.ty = clamp(pos.y + ptr.offsetY, playerMinY(), playerMaxY());
    }

    // Flick detection: short, fast swipe -> parry dash in that direction immediately.
    const s0 = ptr.samples[0];
    const fdx = pos.x - s0.x, fdy = pos.y - s0.y;
    const fdist = Math.hypot(fdx, fdy);
    const fdt = Math.max(8, now - s0.t);
    if (fdist >= 22 && fdist / fdt >= 0.62 && now - ptr.lastDashTry > 180) {
      ptr.lastDashTry = now;
      if (tryDash(fdx, fdy)) {
        ptr.dashed = true;
        ptr.samples.length = 0;
      }
    }
    e.preventDefault();
  }

  function endPointer(e, allowTap) {
    const ptr = state.pointer;
    if (!ptr || e.pointerId !== ptr.id) return;
    if (allowTap && state.mode === 'playing' && !ptr.dashed) {
      const pos = eventPos(e);
      const now = performance.now();
      const totalDx = pos.x - ptr.startX, totalDy = pos.y - ptr.startY;
      const totalDist = Math.hypot(totalDx, totalDy);
      const dur = now - ptr.startT;
      const s0 = ptr.samples[0] || { x: ptr.startX, y: ptr.startY, t: ptr.startT };
      const fdx = pos.x - s0.x, fdy = pos.y - s0.y;
      const fdist = Math.hypot(fdx, fdy);
      const fdt = Math.max(8, now - s0.t);
      if (fdist >= 26 && fdist / fdt >= 0.62) {
        tryDash(fdx, fdy);
      } else if (dur <= 340 && totalDist < 18 && ptr.moved < 24) {
        const p = state.player;
        if (p && p.alive) {
          p.tx = clamp(p.x, 24, state.W - 24);
          p.ty = clamp(p.y, playerMinY(), playerMaxY());
          tryDash(state.lastDir.x, state.lastDir.y);
        }
      }
    }
    state.pointer = null;
    try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  function onKeyDown(e) {
    const code = e.code;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (code === 'Escape' || code === 'KeyP') {
      if (state.mode === 'playing') { e.preventDefault(); pauseGame(); }
      else if (state.mode === 'paused') { e.preventDefault(); resumeGame(); }
      return;
    }
    if (code === 'KeyM') {
      toggleSound();
      return;
    }

    if (state.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        if (!e.repeat) startGame();
      }
      return;
    }
    if (state.mode === 'gameover') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
        e.preventDefault();
        if (!e.repeat && performance.now() - state.gameoverShownAt > 420) startGame();
      }
      return;
    }
    if (state.mode === 'upgrade') {
      let idx = -1;
      if (code === 'Digit1' || code === 'Numpad1') idx = 0;
      else if (code === 'Digit2' || code === 'Numpad2') idx = 1;
      else if (code === 'Digit3' || code === 'Numpad3') idx = 2;
      if (idx >= 0) { e.preventDefault(); if (!e.repeat) chooseUpgrade(idx); }
      return;
    }
    if (state.mode === 'paused') {
      if (code === 'Enter' && !e.repeat) { e.preventDefault(); resumeGame(); }
      return;
    }
    if (state.mode !== 'playing') return;

    if (MOVE_KEYS.has(code)) {
      state.keys.add(code);
      if (code.startsWith('Arrow')) e.preventDefault();
      return;
    }
    if (DASH_KEYS.has(code)) {
      e.preventDefault();
      if (!e.repeat) {
        const d = keyDir();
        tryDash(d.x, d.y);
      }
    }
  }

  function onKeyUp(e) {
    state.keys.delete(e.code);
  }

  function dropPointer() {
    if (!state.pointer) return;
    const id = state.pointer.id;
    state.pointer = null;
    try { if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id); } catch (err) { /* ignore */ }
  }

  function bindClick(target, fn) {
    target.addEventListener('click', (e) => {
      fn(e);
      if (target && typeof target.blur === 'function') target.blur();
    });
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', (e) => endPointer(e, true));
    canvas.addEventListener('pointercancel', (e) => endPointer(e, false));
    canvas.addEventListener('lostpointercapture', (e) => { if (state.pointer && state.pointer.id === e.pointerId) endPointer(e, false); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => { state.keys.clear(); dropPointer(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        state.keys.clear(); dropPointer();
        if (state.mode === 'playing') pauseGame();
        saveHigh();
      }
      lastFrame = performance.now();
    });
    window.addEventListener('pagehide', saveHigh);
    window.addEventListener('beforeunload', saveHigh);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 120));
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);

    bindClick(el.startBtn, () => { if (state.mode === 'title') startGame(); });
    bindClick(el.againBtn, () => { if (state.mode === 'gameover') startGame(); });
    bindClick(el.menuBtn, () => { if (state.mode === 'gameover') { Sound.click(); showTitle(); } });
    bindClick(el.pauseBtn, pauseGame);
    bindClick(el.resumeBtn, resumeGame);
    bindClick(el.restartBtn, restartRun);
    bindClick(el.quitBtn, quitToTitle);
    bindClick(el.soundBtn, toggleSound);

    el.upgradeCards.addEventListener('click', (e) => {
      const card = e.target && e.target.closest ? e.target.closest('.up-card') : null;
      if (!card) return;
      chooseUpgrade(Number(card.getAttribute('data-index')));
    });
  }

  function refreshSoundUi() {
    const muted = Sound.isMuted();
    el.soundBtn.classList.toggle('muted', muted);
    el.soundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    el.soundBtn.setAttribute('aria-pressed', String(!muted));
  }

  // ---------- Main loop ----------
  let lastFrame = performance.now();

  function frame(now) {
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    state.time += dt;

    const scrollSpeed = state.mode === 'playing' ? 0.24 : state.mode === 'title' ? 0.12 : state.mode === 'gameover' ? 0.07 : 0.035;
    state.bg.scroll += dt * scrollSpeed;
    updateMotes(dt);

    if (state.mode === 'playing') {
      updatePlaying(dt);
      if (state.comboPulse > 0) state.comboPulse = Math.max(0, state.comboPulse - dt);
      if (state.mode === 'playing') {
        updateShownScore(dt);
        updateHud();
      } else if (state.mode === 'upgrade') {
        updateHud();
      }
    } else if (state.mode === 'title' || state.mode === 'gameover') {
      updateFx(dt);
      decayScreenFx(dt);
    }

    el.slowmoFx.classList.toggle('active', state.mode === 'playing' && state.slowmo > 0 && state.hitstop <= 0);
    Sound.tickMusic();
    render();
    requestAnimationFrame(frame);
  }

  function boot() {
    initSceneData();
    resize();
    bindEvents();
    refreshSoundUi();
    showTitle();
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }

  boot();
})();
