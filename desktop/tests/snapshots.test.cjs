'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {makeSnapshots, KEEP} = require('../snapshots.cjs');

const ws = n => JSON.stringify({format: 'agenetic-vault/1', createdAt: 'x', state: [['k', n]], blobs: []});
function at(start) { let t = start; return () => new Date((t += 3600_000)); }

test('keeps the newest three and reads them back', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snap-'));
  const s = makeSnapshots({directory: dir, now: at(Date.UTC(2026, 11, 7))});
  for (let i = 0; i < 5; i++) await s.write(ws(i), i === 4 ? 'update' : 'daily');
  const list = await s.list();
  assert.equal(list.length, KEEP);
  assert.equal(list[0].reason, 'update');
  assert.deepEqual((await s.read(list[0].name)).state, [['k', 4]]);
  assert.deepEqual(fs.readdirSync(s.dir).filter(n => n.endsWith('.tmp')), [], 'no temporary files left behind');
});

test('refuses what is not a workspace and names outside the folder', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snap-'));
  const s = makeSnapshots({directory: dir});
  await assert.rejects(s.write('{"format":"other","state":[]}'), /not an Agenetic workspace/);
  await assert.rejects(s.write('not json'), /JSON/);
  await assert.rejects(s.read('../agent.json'), /No such snapshot/);
  await assert.rejects(s.read('auto-20261207T000000Z-x.json/../../x'), /No such snapshot/);
});

test('a snapshot is due when none exists or the newest is older than a day', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snap-'));
  let t = Date.UTC(2026, 11, 7);
  const s = makeSnapshots({directory: dir, now: () => new Date(t)});
  assert.equal(await s.due(), true);
  await s.write(ws(1));
  assert.equal(await s.due(), false);
  t += 25 * 3600_000;
  assert.equal(await s.due(), true);
});

test('an interrupted write leaves the previous snapshot readable', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snap-'));
  const s = makeSnapshots({directory: dir, now: at(Date.UTC(2026, 11, 7))});
  await s.write(ws('good'));
  fs.writeFileSync(path.join(s.dir, 'auto-20991231T000000Z-daily.json.tmp'), '{"format":"agenetic-vault/1","state":[[');
  const list = await s.list();
  assert.equal(list.length, 1);
  assert.deepEqual((await s.read(list[0].name)).state, [['k', 'good']]);
});
