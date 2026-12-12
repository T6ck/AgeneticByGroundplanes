'use strict';
// Folder vaults. The app may read and write Markdown only inside one folder
// the person picked in the system dialog; the page can never name a folder
// itself. Paths from the page are checked here, writes go to a temporary
// file first and are renamed into place, and a file changed by another
// editor since it was read is never overwritten.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MARKDOWN = /\.(md|markdown)$/i;
const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;
const IMAGE_TYPES = {png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml'};
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
const LIMITS = {files: 20000, bytes: 2 * 1024 * 1024, image: 8 * 1024 * 1024, batch: 500};

function relativeParts(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 400 || /[\u0000-\u001f<>:"|?*]/.test(rel)) throw new Error('That file name cannot be used in a vault.');
  const parts = rel.replace(/\\/g, '/').split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.') || /^\s|\s$|\.$/.test(part) || RESERVED.test(part))) throw new Error('That file name cannot be used in a vault.');
  return parts;
}

function vaultTarget(root, rel, {kind = 'markdown'} = {}) {
  const parts = relativeParts(rel);
  if (kind === 'markdown' && !MARKDOWN.test(rel)) throw new Error('Only Markdown files can be written to a vault.');
  if (kind === 'image' && !IMAGE.test(rel)) throw new Error('Only images can be shown from a vault.');
  const base = path.resolve(root), full = path.resolve(base, ...parts);
  if (!full.startsWith(base + path.sep)) throw new Error('That path is outside the vault.');
  return full;
}

async function insideReal(root, full) {
  const realRoot = await fs.realpath(root);
  let probe = path.dirname(full);
  for (;;) {
    try { const real = await fs.realpath(probe); return real === realRoot || real.startsWith(realRoot + path.sep); }
    catch (error) { if (error.code !== 'ENOENT') throw error; const up = path.dirname(probe); if (up === probe) return false; probe = up; }
  }
}

async function walk(root) {
  const files = [], others = [], skipped = {large: 0, more: 0, hidden: 0};
  let attachments = 0;
  const queue = [''];
  while (queue.length) {
    const dir = queue.shift();
    let entries;
    try { entries = await fs.readdir(path.join(root, dir), {withFileTypes: true}); } catch { continue; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const rel = dir ? dir + '/' + entry.name : entry.name;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') { skipped.hidden++; continue; }
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) { queue.push(rel); continue; }
      if (!entry.isFile()) continue;
      // Other files stay where they are, but their paths are listed so a link such as
      // [[Report.pdf]] resolves the way Obsidian resolves it instead of reading as broken.
      if (!MARKDOWN.test(entry.name)) { attachments++; if (others.length < LIMITS.files) others.push(rel); continue; }
      if (files.length >= LIMITS.files) { skipped.more++; continue; }
      const stat = await fs.stat(path.join(root, rel));
      if (stat.size > LIMITS.bytes) { skipped.large++; continue; }
      files.push({path: rel, mtime: Math.round(stat.mtimeMs), size: stat.size});
    }
  }
  return {files, attachments, others, skipped};
}

const digest = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 32);

// The few Obsidian settings that decide where notes go, read from .obsidian and
// never written. Anything that is not a plain folder inside the vault is ignored.
async function obsidianSettings(root) {
  const readJson = async (name) => {
    try {
      const full = path.join(root, '.obsidian', name);
      const stat = await fs.stat(full);
      if (!stat.isFile() || stat.size > 65536) return {};
      const value = JSON.parse(await fs.readFile(full, 'utf8'));
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  };
  const folder = (value) => {
    if (typeof value !== 'string') return '';
    const clean = value.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!clean) return '';
    try { relativeParts(clean); return clean; } catch { return ''; }
  };
  const file = (value) => {
    const clean = folder(value);
    return clean ? clean.replace(/\.md$/i, '') : '';
  };
  const [app, templates, daily] = await Promise.all([readJson('app.json'), readJson('templates.json'), readJson('daily-notes.json')]);
  const format = typeof daily.format === 'string' && /^[YMDHhmsdoQWwE\-_. ]{1,40}$/.test(daily.format) ? daily.format : '';
  return {
    newNotes: app.newFileLocation === 'folder' ? folder(app.newFileFolderPath) : '',
    templates: folder(templates.folder),
    daily: {folder: folder(daily.folder), template: file(daily.template), format}
  };
}

async function writeAtomic(full, text) {
  await fs.mkdir(path.dirname(full), {recursive: true});
  const temporary = path.join(path.dirname(full), '.' + path.basename(full) + '.' + crypto.randomBytes(6).toString('hex') + '.tmp');
  try {
    await fs.writeFile(temporary, text, {encoding: 'utf8', flag: 'wx'});
    await fs.rename(temporary, full);
  } catch (error) {
    await fs.rm(temporary, {force: true}).catch(() => {});
    throw error;
  }
  return Math.round((await fs.stat(full)).mtimeMs);
}

