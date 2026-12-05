'use strict';
// ═════════════════════════════════════════════════════════════════════
// READING ROOM
// One research task laid out as a desk: the sources the local model read
// lie on the table, the passages each claim quotes are marked on the page,
// and a thread runs from every claim to its passage. The strip along the
// bottom is the run itself, measured at the request boundary; dragging
// through it replays which sources each pass read and what it wrote.
// Before a task runs, the same desk is the library: notes in stacks by
// area, and a lamp. The agent reads only what lies under the lamp.
// Nothing is estimated: what the runner did not report is not shown.
// The desk itself is drawn by desk-render.mjs, at the screen's own pixel
// density on every frame, so zooming in on a passage stays sharp.
// ═════════════════════════════════════════════════════════════════════
let roomModule = null, deskRender = null;
const roomReady = Promise.all([import('./room-model.mjs'), import('./desk-render.mjs')]).then(([m, d]) => { roomModule = m; deskRender = d; });
const roomState = {job: null, mode: 'desk', time: null, focus: null, replay: 0, live: 0, model: null, desk: null, flown: null, picked: [], area: null, query: '', question: '', threads: new Map(), drag: null, view: null};
const roomReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROOM_MAX_SOURCES = 4;

// The room follows the app's palette: a night desk for the dark palettes,
// a day desk for the light ones.
function roomTone() { return document.documentElement.dataset.scheme === 'light' ? 'day' : 'night'; }
function roomPlain(text) { return String(text).replace(/\[\[(?:[^\]|]*\|)?|\]\]/g, ''); }
function roomJob() { return deskState().jobs.find(j => j.id === roomState.job) || null; }
function roomWords(text) { return (String(text || '').match(/\S+/g) || []).length; }
function roomName(file) { return String(file?.name || '').replace(/\.(md|markdown|txt)$/i, ''); }
function roomModel() { const id = roomJob()?.model || deskState().model; return data.models.find(m => m.id === id) || null; }

// ── where things lie on the desk (world units are CSS pixels at zoom 1) ──
function roomDeskLayout(model) {
  const shown = model.sources.slice(0, 6), front = shown.slice(0, 3), back = shown.slice(3);
  const W = 340, H = 236, gap = 44, total = front.length * W + (front.length - 1) * gap;
  const slots = front.map((f, i) => ({file: f, x: -total / 2 + i * (W + gap), y: 40, w: W, h: H, r: [-1.8, .5, 1.7][i] ?? 0, front: true}));
  back.forEach((f, i) => slots.push({file: f, x: -total / 2 - 30 + i * 290, y: -215, w: 250, h: 168, r: [-4, 2.5, -1.2][i] ?? 0}));
  return {slots, more: model.sources.length - shown.length, sheet: {x: total / 2 - 290, y: -280, w: 300, h: 290, r: 2.4}};
}

function roomQuoteCounts(model) {
  const files = new Map(data.files.map(f => [f.id, f]));
  const counts = {once: 0, several: 0, missing: 0};
  for (const c of model.claims) for (const q of c.quotes) {
    const text = files.get(q.source)?.text || '';
    let n = 0, at = text.indexOf(q.excerpt);
    while (q.excerpt && at >= 0 && n < 3) { n++; at = text.indexOf(q.excerpt, at + 1); }
    if (n === 0) counts.missing++; else if (n === 1) counts.once++; else counts.several++;
  }
  return counts;
}

function roomDeskScene(model, at) {
  const layout = roomDeskLayout(model);
  const pass = at.pass != null ? model.passes[at.pass] : null;
  const reading = new Set(at.phase === 'pass' && pass ? pass.sources : []);
  const toneOf = labels => model.claims.find(x => labels.includes(x.label))?.status.tone || 'pending';
  const cards = layout.slots.map(slot => {
    const marks = [], missing = [];
    for (const claim of model.claims) claim.quotes.forEach(q => {
      if (q.source !== slot.file.id) return;
      if (q.found) marks.push({excerpt: q.excerpt, claim: claim.label}); else missing.push(claim.label);
    });
    const win = roomModule.excerptWindow(slot.file.text, marks, slot.front ? 520 : 260);
    const body = win.segments.map(s => s.claims ? {text: roomPlain(s.text), claims: s.claims, tone: toneOf(s.claims)} : {text: roomPlain(s.text)});
    if (win.clippedStart) body.unshift({text: '…'});
    if (win.clippedEnd) body.push({text: '…'});
    return {
      id: 'src:' + slot.file.id, source: slot.file.id, x: slot.x, y: slot.y, w: slot.w, h: slot.h, r: slot.r, thickness: 3,
      title: roomName(slot.file), meta: roomWords(slot.file.text).toLocaleString() + ' words', body,
      bodySize: slot.front ? 14.5 : 12, titleSize: slot.front ? 11.5 : 10.5,
      dim: at.phase === 'pass' && !reading.has(slot.file.id),
      note: missing.length ? {text: 'Quote not found here', tone: 'bad', claims: missing, align: 'right'} : null,
      enterFrom: {x: slot.x + (slot.x < 0 ? -120 : 120), y: slot.y - 260, z: 120}
    };
  });
  if (layout.more > 0) cards.push({id: 'more', x: -640, y: -470, w: 230, h: 150, r: -2, thickness: Math.min(40, 4 + layout.more * 3), title: layout.more + ' more source' + (layout.more === 1 ? '' : 's'), meta: '', liftable: false});
  const sheetPass = at.phase === 'pass' || at.phase === 'gap' ? pass : model.passes.slice().reverse().find(p => p.output);
  const full = sheetPass?.output || '';
  const writing = at.phase === 'pass' && sheetPass === pass;
  const shown = writing && !pass.running ? full.slice(0, Math.round(full.length * at.progress)) : full;
  cards.push({
    id: 'sheet', kind: 'sheet', ...layout.sheet, thickness: 2, title: sheetPass ? sheetPass.stage : 'Draft',
    meta: sheetPass?.running ? 'waiting for the model' : full ? full.length.toLocaleString() + ' characters' : 'nothing written yet',
    body: [{text: shown.slice(-900) || (model.measured ? '' : 'The draft is written here, pass by pass, when the task runs.')}],
    bodySize: 12.5, bodyKind: 'body', caret: writing && !roomReduced(), liftable: false
  });
  return cards;
}

