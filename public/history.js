// ════════════════════════════════════════════════════════════════════
// WORKSPACE HISTORY
// A workspace changes a little every day and nobody remembers what it
// looked like last week. Agenetic keeps checkpoints of each workspace:
// which records it held, what they were called, and which links joined
// them. One is taken automatically the first time a workspace is opened
// each day, and you can save one yourself with a name ("before the
// interviews"). Changes compares now with any checkpoint and lights up
// what is new on the map.
//
// Checkpoints hold record ids, names, kinds and links only, never note
// text or files. They live in data.history, keyed by workspace, apart
// from the workspace itself, so sharing or exporting a workspace never
// carries its history (or the names of records you deleted) with it.
// ════════════════════════════════════════════════════════════════════
const HISTORY_LIMIT=24, HISTORY_DAY=20*3600e3;
let historyChanges=null;   // {since, added:Set, linked:Set(ids), links:Set('a>b')} while shown on the map

function historyFor(space=activeSpace()){data.history??={};return (data.history[space.id]??=[])}
function linkKey(a,b){return a<b?a+'>'+b:b+'>'+a}
function workspacePicture(){
  const records={};
  for(const n of spaceNodes())records[n.id]=[String(n.name||'').replace(/\.md$/i,'').slice(0,80),n.kind];
  const keep=new Set(Object.keys(records));
  const links=[...new Set(studioLinks().filter(l=>l.from!==l.to&&keep.has(l.from)&&keep.has(l.to)).map(l=>linkKey(l.from,l.to)))].sort();
  return {at:Date.now(),records,links};
}
function samePicture(a,b){
  const ka=Object.keys(a.records),kb=Object.keys(b.records);
  if(ka.length!==kb.length||a.links.length!==b.links.length)return false;
  for(const k of ka)if(!b.records[k]||b.records[k][0]!==a.records[k][0])return false;
  return a.links.every((l,i)=>l===b.links[i]);
}
async function takeCheckpoint(label='',auto=false){
  const list=historyFor(),pic={...workspacePicture(),label:String(label||'').trim().slice(0,60),auto};
  const last=list.at(-1);
  // Nothing changed since the last one: keep one checkpoint, not two.
  if(last&&samePicture(last,pic)){
    if(!auto&&pic.label){last.label=pic.label;last.auto=false;await save()}
    return last;
  }
  list.push(pic);
  // Over the limit, automatic checkpoints go first; named ones stay.
  while(list.length>HISTORY_LIMIT){const i=list.findIndex(x=>x.auto);list.splice(i>=0?i:0,1)}
  await save();
  return pic;
}
async function autoCheckpoint(){
  if(!data?.spaces||typeof activeSpace!=='function')return;
  const last=historyFor().at(-1);
  if(!last||Date.now()-last.at>HISTORY_DAY)await takeCheckpoint('',true).catch(()=>{});
}
function compareWith(old){
  const now=workspacePicture();
  const added=Object.keys(now.records).filter(id=>!(id in old.records));
  const removed=Object.keys(old.records).filter(id=>!(id in now.records));
  const renamed=Object.keys(now.records).filter(id=>id in old.records&&old.records[id][0]!==now.records[id][0]);
  const was=new Set(old.links),is=new Set(now.links);
  return {now,old,added,removed,renamed,linked:now.links.filter(k=>!was.has(k)),unlinked:old.links.filter(k=>!is.has(k))};
}
function historyWhen(t){
  const d=new Date(t),days=Math.floor((Date.now()-t)/864e5);
  const time=d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
  return days<1&&new Date().getDate()===d.getDate()?'Today, '+time:days<2?'Yesterday, '+time:d.toLocaleDateString(undefined,{month:'short',day:'numeric'})+', '+time;
}

function historyButton(){
  setTimeout(autoCheckpoint,0);   // switching workspace counts as opening it
  const on=historyChanges&&historyChanges.space===activeSpace().id;
  return '<button type="button" class="changes-entry'+(on?' active':'')+'" data-history-open aria-haspopup="dialog">Changes'+(on?'<span class="changes-count" aria-label="'+historyChanges.count+' changes shown">'+historyChanges.count+'</span>':'')+'</button>';
}

