// The desk renderer for the reading room.
//
// Paper lies on a tilted desk seen through a perspective camera. Everything
// is drawn into one canvas at the screen's own pixel density, every frame
// that changes, so text and edges are rasterised at the size they appear:
// zooming in on a passage redraws it sharp instead of enlarging a bitmap.
// Text on a tilted card is set line by line, each line with the transform
// that maps its baseline onto the projected paper, so it follows the
// perspective of the card it sits on.
//
// The module holds no application state. The room hands it a scene (cards,
// stacks, a lamp, a drop zone) and anchors for threads; it hands back where
// each quoted passage landed on screen and what lies under the pointer.

export const NIGHT = {
  desk: ['#1c1d21', '#121316', '#09090b'],
  paper: '#ecebe5', paperLit: '#f6f4ee', paperShade: '#d9d6cc',
  edge: '#cfcbc0', edgeDark: '#a9a498', layer: 'rgba(60,55,45,.22)',
  hair: 'rgba(20,20,24,.18)',
  ink: '#1c1c21', inkSoft: '#4c4c55', meta: '#76767f', bar: 'rgba(28,28,33,.16)',
  tone: {ok: '#6f9fe6', pending: '#e3a64c', warn: '#e3a64c', bad: '#e2675a', found: '#5fbf8b', focus: '#9cc0ff'},
  lamp: 'rgba(255,236,204,', drop: 'rgba(236,235,229,', shadow: .62, glow: 'rgba(255,255,255,.045)'
};

// The same desk by day: pale wood-free surface, white paper, softer shadows.
export const DAY = {
  desk: ['#f6f5f1', '#ebe9e2', '#dcd9cf'],
  paper: '#fcfbf8', paperLit: '#ffffff', paperShade: '#f1efe8',
  edge: '#e2ded4', edgeDark: '#c8c3b6', layer: 'rgba(60,55,45,.18)',
  hair: 'rgba(20,20,24,.16)',
  ink: '#1c1c21', inkSoft: '#55555e', meta: '#7a7a83', bar: 'rgba(28,28,33,.14)',
  tone: {ok: '#3f74c9', pending: '#c98a2c', warn: '#c98a2c', bad: '#c9503f', found: '#3f9a68', focus: '#3f74c9'},
  lamp: 'rgba(255,196,120,', drop: 'rgba(28,28,33,', shadow: .26, glow: 'rgba(255,255,255,.5)'
};

export const FONTS = {
  title: '600 {s}px "Instrument Sans", Arial, sans-serif',
  meta: '400 {s}px "IBM Plex Mono", ui-monospace, monospace',
  body: '400 {s}px "Source Serif 4", Georgia, serif',
  display: '400 {s}px "Source Serif 4", Georgia, serif'
};
const font = (kind, size) => FONTS[kind].replace('{s}', String(Math.round(size * 100) / 100));

// ── camera ────────────────────────────────────────────────────────────
// World: x right, y toward the viewer, z up, in CSS pixels at zoom 1.
export function makeCamera(v) {
  const t = v.tilt * Math.PI / 180, r = v.turn * Math.PI / 180;
  const ct = Math.cos(t), st = Math.sin(t), cr = Math.cos(r), sr = Math.sin(r);
  const P = v.perspective || 2200, z = v.zoom;
  const cam = {
    v, P, z, cx: v.cx, cy: v.cy,
    project(x, y, h = 0) {
      const dx = x - v.fx, dy = y - v.fy;
      const px = dx * cr - dy * sr, py = dx * sr + dy * cr;
      const X = px * z, Y = (py * ct - h * st) * z, Z = (-py * st - h * ct) * z;
      const k = P / Math.max(60, P + Z);
      return [v.cx + X * k, v.cy + Y * k, k];
    },
    // The desk point at height h under a screen point.
    unproject(sx, sy, h = 0) {
      const us = sx - v.cx, ws = sy - v.cy;
      const py = (ws * P - ws * z * h * ct + z * P * h * st) / (z * P * ct + ws * z * st);
      const Z = z * (-py * st - h * ct);
      const px = us * (P + Z) / (z * P);
      const dx = px * cr + py * sr, dy = -px * sr + py * cr;
      return [dx + v.fx, dy + v.fy];
    }
  };
  return cam;
}

