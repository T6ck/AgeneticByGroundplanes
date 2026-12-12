const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
const {makeVault, vaultTarget} = require('../vault.cjs');

async function setup() {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'agenetic-vault-'));
  const folder = path.join(home, 'Notes vault'), userData = path.join(home, 'user');
  await fs.mkdir(path.join(folder, 'Projects', 'West'), {recursive: true});
  await fs.mkdir(path.join(folder, '.obsidian'), {recursive: true});
  await fs.writeFile(path.join(folder, 'Start.md'), '# Start\n[[Plan]]');
  await fs.writeFile(path.join(folder, 'Projects', 'West', 'Plan.md'), 'Plan body');
  await fs.writeFile(path.join(folder, '.obsidian', 'app.json'), '{}');
  await fs.writeFile(path.join(folder, 'Projects', 'map.png'), Buffer.from([137, 80, 78, 71]));
  let next = folder;
  const vault = makeVault({directory: userData, choose: async () => next});
  return {home, folder, userData, vault, choose: (value) => { next = value; }};
}

test('vault paths stay inside the chosen folder and refuse hidden, reserved and non-Markdown names', () => {
  const root = path.resolve('/tmp/vault');
  assert.equal(vaultTarget(root, 'a/b.md'), path.join(root, 'a', 'b.md'));
  assert.equal(vaultTarget(root, 'a\\b.md'), path.join(root, 'a', 'b.md'));
  for (const bad of ['../x.md', 'a/../../x.md', '/etc/x.md', 'C:/x.md', '.obsidian/x.md', 'a//b.md', 'con.md', 'a/nul', 'x.exe', 'x.md\u0000', 'trailing. /x.md', ''])
    assert.throws(() => vaultTarget(root, bad), undefined, bad);
  assert.throws(() => vaultTarget(root, 'pic.png'));
  assert.equal(vaultTarget(root, 'pic.png', {kind: 'image'}), path.join(root, 'pic.png'));
});

test('a chosen folder lists Markdown, skips hidden folders and survives a restart', async () => {
  const {folder, userData, vault} = await setup();
  assert.equal(await vault.current(), null);
  await assert.rejects(vault.list(), /Choose a folder/);
  assert.deepEqual(await vault.choose(), {root: folder, name: 'Notes vault'});
  const listing = await vault.list();
  assert.deepEqual(listing.files.map(f => f.path), ['Start.md', 'Projects/West/Plan.md']);
  assert.equal(listing.attachments, 1);
  assert.equal(listing.skipped.hidden, 1);
  const again = makeVault({directory: userData, choose: async () => null});
  assert.deepEqual(await again.current(), {root: folder, name: 'Notes vault'});
  const read = await again.read(['Projects/West/Plan.md', 'Gone.md']);
  assert.equal(read[0].text, 'Plan body');
  assert.equal(read[1].missing, true);
  await again.forget();
  assert.equal(await again.current(), null);
});

test('writes are atomic, never overwrite another editor\'s change and never create over an existing file', async () => {
  const {folder, vault} = await setup();
  await vault.choose();
  const [start] = await vault.read(['Start.md']);
  const saved = await vault.write({path: 'Start.md', text: '# Start\nEdited', expected: start.mtime});
  assert.ok(saved.mtime);
  assert.equal(await fs.readFile(path.join(folder, 'Start.md'), 'utf8'), '# Start\nEdited');
  const later = new Date(Date.now() + 5000);
  await fs.utimes(path.join(folder, 'Start.md'), later, later);
  const conflict = await vault.write({path: 'Start.md', text: 'lost?', expected: saved.mtime});
  assert.equal(conflict.conflict, 'changed');
  assert.equal(await fs.readFile(path.join(folder, 'Start.md'), 'utf8'), '# Start\nEdited');
  assert.deepEqual(await vault.write({path: 'Start.md', text: 'x', create: true}), {conflict: 'exists'});
  assert.ok((await vault.write({path: 'Inbox/New idea.md', text: 'new', create: true})).mtime);
  assert.equal(await fs.readFile(path.join(folder, 'Inbox', 'New idea.md'), 'utf8'), 'new');
  assert.deepEqual((await fs.readdir(path.join(folder, 'Inbox'))), ['New idea.md'], 'no temporary file is left behind');
  await assert.rejects(vault.write({path: '../escape.md', text: 'x'}));
  await assert.rejects(vault.write({path: 'run.bat', text: 'x'}));
});

