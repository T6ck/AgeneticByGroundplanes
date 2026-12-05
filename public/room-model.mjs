// The reading room's picture of one research task, built only from what
// Agenetic recorded: the task, its sources, the three passes as measured at
// the request boundary, the draft and the claims reviewed from it. Nothing
// here estimates tokens, speeds or progress the runner did not report.

export const STAGES = ['Evidence review', 'Critical review', 'Synthesis'];

const CLAIM_STATES = {
  pending: {label: 'Needs review', tone: 'pending'},
  evidence: {label: 'Evidence', tone: 'ok'},
  supported: {label: 'Supported', tone: 'ok'},
  rejected: {label: 'Rejected', tone: 'bad'},
  superseded: {label: 'Outdated', tone: 'warn'}
};

export function claimState(state, stale) {
  if (stale) return {label: 'Source changed', tone: 'warn'};
  return CLAIM_STATES[state] || {label: 'Unverified', tone: 'pending'};
}

export function roomModel({job, files, traces = [], now = Date.now()}) {
  const byId = new Map(files.map(file => [file.id, file]));
  const sources = (job.sources || []).map(id => byId.get(id)).filter(Boolean);
  const passes = STAGES.map((stage, index) => {
    const label = stage + ': ' + job.question;
    const trace = traces.filter(t => t.label === label && t.started >= (job.createdAt || 0)).sort((a, b) => b.started - a.started)[0];
    const step = (job.steps || [])[index];
    const running = trace?.status === 'running';
    return {
      index, stage,
      started: trace?.started ?? null,
      duration: trace ? (running ? Math.max(0, now - trace.started) : trace.duration ?? null) : null,
      running,
      status: trace?.status || (step ? 'completed' : 'waiting'),
      contextChars: trace?.contextChars ?? null,
      outputChars: trace?.outputChars ?? (step ? step.output.length : null),
      sources: trace?.sources?.length ? trace.sources : (job.sources || []),
      output: step?.output || '',
      model: trace?.model || '',
      error: trace?.error || ''
    };
  });
  const draft = job.output ? byId.get(job.output) || null : null;
  const claims = files
    .filter(f => f.research && !f.research.archived && f.id !== draft?.id && draft && f.research.draft === draft.id)
    .map((f, k) => {
      const quotes = (f.research.quotes || []).map(q => ({source: q.id, excerpt: q.excerpt, found: !!byId.get(q.id)?.text?.includes(q.excerpt)}));
      const stale = quotes.some(q => !q.found);
      return {id: f.id, label: 'C' + (k + 1), text: String(f.research.statement || f.name.replace(/^Claim · /, '')).trim(), state: f.research.state, stale, status: claimState(f.research.state, stale), quotes};
    });
  const timed = passes.filter(p => p.started != null);
  const start = timed.length ? Math.min(...timed.map(p => p.started)) : null;
  const end = timed.length ? Math.max(...timed.map(p => p.started + (p.duration || 0))) : null;
  return {question: job.question, status: job.status, sources, passes, draft, claims, start, end, measured: timed.length > 0, running: passes.some(p => p.running)};
}

// Where the run stands at a moment: before it, inside a pass, between two
// passes, or after the last one.
export function stateAt(model, time) {
  const timed = model.passes.filter(p => p.started != null);
  if (!timed.length || time == null) return {phase: model.claims.length || model.passes.some(p => p.output) ? 'after' : 'before', pass: null, progress: 0};
  if (time < model.start) return {phase: 'before', pass: null, progress: 0};
  if (time >= model.end) return {phase: 'after', pass: timed[timed.length - 1].index, progress: 1};
  for (const pass of timed) {
    const end = pass.started + (pass.duration || 0);
    if (time >= pass.started && time <= end) return {phase: 'pass', pass: pass.index, progress: pass.duration ? (time - pass.started) / pass.duration : 1};
  }
  const previous = timed.filter(p => p.started + (p.duration || 0) < time).pop();
  return {phase: 'gap', pass: previous ? previous.index : null, progress: 1};
}

// A window of a source around the passages claims quote, cut at word
// boundaries, with each quoted passage marked by the claims that use it.
export function excerptWindow(text, marks, size = 560) {
  text = String(text || '');
  const found = [];
  for (const mark of marks) {
    const at = text.indexOf(mark.excerpt);
    if (at >= 0 && mark.excerpt) found.push({start: at, end: at + mark.excerpt.length, claims: [mark.claim]});
  }
  found.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const f of found) {
    const last = merged[merged.length - 1];
    if (last && f.start < last.end) { last.end = Math.max(last.end, f.end); last.claims.push(...f.claims); }
    else merged.push({...f, claims: [...f.claims]});
  }
  let from = 0, to = Math.min(text.length, size);
  if (merged.length) {
    const first = merged[0].start, last = merged[merged.length - 1].end;
    from = Math.max(0, Math.min(first - 80, last - size + 40));
    to = Math.min(text.length, Math.max(from + size, Math.min(last + 60, from + size * 1.6)));
  }
  if (from > 0) { const space = text.indexOf(' ', from); from = space > 0 && space - from < 30 ? space + 1 : from; }
  if (to < text.length) { const space = text.lastIndexOf(' ', to); to = space > from + 40 ? space : to; }
  const segments = [];
  let cursor = from;
  for (const m of merged) {
    const s = Math.max(m.start, from), e = Math.min(m.end, to);
    if (e <= s) continue;
    if (s > cursor) segments.push({text: text.slice(cursor, s)});
    segments.push({text: text.slice(s, e), claims: [...new Set(m.claims)]});
    cursor = e;
  }
  if (cursor < to) segments.push({text: text.slice(cursor, to)});
  return {segments, clippedStart: from > 0, clippedEnd: to < text.length};
}

export function clock(ms) {
  if (ms == null || !Number.isFinite(ms)) return '–';
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
