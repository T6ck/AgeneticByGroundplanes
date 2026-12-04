'use strict';

// ════════════════════════════════════════════════════════════════════
// MATRIX
// Every record is a row and a column. A filled cell means the row record
// has a saved link to the column record, coloured by the kind of link.
// Rows are grouped by record type, then by how many links each record
// has, so the busy records sit at the top of each block. The margin on
// the right counts links out and in. Nothing here is estimated: every
// mark is one saved link from studioLinks(), filtered the same way as
// the other views.
// ════════════════════════════════════════════════════════════════════
const matrixKinds = ['file','agent','task','model'];
const matrixKindNames = {file:'Notes and sources',agent:'Agents',task:'Tasks',model:'Models'};
const matrixLinkKinds = ['reference','wikilink','context','model','assignment'];
const matrixLinkNames = {reference:'Saved link',wikilink:'Wiki link',context:'Context',model:'Model',assignment:'Assignment'};
const matrixRankOf = kind=>{const i=matrixLinkKinds.indexOf(kind);return i<0?matrixLinkKinds.length:i};
const matrixLinkName = kind=>matrixLinkNames[kind]||String(kind);

function matrixOrder(nodes,links) {
  const out=new Map(nodes.map(n=>[n.id,0])),into=new Map(nodes.map(n=>[n.id,0]));
  const cells=new Map(),seen=new Set();
  for(const l of links){
    if(!out.has(l.from)||!out.has(l.to)||l.from===l.to)continue;
    const key=l.from+'\u0000'+l.to;
    if(seen.has(key+'\u0000'+l.kind))continue;
    seen.add(key+'\u0000'+l.kind);
    out.set(l.from,out.get(l.from)+1);into.set(l.to,into.get(l.to)+1);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(l.kind);
  }
  const rank=k=>{const i=matrixKinds.indexOf(k);return i<0?matrixKinds.length:i};
  const order=[...nodes].sort((a,b)=>rank(a.kind)-rank(b.kind)||(out.get(b.id)+into.get(b.id))-(out.get(a.id)+into.get(a.id))||String(a.name).localeCompare(String(b.name)));
  const index=new Map(order.map((n,i)=>[n.id,i]));
  const groups=[];
  for(const [i,n] of order.entries()){
    if(!groups.length||groups.at(-1).kind!==n.kind)groups.push({kind:n.kind,start:i,end:i});
    else groups.at(-1).end=i;
  }
  for(const kinds of cells.values())kinds.sort((a,b)=>matrixRankOf(a)-matrixRankOf(b)||String(a).localeCompare(String(b)));
  const counts={};
  for(const kinds of cells.values())for(const k of kinds)counts[k]=(counts[k]||0)+1;
  const total=Object.values(counts).reduce((a,b)=>a+b,0);
  const isolated=order.filter(n=>!out.get(n.id)&&!into.get(n.id)).length;
  return {order,index,cells,groups,out,into,counts,total,isolated};
}

function matrixGeometry(count,width,height,longest) {
  const number=count>99?26:20,label=number+Math.max(90,Math.min(186,longest*6.4+18)),strip=18,margin=104,head=30;
  const rows=Math.max(1,count),fit=Math.floor(Math.min((width-strip-label-margin-8)/rows,(height-head-12)/rows));
  if(fit>=11){const cell=Math.min(22,fit);return {cell,strip,label,margin,head,left:strip+label,width:strip+label+count*cell+margin,height:head+count*cell+8,labels:true,names:true}}
  // Too narrow for names: keep the row numbers, drop the names (the
  // readout still names every cell) and let the grid scroll if it must.
  const slim=number+6,thin=58,cell=Math.max(10,Math.min(22,Math.floor(Math.min((width-strip-slim-thin-8)/rows,(height-head-12)/rows))));
  return {cell,strip,label:slim,margin:thin,head,left:strip+slim,width:strip+slim+count*cell+thin,height:head+count*cell+8,labels:cell>=10,names:false};
}

