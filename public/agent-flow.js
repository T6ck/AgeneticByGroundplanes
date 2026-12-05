'use strict';
// ═════════════════════════════════════════════════════════════════════
// AGENT FLOW
// One line across the top of Research takes an agent from set-up to work:
// who the agent is, what it reads, the question it keeps answering, and the
// rules it runs under. Then Start.
//
// What it reads can be an area that grows. Each check takes the notes in that
// area that are new or changed since the last check (four at most, newest
// first) and queues the question over them, so notes added to the area keep
// feeding the agent while Agenetic is open.
//
// Review stays with the person where judgement is needed. When the rule is
// on, a claim the model writes with an exact quote that appears exactly once
// in the named source becomes Evidence by itself, labelled as checked
// automatically. Anything else waits for review, and Supported is only ever
// a person's decision.
// ═════════════════════════════════════════════════════════════════════

const AGENT_FEED_MAX = 4;
const agentFlowOpen = {step: null};

function agentPlainName(file) { return String(file?.name || '').replace(/\.(md|markdown|txt|pdf)$/i, ''); }
function agentAreaOf(file) {
  const tags = typeof notesModules === 'object' && notesModules?.index ? notesModules.index.extractTags(file.text || '') : [];
  if (tags.length) return tags[0].replace(/^#/, '').replace(/^./, c => c.toUpperCase());
  const name = agentPlainName(file);
  return name.includes(' · ') ? name.split(' · ')[0] : 'Unsorted';
}
function agentReadable() {
  const files = workspaceSourceFiles(), byId = new Map(files.map(f => [f.id, f]));
  return files.filter(f => !f.research && researchSourceReady(f, byId));
}
function agentAreas() {
  const by = new Map();
  for (const f of agentReadable()) { const a = agentAreaOf(f); by.set(a, (by.get(a) || 0) + 1); }
  return [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function agentFingerprint(text) {
  let h = 5381; const s = String(text || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + s.length;
}
// The notes in the watched area that are new or changed since the last
// check, newest first, four at most.
function agentFeedPick(j) {
  const seen = j.feedSeen || {}, order = new Map(data.files.map((f, i) => [f.id, i]));
  return agentReadable().filter(f => agentAreaOf(f) === j.area && seen[f.id] !== agentFingerprint(f.text))
    .sort((a, b) => order.get(b.id) - order.get(a.id)).slice(0, AGENT_FEED_MAX);
}
function agentFeedCommit(j, files) { j.feedSeen ??= {}; for (const f of files) j.feedSeen[f.id] = agentFingerprint(f.text); }
function agentOf(j) { return j.agent ? data.agents.find(a => a.id === j.agent) || null : null; }

// An agent file is a note with `type: agent` in its properties. Its text is
// the agent's standing instructions and its properties (role, model) fill the
// agent, so the agent lives in the vault as a plain file and is edited in
// Notes like anything else. It is read fresh at every pass.
function agentFiles() {
  const N = typeof notesModules === 'object' && notesModules?.index;
  if (!N) return [];
  return data.files.filter(f => typeof f.text === 'string' && String(N.parseFrontmatter(f.text).data.type || '').toLowerCase() === 'agent');
}
function agentFileOf(agent) { return agent?.file ? data.files.find(f => f.id === agent.file) || null : null; }
function agentFileParts(file) {
  const N = notesModules.index, {data: props} = N.parseFrontmatter(file.text), body = N.splitFrontmatter(file.text).body.trim();
  return {name: String(props.name || agentPlainName(file)).trim(), role: String(props.role || '').trim(), model: String(props.model || '').trim(), instructions: body};
}
const AGENT_FILE_TEMPLATE = name => '---\ntype: agent\nrole: Reads the sources and reports what they agree on\nmodel: \n---\n\n# ' + name + '\n\nStanding instructions. The agent reads this note before every pass.\n\n- Keep contradictions; do not smooth them over.\n- Name the file for every point.\n- Say plainly when the sources do not answer the question.\n';
function agentReady(j) { return !!(j.goal && j.model && (j.watch === 'area' ? j.area : j.sources.length)); }

// What the agent adds to every pass: its role and the standing instructions
// the person wrote. The safety lines of each pass stay in front of them.
function agentRole(j) {
  const a = agentOf(j), file = agentFileOf(a);
  return (file && agentFileParts(file).role) || a?.role?.trim() || 'Research reviewer';
}
function agentStanding(j) {
  const a = agentOf(j), file = agentFileOf(a);
  const text = file ? agentFileParts(file).instructions : a?.task?.trim();
  return text ? '\nStanding instructions from the person who set up this agent (' + a.name + (file ? ', agent file ' + agentPlainName(file) : '') + '): ' + text : '';
}
const AGENT_QUOTE_FORMAT = '\nFor each finding, quote the exact words it rests on from one source, in double quotes, followed by the source name in square brackets, on one line, like this: Mira needs to see which document supports a decision. "She needs to see which document supports a decision." [Interview · Mira]';

// Claims in a finished memo whose quote appears exactly once in the named
// source become Evidence, marked as checked automatically.
async function agentAutoEvidence(job, draft) {
  const sources = job.sources.map(id => data.files.find(f => f.id === id)).filter(Boolean);
  const lines = String(draft.text || '').split(/\n+/), made = [];
  for (const line of lines) {
    const m = /^\s*(?:[-*\d.)]+\s*)?(.{12,400}?)\s*["“]([^"”]{12,400})["”]\s*\[([^\]]{1,160})\]\s*$/.exec(line);
    if (!m) continue;
    const statement = m[1].replace(/[\s:–-]+$/, '').trim(), quote = m[2].trim(), cited = m[3].trim().toLowerCase();
    const source = sources.find(f => agentPlainName(f).toLowerCase() === cited || f.name.toLowerCase() === cited);
    if (!source || statement.length < 12) continue;
    const text = String(source.text || ''), first = text.indexOf(quote);
    if (first < 0 || text.indexOf(quote, first + 1) >= 0) continue;
    if (data.files.some(f => f.research?.draft === draft.id && f.research.statement === statement)) continue;
    const claim = appendResearchNode({name: 'Claim · ' + statement, text: statement + '\n\nSupporting excerpt from ' + source.name + ':\n' + quote, state: 'evidence', sources: [source.id], quotes: [{id: source.id, excerpt: quote}], step: draft.research.step, draft: draft.id, agent: job.agent || '', statement, stepTask: draft.research.stepTask});
    claim.research.decision = {value: 'evidence', rationale: 'The exact quote appears once in ' + source.name + '. Checked automatically; not yet reviewed by a person.', time: Date.now(), automatic: true};
    made.push(claim);
  }
  if (made.length) deskModule.addEvent(deskState(), made.length + ' quote' + (made.length === 1 ? '' : 's') + ' checked automatically and kept as evidence: ' + job.question);
  return made.length;
}

// ── the strip ──
function agentStrip(j) {
  const agent = agentOf(j), model = data.models.find(m => m.id === j.model);
  const waiting = j.jobs.filter(x => x.status === 'needs_review').length;
  const reads = j.watch === 'area' ? (j.area ? 'Watches ' + j.area : 'Nothing chosen') : j.sources.length ? j.sources.length + ' chosen note' + (j.sources.length === 1 ? '' : 's') : 'Nothing chosen';
  const readsNote = j.watch === 'area' ? (j.area ? 'New and changed notes there are read as they arrive, four at a time.' : 'Pick an area, or notes of your own.') : j.sources.map(id => agentPlainName(data.files.find(f => f.id === id))).filter(Boolean).join(', ');
  const step = (key, n, title, value, note, done) => '<section class="agent-step" data-step="' + key + '" data-done="' + !!done + '"><header><span class="agent-n">' + n + '</span><h3>' + title + '</h3><button type="button" data-agent-edit="' + key + '" aria-expanded="' + (agentFlowOpen.step === key) + '">' + (done ? 'Change' : 'Set up') + '</button></header>' +
    '<p class="agent-value">' + esc(value) + '</p><p class="agent-note">' + esc(note) + '</p></section>';
  const events = (j.events || []).slice(0, 5);
  return '<section class="agent-flow" aria-label="Agent">' +
    '<div class="agent-steps">' +
    step('agent', 1, 'Agent', agent ? agent.name : 'No agent yet', agent ? (agentFileOf(agent) ? 'Agent file ' + agentPlainName(agentFileOf(agent)) : (agentRole(j) === 'Research reviewer' ? 'No role written' : agentRole(j))) + (model ? ' · ' + model.name : '') : 'Who does the work, and with which local model. It can live in a note.', agent && model) +
    step('reads', 2, 'Sources', reads, readsNote, j.watch === 'area' ? j.area : j.sources.length) +
    step('job', 3, 'Question', j.goal ? j.goal : 'No question yet', j.goal ? (projectModule.ensureProject(j).deliverable || 'Research brief') + ' for ' + (projectModule.ensureProject(j).audience || 'you') : 'What it keeps answering each time new material arrives.', j.goal) +
    step('rules', 4, 'Rules', 'Every ' + j.intervalMinutes + ' minutes, up to ' + j.dailyLimit + ' runs a day', (j.autoEvidence ? 'Exact quotes found once become evidence by themselves. ' : 'Every claim waits for your review. ') + 'Supported is always your call.', true) +
    '<div class="agent-go">' + (j.enabled ? '<button class="primary" data-desk-pause>Pause</button>' : '<button class="primary" data-desk-start' + (agentReady(j) ? '' : ' disabled title="Set up the agent, what it reads and its question first"') + '>Start</button>') +
    '<p>' + esc(deskBusy ? 'Running now' : j.enabled ? 'Watching · next check ' + agentNextCheck(j) : agentReady(j) ? 'Ready' : 'Set up steps 1 to 3') + '</p>' +
    (waiting ? '<button data-destination="review" class="agent-waiting">' + waiting + ' draft' + (waiting === 1 ? '' : 's') + ' wait for you</button>' : '') + '</div></div>' +
    (agentFlowOpen.step ? agentEditor(agentFlowOpen.step, j) : '') +
    (events.length ? '<ol class="agent-feed" aria-label="What the agent did">' + events.map(e => '<li><time>' + agentTime(e.time) + '</time><span>' + esc(e.message) + '</span></li>').join('') + '</ol>' : '') +
    '</section>';
}
function agentTime(t) { const d = new Date(t); return d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); }
function agentNextCheck(j) { const at = (j.lastScan || 0) + j.intervalMinutes * 60000; return at <= Date.now() ? 'now' : 'at ' + agentTime(at); }

function agentEditor(step, j) {
  const agent = agentOf(j);
  if (step === 'agent') return '<form class="agent-editor" id="agent-form-agent"><label class="field">Agent<select name="agent"><option value="">New agent</option>' + data.agents.map(a => '<option value="' + esc(a.id) + '"' + (a.id === j.agent ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></label>' +
    '<label class="field">Name<input name="name" maxlength="80" value="' + esc(agent?.name || 'Research agent') + '" required></label>' +
    '<label class="field">Role<input name="role" maxlength="200" value="' + esc(agent?.role || '') + '" placeholder="Reads interviews and reports what they agree on"></label>' +
    '<label class="field wide">Standing instructions<textarea name="instructions" maxlength="2400" placeholder="Keep contradictions. Name the file for every point.">' + esc(agent?.task || '') + '</textarea></label>' +
    '<label class="field">Agent file<select name="file"><option value="">None, use the instructions above</option>' + agentFiles().map(f => '<option value="' + esc(f.id) + '"' + (f.id === agent?.file ? ' selected' : '') + '>' + esc(agentPlainName(f)) + '</option>').join('') + '</select></label>' +
    '<p class="agent-hint">An agent file is a note with <code>type: agent</code> in its properties. Its text becomes the standing instructions, read fresh before every pass. <button type="button" data-agent-file-new>Write one in Notes</button></p>' +
    '<label class="field">Local model<select name="model" required><option value="">Choose a model</option>' + data.models.map(m => '<option value="' + esc(m.id) + '"' + (m.id === (agent?.model || j.model) ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select></label>' +
    (data.models.length ? '' : '<p class="agent-hint">No local model yet. <button type="button" data-destination="models">Add one in Models</button></p>') +
    '<div class="agent-editor-actions"><button class="primary">Save agent</button><button type="button" data-agent-edit="">Cancel</button></div></form>';
  if (step === 'reads') {
    const areas = agentAreas();
    return '<form class="agent-editor" id="agent-form-reads"><fieldset class="agent-choice"><legend>The agent reads</legend>' +
      '<label><input type="radio" name="watch" value="area"' + (j.watch === 'area' ? ' checked' : '') + '> An area, as it grows <small>New and changed notes are read at each check, four at a time.</small></label>' +
      '<label><input type="radio" name="watch" value="notes"' + (j.watch !== 'area' ? ' checked' : '') + '> Notes I choose <small>One to four. A change to any of them queues the question again.</small></label></fieldset>' +
      '<label class="field">Area<select name="area"><option value="">Choose an area</option>' + areas.map(([a, n]) => '<option value="' + esc(a) + '"' + (a === j.area ? ' selected' : '') + '>' + esc(a) + ' · ' + n + '</option>').join('') + '</select></label>' +
      '<p class="agent-hint">Areas come from the first tag in each note, or the part of its name before " · ".</p>' +
      sourcePicker('Or choose one to four notes', j.sources) +
      '<div class="agent-editor-actions"><button class="primary">Save</button><button type="button" data-agent-edit="">Cancel</button></div></form>';
  }
  if (step === 'job') {
    const p = projectModule.ensureProject(j);
    return '<form class="agent-editor" id="agent-form-job"><label class="field wide">Question<textarea name="goal" required maxlength="1800" placeholder="What do the interviews agree on, and where do they differ?">' + esc(j.goal) + '</textarea></label>' +
      '<label class="field">Deliverable<input name="deliverable" maxlength="120" value="' + esc(p.deliverable || 'Research brief') + '"></label>' +
      '<label class="field">For<input name="audience" maxlength="120" value="' + esc(p.audience || '') + '" placeholder="Research team"></label>' +
      '<div class="agent-editor-actions"><button class="primary">Save</button><button type="button" data-agent-edit="">Cancel</button></div></form>';
  }
  return '<form class="agent-editor" id="agent-form-rules"><label class="field">Check every<select name="interval">' + [5, 15, 30, 60].map(n => '<option value="' + n + '"' + (j.intervalMinutes === n ? ' selected' : '') + '>' + n + ' minutes</option>').join('') + '</select></label>' +
    '<label class="field">Runs a day, at most<input name="limit" type="number" min="1" max="48" value="' + j.dailyLimit + '" required></label>' +
    '<label class="setup-check wide"><input type="checkbox" name="auto"' + (j.autoEvidence ? ' checked' : '') + '> Keep a claim as evidence by itself when its exact quote appears once in the named source. It is labelled as checked automatically, and Supported stays your decision.</label>' +
    '<label class="setup-check wide"><input type="checkbox" name="followups"' + (j.autoFollowups ? ' checked' : '') + '> Run the follow-up question a memo ends with, up to two levels deep</label>' +
    '<p class="agent-hint wide">The agent stops and waits when five drafts are waiting for review. Nothing reaches the web, runs tools or is published without you.</p>' +
    '<div class="agent-editor-actions"><button class="primary">Save rules</button><button type="button" data-agent-edit="">Cancel</button></div></form>';
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-agent-edit]');
  if (!b || page !== 'Research') return;
  e.preventDefault();
  agentFlowOpen.step = b.dataset.agentEdit && agentFlowOpen.step !== b.dataset.agentEdit ? b.dataset.agentEdit : null;
  render();
  requestAnimationFrame(() => document.querySelector('.agent-editor input, .agent-editor textarea, .agent-editor select')?.focus());
});

document.addEventListener('click', e => {
  if (!e.target.closest?.('[data-agent-file-new]') || page !== 'Research') return;
  e.preventDefault();
  (async () => {
    await notesReady;
    const name = (document.querySelector('#agent-form-agent [name=name]')?.value || 'Research agent').trim() || 'Research agent';
    agentFlowOpen.step = null;
    page = 'Notes';
    await notesCreate(name, AGENT_FILE_TEMPLATE(name));
    toast('This note is an agent file. Edit it here; choose it in Research, step 1.');
  })().catch(report);
});

// Choosing an agent file fills the form from its properties.
document.addEventListener('change', e => {
  if (e.target.name !== 'file' || !e.target.closest?.('#agent-form-agent')) return;
  const file = data.files.find(f => f.id === e.target.value); if (!file) return;
  const parts = agentFileParts(file), form = e.target.form;
  if (parts.name) form.elements.name.value = parts.name;
  if (parts.role) form.elements.role.value = parts.role;
  const model = data.models.find(m => m.id === parts.model || m.name.toLowerCase() === parts.model.toLowerCase());
  if (model) form.elements.model.value = model.id;
});

document.addEventListener('submit', e => {
  const form = e.target.closest?.('.agent-editor');
  if (!form || page !== 'Research') return;
  e.preventDefault();
  (async () => {
    if (deskBusy) throw Error('Pause the agent before changing its set-up.');
    await bootDesk();
    const j = deskState(), v = new FormData(form);
    if (form.id === 'agent-form-agent') {
      const model = String(v.get('model') || '');
      if (!data.models.some(m => m.id === model)) throw Error('Choose a local model for the agent.');
      let agent = data.agents.find(a => a.id === v.get('agent'));
      if (!agent) {
        agent = {id: crypto.randomUUID(), name: '', role: '', task: '', files: [], model: ''};
        data.agents.push(agent);
        if (!activeSpace().members.includes(agent.id)) activeSpace().members.push(agent.id);
      }
      const file = data.files.find(f => f.id === v.get('file')) || null, parts = file ? agentFileParts(file) : null;
      Object.assign(agent, {name: String(v.get('name') || parts?.name || 'Research agent').trim() || 'Research agent', role: String(v.get('role') || '').trim() || parts?.role || '', task: String(v.get('instructions') || '').trim(), model, file: file ? file.id : ''});
      Object.assign(j, {agent: agent.id, model});
    }
    if (form.id === 'agent-form-reads') {
      const watch = v.get('watch') === 'area' ? 'area' : 'notes';
      if (watch === 'area') {
        const area = String(v.get('area') || '');
        if (!area) throw Error('Choose an area for the agent to watch.');
        if (area !== j.area) j.feedSeen = {};
        Object.assign(j, {watch, area});
      } else {
        const ids = v.getAll('sources');
        if (ids.length < 1 || ids.length > 4) throw Error('Choose one to four notes.');
        Object.assign(j, {watch, sources: ids});
      }
    }
    if (form.id === 'agent-form-job') {
      const goal = String(v.get('goal') || '').trim();
      if (!goal) throw Error('Write the question the agent should answer.');
      j.goal = goal;
      Object.assign(projectModule.ensureProject(j), {deliverable: String(v.get('deliverable') || 'Research brief').trim() || 'Research brief', audience: String(v.get('audience') || '').trim()});
    }
    if (form.id === 'agent-form-rules') {
      const limit = Number(v.get('limit'));
      if (!Number.isInteger(limit) || limit < 1 || limit > 48) throw Error('Set between 1 and 48 runs a day.');
      Object.assign(j, {intervalMinutes: Number(v.get('interval')) || 15, dailyLimit: limit, autoEvidence: v.has('auto'), autoFollowups: v.has('followups')});
    }
    j.enabled = false;
    await save();
    agentFlowOpen.step = null;
    render();
  })().catch(error => { toast(error.message); });
});
