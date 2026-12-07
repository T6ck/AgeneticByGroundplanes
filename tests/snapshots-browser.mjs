// Automatic snapshots in a real Chromium page, with a fake desktop bridge that
// stores snapshots in memory exactly as desktop/snapshots.cjs would accept them.
// Run: CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node tests/snapshots-browser.mjs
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
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
 try{localStorage.setItem('agenetic.start','files')}catch{}
 const store=window.__snaps=window.__snaps||[];
 const name=r=>'auto-2026120'+(store.length+1)+'T000000Z-'+r+'.json';
 const snapshots=Object.freeze({
  list:async()=>store.map(x=>({name:x.name,at:x.name.slice(5,21),reason:x.reason,bytes:x.text.length})).reverse(),
  due:async()=>store.length===0,
  write:async(text,reason)=>{const v=JSON.parse(text);if(v.format!=='agenetic-vault/1'||!Array.isArray(v.state))throw Error('not a workspace');store.push({name:name(reason),reason,text});sessionStorage.setItem('snaps',JSON.stringify(store));return {name:store.at(-1).name}},
  read:async n=>JSON.parse(store.find(x=>x.name===n).text)});
 // everything else the desktop bridge offers answers as an idle desktop would
 window.ageneticDesktop=new Proxy({snapshots},{get:(t,k)=>k in t?t[k]:(k==='then'?undefined:async()=>null)});
 const kept=sessionStorage.getItem('snaps');if(kept&&!store.length)store.push(...JSON.parse(kept));
});
let pass=0;const check=async(n,fn)=>{await fn();pass++;console.log('PASS '+n)};
try{
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('.reading-page h1').first().waitFor();
 await check('a snapshot is taken of the whole workspace when one is due',async()=>{
  await page.evaluate(()=>autoSnapshot('daily'));
  const s=await page.evaluate(()=>window.__snaps.map(x=>({reason:x.reason,keys:JSON.parse(x.text).state.length})));
  assert.equal(s.length,1);assert.equal(s[0].reason,'daily');assert.ok(s[0].keys>0);
  assert.equal(await page.evaluate(()=>autoSnapshot('daily')),null,'not due again the same day');
 });
 await check('Backup & restore lists the snapshot and restoring brings back the earlier workspace',async()=>{
  const marker=await page.evaluate(async()=>{const k='zz-snapshot-marker';const before=JSON.stringify((await snapshotVault()).state.length);data.files.push({id:k,name:'Written after the snapshot',body:'x',space:activeSpace().id});await save();return before});
  assert.ok(await page.evaluate(()=>data.files.some(f=>f.id==='zz-snapshot-marker')));
  await page.evaluate(()=>recoveryDialog());
  await page.locator('#vault-snapshots [data-snapshot-restore]').first().waitFor();
  assert.match(await page.locator('#vault-snapshots').innerText(),/daily/);
  page.once('dialog',d=>d.accept());
  await Promise.all([page.waitForEvent('load'),page.locator('#vault-snapshots [data-snapshot-restore]').first().click()]);
  await page.locator('.reading-page h1').first().waitFor();
  assert.equal(await page.evaluate(()=>data.files.some(f=>f.id==='zz-snapshot-marker')),false,'the later change is gone');
  assert.ok(marker);
  const reasons=await page.evaluate(()=>window.__snaps.map(x=>x.reason));
  assert.deepEqual(reasons,['daily','restore'],'the workspace being replaced was kept first');
 });
 assert.deepEqual(errors,[]);
 console.log(`\n${pass} passed, 0 failed`);
}catch(e){console.log('FAIL',e.message);process.exitCode=1}
finally{await browser.close();server.close()}
