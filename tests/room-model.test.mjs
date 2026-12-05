import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomModel, stateAt, excerptWindow, claimState, clock} from '../public/room-model.mjs';

const files = [
  {id: 'mira', name: 'Interview · Mira', text: 'Mira runs a design practice. She needs to see which document supports a decision. She loses time between briefs.'},
  {id: 'leon', name: 'Interview · Leon', text: 'Leon works offline. He needs editable notes that work without a connection.'},
  {id: 'draft', name: 'Draft · Compare', text: 'memo', research: {state: 'pending', sources: ['mira', 'leon']}},
  {id: 'c1', name: 'Claim · Mira needs sources', text: 'x', research: {state: 'supported', draft: 'draft', statement: 'Mira needs to see which document supports a decision.', quotes: [{id: 'mira', excerpt: 'see which document supports a decision'}]}},
  {id: 'c2', name: 'Claim · Leon offline', text: 'x', research: {state: 'pending', draft: 'draft', statement: 'Leon works offline.', quotes: [{id: 'leon', excerpt: 'works offline in the field'}]}},
  {id: 'other', name: 'Claim · elsewhere', text: 'x', research: {state: 'supported', draft: 'other-draft', statement: 'Not this task'}}
];
const job = {id: 'j', question: 'Compare interviews', sources: ['mira', 'leon', 'gone'], createdAt: 1000, status: 'needs_review', output: 'draft',
  steps: [{stage: 'Evidence review', output: 'Observations'}, {stage: 'Critical review', output: 'Checks'}, {stage: 'Synthesis', output: 'Memo text'}]};
const traces = [
  {label: 'Evidence review: Compare interviews', started: 2000, duration: 60000, status: 'completed', contextChars: 4100, outputChars: 1200, sources: ['mira', 'leon'], model: 'Qwen'},
  {label: 'Critical review: Compare interviews', started: 65000, duration: 30000, status: 'completed', contextChars: 5200, outputChars: 800, sources: ['mira']},
  {label: 'Synthesis: Compare interviews', started: 100000, duration: 40000, status: 'completed', contextChars: 6000, outputChars: 900},
  {label: 'Evidence review: Compare interviews', started: 500, duration: 10, status: 'failed'},
  {label: 'Evidence review: Another question', started: 3000, duration: 5, status: 'completed'}
];

test('a task becomes sources, measured passes and the claims reviewed from its draft', () => {
  const model = roomModel({job, files, traces});
  assert.deepEqual(model.sources.map(s => s.id), ['mira', 'leon']);
  assert.deepEqual(model.passes.map(p => [p.stage, p.started, p.duration, p.contextChars]), [
    ['Evidence review', 2000, 60000, 4100], ['Critical review', 65000, 30000, 5200], ['Synthesis', 100000, 40000, 6000]]);
  assert.deepEqual(model.passes[1].sources, ['mira']);
  assert.deepEqual(model.passes[2].sources, ['mira', 'leon', 'gone']);
  assert.deepEqual(model.claims.map(c => [c.label, c.status.label, c.stale]), [['C1', 'Supported', false], ['C2', 'Source changed', true]]);
  assert.equal(model.start, 2000);
  assert.equal(model.end, 140000);
  assert.equal(model.measured, true);
});

test('a running pass counts up from its measured start and nothing is invented without traces', () => {
  const running = roomModel({job: {...job, steps: [], output: ''}, files, traces: [{label: 'Evidence review: Compare interviews', started: 5000, status: 'running', contextChars: 900}], now: 12000});
  assert.equal(running.running, true);
  assert.equal(running.passes[0].duration, 7000);
  assert.equal(running.passes[1].status, 'waiting');
  assert.equal(running.claims.length, 0);
  const unmeasured = roomModel({job: {...job, output: ''}, files, traces: []});
  assert.equal(unmeasured.measured, false);
  assert.equal(unmeasured.passes[0].started, null);
  assert.equal(unmeasured.passes[0].outputChars, 'Observations'.length);
});

test('the time scrubber knows before, inside, between and after the passes', () => {
  const model = roomModel({job, files, traces});
  assert.deepEqual(stateAt(model, 0), {phase: 'before', pass: null, progress: 0});
  assert.deepEqual(stateAt(model, 32000), {phase: 'pass', pass: 0, progress: 0.5});
  assert.deepEqual(stateAt(model, 63000), {phase: 'gap', pass: 0, progress: 1});
  assert.deepEqual(stateAt(model, 139000), {phase: 'pass', pass: 2, progress: 0.975});
  assert.deepEqual(stateAt(model, 140000), {phase: 'after', pass: 2, progress: 1});
  assert.deepEqual(stateAt(model, 150000), {phase: 'after', pass: 2, progress: 1});
  assert.equal(stateAt(roomModel({job, files, traces: []}), 5).phase, 'after');
});

test('excerpt windows keep quoted passages whole and say when text was cut', () => {
  const text = 'a '.repeat(400) + 'the quoted passage here ' + 'b '.repeat(400);
  const win = excerptWindow(text, [{excerpt: 'quoted passage', claim: 'C1'}, {excerpt: 'passage here', claim: 'C2'}], 200);
  const marked = win.segments.filter(s => s.claims);
  assert.equal(marked.length, 1);
  assert.equal(marked[0].text, 'quoted passage here');
  assert.deepEqual(marked[0].claims, ['C1', 'C2']);
  assert.equal(win.clippedStart, true);
  assert.equal(win.clippedEnd, true);
  assert.equal(win.segments.map(s => s.text).join('').length <= 330, true);
  const none = excerptWindow('short text', [{excerpt: 'missing', claim: 'C1'}]);
  assert.deepEqual(none, {segments: [{text: 'short text'}], clippedStart: false, clippedEnd: false});
  assert.equal(claimState('superseded').label, 'Outdated');
  assert.equal(clock(61500), '1:02');
  assert.equal(clock(null), '–');
});
