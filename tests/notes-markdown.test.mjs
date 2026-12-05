import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderMarkdown, inline, toggleTask} from '../public/notes-markdown.mjs';
import {buildIndex} from '../public/notes-index.mjs';

const index = buildIndex([
  {id: 'p', name: 'Plan.md', text: '# Plan'},
  {id: 't1', name: 'Twin.md', text: 'a'},
  {id: 't2', name: 'Twin.md', text: 'b', vaultPath: 'x/Twin.md'}
]);
const options = {resolve: index.resolve};

test('no markup from the note reaches the page except the fixed set', () => {
  const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)> [x](javascript:alert(1)) ![p](https://tracker.test/p.png) "q" & \'a\'', options);
  assert.ok(!/<script|<img|<style|<iframe/i.test(html));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('src="https://tracker.test'));
  assert.ok(html.includes('md-image-off'));
  assert.ok(html.includes('&quot;q&quot; &amp; &#39;a&#39;'));
  assert.ok(!html.includes('href="javascript'));
});

test('headings, lists, tasks, tables, code, quotes, callouts and math render with source lines', () => {
  const text = '---\ntags: [a]\n---\n# Title\n\n## Title\n\nPara *em* **strong** ~~gone~~ ==mark== `co*de*` $x^2$ #topic\nsecond line\n\n- [ ] open\n- [x] done\n  - nested\n1. first\n2. second\n\n| A | B |\n|:--|--:|\n| 1 | [[Plan]] |\n\n```js\nconst a = "<b>";\n```\n\n> quote\n\n> [!warning] Mind this\n> body\n\n$$\nE = mc^2\n$$\n\n---\n';
  const html = renderMarkdown(text, options);
  assert.ok(html.includes('<h1 id="h-title" data-line="3">Title</h1>'));
  assert.ok(html.includes('<h2 id="h-title-1" data-line="5">Title</h2>'));
  assert.ok(html.includes('<em>em</em> <strong>strong</strong> <del>gone</del> <mark>mark</mark> <code>co*de*</code> <span class="md-math" role="math">x^2</span> <a class="md-tag" href="#" data-tag="topic">#topic</a><br>second line'));
  assert.ok(html.includes('<input type="checkbox" data-task-line="10">'));
  assert.ok(html.includes('<input type="checkbox" checked data-task-line="11">'));
  assert.ok(/<li class="md-task-item" data-line="11">.*<ul><li data-line="12">nested<\/li><\/ul><\/li>/.test(html));
  assert.ok(html.includes('<ol><li data-line="13">first</li><li data-line="14">second</li></ol>'));
  assert.ok(html.includes('<th>A</th><th class="md-right">B</th>'));
  assert.ok(html.includes('<td class="md-right"><a class="md-link" href="#" data-note-id="p">Plan</a></td>'));
  assert.ok(html.includes('<pre class="md-code" data-lang="js" data-line="20"><code>const a = &quot;&lt;b&gt;&quot;;</code></pre>'));
  assert.ok(html.includes('<blockquote><p>quote</p></blockquote>'));
  assert.ok(html.includes('<div class="md-callout" data-callout="warning"><p class="md-callout-title">Mind this</p><p>body</p></div>'));
  assert.ok(html.includes('<div class="md-math" role="math" data-line="29">E = mc^2</div>'));
  assert.ok(html.endsWith('<hr>'));
});

test('wiki links say whether the note exists, is ambiguous or is missing, and keep headings and aliases', () => {
  const html = inline('[[Plan#Next steps|next]] [[Twin]] [[Nope]] [[#Local]] [[x/Twin]]', {resolve: index.resolve, embed: () => null});
  assert.ok(html.includes('<a class="md-link" href="#" data-note-id="p" data-heading="h-next-steps">next</a>'));
  assert.ok(html.includes('class="md-link is-ambiguous"'));
  assert.ok(html.includes('class="md-link is-missing" href="#" data-target="Nope"'));
  assert.ok(html.includes('<a class="md-link" href="#" data-heading="h-local">Local</a>'));
  assert.ok(html.includes('data-note-id="t2"'));
  assert.equal(inline('`[[Plan]]` \\*not em\\* snake_case_word costs $5 and $10'), '<code>[[Plan]]</code> *not em* snake_case_word costs $5 and $10');
  assert.equal(inline('see https://example.com/a.'), 'see <a class="md-external" href="https://example.com/a" rel="noopener noreferrer" target="_blank">https://example.com/a</a>.');
});

test('a task box changes only its own line', () => {
  const text = 'a\n- [ ] one\n- [x] two\n* [ ] three';
  assert.equal(toggleTask(text, 1), 'a\n- [x] one\n- [x] two\n* [ ] three');
  assert.equal(toggleTask(text, 2), 'a\n- [ ] one\n- [ ] two\n* [ ] three');
  assert.equal(toggleTask(text, 0), text);
});
