// Markdown to HTML for the note reader. Every character of the note is
// escaped; the only markup that comes out is the fixed set below, so a note
// cannot inject script, styles or remote content. Remote images are never
// fetched: reading a note must not tell anyone that it was read.
import {splitFrontmatter, headingSlug} from './notes-index.mjs';

const ESCAPES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ESCAPES[ch]);
const esc = escapeHtml;

const LIST = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*([^`\s]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*(?:[ \t]#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>/;
const SEPARATOR = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const width = (spaces) => spaces.replace(/\t/g, '    ').length;

export function renderMarkdown(text, options = {}) {
  const {body, offset} = splitFrontmatter(text);
  const ctx = {
    resolve: options.resolve || (() => null),
    embed: options.embed || (() => null),
    slugs: new Map()
  };
  const base = String(text ?? '').slice(0, offset).split('\n').length - 1;
  return blocks(body.split(/\r?\n/), base, ctx);
}

function isTable(lines, i) {
  return lines[i].includes('|') && i + 1 < lines.length && lines[i + 1].includes('-') && SEPARATOR.test(lines[i + 1]);
}

function startsBlock(lines, i) {
  const line = lines[i];
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || LIST.test(line) || /^[ \t]*\$\$/.test(line) || isTable(lines, i);
}

function cells(row) {
  let value = row.trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|') && !value.endsWith('\\|')) value = value.slice(0, -1);
  return value.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'));
}

function blocks(lines, base, ctx) {
  let html = '', i = 0;
  const at = (k) => (base < 0 ? -1 : base + k);
  const lineAttr = (k) => (base < 0 ? '' : ' data-line="' + at(k) + '"');
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let match = FENCE.exec(line);
    if (match) {
      const fence = match[1], lang = match[2].toLowerCase(), buffer = [], start = i;
      const close = new RegExp('^ {0,3}\\' + fence[0] + '{' + fence.length + ',}[ \\t]*$');
      i++;
      while (i < lines.length && !close.test(lines[i])) buffer.push(lines[i++]);
      i++;
      if (['math', 'latex', 'tex'].includes(lang)) html += '<div class="md-math" role="math"' + lineAttr(start) + '>' + esc(buffer.join('\n')) + '</div>';
      else html += '<pre class="md-code"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + lineAttr(start) + '><code>' + esc(buffer.join('\n')) + '</code></pre>';
      continue;
    }
    if (/^[ \t]*\$\$/.test(line)) {
      const start = i, buffer = [];
      const first = line.replace(/^[ \t]*\$\$/, '');
      if (/\$\$[ \t]*$/.test(first)) { buffer.push(first.replace(/\$\$[ \t]*$/, '')); i++; }
      else {
        if (first.trim()) buffer.push(first);
        i++;
        while (i < lines.length && !/\$\$[ \t]*$/.test(lines[i])) buffer.push(lines[i++]);
        if (i < lines.length) { const last = lines[i].replace(/\$\$[ \t]*$/, ''); if (last.trim()) buffer.push(last); i++; }
      }
      html += '<div class="md-math" role="math"' + lineAttr(start) + '>' + esc(buffer.join('\n').trim()) + '</div>';
      continue;
    }
    match = HEADING.exec(line);
    if (match) {
      const level = match[1].length;
      let slug = headingSlug(match[2]);
      const seen = ctx.slugs.get(slug) || 0;
      ctx.slugs.set(slug, seen + 1);
      if (seen) slug += '-' + seen;
      html += '<h' + level + ' id="h-' + esc(slug) + '"' + lineAttr(i) + '>' + inline(match[2], ctx) + '</h' + level + '>';
      i++;
      continue;
    }
    if (RULE.test(line)) { html += '<hr>'; i++; continue; }
    if (QUOTE.test(line)) {
      const buffer = [];
      while (i < lines.length && QUOTE.test(lines[i])) buffer.push(lines[i++].replace(/^ {0,3}> ?/, ''));
      const callout = /^\[!([\w-]+)\]([+-]?)[ \t]*(.*)$/.exec(buffer[0] || '');
      if (callout) {
        const type = callout[1].toLowerCase();
        const title = callout[3] || type[0].toUpperCase() + type.slice(1);
        html += '<div class="md-callout" data-callout="' + esc(type) + '"><p class="md-callout-title">' + inline(title, ctx) + '</p>' + blocks(buffer.slice(1), -1, ctx) + '</div>';
      } else html += '<blockquote>' + blocks(buffer, -1, ctx) + '</blockquote>';
      continue;
    }
    if (isTable(lines, i)) {
      const head = cells(line), align = cells(lines[i + 1]).map(c => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''));
      if (head.length === align.length) {
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
        const cell = (tag, value, k) => '<' + tag + (align[k] ? ' class="md-' + align[k] + '"' : '') + '>' + inline(value, ctx) + '</' + tag + '>';
        html += '<div class="md-table"><table><thead><tr>' + head.map((c, k) => cell('th', c, k)).join('') + '</tr></thead><tbody>' +
          rows.map(row => '<tr>' + head.map((_, k) => cell('td', row[k] ?? '', k)).join('') + '</tr>').join('') + '</tbody></table></div>';
        continue;
      }
    }
    if (LIST.test(line)) {
      const result = list(lines, i, base, ctx);
      html += result.html;
      i = result.next;
      continue;
    }
    const start = i, buffer = [];
    while (i < lines.length && lines[i].trim() && (i === start || !startsBlock(lines, i))) buffer.push(lines[i++]);
    html += '<p' + lineAttr(start) + '>' + buffer.map(l => inline(l.trim(), ctx)).join('<br>') + '</p>';
  }
  return html;
}

function list(lines, i, base, ctx) {
  const first = LIST.exec(lines[i]), indent = width(first[1]), ordered = /\d/.test(first[2]);
  const items = [];
  while (i < lines.length) {
    const match = LIST.exec(lines[i]);
    const depth = match ? width(match[1]) : width(lines[i].match(/^[ \t]*/)[0]);
    if (match && depth === indent && /\d/.test(match[2]) === ordered) { items.push({line: i, text: match[3], marker: match[2], children: []}); i++; continue; }
    if (!items.length) break;
    const item = items[items.length - 1];
    if (lines[i].trim() && depth > indent) { item.children.push(lines[i]); i++; continue; }
    if (!lines[i].trim() && i + 1 < lines.length) {
      const next = lines[i + 1], nextMatch = LIST.exec(next), nextDepth = width(next.match(/^[ \t]*/)[0]);
      if (next.trim() && (nextDepth > indent || (nextMatch && nextDepth === indent && /\d/.test(nextMatch[2]) === ordered))) {
        if (nextDepth > indent) item.children.push('');
        i++;
        continue;
      }
    }
    break;
  }
  const startNumber = ordered ? parseInt(items[0].marker, 10) : 1;
  let html = ordered ? '<ol' + (startNumber !== 1 ? ' start="' + startNumber + '"' : '') + '>' : '<ul>';
  for (const item of items) {
    const task = /^\[([ xX])\][ \t]+(.*)$/.exec(item.text);
    const lineNumber = base < 0 ? -1 : base + item.line;
    let content = task
      ? '<label class="md-task"><input type="checkbox"' + (task[1] !== ' ' ? ' checked' : '') + (lineNumber < 0 ? ' disabled' : ' data-task-line="' + lineNumber + '"') + '><span>' + inline(task[2], ctx) + '</span></label>'
      : inline(item.text, ctx);
    if (item.children.length) {
      const strip = Math.min(...item.children.filter(l => l.trim()).map(l => width(l.match(/^[ \t]*/)[0])));
      const childLines = item.children.map(l => l.replace(/\t/g, '    ').slice(Math.min(strip, width(l.match(/^[ \t]*/)[0]))));
      content += blocks(childLines, lineNumber < 0 ? -1 : lineNumber + 1, ctx);
    }
    html += '<li' + (task ? ' class="md-task-item"' : '') + (lineNumber < 0 ? '' : ' data-line="' + lineNumber + '"') + '>' + content + '</li>';
  }
  return {html: html + (ordered ? '</ol>' : '</ul>'), next: i};
}

const SAFE_URL = /^(?:https?:\/\/|mailto:)[^\s"'<>]+$/i;

function external(href, label) {
  return '<a class="md-external" href="' + esc(href) + '" rel="noopener noreferrer" target="_blank">' + label + '</a>';
}

function wiki(bang, inner, ctx) {
  const bar = inner.indexOf('|');
  const target = bar < 0 ? inner : inner.slice(0, bar);
  const alias = bar < 0 ? '' : inner.slice(bar + 1).trim();
  const hash = target.indexOf('#');
  const name = (hash < 0 ? target : target.slice(0, hash)).trim();
  const anchor = hash < 0 ? '' : target.slice(hash + 1).trim();
  if (bang) {
    const embedded = ctx.embed(name, {alias, anchor});
    if (embedded) return embedded;
  }
  const label = esc(alias || (name ? name + (anchor ? ' › ' + anchor.replace(/^\^/, '') : '') : anchor));
  const heading = anchor && !anchor.startsWith('^') ? ' data-heading="h-' + esc(headingSlug(anchor)) + '"' : '';
  if (!name) return '<a class="md-link" href="#"' + heading + '>' + label + '</a>';
  const result = ctx.resolve(name);
  if (result && result.status === 'found') return '<a class="md-link' + (bang ? ' is-embed' : '') + '" href="#" data-note-id="' + esc(result.id) + '"' + heading + '>' + label + '</a>';
  if (result && result.status === 'ambiguous') return '<a class="md-link is-ambiguous" href="#" data-target="' + esc(name) + '" title="More than one note has this name">' + label + '</a>';
  return '<a class="md-link is-missing" href="#" data-target="' + esc(name) + '" title="No note with this name yet">' + label + '</a>';
}

function markdownLink(bang, label, href, ctx, restore) {
  const text = restore(esc(label));
  if (bang) {
    if (!SAFE_URL.test(href)) {
      const embedded = ctx.embed(href, {alias: label, anchor: ''});
      if (embedded) return embedded;
    }
    return '<span class="md-image-off" title="Images from the web are not loaded">' + (text || 'image') + '</span>';
  }
  if (SAFE_URL.test(href)) return external(href, text || esc(href));
  if (href.startsWith('#')) return '<a class="md-link" href="#" data-heading="h-' + esc(headingSlug(href.slice(1))) + '">' + text + '</a>';
  let path = href.split('#')[0];
  try { path = decodeURI(path); } catch {}
  if (/\.(md|markdown)$/i.test(path)) {
    const result = ctx.resolve(path);
    if (result && result.status === 'found') return '<a class="md-link" href="#" data-note-id="' + esc(result.id) + '">' + text + '</a>';
    return '<a class="md-link is-missing" href="#" data-target="' + esc(path) + '">' + text + '</a>';
  }
  return text;
}

export function inline(source, ctx = {resolve: () => null, embed: () => null}) {
  const slots = [];
  const put = (html) => '\u0000' + (slots.push(html) - 1) + '\u0000';
  const restore = (value) => {
    for (let pass = 0; pass < 6 && /\u0000\d+\u0000/.test(value); pass++) value = value.replace(/\u0000(\d+)\u0000/g, (all, n) => slots[n]);
    return value;
  };
  let s = String(source ?? '').replace(/\u0000/g, '');
  s = s.replace(/(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (all, ticks, code) => put('<code>' + esc(/^ .* $/.test(code) ? code.slice(1, -1) : code) + '</code>'));
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|~=$<>])/g, (all, ch) => put(esc(ch)));
  s = s.replace(/(!?)\[\[([^\[\]\n]+?)\]\]/g, (all, bang, inner) => put(wiki(bang, inner, ctx)));
  s = s.replace(/(!?)\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (all, bang, label, href) => put(markdownLink(bang, label, href, ctx, (v) => inlineMarks(v))));
  s = s.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/gi, (all, url) => put(external(url, esc(url))));
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<>()\u0000]+[^\s<>().,;:!?'"\u0000])/g, (all, before, url) => before + put(external(url, esc(url))));
  s = s.replace(/(^|[^\\$\w])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?![\w$])/g, (all, before, math) => before + put('<span class="md-math" role="math">' + esc(math) + '</span>'));
  return restore(inlineMarks(esc(s)));
}

function inlineMarks(s) {
  return s
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu, '$1<strong>$2</strong>')
    .replace(/(^|[^*\p{L}\p{N}])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/gu, '$1<em>$2</em>')
    .replace(/(^|[^\p{L}\p{N}_])_(?=[^\s_])([^_]*?[^\s_])_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/==(?=\S)([\s\S]*?\S)==/g, '<mark>$1</mark>')
    .replace(/(^|[\s(,;:])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu, (all, before, tag) => before + '<a class="md-tag" href="#" data-tag="' + tag.replace(/\/+$/, '') + '">#' + tag + '</a>');
}

// Toggles the checkbox written on one line of the note, nothing else.
export function toggleTask(text, line) {
  const lines = String(text ?? '').split('\n');
  const match = /^([ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])(\].*)$/.exec(lines[line] ?? '');
  if (!match) return text;
  lines[line] = match[1] + (match[2] === ' ' ? 'x' : ' ') + match[3];
  return lines.join('\n');
}
