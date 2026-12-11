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
const NAME = /^auto-(\d{8}T\d{6}Z)(?:-(\w{1,16}))?(?:-(\d{6}))?\.json$/;

function makeSnapshots({directory, now = () => new Date(), fsp = fs}) {
  const dir = path.join(directory, 'Snapshots');
  const stamp = () => now().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  let pending = Promise.resolve();

  async function list() {
    let names = [];
    try { names = await fsp.readdir(dir); } catch (e) { if(e?.code==='ENOENT')return [];throw e; }
    const out = [];
    for (const name of names) {
      const m = NAME.exec(name);
      if (!m) continue;
      try {
        const st = await fsp.lstat(path.join(dir, name));
        if (!st.isFile() || st.size > MAX_BYTES) continue;
        out.push({name, at: m[1], reason: m[2] || 'daily', bytes: st.size});
      } catch { /* removed meanwhile */ }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at) || Number(NAME.exec(b.name)[3] || 0) - Number(NAME.exec(a.name)[3] || 0) || b.name.localeCompare(a.name));
  }

  function write(text, reason = 'daily') {
    const next = pending.then(() => writeOne(text, reason));
    pending = next.catch(() => {});
    return next;
  }

  async function writeOne(text, reason) {
    if (typeof text !== 'string' || !text.startsWith('{')) throw new Error('A snapshot must be the workspace as JSON.');
    if (Buffer.byteLength(text) > MAX_BYTES) throw new Error('The workspace is larger than a local snapshot can hold. Use an encrypted backup to another drive.');
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error('The snapshot is not valid JSON.'); }
    if (parsed?.format !== 'agenetic-vault/1' || !Array.isArray(parsed.state)) throw new Error('That is not an Agenetic workspace.');
    const why = /^\w{1,16}$/.test(reason) ? reason : 'daily';
    await fsp.mkdir(dir, {recursive: true});
    const at = stamp();
    const existing = (await fsp.readdir(dir)).map(n => NAME.exec(n)).filter(m => m && m[1] === at);
    const seq = existing.length ? Math.max(...existing.map(m => Number(m[3] || 0))) + 1 : 0;
    if (seq > 999999) throw new Error('Too many snapshots in one second. Try again.');
    const name = `auto-${at}-${why}${seq ? '-' + String(seq).padStart(6, '0') : ''}.json`, final = path.join(dir, name), tmp = final + '.tmp';
    // A full disk (ENOSPC) or any other failure removes the partial file, so a failed snapshot
    // never takes space the disk does not have, and the previous snapshots are left as they were.
    try {
      const fh = await fsp.open(tmp, 'w');
      try { await fh.writeFile(text, 'utf8'); await fh.sync(); } finally { await fh.close(); }
      await fsp.rename(tmp, final);
    } catch (e) {
      await fsp.rm(tmp, {force: true}).catch(() => {});
      if (e?.code === 'ENOSPC') throw new Error('The disk is full, so no snapshot was taken. Your workspace and earlier snapshots are unchanged. Free some space.');
      throw e;
    }
    const all = await list();
    for (const old of all.slice(KEEP)) await fsp.rm(path.join(dir, old.name), {force: true});
    return {name, bytes: Buffer.byteLength(text)};
  }

  async function read(name) {
    if (typeof name !== 'string' || !NAME.test(name)) throw new Error('No such snapshot.');
    const file = path.join(dir, name);
    const st = await fsp.lstat(file);
    if (!st.isFile() || st.size > MAX_BYTES) throw new Error('That snapshot cannot be read.');
    const text = await fsp.readFile(file, 'utf8');
    let v;
    try { v = JSON.parse(text); } catch { throw new Error('That snapshot is damaged and cannot be restored. Choose another one.'); }
    if (v?.format !== 'agenetic-vault/1' || !Array.isArray(v.state)) throw new Error('That snapshot cannot be read.');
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