// ── text layout ───────────────────────────────────────────────────────
// Words wrapped to a width with a measuring context; marks keep their
// character ranges so highlights land on the right words.
const measureCache = new Map();
export function layoutText(measure, segments, width, size, lineHeight) {
  // The probe width changes when a web font finishes loading, so a layout
  // measured with the fallback face is never reused with the real one.
  const probe = measure('Hamburgefontsiv 0123', size);
  const key = JSON.stringify([segments.map(s => [s.text, s.claims || null]), width, size, probe]);
  if (measureCache.has(key)) return measureCache.get(key);
  const space = measure(' ', size), lines = [];
  let line = {runs: [], width: 0};
  segments.forEach((seg, si) => {
    for (const m of String(seg.text).matchAll(/\S+/g)) {
      const bare = m[0], w = measure(bare, size), gap = line.runs.length ? space : 0;
      if (line.runs.length && line.width + gap + w > width) { lines.push(line); line = {runs: [], width: 0}; }
      const x = line.width + (line.runs.length ? space : 0), last = line.runs[line.runs.length - 1];
      if (last && last.seg === si) { last.text += ' ' + bare; last.width = x + w - last.x; }
      else line.runs.push({text: bare, seg: si, x, width: w});
      line.width = x + w;
    }
  });
  if (line.runs.length) lines.push(line);
  const out = {lines, lineHeight: size * lineHeight, size};
  if (measureCache.size > 600) measureCache.clear();
  measureCache.set(key, out);
  return out;
}

// ── springs ───────────────────────────────────────────────────────────
// Critically damped, so motion settles without overshoot or wobble.
export function spring(value) { return {v: value, to: value, vel: 0}; }
function stepSpring(s, dt, stiffness = 120) {
  const w = Math.sqrt(stiffness), d = s.v - s.to;
  const a = -w * w * d - 2 * w * s.vel;
  s.vel += a * dt; s.v += s.vel * dt;
  if (Math.abs(s.v - s.to) < 0.0005 && Math.abs(s.vel) < 0.0005) { s.v = s.to; s.vel = 0; return false; }
  return true;
}

