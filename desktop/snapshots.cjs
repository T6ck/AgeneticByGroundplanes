'use strict';
// Automatic local snapshots of the workspace.
//
// The live workspace is the app's own database. A crash, a full disk or a bad
// update should never be the end of someone's research, so once a day, and
// before an update is installed, the page hands a copy of the whole workspace
// (the same format an encrypted backup carries, unencrypted) to this module,
// which keeps the newest three in <userData>/Snapshots. They are as protected
// as the live database: by the Windows account and disk encryption, not by a
// passphrase. Nothing here is uploaded anywhere.
//
// Writes go to a temporary file, are flushed to disk, and are renamed into
// place, so a power cut leaves either the previous snapshot or the new one.
const fs = require('node:fs/promises');
const path = require('node:path');

const KEEP = 3;
const MAX_BYTES = 256 * 1024 * 1024;
const NAME = /^auto-(\d{8}T\d{6}Z)(?:-(\w{1,16}))?\.json$/;

function makeSnapshots({directory, now = () => new Date()}) {
  const dir = path.join(directory, 'Snapshots');
  const stamp = () => now().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  async function list() {
    let names = [];
    try { names = await fs.readdir(dir); } catch { return []; }
    const out = [];
    for (const name of names) {
      const m = NAME.exec(name);
      if (!m) continue;
      try {
        const st = await fs.stat(path.join(dir, name));
        out.push({name, at: m[1], reason: m[2] || 'daily', bytes: st.size});
      } catch { /* removed meanwhile */ }
    }
    return out.sort((a, b) => b.name.localeCompare(a.name));
  }

  async function write(text, reason = 'daily') {
    if (typeof text !== 'string' || !text.startsWith('{')) throw new Error('A snapshot must be the workspace as JSON.');
    if (Buffer.byteLength(text) > MAX_BYTES) throw new Error('The workspace is larger than a local snapshot can hold. Use an encrypted backup to another drive.');
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error('The snapshot is not valid JSON.'); }
    if (parsed?.format !== 'agenetic-vault/1' || !Array.isArray(parsed.state)) throw new Error('That is not an Agenetic workspace.');
    const why = /^\w{1,16}$/.test(reason) ? reason : 'daily';
    await fs.mkdir(dir, {recursive: true});
    const name = `auto-${stamp()}-${why}.json`, final = path.join(dir, name), tmp = final + '.tmp';
    const fh = await fs.open(tmp, 'w');
    try { await fh.writeFile(text, 'utf8'); await fh.sync(); } finally { await fh.close(); }
    await fs.rename(tmp, final);
    const all = await list();
    for (const old of all.slice(KEEP)) await fs.rm(path.join(dir, old.name), {force: true});
    return {name, bytes: Buffer.byteLength(text)};
  }

  async function read(name) {
    if (typeof name !== 'string' || !NAME.test(name)) throw new Error('No such snapshot.');
    const text = await fs.readFile(path.join(dir, name), 'utf8');
    const v = JSON.parse(text);
    if (v?.format !== 'agenetic-vault/1') throw new Error('That snapshot cannot be read.');
    return v;
  }

  /** True when the newest snapshot is older than a day, or there is none. */
  async function due(hours = 24) {
    const [newest] = await list();
    if (!newest) return true;
    const t = Date.parse(newest.at.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z'));
    return !Number.isFinite(t) || now().getTime() - t > hours * 3600 * 1000;
  }

  return {list, write, read, due, dir};
}

module.exports = {makeSnapshots, KEEP, MAX_BYTES};
