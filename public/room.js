'use strict';
// ════════════════════════════════════════════════════════════════════
// READING ROOM
// One research task laid out as a desk: the sources the local model read
// lie on the table, the passages each claim quotes are marked on the page,
// and a thread runs from every claim to its passage. The strip along the
// bottom is the run itself, measured at the request boundary; dragging
// through it replays which sources each pass read and what it wrote.
// Nothing is estimated: what the runner did not report is not shown.
// ════════════════════════════════════════════════════════════════════
let roomModule = null;
const roomReady = import('./room-model.mjs').then(m => { roomModule = m; });
const roomState = {job: null, time: null, tilt: 50, turn: -3, focus: null, replay: 0, live: 0, model: null};
const roomReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function roomPlain(text) { return String(text).replace(/\[\[(?:[^\]|]*\|)?|\]\]/g, ''); }
function roomJob() { return deskState().jobs.find(j => j.id === roomState.job) || null; }

function roomCardHtml(file, model, slot) {
  const marks = [];
  for (const claim of model.claims) for (const q of claim.quotes) if (q.source === file.id && q.found) marks.push({excerpt: q.excerpt, claim: claim.label});
  const win = roomModule.excerptWindow(file.text, marks, slot.front ? 520 : 300);
  const tone = (labels) => { const c = model.claims.find(x => labels.includes(x.label)); return c ? c.status.tone : 'pending'; };
  const words = (file.text.match(/\S+/g) || []).length;
  return '<article class="room-card' + (slot.front ? ' is-front' : '') + '" data-source="' + esc(file.id) + '" style="--x:' + slot.x + '%;--y:' + slot.y + '%;--w:' + slot.w + '%;--r:' + slot.r + 'deg">' +
    '<i class="room-edge room-edge-b"></i><i class="room-edge room-edge-r"></i>' +
    '<header><b>' + esc(file.name.replace(/\.(md|markdown|txt)$/i, '')) + '</b><small>' + words.toLocaleString() + ' words</small></header>' +
    '<p>' + (win.clippedStart ? '… ' : '') + win.segments.map(s => s.claims ? '<mark data-claims="' + esc(s.claims.join(' ')) + '" data-tone="' + tone(s.claims) + '">' + esc(roomPlain(s.text)) + '</mark>' : esc(roomPlain(s.text))).join('') + (win.clippedEnd ? ' …' : '') + '</p></article>';
}

function roomSlots(count) {
  const front = Math.min(3, count), back = Math.min(3, Math.max(0, count - 3));
  const slots = [];
  const frontX = front === 1 ? [36] : front === 2 ? [18, 52] : [6, 37, 68];
  for (let i = 0; i < front; i++) slots.push({x: frontX[i], y: 44, w: 28, r: [-2.2, .6, 1.8][i] ?? 0, front: true});
  const backX = back === 1 ? [12] : back === 2 ? [8, 32] : [6, 28, 50];
  for (let i = 0; i < back; i++) slots.push({x: backX[i], y: 8, w: 19, r: [-4, 2.5, -1][i], front: false});
  return slots;
}

function roomScene(model) {
  const shown = model.sources.slice(0, 6), more = model.sources.length - shown.length;
  const slots = roomSlots(shown.length);
  return '<div class="room-stage" id="room-stage" tabindex="0" aria-label="Desk. Drag or use the arrow keys to tilt and turn it."><div class="room-table" id="room-table">' +
    shown.map((file, i) => roomCardHtml(file, model, slots[i])).join('') +
    (more > 0 ? '<div class="room-stack" style="--x:4%;--y:-14%;--h:' + Math.min(60, 6 + more * 3) + 'px"><span>' + more + ' more source' + (more === 1 ? '' : 's') + '</span></div>' : '') +
    '<article class="room-sheet" id="room-sheet"><i class="room-edge room-edge-b"></i><i class="room-edge room-edge-r"></i><header><b id="room-sheet-title">Draft</b><small id="room-sheet-meta"></small></header><pre id="room-sheet-text"></pre></article>' +
    '</div></div>';
}