test('renames stay in the vault, refuse to replace a file, and images load only as images', async () => {
  const {folder, vault} = await setup();
  await vault.choose();
  assert.ok((await vault.rename({from: 'Start.md', to: 'Archive/Begin.md'})).mtime);
  assert.ok(await fs.stat(path.join(folder, 'Archive', 'Begin.md')));
  assert.deepEqual(await vault.rename({from: 'Archive/Begin.md', to: 'Projects/West/Plan.md'}), {conflict: 'exists'});
  assert.match(await vault.image('Projects/map.png'), /^data:image\/png;base64,/);
  await assert.rejects(vault.image('Projects/West/Plan.md'));
});

test('a symbolic link cannot carry a write outside the vault', {skip: process.platform === 'win32'}, async () => {
  const {home, folder, vault} = await setup();
  await vault.choose();
  const outside = path.join(home, 'outside');
  await fs.mkdir(outside);
  await fs.symlink(outside, path.join(folder, 'Linked'));
  await assert.rejects(vault.write({path: 'Linked/x.md', text: 'x'}), /outside the vault/);
  await assert.rejects(fs.stat(path.join(outside, 'x.md')));
  const listing = await vault.list();
  assert.ok(!listing.files.some(f => f.path.startsWith('Linked/')));
});

test('export writes Markdown into a new folder and skips files that already exist', async () => {
  const {home, vault, choose} = await setup();
  const target = path.join(home, 'export');
  await fs.mkdir(target);
  await fs.writeFile(path.join(target, 'Kept.md'), 'original');
  choose(target);
  const result = await vault.exportNotes([{path: 'Kept.md', text: 'new'}, {path: 'Folder/Note.md', text: 'n'}, {path: '../bad.md', text: 'x'}]);
  assert.deepEqual(result, {folder: target, written: 1, skipped: 2});
  assert.equal(await fs.readFile(path.join(target, 'Kept.md'), 'utf8'), 'original');
  assert.equal(await fs.readFile(path.join(target, 'Folder', 'Note.md'), 'utf8'), 'n');
});

test('a save on the same timestamp is still refused when another editor changed the text', async () => {
  const fsp = fs;
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'vault-hash-'));
  const state = await fsp.mkdtemp(path.join(os.tmpdir(), 'vault-state-'));
  await fsp.writeFile(path.join(root, 'A.md'), 'one');
  const vault = makeVault({directory: state, choose: async () => root});
  await vault.choose();
  const [read] = await vault.read(['A.md']);
  const stat = await fsp.stat(path.join(root, 'A.md'));
  await fsp.writeFile(path.join(root, 'A.md'), 'two');
  await fsp.utimes(path.join(root, 'A.md'), stat.atime, stat.mtime);      // coarse clock: same time
  const result = await vault.write({path: 'A.md', text: 'mine', expected: read.mtime, expectedHash: read.hash});
  assert.equal(result.conflict, 'changed');
  assert.equal(await fsp.readFile(path.join(root, 'A.md'), 'utf8'), 'two');
});

test('Obsidian settings are read, never trusted outside the vault', async () => {
  const fsp = fs;
  const {obsidianSettings} = require('../vault.cjs');
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'vault-obs-'));
  await fsp.mkdir(path.join(root, '.obsidian'));
  await fsp.writeFile(path.join(root, '.obsidian', 'app.json'), JSON.stringify({newFileLocation: 'folder', newFileFolderPath: '09 Journal'}));
  await fsp.writeFile(path.join(root, '.obsidian', 'templates.json'), JSON.stringify({folder: '../outside'}));
  await fsp.writeFile(path.join(root, '.obsidian', 'daily-notes.json'), '{broken');
  assert.deepEqual(await obsidianSettings(root), {newNotes: '09 Journal', templates: '', daily: {folder: '', template: '', format: ''}});
});
