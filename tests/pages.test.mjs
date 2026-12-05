import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';

test('the page in the source folder and the page the desktop app loads are the same, and every script and sheet exists', async () => {
  const desktop = JSON.parse((await readFile('app/workspace-html.ts', 'utf8')).replace(/^export default\s*/, '').trim().replace(/;$/, ''));
  // Windows checkouts may turn line endings into CRLF; the page text is what must match.
  const source = (await readFile('public/index.html', 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(source, desktop);
  const assets = [...source.matchAll(/(?:src|href)="([^"#?:]+\.(?:js|css))"/g)].map(m => m[1]);
  assert.ok(assets.includes('notes.js') && assets.includes('room.js') && assets.includes('notes.css') && assets.includes('room.css'));
  for (const asset of assets) await access('public/' + asset);
  assert.ok(source.indexOf('notes.js') > source.indexOf('reading.js'), 'Notes loads after the scripts whose render it wraps');
});