// ── the library: notes in stacks by area, and the lamp ──
function roomNotes() {
  const ids = new Set(spaceNodes().map(n => n.id));
  return data.files.filter(f => ids.has(f.id) && !f.research && typeof f.text === 'string' && f.text.trim());
}
function roomAreaOf(file) {
  const tags = typeof notesModules === 'object' && notesModules?.index ? notesModules.index.extractTags(file.text) : [];
  if (tags.length) return tags[0].replace(/^#/, '').replace(/^./, c => c.toUpperCase());
  const name = roomName(file);
  const head = name.includes(' · ') ? name.split(' · ')[0] : '';
  return head || 'Unsorted';
}
function roomAreas(notes) {
  const by = new Map();
  for (const f of notes) { const a = roomAreaOf(f); if (!by.has(a)) by.set(a, []); by.get(a).push(f); }
  let areas = [...by.entries()].map(([name, files]) => ({name, files})).sort((a, b) => b.files.length - a.files.length || a.name.localeCompare(b.name));
  if (areas.length > 12) {
    const rest = areas.slice(11).flatMap(a => a.files);
    areas = [...areas.slice(0, 11), {name: 'Other', files: rest}];
  }
  return areas;
}
const ROOM_LAMP = {x: 0, y: 360, rx: 720, ry: 210};
function roomInLamp(x, y) { const dx = (x - ROOM_LAMP.x) / ROOM_LAMP.rx, dy = (y - ROOM_LAMP.y) / ROOM_LAMP.ry; return dx * dx + dy * dy <= 1; }

function roomLibraryScene(areas) {
  const cards = [], cols = 4, W = 270, H = 168, gx = 54, gy = 62;
  const left = -(cols * W + (cols - 1) * gx) / 2, rows = Math.ceil(areas.length / cols), dealing = roomDealt(areas).some(f => !roomState.picked.includes(f.id)), top = (dealing ? -330 : -60) - rows * (H + gy);
  areas.forEach((a, i) => {
    const c = i % cols, r = Math.floor(i / cols), inRow = Math.min(cols, areas.length - r * cols), rowLeft = -(inRow * W + (inRow - 1) * gx) / 2;
    const lit = a.files.some(f => roomState.picked.includes(f.id));
    cards.push({id: 'area:' + a.name, area: a.name, kind: 'stack', x: rowLeft + c * (W + gx), y: top + r * (H + gy), w: W, h: H, r: [-1.2, .8, -.4, 1.1][c] + (r % 2 ? .6 : -.4),
      thickness: Math.min(54, 4 + a.files.length * 1.1), title: a.name, meta: String(a.files.length), selected: roomState.area === a.name,
      body: [{text: roomPlain(a.files[0]?.text || '').slice(0, 220)}], bodySize: 10.5, titleSize: 12, dim: !!roomState.area && roomState.area !== a.name && !lit});
  });
  const files = new Map(roomNotes().map(f => [f.id, f]));
  const pickedW = 262, pickedH = 168, pg = 30, total = roomState.picked.length * pickedW + Math.max(0, roomState.picked.length - 1) * pg;
  roomState.picked.forEach((id, i) => {
    const f = files.get(id); if (!f) return;
    cards.push({id: 'note:' + id, note_id: id, x: -total / 2 + i * (pickedW + pg), y: ROOM_LAMP.y - pickedH / 2 - 10, w: pickedW, h: pickedH, r: [-1.6, 1.2, -.6, 1.8][i] ?? 0,
      title: roomName(f), meta: roomAreaOf(f) + ' · ' + roomWords(f.text) + ' words', body: [{text: roomPlain(f.text).slice(0, 360)}], bodySize: 12, titleSize: 10.5, picked: true,
      enterFrom: roomState.dealt.get(id) || {x: 0, y: -400, z: 80}});
  });
  // Notes dealt from an open area or a search, laid out in front of the lamp.
  const dealt = roomDealt(areas).filter(f => !roomState.picked.includes(f.id)).slice(0, 10);
  const dW = 214, dH = 138, dg = 22, perRow = 5;
  dealt.forEach((f, i) => {
    const c = i % perRow, r = Math.floor(i / perRow), rowCount = Math.min(perRow, dealt.length - r * perRow);
    const x = -(rowCount * dW + (rowCount - 1) * dg) / 2 + c * (dW + dg), y = -250 + r * (dH + dg);
    const stack = cards.find(k => k.area === roomAreaOf(f));
    roomState.dealt.set(f.id, {x, y, z: 0});
    cards.push({id: 'note:' + f.id, note_id: f.id, x, y, w: dW, h: dH, r: (i % 3 - 1) * 1.4, title: roomName(f), meta: roomWords(f.text) + ' words',
      body: [{text: roomPlain(f.text).slice(0, 260)}], bodySize: 10.5, titleSize: 10, dim: .4, enterFrom: stack ? {x: stack.x + 20, y: stack.y + 10, z: stack.thickness} : undefined});
  });
  return cards;
}
function roomDealt(areas) {
  const q = roomState.query.trim().toLowerCase();
  if (q) return roomNotes().filter(f => (roomName(f) + '\n' + f.text).toLowerCase().includes(q));
  const a = areas.find(x => x.name === roomState.area);
  return a ? a.files : [];
}

// ── the page ──
function roomHeader(title, meta) {
  const modes = '<nav class="room-modes" aria-label="Reading room">' +
    (roomState.job ? '<button data-room="mode-desk" aria-pressed="' + (roomState.mode === 'desk') + '">Desk</button>' : '') +
    '<button data-room="mode-library" aria-pressed="' + (roomState.mode === 'library') + '">Library</button></nav>';
  return '<header class="room-bar"><b class="reading-brand">' + brandMark() + '<span>Agenetic</span></b>' +
    '<span class="room-crumb">' + esc(activeSpace().name) + '</span><span class="room-rule"></span><h1>' + esc(title) + '</h1>' +
    '<span class="room-meta">' + esc(meta) + '</span>' + modes + '<button data-room="back" class="room-back">Research</button></header>';
}

function roomClaimsHtml(model) {
  if (!model.claims.length) {
    const note = model.draft ? 'The draft is waiting for claim review. Reviewed claims and the passages they quote appear here.' : model.passes.some(p => p.output) ? 'The run has not saved a draft yet.' : 'Claims appear here after the run, once you review the draft.';
    return '<p class="room-quiet">' + esc(note) + '</p>';
  }
  const names = new Map(model.sources.map(s => [s.id, roomName(s)]));
  return '<ol class="room-claim-list">' + model.claims.map(c => {
    const missing = c.quotes.filter(q => !q.found), found = c.quotes.filter(q => q.found);
    const check = missing.length ? '<div class="room-check" data-check="' + esc(c.label) + '"><p><b>' + found.length + ' of ' + c.quotes.length + ' quotes found.</b> ' +
      (found.length ? 'Still in ' + esc(found.map(q => names.get(q.source) || 'a source').join(', ')) + '. ' : '') + 'Not in ' + esc(missing.map(q => names.get(q.source) || 'a removed source').join(', ')) + '.</p>' +
      (found.length ? '<button data-room-claim="narrow" data-id="' + esc(c.id) + '">Keep the found quotes</button>' : '') +
      '<button data-room-claim="review" data-id="' + esc(c.id) + '">Keep for review</button><button data-room-claim="drop" data-id="' + esc(c.id) + '">Drop claim</button></div>' : '';
    return '<li data-claim="' + esc(c.label) + '" data-tone="' + c.status.tone + '" tabindex="0"><span class="room-claim-id">' + esc(c.label) + '</span><span class="room-claim-text">' + esc(c.text) + '</span>' +
      c.quotes.map((q, k) => '<span class="room-foot" data-foot="' + esc(c.label) + '" data-source="' + esc(q.source) + '" data-found="' + q.found + '" title="' + esc((q.found ? 'Quoted from ' : 'Not found in ') + (names.get(q.source) || 'a source')) + '">' + (k + 1) + '</span>').join('') +
      '<small>' + esc(c.status.label) + '</small>' + check + '</li>';
  }).join('') + '</ol>';
}

function roomTimelineHtml(model) {
  if (!model.measured) return '<div class="room-timeline is-empty"><span>No measured passes yet. Each pass is timed at the request boundary when it runs.</span></div>';
  const span = Math.max(1, model.end - model.start);
  return '<div class="room-timeline"><div class="room-time"><span>Run · ' + model.passes.filter(p => p.started != null).length + ' passes</span><b id="room-clock"></b><button data-room="replay" id="room-replay">Replay</button></div>' +
    '<div class="room-track" id="room-track" role="slider" tabindex="0" aria-label="Replay the run" aria-valuemin="0" aria-valuemax="' + Math.round(span / 1000) + '">' +
    model.passes.filter(p => p.started != null).map(p => '<span class="room-seg" data-pass="' + p.index + '" style="--a:' + ((p.started - model.start) / span * 100) + '%;--b:' + ((p.duration || 0) / span * 100) + '%"><em>Pass ' + (p.index + 1) + '</em></span>').join('') +
    '<i class="room-head" id="room-head"></i></div></div>';
}

function roomDeskHtml(job, model) {
  const m = roomModel();
  const counts = roomQuoteCounts(model), total = counts.once + counts.several + counts.missing;
  return roomHeader(job.question, (m ? m.name : 'No model selected') + ' · on this device') +
    '<canvas class="room-canvas" id="room-canvas" tabindex="0" aria-label="Desk. Drag to turn it, scroll to zoom, select a card to read it up close."></canvas>' +
    '<section class="room-claims" id="room-claims"><p class="room-passline" id="room-passline"></p>' + roomClaimsHtml(model) + '</section>' +
    '<footer class="room-instruments">' +
    '<div class="room-gauge"><span>Context sent</span><b id="room-context">–</b><i class="room-meter"><i id="room-context-bar"></i></i><small id="room-read"></small></div>' +
    '<div class="room-gauge"><span>Written</span><b id="room-written">–</b><small id="room-rate"></small></div>' +
    (total ? '<div class="room-gauge room-quotes"><span>Quote check</span><b>' + (counts.once + counts.several) + ' of ' + total + ' found</b>' +
      '<dl><dt>Found once</dt><dd><i style="--f:' + counts.once / total + '"></i>' + counts.once + '</dd><dt>In several places</dt><dd><i style="--f:' + counts.several / total + '"></i>' + counts.several + '</dd><dt>Not in the sources</dt><dd class="bad"><i style="--f:' + counts.missing / total + '"></i>' + counts.missing + '</dd></dl></div>' : '') +
    roomTimelineHtml(model) + '</footer>';
}

function roomLibraryHtml(areas, notes) {
  const m = roomModel(), first = !notes.length;
  if (first) return roomHeader('New project', m ? m.name + ' · ready' : 'No model chosen') +
    '<canvas class="room-canvas" id="room-canvas" tabindex="0" aria-label="An empty desk. Drop files here to add them."></canvas>' +
    '<section class="room-lede room-first"><small>New project</small><h2>An empty desk, and a model ready to read.</h2><p>Agenetic reads only what you put on the desk, on this computer. Nothing is uploaded.</p>' +
    '<div class="room-actions"><button class="primary" data-room="import">Import files</button><button data-network="example">Open the Fieldwork example</button></div></section>' +
    '<footer class="room-steps"><ol><li><b>Add sources</b><span>They stay on this device and become cards on the desk.</span></li><li><b>Ask a question</b><span>Pick the notes the agent may read.</span></li><li><b>Watch it work</b><span>Each claim is tied to the words it quotes, and checked.</span></li></ol>' +
    '<p class="room-model">' + (m ? '<small>Local model</small><b>' + esc(m.name) + '</b>' : '<small>Local model</small><b>None chosen yet</b><button data-room="back">Choose in Research</button>') + '</p></footer>';
  return roomHeader('Choose sources', m ? m.name + ' · ready' : 'No model chosen') +
    '<canvas class="room-canvas" id="room-canvas" tabindex="0" aria-label="The library. Drag a note under the lamp to let the agent read it."></canvas>' +
    '<aside class="room-library"><label class="room-find"><span class="sr-only">Find a note</span><input id="room-find" type="search" placeholder="Find in ' + notes.length.toLocaleString() + ' notes" value="' + esc(roomState.query) + '"></label>' +
    '<p class="room-library-head"><span>Library</span><small>' + areas.length + ' area' + (areas.length === 1 ? '' : 's') + ' · ' + notes.length.toLocaleString() + '</small></p>' +
    '<ul>' + areas.map(a => '<li><button data-room-area="' + esc(a.name) + '" aria-pressed="' + (roomState.area === a.name) + '"' + (a.files.some(f => roomState.picked.includes(f.id)) ? ' data-lit="true"' : '') + '><span>' + esc(a.name) + '</span><small>' + a.files.length + '</small></button></li>').join('') + '</ul>' +
    '<p class="room-hint">Select an area to fly to its stack. Areas come from the first tag in each note.</p></aside>' +
    '<section class="room-lede"><small>Choosing sources · before the first pass</small><h2 id="room-lit">' + roomState.picked.length + ' of ' + notes.length.toLocaleString() + ' notes are in the light.</h2>' +
    '<p>The agent reads only what sits under the lamp, up to ' + ROOM_MAX_SOURCES + ' notes. Drag a note in or out, or select it.</p></section>' +
    '<footer class="room-start"><div class="room-gauge"><span>Context to send</span><b id="room-measure">–</b><small id="room-measure-note">Measured from the passages Agenetic will send for this question.</small></div>' +
    '<label class="room-question"><span>Question</span><input id="room-question" placeholder="What should the agent find out?" value="' + esc(roomState.question) + '"></label>' +
    '<button class="primary" data-room="start"' + (m ? '' : ' disabled title="Choose a model in Research first"') + '>Start research</button></footer>';
}

function renderRoom() {
  ensureStudio(); applyAppearance();
  document.body.classList.remove('mindspace', 'knowledge-mode', 'studio', 'immersive', 'model-library-page', 'research-desk-page', 'notes-page');
  const host = $('#content');
  if (!roomModule || !deskRender || typeof deskState !== 'function') { host.innerHTML = '<p class="room-loading" role="status">Opening the reading room…</p>'; roomReady.then(() => { if (page === 'Room') render(); }); return; }
  const job = roomJob();
  if (!job && roomState.mode === 'desk') roomState.mode = 'library';
  roomState.dealt ??= new Map();
  const key = roomState.mode + ':' + (roomState.mode === 'desk' ? job.id : activeSpace().id);
  let root = $('#room');
  if (root && root.dataset.tone !== roomTone()) { root.dataset.tone = roomTone(); roomState.desk?.setTheme(roomTone() === 'day' ? deskRender.DAY : deskRender.NIGHT); }
  if (roomState.mode === 'desk') {
    const model = roomModule.roomModel({job, files: data.files, traces: data.runTraces || []});
    roomState.model = model;
    if (roomState.time == null || roomState.time > (model.end ?? 0) || roomState.time < (model.start ?? 0)) roomState.time = model.end;
    if (!root || root.dataset.key !== key) { roomMount(host, key, roomDeskHtml(job, model)); root = $('#room'); }
    else { $('#room-claims').innerHTML = '<p class="room-passline" id="room-passline"></p>' + roomClaimsHtml(model); }
    clearInterval(roomState.live);
    if (model.running) roomState.live = setInterval(() => { if (page !== 'Room') { clearInterval(roomState.live); return; } roomState.time = null; render(); }, 1000);
    roomPaint(true);
  } else {
    const notes = roomNotes(), areas = roomAreas(notes);
    roomState.picked = roomState.picked.filter(id => notes.some(f => f.id === id));
    if (!root || root.dataset.key !== key + ':' + !notes.length) { roomMount(host, key + ':' + !notes.length, roomLibraryHtml(areas, notes)); root = $('#room'); }
    else roomLibraryPanels(areas, notes);
    roomLibraryPaint(areas, notes);
  }
}

function roomMount(host, key, html) {
  roomState.desk?.destroy(); roomState.desk = null; roomState.threads = new Map(); roomState.flown = null;
  host.innerHTML = '<main class="room" id="room" data-tone="' + roomTone() + '" data-mode="' + roomState.mode + '" data-key="' + esc(key) + '">' + html + '</main>';
  const canvas = $('#room-canvas');
  roomState.desk = deskRender.createDesk(canvas, {reduced: roomReduced, theme: roomTone() === 'day' ? deskRender.DAY : deskRender.NIGHT});
  roomState.desk.setView({tilt: roomState.mode === 'desk' ? 50 : 46, turn: -2, zoom: .6, fx: 0, fy: -200}, {animate: false});
  if (document.fonts?.ready) document.fonts.ready.then(() => roomState.desk?.wake());
  Promise.all(['15px "Source Serif 4"', '600 12px "Instrument Sans"', '10px "IBM Plex Mono"'].map(f => document.fonts?.load?.(f))).then(() => roomState.desk?.wake()).catch(() => {});
}

// The screen rect the drawing should fill, clear of the panels over it.
function roomFrameRect() {
  const root = $('#room'), canvas = $('#room-canvas'); if (!root || !canvas) return null;
  const c = canvas.getBoundingClientRect(), phone = innerWidth <= 640;
  const pick = sel => root.querySelector(sel)?.getBoundingClientRect();
  if (roomState.mode === 'desk') {
    const claims = pick('.room-claims'), foot = pick('.room-instruments');
    const top = phone ? 16 : Math.max(claims ? claims.bottom - c.top + 26 : 120, c.height * .3);
    const bottom = foot ? Math.min(c.height, foot.top - c.top - 14) : c.height - 20;
    return {x: phone ? 10 : 40, y: top, w: c.width - (phone ? 20 : 80), h: Math.max(120, bottom - top)};
  }
  const lib = pick('.room-library'), lede = pick('.room-lede'), foot = pick('.room-start') || pick('.room-steps');
  const left = phone ? 10 : (lib ? lib.right - c.left + 28 : 40), top = phone ? 10 : (lede ? lede.bottom - c.top + 18 : 120);
  const bottom = foot ? foot.top - c.top - 12 : c.height - 20;
  return {x: left, y: top, w: c.width - left - (phone ? 10 : 40), h: Math.max(120, bottom - top)};
}

function roomFitAll(cards, {animate = true, tilt} = {}) {
  const desk = roomState.desk, rect = roomFrameRect();
  if (!desk || !rect || !cards.length) return;
  const v = desk.fit(cards.map(c => ({x: c.x - 10, y: c.y - (c.thickness || 3) - 10, w: c.w + 20, h: c.h + 20})), rect, {tilt: tilt ?? (roomState.mode === 'desk' ? 50 : 46), turn: -2, max: 1.6});
  if (v) desk.setView(v, {animate});
}

function roomPaint(fit) {
  const model = roomState.model, root = $('#room'), desk = roomState.desk;
  if (!model || !root || !desk) return;
  const at = roomModule.stateAt(model, roomState.time);
  root.dataset.phase = at.phase;
  const pass = at.pass != null ? model.passes[at.pass] : null;
  const clock = roomModule.clock;
  const found = model.claims.reduce((n, c) => n + c.quotes.filter(q => q.found).length, 0), quotes = model.claims.reduce((n, c) => n + c.quotes.length, 0);
  $('#room-passline').textContent = at.phase === 'before' ? (model.measured ? 'Before the run' : model.status === 'queued' ? 'Queued' : 'Not run yet') + ' · ' + model.sources.length + ' sources on the desk'
    : at.phase === 'pass' ? 'Pass ' + (at.pass + 1) + ' · ' + pass.stage + (pass.running ? ' · running for ' + clock(pass.duration) : ' · ' + clock(at.progress * pass.duration) + ' of ' + clock(pass.duration))
    : at.phase === 'gap' ? 'Between passes'
    : (model.measured ? 'Run finished in ' + clock(model.end - model.start) + ' · ' : '') + model.claims.length + ' claim' + (model.claims.length === 1 ? '' : 's') + (quotes ? ' · ' + found + ' of ' + quotes + ' quotes still in their sources · point at a claim to see its threads' : '');
  const cards = roomDeskScene(model, at);
  desk.setScene({cards, focus: roomState.focus, threads: roomThreadList(model, at), originY: innerWidth <= 640 ? .5 : .56});
  if (fit && !roomState.flown) requestAnimationFrame(() => roomFitAll(cards.filter(c => c.id !== 'more')));
  const gaugePass = pass || model.passes.slice().reverse().find(p => p.started != null) || null;
  const max = Math.max(1, ...model.passes.map(p => p.contextChars || 0));
  $('#room-context').textContent = gaugePass?.contextChars != null ? gaugePass.contextChars.toLocaleString() + ' characters' : '–';
  $('#room-context-bar').style.width = gaugePass?.contextChars != null ? (gaugePass.contextChars / max * 100) + '%' : '0';
  $('#room-read').textContent = gaugePass ? gaugePass.sources.filter(id => model.sources.some(s => s.id === id)).length + ' of ' + model.sources.length + ' sources read' : '';
  const written = gaugePass && gaugePass.outputChars != null && !gaugePass.running;
  $('#room-written').textContent = written ? gaugePass.outputChars.toLocaleString() + ' characters' + (gaugePass.duration ? ' in ' + clock(gaugePass.duration) : '') : gaugePass?.running ? 'Writing' : '–';
  $('#room-rate').textContent = written && gaugePass.duration ? (gaugePass.outputChars / (gaugePass.duration / 1000)).toFixed(1) + ' characters a second, averaged over the pass' : '';
  const head = $('#room-head'), track = $('#room-track');
  if (head && model.measured) {
    const span = Math.max(1, model.end - model.start), f = Math.min(1, Math.max(0, ((roomState.time ?? model.end) - model.start) / span));
    head.style.left = (f * 100) + '%';
    track.setAttribute('aria-valuenow', String(Math.round(f * span / 1000)));
    track.setAttribute('aria-valuetext', clock(f * span) + ' of ' + clock(span));
    $('#room-clock').textContent = clock(f * span) + ' of ' + clock(span);
    track.querySelectorAll('.room-seg').forEach(seg => seg.classList.toggle('is-now', at.phase === 'pass' && Number(seg.dataset.pass) === at.pass));
  }
}

// Threads keep their own objects between paints, so one that has been drawn
// in stays drawn and a new one draws itself in.
function roomThreadList(model, at) {
  if (at.phase !== 'after' || innerWidth <= 640) { roomState.threads.clear(); return []; }
  const canvas = $('#room-canvas'), c = canvas.getBoundingClientRect(), out = [];
  for (const li of document.querySelectorAll('.room-claim-list li')) {
    const claim = model.claims.find(x => x.label === li.dataset.claim); if (!claim) continue;
    for (const foot of li.querySelectorAll('.room-foot')) {
      const b = foot.getBoundingClientRect(), source = foot.dataset.source, missing = foot.dataset.found !== 'true';
      const key = claim.label + '|' + source;
      const t = roomState.threads.get(key) || {claim: claim.label, card: 'src:' + source, drawn: roomReduced() ? 1 : 0};
      t.from = [b.left + b.width / 2 - c.left, b.bottom - c.top + 2]; t.tone = missing ? 'bad' : claim.status.tone; t.dashed = missing;
      roomState.threads.set(key, t); out.push(t);
    }
  }
  return out;
}

function roomFocus(label) {
  if (label === roomState.focus) return;
  roomState.focus = label;
  document.querySelectorAll('.room-claim-list li').forEach(x => x.classList.toggle('is-dim', !!label && x.dataset.claim !== label));
  if (roomState.mode === 'desk') roomPaint(false);
}

// Fly to one card so its text can be read up close, or back out.
function roomFly(card) {
  const desk = roomState.desk, rect = roomFrameRect();
  if (!desk || !rect) return;
  if (!card || roomState.flown === card.id) { roomState.flown = null; $('#room')?.removeAttribute('data-flown'); roomState.mode === 'desk' ? roomPaint(true) : roomLibraryPaint(null, null, true); return; }
  roomState.flown = card.id; $('#room')?.setAttribute('data-flown', '');
  const v = desk.fit([{x: card.x - 16, y: card.y - 16, w: card.w + 32, h: card.h + 32}], rect, {tilt: 32, turn: -card.r || 0, max: 4});
  if (v) desk.setView(v);
}

function roomSeek(clientX) {
  const track = $('#room-track'), model = roomState.model;
  if (!track || !model?.measured) return;
  const r = track.getBoundingClientRect(), f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  roomState.time = model.start + f * (model.end - model.start);
  roomPaint(false);
}

function roomReplay() {
  const model = roomState.model;
  if (!model?.measured) return;
  cancelAnimationFrame(roomState.replay);
  if (roomReduced()) { roomState.time = model.end; roomPaint(false); return; }
  const span = model.end - model.start, length = Math.min(14000, Math.max(5000, span / 10)), begin = performance.now();
  const step = now => {
    if (page !== 'Room') return;
    const f = Math.min(1, (now - begin) / length);
    roomState.time = model.start + f * span;
    roomPaint(false);
    if (f < 1) roomState.replay = requestAnimationFrame(step);
  };
  roomState.replay = requestAnimationFrame(step);
}

// ── library painting ──
function roomLibraryPanels(areas, notes) {
  const lit = $('#room-lit'); if (lit) lit.textContent = roomState.picked.length + ' of ' + notes.length.toLocaleString() + ' notes are in the light.';
  document.querySelectorAll('[data-room-area]').forEach(b => {
    b.setAttribute('aria-pressed', String(roomState.area === b.dataset.roomArea));
    const a = areas.find(x => x.name === b.dataset.roomArea);
    if (a?.files.some(f => roomState.picked.includes(f.id))) b.dataset.lit = 'true'; else delete b.dataset.lit;
  });
}

let roomMeasureTimer = 0;
function roomLibraryPaint(areas, notes, refit) {
  const desk = roomState.desk; if (!desk) return;
  notes ??= roomNotes(); areas ??= roomAreas(notes);
  if (!notes.length) {
    desk.setScene({cards: [], drop: innerWidth > 640 ? {x: 120, y: -40, w: 560, h: 360, label: 'Drop sources here', sub: 'Notes, transcripts and PDFs', active: !!roomState.dropping} : null, originY: .5});
    requestAnimationFrame(() => { const r = roomFrameRect(); const v = r && desk.fit([{x: -520, y: -120, w: 1240, h: 560}], r, {tilt: 50, turn: -2, max: 1.4}); if (v) desk.setView(v); });
    return;
  }
  const cards = roomLibraryScene(areas);
  desk.setScene({cards, lamp: ROOM_LAMP, originY: .55});
  const focusArea = roomState.area && cards.find(c => c.area === roomState.area);
  if (refit || !roomState.view) {
    roomState.view = true;
    requestAnimationFrame(() => roomFitAll([...cards, {x: -ROOM_LAMP.rx * .6, y: ROOM_LAMP.y - ROOM_LAMP.ry * .7, w: ROOM_LAMP.rx * 1.2, h: ROOM_LAMP.ry * 1.2}], {}));
  } else if (focusArea && roomState.flownArea !== roomState.area) {
    roomState.flownArea = roomState.area;
    const dealt = cards.filter(c => c.note_id && !roomState.picked.includes(c.note_id));
    requestAnimationFrame(() => { const r = roomFrameRect(); const v = r && desk.fit([focusArea, ...dealt, {x: -420, y: ROOM_LAMP.y - 170, w: 840, h: 160}].map(c => ({x: c.x, y: c.y - 40, w: c.w, h: c.h + 40})), r, {tilt: 40, turn: -2, max: 1.8}); if (v) desk.setView(v); });
  }
  clearTimeout(roomMeasureTimer);
  roomMeasureTimer = setTimeout(roomMeasure, 120);
}

// What would be sent, measured with the same passage selection the task uses.
function roomMeasure() {
  const out = $('#room-measure'), note = $('#room-measure-note'); if (!out) return;
  const files = roomState.picked.map(id => data.files.find(f => f.id === id)).filter(Boolean);
  if (!files.length) { out.textContent = '–'; note.textContent = 'Put at least one note under the lamp.'; return; }
  if (typeof deskIndex !== 'object' || !deskIndex?.select) { out.textContent = '–'; note.textContent = 'Measured when the research tools have loaded.'; return; }
  try {
    const q = roomState.question.trim() || roomName(files[0]);
    const pre = deskIndex.select(files, q);
    out.textContent = String(pre.context || '').length.toLocaleString() + ' characters';
    note.textContent = 'From ' + files.length + ' note' + (files.length === 1 ? '' : 's') + ', the passages Agenetic will send for ' + (roomState.question.trim() ? 'this question' : 'a question about them') + '.';
  } catch (e) { out.textContent = '–'; note.textContent = e.message; }
}

function roomTogglePick(id, on) {
  const has = roomState.picked.includes(id);
  if (on == null) on = !has;
  if (on && !has) {
    if (roomState.picked.length >= ROOM_MAX_SOURCES) { toast('The lamp holds ' + ROOM_MAX_SOURCES + ' notes. Move one out first.'); return false; }
    roomState.picked.push(id);
  } else if (!on && has) roomState.picked = roomState.picked.filter(x => x !== id);
  const notes = roomNotes(), areas = roomAreas(notes);
  roomLibraryPanels(areas, notes); roomLibraryPaint(areas, notes);
  return true;
}

async function roomStart() {
  const question = roomState.question.trim();
  if (!question) { $('#room-question')?.focus(); toast('Write the question the agent should answer.'); return; }
  if (!roomState.picked.length) { toast('Put at least one note under the lamp.'); return; }
  const job = await deskEnqueue(question, roomState.picked.slice());
  if (!job) return;
  roomState.job = job.id; roomState.mode = 'desk'; roomState.picked = []; roomState.question = ''; roomState.time = null;
  render();
}

// ── input ──
document.addEventListener('pointerdown', e => {
  if (page !== 'Room') return;
  if (e.target.closest('#room-track')) { e.preventDefault(); cancelAnimationFrame(roomState.replay); roomState.drag = {kind: 'seek'}; roomSeek(e.clientX); return; }
  const canvas = e.target.closest('#room-canvas'); if (!canvas || !roomState.desk) return;
  const desk = roomState.desk, card = desk.pick(e.clientX, e.clientY);
  canvas.setPointerCapture?.(e.pointerId);
  const v = desk.getView();
  if (card?.note_id && roomState.mode === 'library') {
    const [px, py] = desk.deskPoint(e.clientX, e.clientY);
    roomState.drag = {kind: 'note', card, dx: px - card.x, dy: py - card.y, x0: e.clientX, y0: e.clientY, moved: false};
    return;
  }
  roomState.drag = {kind: e.shiftKey || e.button === 1 || e.button === 2 ? 'pan' : 'turn', card, x: e.clientX, y: e.clientY, view: v, moved: false, start: desk.deskPoint(e.clientX, e.clientY)};
});
document.addEventListener('pointermove', e => {
  if (page !== 'Room' || !roomState.desk) return;
  const desk = roomState.desk, d = roomState.drag;
  if (!d) {
    if (e.target.closest?.('#room-canvas')) { const card = desk.pick(e.clientX, e.clientY); desk.setHover(card && card.liftable !== false ? card.id : null); e.target.style.cursor = card ? 'pointer' : 'grab'; }
    return;
  }
  if (d.kind === 'seek') { roomSeek(e.clientX); return; }
  if (d.kind === 'note') {
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 4) d.moved = true;
    if (!d.moved) return;
    const [px, py] = desk.deskPoint(e.clientX, e.clientY, 18);
    desk.moveItem(d.card.id, px - d.dx, py - d.dy, 18);
    return;
  }
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3) d.moved = true;
  if (!d.moved) return;
  if (d.kind === 'pan') {
    const now = desk.deskPoint(e.clientX, e.clientY);
    desk.setView({fx: desk.getView().fx + d.start[0] - now[0], fy: desk.getView().fy + d.start[1] - now[1]}, {animate: false});
  } else desk.setView({tilt: Math.min(68, Math.max(18, d.view.tilt - (e.clientY - d.y) * .12)), turn: Math.min(30, Math.max(-30, d.view.turn + (e.clientX - d.x) * .06))}, {animate: false});
});
document.addEventListener('pointerup', e => {
  const d = roomState.drag; roomState.drag = null;
  if (!d || page !== 'Room' || !roomState.desk) return;
  if (d.kind === 'note') {
    if (!d.moved) { roomTogglePick(d.card.note_id); return; }
    const [px, py] = roomState.desk.deskPoint(e.clientX, e.clientY, 18);
    const inLamp = roomInLamp(px - d.dx + d.card.w / 2, py - d.dy + d.card.h / 2);
    if (!roomTogglePick(d.card.note_id, inLamp)) { const notes = roomNotes(); roomLibraryPaint(roomAreas(notes), notes); }
    return;
  }
  if (!d.moved && d.kind === 'turn') {
    if (d.card?.area) { roomState.area = roomState.area === d.card.area ? null : d.card.area; roomState.query = ''; const f = $('#room-find'); if (f) f.value = ''; const notes = roomNotes(), areas = roomAreas(notes); roomLibraryPanels(areas, notes); roomLibraryPaint(areas, notes, !roomState.area); return; }
    if (d.card && roomState.mode === 'desk' && d.card.id !== 'more') { roomFly(d.card); return; }
    if (!d.card && roomState.flown) roomFly(null);
  }
});
document.addEventListener('wheel', e => {
  if (page !== 'Room' || !e.target.closest?.('#room-canvas') || !roomState.desk) return;
  e.preventDefault();
  const desk = roomState.desk, v = desk.getView(), before = desk.deskPoint(e.clientX, e.clientY);
  const zoom = Math.min(5, Math.max(.2, v.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))));
  desk.setView({zoom}, {animate: false});
  const after = desk.deskPoint(e.clientX, e.clientY);
  desk.setView({fx: v.fx + before[0] - after[0], fy: v.fy + before[1] - after[1]}, {animate: false});
}, {passive: false});
document.addEventListener('dblclick', e => {
  if (page !== 'Room' || !e.target.closest('#room-canvas')) return;
  roomState.flown = null;
  if (roomState.mode === 'desk') roomPaint(true); else { roomState.view = null; roomLibraryPaint(); }
});
document.addEventListener('keydown', e => {
  if (page !== 'Room') return;
  const desk = roomState.desk;
  if (e.target.id === 'room-track' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    const model = roomState.model, span = model.end - model.start, t = roomState.time ?? model.end;
    roomState.time = e.key === 'Home' ? model.start : e.key === 'End' ? model.end : Math.min(model.end, Math.max(model.start, t + (e.key === 'ArrowRight' ? 1 : -1) * Math.max(1000, span / 40)));
    roomPaint(false);
    return;
  }
  if (e.target.id === 'room-canvas' && desk) {
    const v = desk.getView();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); desk.setView({tilt: Math.min(68, Math.max(18, v.tilt + (e.key === 'ArrowUp' ? -3 : 3)))}); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); desk.setView({turn: Math.min(30, Math.max(-30, v.turn + (e.key === 'ArrowRight' ? 3 : -3)))}); return; }
    if (e.key === '+' || e.key === '=' || e.key === '-') { e.preventDefault(); desk.setView({zoom: Math.min(5, Math.max(.2, v.zoom * (e.key === '-' ? .8 : 1.25)))}); return; }
  }
  if (e.key === 'Escape' && !$('#dialog').open && !e.target.closest?.('input')) {
    if (roomState.flown) { roomFly(null); return; }
    clearInterval(roomState.live); page = 'Research'; render();
  }
});
document.addEventListener('pointerover', e => {
  if (page !== 'Room' || roomState.mode !== 'desk') return;
  const li = e.target.closest?.('.room-claim-list li');
  if (li) roomFocus(li.dataset.claim);
  else if (e.target.closest?.('.room-claims') == null && !e.target.closest?.('#room-canvas')) roomFocus(null);
});
document.addEventListener('focusin', e => { const li = e.target.closest?.('.room-claim-list li'); if (li && page === 'Room') roomFocus(li.dataset.claim); });
document.addEventListener('input', e => {
  if (page !== 'Room') return;
  if (e.target.id === 'room-find') { roomState.query = e.target.value; roomState.area = null; const notes = roomNotes(), areas = roomAreas(notes); roomLibraryPanels(areas, notes); roomLibraryPaint(areas, notes); }
  if (e.target.id === 'room-question') { roomState.question = e.target.value; clearTimeout(roomMeasureTimer); roomMeasureTimer = setTimeout(roomMeasure, 250); }
});
window.addEventListener('resize', () => { if (page === 'Room') { roomState.mode === 'desk' ? roomPaint(!roomState.flown) : (roomState.view = null, roomLibraryPaint()); } });
['dragenter', 'dragover'].forEach(type => document.addEventListener(type, e => {
  if (page !== 'Room' || !e.target.closest?.('#room')) return;
  e.preventDefault(); if (!roomState.dropping) { roomState.dropping = true; roomLibraryPaint(); }
}));
document.addEventListener('dragleave', e => { if (page === 'Room' && !e.relatedTarget?.closest?.('#room') && roomState.dropping) { roomState.dropping = false; roomLibraryPaint(); } });
document.addEventListener('drop', e => {
  if (page !== 'Room' || !e.target.closest?.('#room')) return;
  e.preventDefault(); roomState.dropping = false;
  const files = [...(e.dataTransfer?.files || [])];
  if (files.length) ingest(files, 'Vault').then(() => { roomState.mode = 'library'; render(); }).catch(report);
});
document.addEventListener('click', e => {
  const open = e.target.closest('[data-room-open]');
  if (open) { e.preventDefault(); roomState.job = open.dataset.roomOpen; roomState.mode = 'desk'; roomState.time = null; page = 'Room'; render(); return; }
  const lib = e.target.closest('[data-room-library]');
  if (lib) { e.preventDefault(); roomState.mode = 'library'; roomState.view = null; page = 'Room'; render(); return; }
  if (page !== 'Room') return;
  const area = e.target.closest('[data-room-area]');
  if (area) { roomState.area = roomState.area === area.dataset.roomArea ? null : area.dataset.roomArea; roomState.query = ''; const f = $('#room-find'); if (f) f.value = ''; const notes = roomNotes(), areas = roomAreas(notes); roomLibraryPanels(areas, notes); roomLibraryPaint(areas, notes, !roomState.area); return; }
  const claim = e.target.closest('[data-room-claim]');
  if (claim) { roomClaimAction(claim.dataset.roomClaim, claim.dataset.id).catch(report); return; }
  const li = e.target.closest('.room-claim-list li');
  if (li && !e.target.closest('button')) {
    const c = roomState.model?.claims.find(x => x.label === li.dataset.claim);
    const card = c && roomDeskScene(roomState.model, roomModule.stateAt(roomState.model, roomState.time)).find(k => k.source === c.quotes.find(q => q.found)?.source);
    if (card) roomFly(card);
    return;
  }
  const b = e.target.closest('[data-room]');
  if (!b) return;
  const act = b.dataset.room;
  if (act === 'back') { clearInterval(roomState.live); page = 'Research'; render(); }
  if (act === 'replay') roomReplay();
  if (act === 'mode-desk' && roomState.job) { roomState.mode = 'desk'; render(); }
  if (act === 'mode-library') { roomState.mode = 'library'; roomState.view = null; render(); }
  if (act === 'import') workflowFilePicker();
  if (act === 'start') roomStart().catch(report);
});