function historyDialog(selected){
  const list=historyFor(),now=workspacePicture();
  if(!list.length){
    modal('Changes','<p class="history-lead">No checkpoints for this workspace yet. A checkpoint records which records and links exist right now, so you can see later what changed.</p>'+
      '<form class="history-save" data-history-form><label class="field">Name it (optional)<input name="label" maxlength="60" placeholder="e.g. Before the interviews"></label><button class="primary" type="submit">Save a checkpoint</button></form>');
    return;
  }
  // Compare with the newest checkpoint that differs from now, unless one was picked.
  const pick=selected!=null?list[selected]:[...list].reverse().find(p=>!samePicture(p,now))||list.at(-1);
  const index=list.indexOf(pick),c=compareWith(pick);
  const name=(pic,id)=>esc((pic.records[id]||['(unnamed)'])[0]);
  const linkName=(pic,k)=>{const [a,b]=k.split('>');return name(pic,a)+' <span aria-hidden="true">↔</span><span class="sr-only"> and </span> '+name(pic,b)};
  const section=(title,rows,cls)=>rows.length?'<section class="history-group '+cls+'"><h3>'+title+'<span>'+rows.length+'</span></h3><ul>'+rows.slice(0,60).join('')+'</ul>'+(rows.length>60?'<p class="history-more">and '+(rows.length-60)+' more</p>':'')+'</section>':'';
  const total=c.added.length+c.removed.length+c.renamed.length+c.linked.length+c.unlinked.length;
  const options=list.map((p,i)=>'<option value="'+i+'"'+(i===index?' selected':'')+'>'+esc(historyWhen(p.at))+(p.label?' · '+esc(p.label):p.auto?' · daily':'')+'</option>').reverse().join('');
  modal('Changes',
    '<div class="history-head"><label class="field">Compare now with<select data-history-pick>'+options+'</select></label></div>'+
    (total?'<p class="history-summary">'+[
      c.added.length&&'<b>'+c.added.length+'</b> new record'+(c.added.length===1?'':'s'),
      c.removed.length&&'<b>'+c.removed.length+'</b> removed',
      c.renamed.length&&'<b>'+c.renamed.length+'</b> renamed',
      c.linked.length&&'<b>'+c.linked.length+'</b> new link'+(c.linked.length===1?'':'s'),
      c.unlinked.length&&'<b>'+c.unlinked.length+'</b> link'+(c.unlinked.length===1?'':'s')+' removed'].filter(Boolean).join(' · ')+'</p>'
      :'<p class="history-summary">Nothing has changed since this checkpoint.</p>')+
    section('New records',c.added.map(id=>'<li><button type="button" data-history-focus="'+esc(id)+'">'+name(c.now,id)+'</button></li>'),'is-added')+
    section('Renamed',c.renamed.map(id=>'<li><s>'+name(c.old,id)+'</s> → '+name(c.now,id)+'</li>'),'is-renamed')+
    section('New links',c.linked.map(k=>'<li>'+linkName(c.now,k)+'</li>'),'is-linked')+
    section('Removed records',c.removed.map(id=>'<li><s>'+name(c.old,id)+'</s></li>'),'is-removed')+
    section('Links removed',c.unlinked.map(k=>'<li><s>'+linkName(c.old,k)+'</s></li>'),'is-unlinked')+
    '<div class="history-actions">'+
      (c.added.length||c.linked.length?'<button class="primary" type="button" data-history-show="'+index+'">Show on the map</button>':'')+
      (historyChanges?'<button type="button" data-history-clear>Stop showing changes</button>':'')+
    '</div>'+
    '<form class="history-save" data-history-form><label class="field">Save the workspace as it is now<input name="label" maxlength="60" placeholder="Name it (optional)"></label><button type="submit">Save a checkpoint</button></form>'+
    '<p class="history-note">Checkpoints keep record names and links only, never note text or files. They stay on this device and are not included when you share or export a workspace. The last '+HISTORY_LIMIT+' are kept; named ones are kept longest.</p>');
}

function showChanges(index){
  const pick=historyFor()[index];if(!pick)return;
  const c=compareWith(pick),linkedIds=new Set(c.linked.flatMap(k=>k.split('>')));
  historyChanges={space:activeSpace().id,since:pick.at,added:new Set(c.added),linked:linkedIds,links:new Set(c.linked),count:c.added.length+c.linked.length};
  $('#dialog').close();
  if(page!=='Graph'){page='Graph';activeSpace().viewMode='graph'}
  render();
}
function paintChanges(){
  const svg=document.querySelector('.knowledge-svg');if(!svg)return;
  const on=historyChanges&&historyChanges.space===activeSpace().id;
  svg.classList.toggle('has-changes',!!on);
  for(const g of svg.querySelectorAll('[data-knowledge-node]')){
    const id=g.dataset.knowledgeNode;
    g.classList.toggle('change-new',!!on&&historyChanges.added.has(id));
    g.classList.toggle('change-touched',!!on&&!historyChanges.added.has(id)&&historyChanges.linked.has(id));
  }
  for(const e of svg.querySelectorAll('.knowledge-edge[data-source]'))
    e.classList.toggle('change-link',!!on&&historyChanges.links.has(linkKey(e.dataset.source,e.dataset.target)));
}

document.addEventListener('click',e=>{
  const t=e.target.closest?.('[data-history-open],[data-history-show],[data-history-clear],[data-history-focus]');if(!t)return;
  if(t.hasAttribute('data-history-open'))return historyDialog();
  if(t.hasAttribute('data-history-show'))return showChanges(+t.dataset.historyShow);
  if(t.hasAttribute('data-history-clear')){historyChanges=null;$('#dialog').close();render();return}
  if(t.hasAttribute('data-history-focus')){$('#dialog').close();page='Graph';activeSpace().viewMode='graph';networkAction('focus',t.dataset.historyFocus).catch(report)}
});
document.addEventListener('change',e=>{if(e.target.matches?.('[data-history-pick]'))historyDialog(+e.target.value)});
document.addEventListener('submit',e=>{
  const f=e.target.closest?.('[data-history-form]');if(!f)return;e.preventDefault();
  takeCheckpoint(new FormData(f).get('label')||'',false).then(()=>{historyDialog();toast('Checkpoint saved')}).catch(report);
});
// Paint after every render of the graph, whichever script rendered it.
new MutationObserver(()=>{if(historyChanges)requestAnimationFrame(paintChanges)}).observe(document.documentElement,{childList:true,subtree:true});
// One automatic checkpoint a day per workspace, a little after opening.
setTimeout(()=>autoCheckpoint(),4000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')autoCheckpoint()});
