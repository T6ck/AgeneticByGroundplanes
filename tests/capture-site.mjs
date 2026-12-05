// Captures for groundplanes.com: each view in the light house palette and
// in Graphite, written as <name>.webp and <name>-dark.webp.
// Run from the repository root: node tests/capture-site.mjs <output folder>
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname,resolve,sep} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve('public');
const output=resolve(process.argv[2]||'site-captures');
const html=JSON.parse((await readFile('app/workspace-html.ts','utf8')).replace(/^export default\s*/,'').trim().replace(/;$/,''));
const contentTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.webp':'image/webp'};
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1,reducedMotion:'reduce',colorScheme:'light'});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://127.0.0.1')return route.abort();
    if(url.pathname==='/api/session')return route.fulfill({json:{scope:'guest',signedIn:false}});
    if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    const file=resolve(root,'.'+decodeURIComponent(url.pathname));
    if(!file.startsWith(root+sep))return route.abort();
    try{return await route.fulfill({contentType:contentTypes[extname(file)]||'application/octet-stream',body:await readFile(file)});}
    catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto('http://127.0.0.1/');
  await page.locator('[data-reading=map]').first().click();
  await page.locator('.knowledge-node').first().waitFor();
  const cdp=await page.context().newCDPSession(page);
  const settle=async()=>{await page.mouse.move(1438,999);await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.waitForTimeout(250);};
  const theme=async name=>{await page.evaluate(value=>{appearance().theme=value;render();},name);await settle();};
  const grab=async name=>{
    await settle();
    await page.waitForFunction(()=>!document.querySelector('#toast')?.textContent,null,{timeout:10000});
    const image=await cdp.send('Page.captureScreenshot',{format:'webp',quality:88,fromSurface:true,captureBeyondViewport:false});
    await writeFile(resolve(output,name+'.webp'),Buffer.from(image.data,'base64'));console.log(name+'.webp');
  };
  // Light, then the same state in Graphite. `again` redraws the state after
  // the theme change for views that rebuild on render.
  const both=async(name,again)=>{await theme('porcelain');if(again)await again();await grab(name);await theme('graphite');if(again)await again();await grab(name+'-dark');await theme('porcelain');};
  const layout=async name=>{
    if(await page.locator('.network-stage').getAttribute('data-layout')!==name)await page.locator('.map-view-switch [data-key="'+name+'"]').click({timeout:6000});
    await page.locator('.network-stage[data-layout="'+name+'"]').waitFor();
    if(name==='matrix'){await page.locator('.matrix-svg').waitFor();return;}
    await page.locator('[data-network=fit]').first().click();
  };
  for(const name of ['map','spatial','matrix','flow','freeform']){
    await layout(name);
    if(name==='freeform'){await page.locator('[data-network=arrange]').first().click();await page.locator('[data-network=fit]').first().click();}
    await both(name,name==='matrix'?null:async()=>{await page.locator('[data-network=fit]').first().click();});
  }
  await layout('map');
  // Notes: a note written the way a person would, in the editor.
  await page.locator('[data-tab=notes]').first().click();
  await page.locator('.notes-workspace').waitFor();
  await page.locator('[data-notes=new]').first().click();
  await page.locator('#notes-title').fill('Interview synthesis');
  await page.locator('#notes-source').fill([
    '---','status: draft','owner: Research team','---','',
    '# Interview synthesis','',
    'Three interviews, one pattern: people lose the link between a decision and the document behind it. #interview','',
    '## What we heard',
    '- [[Interview · Mira]] needs to see which document supports a decision.',
    '- [[Interview · Leon]] keeps sources in a folder nobody else can read.',
    '- [[Interview · Sol]] rewrites notes before sharing them.','',
    '## Next',
    '- [x] Tag every quote with its source',
    '- [ ] Check each claim in [[Research synthesis]]',
    '- [ ] Draft the brief for the [[Project brief]]',
  ].join('\n'));
  await page.waitForFunction(()=>!notesState.dirty,null,{timeout:10000});
  await page.locator('#notes-source').evaluate(e=>e.blur());
  await both('notes');
  // Research: a question with two queued tasks. No model is run.
  await page.evaluate(async()=>{
    await bootDesk();
    const sources=data.files.filter(f=>f.name.startsWith('Interview · '));
    const j=deskState();j.sources=sources.map(f=>f.id);j.goal='How do teams trace a decision back to its source?';
    const p=projectModule.ensureProject(j);
    p.audience='Research team';p.deliverable='Field interview brief';p.completion='Each finding links to an exact interview passage.';
    await deskEnqueue('Compare how the three interviewees use source notes.',j.sources);
    const mira=sources.find(f=>f.name==='Interview · Mira');
    await deskEnqueue('Identify the source behind Mira’s decision-making requirement.',[mira.id]);
    p.tab='plan';page='Research';render();
  });
  await page.locator('.desk-job').first().waitFor();
  await both('research');
  // Review: a claim checked against the passage it quotes.
  const claim='Mira needs to trace decisions back to the source document.';
  const quote='She needs to see which document supports a decision.';
  await page.locator('.project-tabs [data-project-tab=sources]').click();
  const source=await page.evaluate(()=>{
    const source=data.files.find(f=>f.name==='Interview · Mira');
    const draft=appendResearchNode({name:'Field interview findings',text:'Mira describes a gap between the decision and the document that supports it.',state:'pending',sources:[source.id]});
    reviewResearchDraft(draft);return source.id;
  });
  const form=page.locator('#claim-review');
  await form.locator('[name=claim]').fill(claim);
  await form.locator('[name=source]').selectOption(source);
  await form.locator('[name=decision]').selectOption('supported');
  await form.locator('[name=quote]').fill(quote);
  await form.locator('[name=rationale]').fill('Mira states this requirement directly in the interview.');
  await form.locator('[type=submit]').click();
  await form.waitFor({state:'hidden'});
  await page.evaluate(()=>{page='Graph';activeSpace().viewMode='graph';render();});
  await layout('map');
  await page.locator('.invest-entry').click();
  await page.locator('[data-invest=tab][data-key=evidence]').click();
  const id=await page.evaluate(statement=>data.files.find(f=>f.research?.statement===statement).id,claim);
  await page.locator('#invest-claim').selectOption(id);
  await page.locator('[data-invest=compare]').click();
  await page.locator('.quote-comparison').waitFor();
  await grab('review');
  await page.evaluate(()=>{appearance().theme='graphite';applyAppearance();});await settle();
  await grab('review-dark');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
