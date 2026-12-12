// Notes index: everything Agenetic knows about the notes in a workspace,
// read from the note text alone. Front matter, tags, wiki links, headings,
// backlinks, unlinked mentions, rename rewrites and ranked full-text search
// all come from here, so the editor, the search box and the graph agree.
// Nothing in this module touches the page or storage; the index can be
// thrown away and rebuilt from the notes at any time.

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const NOTE_EXTENSION = /\.(md|markdown|txt)$/i;
const OTHER_EXTENSION = /\.[a-z0-9]{1,6}$/i;
const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu;
const TAG = /(^|[\s(,;:])#([\p{L}\p{N}_\-/]+)/gu;

export function isNote(file) {
  if (!file || typeof file.text !== 'string' || file.pdfIndex) return false;
  const name = String(file.name || '');
  return NOTE_EXTENSION.test(name) || !OTHER_EXTENSION.test(name);
}

export function titleOf(file) {
  return String(file?.name || '').replace(NOTE_EXTENSION, '');
}

export function nameKey(value) {
  return String(value || '').trim().replace(/\\/g, '/').replace(NOTE_EXTENSION, '').replace(/\s+/g, ' ').toLowerCase();
}

function baseKey(value) {
  const key = nameKey(value);
  return key.slice(key.lastIndexOf('/') + 1);
}

// ── front matter ─────────────────────────────────────────────────────────
export function splitFrontmatter(text) {
  text = String(text ?? '');
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text);
  if (!match) {
    const empty = /^---[ \t]*\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text);
    if (empty) return {raw: empty[0], yaml: '', body: text.slice(empty[0].length), offset: empty[0].length};
    return {raw: '', yaml: '', body: text, offset: 0};
  }
  return {raw: match[0], yaml: match[1], body: text.slice(match[0].length), offset: match[0].length};
}

function scalar(raw) {
  const value = raw.trim();
  if (value === '' || value === '~' || value === 'null') return null;
  if (/^"(?:[^"\\]|\\.)*"$/.test(value)) {
    try { return JSON.parse(value); } catch { return value.slice(1, -1); }
  }
  if (/^'(?:[^']|'')*'$/.test(value)) return value.slice(1, -1).replace(/''/g, "'");
  if (value === 'true' || value === 'false') return value === 'true';
  if (/^-?\d+(?:\.\d+)?$/.test(value) && value.length < 16) return Number(value);
  return value.replace(/\s+#.*$/, '');
}

function inlineList(raw) {
  const inner = raw.trim().slice(1, -1);
  const items = [];
  let current = '', quote = '';
  for (const ch of inner) {
    if (quote) { current += ch; if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; current += ch; continue; }
    if (ch === ',') { items.push(current); current = ''; continue; }
    current += ch;
  }
  if (current.trim() || items.length) items.push(current);
  return items.map(scalar).filter(item => item !== null);
}

// A deliberately small YAML reader: the keys and value shapes notes use
// (scalars, quoted strings, inline and block lists, block text). Anything
// it cannot read is kept as text, never dropped, and the file itself is
// never rewritten from this structure.
export function parseFrontmatter(text) {
  const {yaml} = splitFrontmatter(text);
  const data = {}, errors = [];
  if (!yaml) return {data, errors};
  const lines = yaml.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    if (/^\s/.test(line)) continue;
    const match = /^([^:#\s][^:]*?)\s*:(?:\s+(.*)|\s*)$/.exec(line);
    if (!match) { errors.push({line: i + 1, text: line}); continue; }
    const key = match[1].trim(), rest = (match[2] ?? '').trim();
    const block = [];
    while (i + 1 < lines.length && (/^\s/.test(lines[i + 1]) || /^-\s/.test(lines[i + 1]) || !lines[i + 1].trim())) block.push(lines[++i]);
    while (block.length && !block[block.length - 1].trim()) block.pop();
    if (rest === '|' || rest === '>' || rest === '|-' || rest === '>-') {
      const indent = Math.min(...block.filter(l => l.trim()).map(l => l.match(/^\s*/)[0].length), 99);
      const parts = block.map(l => l.slice(Math.min(indent, l.length)));
      data[key] = rest[0] === '|' ? parts.join('\n') : parts.join(' ').replace(/\s+/g, ' ').trim();
    } else if (rest.startsWith('[') && rest.endsWith(']')) {
      data[key] = inlineList(rest);
    } else if (rest) {
      data[key] = scalar(rest);
    } else if (block.some(l => /^\s*-\s+|^\s*-$/.test(l))) {
      data[key] = block.filter(l => /^\s*-(\s|$)/.test(l)).map(l => scalar(l.replace(/^\s*-\s?/, ''))).filter(v => v !== null);
    } else if (block.length) {
      data[key] = block.map(l => l.trim()).join('\n');
    } else {
      data[key] = null;
    }
  }
  return {data, errors};
}

export function propertyType(value) {
  if (Array.isArray(value)) return 'list';
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.test(value)) return 'date';
  if (typeof value === 'string' && /^https?:\/\/\S+$/.test(value)) return 'url';
  return 'text';
}

