// The graph reading. It counts what the graph on screen holds: every record
// and every link between them, read from the drawing itself, so it can never
// disagree with what is shown. It adds a panel and changes nothing else.
(function(){
  const KEY='agenetic-reading-open';
  let last='';
  // closed until asked for: open, it sits over the corner of the graph
  const isOpen=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}};
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function measure(stage){
    const nodes=[...stage.querySelectorAll('.knowledge-node[data-knowledge-node]')].map(n=>{
      const label=(n.getAttribute('aria-label')||'').replace(/^Open\s+/,''),cut=label.lastIndexOf(' · ');
      return {id:n.dataset.knowledgeNode,name:cut>0?label.slice(0,cut):label,type:cut>0?label.slice(cut+3):'',links:0};
    });
    const by=new Map(nodes.map(n=>[n.id,n])),kinds={};let links=0;
    stage.querySelectorAll('.knowledge-edge[data-source][data-target]').forEach(e=>{
      const a=by.get(e.dataset.source),b=by.get(e.dataset.target);if(!a||!b)return;
      a.links++;b.links++;links++;const k=e.dataset.kind||'link';kinds[k]=(kinds[k]||0)+1;
    });
    nodes.sort((x,y)=>y.links-x.links||x.name.localeCompare(y.name));
    return {nodes,links,kinds};
  }
  function draw(stage){
    const m=measure(stage);if(!m.nodes.length){stage.querySelector('.graph-reading')?.remove();last='';return}
    const sig=stage.dataset.layout+'|'+m.nodes.map(n=>n.id+':'+n.links).join(',')+'|'+isOpen();
    let box=stage.querySelector(':scope > .graph-reading');
    if(box&&sig===last)return;
    last=sig;
    if(!box){box=document.createElement('aside');box.className='graph-reading';box.setAttribute('aria-label','Graph reading');stage.appendChild(box)}
    box.classList.toggle('closed',!isOpen());
    const top=Math.max(1,m.nodes[0].links),yTop=Math.max(2,Math.ceil(top/2)*2),none=m.nodes.filter(n=>!n.links).length,most=m.nodes[0];
    const kinds=Object.entries(m.kinds).sort((a,b)=>b[1]-a[1]);
    const row=(k,v)=>'<div><dt>'+esc(k)+'</dt><dd title="'+esc(v)+'">'+esc(v)+'</dd></div>';
    box.innerHTML='<div class="gr-head"><h2>Reading</h2><span class="gr-sum">'+m.nodes.length+' records, '+m.links+' links</span><button type="button" class="gr-toggle" aria-expanded="'+isOpen()+'">'+(isOpen()?'Hide':'Show')+'</button></div>'
      +'<p class="gr-out" data-idle="1"><span>Links on each record, most linked first. Point at a bar to find it.</span></p>'
      +'<div class="gr-plot"><div class="gr-y" aria-hidden="true"><span style="top:0">'+yTop+'</span><span style="top:50%">'+yTop/2+'</span><span style="top:100%">0</span></div>'
      +'<div class="gr-bars" role="img" aria-label="Links on each of '+m.nodes.length+' records. The most linked is '+esc(most.name)+' with '+most.links+'.">'
      +m.nodes.map((n,i)=>'<i data-i="'+i+'"'+(n.links?' style="height:'+Math.max(3,(n.links/yTop)*100)+'%"':' class="none"')+'></i>').join('')+'</div>'
      +'<div class="gr-x" aria-hidden="true"><span>most linked</span><span>'+m.nodes.length+' records</span></div></div>'
      +'<dl>'+row('Records',m.nodes.length)+row('Links',m.links)+row('No links',none)+row('Most linked',most.links?most.name:'none')
      +kinds.slice(0,2).map(([k,v])=>row(k[0].toUpperCase()+k.slice(1)+' links',v)).join('')+'</dl>';
    const out=box.querySelector('.gr-out'),idle=out.innerHTML;
    const mark=id=>stage.querySelectorAll('.knowledge-node[data-reading-hot]').forEach(n=>{if(n.dataset.knowledgeNode!==id)delete n.dataset.readingHot});
    const bars=box.querySelector('.gr-bars');
    bars.addEventListener('pointermove',e=>{
      const t=e.target.closest('i');if(!t)return;const n=m.nodes[+t.dataset.i];if(!n)return;
      bars.querySelectorAll('i.on').forEach(x=>x!==t&&x.classList.remove('on'));t.classList.add('on');mark(n.id);
      const g=[...stage.querySelectorAll('.knowledge-node[data-knowledge-node]')].find(x=>x.dataset.knowledgeNode===n.id);if(g)g.dataset.readingHot='1';
      out.innerHTML=esc(n.name)+'<span>  '+esc(n.type)+'  </span>'+n.links+(n.links===1?' link':' links');
    });
    bars.addEventListener('pointerleave',()=>{bars.querySelectorAll('i.on').forEach(x=>x.classList.remove('on'));mark(null);out.innerHTML=idle});
    box.querySelector('.gr-toggle').addEventListener('click',()=>{try{localStorage.setItem(KEY,isOpen()?'0':'1')}catch{};last='';draw(stage)});
  }
  let queued=false;
  function check(){queued=false;const stage=document.querySelector('.network-stage');if(stage)draw(stage);else last=''}
  new MutationObserver(list=>{
    if(queued)return;
    // the panel's own changes are not a reason to measure again
    if(list.every(r=>r.target.closest?.('.graph-reading')||(r.type==='attributes'&&r.attributeName==='data-reading-hot')))return;
    queued=true;requestAnimationFrame(check);
  }).observe(document.documentElement,{childList:true,subtree:true});
  if(document.readyState!=='loading')check();else document.addEventListener('DOMContentLoaded',check);
})();
