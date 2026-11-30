import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';

// Load public/history.js with a small stand-in for the workspace it runs in.
function load(){
  const state={nodes:[],links:[],saves:0};
  const ctx={
    data:{spaces:[{id:'s1',name:'Fieldwork'}]},
    activeSpace(){return ctx.data.spaces[0]},
    spaceNodes:()=>state.nodes,
    studioLinks:()=>state.links,
    save:async()=>{state.saves++},
    document:{addEventListener(){},documentElement:{},visibilityState:'visible'},
    MutationObserver:class{observe(){}},
    setTimeout:()=>0,requestAnimationFrame:()=>0,
    Date,Object,Set,Array,String,JSON,Math
  };
  runInNewContext(readFileSync('public/history.js','utf8'),ctx);
  return {ctx,state};
}

test('a checkpoint keeps names and links, never note text, and lives outside the workspace',async()=>{
  const {ctx,state}=load();
  state.nodes=[{id:'a',name:'Interview · Mira.md',kind:'file',content:'private words'},{id:'b',name:'Brief',kind:'file'}];
  state.links=[{from:'b',to:'a'},{from:'a',to:'b'},{from:'a',to:'a'},{from:'a',to:'gone'}];
  const pic=await ctx.takeCheckpoint('Before the interviews');
  assert.deepEqual(JSON.parse(JSON.stringify(pic.records)),{a:['Interview · Mira','file'],b:['Brief','file']});
  assert.deepEqual([...pic.links],['a>b']);                       // one entry per pair, no self links, no dangling ends
  assert.ok(!JSON.stringify(pic).includes('private words'));
  assert.equal(ctx.data.spaces[0].history,undefined);       // not on the workspace, so exports never carry it
  assert.equal(ctx.data.history.s1.length,1);
});

test('compare lists new, removed and renamed records and new and removed links',async()=>{
  const {ctx,state}=load();
  state.nodes=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}];
  state.links=[{from:'a',to:'b'},{from:'b',to:'c'}];
  const old=await ctx.takeCheckpoint('');
  state.nodes=[{id:'a',name:'A renamed'},{id:'b',name:'B'},{id:'d',name:'D'}];
  state.links=[{from:'a',to:'b'},{from:'d',to:'a'}];
  const c=ctx.compareWith(old);
  assert.deepEqual([...c.added],['d']);
  assert.deepEqual([...c.removed],['c']);
  assert.deepEqual([...c.renamed],['a']);
  assert.deepEqual([...c.linked],['a>d']);
  assert.deepEqual([...c.unlinked],['b>c']);
});

test('an unchanged workspace does not pile up checkpoints, and naming one keeps it',async()=>{
  const {ctx,state}=load();
  state.nodes=[{id:'a',name:'A'}];
  await ctx.takeCheckpoint('',true);
  await ctx.takeCheckpoint('',true);
  assert.equal(ctx.historyFor().length,1);
  await ctx.takeCheckpoint('Named',false);
  assert.equal(ctx.historyFor().length,1);
  assert.equal(ctx.historyFor()[0].label,'Named');
  assert.equal(ctx.historyFor()[0].auto,false);
});

test('over the limit, daily checkpoints go before named ones',async()=>{
  const {ctx,state}=load();
  for(let i=0;i<30;i++){
    state.nodes=[{id:'n'+i,name:'N'+i}];
    await ctx.takeCheckpoint(i<3?'kept '+i:'',i>=3);
  }
  const list=ctx.historyFor();
  assert.equal(list.length,24);
  for(const n of [0,1,2])assert.ok(list.some(p=>p.label==='kept '+n));
  assert.ok(list.at(-1).records.n29);                        // the newest is always there
});

test('the daily checkpoint is taken once a day, not on every open',async()=>{
  const {ctx,state}=load();
  state.nodes=[{id:'a',name:'A'}];
  await ctx.autoCheckpoint();
  state.nodes=[{id:'a',name:'A'},{id:'b',name:'B'}];
  await ctx.autoCheckpoint();
  assert.equal(ctx.historyFor().length,1);
  ctx.historyFor()[0].at-=25*3600e3;
  await ctx.autoCheckpoint();
  assert.equal(ctx.historyFor().length,2);
});