// ── renderer ──────────────────────────────────────────────────────────
export function createDesk(canvas, {theme: initialTheme = NIGHT, reduced = () => false, onFrame = null} = {}) {
  let theme = initialTheme;
  const ctx = canvas.getContext('2d', {alpha: false});
  const mctx = document.createElement('canvas').getContext('2d');
  const measure = (text, size, kind = 'body') => { mctx.font = font(kind, size); return mctx.measureText(text).width; };
  const view = {tilt: spring(50), turn: spring(-3), zoom: spring(1), fx: spring(0), fy: spring(0)};
  const items = new Map();
  let scene = {cards: [], lamp: null, drop: null, threads: [], focus: null};
  let size = {w: 1, h: 1, dpr: 1}, raf = 0, last = 0, marks = [], cardBoxes = [], camera = null, hover = null;
  const animating = new Set();

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 5);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === size.w && h === size.h && dpr === size.dpr) return;
    size = {w, h, dpr};
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    wake();
  }

  const litOf = card => card.dim === true ? 0 : typeof card.dim === 'number' ? 1 - card.dim : 1;
  function item(card) {
    let it = items.get(card.id);
    if (!it) {
      const enter = card.enterFrom || {x: card.x, y: card.y, z: card.z ?? 0};
      it = {x: spring(enter.x), y: spring(enter.y), z: spring(enter.z ?? 0), r: spring(card.r || 0), a: spring(reduced() ? 1 : 0), lift: spring(0), lit: spring(litOf(card))};
      items.set(card.id, it);
    }
    it.x.to = card.x; it.y.to = card.y; it.z.to = card.z ?? 0; it.r.to = card.r || 0; it.a.to = 1;
    it.lift.to = hover === card.id && card.liftable !== false ? 7 : 0;
    it.lit.to = litOf(card);
    return it;
  }

  function setScene(next) {
    scene = {cards: [], threads: [], ...next};
    const keep = new Set(scene.cards.map(c => c.id));
    for (const id of [...items.keys()]) if (!keep.has(id)) items.delete(id);
    for (const c of scene.cards) item(c);
    if (reduced()) for (const it of items.values()) for (const s of Object.values(it)) { s.v = s.to; s.vel = 0; }
    wake();
  }

  function setView(v, {animate = true} = {}) {
    for (const k of Object.keys(view)) if (v[k] != null) { view[k].to = v[k]; if (!animate || reduced()) { view[k].v = v[k]; view[k].vel = 0; } }
    wake();
  }
  const getView = () => Object.fromEntries(Object.entries(view).map(([k, s]) => [k, s.to]));

  function camNow() {
    return makeCamera({tilt: view.tilt.v, turn: view.turn.v, zoom: view.zoom.v, fx: view.fx.v, fy: view.fy.v, cx: size.w / 2, cy: size.h * (scene.originY ?? .52), perspective: 2200});
  }

  // The zoom and centre that show these world boxes inside a screen rect.
  function fit(boxes, rect, {tilt = view.tilt.to, turn = view.turn.to, max = 3.2, min = .25} = {}) {
    if (!boxes.length) return null;
    const minX = Math.min(...boxes.map(b => b.x)), maxX = Math.max(...boxes.map(b => b.x + b.w));
    const minY = Math.min(...boxes.map(b => b.y)), maxY = Math.max(...boxes.map(b => b.y + b.h));
    const fx = (minX + maxX) / 2, fy = (minY + maxY) / 2;
    let zoom = 1;
    for (let i = 0; i < 6; i++) {
      const cam = makeCamera({tilt, turn, zoom, fx, fy, cx: size.w / 2, cy: size.h * (scene.originY ?? .52), perspective: 2200});
      const pts = [[minX, minY], [maxX, minY], [minX, maxY], [maxX, maxY]].map(([x, y]) => cam.project(x, y));
      const w = Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0]));
      const h = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
      zoom *= Math.min(rect.w / Math.max(1, w), rect.h / Math.max(1, h));
      zoom = Math.max(min, Math.min(max, zoom));
    }
    // Shift the centre so the fitted boxes sit in the middle of the rect.
    const cam = makeCamera({tilt, turn, zoom, fx, fy, cx: size.w / 2, cy: size.h * (scene.originY ?? .52), perspective: 2200});
    const pts = [[minX, minY], [maxX, minY], [minX, maxY], [maxX, maxY]].map(([x, y]) => cam.project(x, y));
    const mx = (Math.min(...pts.map(p => p[0])) + Math.max(...pts.map(p => p[0]))) / 2;
    const my = (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2;
    const [ax, ay] = cam.unproject(mx - (rect.x + rect.w / 2) + size.w / 2, my - (rect.y + rect.h / 2) + size.h * (scene.originY ?? .52));
    return {zoom, fx: fx + (ax - fx), fy: fy + (ay - fy), tilt, turn};
  }

  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function frame(now) {
    raf = 0;
    const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000)); last = now;
    let moving = false;
    for (const s of Object.values(view)) if (stepSpring(s, dt, 90)) moving = true;
    for (const it of items.values()) for (const [k, s] of Object.entries(it)) if (stepSpring(s, dt, k === 'a' ? 60 : k === 'lift' ? 260 : 110)) moving = true;
    for (const t of scene.threads) if (t.drawn == null || t.drawn < 1) { t.drawn = Math.min(1, (t.drawn ?? 0) + (reduced() ? 1 : dt * 1.9)); moving = true; }
    draw(now);
    onFrame?.();
    if (moving || animating.size) raf = requestAnimationFrame(frame);
  }

  // ── drawing ──
  function paperQuad(cam, it, card, h) {
    const cos = Math.cos(it.r.v * Math.PI / 180), sin = Math.sin(it.r.v * Math.PI / 180);
    const ox = it.x.v, oy = it.y.v;
    const local = (u, v) => [ox + u * cos - v * sin, oy + u * sin + v * cos];
    const P = (u, v, hh = h) => { const [x, y] = local(u, v); return cam.project(x, y, hh); };
    return {P, local};
  }

  function poly(points) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }
  const area = pts => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

  function drawDesk(cam) {
    const {w, h} = size;
    const g = ctx.createRadialGradient(w * .5, h * .46, 0, w * .5, h * .46, Math.hypot(w, h) * .62);
    g.addColorStop(0, theme.desk[0]); g.addColorStop(.5, theme.desk[1]); g.addColorStop(1, theme.desk[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // light falling on the near half of the desk
    const [lx, ly, lk] = cam.project(view.fx.v, view.fy.v + 180);
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * .55 * lk);
    glow.addColorStop(0, theme.glow); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  }

  function drawLamp(cam) {
    const lamp = scene.lamp; if (!lamp) return;
    const rx0 = lamp.rx ?? lamp.r, ry0 = lamp.ry ?? lamp.r;
    const [x, y] = cam.project(lamp.x, lamp.y), [xr] = cam.project(lamp.x + rx0, lamp.y), [, yr] = cam.project(lamp.x, lamp.y + ry0);
    const rx = Math.abs(xr - x), ry = Math.abs(yr - y);
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, theme.lamp + '.30)'); g.addColorStop(.6, theme.lamp + '.14)'); g.addColorStop(.92, theme.lamp + '.03)'); g.addColorStop(1, theme.lamp + '0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawDrop(cam) {
    const d = scene.drop; if (!d) return;
    const c = [[d.x, d.y], [d.x + d.w, d.y], [d.x + d.w, d.y + d.h], [d.x, d.y + d.h]].map(([x, y]) => cam.project(x, y));
    poly(c); ctx.fillStyle = theme.drop + (d.active ? '.07)' : '.025)'); ctx.fill();
    ctx.setLineDash([6, 6]); ctx.lineWidth = d.active ? 1.4 : 1; ctx.strokeStyle = theme.drop + (d.active ? '.55)' : '.28)'); ctx.stroke(); ctx.setLineDash([]);
    const lines = [[d.label, 'display', 30, theme.drop + '.86)'], [d.sub, 'meta', 11, theme.drop + '.45)']];
    let v = d.h / 2 - 18;
    for (const [text, kind, s, fill] of lines) {
      if (!text) continue;
      mctx.font = font(kind, s); const tw = mctx.measureText(text).width;
      textAffine(cam, (u, vv) => [d.x + u, d.y + vv], d.w / 2 - tw / 2, v, tw, s, 0);
      ctx.font = font(kind, s); ctx.fillStyle = fill; ctx.fillText(text, 0, s * .8);
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      v += s + 14;
    }
  }

  // Map a line box in some local plane onto the screen.
  function textAffine(cam, local, u, v, width, height, h) {
    const p0 = cam.project(...local(u, v), h), p1 = cam.project(...local(u + width, v), h), p2 = cam.project(...local(u, v + height), h);
    const ax = (p1[0] - p0[0]) / width, ay = (p1[1] - p0[1]) / width, bx = (p2[0] - p0[0]) / height, by = (p2[1] - p0[1]) / height;
    ctx.setTransform(size.dpr * ax, size.dpr * ay, size.dpr * bx, size.dpr * by, size.dpr * p0[0], size.dpr * p0[1]);
    return {p0, p1, p2, scale: Math.hypot(ax, ay)};
  }

  function drawCard(cam, card, it) {
    const lift = it.lift.v, base = it.z.v + lift, th = card.thickness ?? 3, top = base + th;
    const {P, local} = paperQuad(cam, it, card, top);
    const W = card.w, H = card.h, alpha = Math.max(0, Math.min(1, it.a.v));
    if (alpha < .01) return;
    ctx.globalAlpha = alpha;
    // shadow on the desk, softer and further off as the paper rises
    const sOff = 6 + base * .9, blur = (10 + base * 1.6) * cam.z;
    const S = (u, v) => { const [x, y] = local(u, v); return cam.project(x + sOff * .3, y + sOff, 0); };
    const sh = [S(0, 0), S(W, 0), S(W, H), S(0, H)];
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.shadowColor = 'rgba(0,0,0,' + (theme.shadow * alpha) + ')'; ctx.shadowBlur = blur * size.dpr; ctx.shadowOffsetX = 100000;
    ctx.beginPath(); sh.forEach((p, i) => { const x = p[0] * size.dpr - 100000, y = p[1] * size.dpr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath();
    ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    // sides: whichever faces the camera, with paper layers on a stack
    const B = (u, v) => P(u, v, base), T = (u, v) => P(u, v, top);
    const faces = [[T(0, H), T(W, H), B(W, H), B(0, H)], [T(W, 0), T(W, H), B(W, H), B(W, 0)], [T(0, 0), T(0, H), B(0, H), B(0, 0)], [T(W, 0), T(0, 0), B(0, 0), B(W, 0)]];
    for (const f of faces) {
      if (area(f) <= 0) continue;
      poly(f);
      const g = ctx.createLinearGradient(f[0][0], f[0][1], f[3][0], f[3][1]);
      g.addColorStop(0, theme.edge); g.addColorStop(1, theme.edgeDark);
      ctx.fillStyle = g; ctx.fill();
      const layers = Math.min(60, Math.floor(th / 2.2));
      if (layers > 1) {
        ctx.strokeStyle = theme.layer; ctx.lineWidth = .5;
        for (let i = 1; i < layers; i++) {
          const k = i / layers;
          ctx.beginPath(); ctx.moveTo(f[0][0] + (f[3][0] - f[0][0]) * k, f[0][1] + (f[3][1] - f[0][1]) * k); ctx.lineTo(f[1][0] + (f[2][0] - f[1][0]) * k, f[1][1] + (f[2][1] - f[1][1]) * k); ctx.stroke();
        }
      }
    }
    // the face of the paper
    const face = [T(0, 0), T(W, 0), T(W, H), T(0, H)];
    poly(face);
    const lit = it.lit.v;
    const g = ctx.createLinearGradient(face[0][0], face[0][1], face[3][0], face[3][1]);
    g.addColorStop(0, card.kind === 'sheet' ? '#f4f2ec' : theme.paperLit); g.addColorStop(1, theme.paperShade);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = .6; ctx.strokeStyle = theme.hair; ctx.stroke();
    const scale = Math.hypot(face[1][0] - face[0][0], face[1][1] - face[0][1]) / W;
    cardBoxes.push({id: card.id, card, face, base, top, it});
    drawCardText(cam, card, it, top, scale);
    if (lit < .999) { poly(face); ctx.fillStyle = theme === NIGHT ? 'rgba(8,8,10,' + ((1 - lit) * .55) + ')' : 'rgba(225,222,213,' + ((1 - lit) * .6) + ')'; ctx.fill(); }
    if (card.note) drawNote(cam, card, it, top);
    if (card.selected) { poly(face); ctx.lineWidth = 1.2; ctx.strokeStyle = theme.tone.focus; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  function drawCardText(cam, card, it, top, scale) {
    const cos = Math.cos(it.r.v * Math.PI / 180), sin = Math.sin(it.r.v * Math.PI / 180);
    const local = (u, v) => [it.x.v + u * cos - v * sin, it.y.v + u * sin + v * cos];
    const pad = card.pad ?? 18, W = card.w - pad * 2;
    const titleSize = card.titleSize ?? 11.5, metaSize = 9;
    let v = pad - 2;
    if (card.title) {
      const tiny = titleSize * scale < 3.2;
      textAffine(cam, local, pad, v, W, titleSize * 1.3, top);
      if (tiny) { ctx.fillStyle = theme.bar; ctx.fillRect(0, 2, Math.min(W * .55, measure(card.title, titleSize, 'title')), titleSize * .7); }
      else {
        ctx.font = font('title', titleSize); ctx.fillStyle = theme.ink; ctx.textBaseline = 'alphabetic';
        ctx.fillText(card.title, 0, titleSize);
        if (card.meta) { ctx.font = font('meta', metaSize); ctx.fillStyle = theme.meta; const mw = measure(card.meta, metaSize, 'meta'); ctx.fillText(card.meta, W - mw, titleSize); }
      }
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      v += titleSize * 1.3 + 9;
      textAffine(cam, local, pad, v - 5, W, 1, top); ctx.fillStyle = theme.hair; ctx.fillRect(0, 0, W, .6); ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    }
    if (!card.body) return;
    const bodySize = card.bodySize ?? 14.5, lh = card.lineHeight ?? 1.5;
    const layout = layoutText((t, s) => measure(t, s, card.bodyKind || 'body'), card.body, W, bodySize, lh);
    const maxLines = Math.max(1, Math.floor((card.h - v - pad + 4) / layout.lineHeight));
    const tiny = bodySize * scale < 3.4;
    layout.lines.slice(0, maxLines).forEach((line, li) => {
      const y = v + li * layout.lineHeight;
      const tr = textAffine(cam, local, pad, y, W, layout.lineHeight, top);
      for (const run of line.runs) {
        const seg = card.body[run.seg];
        const tone = seg.claims?.length ? (seg.tone || 'ok') : null;
        const dim = scene.focus && seg.claims && !seg.claims.includes(scene.focus);
        if (tone && !tiny) {
          const col = theme.tone[tone] || theme.tone.ok;
          ctx.fillStyle = hexA(col, dim ? .08 : seg.missing ? 0 : .2); ctx.fillRect(run.x - 1.5, layout.lineHeight * .16, run.width + 3, layout.lineHeight * .72);
          ctx.fillStyle = hexA(col, dim ? .3 : .95); ctx.fillRect(run.x - 1.5, layout.lineHeight * .86, run.width + 3, .9);
          if (!dim) {
            const toScreen = (u, vv) => [tr.p0[0] + (tr.p1[0] - tr.p0[0]) * (u / W) + (tr.p2[0] - tr.p0[0]) * (vv / layout.lineHeight), tr.p0[1] + (tr.p1[1] - tr.p0[1]) * (u / W) + (tr.p2[1] - tr.p0[1]) * (vv / layout.lineHeight)];
            for (const claim of seg.claims) if (!marks.some(m => m.claim === claim && m.card === card.id)) marks.push({claim, card: card.id, tone, a: toScreen(run.x - 2, layout.lineHeight * .55), b: toScreen(run.x + run.width + 2, layout.lineHeight * .55), face: cardBoxes[cardBoxes.length - 1]?.face});
          }
        }
        if (tiny) { ctx.fillStyle = tone ? hexA(theme.tone[tone] || theme.tone.ok, .5) : theme.bar; ctx.fillRect(run.x, layout.lineHeight * .38, run.width, layout.lineHeight * .26); continue; }
        ctx.font = font(card.bodyKind || 'body', bodySize); ctx.fillStyle = dim ? theme.inkSoft : theme.ink;
        ctx.fillText(run.text, run.x, layout.lineHeight * .72);
      }
      if (card.caret && li === Math.min(maxLines, layout.lines.length) - 1 && !tiny && Math.floor(performance.now() / 530) % 2 === 0) {
        ctx.fillStyle = theme.tone.pending; ctx.fillRect(line.width + 2, layout.lineHeight * .18, 1.4, layout.lineHeight * .66);
      }
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    });
    if (card.caret) animating.add('caret');
  }

  // A small label set on the paper itself: a missing quote, a count.
  function drawNote(cam, card, it, top) {
    const cos = Math.cos(it.r.v * Math.PI / 180), sin = Math.sin(it.r.v * Math.PI / 180);
    const local = (u, v) => [it.x.v + u * cos - v * sin, it.y.v + u * sin + v * cos];
    const n = card.note, s = 9.5, pad = card.pad ?? 18;
    mctx.font = font('meta', s); const tw = mctx.measureText(n.text).width;
    const u = n.align === 'right' ? card.w - pad - tw - 14 : pad, v = card.h - pad - s - 2;
    textAffine(cam, local, u - 8, v - 6, tw + 22, s + 12, top);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = hexA(theme.tone[n.tone] || theme.tone.bad, .8); ctx.lineWidth = .8; ctx.strokeRect(0, 0, tw + 22, s + 12); ctx.setLineDash([]);
    ctx.font = font('meta', s); ctx.fillStyle = theme.tone[n.tone] || theme.tone.bad; ctx.fillText(n.text, 8, s + 3);
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const a = cam.project(...local(u - 8, v), top), b = cam.project(...local(u + tw + 14, v), top);
    for (const claim of n.claims || []) marks.push({claim, card: card.id, tone: n.tone || 'bad', a: [a[0], a[1] + 6], b: [b[0], b[1] + 6], face: cardBoxes[cardBoxes.length - 1]?.face, missing: true});
  }

  // Threads from a claim's footnote down to the passage it quotes. They come
  // down outside the paper and enter at the quoted line, so they never run
  // across the text they point to.
  function drawThreads() {
    for (const t of scene.threads) {
      const m = marks.find(x => x.claim === t.claim && x.card === t.card);
      if (!m) continue;
      const [x1, y1] = t.from, [ax, ay] = m.a, [bx] = m.b;
      const face = m.face || [];
      const left = face.length ? x1 <= (Math.min(...face.map(p => p[0])) + Math.max(...face.map(p => p[0]))) / 2 : x1 < ax;
      const edgeX = face.length ? (left ? Math.min(...face.map(p => p[0])) - 6 : Math.max(...face.map(p => p[0])) + 6) : ax;
      const out = edgeX + (left ? -14 : 14), y2 = ay, endX = left ? ax : bx;
      const dy = y2 - y1;
      const path = new Path2D();
      path.moveTo(x1, y1);
      path.bezierCurveTo(x1, y1 + dy * .5, out, y2 - dy * .45, out, y2 - 10);
      path.quadraticCurveTo(out, y2, out + (left ? 10 : -10), y2);
      path.lineTo(endX, y2);
      const col = theme.tone[t.tone] || theme.tone.ok;
      const dim = scene.focus && scene.focus !== t.claim, strong = scene.focus === t.claim;
      const length = Math.abs(dy) * 1.25 + Math.abs(out - x1) + Math.abs(endX - out) + 20;
      ctx.save();
      ctx.setLineDash([length, length]); ctx.lineDashOffset = length * (1 - (t.drawn ?? 1));
      if (t.dashed) ctx.setLineDash([4, 4]);
      ctx.lineCap = 'round';
      if (!dim) { ctx.strokeStyle = hexA(col, strong ? .22 : .12); ctx.lineWidth = strong ? 5 : 3.5; ctx.stroke(path); }
      ctx.strokeStyle = hexA(col, dim ? .18 : strong ? 1 : .78); ctx.lineWidth = strong ? 1.4 : 1; ctx.stroke(path);
      ctx.restore();
      if ((t.drawn ?? 1) > .95) { ctx.beginPath(); ctx.arc(endX, y2, strong ? 3.2 : 2.5, 0, Math.PI * 2); ctx.fillStyle = hexA(col, dim ? .3 : 1); ctx.fill(); }
    }
  }

  function draw() {
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.globalAlpha = 1;
    camera = camNow();
    marks = []; cardBoxes = []; animating.delete('caret');
    drawDesk(camera);
    drawLamp(camera);
    drawDrop(camera);
    const order = scene.cards.map(c => ({c, it: items.get(c.id)})).filter(x => x.it)
      .map(x => ({...x, d: camera.project(x.it.x.v + x.c.w / 2, x.it.y.v + x.c.h / 2)[2] * 1000 + x.it.z.v + x.it.lift.v * 4}))
      .sort((a, b) => a.d - b.d);
    for (const {c, it} of order) drawCard(camera, c, it);
    drawThreads();
  }

  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    for (let i = cardBoxes.length - 1; i >= 0; i--) {
      const f = cardBoxes[i].face;
      if (inside(f, x, y)) return cardBoxes[i].card;
    }
    return null;
  }
  const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

  function deskPoint(clientX, clientY, h = 0) { const r = canvas.getBoundingClientRect(); return camNow().unproject(clientX - r.left, clientY - r.top, h); }
  function setHover(id) { if (hover === id) return; hover = id; for (const c of scene.cards) item(c); wake(); }
  function moveItem(id, x, y, z) { const it = items.get(id); if (!it) return; it.x.v = it.x.to = x; it.y.v = it.y.to = y; if (z != null) it.z.to = z; wake(); }

  const ro = new ResizeObserver(resize); ro.observe(canvas);
  resize();
  return {
    setScene, setView, getView, fit, pick, deskPoint, setHover, moveItem, wake,
    setTheme(next) { if (next && next !== theme) { theme = next; wake(); } },
    marks: () => marks, size: () => size, camera: () => camera || camNow(),
    destroy() { ro.disconnect(); cancelAnimationFrame(raf); raf = 0; }
  };
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
}
