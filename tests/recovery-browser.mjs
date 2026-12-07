// A damaged workspace in a real Chromium page, with the real IndexedDB:
//  - a registry naming a profile that is gone opens the next profile that is there;
//  - a workspace that cannot be opened at all shows the recovery screen, not a dead end;
//  - "Start a fresh workspace" keeps the damaged records aside under damaged/<time>/;
//  - an automatic snapshot can be restored from the recovery screen.
// Run: CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node tests/recovery-browser.mjs
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const html=JSON.parse((await readFile('app/workspace-html.ts','utf8')).replace(/^export default\s*/,'').trim().replace(/;$/,''));
const root=resolve('public');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;
 if(p==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"scope":"guest","signedIn":false}');return}
 if(p==='/'){res.setHeader('Content-Type','text/html');res.end(html);return}
 const f=resolve(root,'.'+decodeURIComponent(p));if(!f.startsWith(root+'/')){res.writeHead(403).end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[extname(f)]||'application/octet-stream');res.end(await readFile(f))}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const outside=[];page.on('request',r=>{const u=new URL(r.url());if(u.hostname!=='127.0.0.1'&&u.protocol.startsWith('http'))outside.push(u.origin+u.pathname)});
await page.addInitScript(()=>{
 try{localStorage.setItem('agenetic.start','files')}catch{}
 const store=window.__snaps=JSON.parse(sessionStorage.getItem('snaps')||'[]');
 const snapshots=Object.freeze({
  list:async()=>store.map(x=>({name:x.name,at:'20261207T000000Z',reason:x.reason,bytes:x.text.length})),
  due:async()=>false,
  write:async(text,reason)=>{store.push({name:'auto-20261207T00000'+store.length+'Z-'+reason+'.json',reason,text});sessionStorage.setItem('snaps',JSON.stringify(store));return {name:store.at(-1).name}},
  read:async n=>JSON.parse(store.find(x=>x.name===n).text)});
 window.ageneticDesktop=new Proxy({snapshots},{get:(t,k)=>k in t?t[k]:(k==='then'?undefined:async()=>null)});
});
// Writes straight to the workspace database, as a crash or a disk error could leave it.
const damage=what=>page.evaluate(what=>new Promise((res,rej)=>{const o=indexedDB.open('neuron-ops',1);o.onsuccess=()=>{const t=o.result.transaction('state','readwrite'),s=t.objectStore('state');
 if(what==='drop-active'){const g=s.get('profiles');g.onsuccess=()=>s.delete('profile:'+g.result.active)}
 else{const g=s.getAllKeys();g.onsuccess=()=>{for(const k of g.result)if(String(k).startsWith('profile:'))s.put('garbage',k)}}
 t.oncomplete=()=>{o.result.close();res()};t.onerror=()=>rej(t.error)}}),what);
const keys=()=>page.evaluate(()=>new Promise(res=>{const o=indexedDB.open('neuron-ops',1);o.onsuccess=()=>{const r=o.result.transaction('state').objectStore('state').getAllKeys();r.onsuccess=()=>{o.result.close();res(r.result.map(String))}}}));
const ready=()=>page.waitForFunction(()=>{try{return !!data&&Array.isArray(data.files)&&!document.querySelector('#boot-recovery-title')&&document.querySelector('#content')?.children.length>0}catch{return false}},null,{timeout:30000});
let pass=0;const check=async(n,fn)=>{await fn();pass++;console.log('PASS '+n)};
try{
 await page.goto(url);await ready();
 await check('opening the workspace, its notes and its graph sends nothing off this machine',async()=>{
  await page.evaluate(async()=>{page='Graph';activeSpace().viewMode='graph';render();await new Promise(r=>setTimeout(r,500));page='Vault';render();await new Promise(r=>setTimeout(r,500))});
  assert.deepEqual(outside,[],'requests to: '+outside.join(', '));
 });
 // a second profile, and a snapshot of the healthy workspace
 const second=await page.evaluate(async()=>{const id=crypto.randomUUID();const rec={...structuredClone(data),profile:{id,name:'Second',demo:false},files:[{id:'kept-note',name:'Kept note',text:'still here'}]};await profileStore(rec);profileRegistry.items.push({...rec.profile});await save();await autoSnapshot('daily').catch(()=>{});await window.ageneticDesktop.snapshots.write(JSON.stringify(await snapshotVault()),'daily');return id});
 await check('a registry naming a profile that is gone opens the next one that is there',async()=>{
  await damage('drop-active');
  await page.reload();await ready();
  assert.equal(await page.evaluate(()=>data.files.some(f=>f.id==='kept-note')),true);
 });
 await check('a workspace that cannot be opened shows the recovery screen, not a dead end',async()=>{
  await damage('garbage');
  await page.reload();
  await page.locator('#boot-recovery-title').waitFor();
  assert.match(await page.locator('.boot-recovery').innerText(),/Nothing has been deleted/);
  assert.equal(await page.locator('[data-boot-snapshot]').count()>0,true,'the snapshot is offered');
 });
 await check('starting fresh keeps every damaged record aside',async()=>{
  const before=(await keys()).filter(k=>k.startsWith('profile:'));
  await Promise.all([page.waitForEvent('load'),page.locator('[data-boot-fresh]').click()]);
  await ready();
  const after=await keys();
  for(const k of before)assert.ok(after.some(x=>x.startsWith('damaged/')&&x.endsWith('/'+k)),'kept: '+k);
 });
 await check('an automatic snapshot restores the workspace from the recovery screen',async()=>{
  await damage('garbage');
  await page.reload();await page.locator('#boot-recovery-title').waitFor();
  await Promise.all([page.waitForEvent('load'),page.locator('[data-boot-snapshot]').first().click()]);
  await ready();
  assert.equal(await page.evaluate(()=>!!data&&Array.isArray(data.files)),true);
  assert.equal(await page.evaluate(()=>profileRegistry.items.length>=2),true,'both profiles are back');
 });
 await check('a full disk refuses the change with a sentence and keeps what was saved before',async()=>{
  // Chromium's quota override is not honoured by this build, so the error a full disk raises is
  // raised by the store itself, as IndexedDB does when a write does not fit.
  await page.evaluate(async()=>{data.files.push({id:'before-full',name:'Saved before',text:'x'});await save()});
  const msg=await page.evaluate(async()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,k){if(JSON.stringify(v??'').length>1e6)throw new DOMException('The quota has been exceeded.','QuotaExceededError');return put.call(this,v,k)};
   data.files.push({id:'too-big',name:'Too big',text:'y'.repeat(4e6)});try{await save();return 'saved'}catch(e){return e.message}finally{IDBObjectStore.prototype.put=put}});
  assert.match(msg,/out of storage space/,'got: '+msg);
  await page.reload();await ready();
  const ids=await page.evaluate(()=>data.files.map(f=>f.id));
  assert.ok(ids.includes('before-full'),'what was saved before is there');
  assert.ok(!ids.includes('too-big'),'the change that did not fit was not half-saved');
 });
 assert.deepEqual(errors,[]);
 console.log(`\n${pass} passed, 0 failed`);
}catch(e){console.log('FAIL after',pass,'checks:',e.message.split('\n')[0],errors);console.log((await page.locator('body').innerText().catch(()=>'')).slice(0,400));process.exitCode=1}
finally{await browser.close();server.close()}
