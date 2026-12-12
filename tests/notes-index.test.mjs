import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as notes from '../public/notes-index.mjs';

const file = (id, name, text, extra = {}) => ({id, name, text, ...extra});

test('front matter is read without rewriting it, and one property changes alone', () => {
  const text = '---\ntitle: "Field notes: west"\ntags:\n  - fieldwork\n  - interviews\nstatus: draft # still open\ncount: 3\ndone: false\nsee: [a, "b, c"]\nsummary: |\n  Line one\n  Line two\n---\n# Body\n';
  const {data, errors} = notes.parseFrontmatter(text);
  assert.deepEqual(errors, []);
  assert.equal(data.title, 'Field notes: west');
  assert.deepEqual(data.tags, ['fieldwork', 'interviews']);
  assert.equal(data.status, 'draft');
  assert.equal(data.count, 3);
  assert.equal(data.done, false);
  assert.deepEqual(data.see, ['a', 'b, c']);
  assert.equal(data.summary, 'Line one\nLine two');
  const changed = notes.setProperty(text, 'status', 'review');
  assert.equal(changed.replace('status: review', 'status: draft # still open'), text);
  const listed = notes.setProperty(text, 'tags', ['fieldwork']);
  assert.ok(listed.includes('tags:\n  - fieldwork\nstatus'));
  assert.equal(notes.setProperty('# Plain', 'due', '2026-12-10'), '---\ndue: 2026-12-10\n---\n# Plain');
  assert.equal(notes.setProperty('# Plain', 'note', 'a: b'), '---\nnote: "a: b"\n---\n# Plain');
  assert.equal(notes.removeProperty('---\na: 1\n---\nbody', 'a'), 'body');
  assert.equal(notes.propertyType('2026-12-10'), 'date');
  assert.equal(notes.propertyType(['x']), 'list');
  assert.equal(notes.propertyType('https://example.com/a'), 'url');
});

test('links, tags and headings inside code are ignored; aliases, headings and blocks are kept', () => {
  const body = 'See [[Plan#Goals|the goals]] and ![[diagram.png]].\n`[[Not a link]]` #real #2026 #a/b/\n```\n[[Hidden]] #hidden\n# not a heading\n```\n## Next steps ##\nBlock [[Plan#^abc123]] and [doc](Other%20Note.md#part) and [web](https://x.test/a.md)\n';
  const links = notes.extractLinks(body);
  assert.deepEqual(links.map(l => [l.kind, l.target, l.heading, l.block, l.alias, l.embed]), [
    ['wiki', 'Plan', 'Goals', '', 'the goals', false],
    ['wiki', 'diagram.png', '', '', '', true],
    ['wiki', 'Plan', '', 'abc123', '', false],
    ['markdown', 'Other Note.md', 'part', '', 'doc', false]
  ]);
  assert.deepEqual(notes.extractTags(body, {tags: ['#Front']}), ['Front', 'real', 'a/b']);
  assert.deepEqual(notes.extractHeadings(body).map(h => [h.level, h.text]), [[2, 'Next steps']]);
  assert.equal(notes.wordCount('---\na: b\n---\nOne two, three-four.'), 3);
});

