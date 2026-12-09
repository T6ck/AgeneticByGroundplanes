import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const js=await readFile('public/reading.js','utf8');
const css=await readFile('public/reading.css','utf8');
const html=JSON.parse((await readFile('app/workspace-html.ts','utf8')).replace(/^export default\s*/,'').trim().replace(/;$/,''));
const appearance=await readFile('public/appearance.js','utf8');

test('the graph reading is loaded by the app and by the browser page',async()=>{
  assert.match(html,/href="reading\.css"/);
  assert.match(html,/<script defer src="reading\.js">/);
  const page=await readFile('public/index.html','utf8');
  assert.match(page,/reading\.css/);assert.match(page,/reading\.js/);
});
test('the reading counts the records and links on screen and nothing else',()=>{
  assert.match(js,/querySelectorAll\('\.knowledge-node\[data-knowledge-node\]'\)/);
  assert.match(js,/querySelectorAll\('\.knowledge-edge\[data-source\]\[data-target\]'\)/);
  assert.ok(!/fetch\(|XMLHttpRequest|indexedDB/.test(js),'it reads the drawing, it does not load or store workspace data');
});
test('the reading is closed until asked for, and escapes every name it prints',()=>{
  assert.match(js,/localStorage\.getItem\(KEY\)==='1'/);
  assert.match(js,/out\.innerHTML=esc\(n\.name\)/);
  assert.match(js,/aria-expanded=/);
});
test('the reading follows the chosen palette and steps aside on a narrow window',()=>{
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(css),'no colour of its own');
  assert.match(css,/var\(--ax-accent\)/);
  assert.match(css,/@media \(max-width:1240px\)\{\.graph-reading\{display:none\}\}/);
});
test('the two house palettes match the website Night and Mineral surfaces's: obsidian and warm off-white with steel blue',()=>{
  assert.match(appearance,/porcelain:\{name:'Mineral',note:'Warm off-white and steel blue'/);
  assert.match(appearance,/graphite:\{name:'Night',note:'Near-black and steel blue'/);
  assert.match(appearance,/bg:"#f4f2ec"[^}]*ink:"#14171b"[^}]*accent:"#3d6a94"/);
  assert.match(appearance,/bg:"#101216"[^}]*ink:"#f1f2f4"[^}]*accent:"#9fb4c9"/);
});
test('the survey sheet draws the graph in every palette and takes every colour from the palette',async()=>{
  const sheet=await readFile('public/graph-instrument.css','utf8');
  assert.match(html,/href="graph-instrument\.css"/);
  assert.ok(!/data-theme=/.test(sheet),'no palette is left out');
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(sheet),'no colour of its own');
  assert.match(sheet,/--sheet-warn:var\(--node-agent/);
  assert.ok(!/drop-shadow|blur\(/.test(sheet),'no glow');
});
test('a chosen record is shown by its ring, its links and the rest stepping back',async()=>{
  const sheet=await readFile('public/graph-instrument.css','utf8');
  assert.match(sheet,/has-node-highlight \.knowledge-node:not\(\.graph-neighbor\):not\(\.selected\)\{opacity:\.3/);
  assert.match(sheet,/\.knowledge-edge\.related\{stroke:var\(--ax-accent\)/);
  const bench=await readFile('public/workbench.css','utf8');
  assert.ok(!/map-node-pulse|map-edge-breathe/.test(bench),'no endless pulse on selection');
});
test('the house system is loaded last and keeps glass unsaturated, labels in sentence case',async()=>{
  const sys=await readFile('public/system.css','utf8');
  assert.ok(html.trim().endsWith('href="system.css"></head><body>')||html.lastIndexOf('system.css')>html.lastIndexOf('graph-instrument.css'));
  assert.ok(!/saturate\(/.test(sys));
  assert.match(sys,/text-transform:none/);
  const k=await readFile('public/knowledge.js','utf8'),sg=await readFile('public/signals.js','utf8');
  assert.match(k,/<span>Explorer<\/span>/);assert.match(sg,/'Example workspace'/);
});
test('graph labels: a caption is placed as one block, sized per label, and checked against what was drawn',async()=>{
  const k=await readFile('public/knowledge.js','utf8');
  assert.match(k,/const nameOf=group=>group\.querySelector\('\.node-caption \.node-label'\)\|\|group\.querySelector\('text'\)/);
  assert.match(k,/if\(cap\)cap\.setAttribute\('transform','translate\('\+at\.x\/unit/);
  assert.match(k,/const unit=unitOf\(cap\|\|text\)/,'the scale is read from the label itself');
  assert.match(k,/a label that still lands on one already shown tries its other places/);
  assert.match(k,/svgEl\.dataset\.labelLines=full\?'2':'1'/);
  const bench=await readFile('public/workbench.css','utf8');
  assert.match(bench,/\.knowledge-svg\[data-label-lines="1"\] \.node-state-label\{display:none\}/);
});
test('kind names on the graph are written in sentence case',async()=>{
  const sg=await readFile('public/signals.js','utf8');
  assert.match(sg,/kindLabel=\{file:'Source',agent:'Agent',task:'Task',model:'Model'\}/);
  assert.ok(!/'SOURCE'|'AGENT'/.test(sg));
});
