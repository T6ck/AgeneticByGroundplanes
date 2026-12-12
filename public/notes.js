'use strict';
// ════════════════════════════════════════════════════════════════════
// NOTES
// A writing surface that never needs the graph. Notes are Markdown: front
// matter, [[wiki links]], #tags, tasks, tables and callouts all work, and
// everything the side panels show (outline, properties, backlinks,
// mentions, history) is read from the note text by notes-index.mjs. On the
// desktop a folder can be opened as the vault, so the same notes are plain
// files any other editor can open.
// ════════════════════════════════════════════════════════════════════
let notesModules = null;
const notesReady = Promise.all([import('./notes-index.mjs'), import('./notes-markdown.mjs')])
  .then(([index, markdown]) => { notesModules = {index, markdown}; });
const notesState = {
  current: null, query: '', dirty: false, timer: 0, previewTimer: 0, picker: null, vault: undefined,
  mode: (() => { try { return localStorage.getItem('agenetic:notes:mode') || 'split'; } catch { return 'split'; } })()
};
const notesVaultApi = () => window.ageneticDesktop?.vault || null;

function notesFiles() {
  const ids = new Set(spaceNodes().filter(n => n.kind === 'file').map(n => n.id));
  return data.files.filter(f => ids.has(f.id) && notesModules.index.isNote(f));
}
function notesTitle(file) { return notesModules.index.titleOf(file); }
function notesCurrent() { return data.files.find(f => f.id === notesState.current) || null; }
function notesIndexOptions() { return {attachments: notesState.vault?.others || []}; }
function notesIndexNow() { return notesModules.index.buildIndex(notesFiles(), notesIndexOptions()); }
// Obsidian's own settings for this vault (read only): new note folder, template folder, daily notes.
function notesObsidian() { return notesState.vault?.obsidian || {newNotes: '', templates: '', daily: {folder: '', template: '', format: ''}}; }
const notesFolderOf = (rel) => (rel && rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/') + 1) : '');
const notesUnder = (rel, folder) => !!folder && String(rel || '').toLowerCase().startsWith(folder.toLowerCase() + '/');
function notesWhen(time) {
  const d = new Date(time), now = new Date();
  const same = d.toDateString() === now.toDateString();
  return same ? d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : d.toLocaleDateString([], {month: 'short', day: 'numeric'}) + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
}
function notesStatus(text) { const el = $('#notes-status'); if (el) el.textContent = text; }
function notesPlain(text) { return String(text).replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/(^|\s)#{1,6}\s+/g, '$1').replace(/(^|\s)[-*+] \[[ xX]\]\s+/g, '$1').replace(/[*_=~`]+/g, ''); }
function notesWords(file) { return notesModules.index.wordCount(file.text).toLocaleString() + ' words'; }

// ── page ─────────────────────────────────────────────────────────────
function notesHeader() {
  const space = activeSpace();
  return '<header class="reading-bar"><b class="reading-brand">' + brandMark() + '<span>Agenetic<small>by Groundplanes</small></span></b>' +
    '<button class="reading-space" data-command="spaces">' + lineIcon('folder') + '<span>' + esc(space.name) + '</span>' + lineIcon('chevron') + '</button>' +
    '<div class="view-switch" aria-label="Workspace view"><button type="button" class="active" aria-pressed="true" data-open-notes>' + lineIcon('note') + 'Notes</button>' +
    '<button type="button" data-destination="workspace" aria-pressed="false">' + lineIcon('library') + 'Files</button>' +
    '<button type="button" data-destination="graph" aria-pressed="false">' + lineIcon('graph') + 'Graph</button>' +
    '<button type="button" data-open-research aria-pressed="false">' + lineIcon('review') + 'Research</button></div>' +
    '<nav><button data-navigate>Navigate</button><button data-global-appearance>Appearance</button><button data-profiles>Profiles</button></nav></header>';
}

function notesHighlight(text, query) {
  const terms = notesModules.index.parseQuery(query);
  const words = [...terms.terms, ...terms.phrases].filter(w => w.length > 1).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const safe = esc(text);
  if (!words.length) return safe;
  return safe.replace(new RegExp('(' + words.map(w => esc(w)).join('|') + ')', 'gi'), '<mark>$1</mark>');
}

function notesListHtml(files, index, current) {
  const N = notesModules.index, query = notesState.query.trim();
  const rows = query ? N.searchNotes(index, query, {limit: 300}) : files.map(f => ({id: f.id, title: notesTitle(f)})).sort((a, b) => a.title.localeCompare(b.title));
  if (!files.length) return '<p class="notes-quiet">No notes in this workspace yet.</p>';
  if (!rows.length) return '<p class="notes-quiet">Nothing matches “' + esc(query) + '”.</p>';
  return rows.map(r => {
    const file = data.files.find(f => f.id === r.id);
    return '<button class="notes-item" data-notes="open" data-id="' + esc(r.id) + '" aria-current="' + (r.id === current?.id) + '"><span>' + esc(r.title) + '</span>' +
      (query && r.snippet ? '<small>' + notesHighlight(notesPlain(r.snippet), query) + '</small>' : file?.vaultPath && file.vaultPath.includes('/') ? '<small>' + esc(file.vaultPath.slice(0, file.vaultPath.lastIndexOf('/'))) + '</small>' : '') + '</button>';
  }).join('');
}

function notesVaultHtml() {
  const api = notesVaultApi(), vault = notesState.vault;
  if (!api) return '';
  if (!vault) return '<section class="notes-vault"><h3>Folder vault</h3><p>Use a local Markdown folder or Obsidian vault.</p><button data-notes="vault-open">' + lineIcon('folder') + 'Open a folder</button></section>';
  return '<section class="notes-vault"><h3>Folder vault</h3><p><b>' + esc(vault.name) + '</b><small>' + esc(vault.root) + '</small></p>' +
    (vault.summary ? '<p class="notes-quiet">' + esc(vault.summary) + '</p>' : '') +
    '<div class="notes-row"><button data-notes="vault-sync">Read changes</button><button data-notes="vault-export">Export Markdown</button><button data-notes="vault-forget">Close folder</button></div></section>';
}

function notesLibrary(files, index, current) {
  const problems = index.unresolved.length + index.ambiguous.length;
  return '<aside class="notes-library" aria-label="Notes"><header><h2>Notes</h2><small>' + files.length + '</small></header>' +
    '<input type="search" id="notes-search" aria-label="Search notes" placeholder="Search notes" value="' + esc(notesState.query) + '" autocomplete="off">' +
    '<details class="notes-hint"><summary>Search tips</summary><code>tag:interview</code> · <code>"exact words"</code> · <code>-skip</code></details>' +
    '<div class="notes-row"><button data-notes="new">' + lineIcon('plus') + 'New note</button><button data-notes="today">Today</button><button data-notes="template">From template</button></div>' +
    notesVaultHtml() +
    '<nav class="notes-list" id="notes-list">' + notesListHtml(files, index, current) + '</nav>' +
    (index.tags.length ? '<section class="notes-tags"><h3>Tags</h3><div>' + index.tags.slice(0, 60).map(t => '<button data-notes="tag" data-tag="' + esc(t.tag) + '" aria-pressed="' + (notesState.query.trim().toLowerCase() === 'tag:' + t.tag.toLowerCase()) + '">#' + esc(t.tag) + '<small>' + t.ids.length + '</small></button>').join('') + '</div></section>' : '') +
    (problems ? '<button class="notes-problems" data-notes="problems">' + problems + ' link' + (problems === 1 ? '' : 's') + ' need attention</button>' : '') +
    (index.duplicates.length ? '<button class="notes-problems" data-notes="duplicates">Review identical notes · ' + index.duplicates.length + '</button>' : '') + '</aside>';
}

function notesEditorHtml(file, index) {
  if (!file) {
    return '<section class="notes-editor notes-blank"><div><span class="section-kicker">' + esc(activeSpace().name) + '</span><h1>Write the first note</h1>' +
      '<p>Notes are Markdown. Link with <code>[[Note name]]</code>, tag with <code>#topic</code>, and add properties between <code>---</code> lines at the top.</p>' +
      '<div class="notes-row"><button class="primary" data-notes="new">New note</button>' + (notesVaultApi() && !notesState.vault ? '<button data-notes="vault-open">Open a folder</button>' : '') + '</div></div></section>';
  }
  const readOnly = !!file.research;
  return '<section class="notes-editor" aria-label="Note"><header class="notes-head">' +
    '<input class="notes-title" id="notes-title" value="' + esc(notesTitle(file)) + '" aria-label="Note title" maxlength="120" spellcheck="false"' + (readOnly ? ' readonly' : '') + '>' +
    '<div class="notes-modes" role="radiogroup" aria-label="Editor view">' + [['edit', 'Write'], ['split', 'Split'], ['read', 'Read']].map(([key, label]) => '<button role="radio" data-notes="mode" data-mode="' + key + '" aria-checked="' + (notesState.mode === key) + '">' + label + '</button>').join('') + '</div>' +
    '<span class="notes-status" id="notes-status" role="status">' + (readOnly ? 'Research note · read only' : notesState.dirty ? 'Unsaved changes' : 'Saved') + ' · ' + notesWords(file) + '</span></header>' +
    (file.vaultPath ? '<div class="notes-path">' + lineIcon('folder') + esc(file.vaultPath) + (file.vaultMissing ? ' <b>· missing from the folder</b>' : '') + '</div>' : '') +
    '<div class="notes-body"><div class="notes-source"><textarea id="notes-source" spellcheck="true" aria-label="Markdown"' + (readOnly ? ' readonly' : '') + '>' + esc(file.text) + '</textarea>' +
    '<div class="notes-picker" id="notes-picker" role="listbox" aria-label="Link to a note" hidden></div></div>' +
    '<article class="notes-preview md" id="notes-preview" aria-label="Reading view" tabindex="0"></article></div></section>';
}

function notesPropertyInput(key, value) {
  const type = notesModules.index.propertyType(value), name = ' data-prop="' + esc(key) + '" data-type="' + type + '" aria-label="' + esc(key) + '"';
  if (type === 'checkbox') return '<input type="checkbox"' + name + (value ? ' checked' : '') + '>';
  if (type === 'list') return '<input' + name + ' value="' + esc(value.join(', ')) + '">';
  if (type === 'number') return '<input type="number"' + name + ' value="' + esc(value) + '">';
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return '<input type="date"' + name + ' value="' + esc(value) + '">';
  return '<input' + name + ' value="' + esc(value ?? '') + '">';
}

function notesContextHtml(file, index) {
  if (!file) return '';
  const N = notesModules.index, entry = index.notes.get(file.id) || {headings: [], properties: {}, propertyErrors: []};
  const back = [...new Map((index.backlinks.get(file.id) || []).map(link => [link.from, link])).values()], mentions = N.unlinkedMentions(index, file.id);
  const out = [], seen = new Set();
  for (const link of index.outgoing.get(file.id) || []) { const key = (link.to || '') + '|' + link.target.toLowerCase(); if (!seen.has(key)) { seen.add(key); out.push(link); } }
  const versions = (data.noteHistory?.[file.id] || []).slice().reverse();
  const readOnly = !!file.research;
  const section = (title, count, body) => '<section><h3>' + title + (count !== undefined ? '<small>' + count + '</small>' : '') + '</h3>' + body + '</section>';
  const props = Object.entries(entry.properties);
  return section('Outline', undefined, entry.headings.length ? '<ol class="notes-outline">' + entry.headings.map(h => '<li data-level="' + h.level + '"><button data-notes="heading" data-text="' + esc(h.text) + '">' + esc(h.text) + '</button></li>').join('') + '</ol>' : '<p class="notes-quiet">Headings you write appear here.</p>') +
    section('Properties', props.length || undefined, (props.length ? '<div class="notes-props">' + props.map(([key, value]) => '<label><span>' + esc(key) + '</span>' + notesPropertyInput(key, value) + (readOnly ? '' : '<button data-notes="prop-remove" data-key="' + esc(key) + '" aria-label="Remove ' + esc(key) + '">×</button>') + '</label>').join('') + '</div>' : '') +
      (entry.propertyErrors.length ? '<p class="notes-quiet">Line ' + entry.propertyErrors.map(e => e.line).join(', ') + ' of the properties could not be read. It is kept as written.</p>' : '') +
      (readOnly ? '' : '<form class="notes-add-prop" id="notes-add-prop"><input name="key" placeholder="Property" aria-label="New property name" maxlength="60" required><input name="value" placeholder="Value" aria-label="New property value"><button>Add</button></form>')) +
    section('Linked from', back.length, back.length ? back.map(b => '<button class="notes-ref" data-notes="open" data-id="' + esc(b.from) + '"><strong>' + esc(b.title) + '</strong><small>' + esc(notesPlain(b.context)) + '</small></button>').join('') : '<p class="notes-quiet">No other note links here yet.</p>') +
    section('Mentioned without a link', mentions.length, mentions.length ? mentions.map(m => '<div class="notes-ref"><button data-notes="open" data-id="' + esc(m.from) + '"><strong>' + esc(m.title) + '</strong><small>' + esc(notesPlain(m.context)) + '</small></button><button data-notes="link-mention" data-id="' + esc(m.from) + '" data-name="' + esc(m.name) + '">Link</button></div>').join('') : '<p class="notes-quiet">No plain mentions of this title.</p>') +
    section('Links out', out.length, out.length ? out.map(link => link.to
      ? '<button class="notes-ref" data-notes="open" data-id="' + esc(link.to) + '"><strong>' + esc(link.target) + '</strong></button>'
      : link.ambiguous ? '<div class="notes-ref is-warning"><strong>' + esc(link.target) + '</strong><small>' + link.ambiguous.length + ' notes have this name. Link with the folder path to choose one.</small></div>'
      : '<div class="notes-ref is-missing"><strong>' + esc(link.target) + '</strong><button data-notes="create" data-target="' + esc(link.target) + '">Create note</button></div>').join('') : '<p class="notes-quiet">Links you write appear here.</p>') +
    section('History', versions.length, versions.length ? '<ol class="notes-history">' + versions.slice(0, 20).map((v, i) => '<li><span>' + esc(notesWhen(v.time)) + '<small>' + N.wordCount(v.text).toLocaleString() + ' words</small></span>' + (i === 0 && v.text === file.text ? '<em>Current</em>' : '<button data-notes="compare" data-i="' + (versions.length - 1 - i) + '">Compare</button>' + (readOnly ? '' : '<button data-notes="restore" data-i="' + (versions.length - 1 - i) + '">Restore</button>')) + '</li>').join('') + '</ol>' : '<p class="notes-quiet">Saved versions appear here as you write.</p>');
}

function notesEmbed(name) {
  if (/\.(png|jpe?g|gif|webp|svg)$/i.test(name)) return '<span class="md-embed" data-embed="' + esc(name) + '">' + esc(name) + '</span>';
  return null;
}

function notesPaintPreview(file, index) {
  const el = $('#notes-preview');
  if (!el || !file) return;
  const html = notesModules.markdown.renderMarkdown(file.text, {resolve: index.resolve, embed: notesEmbed});
  const entry = index.notes.get(file.id);
  el.innerHTML = (entry?.tags.length ? '<p class="notes-preview-tags">' + entry.tags.map(t => '<a class="md-tag" href="#" data-tag="' + esc(t) + '">#' + esc(t) + '</a>').join(' ') + '</p>' : '') +
    (html || '<p class="notes-quiet">Nothing written yet.</p>');
  notesLoadEmbeds(el).catch(() => {});
}

async function notesLoadEmbeds(root) {
  for (const span of root.querySelectorAll('[data-embed]')) {
    const name = span.dataset.embed, key = name.toLowerCase();
    const file = data.files.find(f => f.name.toLowerCase() === key || (f.vaultPath || '').toLowerCase() === key);
    let url = null;
    if (file && typeof blob === 'function') {
      const stored = await blob(file.id);
      if (stored && stored.size <= 8e6 && /^image\//.test(stored.type || '')) url = await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => done(null); r.readAsDataURL(stored); });
    }
    if (!url && notesState.vault && notesVaultApi()) {
      const current = notesCurrent();
      const folder = current?.vaultPath?.includes('/') ? current.vaultPath.slice(0, current.vaultPath.lastIndexOf('/') + 1) : '';
      for (const candidate of [folder + name, name, 'Attachments/' + name]) { url = await notesVaultApi().image(candidate).catch(() => null); if (url) break; }
    }
    if (url && span.isConnected) { const img = document.createElement('img'); img.src = url; img.alt = name; img.className = 'md-image'; span.replaceWith(img); }
  }
}

function renderNotes() {
  ensureStudio(); applyAppearance();
  document.body.classList.remove('mindspace', 'knowledge-mode', 'studio', 'immersive', 'model-library-page', 'research-desk-page');
  if (!notesModules) {
    $('#content').innerHTML = '<p role="status" class="notes-loading">Opening notes…</p>';
    notesReady.then(() => { if (page === 'Notes') render(); });
    return;
  }
  if (notesState.vault === undefined && notesVaultApi()) {
    notesState.vault = null;
    notesVaultApi().current().then(v => { notesState.vault = v ? {...v} : null; if (v && page === 'Notes') { render(); notesVaultSync({quiet: true}).catch(report); } }).catch(() => {});
  }
  const files = notesFiles(), index = notesModules.index.buildIndex(files, notesIndexOptions());
  const current = files.find(f => f.id === notesState.current) || files.slice().sort((a, b) => notesTitle(a).localeCompare(notesTitle(b)))[0] || null;
  notesState.current = current?.id || null;
  const host = $('#content');
  const scroll = host.querySelector('#notes-source')?.scrollTop || 0;
  host.innerHTML = '<main class="reading-workspace notes-workspace">' + notesHeader() + '<div class="notes-layout" data-mode="' + notesState.mode + '">' +
    notesLibrary(files, index, current) + notesEditorHtml(current, index) + '<aside class="notes-context" id="notes-context" aria-label="About this note">' + notesContextHtml(current, index) + '</aside></div></main>';
  const source = $('#notes-source');
  if (source) source.scrollTop = scroll;
  notesPaintPreview(current, index);
}

function notesRefreshSide() {
  const file = notesCurrent();
  if (!file || page !== 'Notes') return;
  const index = notesIndexNow();
  const context = $('#notes-context');
  // Never rebuild the panel under someone typing in it; it catches up when
  // focus leaves.
  if (context && context.contains(document.activeElement)) notesState.sideStale = true;
  else if (context) { const top = context.scrollTop; context.innerHTML = notesContextHtml(file, index); context.scrollTop = top; notesState.sideStale = false; }
  const list = $('#notes-list');
  if (list) list.innerHTML = notesListHtml(notesFiles(), index, file);
  notesPaintPreview(file, index);
}

// ── saving ───────────────────────────────────────────────────────────
let notesSaving = null, notesRevision = 0;
async function notesSave() {
  while (notesSaving) if (!await notesSaving) return false;
  if (!notesState.dirty) return true;
  notesSaving = notesSaveCurrent();
  try { return await notesSaving; } finally { notesSaving = null; }
}
async function notesSaveCurrent() {
  clearTimeout(notesState.timer);
  const file = notesCurrent();
  if (!notesState.dirty || !file) return true;
  notesState.dirty = false;
  notesStatus('Saving…');
  file.size = new Blob([file.text]).size;
  data.noteHistory ??= {};
  data.noteHistory[file.id] = notesModules.index.addVersion(data.noteHistory[file.id], file.text, Date.now());
  try {
    await save();
    if (file.vaultPath && notesState.vault) await notesVaultWrite(file);
    if (!notesState.dirty) notesStatus('Saved · ' + notesWords(file));
    notesRefreshSide();
    return true;
  } catch (error) {
    notesState.dirty = true;
    notesStatus('Not saved');
    report(error);
    return false;
  }
}
function notesSchedule() {
  notesRevision++;
  notesState.dirty = true;
  notesStatus('Unsaved changes');
  clearTimeout(notesState.timer);
  notesState.timer = setTimeout(() => notesSave().catch(report), 900);
  clearTimeout(notesState.previewTimer);
  notesState.previewTimer = setTimeout(() => { const file = notesCurrent(); if (file) notesPaintPreview(file, notesIndexNow()); }, 180);
}
async function notesWriteOther(file) {
  notesRevision++;
  file.size = new Blob([file.text]).size;
  if (file.vaultPath && notesState.vault) await notesVaultWrite(file);
}

function notesUniqueTitle(title, except) {
  const taken = new Set(notesFiles().filter(f => f.id !== except).map(f => notesModules.index.nameKey(notesTitle(f))));
  let candidate = title, n = 2;
  while (taken.has(notesModules.index.nameKey(candidate))) candidate = title + ' ' + n++;
  return candidate;
}

async function notesCreate(title, text = '', {open = true, folder} = {}) {
  notesRevision++;
  if (folder === undefined) folder = notesObsidian().newNotes ? notesObsidian().newNotes + '/' : '';
  const unique = notesUniqueTitle(title.trim() || 'Untitled');
  const file = {id: crypto.randomUUID(), name: unique + '.md', text, size: new Blob([text]).size};
  const space = activeSpace();
  data.files.push(file);
  if (space.id !== 'home' && !space.members.includes(file.id)) space.members.push(file.id);
  if (typeof log === 'function') log(unique, 'Note created', 'Vault');
  if (notesState.vault) {
    let path = folder + unique + '.md', made = await notesVaultApi().write({path, text, create: true}).catch(error => ({error}));
    for (let n = 2; made.conflict === 'exists' && n < 50; n++) { path = folder + unique + ' ' + n + '.md'; made = await notesVaultApi().write({path, text, create: true}).catch(error => ({error})); }
    if (made.mtime) Object.assign(file, {vaultPath: path, vaultRoot: notesState.vault.root, vaultMtime: made.mtime, vaultHash: made.hash});
    else toast('Saved in Agenetic only: ' + (made.error?.message || 'the folder refused the file.'));
  }
  await save();
  if (open) { notesState.current = file.id; render(); }
  return file;
}

async function notesRename(file, wanted) {
  notesRevision++;
  const N = notesModules.index, title = wanted.trim().replace(/\s+/g, ' '), old = notesTitle(file);
  const input = $('#notes-title');
  const undo = (message) => { if (input) input.value = old; if (message) toast(message); };
  if (title === old) return;
  if (!title) return undo('A note needs a title.');
  if (/[\\/:*?"<>|#^\[\]]/.test(title)) return undo('Titles cannot use \\ / : * ? " < > | # ^ [ or ].');
  if (notesFiles().some(f => f.id !== file.id && N.nameKey(notesTitle(f)) === N.nameKey(title))) return undo('Another note in this workspace already has that title.');
  if (!await notesSave()) return undo();
  const extension = (file.name.match(/\.(md|markdown|txt)$/i) || ['.md'])[0];
  let moved = null;
  if (file.vaultPath && notesState.vault) {
    const folder = file.vaultPath.includes('/') ? file.vaultPath.slice(0, file.vaultPath.lastIndexOf('/') + 1) : '';
    moved = await notesVaultApi().rename({from: file.vaultPath, to: folder + title + extension}).catch(error => ({error}));
    if (moved.conflict) return undo('A file with that name is already in the folder.');
    if (moved.error) return undo(moved.error.message);
    moved.from = file.vaultPath;
    Object.assign(file, {vaultPath: folder + title + extension, vaultMtime: moved.mtime});
  }
  const oldPath = file.vaultPath && moved ? moved.from : '';
  file.name = title + extension;
  let links = 0, touched = 0;
  for (const other of notesFiles()) {
    const result = N.renameLinks(other.text, old, title, oldPath ? {oldPath, newPath: file.vaultPath} : {});
    if (!result.count) continue;
    other.text = result.text; links += result.count; touched++;
    await notesWriteOther(other).catch(report);
  }
  await save();
  toast(links ? 'Renamed. Updated ' + links + ' link' + (links === 1 ? '' : 's') + ' in ' + touched + ' note' + (touched === 1 ? '' : 's') + '.' : 'Renamed.');
  render();
}

// ── templates and daily notes ────────────────────────────────────────
function notesTemplates() {
  const index = notesIndexNow();
  return notesFiles().filter(f => {
    const entry = index.notes.get(f.id);
    return entry && (entry.properties.template === true || entry.tags.some(t => t.toLowerCase() === 'template') || /^templates\//i.test(f.vaultPath || '') || notesUnder(f.vaultPath, notesObsidian().templates));
  });
}
function notesFromTemplate(template, title) {
  const N = notesModules.index;
  let text = N.applyTemplate(template.text, {title, date: new Date()});
  text = N.removeProperty(text, 'template');
  return text.replace(/(^|\s)#template\b/gi, '$1').replace(/^\s*\n/, '');
}
function notesTemplateDialog() {
  const templates = notesTemplates();
  if (!templates.length) {
    modal('New note from a template', '<p>A template is any note with <code>template: true</code> in its properties, the tag <code>#template</code>, or a place in a <code>Templates</code> folder. <code>{{title}}</code>, <code>{{date}}</code> and <code>{{time}}</code> are filled in when you use it.</p><button class="primary" data-notes="make-daily">Make a daily note template</button>');
    return;
  }
  modal('New note from a template', '<form id="notes-template-form" class="notes-template-form"><label class="field">Template<select name="template">' + templates.map(t => '<option value="' + esc(t.id) + '">' + esc(notesTitle(t)) + '</option>').join('') + '</select></label><label class="field">Title<input name="title" required maxlength="120" value="' + esc(notesModules.index.formatDate(new Date())) + '"></label><button class="primary">Create note</button></form>');
}

// ── folder vault ─────────────────────────────────────────────────────
async function notesVaultWrite(file) {
  const api = notesVaultApi();
  if (!api || !notesState.vault || file.vaultRoot !== notesState.vault.root) return;
  const result = await api.write({path: file.vaultPath, text: file.text, expected: file.vaultMtime, expectedHash: file.vaultHash});
  if (result.mtime) { file.vaultMtime = result.mtime; file.vaultHash = result.hash; file.vaultMissing = false; await save(); return; }
  if (result.conflict === 'changed') {
    const [disk] = await api.read([file.vaultPath]);
    const mine = file.text;
    file.text = disk.text; file.vaultMtime = disk.mtime; file.vaultHash = disk.hash; file.size = new Blob([file.text]).size;
    await notesCreate(notesTitle(file) + ' (conflict)', mine, {open: false, folder: notesFolderOf(file.vaultPath)});
    toast('This note was changed in another editor. The folder version is shown; your text is kept as “' + notesTitle(file) + ' (conflict)”.');
    if (notesState.current === file.id && page === 'Notes') render();
  }
}

let notesSyncing = null;
async function notesVaultSync(options = {}) {
  if (notesSyncing) return notesSyncing;
  notesSyncing = notesReadFolder(options);
  try { return await notesSyncing; } finally { notesSyncing = null; }
}
async function notesReadFolder({quiet = false} = {}) {
  const api = notesVaultApi();
  if (!api || !notesState.vault) return;
  if (!await notesSave()) return;
  const vault = notesState.vault, space = activeSpace(), revision = notesRevision;
  const stale = () => !vault || vault !== notesState.vault || space.id !== activeSpace().id ||
    notesState.dirty || notesSaving || revision !== notesRevision;
  const listing = await api.list();
  if (stale() || listing.root !== vault.root) return;
  const root = listing.root;
  vault.others = Array.isArray(listing.others) ? listing.others : [];
  if (api.settings) vault.obsidian = await api.settings().catch(() => vault.obsidian);
  const mine = data.files.filter(f => f.vaultRoot === root && f.vaultPath);
  const byPath = new Map(mine.map(f => [f.vaultPath, f]));
  const wanted = listing.files.filter(item => { const f = byPath.get(item.path); return !f || f.vaultMtime !== item.mtime || f.vaultMissing; }).map(item => item.path);
  let added = 0, updated = 0, restored = 0, relocated = 0;
  const incoming = [];
  const present = new Set(listing.files.map(f => f.path));
  for (let i = 0; i < wanted.length; i += 400) {
    incoming.push(...await api.read(wanted.slice(i, i + 400)));
    if (stale()) {
      if (!quiet) toast('Notes changed during refresh. Read changes again after saving.');
      return;
    }
  }
  for (const item of incoming) {
      if (item.missing) continue;
      const existing = byPath.get(item.path);
      if (existing) {
        if (existing.text !== item.text) { existing.text = item.text; existing.size = new Blob([item.text]).size; updated++; }
        if (existing.vaultMissing) restored++;
        existing.vaultMtime = item.mtime; existing.vaultHash = item.hash; existing.vaultMissing = false;
        continue;
      }
      // A note moved or renamed in another editor: same text, old path gone. Keep the note,
      // its history and its place in spaces, and follow it to the new path.
      const moved = mine.find(f => !present.has(f.vaultPath) && !f.vaultMoved && f.text === item.text);
      if (moved) {
        byPath.delete(moved.vaultPath);
        Object.assign(moved, {vaultPath: item.path, name: item.path.slice(item.path.lastIndexOf('/') + 1), vaultMtime: item.mtime, vaultHash: item.hash, vaultMissing: false, vaultMoved: true});
        byPath.set(item.path, moved); relocated++;
        continue;
      }
      const name = item.path.slice(item.path.lastIndexOf('/') + 1);
      const file = {id: crypto.randomUUID(), name, text: item.text, size: new Blob([item.text]).size, vaultPath: item.path, vaultRoot: root, vaultMtime: item.mtime, vaultHash: item.hash};
      data.files.push(file);
      if (space.id !== 'home' && !space.members.includes(file.id)) space.members.push(file.id);
      added++;
  }
  let missing = 0;
  for (const f of mine) { if (f.vaultMoved) { delete f.vaultMoved; continue; } if (!present.has(f.vaultPath) && !f.vaultMissing) { f.vaultMissing = true; missing++; } }
  const parts = [listing.files.length + ' Markdown files'];
  if (listing.attachments) parts.push(listing.attachments + ' other files left in place');
  if (listing.skipped.large) parts.push(listing.skipped.large + ' over 2 MB skipped');
  if (listing.skipped.more) parts.push(listing.skipped.more + ' beyond 20,000 skipped');
  notesState.vault.summary = parts.join(' · ');
  if (added || updated || missing || relocated || wanted.length) await save();
  if (stale()) return;
  const any = added || updated || missing || restored || relocated;
  if (!quiet || any) toast(any ? 'Folder read: ' + [restored && restored + ' restored', added && added + ' new', updated && updated + ' changed', relocated && relocated + ' moved', missing && missing + ' missing'].filter(Boolean).join(', ') + '.' : 'The folder and Agenetic already match.');
  if (page === 'Notes' && (!quiet || any)) render();
}

async function notesVaultOpen() {
  const api = notesVaultApi();
  if (!api) return;
  if (!await notesSave()) return;
  if (notesSyncing) await notesSyncing;
  const chosen = await api.choose();
  if (!chosen) return;
  notesState.vault = {...chosen};
  render();
  await notesVaultSync();
}

// ── link picker ──────────────────────────────────────────────────────
function notesPickerCheck(area) {
  const picker = $('#notes-picker');
  if (!picker) return;
  const caret = area.selectionStart, before = area.value.slice(Math.max(0, caret - 160), caret);
  const match = /(?:^|[^\\])\[\[([^\[\]\n|#]*)$/.exec(before);
  if (!match || area.selectionStart !== area.selectionEnd) { picker.hidden = true; notesState.picker = null; return; }
  const query = match[1].toLowerCase(), current = notesCurrent();
  const titles = notesFiles().filter(f => f.id !== current?.id).map(notesTitle)
    .filter(title => title.toLowerCase().includes(query))
    .sort((a, b) => (a.toLowerCase().startsWith(query) ? 0 : 1) - (b.toLowerCase().startsWith(query) ? 0 : 1) || a.localeCompare(b)).slice(0, 8);
  const create = match[1].trim() && !titles.some(t => t.toLowerCase() === query.trim());
  const items = titles.map(title => ({title})).concat(create ? [{title: match[1].trim(), create: true}] : []);
  if (!items.length) { picker.hidden = true; notesState.picker = null; return; }
  notesState.picker = {start: caret - match[1].length, items, active: 0};
  notesPaintPicker();
}
function notesPaintPicker() {
  const picker = $('#notes-picker'), state = notesState.picker;
  if (!picker || !state) return;
  picker.innerHTML = '<small>Link to</small>' + state.items.map((item, i) => '<button type="button" role="option" data-notes="pick" data-i="' + i + '" aria-selected="' + (i === state.active) + '">' + (item.create ? 'New note “' + esc(item.title) + '”' : esc(item.title)) + '</button>').join('');
  picker.hidden = false;
}
function notesPick(i) {
  const area = $('#notes-source'), state = notesState.picker;
  if (!area || !state || !state.items[i]) return;
  const title = state.items[i].title, caret = area.selectionStart;
  const after = area.value.slice(caret).startsWith(']]') ? '' : ']]';
  area.value = area.value.slice(0, state.start) + title + after + area.value.slice(caret);
  const position = state.start + title.length + 2;
  area.setSelectionRange(position, position);
  area.focus();
  $('#notes-picker').hidden = true; notesState.picker = null;
  const file = notesCurrent();
  file.text = area.value;
  notesSchedule();
}

function notesScrollToHeading(text) {
  const N = notesModules.index, slug = N.headingSlug(text);
  const target = $('#notes-preview')?.querySelector('[id="h-' + CSS.escape(slug) + '"]');
  if (target && notesState.mode !== 'edit') target.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  const area = $('#notes-source'), file = notesCurrent();
  if (!area || !file || notesState.mode === 'read') return;
  const heading = N.extractHeadings(N.splitFrontmatter(file.text).body).find(h => h.text === text);
  if (!heading) return;
  const lines = file.text.split('\n'), skip = file.text.slice(0, N.splitFrontmatter(file.text).offset).split('\n').length - 1;
  const offset = lines.slice(0, heading.line + skip).reduce((sum, line) => sum + line.length + 1, 0);
  area.focus(); area.setSelectionRange(offset, offset);
  area.scrollTop = Math.max(0, (heading.line + skip) * parseFloat(getComputedStyle(area).lineHeight || '22') - 40);
}

async function notesOpen(id, heading) {
  if (id !== notesState.current && !await notesSave()) return;
  notesState.current = id;
  if (page !== 'Notes') page = 'Notes';
  render();
  if (heading) requestAnimationFrame(() => {
    const el = $('#notes-preview')?.querySelector('#' + CSS.escape(heading));
    if (el) el.scrollIntoView({block: 'start'});
  });
}

async function notesSetText(file, text) {
  notesRevision++;
  file.text = text;
  const area = $('#notes-source');
  if (area && notesState.current === file.id) area.value = text;
  notesState.dirty = true;
  await notesSave();
}

function notesProblemsDialog() {
  const index = notesIndexNow();
  const row = (p, note) => '<li><button data-notes="open" data-id="' + esc(p.from) + '"><strong>' + esc(p.title) + '</strong> links to <b>' + esc(p.target) + '</b></button><small>' + note + '</small></li>';
  modal('Links that need attention', '<p>Missing notes can be created from the note itself. When two notes share a name, link with the folder path, such as <code>[[Projects/Plan]]</code>.</p><ul class="notes-problem-list">' +
    index.unresolved.map(p => row(p, 'No note has this name')).join('') + index.ambiguous.map(p => row(p, p.ids.length + ' notes have this name')).join('') + '</ul>');
}

// ── events ───────────────────────────────────────────────────────────
document.addEventListener('click', e => {
  const opener = e.target.closest('[data-open-notes],[data-destination="notes"]');
  if (opener) {
    e.preventDefault();
    (async () => { if (typeof projectLeave === 'function') await projectLeave(); if (!await saveEditor()) return; $('#dialog').open && $('#dialog').close(); page = 'Notes'; render(); })().catch(report);
    return;
  }
  const preview = e.target.closest('#notes-preview a');
  if (preview) {
    e.preventDefault();
    if (preview.dataset.noteId) return notesOpen(preview.dataset.noteId, preview.dataset.heading).catch(report);
    if (preview.dataset.tag) { notesState.query = 'tag:' + preview.dataset.tag; return render(); }
    if (preview.dataset.target) { const target = preview.dataset.target.replace(/\.(md|markdown)$/i, ''); return notesCreate(target.slice(target.lastIndexOf('/') + 1)).catch(report); }
    if (preview.dataset.heading) { const el = $('#notes-preview').querySelector('#' + CSS.escape(preview.dataset.heading)); if (el) el.scrollIntoView({block: 'start'}); return; }
    if (preview.classList.contains('md-external')) { window.open(preview.href, '_blank', 'noopener'); return; }
    return;
  }
  const b = e.target.closest('[data-notes]');
  if (!b) return;
  const action = b.dataset.notes, file = notesCurrent();
  (async () => {
    if (action === 'open') { $('#dialog').open && $('#dialog').close(); return notesOpen(b.dataset.id); }
    if (action === 'new') { if (!await notesSave()) return; await notesCreate('Untitled'); const title = $('#notes-title'); title?.focus(); title?.select(); return; }
    if (action === 'today') {
      if (!await notesSave()) return;
      const N = notesModules.index, setup = notesObsidian().daily, title = N.formatDate(new Date(), setup.format || 'YYYY-MM-DD');
      const existing = notesFiles().find(f => N.nameKey(notesTitle(f)) === N.nameKey(title));
      if (existing) return notesOpen(existing.id);
      // Obsidian's daily notes setting first: its template and its folder.
      const named = setup.template && notesFiles().find(f => f.vaultPath && N.nameKey(f.vaultPath) === N.nameKey(setup.template));
      const daily = named || notesTemplates().find(t => /daily/i.test(notesTitle(t)));
      return notesCreate(title, daily ? notesFromTemplate(daily, title) : '# ' + title + '\n\n', setup.folder ? {folder: setup.folder + '/'} : {});
    }
    if (action === 'template') return notesTemplateDialog();
    if (action === 'make-daily') {
      $('#dialog').close();
      return notesCreate('Daily note template', '---\ntemplate: true\n---\n# {{date}}\n\n## Plan\n- [ ] \n\n## Notes\n\n## Links\n');
    }
    if (action === 'mode') {
      notesState.mode = b.dataset.mode;
      try { localStorage.setItem('agenetic:notes:mode', notesState.mode); } catch {}
      $('.notes-layout').dataset.mode = notesState.mode;
      document.querySelectorAll('[data-notes=mode]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      if (notesState.mode !== 'read') $('#notes-source')?.focus();
      return;
    }
    if (action === 'tag') { const tag = 'tag:' + b.dataset.tag; notesState.query = notesState.query.trim().toLowerCase() === tag.toLowerCase() ? '' : tag; return render(); }
    if (action === 'heading') return notesScrollToHeading(b.dataset.text);
    if (action === 'pick') return notesPick(Number(b.dataset.i));
    if (action === 'duplicates') {
      const groups = notesIndexNow().duplicates;
      return modal('Identical notes', '<p>Compare the original notes before deciding which to keep. Nothing is deleted.</p>' +
        groups.map(group => '<ul class="notes-problem-list">' + group.map(note =>
          '<li><button data-notes="open" data-id="' + esc(note.id) + '">' + esc(note.path || note.title) + '</button></li>'
        ).join('') + '</ul>').join(''));
    }
    if (action === 'problems') return notesProblemsDialog();
    if (action === 'create') return notesCreate(b.dataset.target.slice(b.dataset.target.lastIndexOf('/') + 1));
    if (!file) return;
    if (action === 'link-mention') {
      const other = data.files.find(f => f.id === b.dataset.id);
      if (!other) return;
      const result = notesModules.index.linkFirstMention(other.text, notesTitle(file));
      if (!result.changed) return toast('That mention has already changed.');
      other.text = result.text; await notesWriteOther(other); await save(); notesRefreshSide(); toast('Linked in ' + notesTitle(other) + '.');
      return;
    }
    if (action === 'prop-remove') return notesSetText(file, notesModules.index.removeProperty(file.text, b.dataset.key)).then(() => render());
    if (action === 'compare' || action === 'restore') {
      const version = (data.noteHistory?.[file.id] || [])[Number(b.dataset.i)];
      if (!version) return;
      if (action === 'compare') {
        const diff = notesModules.index.diffLines(version.text, file.text);
        const changed = diff.filter(d => d.op !== '=').length;
        return modal('Changes since ' + notesWhen(version.time), '<p>' + (changed ? 'Lines removed since then are struck through; lines added are marked.' : 'This version matches the note.') + '</p><pre class="notes-diff">' + diff.map(d => '<span class="' + (d.op === '+' ? 'add' : d.op === '-' ? 'del' : '') + '">' + esc(d.text || ' ') + '</span>').join('\n') + '</pre>');
      }
      data.noteHistory[file.id] = notesModules.index.addVersion(data.noteHistory[file.id], file.text, Date.now(), {gap: 0});
      await notesSetText(file, version.text);
      toast('Restored the version from ' + notesWhen(version.time) + '. The text it replaced is in History.');
      return render();
    }
    if (action === 'vault-open') return notesVaultOpen();
    if (action === 'vault-sync') return notesVaultSync();
    if (action === 'vault-forget') { if (!await notesSave()) return; notesRevision++; await notesVaultApi().forget(); notesState.vault = null; toast('Folder closed. The notes stay in Agenetic; the files stay in the folder.'); return render(); }
    if (action === 'vault-export') {
      const used = new Set();
      const notes = notesFiles().map(f => { let path = f.vaultPath || notesTitle(f).replace(/[\\/:*?"<>|]/g, '-') + '.md'; while (used.has(path.toLowerCase())) path = path.replace(/(\.md)$/i, ' copy$1'); used.add(path.toLowerCase()); return {path, text: f.text}; });
      const result = await notesVaultApi().exportNotes(notes);
      if (result) toast('Exported ' + result.written + ' note' + (result.written === 1 ? '' : 's') + (result.skipped ? '; ' + result.skipped + ' skipped because a file was already there' : '') + '.');
      return;
    }
  })().catch(report);
});

document.addEventListener('input', e => {
  if (e.target.id === 'notes-source') {
    const file = notesCurrent();
    if (!file || file.research) return;
    file.text = e.target.value;
    notesSchedule();
    notesPickerCheck(e.target);
    return;
  }
  if (e.target.id === 'notes-search') {
    notesState.query = e.target.value;
    const list = $('#notes-list');
    if (list) list.innerHTML = notesListHtml(notesFiles(), notesIndexNow(), notesCurrent());
  }
});

document.addEventListener('change', e => {
  const file = notesCurrent();
  if (!file || page !== 'Notes') return;
  if (e.target.id === 'notes-title') return notesRename(file, e.target.value).catch(report);
  if (e.target.matches('#notes-preview input[data-task-line]')) {
    if (file.research) return;
    return notesSetText(file, notesModules.markdown.toggleTask(file.text, Number(e.target.dataset.taskLine))).catch(report);
  }
  if (e.target.matches('[data-prop]')) {
    const key = e.target.dataset.prop, type = e.target.dataset.type;
    const value = type === 'checkbox' ? e.target.checked : type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : type === 'list' ? e.target.value.split(',').map(v => v.trim()).filter(Boolean) : e.target.value;
    return notesSetText(file, notesModules.index.setProperty(file.text, key, value)).catch(report);
  }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'notes-add-prop') {
    e.preventDefault();
    const file = notesCurrent(), form = new FormData(e.target);
    const key = String(form.get('key') || '').trim(), raw = String(form.get('value') || '').trim();
    if (!file || !key) return;
    const value = /^(true|false)$/i.test(raw) ? raw.toLowerCase() === 'true' : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
    try { notesSetText(file, notesModules.index.setProperty(file.text, key, value)).then(() => render()).catch(report); } catch (error) { report(error); }
    return;
  }
  if (e.target.id === 'notes-template-form') {
    e.preventDefault();
    const form = new FormData(e.target), template = data.files.find(f => f.id === form.get('template'));
    const title = String(form.get('title') || '').trim();
    if (!template || !title) return;
    $('#dialog').close();
    notesCreate(title, notesFromTemplate(template, title)).catch(report);
  }
});

document.addEventListener('keydown', e => {
  if (page !== 'Notes') return;
  const inNotes = e.target.closest?.('.notes-workspace');
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's' && inNotes) { e.preventDefault(); e.stopPropagation(); notesSave().catch(report); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e' && inNotes) {
    e.preventDefault(); e.stopPropagation();
    const next = notesState.mode === 'read' ? 'edit' : 'read';
    document.querySelector('[data-notes=mode][data-mode=' + next + ']')?.click();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.target.matches?.('#notes-source,#notes-title,#notes-search,.notes-context input')) { if (e.key.toLowerCase() !== 'k') e.stopPropagation(); return; }
  if (e.target.id === 'notes-source' && notesState.picker && !$('#notes-picker').hidden) {
    const state = notesState.picker;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); state.active = (state.active + (e.key === 'ArrowDown' ? 1 : state.items.length - 1)) % state.items.length; notesPaintPicker(); return; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); notesPick(state.active); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('#notes-picker').hidden = true; notesState.picker = null; }
  }
}, true);
document.addEventListener('focusout', e => {
  const context = $('#notes-context');
  if (!context || !notesState.sideStale || !context.contains(e.target) || context.contains(e.relatedTarget)) return;
  setTimeout(() => { if (notesState.sideStale && !context.contains(document.activeElement)) notesRefreshSide(); }, 0);
});
document.addEventListener('keyup', e => { if (e.target.id === 'notes-source' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) notesPickerCheck(e.target); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && page === 'Notes') notesSave().catch(() => {}); });
window.addEventListener('focus', () => { if (page === 'Notes' && notesState.vault) notesVaultSync({quiet: true}).catch(() => notesStatus('Folder unavailable · Retry Read changes')); });

const notesBaseSaveEditor = saveEditor;
saveEditor = async function (...args) {
  if (notesModules && notesState.dirty && !await notesSave()) return false;
  return notesBaseSaveEditor.apply(this, args);
};

const notesBaseNavigate = navigateDialog;
navigateDialog = function (...args) {
  notesBaseNavigate.apply(this, args);
  const list = document.querySelector('#dialog .destination-list');
  if (list && !list.querySelector('[data-destination="notes"]')) list.insertAdjacentHTML('afterbegin', '<button data-destination="notes"><strong>Notes</strong><span>Write, link and search Markdown notes</span>' + lineIcon('arrow') + '</button>');
  // On a narrow window the header keeps only this menu, so everything the
  // header offers on a wide one is reachable from here as well.
  if (list && !list.querySelector('.navigation-tools')) list.insertAdjacentHTML('afterend', '<div class="destination-list navigation-tools" aria-label="This device">' +
    '<button type="button" data-command="spaces"><strong>Workspaces</strong><span>Switch to another workspace or make a new one</span>' + lineIcon('arrow') + '</button>' +
    '<button type="button" data-global-appearance><strong>Appearance</strong><span>Theme, type and motion</span>' + lineIcon('arrow') + '</button>' +
    '<button type="button" data-profiles><strong>Profiles</strong><span>Separate local vaults on this computer</span>' + lineIcon('arrow') + '</button>' +
    '<button type="button" data-account><strong>Your profile</strong><span>Name and picture shown on what you share</span>' + lineIcon('arrow') + '</button></div>');
};
document.addEventListener('click', e => {
  if (e.target.closest?.('#dialog .navigation-tools [data-global-appearance]')) $('#dialog').close();
}, true);

// ── one set of workspace tabs everywhere ─────────────────────────────
// Every page used to build its own switch: Files had three tabs, Graph
// three different ones, Research another three, and Notes was added to
// some of them afterwards. One definition now, in one order, on every
// page, with the current page marked.
const WORKSPACE_TABS = [
  ['graph', 'graph', 'Graph', 'data-reading="map"'],
  ['notes', 'note', 'Notes', 'data-open-notes'],
  ['files', 'library', 'Files', 'data-reading="home"'],
  ['canvas', 'canvas', 'Canvas', 'data-open-canvas'],
  ['research', 'review', 'Research', 'data-open-research']
];
function workspaceTabCurrent() {
  if (page === 'Notes') return 'notes';
  if (page === 'Workspace') return 'files';
  if (page === 'Research') return 'research';
  if (page === 'Graph' || page === 'Overview') return activeSpace().viewMode === 'canvas' ? 'canvas' : 'graph';
  return '';
}
function workspaceTabs() {
  const current = workspaceTabCurrent();
  return WORKSPACE_TABS.map(([key, icon, label, attr]) => '<button type="button" ' + attr + ' data-tab="' + key + '" aria-pressed="' + (key === current) + '"' + (key === current ? ' class="active" aria-current="page"' : '') + '>' + lineIcon(icon) + label + '</button>').join('');
}
function notesIsNoteId(id) {
  const file = data?.files?.find(f => f.id === id);
  return !!(file && notesModules?.index.isNote(file));
}
// Every workspace page wears one header: brand, the workspace it is showing,
// the five tabs, then the page's own actions, then Navigate, Appearance,
// Profiles and the account. Older scripts draw three different headers; this
// moves their existing buttons into that order (so their handlers keep
// working) and adds only what a page lacks.
function workspaceButton(html) {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild;
}
function workspaceHeaders() {
  const space = activeSpace();
  document.querySelectorAll('header.reading-bar, header.knowledge-header, header.space-header').forEach(header => {
    const tabs = header.querySelector('.view-switch[data-tabs]');
    if (!tabs) return;
    if (!header.classList.contains('workspace-header')) header.classList.add('workspace-header');
    let chip = header.querySelector('.reading-space');
    if (!chip) {
      chip = workspaceButton('<button type="button" class="reading-space" data-command="spaces">' + lineIcon('folder') + '<span></span>' + lineIcon('chevron') + '</button>');
      tabs.before(chip);
    }
    const name = chip.querySelector('span');
    if (name && name.textContent !== space.name) name.textContent = space.name;
    if (chip.getAttribute('aria-label') !== 'Workspace: ' + space.name) chip.setAttribute('aria-label', 'Workspace: ' + space.name);
    let tail = header.querySelector(':scope > nav.workspace-tail') || (header.classList.contains('reading-bar') ? header.querySelector(':scope > nav') : null);
    if (!tail) { tail = document.createElement('nav'); header.append(tail); }
    if (!tail.classList.contains('workspace-tail')) tail.classList.add('workspace-tail');
    if (tail.getAttribute('aria-label') !== 'Workspace tools') tail.setAttribute('aria-label', 'Workspace tools');
    const account = header.querySelector('[data-account]');
    if (account && !account.classList.contains('account-control')) account.classList.add('account-control');
    if (account && !account.querySelector('.identity-avatar')) account.innerHTML = '<span class="identity-avatar">' + account.innerHTML + '</span>';
    if (account && account.getAttribute('aria-label') !== 'Your profile') { account.setAttribute('aria-label', 'Your profile'); account.title = 'Your profile'; }
    const labels = [['[data-navigate]', 'menu', 'Navigate'], ['[data-network="appearance"], [data-global-appearance]', 'palette', 'Appearance'], ['[data-profiles]:not(.profile-control)', 'group', 'Profiles']];
    const want = [
      header.querySelector('[data-navigate]') || workspaceButton('<button type="button" data-navigate>Navigate</button>'),
      header.querySelector('[data-network="appearance"], [data-global-appearance]') || workspaceButton('<button type="button" data-global-appearance>Appearance</button>'),
      header.querySelector('[data-profiles]:not(.profile-control)') || workspaceButton('<button type="button" data-profiles>Profiles</button>'),
      header.querySelector('[data-account]') || (typeof identityAvatar === 'function' ? workspaceButton('<button type="button" class="account-control" data-account aria-label="Your profile" title="Your profile"><span class="identity-avatar">' + identityAvatar() + '</span></button>') : null)
    ].filter(Boolean);
    want.forEach(el => {
      const label = labels.find(([selector]) => el.matches(selector));
      if (!label || el.dataset.tail === label[2]) return;
      el.dataset.tail = label[2];
      el.innerHTML = lineIcon(label[1]) + '<span>' + label[2] + '</span>';
      el.setAttribute('aria-label', label[2]);
      el.title = label[2];
    });
    if (want.some((el, i) => tail.children[i] !== el) || tail.children.length !== want.length) {
      [...tail.children].filter(el => !want.includes(el)).forEach(el => el.remove());
      want.forEach(el => tail.append(el));
    }
  });
}
// Headers, the Files reader and the graph inspector are drawn by several
// older scripts at different moments; this pass runs after any of them
// and only touches what is not already in place.
let workspacePass = 0;
function workspaceCohere() {
  /* A pass can be queued while a profile is being swapped in; there is nothing to draw until its spaces exist. */
  if (!data?.spaces) { workspacePass = 0; return; }
  workspacePass = 0;
  if (!data) return;
  const signature = workspaceTabCurrent();
  document.querySelectorAll('.knowledge-header .view-switch, .reading-bar .view-switch, .space-header .canvas-view-switch').forEach(host => {
    if (host.dataset.tabs === signature) return;
    host.dataset.tabs = signature;
    host.setAttribute('aria-label', 'Workspace view');
    host.innerHTML = workspaceTabs();
  });
  workspaceHeaders();
  if (!notesModules) return;
  document.querySelectorAll('.reading-page[data-source-id] .reading-actions').forEach(actions => {
    const id = actions.closest('.reading-page').dataset.sourceId;
    if (actions.querySelector('[data-open-note]') || !notesIsNoteId(id)) return;
    actions.insertAdjacentHTML('afterbegin', '<button data-open-note="' + esc(id) + '">Open in Notes</button>');
  });
  const editor = document.querySelector('#studio-editor[data-key]');
  if (editor && !editor.querySelector('[data-open-note]') && notesIsNoteId(editor.dataset.key)) {
    editor.insertAdjacentHTML('afterbegin', '<button type="button" class="studio-open-notes" data-open-note="' + esc(editor.dataset.key) + '">Open in Notes</button>');
  }
}
new MutationObserver(() => { if (!workspacePass) workspacePass = requestAnimationFrame(workspaceCohere); })
  .observe(document.documentElement, {childList: true, subtree: true});
notesReady.then(() => { if (!workspacePass) workspacePass = requestAnimationFrame(workspaceCohere); });

document.addEventListener('click', e => {
  const canvas = e.target.closest('[data-open-canvas]');
  const note = e.target.closest('[data-open-note]');
  const write = e.target.closest('[data-reading="note"]');
  if (!canvas && !note && !write) return;
  e.preventDefault();
  e.stopPropagation();
  (async () => {
    if (typeof projectLeave === 'function') await projectLeave();
    if (!await saveEditor()) return;
    if ($('#dialog').open) $('#dialog').close();
    if (canvas) {
      page = 'Graph'; activeSpace().viewMode = 'canvas';
      if (typeof studio === 'object') { studio.inspector = false; studio.selected.clear(); }
      await save(); render(); return;
    }
    await notesReady;
    if (note) { notesState.current = note.dataset.openNote; page = 'Notes'; render(); return; }
    page = 'Notes';
    await notesCreate('Untitled');
    const title = $('#notes-title'); title?.focus(); title?.select();
  })().catch(report);
}, true);

const notesBaseRender = render;
render = function () {
  document.body.classList.toggle('notes-page', page === 'Notes');
  if (page === 'Notes') renderNotes();
  else notesBaseRender();
  workspaceCohere();
};
