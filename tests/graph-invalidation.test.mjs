import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/v7-space.js',import.meta.url),'utf8');
const code=source.match(/^function graphSignature\(.*$/m)?.[0];assert.ok(code,'production signature is present');
const signature=new Function('const DAY=864e5;'+code+';return graphSignature;')();
const nodes=[{id:'a',name:'A',kind:'file'},{id:'b',name:'B',kind:'file'},{id:'c',name:'C',kind:'file'}],links=[{from:'a',to:'b',kind:'ref'}],time={t0:0,tn:new Map(nodes.map(n=>[n.id,0])),tl:[0],days:1,checkpoints:1,hasOwn:true};
const s=(ns=nodes,ls=links,t=time,space='x')=>signature(space,'spatial',false,ns,ls,t);
test('same data is stable, names and relationship rewiring invalidate',()=>{assert.equal(s(),s());assert.notEqual(s(),s([{...nodes[0],name:'New'},...nodes.slice(1)]));assert.notEqual(s(),s(nodes,[{...links[0],to:'c'}]));assert.notEqual(s(),s([{...nodes[0],role:'claim'},...nodes.slice(1)]));assert.notEqual(s(),s(nodes,links,{...time,days:2}));assert.notEqual(s(),s(nodes,links,time,'y'))});