function matrixSvg(model,width,height) {
  const {order,index,cells,groups,out,into}=model,n=order.length;
  const short=s=>String(s).replace(/\.md$/i,'');
  const longest=Math.min(28,order.reduce((m,o)=>Math.max(m,short(o.name).length),0));
  const g=matrixGeometry(n,width,height,longest),c=g.cell,x0=g.left,y0=g.head,size=n*c;
  const fit=(s,max)=>s.length>max?s.slice(0,max-1)+'…':s;
  const digits=String(n).length,pad=i=>String(i+1).padStart(digits,'0');
  const chars=Math.max(6,Math.floor((g.label-(digits*7+20))/6.2));
  const maxDegree=Math.max(1,...order.map(o=>out.get(o.id)+into.get(o.id)));
  const motion=document.documentElement.dataset.motion!=='false';
  // An open investigation marks its records and the links on its route.
  const trace=typeof investigationStates!=='undefined'&&typeof activeSpace==='function'?investigationStates.get(activeSpace())?.model:null;
  const traced=(from,to,kind)=>!!trace?.edges?.has?.(traceEdgeKey({from,to,kind}));
  let s='<svg class="matrix-svg'+(motion?' is-entering':'')+'" width="'+g.width+'" height="'+g.height+'" viewBox="0 0 '+g.width+' '+g.height+'" role="img" aria-label="Link matrix: '+n+' records, '+model.total+' saved links. Rows link to columns." style="--cell:'+c+'px">';
  s+='<defs><pattern id="matrix-grid" width="'+c+'" height="'+c+'" patternUnits="userSpaceOnUse" x="'+x0+'" y="'+y0+'"><path d="M'+c+' 0V'+c+'H0" fill="none" class="matrix-hair"/></pattern></defs>';
  s+='<rect class="matrix-field" x="'+x0+'" y="'+y0+'" width="'+size+'" height="'+size+'"/>';
  s+='<rect x="'+x0+'" y="'+y0+'" width="'+size+'" height="'+size+'" fill="url(#matrix-grid)"/>';
  // row and column bands that follow the pointer
  s+='<rect class="matrix-band matrix-row-band" x="0" y="0" width="'+(x0+size+g.margin)+'" height="'+c+'" visibility="hidden"/>';
  s+='<rect class="matrix-band matrix-col-band" x="0" y="0" width="'+c+'" height="'+(y0+size)+'" visibility="hidden"/>';
  // the diagonal: a record against itself
  s+='<g class="matrix-diagonal">'+order.map((o,i)=>'<rect x="'+(x0+i*c)+'" y="'+(y0+i*c)+'" width="'+c+'" height="'+c+'"/>').join('')+'</g>';
  // kind blocks
  s+='<g class="matrix-blocks">';
  for(const b of groups){
    const top=y0+b.start*c,rows=b.end-b.start+1,h=rows*c;
    if(b.start>0)s+='<line x1="'+(g.strip)+'" x2="'+(x0+size+g.margin)+'" y1="'+top+'" y2="'+top+'"/><line x1="'+(x0+b.start*c)+'" x2="'+(x0+b.start*c)+'" y1="'+(y0-6)+'" y2="'+(y0+size)+'"/>';
    if(h>=46)s+='<text class="matrix-block-name" transform="translate('+(g.strip-6)+' '+(top+h/2)+') rotate(-90)" text-anchor="middle">'+esc(matrixKindNames[b.kind]||b.kind)+' '+rows+'</text>';
    else s+='<rect class="matrix-block-tick" x="'+(g.strip-8)+'" y="'+(top+1)+'" width="2" height="'+Math.max(1,h-2)+'"/>';
  }
  s+='</g>';
  // links
  s+='<g class="matrix-cells">';
  for(const [key,kinds] of cells){
    const [from,to]=key.split('\u0000'),i=index.get(from),j=index.get(to);
    const x=x0+j*c+1,y=y0+i*c+1,w=c-2,part=w/kinds.length;
    kinds.forEach((kind,k)=>{s+='<rect class="matrix-cell '+esc(kind)+(traced(from,to,kind)?' is-traced':'')+'" x="'+(x+k*part).toFixed(2)+'" y="'+y+'" width="'+Math.max(1,part-(k<kinds.length-1?1:0)).toFixed(2)+'" height="'+w+'" rx="1" style="--row:'+i+'"/>';});
  }
  s+='</g>';
  // labels
  s+='<g class="matrix-labels">';
  for(const [i,o] of order.entries()){
    const name=short(o.name),selected=studio.selected.has(o.id)||network.focus===o.id||!!trace?.ids?.has?.(o.id);
    const sel=selected?' is-selected':'';
    if(g.labels&&g.names)s+='<text class="matrix-row-label'+sel+'" data-matrix-row="'+i+'" data-network="open" data-key="'+esc(o.id)+'" tabindex="0" role="button" x="'+(x0-8)+'" y="'+(y0+i*c+c/2)+'" dominant-baseline="central" text-anchor="end"><title>'+esc(name)+'</title>'+esc(fit(name,chars))+'</text><text class="matrix-index" x="'+(g.strip+4)+'" y="'+(y0+i*c+c/2)+'" dominant-baseline="central">'+pad(i)+'</text>';
    else if(g.labels)s+='<text class="matrix-row-label matrix-index'+sel+'" data-matrix-row="'+i+'" data-network="open" data-key="'+esc(o.id)+'" tabindex="0" role="button" x="'+(x0-5)+'" y="'+(y0+i*c+c/2)+'" dominant-baseline="central" text-anchor="end"><title>'+esc(name)+'</title>'+pad(i)+'</text>';
    if(g.labels||i%5===4){
      const cx=x0+i*c+c/2,cy=y0-9,turn=digits>2||c<16;
      s+='<text class="matrix-col-label'+sel+'" data-matrix-col="'+i+'" data-network="open" data-key="'+esc(o.id)+'" '+(turn?'x="'+cx+'" y="'+cy+'" transform="rotate(-90 '+cx+' '+cy+')" dominant-baseline="central" text-anchor="start"':'x="'+cx+'" y="'+cy+'" text-anchor="middle"')+'><title>'+esc(name)+'</title>'+pad(i)+'</text>';
    }
  }
  s+='</g>';
  // margin: links out and in for each row
  const mx=x0+size+12,bar=g.names?g.margin-50:g.margin-18;
  s+='<g class="matrix-margin"><text class="matrix-margin-head" x="'+mx+'" y="'+(y0-8)+'">Out</text>'+(g.names?'<text class="matrix-margin-head" x="'+(mx+bar+38)+'" y="'+(y0-8)+'" text-anchor="end">In</text>':'')+'';
  for(const [i,o] of order.entries()){
    const a=out.get(o.id),b=into.get(o.id),y=y0+i*c,h=Math.max(2,Math.min(6,c-4)),cy=y+(c-h)/2;
    const wa=bar*a/maxDegree,wb=bar*b/maxDegree;
    s+='<rect class="matrix-out" x="'+mx+'" y="'+cy+'" width="'+wa.toFixed(1)+'" height="'+h+'" rx="1"/><rect class="matrix-in" x="'+(mx+wa+(a&&b?1:0)).toFixed(1)+'" y="'+cy+'" width="'+wb.toFixed(1)+'" height="'+h+'" rx="1"/>';
    if(c>=11&&g.names)s+='<text class="matrix-count" x="'+(mx+bar+38)+'" y="'+(y+c/2)+'" dominant-baseline="central" text-anchor="end">'+a+' · '+b+'</text>';
  }
  s+='</g>';
  s+='<rect class="matrix-hit" x="'+x0+'" y="'+y0+'" width="'+size+'" height="'+size+'"/>';
  return s+'</svg>';
}

