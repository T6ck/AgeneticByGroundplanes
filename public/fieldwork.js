'use strict';
/* ═══════════════════════════════════════════════════════════════
   FIELDWORK: reading a finding back to its evidence

   Loaded last. It adds meaning to what the older layers already draw,
   without changing their data:

   * Records say what they are: a finding saved with Add linked note is a
     Finding, a .csv or .tsv is a Table, everything else keeps its label.
   * Links say how two records relate. A finding's links to the files it
     was written from are "evidence" links, labelled "cites" on the graph
     and "Evidence" or "Evidence for" in the inspector.
   * With a record selected on Map, Flow or Freeform, each of its links is
     labelled at its midpoint, so a selection explains itself.
   * The inspector opens with one paragraph saying what the selected record
     is and how it connects, and for a finding a button that returns to
     its evidence side by side in Files.
   * The Fieldwork / Research example lives in its own workspace; the demo's home
     workspace does not list it.
   ═══════════════════════════════════════════════════════════════ */

(function(){
  const isTable=n=>/\.(csv|tsv)$/i.test(n?.name||'');
  const isFinding=n=>n?.role==='finding'||data.links.some(l=>l.type==='evidence'&&l.to===n?.id);
  const evidenceOf=id=>data.links.filter(l=>l.type==='evidence'&&l.to===id).map(l=>data.files.find(f=>f.id===l.from)).filter(Boolean);
  const findingsFrom=id=>data.links.filter(l=>l.type==='evidence'&&l.from===id).map(l=>data.files.find(f=>f.id===l.to)).filter(Boolean);
  const bare=name=>String(name||'').replace(/\.md$/i,'');

  // The demo's home workspace shows every demo record; the Fieldwork /
  // Research example belongs only to its own workspace.
  // the example vault's notes are read only in its own workspace, by agents as well as on the graph
  if(typeof workspaceSourceFiles==='function'){const baseSources=workspaceSourceFiles;workspaceSourceFiles=function(){const files=baseSources();return activeSpace()?.id==='home'?files.filter(f=>!f.example):files}}
  const baseSpaceNodes=spaceNodes;
  spaceNodes=function(){
    const list=baseSpaceNodes();
    return activeSpace().id==='home'&&data.profile?.demo?list.filter(n=>!n.example):list;
  };

  const baseLabel=objectLabel;
  objectLabel=function(n){
    if(n?.kind==='file'&&!n.research){
      if(['claim','source','passage'].includes(n.role))return n.role[0].toUpperCase()+n.role.slice(1);
      if(isFinding(n))return 'Finding';
      if(isTable(n))return 'Table';
    }
    return baseLabel(n);
  };

  const baseRelation=relationshipLabel;
  relationshipLabel=function(link,node,other){
    const full=data.links.find(l=>l.from===link.from&&l.to===link.to);
    if(full?.type==='evidence')return link.from===node.id?'Evidence for':'Evidence';
    return baseRelation(link,node,other);
  };

  // Words on a link, from the point of view of reading it left to right.
  function edgeWord(edge){
    const {source,target,kind}=edge.dataset;
    if(kind==='context')return 'read by agent';
    if(kind==='assignment')return 'assigned';
    if(kind==='model')return 'runs on';
    const l=data.links.find(l=>l.from===source&&l.to===target);
    if(l?.type==='evidence')return 'evidence';
    if(l?.type==='supplies-context')return 'input to task';
    const to=data.files.find(f=>f.id===target),from=data.files.find(f=>f.id===source);
    if(to?.research?.sources?.includes(source))return 'source';
    if(from&&to&&new RegExp('\\[\\['+bare(to.name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(\\||\\]\\])','i').test(from.text||''))return 'links to';
    return 'linked';
  }

  function labelEdges(){
    document.querySelectorAll('.fw-edge-label').forEach(el=>el.remove());
    const svg=document.querySelector('.knowledge-svg');
    if(!svg||typeof network==='undefined')return;
    if(!['map','flow','freeform','signal','atlas','clusters'].includes(network.layout))return;
    const id=studio.inspector?[...studio.selected][0]:null;
    if(!id)return;
    const edges=[...svg.querySelectorAll('.knowledge-edge')].filter(e=>e.dataset.source===id||e.dataset.target===id);
    for(const edge of edges.slice(0,12)){
      let p;
      try{
        if(edge.tagName==='line'){p={x:(+edge.getAttribute('x1')+ +edge.getAttribute('x2'))/2,y:(+edge.getAttribute('y1')+ +edge.getAttribute('y2'))/2};}
        else{const len=edge.getTotalLength();if(!len)continue;p=edge.getPointAtLength(len/2);}
      }catch{continue;}
      const t=document.createElementNS('http://www.w3.org/2000/svg','text');
      t.setAttribute('class','fw-edge-label');t.setAttribute('x',p.x);t.setAttribute('y',p.y+14);t.setAttribute('text-anchor','middle');
      t.textContent=edgeWord(edge);
      edge.parentNode.appendChild(t);
    }
  }

  function explain(){
    const el=document.querySelector('#space-inspector');
    if(!el||el.hidden)return;
    const id=[...studio.selected][0];
    const node=id&&studioNodes().find(n=>n.id===id);
    const old=el.querySelector('.fw-explain');
    if(!node){old?.remove();return;}
    if(old?.dataset.id===id&&old.dataset.sig===String(data.links.length))return;
    old?.remove();
    let html='';
    if(node.kind==='file'&&isFinding(node)){
      const ev=evidenceOf(id);
      html='<span class="fw-kind">Finding</span><p>Recorded from '+(ev.length?ev.map(f=>'<b>'+esc(f.name)+'</b>').join(' and '):'no linked files')+'. Each line on the graph marked <i>evidence</i> runs to a file it was written from.</p>'+
        (ev.length?'<div class="fw-actions"><button type="button" class="fw-primary" data-fieldwork="evidence" data-id="'+esc(id)+'">Read the evidence side by side</button><button type="button" data-fieldwork="claim" data-id="'+esc(id)+'">Check it as a claim</button></div>':'');
    }else if(node.kind==='file'&&findingsFrom(id).length){
      const fs=findingsFrom(id);
      html='<span class="fw-kind">'+(isTable(node)?'Table':'Source file')+'</span><p>Evidence for '+fs.map(f=>'<b>'+esc(bare(f.name))+'</b>').join(', ')+'.</p>'+
        '<button type="button" data-fieldwork="open-finding" data-id="'+esc(fs[0].id)+'">Open the finding</button>';
    }else if(node.kind==='file'&&!node.research){
      html='<span class="fw-kind">'+esc(objectLabel(node))+'</span><p>'+(isTable(node)?'A table you can read beside a note in Files.':'Open it in Files to read it beside another file and record a finding linked to both.')+'</p>'+
        '<button type="button" data-fieldwork="read" data-id="'+esc(id)+'">Read in Files</button>';
    }
    if(!html)return;
    const type=el.querySelector('.inspector-type');
    if(type&&node.kind==='file'){const label=objectLabel(node);if(!type.textContent.trim().endsWith(label))type.lastChild.textContent=' '+label;}
    const box=document.createElement('section');
    box.className='fw-explain';box.dataset.id=id;box.dataset.sig=String(data.links.length);box.innerHTML=html;
    const head=el.querySelector('.record-provenance')||el.querySelector('.floating-heading');
    head?head.after(box):el.prepend(box);
  }

  // A new selection keeps the records it connects to in view: when any of
  // them is off the stage, the camera glides to frame them all.
  let framed=null;
  function frameSelection(){
    const id=studio.inspector?[...studio.selected][0]:null;
    if(!id||id===framed||typeof fitNetwork!=='function'||typeof network==='undefined'||!['map','flow','freeform'].includes(network.layout))return;
    framed=id;
    // after the older layers have panned to the selection and opened the inspector
    setTimeout(()=>{if([...studio.selected][0]===id)frameNow(id);},420);
  }
  function frameNow(id){
    const stage=document.querySelector('.network-stage');if(!stage)return;
    const box=stage.getBoundingClientRect(),panel=document.querySelector('#space-inspector:not([hidden])')?.getBoundingClientRect();
    const right=panel&&panel.left>box.left+200?panel.left:box.right;
    const ids=new Set([id,...studioLinks().flatMap(l=>l.from===id?[l.to]:l.to===id?[l.from]:[])]);
    const out=[...ids].some(n=>{const r=document.querySelector('[data-knowledge-node="'+CSS.escape(n)+'"]')?.getBoundingClientRect();return r&&(r.left<box.left+8||r.right>right-8||r.top<box.top+8||r.bottom>box.bottom-60);});
    if(out)fitNetwork(ids,true);
  }

  // Reading two files side by side: rows of a table whose first cell (a time,
  // an interface) appears in the other file are marked, so the lines that
  // matter are found without counting rows.
  function markRows(){
    const pages=[...document.querySelectorAll('.reading-pages[data-split=true] .reading-page')];
    if(pages.length!==2)return;
    for(const [i,p] of pages.entries()){
      const other=pages[1-i].querySelector('.reading-text')?.innerText||'';
      for(const tr of p.querySelectorAll('.reading-table tbody tr')){
        const key=tr.cells[0]?.textContent.trim();
        const hit=!!key&&key.length>=3&&new RegExp('(^|[^0-9A-Za-z])'+key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![0-9A-Za-z])').test(other);
        if(tr.classList.contains('fw-hit')!==hit)tr.classList.toggle('fw-hit',hit);
      }
    }
  }

  let pass=0;
  function cohere(){pass=0;if(!data)return;frameSelection();labelEdges();explain();markRows();}
  new MutationObserver(muts=>{
    if(muts.every(m=>[...m.addedNodes,...m.removedNodes].every(n=>n.classList?.contains('fw-edge-label')||n.classList?.contains('fw-explain'))))return;
    if(!pass)pass=requestAnimationFrame(cohere);
  }).observe(document.documentElement,{childList:true,subtree:true});

  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-fieldwork]');if(!b)return;
    (async()=>{
      const id=b.dataset.id,act=b.dataset.fieldwork;
      if(act==='evidence'){await readingAction('evidence',id);return;}
      if(act==='claim'){
        // No model needed: a finding can be checked as a claim against the exact
        // lines of its evidence. It is a draft until you review it; Supported is
        // only ever your decision.
        const finding=data.files.find(f=>f.id===id),ev=evidenceOf(id);
        if(!finding||!ev.length)return;
        const existing=data.files.find(f=>f.research?.state==='pending'&&f.research.fromFinding===id);
        if(existing){reviewResearchDraft(existing);return;}
        let draft;
        if(await change(()=>{draft=appendResearchNode({name:'Draft · '+bare(finding.name),text:finding.text||finding.name,state:'pending',sources:ev.map(f=>f.id)});draft.research.fromFinding=id;}))reviewResearchDraft(draft);
        return;
      }
      if(act==='open-finding'){if(typeof openNetworkNode==='function')await openNetworkNode(id);return;}
      if(act==='read'){const s=activeSpace();s.reading??={};s.reading.primary=id;if(s.reading.beside===id)s.reading.beside='';await save();page='Workspace';render();}
    })().catch(report);
  });
})();
