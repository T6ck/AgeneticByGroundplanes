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
test('the two house palettes share the Field Instrument colours',()=>{
  assert.match(appearance,/porcelain:\{name:'Groundplane',note:'Warm mineral and signal teal'/);
  assert.match(appearance,/graphite:\{name:'Graphite',note:'Graphite and signal teal'/);
  assert.match(appearance,/bg:"#f3f2ed"[^}]*ink:"#172126"/);
  assert.match(appearance,/bg:"#172126"[^}]*ink:"#f3f2ed"/);
});
test('the survey sheet styles the two house palettes only and takes every colour from the palette',async()=>{
  const sheet=await readFile('public/graph-instrument.css','utf8');
  assert.match(html,/href="graph-instrument\.css"/);
  for(const rule of sheet.split('}').map(r=>r.trim()).filter(r=>r&&!r.startsWith('/*')&&r.includes('{')))
    assert.match(rule.replace(/\/\*[\s\S]*?\*\//g,'').trim(),/^html(:is\(\[data-theme=porcelain\],\[data-theme=graphite\]\)|\[data-theme=(porcelain|graphite)\])/,'scoped: '+rule.slice(0,60));
  assert.ok(!/filter:\s*(blur|drop-shadow)/.test(sheet),'no glow');
  assert.ok(!/gradient\((?!var\(--sheet\))/.test(sheet.replace(/linear-gradient\((90deg,)?var\(--sheet\)/g,'')),'no coloured haze');
});
