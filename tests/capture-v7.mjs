// Map, Volume and History in the V7 renderer: checked, then captured for
// groundplanes.com and the README. A fresh browser profile opens the built-in
// demo, which starts in the Research vault example workspace. No model is
// configured and none is run.
//
//   node tests/capture-v7.mjs <output folder>
// DPR sets pixel density (default 2). THEME sets the appearance (default graphite).
// Chrome is started with SwiftShader so WebGL works without a graphics card.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname,resolve,sep} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve('public');
const output=resolve(process.argv[2]||'site-captures');
const html=JSON.parse((await readFile('app/workspace-html.ts','utf8')).replace(/^export default\s*/,'').trim().replace(/;$/,''));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.webp':'image/webp'};
await mkdir(output,{recursive:true});
const W=1440,H=900,THEME=process.env.THEME||'graphite';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let failures=0;const check=async(name,fn)=>{try{await fn();console.log('PASS',name)}catch(e){failures++;console.log('FAIL',name,'—',e.message)}};
try{
  const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:Number(process.env.DPR||2),reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://127.0.0.1')return route.abort();
    if(url.pathname==='/api/session')return route.fulfill({json:{scope:'guest',signedIn:false}});
    if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    const file=resolve(root,'.'+decodeURIComponent(url.pathname));
    if(!file.startsWith(root+sep))return route.abort();
    try{return await route.fulfill({contentType:types[extname(file)]||'application/octet-stream',body:await readFile(file)});}catch{return route.fulfill({status:404,body:''});}
  });
  const settle=async(ms=900)=>{await page.mouse.move(W-2,H-2);await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await page.waitForTimeout(ms)};
  const grab=async n=>{await settle();await page.screenshot({path:`${output}/${n}.png`});console.log('captured',n)};
  await page.addInitScript(()=>{try{localStorage.setItem('agenetic.start','files')}catch{}});
  await page.goto('http://127.0.0.1/');
  await page.locator('.reading-page h1').first().waitFor();
  await page.evaluate(async t=>{deviceAppearance={...appearance(),theme:t};applyAppearance();render()},THEME);

  await check('the example workspace opens with no model',async()=>{
    assert.equal(await page.evaluate(()=>activeSpace().name),'Research vault');
    assert.equal(await page.evaluate(()=>data.models.length),0);
  });
  // Reading: an interview beside the source it cites
  await page.locator('.reading-list button').filter({hasText:/^Interview · Mira$/}).click();
  await page.locator('#reading-beside').selectOption({label:'Offline-first sync patterns'});
  await grab('source-comparison');

  await page.locator('.view-switch button').filter({hasText:'Graph'}).first().click();
  await page.waitForFunction(()=>window.agenticGraph?.instance);
  await check('Map is drawn by the V7 renderer',async()=>assert.equal(await page.evaluate(()=>agenticGraph.renderer()),'webgl'));
  await check('areas come from the records',async()=>{
    const areas=await page.evaluate(()=>agenticGraph.model.G.AREAS.map(a=>a.name));
    for(const a of ['Literature','Field visits','Interviews','Source traceability'])assert.ok(areas.includes(a),a);
  });
  await check('Map, Volume, History, Flow, Freeform and Matrix are offered',async()=>{
    const names=(await page.locator('.map-view-switch button').allTextContents()).map(s=>s.trim());
    assert.deepEqual(names.filter(n=>['Map','Volume','History','Flow','Freeform','Matrix'].includes(n)),['Map','Volume','History','Flow','Freeform','Matrix']);
  });
  await check('the SVG drawing is hidden, not removed',async()=>assert.equal(await page.locator('.network-stage.v7s-on .knowledge-svg').count(),1));
  // select a claim from the record list: the renderer highlights it and the inspector explains it
  const claim=await page.evaluate(()=>data.files.find(f=>f.role==='claim'&&/Mira needs/.test(f.name))?.id);
  await page.evaluate(id=>openNetworkNode(id),claim);
  await page.waitForFunction(id=>agenticGraph.instance.sel===agenticGraph.model.G.N.findIndex(n=>n.id===id),claim);
  await check('the selected record is the inspector’s record',async()=>assert.match(await page.locator('#space-inspector').innerText(),/Mira needs to see which document supports a decision/));
  await grab('map');
  await page.locator('.map-view-switch [data-key=spatial]').click();
  await page.waitForFunction(()=>agenticGraph.model&&document.querySelector('[data-v7s-cam]'));
  await page.evaluate(()=>agenticGraph.instance.camera({yaw:.5,pitch:-.25,dist:2.4,spin:false,jump:true}));
  await grab('volume');
  await page.locator('[data-v7s-history]').click();
  await page.waitForSelector('[data-v7s-day]');
  await check('History replays: an earlier day shows fewer records',async()=>{
    const last=await page.evaluate(()=>+document.querySelector('[data-v7s-day]').max);
    await page.locator('[data-v7s-day]').fill(String(Math.round(last*.5)));
    const seen=await page.evaluate(()=>{const d=+document.querySelector('[data-v7s-day]').value;return agenticGraph.model.G.N.filter(n=>n.t<=d).length});
    assert.ok(seen>0&&seen<await page.evaluate(()=>agenticGraph.model.G.N.length));
    assert.match(await page.locator('.v7s-week').innerText(),/first seen that week/);
  });
  await check('History places a record on its earliest saved version',async()=>{
    const r=await page.evaluate(()=>{const f=data.files.find(x=>x.role==='claim');window.__hv={id:f.id,was:f.created};delete f.created;
      const early=agenticGraph.model.time.t0-40*86400000;data.noteHistory={...(data.noteHistory||{}),[f.id]:[{time:new Date(early).toISOString(),text:'x'}]};
      agenticGraph.use('webgl');return {early}});
    await page.waitForFunction(id=>agenticGraph.model&&agenticGraph.model.time.tn.get(id)!==window.__hv.was,(await page.evaluate(()=>window.__hv.id)),{timeout:8000}).catch(()=>{});
    const placed=await page.evaluate(()=>agenticGraph.model.time.tn.get(window.__hv.id));
    await page.evaluate(()=>{const f=data.files.find(x=>x.id===window.__hv.id);f.created=window.__hv.was;delete data.noteHistory[f.id];agenticGraph.use('webgl')});
    await page.waitForFunction(()=>agenticGraph.model&&agenticGraph.model.time.tn.get(window.__hv.id)===window.__hv.was,null,{timeout:8000});
    await page.locator('[data-v7s-history]').click().catch(()=>{});await page.waitForSelector('[data-v7s-day]');
    assert.equal(placed,r.early);
  });
  await page.locator('[data-v7s-day]').fill(String(await page.evaluate(()=>+document.querySelector('[data-v7s-day]').max)-28));
  await grab('history');
  await check('Classic view switches to the SVG drawing and back',async()=>{
    await page.locator('.map-view-switch [data-key=map]').click();
    await page.locator('[data-v7s-classic]').click();
    await page.waitForFunction(()=>agenticGraph.renderer()==='svg'&&!document.querySelector('.network-stage.v7s-on'));
    await page.evaluate(()=>agenticGraph.use('webgl'));
    await page.waitForFunction(()=>agenticGraph.renderer()==='webgl'&&document.querySelector('.network-stage.v7s-on'));
  });
  await check('no page errors',async()=>assert.deepEqual(errors,[],errors.join(' | ')));
}finally{await browser.close()}
if(failures){console.log(failures+' failed');process.exit(1)}
console.log('all passed');
