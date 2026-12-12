import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const code=fs.readFileSync(new URL('../public/onboarding.js',import.meta.url),'utf8');
function harness(state={},desktop=true){let dialogs=0;const preferences={onboarding:state};const context=vm.createContext({window:desktop?{ageneticDesktop:{}}:{},document:{addEventListener(){},createElement(){dialogs++;return {setAttribute(){},addEventListener(){},showModal(){},querySelector(){return {focus(){}}}}},body:{append(){}}},appearance:()=>preferences,esc:s=>String(s),console});vm.runInContext(code,context);return {context,dialogs:()=>dialogs}}
test('fresh desktop install opens setup before entering workspace',async()=>{const h=harness();await vm.runInContext('bootOnboarding()',h.context);assert.equal(h.dialogs(),1);assert.equal(vm.runInContext('setupStep',h.context),0)});
test('completed setup is not repeated on launch',async()=>{const h=harness({completed:true,version:2});await vm.runInContext('bootOnboarding()',h.context);assert.equal(h.dialogs(),0)});
test('unfinished setup resumes at saved step and cannot escape through invalid indexes',async()=>{const h=harness({step:4,version:2});await vm.runInContext('bootOnboarding()',h.context);assert.equal(vm.runInContext('setupStep',h.context),4);const k=harness({step:99});await vm.runInContext('bootOnboarding()',k.context);assert.equal(vm.runInContext('setupStep',k.context),6)});
test('website does not force desktop onboarding, but the guide can be reopened',async()=>{const h=harness({},false);await vm.runInContext('bootOnboarding()',h.context);assert.equal(h.dialogs(),0);await vm.runInContext('bootOnboarding(true)',h.context);assert.equal(h.dialogs(),1)});
test('a setup finished before the use question is asked only that question',async()=>{const h=harness({completed:true,step:5});await vm.runInContext('bootOnboarding()',h.context);assert.equal(h.dialogs(),1);assert.equal(vm.runInContext('setupStep',h.context),1);assert.equal(vm.runInContext('setupOnlyUse',h.context),true)});
test('a setup finished on this version, or with a use declared, is not reopened',async()=>{const a=harness({completed:true,version:2});await vm.runInContext('bootOnboarding()',a.context);assert.equal(a.dialogs(),0);const b=harness({completed:true,use:'personal'});await vm.runInContext('bootOnboarding()',b.context);assert.equal(b.dialogs(),0)});
test('a setup in progress on version 1 keeps its place',async()=>{const h=harness({step:3});await vm.runInContext('bootOnboarding()',h.context);assert.equal(vm.runInContext('setupStep',h.context),4)});
test('commercial use is declared and acknowledged, never inferred',()=>{assert.match(code,/licenceAcknowledgedAt=Date\.now\(\)/);assert.match(code,/setup-licence/);assert.doesNotMatch(code,/split\(['"]@|\.email\b|domain/i)});
test('hardware is read on the device and not sent',()=>{assert.match(code,/not sent anywhere/);assert.doesNotMatch(code.slice(code.indexOf('function setupHardware'),code.indexOf('function setupUseCopy')),/fetch|XMLHttpRequest|sendBeacon/)});
test('memory comes from the desktop app exactly; a browser figure is called a lower bound',()=>{assert.match(code,/getHardware/);assert.match(code,/a browser reports 8 GB at most/);assert.match(code,/Graphics memory cannot be read here/)});
test('returning users see a standalone use question with one tab stop for the choices', async () => {
  const h = harness({completed:true,step:5});
  await vm.runInContext('bootOnboarding()', h.context);
  const html = vm.runInContext('setupDialog.innerHTML', h.context);
  assert.doesNotMatch(html, /setup-side|data-setup-back|2 of 7/i);
  assert.equal(html.match(/role="radio"/g)?.length, 3);
  assert.equal(html.match(/tabindex="0"/g)?.length, 1);
});