function roomClaimsHtml(model) {
  if (!model.claims.length) {
    const note = model.draft ? 'The draft is waiting for claim review. Reviewed claims and their quoted passages appear here.' : model.passes.some(p => p.output) ? 'The run has not saved a draft yet.' : 'Claims appear here after the run, once you review the draft.';
    return '<p class="room-quiet">' + esc(note) + '</p>';
  }
  return '<ol class="room-claim-list">' + model.claims.map(c => '<li data-claim="' + esc(c.label) + '" data-tone="' + c.status.tone + '" tabindex="0"><span class="room-claim-id">' + esc(c.label) + '</span><span class="room-claim-text">' + esc(c.text) + '</span>' +
    c.quotes.map((q, k) => '<span class="room-foot" data-foot="' + esc(c.label) + '-' + k + '" title="' + esc(q.found ? 'Quoted from ' + (model.sources.find(s => s.id === q.source)?.name || 'a source') : 'This quote is no longer in its source') + '">' + (k + 1) + '</span>').join('') +
    '<small>' + esc(c.status.label) + '</small></li>').join('') + '</ol>';
}

function roomTimelineHtml(model) {
  if (!model.measured) return '<div class="room-timeline is-empty"><span>No measured passes yet. Start this task from Research with a local model connected; each pass is timed when it runs.</span></div>';
  const span = Math.max(1, model.end - model.start);
  return '<div class="room-timeline"><div class="room-track" id="room-track" role="slider" tabindex="0" aria-label="Replay the run" aria-valuemin="0" aria-valuemax="' + Math.round(span / 1000) + '">' +
    model.passes.filter(p => p.started != null).map(p => '<span class="room-seg" data-pass="' + p.index + '" style="--a:' + ((p.started - model.start) / span * 100) + '%;--b:' + ((p.duration || 0) / span * 100) + '%"><em>Pass ' + (p.index + 1) + '</em></span>').join('') +
    '<i class="room-head" id="room-head"></i></div><div class="room-time"><b id="room-clock"></b><button data-room="replay" id="room-replay">Replay</button></div></div>';
}

function renderRoom() {
  ensureStudio(); applyAppearance();
  document.body.classList.remove('mindspace', 'knowledge-mode', 'studio', 'immersive', 'model-library-page', 'research-desk-page', 'notes-page');
  const host = $('#content');
  if (!roomModule || typeof deskState !== 'function') { host.innerHTML = '<p class="room-loading" role="status">Opening the reading room…</p>'; roomReady.then(() => { if (page === 'Room') render(); }); return; }
  const job = roomJob();
  if (!job) { page = 'Research'; render(); return; }
  const model = roomModule.roomModel({job, files: data.files, traces: data.runTraces || []});
  roomState.model = model;
  if (roomState.time == null || roomState.time > (model.end ?? 0) || roomState.time < (model.start ?? 0)) roomState.time = model.end;
  const model0 = data.models.find(m => m.id === job.model);
  host.innerHTML = '<main class="room" id="room" data-tone="night"><header class="room-bar"><b class="reading-brand">' + brandMark() + '<span>Agenetic</span></b>' +
    '<span class="room-crumb">' + esc(activeSpace().name) + '</span><span class="room-rule"></span><h1>' + esc(job.question) + '</h1>' +
    '<span class="room-meta">' + esc(model0 ? model0.name : 'No model selected') + ' · on this device</span><button data-room="back">Research</button></header>' +
    '<section class="room-claims"><p class="room-passline" id="room-passline"></p>' + roomClaimsHtml(model) + '</section>' +
    roomScene(model) + '<svg class="room-threads" id="room-threads" aria-hidden="true"></svg>' +
    '<footer class="room-instruments"><div class="room-gauge"><span>Context sent</span><b id="room-context">–</b><i class="room-bar-meter"><i id="room-context-bar"></i></i></div>' +
    '<div class="room-gauge"><span>Written</span><b id="room-written">–</b><small id="room-rate"></small></div>' +
    '<div class="room-gauge"><span>Sources read</span><b id="room-read">–</b></div>' + roomTimelineHtml(model) + '</footer></main>';
  roomApplyView();
  roomPaint();
  clearInterval(roomState.live);
  if (model.running) roomState.live = setInterval(() => { if (page !== 'Room') { clearInterval(roomState.live); return; } roomState.time = null; render(); }, 1000);
}

