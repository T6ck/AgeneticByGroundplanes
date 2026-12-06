'use strict';

function workspaceFiles(){
 return spaceNodes().filter(n=>n.kind==='file');
}
function workspaceReading(){
 const space=activeSpace(),files=workspaceFiles();
 const state=space.reading??={};
 const primary=files.find(f=>f.id===state.primary)||files[0];
 const beside=files.find(f=>f.id===state.beside&&f.id!==primary?.id);
 return {files,state,primary,beside};
}
function sessionPosition(file){
 return 'agenetic:reading:'+JSON.stringify([data.profile?.id,activeSpace().id,file.id]);
}
function tabularPreview(file){
 if(!/\.(csv|tsv)$/i.test(file.name)||!file.text||file.text.includes('"'))return '';
 const delimiter=/\.tsv$/i.test(file.name)?'\t':',';
 const rows=file.text.trimEnd().split(/\r?\n/).map(row=>row.split(delimiter));
 if(rows.length<2||rows[0].length<2||rows[0].length>16||rows.some(row=>row.length!==rows[0].length))return '';
 const cells=(row,tag)=>'<tr>'+row.map(value=>'<'+tag+'>'+esc(value)+'</'+tag+'>').join('')+'</tr>';
 return '<div class="reading-table"><table><thead>'+cells(rows[0],'th')+'</thead><tbody>'+rows.slice(1,61).map(row=>cells(row,'td')).join('')+'</tbody></table></div>'+
 (rows.length>61?'<details><summary>Read all '+(rows.length-1)+' rows</summary><pre>'+esc(file.text)+'</pre></details>':'');
}
// How a file relates to another, in words: a finding cites its evidence; a
// source is evidence for a finding; anything else is a plain link.
function readingRelation(file,other){
 const l=data.links.find(l=>(l.from===file.id&&l.to===other.id)||(l.from===other.id&&l.to===file.id));
 if(!l)return 'Linked';
 if(l.type==='evidence')return l.to===file.id?'Evidence':'Evidence for';
 if(l.type==='supplies-context')return l.from===file.id?'Input to':'Input';
 return l.from===file.id?'Links to':'Linked from';
}
function findingSources(file){
 return data.links.filter(l=>l.type==='evidence'&&l.to===file.id).map(l=>data.files.find(f=>f.id===l.from)).filter(Boolean);
}
function sourcePage(file,secondary,links,files){
 const related=new Set(links.flatMap(l=>l.from===file.id?[l.to]:l.to===file.id?[l.from]:[]));
 const references=files.filter(f=>related.has(f.id)&&f.id!==file.id);
 const evidence=findingSources(file);
 let draft=false;try{draft=!!localStorage.getItem(sessionPosition(file)+':draft');}catch{}
 const text=file.text||'',words=text.trim()?text.trim().split(/\s+/).length:0;
 const table=tabularPreview(file);
 const measure=table?(text.trimEnd().split('\n').length-1)+' rows':words.toLocaleString()+' words';
 const label=(table?'Table':'')||productionRole(file.name)||(file.research?'Research note':file.pdfIndex?'PDF':'Document');
 return '<article class="reading-page" data-source-id="'+esc(file.id)+'"><header><small>'+esc(label)+'</small>'+
 (secondary?'<button data-reading="unpin">Close comparison</button>':'<span></span>')+'</header>'+
 '<h1>'+esc(file.name)+'</h1><div class="reading-meta">'+measure+(secondary?' · Comparison':'')+'</div>'+
 '<div class="reading-text">'+(text?table||readerPassageHtml(file,true):file.size?'Original file available below.':'This note is empty.')+'</div>'+
 '<div class="reading-actions">'+(!secondary&&typeof file.text==='string'&&!file.research?'<button data-reading="edit">'+(draft?'Continue draft':'Edit text')+'</button>':'')+
 '<button data-reader-original="'+esc(file.id)+'">Download source</button></div>'+
 (evidence.length>1&&!secondary?'<section class="reading-evidence"><h2>Evidence for this finding</h2><p>'+evidence.map(f=>'<b>'+esc(f.name)+'</b>').join(' and ')+'</p><div class="reading-evidence-actions"><button class="primary" data-reading="evidence" data-id="'+esc(file.id)+'">Read the evidence side by side</button><button data-fieldwork="claim" data-id="'+esc(file.id)+'">Check it as a claim</button></div></section>':'')+
 (references.length?'<section class="reading-related"><h2>Connected files</h2>'+references.map(f=>'<button data-reading="beside" data-id="'+esc(f.id)+'"><small>'+esc(readingRelation(file,f))+'</small>'+esc(f.name)+'</button>').join('')+'</section>':'')+'</article>';
}
function renderSourceWorkspace(){
 ensureStudio();applyAppearance();
 const {files,primary,beside}=workspaceReading(),space=activeSpace(),host=$('#content');
 document.body.classList.remove('mindspace','knowledge-mode','studio','immersive','model-library-page');
 const links=studioLinks();
 const options=(omit)=>files.filter(f=>f.id!==omit).map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>').join('');
 // The same bar as Graph: brand, workspace, the Files/Graph switch, then
 // quiet actions. Before, Files had its own row of outlined buttons and
 // moving to Graph felt like opening a different program.
 host.innerHTML='<main class="reading-workspace"><header class="reading-bar"><b class="reading-brand">'+brandMark()+'<span>Agenetic<small>by Groundplanes</small></span></b><button class="reading-space" data-command="spaces">'+lineIcon('folder')+'<span>'+esc(space.name)+'</span>'+lineIcon('chevron')+'</button><div class="view-switch" aria-label="Workspace view"><button type="button" data-open-notes aria-pressed="false">'+lineIcon('note')+'Notes</button><button type="button" class="active" aria-pressed="true">'+lineIcon('library')+'Files</button><button type="button" data-reading="map" aria-pressed="false">'+lineIcon('graph')+'Graph</button><button type="button" data-open-research aria-pressed="false">'+lineIcon('review')+'Research</button></div><nav><button data-reading="import">Import</button><button data-navigate>Navigate</button><button data-global-appearance>Appearance</button><button data-profiles>Profiles</button></nav></header>'+
 '<div class="reading-layout"><aside class="reading-library"><header><h2>Files</h2><small>'+files.length+'</small></header><input type="search" id="reading-search" aria-label="Find a file" placeholder="Find a file">'+
 '<div class="reading-list">'+files.map(f=>'<button data-reading="open" data-id="'+esc(f.id)+'" aria-current="'+(f.id===primary?.id)+'">'+esc(f.name)+'</button>').join('')+'</div><div class="reading-library-actions"><button data-reading="import">Import files</button><button data-reading="note">Write a note</button></div></aside>'+
 '<section class="reading-desk"><div class="reading-toolbar"><label>Open file <select id="reading-primary">'+options()+'</select></label>'+
 (files.length>1?'<label>Read alongside <select id="reading-beside"><option value="">Choose a file</option>'+options(primary?.id)+'</select></label>':'')+
 (primary?'<button data-reading="finding">Add linked note</button>':'')+'</div><div class="reading-pages" data-split="'+!!beside+'">'+
 (primary?sourcePage(primary,false,links,files):'<section class="reading-empty"><h1>'+esc(space.name)+'</h1><p>Open a file or start with a note.</p><button data-reading="import">Import files</button> <button data-reading="note">Write a note</button></section>')+
 (beside?sourcePage(beside,true,links,files):'')+'</div></section></div>'+appearancePanel()+'</main>';
 if(primary)$('#reading-primary').value=primary.id;
 if(beside)$('#reading-beside').value=beside.id;
 for(const article of host.querySelectorAll('.reading-page')){
  const key=sessionPosition({id:article.dataset.sourceId});
  try{article.scrollTop=Number(localStorage.getItem(key))||0;}catch{}
  article.addEventListener('scroll',()=>{try{localStorage.setItem(key,String(article.scrollTop));}catch{}},{passive:true});
 }
}
const otherWorkspaceRender=render;
render=function(){
 if(page==='Workspace'){renderSourceWorkspace();return;}
 otherWorkspaceRender();
};
// Files and Graph cross-fade with a slight rise instead of swapping in one
// frame. Uses the browser's view transitions where they exist; anywhere
// else, or with reduced motion, it is the plain swap it always was.
function viewTransition(change){
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){change();return;}
 document.startViewTransition(change);
}
async function readingAction(action,id){
 if(!await saveEditor())return;
 const {files,state,primary,beside}=workspaceReading();
 if(action==='map'){page='Graph';activeSpace().viewMode='graph';studio.inspector=false;studio.selected.clear();viewTransition(render);return;}
 if(action==='import'){workflowFilePicker();return;}
 if(action==='home'){page='Workspace';viewTransition(render);return;}
 if(action==='evidence'){
  // Back from a finding to the two files it was written from, side by side.
  const finding=files.find(f=>f.id===id),sources=finding?findingSources(finding).filter(f=>files.some(x=>x.id===f.id)):[];
  if(!sources.length)return;
  const before={...state};state.primary=sources[0].id;state.beside=sources[1]?.id||'';state.from=finding.id;
  try{await save();}catch(error){activeSpace().reading=before;throw error;}
  page='Workspace';viewTransition(render);return;
 }
 if(action==='open'||action==='beside'||action==='unpin'){
  if(id&&!files.some(f=>f.id===id))return;
  const before={...state};
  if(action==='open'){
   if(id===beside?.id)state.beside=primary.id;
   state.primary=id;
  }else state.beside=id||'';
  try{await save();}catch(error){activeSpace().reading=before;throw error;}
  render();return;
 }
 if(action==='edit'&&primary&&typeof primary.text==='string'&&!primary.research){
  modal(primary.name,'<form id="reading-editor"><label class="field">Title<input name="name" required maxlength="120"></label><label class="field">Text<textarea name="text" rows="14"></textarea></label><p role="status"></p><button class="primary">Save and return</button></form>');
  const form=$('#reading-editor'),key=sessionPosition(primary)+':draft';
  let draft;try{draft=JSON.parse(localStorage.getItem(key));}catch{}
  form.elements.name.value=draft?.name??primary.name;form.elements.text.value=draft?.text??primary.text;
  form.oninput=()=>{try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(new FormData(form))));form.querySelector('p').textContent='Draft saved on this device';}catch{form.querySelector('p').textContent='Draft storage is full. Use Save and return.';}};
  form.onsubmit=async e=>{e.preventDefault();const name=form.elements.name.value.trim();if(!name)return;
   const target=data.files.find(f=>f.id===primary.id);
   if(!target||target.research)return;
   const values={name,text:form.elements.text.value};values.size=new Blob([values.text]).size;
   if(await change(()=>Object.assign(target,values))){try{localStorage.removeItem(key);}catch{}$('#dialog').close();}
  };return;
 }
 if(action==='note'||action==='finding'){
  const selectedText=String(window.getSelection()||'').trim();
  const linked=action==='finding'?[primary,beside].filter(Boolean):[];
  modal(action==='finding'?'Linked note':'New note','<form id="reading-note">'+(linked.length?'<p class="reading-note-links">Saved as a finding with links to '+linked.map(f=>'<b>'+esc(f.name)+'</b>').join(' and ')+'. You can return to '+(linked.length>1?'both':'it')+' from the note.</p>':'')+'<label class="field">Title<input name="name" maxlength="120" required autofocus></label><label class="field">Note<textarea name="text" rows="7"></textarea></label><button class="primary">Save note</button></form>');
  const form=$('#reading-note');if(selectedText)form.elements.text.value=selectedText;
  form.onsubmit=async e=>{e.preventDefault();const name=form.elements.name.value.trim();if(!name)return;
   const text=form.elements.text.value,id=crypto.randomUUID();
   if(await change(()=>{data.files.push({id,name,text,size:new Blob([text]).size,...(action==='finding'?{role:'finding'}:{})});activeSpace().members.push(id);const current=activeSpace().reading;current.primary=id;
    // The finding opens beside the file you were reading, and both sources are a click away from it.
    current.beside=action==='finding'?(beside||primary)?.id:'';
    if(action==='finding')for(const source of linked)data.links.push({from:source.id,to:id,type:'evidence'});
   }))$('#dialog').close();
  };
 }
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-reading]');
 if(b)readingAction(b.dataset.reading,b.dataset.id).catch(report);

});
document.addEventListener('change',event=>{
 if(event.target.id==='reading-primary'||event.target.id==='reading-beside')readingAction(event.target.id==='reading-primary'?'open':'beside',event.target.value).catch(report);
});
document.addEventListener('input',event=>{
 if(event.target.id==='reading-search')for(const b of document.querySelectorAll('.reading-list button'))b.hidden=!b.textContent.toLowerCase().includes(event.target.value.toLowerCase());
});
