'use strict';
/* ═════════════════════════════════════════════════════════════════
   GRAPH · Map, Volume and History in the V7 renderer

   Map, Volume (was 3D) and History draw the workspace with the V7 WebGL
   renderer (v7-space-engine.js). Flow, Freeform and Matrix keep their own
   drawings. The SVG Map is still built underneath and comes back as
   "Classic view" when WebGL is missing, when it fails, or when the person
   chooses it (Graph settings → Classic view). Nothing here changes what a
   record or a link is; it only draws them.

   Areas are the groups the workspace already has: records joined by saved
   links form a group, named after its best-linked record; records with no
   links share "Unlinked". Positions are computed once per set of records
   and kept, so the workspace opens the same way every time.

   History places each record and link on the day it first appeared: the
   note's own creation time when it has one, otherwise the first daily
   checkpoint (history.js) that held it. Records newer than the last
   checkpoint appear on today. Nothing is drawn that was not recorded.
   ═════════════════════════════════════════════════════════════════ */
(function(){
const KEY='agenetic.graph.renderer', DAY=864e5;
const HUES=[['#57cfa4','#1d7f5e'],['#8fb6e0','#2d6aa6'],['#a3a8f0','#5a5fc8'],['#5b9cff','#1f5fc4'],['#d4e157','#7c8a16'],['#4dd0e1','#0f7f8c'],['#e8b04e','#9a6510'],['#ef8a8a','#b23b2c'],['#d8b48a','#8a5a22'],['#b0b8c4','#4b525a']];
const SHAPE_OF={note:'file',source:'source',passage:'passage',claim:'claim',finding:'claim',agent:'agent',task:'task',model:'model'};
const gl2=(()=>{try{return !!document.createElement('canvas').getContext('webgl')}catch{return false}})();
const wanted=()=>{try{return localStorage.getItem('agenetic.graph.all')!=='1'||localStorage.getItem(KEY)!=='svg'}catch{return true}};
const on=()=>gl2&&wanted();
/* One graph. The workspace is drawn one way: in depth, in the V7 renderer, in silver until
   "Colour by area" is pressed. The other drawings (Map, History, Flow, Freeform, Matrix and
   the classic SVG) are still in the code and are offered only when agenetic.graph.all is
   set, which the browser audit does. */
let ALL=(()=>{try{return localStorage.getItem('agenetic.graph.all')==='1'}catch{return false}})();
let host=null, sp=null, sig='', model=null, mode='map', semantic=ALL, syncing=false, playTimer=0, failed=false;

// Map · Volume · History · Flow · Freeform · Matrix
function configureGraphLayouts(){if(typeof graphLayouts==='object'){
  const order=ALL?[['map','Map'],['spatial','Volume'],['flow','Flow'],['freeform','Freeform'],['matrix','Matrix']]:[['spatial','Graph']];
  for(const k of Object.keys(graphLayouts))delete graphLayouts[k];
  for(const [k,v] of order)graphLayouts[k]=v;
  graphLayoutHelp.map='Areas are groups of linked records. Scroll to zoom, drag to move, select a record to read it and see what it links to.';
  graphLayoutHelp.spatial=ALL?'The same areas in depth. Drag to turn, scroll to move closer, Front, Side and Top set the camera.':'Areas are groups of linked records. Drag to turn, scroll to move closer, and select a record to read it and see what it links to.';
}}
configureGraphLayouts();
window.ageneticAdvancedGraph=()=>ALL;
document.addEventListener('click',e=>{if(!e.target.closest('[data-advanced-graph]'))return;(async()=>{if(running||!await saveEditor())return;ALL=!ALL;try{localStorage.setItem('agenetic.graph.all',ALL?'1':'0')}catch{}if(!ALL){activeSpace().graphLayout='spatial';activeSpace().v7Mode=''}else if(!Object.hasOwn(graphLayouts,activeSpace().graphLayout))activeSpace().graphLayout='spatial';configureGraphLayouts();teardown();failed=false;await save();render()})().catch(report)});

const isLight=()=>{const c=getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g);if(!c)return false;const [r,g,b]=c.map(Number);return (r*.299+g*.587+b*.114)>140};

/* Day each record first appeared, from its own time or the first checkpoint that held it. */
function firstSeen(nodes,links){
  const cps=(typeof historyFor==='function'?historyFor():[]).slice().sort((a,b)=>a.at-b.at);
  const rec=new Map(),lnk=new Map();
  for(const c of cps){for(const id of Object.keys(c.records||{}))if(!rec.has(id))rec.set(id,c.at);for(const k of c.links||[])if(!lnk.has(k))lnk.set(k,c.at)}
  const now=Date.now();
  // the earliest evidence a record existed: its creation time, its first saved version, or its vault file's date
  const ms=v=>{const t=typeof v==='number'?v:Date.parse(v||'');return Number.isFinite(t)&&t>0?t:null};
  const hist=(typeof data!=='undefined'&&data.noteHistory)||{};
  const own=n=>{const c=[ms(n.created),ms(n.createdAt),ms(n.vaultMtime),...(hist[n.id]||[]).map(v=>ms(v.time))].filter(t=>t!=null);return c.length?Math.min(...c):null};
  const tn=new Map(nodes.map(n=>{const a=own(n),b=rec.get(n.id);return [n.id,a!=null&&b!=null?Math.min(a,b):a??b??now]}));
  let t0=now;for(const t of tn.values())t0=Math.min(t0,t);
  const key=(a,b)=>a<b?a+'>'+b:b+'>'+a;
  const tl=links.map(l=>Math.max(lnk.get(key(l.from,l.to))??0,tn.get(l.from),tn.get(l.to)));
  return {t0,days:Math.max(1,Math.ceil((now-t0)/DAY)),tn,tl,checkpoints:cps.length,hasOwn:nodes.some(n=>own(n)!=null)};
}

/* Areas and positions: deterministic, computed once per set of records. */
function build(nodes,links,time=firstSeen(nodes,links)){
  const ids=nodes.map(n=>n.id),at=new Map(ids.map((id,i)=>[id,i]));
  const adj=nodes.map(()=>[]);const L=[];
  links.forEach((l,k)=>{const a=at.get(l.from),b=at.get(l.to);if(a==null||b==null||a===b)return;adj[a].push(b);adj[b].push(a);L.push([a,b,k])});
  // groups of linked records
  const comp=new Array(nodes.length).fill(-1);let nc=0;
  for(let i=0;i<nodes.length;i++){if(comp[i]>=0||!adj[i].length)continue;const st=[i];comp[i]=nc;while(st.length){const v=st.pop();for(const w of adj[v])if(comp[w]<0){comp[w]=nc;st.push(w)}}nc++}
  const size=new Array(nc).fill(0);comp.forEach(c=>{if(c>=0)size[c]++});
  const rank=[...size.keys()].sort((a,b)=>size[b]-size[a]);
  const keep=new Set(rank.slice(0,9).filter(c=>size[c]>1));
  // a workspace whose records carry an area (a folder) is grouped by it; otherwise by links
  const folder=n=>n.vaultArea||(String(n.name||'').includes('/')?String(n.name).split('/')[0]:null);
  const named=nodes.filter(folder).length>=nodes.length*.5;
  const area=named?nodes.map(n=>folder(n)||'Other'):comp.map(c=>c<0?'unlinked':keep.has(c)?'g'+c:'smaller');
  const counts=new Map();area.forEach(a=>counts.set(a,(counts.get(a)||0)+1));
  const areaIds=named?[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)):[...rank.filter(c=>keep.has(c)).map(c=>'g'+c),...(area.includes('smaller')?['smaller']:[]),...(area.includes('unlinked')?['unlinked']:[])];
  const hubs=new Map();area.forEach((id,i)=>{const previous=hubs.get(id);if(previous===undefined||adj[i].length>adj[previous].length)hubs.set(id,i)});
  const name=id=>{if(named)return String(id).slice(0,32);if(id==='unlinked')return 'Unlinked';if(id==='smaller')return 'Smaller groups';return String(nodes[hubs.get(id)].name).replace(/\.md$/i,'').split(/\s+[·:–-]\s+/)[0].slice(0,32)};
  const AREAS=areaIds.map((id,k)=>({id,name:name(id),hue:HUES[k%HUES.length][0],hueL:HUES[k%HUES.length][1],count:counts.get(id)||0}));
  // area centres: a golden spiral (Map) and a Fibonacci sphere (Volume), larger areas nearer the middle
  const total=nodes.length||1,ga=Math.PI*(3-Math.sqrt(5));
  const c2=[],c3=[],rad=[];
  AREAS.forEach((A,k)=>{const r=.12+.55*Math.sqrt((k+.5)/AREAS.length);c2.push([Math.cos(k*ga)*r*(k?1:0),Math.sin(k*ga)*r*(k?1:0),0]);
    const y=1-2*(k+.5)/AREAS.length,rr=Math.sqrt(1-y*y);c3.push([Math.cos(k*ga)*rr*.62*(AREAS.length>1?1:0),y*.5*(AREAS.length>1?1:0),Math.sin(k*ga)*rr*.62*(AREAS.length>1?1:0)]);
    rad.push(.05+.32*Math.sqrt(A.count/total))});
  const ai=new Map(AREAS.map((A,k)=>[A.id,k]));
  // records: a seeded spiral around their area, then a short spring relaxation
  const P2=new Float32Array(nodes.length*3),P3=new Float32Array(nodes.length*3);const seen=new Map();
  nodes.forEach((n,i)=>{const k=ai.get(area[i]),j=seen.get(k)||0;seen.set(k,j+1);const r=rad[k]*Math.sqrt((j+.5)/AREAS[k].count),a=j*ga;
    P2[i*3]=c2[k][0]+Math.cos(a)*r;P2[i*3+1]=c2[k][1]+Math.sin(a)*r;
    const z=1-2*(j+.5)/AREAS[k].count,rz=Math.sqrt(Math.max(0,1-z*z));P3[i*3]=c3[k][0]+Math.cos(a)*rz*rad[k];P3[i*3+1]=c3[k][1]+z*rad[k]*.9;P3[i*3+2]=c3[k][2]+Math.sin(a)*rz*rad[k]});
  const relax=(P,dims)=>{const it=nodes.length>4000?3:6;const f=new Float32Array(P.length);
    for(let s=0;s<it;s++){f.fill(0);for(const [a,b] of L){if(area[a]!==area[b])continue;for(let d=0;d<dims;d++){const v=(P[b*3+d]-P[a*3+d])*.06;f[a*3+d]+=v;f[b*3+d]-=v}}
      // each record moves by the average pull of its links, never more than its area is wide
      for(let i=0;i<nodes.length;i++){const k=ai.get(area[i]),deg=Math.max(1,adj[i].length);for(let d=0;d<dims;d++){const c=(dims===2?c2:c3)[k][d];const step=Math.max(-rad[k]*.04,Math.min(rad[k]*.04,f[i*3+d]/deg));P[i*3+d]+=step}}}};
  relax(P2,2);relax(P3,3);
  let m2=0,m3=0;for(let i=0;i<nodes.length;i++){m2=Math.max(m2,Math.hypot(P2[i*3],P2[i*3+1]));m3=Math.max(m3,Math.hypot(P3[i*3],P3[i*3+1],P3[i*3+2]))}
  const s2=.95/(m2||1),s3=.95/(m3||1);for(let i=0;i<P2.length;i++){P2[i]*=s2;P3[i]*=s3}
  c2.forEach(c=>{c[0]*=s2;c[1]*=s2});c3.forEach(c=>{c[0]*=s3;c[1]*=s3;c[2]*=s3});
  const kindOf=n=>n.kind==='file'?(SHAPE_OF[n.role]||'file'):(SHAPE_OF[n.kind]||'file');
  const N=nodes.map((n,i)=>({id:n.id,name:String(n.name||'').replace(/\.md$/i,''),kind:kindOf(n),area:area[i],deg:adj[i].length,t:Math.floor((time.tn.get(n.id)-time.t0)/DAY),status:n.status}));
  const hubCut=[...adj].map(a=>a.length).sort((a,b)=>b-a)[Math.max(0,Math.floor(N.length*.015))]||99;
  N.forEach(n=>{n.hub=n.deg>=Math.max(6,hubCut)});
  const Ls=L.map(([a,b,k])=>({a:ids[a],b:ids[b],kind:links[k].type==='evidence'?'evidence':links[k].kind,t:Math.floor((time.tl[k]-time.t0)/DAY)}));
  // the Map opens framed on the records, not on the whole layout square
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(let i=0;i<nodes.length;i++){const x=P2[i*3],y=P2[i*3+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  const home=nodes.length?{px:(x0+x1)/2,py:(y0+y1)/2,k:Math.max(1,Math.min(3,1.12/Math.max((y1-y0)/2*1.35,(x1-x0)/2*1.35/1.6,.05)))}:null;
  return {G:{N,L:Ls,AREAS},S:{areas:areaIds,p2:P2,p3:P3,c2,c3},time,nodes,home};
}

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LEGEND=[['file','Note'],['source','Source'],['passage','Passage'],['claim','Claim'],['agent','Agent'],['task','Task'],['model','Local model']];
function panels(){
  const A=model.G.AREAS,kinds=new Set(model.G.N.map(n=>n.kind));
  const areas='<section class="v7s-areas v7s-glass" aria-label="Areas"><h3>Areas</h3><ul>'+A.map(a=>'<li><button type="button" data-v7s-area="'+esc(a.id)+'"><i style="background:'+(semantic?(isLight()?a.hueL:a.hue):'color-mix(in srgb,currentColor 45%,transparent)')+'"></i><span>'+esc(a.name)+'</span><b>'+a.count+'</b></button></li>').join('')+'</ul>'+
    '<h3>Records</h3><ul class="v7s-legend">'+LEGEND.filter(([k])=>kinds.has(k)).map(([k,l])=>'<li><i class="v7s-mk v7s-'+k+'"></i>'+l+'</li>').join('')+'</ul>'+
    '<p>Areas are groups of linked records. Labels appear as you zoom in.</p></section>';
  const bar='<div class="v7s-bar v7s-glass" role="group" aria-label="Graph view">'+
    '<button type="button" data-v7s-semantic aria-pressed="'+semantic+'">Colour by area</button>'+
    (mode==='spatial'?'<span class="v7s-sep"></span><span class="v7s-k">Camera</span><button type="button" data-v7s-cam="front">Front</button><button type="button" data-v7s-cam="side">Side</button><button type="button" data-v7s-cam="top">Top</button>':'')+
    '<span class="v7s-sep"></span><button type="button" data-v7s-zoom="in" aria-label="Zoom in">+</button><button type="button" data-v7s-zoom="out" aria-label="Zoom out">−</button><button type="button" data-v7s-zoom="fit">Fit</button>'+
    (ALL?'<button type="button" data-v7s-classic title="Use the classic drawing of this view">Classic view</button>':'')+'</div>';
  return areas+bar+(mode==='history'?historyPanel():'');
}
function historyPanel(){
  const {time}=model,days=time.days,weeks=Math.max(1,Math.ceil(days/7));
  const per=new Array(weeks).fill(0);model.G.N.forEach(n=>per[Math.min(weeks-1,Math.floor(n.t/7))]++);const mx=Math.max(1,...per);
  const T=historyDay??days;
  const note=time.hasOwn||time.checkpoints?'':'<p class="v7s-warn">No checkpoints yet, so every record is placed on today. Agenetic takes one the first time a workspace opens each day.</p>';
  const wk=Math.floor(Math.min(T,days)/7),inWeek=model.G.N.filter(n=>Math.floor(n.t/7)===wk);
  const date=d=>new Date(time.t0+d*DAY).toLocaleDateString(undefined,{day:'numeric',month:'short'});
  return '<div class="v7s-time v7s-glass" aria-label="History"><button type="button" data-v7s-play aria-label="'+(playTimer?'Pause':'Play')+'">'+(playTimer?'❚❚':'▶')+'</button>'+
    '<div class="v7s-hist" aria-hidden="true">'+per.map((c,i)=>'<i class="'+(i<=wk?'on':'')+'" style="height:'+Math.max(6,c/mx*100)+'%"></i>').join('')+'</div>'+
    '<input type="range" min="0" max="'+days+'" value="'+Math.min(T,days)+'" data-v7s-day aria-label="Day" aria-valuetext="'+date(Math.min(T,days))+'">'+
    '<span class="v7s-when"><b>'+date(Math.min(T,days))+'</b><small>day '+Math.min(T,days)+' of '+days+'</small></span></div>'+
    '<aside class="v7s-week v7s-glass" aria-label="That week"><h3>Week to '+date(Math.min(days,wk*7+6))+'</h3><p>'+inWeek.length+' record'+(inWeek.length===1?'':'s')+' first seen that week</p><ul>'+
    inWeek.slice(0,12).map(n=>'<li><button type="button" data-v7s-open="'+esc(n.id)+'"><i class="v7s-mk v7s-'+n.kind+'"></i><span>'+esc(n.name)+'</span></button></li>').join('')+'</ul>'+note+
    '<p>Each record is placed on the earliest day it is known to have existed: its creation time, its first saved version, its vault file’s date, or the first daily checkpoint that held it.</p></aside>';
}
let historyDay=null;

function ensure(stage){
  if(!host){host=document.createElement('div');host.className='v7s';host.innerHTML='<canvas class="v7s-cv"></canvas><canvas class="v7s-lb" aria-hidden="true"></canvas><div class="v7s-ui"></div>';
    host.querySelector('.v7s-cv').setAttribute('role','img');host.addEventListener('click',onClick);host.addEventListener('input',onInput)}
  if(host.parentNode!==stage)stage.appendChild(host);
}
function paint(){if(!host||!model)return;host.classList.toggle('v7s-light',isLight());host.querySelector('.v7s-ui').innerHTML=panels();host.querySelector('.v7s-cv').setAttribute('aria-label','Graph of '+model.G.N.length+' records in '+model.G.AREAS.length+' areas. Use the list of records to open one.')}
function onClick(e){
  const b=e.target.closest('button');if(!b||!sp)return;
  if(b.dataset.v7sArea){sp.focusArea(b.dataset.v7sArea);return}
  if(b.hasAttribute('data-v7s-semantic')){semantic=!semantic;sp.setSemantic(semantic);paint();return}
  if(b.dataset.v7sCam){const c={front:{yaw:0,pitch:0},side:{yaw:Math.PI/2,pitch:0},top:{yaw:0,pitch:-1.3}}[b.dataset.v7sCam];sp.camera({...c,spin:false});return}
  if(b.dataset.v7sZoom){b.dataset.v7sZoom==='fit'?sp.reset():sp.zoom(b.dataset.v7sZoom==='in'?1.25:.8);return}
  if(b.hasAttribute('data-v7s-classic')){try{localStorage.setItem(KEY,'svg')}catch{}teardown();render();toast?.('Classic view. Graph settings → Map renderer switches back.');return}
  if(b.hasAttribute('data-v7s-play')){if(playTimer){clearInterval(playTimer);playTimer=0}else{if((historyDay??model.time.days)>=model.time.days)historyDay=0;playTimer=setInterval(()=>{historyDay=Math.min(model.time.days,(historyDay??0)+Math.max(1,Math.round(model.time.days/90)));sp.setTime(historyDay);paint();if(historyDay>=model.time.days){clearInterval(playTimer);playTimer=0;paint()}},120)}paint();return}
  if(b.dataset.v7sOpen){openNetworkNode(b.dataset.v7sOpen)}
}
function onInput(e){if(e.target.matches('[data-v7s-day]')){historyDay=+e.target.value;sp?.setTime(historyDay);sp?.setWindow?.(Math.max(0,historyDay-7));paint();host.querySelector('[data-v7s-day]')?.focus()}}
function teardown(){if(sp){sp.destroy();sp=null}sig='';host?.remove();clearInterval(playTimer);playTimer=0;document.querySelector('.network-stage')?.classList.remove('v7s-on')}

function graphSignature(spaceId,want,light,nodes,links,time){return JSON.stringify([spaceId,want,light,nodes.map(n=>[n.id,n.name,n.kind,n.role,n.vaultArea,n.status,Math.floor((time.tn.get(n.id)-time.t0)/DAY)]),links.map((l,i)=>[l.from,l.to,l.type,l.kind,Math.floor((time.tl[i]-time.t0)/DAY)]),Math.floor(time.t0/DAY),time.days,time.checkpoints,time.hasOwn]);}
function sync(){
  const stage=document.querySelector('.network-stage');
  if(!stage){if(sp)teardown();return}
  const layout=stage.dataset.layout,inv=document.querySelector('.investigation-active, #investigation-pane:not([hidden])');
  const space=activeSpace();const hist=ALL&&space.v7Mode==='history'&&layout==='map';
  addHistoryButton(stage,hist);
  if(!on()||failed||!['map','spatial'].includes(layout)){if(sp||host?.isConnected)teardown();return}
  const want=hist?'history':layout;
  const {nodes,links}=networkData();
  const time=firstSeen(nodes,links);
  const s=graphSignature(space.id,want,isLight(),nodes,links,time);
  ensure(stage);stage.classList.add('v7s-on');
  /* the drawing starts under the workspace heading and view switch, which stay readable above it */
  const sw=stage.querySelector('.map-view-switch'),st=stage.getBoundingClientRect();
  if(sw){let el=sw;while(el.parentElement&&el.parentElement!==stage)el=el.parentElement;const help=el.nextElementSibling?.matches?.('p')?el.nextElementSibling:null;const bottom=Math.max(el.getBoundingClientRect().bottom,help?.getBoundingClientRect().bottom||0);host.style.top=Math.max(0,Math.round(bottom-st.top+6))+'px'}
  if(s!==sig||!sp){
    const previousCamera=sp&&mode===want&&model?.spaceId===space.id ? sp.cameraState?.() : null;
    if(model?.spaceId!==space.id){historyDay=null;clearInterval(playTimer);playTimer=0;}
    if(sp){sp.destroy();sp=null}
    sig=s;mode=want;model=build(nodes,links,time);model.spaceId=space.id;
    try{
      const eng=SpaceEngine.make(model.G,model.S);
      sp=eng.create(host.querySelector('.v7s-cv'),{labels:host.querySelector('.v7s-lb'),mode:want==='spatial'?'3d':'map',semantic,dist:3.2,home:want==='spatial'?null:model.home,spin:want==='spatial',light:isLight,
        inset:()=>{const a=host.querySelector('.v7s-areas'),c=host.querySelector('.v7s-cv');if(!a||!c||!a.offsetWidth)return null;const r=a.getBoundingClientRect(),b=c.getBoundingClientRect();return r.right-b.left<b.width*.4?{left:r.right-b.left}:null},
        avoid:()=>{const c=host.querySelector('.v7s-cv');if(!c)return[];const b=c.getBoundingClientRect();return [...host.querySelectorAll('.v7s-glass')].filter(e=>e.offsetWidth).map(e=>{const r=e.getBoundingClientRect();return {x:r.left-b.left-6,y:r.top-b.top-6,w:r.width+12,h:r.height+12}})},
        time:want==='history'?(historyDay??model.time.days):-1,
        onSelect:i=>{if(syncing||i==null)return;const id=model.G.N[i].id;openNetworkNode(id)}});
      if(!sp)throw new Error('no webgl');
      if(previousCamera)sp.camera({...previousCamera,jump:true});
    }catch(err){console.warn('Graph renderer unavailable, using the classic view',err);failed=true;teardown();render();return}
    paint();
  }
  const selected=[...(studio.selected||[])][0];const i=selected?model.G.N.findIndex(n=>n.id===selected):-1;
  if(sp&&(i<0?null:i)!==sp.sel){syncing=true;sp.select(i<0?null:i);syncing=false}
}
function addHistoryButton(stage,hist){
  const sw=document.querySelector('.map-view-switch');if(!ALL||!sw||!on()||failed)return;
  let b=sw.querySelector('[data-v7s-history]');
  if(!b){b=document.createElement('button');b.type='button';b.dataset.v7sHistory='';b.setAttribute('role','radio');b.textContent='History';
    const vol=sw.querySelector('[data-key="spatial"]');(vol?.nextSibling?sw.insertBefore(b,vol.nextSibling):sw.appendChild(b));
    b.addEventListener('click',async()=>{const sp_=activeSpace();sp_.v7Mode='history';sp_.graphLayout='map';historyDay=null;await save?.();render()});
    for(const o of sw.querySelectorAll('[data-key]'))o.addEventListener('click',()=>{activeSpace().v7Mode=''},{capture:true})}
  b.setAttribute('aria-checked',String(hist));b.classList.toggle('active',hist);
  if(hist){const m=sw.querySelector('[data-key="map"]');m?.classList.remove('active');m?.setAttribute('aria-checked','false')}
}
new MutationObserver(changes=>{if(changes.every(m=>host&&host.contains(m.target)))return;if(!sync.q){sync.q=requestAnimationFrame(()=>{sync.q=0;try{sync()}catch(e){console.warn(e)}})}}).observe(document.querySelector('#content')||document.body,{childList:true,subtree:true});
window.agenticGraph={on,renderer:()=>(on()&&!failed?'webgl':'svg'),use(v){try{localStorage.setItem(KEY,v)}catch{}teardown();failed=false;render()},get instance(){return sp},get model(){return model}};
})();