function roomApplyView() {
  const table = $('#room-table');
  if (table) table.style.transform = 'rotateX(' + roomState.tilt + 'deg) rotateZ(' + roomState.turn + 'deg)';
}

function roomPaint() {
  const model = roomState.model, root = $('#room');
  if (!model || !root) return;
  const at = roomModule.stateAt(model, roomState.time);
  root.dataset.phase = at.phase;
  const pass = at.pass != null ? model.passes[at.pass] : null;
  const reading = new Set(at.phase === 'pass' && pass ? pass.sources : []);
  root.querySelectorAll('.room-card').forEach(card => {
    card.classList.toggle('is-reading', reading.has(card.dataset.source));
  });
  const clock = roomModule.clock;
  const line = $('#room-passline');
  if (line) {
    const found = model.claims.reduce((n, c) => n + c.quotes.filter(q => q.found).length, 0), quotes = model.claims.reduce((n, c) => n + c.quotes.length, 0);
    line.textContent = at.phase === 'before' ? (model.measured ? 'Before the run' : model.status === 'queued' ? 'Queued' : 'Not run yet') + ' · ' + model.sources.length + ' sources on the desk'
      : at.phase === 'pass' ? 'Pass ' + (at.pass + 1) + ' · ' + pass.stage + (pass.running ? ' · running for ' + clock(pass.duration) : ' · ' + clock(at.progress * pass.duration) + ' of ' + clock(pass.duration))
      : at.phase === 'gap' ? 'Between passes'
      : (model.measured ? 'Run finished in ' + clock(model.end - model.start) + ' · ' : '') + model.claims.length + ' claim' + (model.claims.length === 1 ? '' : 's') + (quotes ? ' · ' + found + ' of ' + quotes + ' quotes still in their sources' : '');
  }
  const sheetPass = at.phase === 'pass' || at.phase === 'gap' ? pass : model.passes.slice().reverse().find(p => p.output);
  const title = $('#room-sheet-title'), meta = $('#room-sheet-meta'), text = $('#room-sheet-text');
  if (text) {
    const full = sheetPass?.output || '';
    const shown = at.phase === 'pass' && sheetPass === pass && !pass.running ? full.slice(0, Math.round(full.length * at.progress)) : full;
    title.textContent = sheetPass ? sheetPass.stage : 'Draft';
    meta.textContent = sheetPass?.running ? 'Waiting for the model' : full ? full.length.toLocaleString() + ' characters' : 'Nothing written yet';
    text.textContent = shown.slice(0, 1400) + (shown.length > 1400 ? '…' : '');
  }
  const gaugePass = pass || model.passes.slice().reverse().find(p => p.started != null) || null;
  const max = Math.max(1, ...model.passes.map(p => p.contextChars || 0));
  $('#room-context').textContent = gaugePass?.contextChars != null ? gaugePass.contextChars.toLocaleString() + ' characters' : '–';
  $('#room-context-bar').style.width = gaugePass?.contextChars != null ? (gaugePass.contextChars / max * 100) + '%' : '0';
  const written = gaugePass && gaugePass.outputChars != null && !gaugePass.running;
  $('#room-written').textContent = written ? gaugePass.outputChars.toLocaleString() + ' characters' + (gaugePass.duration ? ' in ' + clock(gaugePass.duration) : '') : gaugePass?.running ? 'Writing' : '–';
  $('#room-rate').textContent = written && gaugePass.duration ? (gaugePass.outputChars / (gaugePass.duration / 1000)).toFixed(1) + ' characters a second, measured' : '';
  $('#room-read').textContent = gaugePass ? gaugePass.sources.filter(id => model.sources.some(s => s.id === id)).length + ' of ' + model.sources.length : '–';
  const head = $('#room-head'), track = $('#room-track');
  if (head && model.measured) {
    const span = Math.max(1, model.end - model.start), f = Math.min(1, Math.max(0, ((roomState.time ?? model.end) - model.start) / span));
    head.style.left = (f * 100) + '%';
    track.setAttribute('aria-valuenow', String(Math.round(f * span / 1000)));
    track.setAttribute('aria-valuetext', clock(f * span) + ' of ' + clock(span));
    $('#room-clock').textContent = clock(f * span) + ' of ' + clock(span);
    track.querySelectorAll('.room-seg').forEach(seg => seg.classList.toggle('is-now', at.phase === 'pass' && Number(seg.dataset.pass) === at.pass));
  }
  roomThreads();
}

