/* Journey concept: a procedural, scroll-driven desert. Everything is drawn in code. */
(function () {
  'use strict';

  var body = document.body;
  var canvas = document.getElementById('world');
  var ctx = null;
  try { ctx = canvas && canvas.getContext('2d', { alpha: false }); } catch (e) { ctx = null; }
  if (!ctx) {
    body.classList.remove('js');
    body.classList.add('no-js');
    return;
  }

  /* ---------- helpers ---------- */
  function clamp(x, a, b) {
    if (a === undefined) a = 0;
    if (b === undefined) b = 1;
    return x < a ? a : x > b ? b : x;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function hex(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function srand(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rgba(c, a) {
    if (!(a > 0)) a = 0; else if (a > 1) a = 1;
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a.toFixed(3) + ')';
  }
  var TAU = Math.PI * 2;
  var WHITE = [255, 255, 255], INK = [20, 10, 20];

  /* ---------- environment ---------- */
  var mqReduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(mqReduced && mqReduced.matches);
  var coarse = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);

  /* ---------- DOM ---------- */
  var sections = Array.prototype.slice.call(document.querySelectorAll('#story > section.scene'));
  var tones = sections.map(function (s) { return s.getAttribute('data-tone') || 'light'; });
  var mapLinks = Array.prototype.slice.call(document.querySelectorAll('.map a'));
  var progress = document.querySelector('.progress');
  var chirpBtn = document.querySelector('.chirp');
  var toastEl = document.querySelector('.toast');
  var soundBtn = document.querySelector('.sound-toggle');

  /* ---------- scenes ---------- */
  var BASE = {
    sky: ['#000', '#000', '#000'], sun: '#fff1d6', sunAt: [0.5, 0.4, 0.45], sunA: 0, stars: 0,
    mount: ['#000', '#000'], mountA: 1, mScale: 1, snow: 0, beam: 0.5,
    dunes: ['#000', '#000', '#000', '#000'], crest: '#fff1dc',
    kind: 0, pd: 0.6, wind: 0.3, dark: 0, spark: 0, rib: 0, surf: 0, frost: 0,
    cloud: 0, fly: 0, ground: 0, white: 0
  };
  var RAW = [
    { /* dusk */ sky: ['#0b0a1c', '#30204a', '#b45f4f'], sun: '#ffb48a', sunAt: [0.2, 0.72, 0.38], sunA: 0.3, stars: 1,
      mount: ['#2b1e3d', '#8c6a8f'], beam: 0.85, dunes: ['#2a1f38', '#38253d', '#4a2c3c', '#5c333c'], crest: '#f0a47e',
      kind: 2, pd: 0.45, dark: 0.35 },
    { /* dawn */ sky: ['#565c9c', '#e6a7a5', '#ffd8b2'], sunAt: [0.26, 0.64, 0.45], sunA: 0.9, stars: 0.12,
      mount: ['#9a7f9e', '#f3d9cf'], beam: 0.55, dunes: ['#d9ab93', '#d39a80', '#c98667', '#bd7454'], crest: '#ffe9d2' },
    { /* midday */ sky: ['#4b8bc9', '#a6cde3', '#f6e2b6'], sunAt: [0.78, 0.2, 0.5], sunA: 0.85,
      mount: ['#9fa9c4', '#f2ecea'], beam: 0.3, dunes: ['#ecc995', '#e6ad68', '#dc944a', '#cf7d35'], pd: 0.9, wind: 0.6, spark: 1 },
    { /* bridge */ sky: ['#5a7fc0', '#d8b49c', '#f7cf98'], sunAt: [0.7, 0.42, 0.5], sunA: 0.8,
      mount: ['#8d86a6', '#f4dcc6'], beam: 0.45, dunes: ['#e7b98a', '#dca06f', '#cf8858', '#c07247'], wind: 0.45, rib: 0.35, spark: 0.5 },
    { /* surf */ sky: ['#ee8a5e', '#f8c07a', '#ffe8b2'], sunAt: [0.36, 0.5, 0.6], sunA: 1,
      mount: ['#b07a78', '#ffe1c2'], beam: 0.5, dunes: ['#f3b878', '#ec9e5a', '#e08646', '#d06e36'], kind: 2, rib: 1, spark: 1.4, surf: 1 },
    { /* deep */ sky: ['#020a0f', '#05202a', '#0b3842'], sun: '#57e3d3', sunA: 0.12,
      mount: ['#06242c', '#0f4a52'], mountA: 0.25, beam: 0.15, dunes: ['#041a20', '#06232a', '#082c33', '#0a353c'], crest: '#57e3d3',
      kind: 3, dark: 1 },
    { /* snow */ sky: ['#33426a', '#7c8db0', '#cad4e5'], sunAt: [0.32, 0.3, 0.4], sunA: 0.25,
      mount: ['#5d6a8e', '#e9eef8'], mScale: 1.45, snow: 1, beam: 0.35, dunes: ['#b8c5da', '#cbd5e6', '#dde5f1', '#eef2f9'],
      kind: 1, pd: 1, wind: 1, frost: 1 },
    { /* flight */ sky: ['#2a67d1', '#8bc1ee', '#fde6c6'], sunAt: [0.24, 0.3, 0.55], sunA: 0.7,
      mount: ['#7d8fc0', '#fff4ea'], mScale: 1.75, beam: 1, snow: 0.6, dunes: ['#e8eef8', '#f1f5fb', '#f7f9fd', '#ffffff'],
      cloud: 1, rib: 1, fly: 1, ground: 0.22, kind: 2 },
    { /* summit */ sky: ['#f1ede9', '#faf6f1', '#ffffff'], sun: '#ffffff', sunAt: [0.5, 0.34, 0.7], sunA: 1,
      mount: ['#d8d2e2', '#ffffff'], mountA: 0, beam: 0, dunes: ['#efe6dc', '#f2e9df', '#f6efe7', '#faf5ef'], white: 0.35, kind: 2, pd: 0.5 }
  ];
  var LAST = RAW.length - 1;

  function norm(v) {
    if (typeof v === 'string' && v.charAt(0) === '#') return hex(v);
    if (Array.isArray(v)) return v.map(norm);
    return v;
  }
  var SCENES = RAW.map(function (r) {
    var o = {};
    for (var k in BASE) o[k] = norm(Object.prototype.hasOwnProperty.call(r, k) ? r[k] : BASE[k]);
    return o;
  });

  function blend(a, b, t) {
    if (typeof a === 'number') return a + (b - a) * t;
    var out = new Array(a.length);
    for (var i = 0; i < a.length; i++) out[i] = blend(a[i], b[i], t);
    return out;
  }
  function sceneAt(c) {
    var i = clamp(Math.floor(c), 0, LAST);
    var f = c - i;
    var t = i < LAST ? smooth(0.5, 1, f) : 0;
    var A = SCENES[i], B = SCENES[Math.min(LAST, i + 1)];
    var s = {};
    for (var k in A) s[k] = blend(A[k], B[k], t);
    s.kind = t < 0.5 ? A.kind : B.kind;
    s.idx = t < 0.5 ? i : Math.min(LAST, i + 1);
    return s;
  }

  /* ---------- state ---------- */
  var W = 0, H = 0, DPR = 1, WS = 1;
  var tops = [], heights = [], maxScroll = 1;
  var cTarget = 0.5, cS = 0.5, cW = 0.5;
  var T = 0, last = 0, camX = 0, prevCam = null, dCam = 0;
  var moving = 0, facing = 1, phase = 0;
  var S = sceneAt(0.5);
  var warm = 0, scarfLen = 0.25, found = 0, comp = 0, nc = 0;
  var ready = false, rafId = 0;
  var rings = [], particles = [], stars = [];

  function scrollY() { return window.pageYOffset || document.documentElement.scrollTop || 0; }

  function measure() {
    var y = scrollY();
    tops = []; heights = [];
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      tops.push(r.top + y);
      heights.push(Math.max(1, r.height));
    }
    var de = document.documentElement;
    maxScroll = Math.max(1, Math.max(de.scrollHeight, body.scrollHeight) - window.innerHeight);
  }

  function readC() {
    if (!tops.length) return 0.5;
    var line = scrollY() + window.innerHeight * 0.6;
    var i = 0;
    for (var k = 0; k < tops.length; k++) if (line >= tops[k]) i = k;
    return clamp(i + clamp((line - tops[i]) / heights[i]), 0, LAST + 0.999);
  }

  function resize() {
    var w = canvas.clientWidth || window.innerWidth;
    var h = canvas.clientHeight || window.innerHeight;
    var changed = w !== W || h !== H;
    W = w; H = h;
    WS = clamp(W / 1280, 0.6, 1.4);
    var dpr = window.devicePixelRatio || 1;
    DPR = Math.max(1, Math.min(dpr, 1.5, Math.sqrt(2.8e6 / Math.max(1, W * H))));
    var bw = Math.round(W * DPR), bh = Math.round(H * DPR);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    if (changed) { buildStars(); particles.length = 0; }
    measure();
  }

  /* ---------- sprites ---------- */
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  var PUFF = (function () {
    var c = makeCanvas(320, 160), g = c.getContext('2d');
    if (!g) return null;
    var r = srand(7);
    for (var i = 0; i < 14; i++) {
      var x = 70 + r() * 180, y = 68 + r() * 24, rad = 28 + r() * 32;
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'destination-in';
    var fade = g.createLinearGradient(0, 0, 0, 160);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.6, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 320, 160);
    return c;
  })();

  /* particle kinds: 0 sand, 1 snow, 2 warm motes, 3 cyan lights, 4 surf spray */
  var DOTS = ['#ffe6b8', '#ffffff', '#fff0c8', '#7af5e4', '#f6c98e'].map(function (col, k) {
    var c = makeCanvas(32, 32), g = c.getContext('2d');
    if (!g) return null;
    var rgb = hex(col), glow = k === 2 || k === 3;
    var gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, rgba(rgb, 1));
    gr.addColorStop(glow ? 0.25 : 0.45, rgba(rgb, glow ? 0.75 : 0.9));
    gr.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return c;
  });

  /* ---------- sky, stars, sun ---------- */
  function buildStars() {
    var r = srand(11);
    var n = Math.round(clamp(W * H / 9000, 60, 180));
    stars = [];
    for (var i = 0; i < n; i++) stars.push({ x: r(), y: r() * 0.62, s: 0.6 + r() * 1.3, ph: r() * TAU, sp: 0.6 + r() * 1.8 });
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgba(S.sky[0], 1));
    g.addColorStop(0.45, rgba(S.sky[1], 1));
    g.addColorStop(0.72, rgba(S.sky[2], 1));
    g.addColorStop(1, rgba(S.sky[2], 1));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawStars() {
    if (S.stars <= 0.01) return;
    var span = W + 40;
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      var a = S.stars * (0.55 + 0.45 * Math.sin(T * st.sp + st.ph)) * (1 - st.y * 0.9);
      if (a <= 0.02) continue;
      var x = mod(st.x * span - camX * 0.02, span) - 20;
      ctx.fillStyle = rgba([255, 247, 236], a);
      ctx.fillRect(x, st.y * H, st.s, st.s);
    }
  }

  function drawSun() {
    if (S.sunA <= 0.01) return;
    var x = S.sunAt[0] * W, y = S.sunAt[1] * H, R = S.sunAt[2] * Math.max(W, H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, rgba(S.sun, 0.5 * S.sunA));
    g.addColorStop(0.25, rgba(S.sun, 0.2 * S.sunA));
    g.addColorStop(1, rgba(S.sun, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.fillStyle = rgba(mix(S.sun, WHITE, 0.5), 0.9 * S.sunA);
    ctx.beginPath(); ctx.arc(x, y, 0.045 * Math.min(W, H), 0, TAU); ctx.fill();
  }

  /* ---------- the mountain and its beam ---------- */
  var MOUNT = [[-0.5, 0], [-0.43, 0.05], [-0.36, 0.13], [-0.3, 0.22], [-0.24, 0.3], [-0.2, 0.34], [-0.15, 0.45],
    [-0.11, 0.55], [-0.07, 0.66], [-0.035, 0.8], [-0.005, 0.93], [0.02, 1], [0.05, 0.92], [0.08, 0.95],
    [0.11, 0.84], [0.15, 0.7], [0.2, 0.58], [0.24, 0.52], [0.28, 0.44], [0.34, 0.31], [0.4, 0.19], [0.45, 0.09], [0.5, 0]];
  var RIDGE = [[0.02, 1], [0.04, 0.8], [0.03, 0.6], [0.06, 0.4], [0.05, 0.22], [0.09, 0]];

  function mountGeom() {
    return {
      w: Math.min(Math.max(0.62 * W, 0.55 * H), 1.05 * H) * S.mScale,
      h: 0.36 * H * S.mScale,
      by: H * (0.69 + 0.8 * S.ground),
      mx: W * (W < 700 ? 0.56 : 0.68 - 0.022 * cW)
    };
  }
  function mp(m, p) { return [m.mx + p[0] * m.w, m.by - p[1] * m.h]; }

  function drawMountain() {
    if (S.mountA <= 0.01) return;
    var m = mountGeom(), i, p;
    var haze = mix(S.sky[2], S.sky[1], 0.3);
    var top = m.by - m.h * 1.3;
    ctx.save();
    ctx.globalAlpha = S.mountA;
    ctx.beginPath();
    ctx.moveTo(mp(m, MOUNT[0])[0], H);
    for (i = 0; i < MOUNT.length; i++) { p = mp(m, MOUNT[i]); ctx.lineTo(p[0], p[1]); }
    ctx.lineTo(mp(m, MOUNT[MOUNT.length - 1])[0], H);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, m.by - m.h, 0, m.by);
    g.addColorStop(0, rgba(S.mount[1], 1));
    g.addColorStop(1, rgba(mix(S.mount[1], haze, 0.6), 1));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    var sl = 1 - (0.18 + 0.3 * S.snow), r = srand(5);
    ctx.beginPath();
    ctx.moveTo(m.mx - 0.55 * m.w, top);
    for (i = 0; i <= 18; i++) {
      var dy = (i % 2 ? 0.035 : -0.025) + (r() - 0.5) * 0.03;
      ctx.lineTo(m.mx + (-0.55 + 1.1 * i / 18) * m.w, m.by - m.h * (sl + dy));
    }
    ctx.lineTo(m.mx + 0.55 * m.w, top);
    ctx.closePath();
    ctx.fillStyle = rgba(mix(WHITE, S.mount[1], 0.35), 0.92);
    ctx.fill();

    ctx.beginPath();
    p = mp(m, RIDGE[0]);
    ctx.moveTo(p[0], top);
    for (i = 0; i < RIDGE.length; i++) { p = mp(m, RIDGE[i]); ctx.lineTo(p[0], p[1]); }
    ctx.lineTo(p[0], H);
    ctx.lineTo(m.mx + 0.6 * m.w, H);
    ctx.lineTo(m.mx + 0.6 * m.w, top);
    ctx.closePath();
    ctx.fillStyle = rgba(S.mount[0], 0.38);
    ctx.fill();
    ctx.restore();
  }

  function drawBeam() {
    var a = S.beam * S.mountA;
    if (a <= 0.01) return;
    var n = mp(mountGeom(), [0.05, 0.92]);
    var pulse = 1 + 0.08 * Math.sin(1.3 * T);
    var half = (10 + 8 * WS) * pulse / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createLinearGradient(0, n[1], 0, 0);
    g.addColorStop(0, rgba([255, 250, 235], 0.75 * a));
    g.addColorStop(1, rgba([255, 250, 235], 0.08 * a));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(n[0] - 2, n[1]);
    ctx.lineTo(n[0] + 2, n[1]);
    ctx.lineTo(n[0] + half, 0);
    ctx.lineTo(n[0] - half, 0);
    ctx.closePath();
    ctx.fill();
    var R = 46 * WS * pulse;
    var rg = ctx.createRadialGradient(n[0], n[1], 0, n[0], n[1], R);
    rg.addColorStop(0, rgba([255, 248, 230], 0.8 * a));
    rg.addColorStop(1, rgba([255, 248, 230], 0));
    ctx.fillStyle = rg;
    ctx.fillRect(n[0] - R, n[1] - R, 2 * R, 2 * R);
    ctx.restore();
  }

  /* ---------- clouds ---------- */
  var CLOUDS_BACK = [], CLOUDS_FRONT = [];
  (function () {
    var r = srand(23), i;
    for (i = 0; i < 7; i++) CLOUDS_BACK.push({ x0: r(), y: 0.5 + r() * 0.26, s: 0.8 + r() * 0.8, v: 0.6 + r() * 0.8 });
    for (i = 0; i < 4; i++) CLOUDS_FRONT.push({ x0: r(), y: 0.84 + r() * 0.14, s: 1.6 + r() * 0.8, v: 0.8 + r() * 0.8 });
  })();

  function drawClouds(list, par, alpha) {
    if (alpha <= 0.01 || !PUFF) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var w = 416 * c.s * WS, h = w / 2;
      var margin = w / 2 + 10, span = W + 2 * margin;
      var x = mod(c.x0 * span - camX * par - 6 * T * c.v, span) - margin;
      ctx.drawImage(PUFF, x - w / 2, c.y * H - h * 0.55, w, h);
    }
    ctx.restore();
  }

  /* ---------- dunes ---------- */
  var LAYERS = [
    { par: 0.12, base: 0.665, amp: 0.035, wl: 520, ph: 0.6, gs: 0.35, haze: 0.3 },
    { par: 0.28, base: 0.715, amp: 0.05, wl: 700, ph: 2.1, gs: 0.5, haze: 0.16 },
    { par: 0.55, base: 0.785, amp: 0.065, wl: 920, ph: 4.0, gs: 0.7, haze: 0.06 },
    { par: 1, base: 0.885, amp: 0.085, wl: 1180, ph: 5.3, gs: 0.9, haze: 0 }
  ];

  function surfY(li, x) {
    var L = LAYERS[li];
    var k = TAU / (L.wl * WS);
    var wx = x + camX * L.par;
    var th = k * wx + L.ph;
    var crest = Math.pow(1 - Math.abs(Math.sin(th + 0.4 * Math.sin(2 * th))), 1.6);
    var swell = 0.5 + 0.5 * Math.sin(0.37 * k * wx + 2.3 * L.ph);
    var y = (L.base + S.ground * L.gs) * H - L.amp * H * (0.78 * crest + 0.22 * swell);
    if (li === 3 && BR.a > 0) y += BR.a * 0.3 * H * (1 - smooth(0.36 * BR.span, 0.5 * BR.span, Math.abs(x - BR.bx)));
    return y;
  }

  function drawDune(li) {
    var L = LAYERS[li];
    var col = mix(S.dunes[li], S.sky[2], L.haze * (1 - S.dark));
    var n = Math.ceil(W / 6), pts = new Array(n + 1), top = H, i;
    for (i = 0; i <= n; i++) { pts[i] = surfY(li, i * W / n); if (pts[i] < top) top = pts[i]; }
    if (top >= H) return;
    ctx.beginPath();
    ctx.moveTo(0, H + 2);
    for (i = 0; i <= n; i++) ctx.lineTo(i * W / n, pts[i]);
    ctx.lineTo(W, H + 2);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, rgba(mix(col, S.crest, 0.14), 1));
    g.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.16), 1));
    ctx.fillStyle = g;
    ctx.fill();
    var sa = 0.18 * S.sunA * (1 - S.dark);
    if (li > 0 && sa > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var sg = ctx.createLinearGradient(0, top, 0, top + 0.08 * H);
      sg.addColorStop(0, rgba(S.crest, sa));
      sg.addColorStop(1, rgba(S.crest, 0));
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(0, pts[0]);
    for (i = 1; i <= n; i++) ctx.lineTo(i * W / n, pts[i]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = rgba(S.crest, 0.28 + 0.04 * li);
    ctx.stroke();
  }

  /* ---------- sparkles on the sand ---------- */
  var SPARKS = [];
  (function () {
    var r = srand(31);
    for (var i = 0; i < 70; i++) SPARKS.push({ u: r(), d: r(), ph: r() * TAU, sp: 1.5 + r() * 2.5, li: i % 2 ? 3 : 2 });
  })();

  function drawSparkles(li) {
    var base = S.spark * (1 - S.dark);
    if (base <= 0.01) return;
    var par = LAYERS[li].par, span = W + 40;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#fff6dc';
    for (var i = 0; i < SPARKS.length; i++) {
      var p = SPARKS[i];
      if (p.li !== li) continue;
      var a = base * Math.pow(Math.max(0, Math.sin(p.sp * T + p.ph)), 8);
      if (a < 0.02) continue;
      var x = mod(p.u * 3 * span - camX * par, span) - 20;
      var y = surfY(li, x) + 4 + p.d * 0.1 * H;
      var s = (4 + 4 * Math.min(1, a)) * WS;
      ctx.globalAlpha = Math.min(1, a);
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y);
      ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y);
      ctx.quadraticCurveTo(x, y, x, y - s);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- ruins: old code half-buried in the sand ---------- */
  var STONES = [[-260, 34, 120, -0.05, '</>'], [-170, 26, 78, 0.08, '01'], [-40, 40, 150, 0.02, '{ }'],
    [60, 24, 64, -0.12, '=>'], [150, 30, 100, 0.06, '( )'], [250, 22, 52, -0.18, '01']];
  var CRIMSON = [184, 50, 43], GOLD = [242, 196, 109], TRIM = [226, 178, 90];

  function drawRuins() {
    var a = 1 - smooth(0.7, 1.15, Math.abs(cW - 2.45));
    if (a <= 0.01) return;
    var sc = WS * clamp(H / 820, 0.7, 1.2);
    var col = mix(S.dunes[2], INK, 0.35);
    var shift = (2.45 - cW) * 495 * WS;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 ' + Math.max(9, Math.round(12 * sc)) + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    for (var i = 0; i < STONES.length; i++) {
      var st = STONES[i];
      var cx = W / 2 + st[0] * WS + shift;
      var w = st[1] * sc, h = st[2] * sc;
      if (cx < -3 * w - 60 * sc || cx > W + 3 * w) continue;
      ctx.save();
      ctx.translate(cx, surfY(2, cx) + 0.02 * H);
      ctx.rotate(st[3]);
      if (i === 2) {
        ctx.beginPath();
        ctx.moveTo(w * 0.3, -h * 0.95);
        var j, u, bw = 48 * sc, bh = 16 * sc;
        for (j = 0; j <= 8; j++) { u = j / 8; ctx.lineTo(w * 0.3 + u * bw, -h * 0.95 + Math.sin(T * 3 + u * 5) * 4 * sc * u); }
        for (j = 8; j >= 0; j--) { u = j / 8; ctx.lineTo(w * 0.3 + u * bw, -h * 0.95 + bh * (1 - 0.4 * u) + Math.sin(T * 3 + u * 5) * 4 * sc * u); }
        ctx.closePath();
        ctx.fillStyle = rgba(CRIMSON, 0.95);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(-w / 2, 0);
      ctx.lineTo(-w * 0.36, -h);
      ctx.lineTo(w * 0.36, -h * 0.97);
      ctx.lineTo(w / 2, 0);
      ctx.closePath();
      ctx.fillStyle = rgba(col, 1);
      ctx.fill();
      ctx.fillStyle = rgba(GOLD, 0.9);
      ctx.fillText(st[4], 0, -h * 0.62);
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------- the bridge, built plank by plank ---------- */
  var BR = { bx: 0, a: 0, span: 0 };
  function updateBridge() {
    BR.bx = W / 2 + (3.45 - cW) * 900 * WS;
    BR.a = 1 - smooth(0.75, 1.2, Math.abs(cW - 3.45));
    BR.span = Math.min(0.62 * W, 640 * WS + 120);
  }
  function bridgeEnds() {
    var hx = 0.53 * BR.span, xl = BR.bx - hx, xr = BR.bx + hx;
    return { xl: xl, xr: xr, yl: surfY(3, xl), yr: surfY(3, xr) };
  }
  function deckAt(e, x) {
    var u = (x - e.xl) / (e.xr - e.xl);
    return { u: u, y: lerp(e.yl, e.yr, u) + 0.03 * H * 4 * u * (1 - u) };
  }
  function groundAt(x) {
    if (BR.a > 0.01) {
      var d = deckAt(bridgeEnds(), x);
      if (d.u >= 0 && d.u <= 1) return d.y;
    }
    return surfY(3, x);
  }

  function drawBridge() {
    if (BR.a <= 0.01) return;
    var e = bridgeEnds();
    if (e.xr < -60 || e.xl > W + 60) return;
    var th = 0.14 * H, tw = 14 * WS, i, u, x, d;
    var post = mix(S.dunes[3], INK, 0.45);
    var tl = e.yl - th, tr = e.yr - th;
    var cxm = (e.xl + e.xr) / 2, cym = (tl + tr) / 2 + 2 * 0.08 * H;
    ctx.save();
    ctx.globalAlpha = BR.a;
    ctx.strokeStyle = rgba(post, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(e.xl, tl); ctx.quadraticCurveTo(cxm, cym, e.xr, tr); ctx.stroke();
    ctx.lineWidth = 1;
    for (i = 1; i < 16; i++) {
      u = i / 16;
      x = lerp(e.xl, e.xr, u);
      ctx.beginPath();
      ctx.moveTo(x, (1 - u) * (1 - u) * tl + 2 * (1 - u) * u * cym + u * u * tr);
      ctx.lineTo(x, deckAt(e, x).y);
      ctx.stroke();
    }
    [[e.xl, e.yl], [e.xr, e.yr]].forEach(function (p) {
      ctx.fillStyle = rgba(post, 1);
      ctx.beginPath();
      ctx.moveTo(p[0] - tw, p[1] + 8);
      ctx.lineTo(p[0] - tw * 0.6, p[1] - th);
      ctx.lineTo(p[0] + tw * 0.6, p[1] - th);
      ctx.lineTo(p[0] + tw, p[1] + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rgba(TRIM, 0.95);
      ctx.fillRect(p[0] - tw * 0.7, p[1] - th - 4, tw * 1.4, 4);
    });
    var built = clamp((cW - 2.9) / 0.55) * 16;
    var nb = Math.floor(built), frac = built - nb, pw = (e.xr - e.xl) / 16;
    for (i = 0; i < 16; i++) {
      var pa = 1, drop = 0;
      if (i >= nb) {
        if (i === nb && frac > 0.01) { pa = frac; drop = (1 - frac) * 40; } else continue;
      }
      var x0 = e.xl + i * pw + 1, x1 = x0 + pw - 2;
      var y0 = deckAt(e, x0).y - drop, y1 = deckAt(e, x1).y - drop;
      ctx.globalAlpha = BR.a * pa;
      ctx.fillStyle = rgba(i % 2 ? TRIM : CRIMSON, 1);
      ctx.beginPath();
      ctx.moveTo(x0, y0 - 3); ctx.lineTo(x1, y1 - 3); ctx.lineTo(x1, y1 + 4); ctx.lineTo(x0, y0 + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- cloth ribbons ---------- */
  var RIBBONS = [];
  (function () {
    var r = srand(41);
    for (var i = 0; i < 6; i++) RIBBONS.push({ x0: r(), y: 0.22 + r() * 0.38, v: 40 + r() * 50, len: 90 + r() * 80, w: 7 + r() * 5, ph: r() * TAU });
  })();

  function drawRibbons() {
    var al = S.rib * 0.9;
    if (al <= 0.01) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < RIBBONS.length; i++) {
      var rb = RIBBONS[i], len = rb.len * WS, span = W + 2 * len;
      var hx = mod(rb.x0 * span - camX * 0.6 - T * rb.v, span) - len;
      var pts = [], s;
      for (s = 0; s <= 14; s++) {
        var u = s / 14;
        pts.push([hx + u * len, rb.y * H + Math.sin(T * 2.2 + rb.ph + u * 4.2) * 10 * WS * (0.3 + u)]);
      }
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? rgba(GOLD, 1) : rgba(CRIMSON, 1);
        for (s = 1; s < pts.length; s++) {
          var t = s / 14;
          ctx.globalAlpha = al * (1 - 0.6 * t);
          ctx.lineWidth = pass ? Math.max(1, rb.w * 0.22 * (1 - 0.7 * t)) : rb.w * (1 - 0.7 * t);
          ctx.beginPath(); ctx.moveTo(pts[s - 1][0], pts[s - 1][1]); ctx.lineTo(pts[s][0], pts[s][1]); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  /* ---------- the searchlight in the deep ---------- */
  function drawSearchlight() {
    var a = smooth(4.6, 5, cW) * (1 - smooth(5.75, 6, cW));
    if (a <= 0.01) return;
    var ox = 0.92 * W, oy = -0.05 * H, ang = 0.62 * Math.PI + 0.32 * Math.sin(0.32 * T), sp = 0.085;
    var L = Math.sqrt(W * W + H * H) * 1.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(ox, oy, 0, ox, oy, L);
    g.addColorStop(0, rgba([255, 236, 200], 0.22 * a));
    g.addColorStop(0.6, rgba([255, 236, 200], 0.12 * a));
    g.addColorStop(1, rgba([255, 236, 200], 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(ang - sp) * L, oy + Math.sin(ang - sp) * L);
    ctx.lineTo(ox + Math.cos(ang + sp) * L, oy + Math.sin(ang + sp) * L);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ---------- particles ---------- */
  var sprayAcc = 0;
  function newParticle(kind) {
    var z = 0.35 + Math.random() * 0.85;
    var p = { k: kind, z: z, x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, a: 0, life: 0, s: 1, ph: Math.random() * TAU };
    if (kind === 0) { p.y = H * (0.4 + Math.random() * 0.6); p.s = (1 + Math.random() * 1.6) * z; }
    else if (kind === 1) p.s = (1.4 + Math.random() * 2.2) * z;
    else if (kind === 2) p.s = (2 + Math.random() * 3) * z;
    else p.s = (1.6 + Math.random() * 2.6) * z;
    return p;
  }

  function updateParticles(dt) {
    if (reduced) { particles.length = 0; return; }
    var max = Math.round(clamp(W * H / 7000, 50, 170) * S.pd), kind = S.kind, live = 0, i, p;
    for (i = 0; i < particles.length; i++) if (particles[i].k === kind) live++;
    for (i = 0; i < Math.min(6, max - live); i++) particles.push(newParticle(kind));
    var wind = -(20 + 120 * S.wind), seen = 0;
    for (i = particles.length - 1; i >= 0; i--) {
      p = particles[i];
      if (p.k === 4) {
        p.life -= dt;
        p.vy += 260 * dt;
        p.x += p.vx * dt - dCam * p.z;
        p.y += p.vy * dt;
        p.a = clamp(p.life / 0.6) * 0.85;
        if (p.life <= 0) particles.splice(i, 1);
        continue;
      }
      var target = 0;
      if (p.k === kind) { if (seen < max) target = 1; seen++; }
      p.a += (target - p.a) * Math.min(1, dt * 1.5);
      if (!target && p.a < 0.02) { particles.splice(i, 1); continue; }
      var z = p.z;
      if (p.k === 0) { p.vx = wind * z; p.vy = Math.sin(T * 1.7 + p.ph) * 6 * z; }
      else if (p.k === 1) { p.vx = wind * 0.7 * z; p.vy = (28 + 36 * z) * (1 + 0.5 * S.wind); }
      else if (p.k === 2) { p.vx = wind * 0.15 * z + Math.sin(T * 0.8 + p.ph) * 6; p.vy = -(8 + 16 * z); }
      else { p.vx = Math.sin(T * 0.5 + p.ph) * 8 * z; p.vy = Math.cos(T * 0.4 + p.ph) * 6 * z - 3; }
      p.x += p.vx * dt - dCam * z;
      p.y += p.vy * dt;
      if (p.x < -20) p.x += W + 40; else if (p.x > W + 20) p.x -= W + 40;
      if (p.y > H + 20) p.y -= H + 40; else if (p.y < -20) p.y += H + 40;
    }
  }

  function emitSpray(dt, fx, fy) {
    if (reduced || S.surf <= 0.01) return;
    sprayAcc += dt * 90 * S.surf * Math.min(1, moving);
    while (sprayAcc >= 1) {
      sprayAcc -= 1;
      if (particles.length > 280) continue;
      var z = 0.6 + Math.random() * 0.6;
      particles.push({ k: 4, z: z, x: fx - facing * 6, y: fy, vx: -facing * (40 + Math.random() * 90),
        vy: -(50 + Math.random() * 90), a: 0.85, life: 0.5 + Math.random() * 0.4, s: (1.5 + Math.random() * 2) * z, ph: 0 });
    }
  }

  function drawParticles() {
    if (!particles.length) return;
    ctx.save();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i], img = DOTS[p.k];
      if (!img || p.a <= 0.01) continue;
      var glow = p.k === 2 || p.k === 3;
      ctx.globalCompositeOperation = glow ? 'lighter' : 'source-over';
      ctx.globalAlpha = Math.min(1, p.a * (glow ? 0.6 + 0.4 * Math.sin(T * 2 + p.ph) : 1) * (p.k === 0 ? 0.7 : 0.9));
      var s = p.s * (glow ? 4 : 2.6);
      ctx.drawImage(img, p.x - s, p.y - s, s * 2, s * 2);
    }
    ctx.restore();
  }

  /* ---------- full-screen washes ---------- */
  function drawWhiteout() {
    var flash = smooth(7.55, 7.95, cW) * (1 - smooth(8.05, 8.5, cW)) * 0.92;
    var a = Math.max(S.white, flash);
    if (a <= 0.01) return;
    ctx.fillStyle = rgba([255, 253, 249], a);
    ctx.fillRect(0, 0, W, H);
  }

  function edgeWash(col, a, inner) {
    var R = Math.sqrt(W * W + H * H) * 0.62;
    var g = ctx.createRadialGradient(W / 2, H * 0.48, R * inner, W / 2, H * 0.48, R);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(1, rgba(col, a));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  function drawVignette() {
    var a = (0.18 + 0.4 * S.dark) * clamp(1 - 2.5 * S.white);
    if (a > 0.01) edgeWash([5, 3, 12], a, 0.35);
  }
  function drawFrost() {
    var a = 0.6 * S.frost * (1 - 0.75 * warm) * (1 - 0.25 * comp);
    if (a > 0.01) edgeWash([235, 242, 255], a, 0.45);
  }

  /* ---------- the cloaked figures ---------- */
  function drawFigure(x, y, h, o) {
    var gait = o.gait || 0, fly = o.fly || 0, mv = clamp((o.moving || 0) + fly);
    var ph = o.phase || 0, k;
    if (o.shadow > 0.01) {
      ctx.fillStyle = rgba(INK, 0.22 * o.shadow);
      ctx.beginPath();
      ctx.ellipse(x, o.gy, 0.24 * h, 0.045 * h, 0, 0, TAU);
      ctx.fill();
    }
    var bob = -Math.abs(Math.sin(ph)) * 0.02 * h * gait;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(o.dir || 1, 1);
    ctx.rotate(o.tilt || 0);

    var glow = (0.15 + 0.5 * (o.warm || 0)) * 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var ag = ctx.createRadialGradient(0, -0.55 * h, 0, 0, -0.55 * h, 1.1 * h);
    ag.addColorStop(0, rgba([255, 226, 160], glow));
    ag.addColorStop(1, rgba([255, 226, 160], 0));
    ctx.fillStyle = ag;
    ctx.fillRect(-1.1 * h, -1.65 * h, 2.2 * h, 2.2 * h);
    ctx.restore();

    var len = o.scarfLen * 1.6 * h, stp = 0.07 * h, n = Math.max(2, Math.round(len / stp));
    var base = lerp(Math.PI - 1.25, Math.PI - 0.1, mv);
    var px = 0, py = -0.7 * h, pts = [[px, py]];
    for (k = 1; k <= n; k++) {
      var ang = base + Math.sin(T * 3 + k * 0.6) * (0.12 + 0.1 * mv) * Math.min(1, k / 3);
      px += Math.cos(ang) * stp;
      py += Math.sin(ang) * stp;
      pts.push([px, py]);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(o.scarf, 1);
    for (k = 1; k < pts.length; k++) {
      ctx.lineWidth = lerp(0.06 * h, 0.02 * h, k / pts.length);
      ctx.beginPath(); ctx.moveTo(pts[k - 1][0], pts[k - 1][1]); ctx.lineTo(pts[k][0], pts[k][1]); ctx.stroke();
    }
    var gr = 0.018 * h, ga = 0.5 * Math.max(o.warm || 0, 0.6 * (o.dark || 0));
    for (k = 3; k < pts.length; k += 3) {
      if (ga > 0.01) {
        ctx.fillStyle = rgba(o.gold, ga);
        ctx.beginPath(); ctx.arc(pts[k][0], pts[k][1], gr * 3, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = rgba(o.gold, 1);
      ctx.fillRect(pts[k][0] - gr, pts[k][1] - gr, gr * 2, gr * 2);
    }

    ctx.strokeStyle = rgba(mix(o.robe, [20, 12, 18], 0.7), 1);
    ctx.lineWidth = Math.max(1.5, 0.035 * h);
    [1, -1].forEach(function (sgn) {
      var a = sgn * 0.34 * Math.sin(ph) * gait - 0.7 * fly;
      ctx.beginPath();
      ctx.moveTo(0, -0.3 * h);
      ctx.lineTo(Math.sin(a) * 0.3 * h, -0.3 * h + Math.cos(a) * 0.3 * h);
      ctx.stroke();
    });

    var sway = Math.sin(ph) * 0.02 * h * gait - 0.05 * h * fly - 0.03 * h * mv;
    ctx.beginPath();
    ctx.moveTo(-0.07 * h, -h);
    ctx.quadraticCurveTo(0.1 * h, -0.93 * h, 0.12 * h, -0.8 * h);
    ctx.lineTo(0.09 * h, -0.68 * h);
    ctx.lineTo(0.21 * h + sway, -0.27 * h);
    for (k = 1; k <= 5; k++) ctx.lineTo(lerp(0.21 * h, -0.21 * h, k / 5) + sway, -0.27 * h + (k % 2 ? 0.035 * h : 0));
    ctx.quadraticCurveTo(-0.13 * h, -0.76 * h, -0.07 * h, -h);
    ctx.closePath();
    var rg = ctx.createLinearGradient(-0.22 * h, 0, 0.22 * h, 0);
    rg.addColorStop(0, rgba(mix(o.robe, [10, 5, 10], 0.3), 1));
    rg.addColorStop(0.55, rgba(o.robe, 1));
    rg.addColorStop(1, rgba(mix(o.robe, WHITE, 0.1), 1));
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = rgba(o.trim, 1);
    ctx.fillRect(-0.3 * h, -0.37 * h, 0.6 * h, 0.04 * h);
    ctx.strokeStyle = rgba(o.trim, 0.9);
    ctx.lineWidth = Math.max(1, 0.012 * h);
    ctx.beginPath();
    for (k = 0; k <= 8; k++) {
      var zx = -0.3 * h + k * 0.075 * h, zy = k % 2 ? -0.39 * h : -0.42 * h;
      if (k) ctx.lineTo(zx, zy); else ctx.moveTo(zx, zy);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba([24, 14, 22], 1);
    ctx.beginPath(); ctx.ellipse(0.06 * h, -0.79 * h, 0.045 * h, 0.06 * h, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba([255, 240, 220], 0.9);
    ctx.fillRect(0.065 * h, -0.8 * h, 0.03 * h, Math.max(1, 0.008 * h));
    ctx.restore();
  }

  var travY0 = null, travTilt = 0, compY = null;
  var RED = hex('#a92f2a'), CREAM = [246, 239, 230], ROBE_W = hex('#f4ede4');
  var TRIM_T = hex('#e2b25a'), TRIM_C = hex('#d6a548'), SCARF = hex('#b8322b'), SGOLD = hex('#f2c46d');

  function drawCharacters(dt) {
    var h = clamp(0.085 * H, 46, 86), fly = S.fly;
    var x = W / 2, g = groundAt(x);
    if (travY0 === null || reduced) travY0 = g;
    else travY0 += (g - travY0) * Math.min(1, dt * 20);
    var y = lerp(travY0, 0.56 * H + 0.012 * H * Math.sin(T * 1.6), fly);
    var slope = (groundAt(x + 6) - groundAt(x - 6)) / 12;
    var tiltT = facing * Math.atan(slope) * S.surf + 0.14 * S.frost + 0.25 * fly;
    travTilt += (tiltT - travTilt) * Math.min(1, dt * 8);
    var gait = reduced ? 0 : Math.min(1, moving) * (1 - S.surf) * (1 - fly);
    var pos = { t: [x, y, h], c: null, n: null };

    if (comp > 0.01) {
      var cx = lerp(-80, W / 2 - h * lerp(0.9, 0.5, S.frost), comp);
      var cg = groundAt(cx);
      var ty = lerp(cg, 0.52 * H + 0.012 * H * Math.sin(T * 1.6 + 1.3), fly);
      if (compY === null || reduced) compY = ty; else compY += (ty - compY) * Math.min(1, dt * 12);
      drawFigure(cx, compY, h, { dir: facing, tilt: travTilt, robe: ROBE_W, trim: TRIM_C, scarf: SCARF, gold: SGOLD,
        scarfLen: 0.9, warm: warm, gait: gait, phase: phase + 1.6, fly: fly,
        moving: moving, dark: S.dark, shadow: 1 - fly, gy: cg });
      pos.c = [cx, compY, h];
    }

    var robe = mix(RED, CREAM, smooth(7.85, 8.35, cW));
    robe = mix(robe, S.sky[1], S.dark * 0.45);
    drawFigure(x, y, h, { dir: facing, tilt: travTilt, robe: robe, trim: TRIM_T, scarf: SCARF, gold: SGOLD, scarfLen: scarfLen,
      warm: warm, gait: gait, phase: phase, fly: fly, moving: moving, dark: S.dark, shadow: 1 - fly, gy: travY0 });

    if (nc > 0.01) {
      var nh = h * 0.82, nx = lerp(W + 80, W / 2 + 1.6 * h, nc), ng = groundAt(nx);
      var nWalk = reduced || nc >= 0.99 ? 0 : Math.min(1, moving);
      drawFigure(nx, ng, nh, { dir: nWalk > 0.05 && facing < 0 ? 1 : -1, tilt: 0, robe: RED, trim: TRIM_T, scarf: SCARF, gold: SGOLD,
        scarfLen: 0.2, warm: warm, gait: nWalk, phase: phase + 0.8, fly: 0, moving: nWalk, dark: 0, shadow: 1, gy: ng });
      pos.n = [nx, ng, nh];
    }
    if (S.surf > 0.01) emitSpray(dt, x, travY0);
    return pos;
  }

  /* ---------- chirps ---------- */
  function addRing(who) { rings.push({ who: who, t: 0 }); }

  function drawRings(dt, pos) {
    if (!rings.length) return;
    ctx.save();
    for (var i = rings.length - 1; i >= 0; i--) {
      var r = rings[i];
      r.t += dt;
      if (r.t >= 1.1) { rings.splice(i, 1); continue; }
      var p = pos[r.who];
      if (!p) continue;
      var u = r.t / 1.1, cx = p[0], cy = p[1] - 1.15 * p[2];
      var rad = reduced ? 26 : 10 + 70 * (1 - (1 - u) * (1 - u));
      ctx.strokeStyle = rgba([255, 230, 170], 0.8 * (1 - u));
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba([255, 230, 170], 0.9 * (1 - u));
      ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 4, cy); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx - 4, cy); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  var lastChirp = 0;
  function ringButton() {
    if (!chirpBtn) return;
    chirpBtn.classList.remove('is-ringing');
    void chirpBtn.offsetWidth;
    chirpBtn.classList.add('is-ringing');
  }
  function chirp() {
    var now = performance.now();
    if (now - lastChirp < 260) return;
    lastChirp = now;
    addRing('t');
    warm = 1;
    chime(659.25);
    ringButton();
    setTimeout(function () { if (comp > 0.5) { addRing('c'); chime(784); kick(); } }, 420);
    setTimeout(function () { if (nc > 0.5) { addRing('n'); chime(987.77); kick(); } }, 760);
    kick();
  }

  /* ---------- sound: soft wind plus chimes, off until asked ---------- */
  var audio = null, soundOn = false;
  function initAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ac = new AC(), len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), lastV = 0, i;
    for (i = 0; i < len; i++) { lastV = (lastV + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = lastV * 3.5; }
    var drift = d[len - 1] - d[0];
    for (i = 0; i < len; i++) d[i] -= drift * i / len;
    var src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    var bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.7;
    var windGain = ac.createGain();
    windGain.gain.value = 0.05 + 0.12 * S.wind;
    var master = ac.createGain();
    master.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(master); master.connect(ac.destination);
    src.start();
    return { ac: ac, windGain: windGain, master: master, lastWind: -1 };
  }
  function setSound(on) {
    soundOn = on;
    if (soundBtn) soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    try {
      if (on && !audio) audio = initAudio();
      if (!audio) return;
      if (on && audio.ac.state === 'suspended') {
        var resumed = audio.ac.resume();
        if (resumed && resumed.catch) resumed.catch(function () { /* audio is optional */ });
      }
      var g = audio.master.gain, now = audio.ac.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(on ? 1 : 0, now + 0.6);
    } catch (e) { audio = null; }
  }
  function chime(freq) {
    if (!soundOn || !audio) return;
    try {
      var ac = audio.ac, t = ac.currentTime;
      [[1, 0.16], [1.5, 0.05], [2, 0.04]].forEach(function (pt) {
        var osc = ac.createOscillator(), g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * pt[0];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(pt[1], t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
        osc.connect(g); g.connect(audio.master);
        osc.start(t);
        osc.stop(t + 1.25);
      });
    } catch (e) { /* audio is optional */ }
  }
  function updateWind() {
    if (!audio || !soundOn) return;
    var v = 0.05 + 0.12 * S.wind * (1 - S.dark * 0.6);
    if (Math.abs(v - audio.lastWind) > 0.005) {
      try { audio.windGain.gain.setTargetAtTime(v, audio.ac.currentTime, 0.3); audio.lastWind = v; } catch (e) { /* ignore */ }
    }
  }

  /* ---------- UI: progress, tone, map, glyphs, toasts ---------- */
  var NAMES = ['', 'Foundations', 'Craft', 'Courage', 'Play', 'Clarity', 'Community', 'Flight', 'Peace'];
  var foundFlags = [], companionToast = false;
  var ui = { p: -1, tone: '', active: -1 };
  var toastQ = [], toastBusy = false;

  function toast(msg) {
    if (!toastEl) return;
    toastQ.push(msg);
    if (!toastBusy) nextToast();
  }
  function nextToast() {
    var msg = toastQ.shift();
    if (!msg) { toastBusy = false; return; }
    toastBusy = true;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    setTimeout(function () {
      toastEl.classList.remove('is-visible');
      setTimeout(nextToast, 400);
    }, 2600);
  }

  function updateUI() {
    var p = clamp(scrollY() / maxScroll);
    if (progress && Math.abs(p - ui.p) > 0.0005) { progress.style.setProperty('--p', p.toFixed(4)); ui.p = p; }
    var i = clamp(Math.floor(cS), 0, LAST), f = cS - i;
    var tone = tones[Math.min(LAST, f >= 0.75 ? i + 1 : i)] || 'light';
    if (tone !== ui.tone) { body.setAttribute('data-ui', tone); ui.tone = tone; }
    var act = clamp(Math.floor(cTarget), 0, LAST);
    if (act !== ui.active) {
      mapLinks.forEach(function (a, k) {
        a.classList.toggle('is-active', k === act);
        if (k === act) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      });
      ui.active = act;
    }
    for (var k = 1; k <= LAST; k++) {
      if (foundFlags[k] || cTarget < k + 0.3) continue;
      foundFlags[k] = true;
      found++;
      if (mapLinks[k]) mapLinks[k].classList.add('is-found');
      if (ready) toast(found === 1 ? NAMES[k] + ' · your scarf grows' : NAMES[k] + ' · ' + found + ' glyphs found · your scarf grows');
    }
    if (!companionToast && cTarget >= 3.5) {
      companionToast = true;
      if (ready) toast(coarse ? 'A companion has joined you. Tap the chirp button to call.' : 'A companion has joined you. Press C to chirp.');
    }
  }

  /* ---------- in-page navigation ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    var el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    measure();
    window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY()), behavior: reduced ? 'auto' : 'smooth' });
    var head = el.querySelector('h1, h2');
    if (head) {
      head.setAttribute('tabindex', '-1');
      try { head.focus({ preventScroll: true }); } catch (err) { head.focus(); }
    }
    try { history.replaceState(null, '', '#' + id); } catch (err) { /* file:// or sandboxed */ }
  });

  /* ---------- listeners ---------- */
  window.addEventListener('scroll', function () { cTarget = readC(); kick(); }, { passive: true });
  window.addEventListener('resize', function () { resize(); cTarget = readC(); kick(); });
  function remeasure() { measure(); cTarget = readC(); kick(); }
  var story = document.getElementById('story');
  if (story && window.ResizeObserver) new ResizeObserver(remeasure).observe(story);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure, function () {});
  function onMotionChange() {
    reduced = !!(mqReduced && mqReduced.matches);
    particles.length = 0;
    travY0 = null;
    compY = null;
    kick();
  }
  if (mqReduced) {
    if (mqReduced.addEventListener) mqReduced.addEventListener('change', onMotionChange);
    else if (mqReduced.addListener) mqReduced.addListener(onMotionChange);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (audio) try { audio.ac.suspend(); } catch (e) { /* ignore */ }
    } else {
      if (audio && soundOn) try { audio.ac.resume(); } catch (e) { /* ignore */ }
      last = 0;
      kick();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'c' && e.key !== 'C') return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    chirp();
  });
  if (chirpBtn) chirpBtn.addEventListener('click', chirp);
  if (soundBtn) soundBtn.addEventListener('click', function () { setSound(!soundOn); });

  /* ---------- simulation and rendering ---------- */
  function step(dt) {
    if (reduced) {
      cS = cTarget;
      var i = clamp(Math.floor(cS), 0, LAST), f = cS - i, j = Math.min(LAST, f >= 0.75 ? i + 1 : i);
      cW = j + (j === LAST ? 0.65 : 0.45);
      moving = 0;
      particles.length = 0;
    } else {
      cS += (cTarget - cS) * (1 - Math.exp(-5 * dt));
      if (Math.abs(cTarget - cS) < 1e-4) cS = cTarget;
      cW = cS;
      T += dt;
    }
    S = sceneAt(cW);
    comp = smooth(3.15, 3.5, cW);
    nc = smooth(8.25, 8.6, cW);
    camX = cW * 900 * WS;
    dCam = prevCam === null ? 0 : camX - prevCam;
    prevCam = camX;
    if (!reduced) {
      moving = Math.min(1.6, moving * Math.pow(0.12, dt) + Math.abs(dCam) / 90);
      if (Math.abs(dCam) > 0.05) facing = dCam > 0 ? 1 : -1;
      phase += dt * 9 * Math.min(1, moving) * (1 - 0.45 * S.frost);
    }
    warm = Math.max(0, warm - dt / 5);
    scarfLen += (0.25 + 0.1 * found - scarfLen) * Math.min(1, dt * 2);
    updateBridge();
    updateParticles(dt);
    updateWind();
    updateUI();
  }

  function render(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawSky();
    drawStars();
    drawSun();
    drawMountain();
    drawBeam();
    drawClouds(CLOUDS_BACK, 0.18, S.cloud);
    drawDune(0);
    drawDune(1);
    drawRuins();
    drawDune(2);
    drawSparkles(2);
    drawRibbons();
    drawDune(3);
    drawSparkles(3);
    drawBridge();
    drawSearchlight();
    drawParticles();
    drawClouds(CLOUDS_FRONT, 1.15, (S.cloud - 0.5) * 2);
    drawWhiteout();
    var pos = drawCharacters(dt);
    drawRings(dt, pos);
    drawVignette();
    drawFrost();
  }

  function frame(now) {
    rafId = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    step(dt);
    render(dt);
    if (!reduced || rings.length || warm > 0 || Math.abs(cS - cTarget) > 0.001) kick();
    else last = 0;
  }

  function kick() { if (!rafId) rafId = requestAnimationFrame(frame); }

  /* ---------- go ---------- */
  resize();
  cTarget = cS = readC();
  kick();
  setTimeout(function () { ready = true; }, 700);
})();