function makeVault({directory, choose}) {
  const settings = path.join(directory, 'vault.json');
  let root = null;
  const loaded = fs.readFile(settings, 'utf8').then(text => {
    const value = JSON.parse(text);
    if (typeof value.root === 'string' && path.isAbsolute(value.root)) root = value.root;
  }).catch(() => {});
  const describe = () => (root ? {root, name: path.basename(root)} : null);
  const need = async () => {
    await loaded;
    if (!root) throw new Error('Choose a folder for this vault first.');
    try { if (!(await fs.stat(root)).isDirectory()) throw new Error(); } catch { throw new Error('The vault folder cannot be found. Choose it again.'); }
    return root;
  };
  return {
    async current() { await loaded; return describe(); },
    async choose() {
      const picked = await choose('Open a folder as your vault');
      if (!picked) return null;
      root = path.resolve(picked);
      await fs.mkdir(directory, {recursive: true});
      await fs.writeFile(settings, JSON.stringify({root}), 'utf8');
      return describe();
    },
    async forget() { await loaded; root = null; await fs.rm(settings, {force: true}); return null; },
    async list() {
      const base = await need();
      return {...describe(), ...(await walk(base))};
    },
    async read(paths) {
      const base = await need();
      if (!Array.isArray(paths) || paths.length > LIMITS.batch) throw new Error('Read at most ' + LIMITS.batch + ' notes at a time.');
      const out = [];
      for (const rel of paths) {
        const full = vaultTarget(base, rel);
        if (!(await insideReal(base, full))) throw new Error('That path is outside the vault.');
        const stat = await fs.stat(full).catch(() => null);
        if (!stat || !stat.isFile() || stat.size > LIMITS.bytes) { out.push({path: rel, missing: true}); continue; }
        const text = await fs.readFile(full, 'utf8');
        out.push({path: rel, text, mtime: Math.round(stat.mtimeMs), hash: digest(text)});
      }
      return out;
    },
    async settings() { return obsidianSettings(await need()); },
    async write({path: rel, text, expected, expectedHash, create}) {
      const base = await need();
      if (typeof text !== 'string' || Buffer.byteLength(text) > LIMITS.bytes) throw new Error('Notes in a vault can be up to 2 MB.');
      const full = vaultTarget(base, rel);
      if (!(await insideReal(base, full))) throw new Error('That path is outside the vault.');
      const stat = await fs.stat(full).catch(() => null);
      if (create && stat) return {conflict: 'exists'};
      if (!create && stat && Number.isFinite(expected) && Math.abs(Math.round(stat.mtimeMs) - expected) > 1) return {conflict: 'changed', mtime: Math.round(stat.mtimeMs)};
      // exFAT and FAT drives keep coarse times, so a save by another editor can land on the
      // same timestamp. The content hash from the last read catches that case too.
      if (!create && stat && typeof expectedHash === 'string' && /^[0-9a-f]{32}$/.test(expectedHash) && stat.size <= LIMITS.bytes && digest(await fs.readFile(full, 'utf8')) !== expectedHash) return {conflict: 'changed', mtime: Math.round(stat.mtimeMs)};
      return {mtime: await writeAtomic(full, text), hash: digest(text)};
    },
    async rename({from, to}) {
      const base = await need();
      const source = vaultTarget(base, from), target = vaultTarget(base, to);
      if (!(await insideReal(base, source)) || !(await insideReal(base, target))) throw new Error('That path is outside the vault.');
      if (await fs.stat(target).catch(() => null)) return {conflict: 'exists'};
      await fs.mkdir(path.dirname(target), {recursive: true});
      await fs.rename(source, target);
      return {mtime: Math.round((await fs.stat(target)).mtimeMs)};
    },
    async image(rel) {
      const base = await need();
      const full = vaultTarget(base, rel, {kind: 'image'});
      if (!(await insideReal(base, full))) throw new Error('That path is outside the vault.');
      const stat = await fs.stat(full).catch(() => null);
      if (!stat || !stat.isFile() || stat.size > LIMITS.image) return null;
      const type = IMAGE_TYPES[path.extname(full).slice(1).toLowerCase()];
      return 'data:' + type + ';base64,' + (await fs.readFile(full)).toString('base64');
    },
    async exportNotes(notes) {
      if (!Array.isArray(notes) || notes.length > LIMITS.files) throw new Error('Nothing to export.');
      const picked = await choose('Choose an empty folder for the Markdown export');
      if (!picked) return null;
      const base = path.resolve(picked);
      let written = 0, skipped = 0;
      for (const note of notes) {
        let full;
        try { full = vaultTarget(base, note.path); } catch { skipped++; continue; }
        if (typeof note.text !== 'string' || await fs.stat(full).catch(() => null)) { skipped++; continue; }
        await writeAtomic(full, note.text);
        written++;
      }
      return {folder: base, written, skipped};
    }
  };
}

module.exports = {makeVault, vaultTarget, obsidianSettings, LIMITS};