function linkMatrixMarkup(nodes,links) {
  const model=matrixOrder(nodes,links),n=model.order.length;
  const density=n>1?model.total/(n*(n-1))*100:0;
  const legend=Object.keys(model.counts).sort((a,b)=>matrixRankOf(a)-matrixRankOf(b)).map(k=>'<span><i class="matrix-swatch '+esc(k)+'"></i>'+esc(matrixLinkName(k))+' <b>'+model.counts[k]+'</b></span>').join('');
  return '<section class="link-matrix" aria-label="Link matrix"><div class="matrix-summary"><span><b>'+model.total+'</b> saved links between <b>'+n+'</b> records</span><span>Density <b>'+(density<10?density.toFixed(1):Math.round(density))+'%</b></span><span><b>'+model.isolated+'</b> with no links</span><span class="matrix-legend">'+legend+'</span></div>'+
    '<div class="matrix-scroll" tabindex="-1"></div><p class="matrix-readout" aria-live="polite">'+(n?'Point at a cell to read it. Each row links to the columns it fills.':'No records in this view.')+'</p></section>';
}

let matrixResize;
function placeLinkMatrix() {
  const box=document.querySelector('.link-matrix'),stage=document.querySelector('.network-stage');
  if(!box||!stage)return;
  const context=stage.querySelector('.network-context'),footer=stage.querySelector('.network-footer');
  const s=stage.getBoundingClientRect();
  const top=Math.round((context?context.getBoundingClientRect().bottom-s.top:24)+10);
  const footerTop=footer&&footer.getBoundingClientRect().height?footer.getBoundingClientRect().top:s.bottom-48;
  const bottom=Math.max(Math.round(s.bottom-footerTop+8),innerWidth<=760?76:0);
  box.style.top=top+'px';box.style.bottom=bottom+'px';
  const {nodes,links}=networkData(),model=matrixOrder(nodes,links);
  const scroll=box.querySelector('.matrix-scroll');
  const r=scroll.getBoundingClientRect();
  if(!model.order.length){scroll.innerHTML='';return}
  scroll.innerHTML=matrixSvg(model,r.width,r.height);
  box.__matrix=model;
  const svg=scroll.querySelector('.matrix-svg');
  if(svg?.classList.contains('is-entering'))setTimeout(()=>svg.classList.remove('is-entering'),900);
  matrixResize?.disconnect();
  if(typeof ResizeObserver==='function'){
    let last=[Math.round(r.width),Math.round(r.height)];
    matrixResize=new ResizeObserver(()=>{
      if(!box.isConnected){matrixResize.disconnect();return}
      const now=scroll.getBoundingClientRect(),size=[Math.round(now.width),Math.round(now.height)];
      if(Math.abs(size[0]-last[0])<24&&Math.abs(size[1]-last[1])<24)return;
      last=size;
      const svg=matrixSvg(box.__matrix,now.width,now.height);
      scroll.innerHTML=svg.replace(' is-entering','');
    });
    matrixResize.observe(stage);
  }
}