function roomThreads() {
  const svg = $('#room-threads'), root = $('#room');
  if (!svg || !root) return;
  const box = root.getBoundingClientRect();
  svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
  if (root.dataset.phase !== 'after') { svg.innerHTML = ''; return; }
  const paths = [];
  for (const li of root.querySelectorAll('.room-claim-list li')) {
    const label = li.dataset.claim, tone = li.dataset.tone;
    const marks = [...root.querySelectorAll('mark[data-claims~="' + CSS.escape(label) + '"]')];
    const feet = [...li.querySelectorAll('.room-foot')];
    marks.forEach((mark, k) => {
      const foot = feet[Math.min(k, feet.length - 1)], card = mark.closest('.room-card');
      if (!foot || !card) return;
      // Threads come down outside the paper and enter it at the quoted
      // line, so they never run across the text they point to.
      const a = foot.getBoundingClientRect(), b = mark.getClientRects()[0] || mark.getBoundingClientRect(), c = card.getBoundingClientRect();
      const x1 = a.left + a.width / 2 - box.left, y1 = a.bottom - box.top + 3;
      const y2 = b.top - box.top + b.height * .58;
      const left = x1 <= (c.left + c.right) / 2;
      const edge = (left ? c.left - box.left - 4 : c.right - box.left + 4), outside = edge + (left ? -16 : 16);
      const dy = y2 - y1;
      const focus = roomState.focus ? (roomState.focus === label ? ' is-focus' : ' is-dim') : '';
      const d = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'C' + x1.toFixed(1) + ' ' + (y1 + dy * .5).toFixed(1) + ' ' + outside.toFixed(1) + ' ' + (y2 - dy * .42).toFixed(1) + ' ' + outside.toFixed(1) + ' ' + (y2 - 10).toFixed(1) +
        'Q' + outside.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + (outside + (left ? 10 : -10)).toFixed(1) + ' ' + y2.toFixed(1) + 'L' + edge.toFixed(1) + ' ' + y2.toFixed(1);
      paths.push('<path class="room-thread' + focus + '" data-tone="' + tone + '" d="' + d + '"/><circle class="room-knot' + focus + '" data-tone="' + tone + '" cx="' + edge.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="2.8"/>');
    });
  }
  svg.innerHTML = paths.join('');
}

function roomSettle() {
  if (roomReduced()) { roomThreads(); return; }
  const until = performance.now() + 700;
  const step = () => { roomThreads(); if (performance.now() < until && page === 'Room') requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

function roomSeek(clientX) {
  const track = $('#room-track'), model = roomState.model;
  if (!track || !model?.measured) return;
  const r = track.getBoundingClientRect(), f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  roomState.time = model.start + f * (model.end - model.start);
  roomPaint();
  roomSettle();
}

function roomReplay() {
  const model = roomState.model;
  if (!model?.measured) return;
  cancelAnimationFrame(roomState.replay);
  if (roomReduced()) { roomState.time = model.end; roomPaint(); return; }
  const span = model.end - model.start, length = Math.min(14000, Math.max(5000, span / 10)), begin = performance.now();
  const step = (now) => {
    if (page !== 'Room') return;
    const f = Math.min(1, (now - begin) / length);
    roomState.time = model.start + f * span;
    roomPaint();
    if (f < 1) roomState.replay = requestAnimationFrame(step);
  };
  roomState.replay = requestAnimationFrame(step);
}

let roomDrag = null;
document.addEventListener('pointerdown', e => {
  if (page !== 'Room') return;
  if (e.target.closest('#room-track')) { e.preventDefault(); cancelAnimationFrame(roomState.replay); roomDrag = {kind: 'seek'}; roomSeek(e.clientX); return; }
  if (e.target.closest('#room-stage') && !e.target.closest('mark')) { roomDrag = {kind: 'turn', x: e.clientX, y: e.clientY, tilt: roomState.tilt, turn: roomState.turn}; e.target.closest('#room-stage').setPointerCapture?.(e.pointerId); }
});
document.addEventListener('pointermove', e => {
  if (!roomDrag || page !== 'Room') return;
  if (roomDrag.kind === 'seek') { roomSeek(e.clientX); return; }
  roomState.tilt = Math.min(64, Math.max(28, roomDrag.tilt - (e.clientY - roomDrag.y) * .12));
  roomState.turn = Math.min(22, Math.max(-22, roomDrag.turn + (e.clientX - roomDrag.x) * .06));
  roomApplyView();
  roomThreads();
});
document.addEventListener('pointerup', () => { if (roomDrag) { roomDrag = null; roomSettle(); } });
document.addEventListener('dblclick', e => { if (page === 'Room' && e.target.closest('#room-stage')) { roomState.tilt = 50; roomState.turn = -3; roomApplyView(); roomSettle(); } });
document.addEventListener('keydown', e => {
  if (page !== 'Room') return;
  if (e.target.id === 'room-track' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    const model = roomState.model, span = model.end - model.start, t = roomState.time ?? model.end;
    roomState.time = e.key === 'Home' ? model.start : e.key === 'End' ? model.end : Math.min(model.end, Math.max(model.start, t + (e.key === 'ArrowRight' ? 1 : -1) * Math.max(1000, span / 40)));
    roomPaint(); roomSettle();
    return;
  }
  if (e.target.id === 'room-stage' && e.key.startsWith('Arrow')) {
    e.preventDefault();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') roomState.tilt = Math.min(64, Math.max(28, roomState.tilt + (e.key === 'ArrowUp' ? -2 : 2)));
    else roomState.turn = Math.min(22, Math.max(-22, roomState.turn + (e.key === 'ArrowRight' ? 2 : -2)));
    roomApplyView(); roomSettle();
    return;
  }
  if (e.key === 'Escape' && !$('#dialog').open) { page = 'Research'; render(); }
});
document.addEventListener('pointerover', e => {
  if (page !== 'Room') return;
  const li = e.target.closest?.('.room-claim-list li'), mark = e.target.closest?.('mark[data-claims]');
  const focus = li ? li.dataset.claim : mark ? mark.dataset.claims.split(' ')[0] : null;
  if (focus === roomState.focus) return;
  roomState.focus = focus;
  document.querySelectorAll('.room-claim-list li').forEach(x => x.classList.toggle('is-dim', !!focus && x.dataset.claim !== focus));
  document.querySelectorAll('#room mark[data-claims]').forEach(x => x.classList.toggle('is-dim', !!focus && !x.dataset.claims.split(' ').includes(focus)));
  roomThreads();
});
document.addEventListener('focusin', e => { const li = e.target.closest?.('.room-claim-list li'); if (li && page === 'Room') { roomState.focus = li.dataset.claim; roomThreads(); } });
window.addEventListener('resize', () => { if (page === 'Room') roomThreads(); });
document.addEventListener('click', e => {
  const open = e.target.closest('[data-room-open]');
  if (open) { e.preventDefault(); roomState.job = open.dataset.roomOpen; roomState.time = null; page = 'Room'; render(); return; }
  const b = e.target.closest('[data-room]');
  if (!b || page !== 'Room') return;
  if (b.dataset.room === 'back') { clearInterval(roomState.live); page = 'Research'; render(); }
  if (b.dataset.room === 'replay') roomReplay();
});

const roomBaseRender = render;
render = function () {
  document.body.classList.toggle('room-page', page === 'Room');
  if (page === 'Room') { renderRoom(); return; }
  roomBaseRender();
};