// The three answers a quote check can lead to. Each changes the claim itself.
async function roomClaimAction(kind, id) {
  const file = data.files.find(f => f.id === id); if (!file?.research) return;
  if (kind === 'narrow') file.research.quotes = (file.research.quotes || []).filter(q => data.files.find(f => f.id === q.id)?.text?.includes(q.excerpt));
  if (kind === 'review') file.research.state = 'pending';
  if (kind === 'drop') { if (!await confirmRemoval('Drop this claim?', 'It is kept out of the draft and everything that follows. You can review it again from Research.', 'Drop claim')) return; file.research.state = 'rejected'; }
  file.updatedAt = Date.now();
  await save();
  toast(kind === 'narrow' ? 'The claim now cites only the quotes that were found.' : kind === 'review' ? 'The claim is back in review.' : 'The claim was dropped.');
  render();
}

// What is on the desk right now, for the browser checks.
function roomInspect() {
  const desk = roomState.desk;
  return {mode: roomState.mode, flown: roomState.flown, view: desk?.getView() || null, marks: (desk?.marks() || []).map(m => ({claim: m.claim, card: m.card, missing: !!m.missing})),
    threads: [...roomState.threads.values()].map(t => ({claim: t.claim, card: t.card, tone: t.tone, dashed: !!t.dashed})), picked: roomState.picked.slice(), area: roomState.area};
}

const roomBaseRender = render;
render = function () {
  document.body.classList.toggle('room-page', page === 'Room');
  if (page === 'Room') { renderRoom(); return; }
  if (roomState.desk) { roomState.desk.destroy(); roomState.desk = null; }
  roomBaseRender();
};
