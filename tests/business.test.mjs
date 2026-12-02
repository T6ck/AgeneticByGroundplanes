import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modelSetup,paidAccess,seatCount,claimAudit,auditHtml,PERSONAL_FEATURES} from '../public/business-rules.mjs';
test('personal features remain ungated and checkout success is not entitlement',()=>{
 assert.ok(PERSONAL_FEATURES.includes('claim_review'));assert.ok(PERSONAL_FEATURES.includes('workflow_export'));
 assert.equal(paidAccess({status:'unpaid',seats:2,period_end:'2099-01-01'}),false);
 assert.equal(paidAccess({status:'active',seats:2,period_end:'2099-01-01',risk_hold:true}),false);
 for(const n of [0,-1,501,1.2,'2'])assert.throws(()=>seatCount(n));
});
test('shared model pins exact weights without secrets or local paths',()=>{
 const v={name:'Research',repo:'org/model',revision:'a'.repeat(40),filename:'model.gguf',context:2048,threads:4,gpuLayers:0};
 assert.equal(modelSetup(v),v);
 for(const changes of [{revision:'main'},{apiKey:'secret'},{filename:'../model.gguf'},{context:999999}])assert.throws(()=>modelSetup({...v,...changes}));
});
test('audit checks current quotes without claiming scientific validation',async()=>{
 const files=[{id:'source',name:'Paper',text:'Observed result.'},{id:'claim',name:'A claim',research:{state:'supported',quotes:[{id:'source',excerpt:'Observed result.'}]}}];
 const report=await claimAudit(files,{team:'<script>alert(1)</script>',workspace:'Study',reviewer:'Reviewer'});
 assert.equal(report.rows[0].check,'exact_quote_present');assert.equal(report.rows[0].evidence[0].source_sha256.length,64);
 assert.ok(!auditHtml(report).includes('<script>'));
 files[0].text='Changed';assert.equal((await claimAudit(files,{})).rows[0].check,'quote_missing_or_changed');
});

test('current workspace audit withholds unavailable evidence and distinguishes stale reviews',async()=>{
 const claim={id:'claim',name:'Finding',research:{state:'supported',quotes:[{id:'outside',excerpt:'saved passage'}]}};
 const result=await claimAudit([claim],{current:new Set()});
 assert.equal(result.rows[0].review_currency,'needs_recheck');
 assert.equal(result.rows[0].check,'quote_missing_or_changed');
 assert.equal(result.rows[0].evidence[0].source_sha256,null);
 assert.ok(!JSON.stringify(result).includes('saved passage'));
 const source={id:'outside',name:'Now visible',text:'saved passage with new surrounding text'};
 const updated=await claimAudit([source,claim],{current:new Set()});
 assert.equal(updated.rows[0].check,'exact_quote_present');
 assert.equal(updated.rows[0].review_currency,'needs_recheck');
});

// The seat prices on screen: the first seat, then each seat after it.
{
 const {seatTotal,dollars,PRICES,LEGACY_PRICES}=await import('../public/business-rules.mjs');
 assert.equal(dollars(seatTotal('month',1)),'$24.99');
 assert.equal(dollars(seatTotal('month',3)),'$46.99');
 assert.equal(dollars(seatTotal('year',1)),'$249.90');
 assert.equal(dollars(seatTotal('year',4)),'$579.90');
 assert.equal(seatTotal('month',0),null);
 assert.equal(seatTotal('week',2),null);
 assert.ok(!LEGACY_PRICES.includes(PRICES.month)&&!LEGACY_PRICES.includes(PRICES.year));
}