function yamlScalar(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  const text = String(value);
  if (text === '' || /^[\s\-?:,\[\]{}#&*!|>'"%@`]|[:#]\s|\s$|^(true|false|null|~|-?\d+(\.\d+)?)$/i.test(text) || /\n/.test(text)) return JSON.stringify(text);
  return text;
}

function yamlEntry(key, value) {
  if (Array.isArray(value)) return value.length ? key + ':\n' + value.map(v => '  - ' + yamlScalar(v)).join('\n') : key + ': []';
  return key + ': ' + yamlScalar(value);
}

// Changes one key and leaves every other line of the front matter exactly
// as written, so a note edited here still diffs cleanly in other editors.
export function setProperty(text, key, value) {
  text = String(text ?? '');
  key = String(key).trim();
  if (!key || /[:\n]/.test(key)) throw new Error('Property names cannot contain a colon or a line break.');
  const {raw, yaml, body} = splitFrontmatter(text);
  const entry = yamlEntry(key, value);
  if (!raw) return '---\n' + entry + '\n---\n' + text;
  const newline = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = yaml ? yaml.split(/\r?\n/) : [];
  const start = lines.findIndex(line => {
    const match = /^([^:#\s][^:]*?)\s*:/.exec(line);
    return match && match[1].trim() === key;
  });
  if (start < 0) lines.push(...entry.split('\n'));
  else {
    let end = start + 1;
    while (end < lines.length && (/^\s/.test(lines[end]) || /^-\s/.test(lines[end]) || (!lines[end].trim() && end + 1 < lines.length && /^\s/.test(lines[end + 1])))) end++;
    lines.splice(start, end - start, ...entry.split('\n'));
  }
  return '---' + newline + lines.join(newline) + newline + '---' + newline + body;
}

export function removeProperty(text, key) {
  text = String(text ?? '');
  const {raw, yaml, body} = splitFrontmatter(text);
  if (!raw) return text;
  const newline = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = yaml.split(/\r?\n/);
  const start = lines.findIndex(line => {
    const match = /^([^:#\s][^:]*?)\s*:/.exec(line);
    return match && match[1].trim() === key;
  });
  if (start < 0) return text;
  let end = start + 1;
  while (end < lines.length && (/^\s/.test(lines[end]) || /^-\s/.test(lines[end]))) end++;
  lines.splice(start, end - start);
  if (!lines.some(line => line.trim())) return body;
  return '---' + newline + lines.join(newline) + newline + '---' + newline + body;
}

// ── body structure ───────────────────────────────────────────────────────
// Code is blanked out (same length, so positions still line up) before
// links and tags are read: a [[link]] or #tag inside code is not one.
export function maskCode(body) {
  const lines = String(body ?? '').split('\n');
  const out = [];
  let fence = null;
  for (const line of lines) {
    const open = FENCE.exec(line);
    if (fence) {
      out.push(' '.repeat(line.length));
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length && !line.slice(open[0].length).trim()) fence = null;
      continue;
    }
    if (open) { fence = open[1]; out.push(' '.repeat(line.length)); continue; }
    out.push(line.replace(/(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, span => ' '.repeat(span.length)));
  }
  return out.join('\n');
}

export function extractLinks(body) {
  body = String(body ?? '');
  const masked = maskCode(body), links = [];
  for (const match of masked.matchAll(/(!?)\[\[([^\[\]\n]+?)\]\]/g)) {
    const inner = body.slice(match.index + match[1].length + 2, match.index + match[0].length - 2);
    const bar = inner.indexOf('|');
    const target = bar < 0 ? inner : inner.slice(0, bar);
    const alias = bar < 0 ? '' : inner.slice(bar + 1).trim();
    const hash = target.indexOf('#');
    const name = (hash < 0 ? target : target.slice(0, hash)).trim();
    const anchor = hash < 0 ? '' : target.slice(hash + 1).trim();
    links.push({
      kind: 'wiki', embed: !!match[1], target: name, alias,
      heading: anchor && !anchor.startsWith('^') ? anchor : '',
      block: anchor.startsWith('^') ? anchor.slice(1) : '',
      index: match.index, length: match[0].length, raw: body.slice(match.index, match.index + match[0].length)
    });
  }
  for (const match of masked.matchAll(/(!?)\[([^\]\n]*)\]\(([^)\s]+?)(?:\s+"[^"]*")?\)/g)) {
    const href = body.slice(match.index, match.index + match[0].length).match(/\(([^)\s]+)/)[1];
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#')) continue;
    let path = href.split('#')[0];
    try { path = decodeURI(path); } catch {}
    if (!/\.(md|markdown)$/i.test(path)) continue;
    links.push({kind: 'markdown', embed: !!match[1], target: path, alias: match[2], heading: href.includes('#') ? href.slice(href.indexOf('#') + 1) : '', block: '', index: match.index, length: match[0].length, raw: match[0]});
  }
  return links.sort((a, b) => a.index - b.index);
}

export function extractTags(body, data = {}) {
  const tags = new Map();
  const add = (raw) => {
    const tag = String(raw).trim().replace(/^#/, '').replace(/\/+$/, '');
    if (!tag || /^\d+$/.test(tag) || /\s/.test(tag)) return;
    const key = tag.toLowerCase();
    if (!tags.has(key)) tags.set(key, tag);
  };
  const front = data.tags ?? data.tag;
  if (Array.isArray(front)) front.forEach(add);
  else if (typeof front === 'string') front.split(/[,\s]+/).forEach(add);
  const masked = maskCode(String(body ?? '')).replace(/\[\[[^\]\n]*\]\]|\]\([^)\n]*\)/g, span => ' '.repeat(span.length));
  for (const match of masked.matchAll(TAG)) add(match[2]);
  return [...tags.values()];
}

export function extractHeadings(body) {
  const lines = maskCode(String(body ?? '')).split('\n'), raw = String(body ?? '').split('\n');
  const headings = [];
  lines.forEach((line, index) => {
    const match = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    if (match) headings.push({level: match[1].length, text: raw[index].replace(/^ {0,3}#{1,6}[ \t]+/, '').replace(/[ \t]+#+[ \t]*$/, '').trim(), line: index});
  });
  return headings;
}

export function headingSlug(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-') || 'section';
}

export function wordCount(text) {
  const {body} = splitFrontmatter(text);
  return (body.match(WORD) || []).length;
}

function lineAround(text, index) {
  const start = text.lastIndexOf('\n', index - 1) + 1;
  const end = text.indexOf('\n', index);
  const line = text.slice(start, end < 0 ? text.length : end).trim();
  return line.length > 200 ? line.slice(0, 197) + '…' : line;
}

// ── the index ────────────────────────────────────────────────────────────
// `attachments` are vault paths of files that are not notes (PDFs, text files, images).
// A link with an extension that names one of them is a working link, as in Obsidian.
export function buildIndex(files, {attachments = []} = {}) {
  const notes = new Map(), keys = new Map(), others = new Map();
  for (const rel of attachments) {
    const full = String(rel).replace(/\\/g, '/').toLowerCase();
    if (!others.has(full)) others.set(full, rel);
    const base = full.slice(full.lastIndexOf('/') + 1);
    if (!others.has(base)) others.set(base, rel);
  }
  const remember = (key, id) => {
    if (!key) return;
    if (!keys.has(key)) keys.set(key, new Set());
    keys.get(key).add(id);
  };
  for (const file of files || []) {
    if (!isNote(file)) continue;
    const {body, offset} = splitFrontmatter(file.text);
    const {data, errors} = parseFrontmatter(file.text);
    const title = titleOf(file);
    const aliases = (Array.isArray(data.aliases) ? data.aliases : typeof data.aliases === 'string' ? [data.aliases] : []).map(String);
    notes.set(file.id, {
      id: file.id, title, path: file.vaultPath || '', body, offset,
      properties: data, propertyErrors: errors,
      links: extractLinks(body), tags: extractTags(body, data), headings: extractHeadings(body),
      words: (body.match(WORD) || []).length, aliases
    });
    remember(nameKey(title), file.id);
    if (file.vaultPath) remember(nameKey(file.vaultPath), file.id);
    for (const alias of aliases) remember(nameKey(alias), file.id);
  }
  const resolve = (target) => {
    const exact = keys.get(nameKey(target));
    const found = exact && exact.size ? exact : keys.get(baseKey(target));
    if (!found || !found.size) {
      const wanted = String(target || '').trim().replace(/\\/g, '/').toLowerCase();
      const file = OTHER_EXTENSION.test(wanted) && !/\.(md|markdown)$/.test(wanted) && (others.get(wanted) || others.get(wanted.slice(wanted.lastIndexOf('/') + 1)));
      return file ? {status: 'attachment', path: file, ids: []} : {status: 'missing', ids: []};
    }
    if (found.size > 1) return {status: 'ambiguous', ids: [...found]};
    return {status: 'found', id: [...found][0], ids: [...found]};
  };
  const backlinks = new Map(), outgoing = new Map(), unresolved = [], ambiguous = [];
  for (const note of notes.values()) {
    const out = [];
    for (const link of note.links) {
      const result = resolve(link.target);
      const context = lineAround(note.body, link.index);
      if (result.status === 'found') {
        out.push({...link, to: result.id});
        if (result.id !== note.id) {
          if (!backlinks.has(result.id)) backlinks.set(result.id, []);
          backlinks.get(result.id).push({from: note.id, title: note.title, context, link});
        }
      } else if (result.status === 'attachment') {
        out.push({...link, to: null, attachment: result.path});
      } else if (result.status === 'ambiguous') {
        out.push({...link, to: null, ambiguous: result.ids});
        ambiguous.push({from: note.id, title: note.title, target: link.target, ids: result.ids, context});
      } else {
        out.push({...link, to: null});
        unresolved.push({from: note.id, title: note.title, target: link.target, context});
      }
    }
    outgoing.set(note.id, out);
  }
  const tagCounts = new Map();
  for (const note of notes.values()) for (const tag of note.tags) {
    const key = tag.toLowerCase();
    if (!tagCounts.has(key)) tagCounts.set(key, {tag, ids: []});
    tagCounts.get(key).ids.push(note.id);
  }
  const tags = [...tagCounts.values()].sort((a, b) => b.ids.length - a.ids.length || a.tag.localeCompare(b.tag));
  // Compare complete non-empty notes, including metadata. Never merge automatically.
  const byContent = new Map();
  for (const file of files || []) {
    if (!notes.has(file.id) || file.vaultMissing) continue;
    const key = file.text.replace(/\r\n/g, '\n').trim();
    if (!key) continue;
    if (!byContent.has(key)) byContent.set(key, []);
    byContent.get(key).push(notes.get(file.id));
  }
  const duplicates = [...byContent.values()].filter(group => group.length > 1);
  return {notes, backlinks, outgoing, unresolved, ambiguous, tags, resolve, duplicates};
}

export function orphans(index) {
  return [...index.notes.values()].filter(note => !(index.backlinks.get(note.id) || []).length && !(index.outgoing.get(note.id) || []).some(link => link.to)).map(note => note.id);
}

function mentionPattern(title) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp('(?<![\\p{L}\\p{N}_])' + escaped + '(?![\\p{L}\\p{N}_])', 'giu');
}

function maskLinks(body) {
  return maskCode(body).replace(/!?\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/\S+/g, span => ' '.repeat(span.length));
}

// Places where another note names this one in plain text without linking it.
export function unlinkedMentions(index, id) {
  const target = index.notes.get(id);
  if (!target) return [];
  const names = [target.title, ...target.aliases].filter(name => name.trim().length >= 3);
  if (!names.length) return [];
  const found = [];
  for (const note of index.notes.values()) {
    if (note.id === id) continue;
    const masked = maskLinks(note.body);
    for (const name of names) {
      const pattern = mentionPattern(name);
      const match = pattern.exec(masked);
      if (match) { found.push({from: note.id, title: note.title, name, index: match.index, context: lineAround(note.body, match.index)}); break; }
    }
  }
  return found;
}

// Turns the first plain mention of a title into a wiki link.
export function linkFirstMention(text, title) {
  const {offset, body} = splitFrontmatter(text);
  const pattern = mentionPattern(title);
  const match = pattern.exec(maskLinks(body));
  if (!match) return {text, changed: false};
  const start = offset + match.index, original = text.slice(start, start + match[0].length);
  const replacement = original === title ? '[[' + title + ']]' : '[[' + title + '|' + original + ']]';
  return {text: text.slice(0, start) + replacement + text.slice(start + match[0].length), changed: true};
}

// Rewrites links to a renamed note, keeping headings, aliases and embeds.
// With the vault paths it also rewrites links written with their folder
// ([[Folder/Old]]) and Markdown links ([text](Folder/Old.md)) to the new name.
export function renameLinks(text, oldTitle, newTitle, {oldPath = '', newPath = ''} = {}) {
  text = String(text ?? '');
  const {offset, body} = splitFrontmatter(text);
  const oldKey = nameKey(oldTitle), oldBase = baseKey(oldTitle);
  const oldFull = oldPath ? nameKey(oldPath) : '', newFull = newPath ? String(newPath).replace(NOTE_EXTENSION, '') : '';
  let count = 0, result = '', last = 0;
  for (const link of extractLinks(body)) {
    let replacement;
    if (link.kind === 'markdown') {
      if (!oldPath || !newPath) continue;
      const target = nameKey(link.target);
      if (target !== oldFull && !oldFull.endsWith('/' + target) && target.slice(target.lastIndexOf('/') + 1) !== oldBase) continue;
      if (target.includes('/') && target !== oldFull && !oldFull.endsWith('/' + target)) continue;
      const href = /\(([^)\s]+)/.exec(link.raw)[1];
      const at = href.lastIndexOf('/') + 1, hash = href.indexOf('#');
      const file = String(newPath).slice(String(newPath).lastIndexOf('/') + 1);
      const encoded = /%20/.test(href) || !/ /.test(href) ? encodeURI(file) : file;
      const next = href.slice(0, at) + encoded + (hash < 0 ? '' : href.slice(hash));
      replacement = link.raw.replace('(' + href, '(' + next);
    } else {
      const key = nameKey(link.target);
      const qualified = oldFull && key.includes('/') && key === oldFull;
      if (key !== oldKey && key !== oldBase && !qualified) continue;
      if (key.includes('/') && !qualified && key !== oldKey) continue;
      const anchor = link.heading ? '#' + link.heading : link.block ? '#^' + link.block : '';
      const name = qualified && newFull ? newFull : newTitle;
      replacement = (link.embed ? '!' : '') + '[[' + name + anchor + (link.alias ? '|' + link.alias : '') + ']]';
    }
    const start = offset + link.index;
    result += text.slice(last, start) + replacement;
    last = start + link.length;
    count++;
  }
  return {text: count ? result + text.slice(last) : text, count};
}

// ── search ───────────────────────────────────────────────────────────────
export function parseQuery(query) {
  const terms = [], phrases = [], tags = [], exclude = [];
  for (const match of String(query || '').matchAll(/(-?)"([^"]+)"|(\S+)/g)) {
    if (match[2]) { (match[1] ? exclude : phrases).push(match[2].toLowerCase()); continue; }
    const token = match[3];
    if (/^tag:/i.test(token) && token.length > 4) tags.push(token.slice(4).replace(/^#/, '').toLowerCase());
    else if (/^#[\p{L}\p{N}_\-/]+$/u.test(token)) tags.push(token.slice(1).toLowerCase());
    else if (token.startsWith('-') && token.length > 1) exclude.push(token.slice(1).toLowerCase());
    else terms.push(token.toLowerCase());
  }
  return {terms, phrases, tags, exclude};
}

function snippet(body, needle) {
  const lower = body.toLowerCase(), at = needle ? lower.indexOf(needle) : -1;
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  if (at < 0) return clean(body.slice(0, 160)) + (body.length > 160 ? '…' : '');
  const start = Math.max(0, at - 60), end = Math.min(body.length, at + needle.length + 100);
  return (start > 0 ? '…' : '') + clean(body.slice(start, end)) + (end < body.length ? '…' : '');
}

export function searchNotes(index, query, {limit = 50} = {}) {
  const q = parseQuery(query);
  if (!q.terms.length && !q.phrases.length && !q.tags.length) return [];
  const results = [];
  for (const note of index.notes.values()) {
    const title = note.title.toLowerCase(), body = note.body.toLowerCase();
    const tagKeys = note.tags.map(tag => tag.toLowerCase());
    const props = Object.entries(note.properties).map(([k, v]) => k + ' ' + (Array.isArray(v) ? v.join(' ') : String(v ?? ''))).join(' ').toLowerCase();
    if (q.tags.some(tag => !tagKeys.some(key => key === tag || key.startsWith(tag + '/')))) continue;
    if (q.exclude.some(term => title.includes(term) || body.includes(term))) continue;
    let score = q.tags.length * 4, ok = true;
    for (const term of q.terms) {
      const inTitle = title.includes(term), inTags = tagKeys.some(key => key.includes(term)), inProps = props.includes(term);
      let count = 0, from = 0;
      while (count < 20) { const at = body.indexOf(term, from); if (at < 0) break; count++; from = at + term.length; }
      if (!inTitle && !inTags && !inProps && !count) { ok = false; break; }
      score += (inTitle ? (title.startsWith(term) ? 14 : 10) : 0) + (inTags ? 5 : 0) + (inProps ? 3 : 0) + Math.min(count, 10);
    }
    if (!ok) continue;
    for (const phrase of q.phrases) {
      if (!title.includes(phrase) && !body.includes(phrase)) { ok = false; break; }
      score += title.includes(phrase) ? 14 : 6;
    }
    if (!ok) continue;
    const needle = q.phrases[0] || q.terms.find(term => body.includes(term)) || '';
    results.push({id: note.id, title: note.title, score, snippet: snippet(note.body, needle)});
  }
  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);
}

// ── templates ────────────────────────────────────────────────────────────
export function formatDate(date, pattern = 'YYYY-MM-DD') {
  const pad = (n) => String(n).padStart(2, '0');
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // The moment.js tokens Obsidian's daily notes and templates use most.
  const parts = {
    YYYY: String(date.getFullYear()), YY: String(date.getFullYear()).slice(-2),
    MMMM: months[date.getMonth()], MMM: months[date.getMonth()].slice(0, 3), MM: pad(date.getMonth() + 1), M: String(date.getMonth() + 1),
    DD: pad(date.getDate()), D: String(date.getDate()), dddd: days[date.getDay()], ddd: days[date.getDay()].slice(0, 3),
    HH: pad(date.getHours()), mm: pad(date.getMinutes()), ss: pad(date.getSeconds())
  };
  // [text] is literal, as in moment.js.
  return pattern.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|mm|ss/g, (token, literal) => literal ?? parts[token]);
}

export function applyTemplate(template, {title = '', date = new Date()} = {}) {
  return String(template ?? '').replace(/\{\{\s*(title|date|time)(?::([^}]+))?\s*\}\}/g, (all, name, pattern) => {
    if (name === 'title') return title;
    if (name === 'time') return formatDate(date, pattern ? pattern.trim() : 'HH:mm');
    return formatDate(date, pattern ? pattern.trim() : 'YYYY-MM-DD');
  });
}

// ── history ──────────────────────────────────────────────────────────────
// Saves made within a couple of minutes of each other become one version,
// so a long writing session leaves a readable trail rather than hundreds
// of near-identical copies.
export function addVersion(versions, text, time = Date.now(), {gap = 120000, limit = 40} = {}) {
  const list = Array.isArray(versions) ? versions.slice() : [];
  const last = list[list.length - 1];
  if (last && last.text === text) return list;
  if (last && time - last.time < gap && !last.pinned) list[list.length - 1] = {...last, text, time};
  else list.push({time, text});
  while (list.length > limit) {
    const drop = list.findIndex(version => !version.pinned);
    list.splice(drop < 0 ? 0 : drop, 1);
  }
  return list;
}

export function diffLines(before, after) {
  const a = String(before ?? '').split('\n'), b = String(after ?? '').split('\n');
  if (a.length * b.length > 4e6) return [{op: '-', text: before}, {op: '+', text: after}];
  const rows = a.length + 1, cols = b.length + 1, table = new Uint32Array(rows * cols);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    table[i * cols + j] = a[i] === b[j] ? table[(i + 1) * cols + j + 1] + 1 : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push({op: '=', text: a[i]}); i++; j++; }
    else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) out.push({op: '-', text: a[i++]});
    else out.push({op: '+', text: b[j++]});
  }
  while (i < a.length) out.push({op: '-', text: a[i++]});
  while (j < b.length) out.push({op: '+', text: b[j++]});
  return out;
}