test('backlinks, unresolved and ambiguous links are reported and resolve by name, path and alias', () => {
  const files = [
    file('a', 'Plan.md', 'Goals for [[Interview]] and [[Missing note]].'),
    file('b', 'Interview.md', '---\naliases: [Talk]\n---\nBack to [[plan]] via [[Talk]].'),
    file('c', 'Twin.md', 'one'),
    file('d', 'Twin.md', 'two', {vaultPath: 'archive/Twin.md'}),
    file('e', 'Uses twin.md', 'See [[Twin]] and [[archive/Twin]].'),
    file('f', 'data.csv', 'a,b'),
    file('g', 'Paper.pdf', 'pdf text', {pdfIndex: {}})
  ];
  const index = notes.buildIndex(files);
  assert.deepEqual([...index.notes.keys()], ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(index.backlinks.get('b').map(b => b.from), ['a']);
  assert.deepEqual(index.backlinks.get('a').map(b => b.from), ['b']);
  assert.deepEqual(index.unresolved.map(u => u.target), ['Missing note']);
  assert.deepEqual(index.ambiguous.map(u => [u.target, u.ids]), [['Twin', ['c', 'd']]]);
  assert.equal(index.outgoing.get('e')[1].to, 'd');
  assert.equal(index.backlinks.get('b').length, 1, 'a self link through an alias is not a backlink');
  assert.ok(notes.orphans(index).includes('c'));
});

test('unlinked mentions skip code and existing links, and linking keeps the written case', () => {
  const files = [
    file('a', 'Backup procedure.md', 'Steps'),
    file('b', 'Release.md', 'Follow the backup procedure first. `Backup procedure` in code.'),
    file('c', 'Policy.md', 'Already [[Backup procedure]] linked.'),
    file('d', 'Other.md', 'backup procedures is a different word')
  ];
  const index = notes.buildIndex(files);
  assert.deepEqual(notes.unlinkedMentions(index, 'a').map(m => m.from), ['b']);
  const linked = notes.linkFirstMention(files[1].text, 'Backup procedure');
  assert.equal(linked.text, 'Follow the [[Backup procedure|backup procedure]] first. `Backup procedure` in code.');
});

test('renaming rewrites every link form outside code and nothing else', () => {
  const text = '---\nsee: "[[Old]]"\n---\n[[Old]] [[old#Part|alias]] ![[Old]] [[Older]] `[[Old]]`';
  const result = notes.renameLinks(text, 'Old', 'New name');
  assert.equal(result.count, 3);
  assert.equal(result.text, '---\nsee: "[[Old]]"\n---\n[[New name]] [[New name#Part|alias]] ![[New name]] [[Older]] `[[Old]]`');
});

test('search ranks titles first, needs every term, honours tags, phrases and exclusions', () => {
  const index = notes.buildIndex([
    file('a', 'VLAN plan.md', 'Segment guests. #network'),
    file('b', 'Switch notes.md', 'The vlan trunk carries guests and the vlan for cameras. #network/core'),
    file('c', 'Cameras.md', 'Cameras live on a vlan too. #video'),
    file('d', 'Guests.md', '---\nstatus: guest wifi\n---\nNothing else')
  ]);
  assert.deepEqual(notes.searchNotes(index, 'vlan').map(r => r.id), ['a', 'b', 'c']);
  assert.deepEqual(notes.searchNotes(index, 'vlan guests').map(r => r.id), ['a', 'b']);
  assert.deepEqual(notes.searchNotes(index, 'vlan #network').map(r => r.id), ['a', 'b']);
  assert.deepEqual(notes.searchNotes(index, 'tag:video').map(r => r.id), ['c']);
  assert.deepEqual(notes.searchNotes(index, '"for cameras"').map(r => r.id), ['b']);
  assert.deepEqual(notes.searchNotes(index, 'vlan -cameras').map(r => r.id), ['a']);
  assert.deepEqual(notes.searchNotes(index, 'wifi').map(r => r.id), ['d']);
  assert.match(notes.searchNotes(index, 'trunk')[0].snippet, /vlan trunk carries/);
  assert.deepEqual(notes.searchNotes(index, '   '), []);
});

test('templates fill title, date and time, and history keeps a readable trail', () => {
  const date = new Date(2026, 11, 4, 9, 5);
  assert.equal(notes.applyTemplate('# {{title}}\n{{date}} {{time}} {{date:DD/MM/YYYY}}', {title: 'Daily', date}), '# Daily\n2026-12-04 09:05 04/12/2026');
  let history = notes.addVersion([], 'a', 0);
  history = notes.addVersion(history, 'ab', 60000);
  assert.deepEqual(history.map(v => v.text), ['ab']);
  history = notes.addVersion(history, 'abc', 300000);
  history = notes.addVersion(history, 'abc', 900000);
  assert.deepEqual(history.map(v => v.text), ['ab', 'abc']);
  let long = [];
  for (let i = 0; i < 50; i++) long = notes.addVersion(long, 'v' + i, i * 1e6, {limit: 5});
  assert.deepEqual(long.map(v => v.text), ['v45', 'v46', 'v47', 'v48', 'v49']);
  assert.deepEqual(notes.diffLines('a\nb\nc', 'a\nc\nd').map(d => d.op + d.text), ['=a', '-b', '=c', '+d']);
});

test('duplicate review groups matching notes without losing paths, metadata or originals', () => {
  const files = [
    file('a','Plan.md','One\r\nTwo',{vaultPath:'A/Plan.md'}),
    file('b','Copy.md','One\nTwo\n',{vaultPath:'B/Copy.md'}),
    file('c','Other.md','---\nstatus: done\n---\nOne\nTwo'),
    file('d','Removed.md','One\nTwo',{vaultMissing:true}),
    file('e','Empty.md',''),file('f','Blank.md','  ')
  ];
  const index = notes.buildIndex(files);
  assert.deepEqual(index.duplicates.map(group => group.map(n=>n.path)), [['A/Plan.md','B/Copy.md']]);
  assert.equal(files[0].text,'One\r\nTwo');
});

test('links to attachments in the vault work; links to absent files do not', () => {
  const ix = notes.buildIndex([{id:'a',name:'a.md',text:'[[LoRA.pdf]] [[RFC 9000 QUIC.txt]] [[Gone.pdf]] ![[diagram.png]]'}],
    {attachments:['50 Sources/LLM training/LoRA.pdf','50 Sources/Networking/RFC 9000 QUIC.txt','img/diagram.png']});
  assert.deepEqual(ix.outgoing.get('a').map(l => l.attachment || null), ['50 Sources/LLM training/LoRA.pdf','50 Sources/Networking/RFC 9000 QUIC.txt',null,'img/diagram.png']);
  assert.deepEqual(ix.unresolved.map(u => u.target), ['Gone.pdf']);
});

test('rename repairs folder-qualified wiki links and Markdown links, and nothing else', () => {
  const o = {oldPath:'00 Desk/Runner.md', newPath:'00 Desk/Agent runner.md'};
  const fix = t => notes.renameLinks(t, 'Runner', 'Agent runner', o).text;
  assert.equal(fix('[[00 Desk/Runner#Setup|s]]'), '[[00 Desk/Agent runner#Setup|s]]');
  assert.equal(fix('[[Other/Runner]]'), '[[Other/Runner]]');
  assert.equal(fix('[x](00%20Desk/Runner.md#a)'), '[x](00%20Desk/Agent%20runner.md#a)');
  assert.equal(fix('[x](Runner.md)'), '[x](Agent%20runner.md)');
  assert.equal(fix('[x](Elsewhere/Runner.md)'), '[x](Elsewhere/Runner.md)');
  assert.equal(fix('[x](https://example.com/Runner.md)'), '[x](https://example.com/Runner.md)');
  assert.equal(fix('`[[Runner]]` [[Runner preflight]]'), '`[[Runner]]` [[Runner preflight]]');
});

test('daily note dates use the moment.js tokens Obsidian writes', () => {
  const d = new Date(2026, 11, 12, 9, 5, 7);
  assert.equal(notes.formatDate(d, 'YYYY-MM-DD dddd'), '2026-12-12 Saturday');
  assert.equal(notes.formatDate(d, 'D MMM YY'), '12 Dec 26');
  assert.equal(notes.formatDate(d, '[Week of] YYYY-MM-DD'), 'Week of 2026-12-12');
  assert.equal(notes.applyTemplate('{{date:HH:mm:ss}}', {date: d}), '09:05:07');
});
