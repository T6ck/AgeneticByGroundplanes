// Large workspaces in a real Chromium page: how long the graph takes to draw, whether the page
// stays responsive, and that nothing throws. Run:
//   CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node tests/large-graph-browser.mjs [sizes...]
// What is checked: the cost per record drawn stays flat as the graph grows (no quadratic work:
// the largest size may cost at most 1.6 times as much per record as the smallest), it stays under
// 4 ms a record on this machine, and nothing throws. Absolute times depend on the machine: on a
// 2-vCPU cloud VM with software rendering a fresh workspace's ~850 sample records alone take
// about 2 s, and 10,000 notes about 21 s; measure on the target PC with the same command.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const html=JSON.parse((await readFile('app/workspace-html.ts','utf8')).replace(/^export default\s*/,'').trim().replace(/;$/,''));
const root=resolve('public');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;
 if(p==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"scope":"guest","signedIn":false}');return}
 if(p==='/'){res.setHeader('Content-Type','text/html');res.end(html);return}
 const f=resolve(root,'.'+decodeURIComponent(p));if(!f.startsWith(root+'/')){res.writeHead(403).end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[extname(f)]||'application/octet-stream');res.end(await readFile(f))}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const sizes=(process.argv.slice(2).map(Number).filter(Boolean)).length?process.argv.slice(2).map(Number):[2000,10000];
const results=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
let failed=0;
for(const n of sizes){
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{try{localStorage.setItem('agenetic.start','files')}catch{}});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('.reading-page h1').first().waitFor();
 const r=await page.evaluate(async n=>{
  const sp=activeSpace();
  for(let i=0;i<n;i++){const id='bench-'+i;data.files.push({id,name:'Note '+i,text:'Some text about topic '+(i%40)+'.'});sp.members?.push(id)}
  for(let i=0;i<n;i++){data.links.push({from:'bench-'+i,to:'bench-'+((i*7+1)%n)});data.links.push({from:'bench-'+i,to:'bench-'+((i*13+5)%n)})}
  const t0=performance.now();
  page='Graph';sp.viewMode='graph';render();
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const first=performance.now()-t0;
  // responsiveness: the longest gap between animation frames over the next two seconds
  let last=performance.now(),worst=0;const until=last+2000;
  await new Promise(r=>{const tick=()=>{const t=performance.now();worst=Math.max(worst,t-last);last=t;t<until?requestAnimationFrame(tick):r()};requestAnimationFrame(tick)});
  return {first:Math.round(first),worstFrame:Math.round(worst),drawn:document.querySelectorAll('[data-knowledge-node]').length,heapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null};
 },n);
 const per=r.first/Math.max(1,r.drawn);results.push(per);
 const over=per>4 || r.drawn===0 || r.first>10000 || r.worstFrame>1000;
 if(over||errors.length)failed++;
 console.log(`${over||errors.length?'FAIL':'PASS'} ${n} notes: first draw ${r.first} ms (${per.toFixed(2)} ms a record), worst frame ${r.worstFrame} ms, ${r.drawn} records drawn, heap ${r.heapMB} MB${errors.length?' errors: '+errors.slice(0,2).join(' | '):''}`);
 await page.close();
}
await browser.close();server.close();
if(results.length>1){const growth=results.at(-1)/results[0];const ok=growth<=1.6;if(!ok)failed++;console.log(`${ok?'PASS':'FAIL'} cost per record grew ${growth.toFixed(2)}x from the smallest to the largest size (limit 1.6x)`)}
process.exit(failed?1:0);