function matrixReadout(box,i,j) {
  const model=box.__matrix,svg=box.querySelector('.matrix-svg'),out=box.querySelector('.matrix-readout');
  if(!model||!svg||!out)return;
  const rowBand=svg.querySelector('.matrix-row-band'),colBand=svg.querySelector('.matrix-col-band');
  svg.querySelectorAll('.is-lit').forEach(e=>e.classList.remove('is-lit'));
  if(i==null){rowBand.setAttribute('visibility','hidden');colBand.setAttribute('visibility','hidden');out.textContent='Point at a cell to read it. Each row links to the columns it fills.';return}
  const c=parseFloat(svg.style.getPropertyValue('--cell')),hit=svg.querySelector('.matrix-hit');
  const x0=+hit.getAttribute('x'),y0=+hit.getAttribute('y');
  rowBand.setAttribute('y',String(y0+i*c));rowBand.setAttribute('visibility','visible');
  if(j==null)colBand.setAttribute('visibility','hidden');
  else{colBand.setAttribute('x',String(x0+j*c));colBand.setAttribute('visibility','visible')}
  svg.querySelector('[data-matrix-row="'+i+'"]')?.classList.add('is-lit');
  if(j!=null)svg.querySelector('[data-matrix-col="'+j+'"]')?.classList.add('is-lit');
  const a=model.order[i],name=o=>String(o.name).replace(/\.md$/i,'');
  if(j==null){out.textContent=name(a)+': '+model.out.get(a.id)+' links out, '+model.into.get(a.id)+' links in.';return}
  const b=model.order[j];
  if(i===j){out.textContent=name(a)+' against itself.';return}
  const there=model.cells.get(a.id+'\u0000'+b.id),back=model.cells.get(b.id+'\u0000'+a.id);
  const words=k=>k.map(x=>matrixLinkName(x).toLowerCase()).join(' and ');
  out.textContent=there?name(a)+' links to '+name(b)+' ('+words(there)+').'+(back?' It also links back ('+words(back)+').':'')
    :'No saved link from '+name(a)+' to '+name(b)+'.'+(back?' '+name(b)+' links to '+name(a)+' ('+words(back)+').':'');
}

document.addEventListener('pointermove',e=>{
  const box=e.target.closest?.('.link-matrix');if(!box)return;
  const svg=box.querySelector('.matrix-svg');if(!svg)return;
  const hit=svg.querySelector('.matrix-hit'),label=e.target.closest('[data-matrix-row],[data-matrix-col]');
  const c=parseFloat(svg.style.getPropertyValue('--cell')),n=box.__matrix?.order.length||0;
  if(label){const i=+(label.dataset.matrixRow??label.dataset.matrixCol);matrixReadout(box,i,null);return}
  if(e.target!==hit){matrixReadout(box,null,null);return}
  const r=hit.getBoundingClientRect(),j=Math.floor((e.clientX-r.left)/c),i=Math.floor((e.clientY-r.top)/c);
  if(i<0||j<0||i>=n||j>=n){matrixReadout(box,null,null);return}
  matrixReadout(box,i,j);
});
document.addEventListener('pointerleave',e=>{if(e.target?.classList?.contains('link-matrix'))matrixReadout(e.target,null,null)},true);
document.addEventListener('click',e=>{
  const hit=e.target.closest?.('.matrix-hit');if(!hit)return;
  const box=hit.closest('.link-matrix'),svg=box?.querySelector('.matrix-svg'),model=box?.__matrix;if(!model)return;
  const c=parseFloat(svg.style.getPropertyValue('--cell')),r=hit.getBoundingClientRect();
  const i=Math.floor((e.clientY-r.top)/c),j=Math.floor((e.clientX-r.left)/c),at=i+','+j;
  // A touch has no hover: the first tap reads the cell, a second tap on it opens the row's record.
  if(e.pointerType==='touch'&&box.__read!==at){box.__read=at;matrixReadout(box,i,j);return}
  const row=model.order[i];if(row)networkAction('open',row.id).catch(report);
});
document.addEventListener('keydown',e=>{
  const label=e.target.closest?.('.matrix-svg [data-network]');
  if(!label||(e.key!=='Enter'&&e.key!==' '))return;
  e.preventDefault();networkAction('open',label.dataset.key).catch(report);
});
document.addEventListener('focusin',e=>{
  const label=e.target.closest?.('.matrix-svg [data-matrix-row]');if(!label)return;
  matrixReadout(label.closest('.link-matrix'),+label.dataset.matrixRow,null);
});
