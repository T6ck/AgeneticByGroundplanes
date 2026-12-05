import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const source=readFileSync('public/graph-matrix.js','utf8');
const context={document:{addEventListener(){},documentElement:{dataset:{}}},esc:s=>String(s),studio:{selected:new Set()},network:{focus:null}};
const plain=v=>JSON.parse(JSON.stringify(v));
const api=runInNewContext(source+'\n({matrixOrder,matrixGeometry,matrixSvg,linkMatrixMarkup})',context);
const nodes=[
  {id:'a',name:'Alpha.md',kind:'file'},{id:'b',name:'Beta',kind:'file'},{id:'c',name:'Gamma',kind:'file'},
  {id:'g',name:'Agent',kind:'agent'},{id:'t',name:'Task',kind:'task'},{id:'lonely',name:'Lonely',kind:'file'}
];
const links=[
  {from:'a',to:'b',kind:'wikilink'},{from:'a',to:'b',kind:'reference'},{from:'b',to:'a',kind:'wikilink'},
  {from:'a',to:'c',kind:'wikilink'},{from:'a',to:'c',kind:'wikilink'},{from:'a',to:'g',kind:'context'},
  {from:'g',to:'t',kind:'assignment'},{from:'a',to:'a',kind:'wikilink'},{from:'a',to:'missing',kind:'reference'}
];
test('every saved link is one mark: duplicates, self links and links to hidden records are left out',()=>{
  const m=api.matrixOrder(nodes,links);
  assert.equal(m.total,6);
  assert.deepEqual(plain({...m.counts}),{wikilink:3,reference:1,context:1,assignment:1});
  assert.deepEqual(plain([...m.cells.get('a\u0000b')]),['reference','wikilink']);
  assert.equal(m.out.get('a'),4);assert.equal(m.into.get('a'),1);
  assert.equal(m.isolated,1);
});
test('rows are grouped by record type, busiest first, and the column order matches the row order',()=>{
  const m=api.matrixOrder(nodes,links);
  assert.deepEqual(plain(m.order.map(n=>n.id)),['a','b','c','lonely','g','t']);
  assert.deepEqual(plain(m.groups.map(g=>[g.kind,g.start,g.end])),[['file',0,3],['agent',4,4],['task',5,5]]);
  for(const [i,n] of m.order.entries())assert.equal(m.index.get(n.id),i);
});
test('cells shrink to fit, names drop out on a narrow screen and never below a readable cell',()=>{
  const wide=api.matrixGeometry(27,1180,460,22),narrow=api.matrixGeometry(27,366,420,22);
  assert.ok(wide.names&&wide.cell>=11&&wide.cell<=22);
  assert.ok(!narrow.names&&narrow.cell>=10);
  assert.ok(wide.width<=1180);
});
test('the drawing has one cell per kind of link and takes every colour from the palette',()=>{
  const m=api.matrixOrder(nodes,links),svg=api.matrixSvg(m,900,500);
  assert.equal((svg.match(/class="matrix-cell /g)||[]).length,6);
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(svg.replace(/url\(#matrix-grid\)|id="matrix-grid"/g,'')),'no colour of its own');
  const css=readFileSync('public/graph-matrix.css','utf8');
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(css.replace(/#_/g,'')),'no colour of its own');
  assert.match(api.linkMatrixMarkup(nodes,links),/<b>6<\/b> saved links between <b>6<\/b> records/);
});
