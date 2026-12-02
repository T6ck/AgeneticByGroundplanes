'use strict';
function navigateDialog(){modal('Navigate','<span class="section-kicker">AGENETIC / YOUR WORKSPACE</span><div class="destination-list">'+[['workspace','Workspace','Notes, agents and connected work'],['models','Models','Browse Hugging Face or use a local GGUF'],['desk','Research','Ongoing tasks, results and updates'],['about','About Agenetic','Version, support and commercial use'],['review','Review queue','Drafts, missing evidence and changed sources'],['research','Compare sources','Review selected excerpts in three passes'],['summary','Summarize','Turn connected sections into a plain-language draft'],['tools','MCP tools','Inspect and run explicitly allowed tools'],['backup','Backup & restore','Move or recover your complete local vault'],['community','Community','Share only what you review'],['releases','Releases','Check for updates and read patch notes']].map(([id,title,copy])=>'<button data-destination="'+id+'"><strong>'+title+'</strong><span>'+copy+'</span>'+lineIcon('arrow')+'</button>').join('')+'</div><button data-setup-reopen>Revisit setup guide</button><p class="navigation-hint">Ctrl / ⌘ K to find notes. Esc to close a panel.</p>')}
// Between phone width and 760px (the smallest desktop window) the explorer
// floats over the graph and would cover its controls, so there it starts closed
// and opens when asked for. That choice lasts until the window is widened; the
// saved choice still decides wider windows. At phone width the explorer is a
// sheet with its own switch (workbench.js), so the hiding attribute is left off.
const explorerNarrow=typeof matchMedia==='function'?matchMedia('(max-width:760px)'):{matches:false};
const explorerPhone=typeof matchMedia==='function'?matchMedia('(max-width:600px)'):{matches:false};
let explorerDrawer=false;
function explorerHidden(){
 if(explorerPhone.matches)return document.documentElement.dataset.mobileExplorer!=='open';
 return explorerNarrow.matches?!explorerDrawer:!!appearance().explorerCollapsed;
}
function paintExplorer(){
 const hidden=explorerHidden(),button=document.querySelector('[data-explorer-toggle]');
 document.documentElement.dataset.explorerCollapsed=String(!explorerPhone.matches&&hidden);
 if(button){button.setAttribute('aria-label',hidden?'Expand explorer':'Collapse explorer');button.setAttribute('aria-expanded',String(!hidden))}
}
for(const width of [explorerNarrow,explorerPhone])width.addEventListener?.('change',()=>{explorerDrawer=false;paintExplorer();if(inNetwork()&&typeof fitNetwork==='function')fitNetwork()});
function enhanceNavigation(){document.documentElement.dataset.explorerCollapsed=String(!explorerPhone.matches&&explorerHidden());const host=document.querySelector('.family-header');if(host&&!host.querySelector('[data-navigate]'))host.insertAdjacentHTML('afterbegin',(inNetwork()?'<button data-explorer-toggle class="explorer-toggle" aria-label="'+(explorerHidden()?'Expand explorer':'Collapse explorer')+'" aria-expanded="'+(!explorerHidden())+'" aria-controls="graph-explorer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg></button>':'')+'<button data-navigate class="navigate-trigger" title="Navigate Agenetic">'+lineIcon('menu')+'<span>Navigate</span></button>');if(page==='Models'){document.body.classList.add('model-library-page');const main=$('#content');if(!main.querySelector('.library-navigation'))main.insertAdjacentHTML('afterbegin','<nav class="library-navigation" aria-label="Agenetic navigation"><button data-destination="workspace">'+brandMark()+'<strong>Agenetic</strong><small>by Groundplanes</small></button><div><button data-navigate>Navigate</button><button data-destination="workspace">Back to workspace</button><button data-destination="backup">Backup</button></div></nav>')}else document.body.classList.remove('model-library-page');}
const navigationRender=render;render=function(){navigationRender();enhanceNavigation()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-navigate],[data-destination]');if(!b)return;(async()=>{if(b.hasAttribute('data-navigate'))return navigateDialog();if(typeof projectLeave==='function')await projectLeave();if(!await saveEditor())return;$('#dialog').close();switch(b.dataset.destination){case 'desk':page='Research';render();break;case 'about':aboutAgenetic();break;case 'workspace':page='Workspace';swapView(render);break;case 'graph':page='Graph';activeSpace().viewMode='graph';swapView(render);break;case 'models':page='Models';render();break;case 'review':reviewQueueDialog();break;case 'research':cycleDialog();break;case 'summary':summaryDialog();break;case 'tools':mcpDialog();break;case 'backup':recoveryDialog();break;case 'releases':desktopStatus();break;case 'community':page='Community';render();await loadCommunity();break}})().catch(report)});

async function setExplorerCollapsed(collapsed) {
 if(explorerPhone.matches){document.documentElement.dataset.mobileExplorer=collapsed?'closed':'open';paintExplorer();return true}
 if(explorerNarrow.matches){explorerDrawer=!collapsed;paintExplorer();return true}
 const preferences=appearance(),previous=preferences.explorerCollapsed;
 if (!!previous===collapsed) return true;
 if(studio.dirty&&!await saveEditor())return false;
 preferences.explorerCollapsed=collapsed;
 try {await save();}
 catch (error) {preferences.explorerCollapsed=previous;report(error);return false;}
 render();
 if (inNetwork()) fitNetwork();
 return true;
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-explorer-toggle]');
 if(!button || !inNetwork())return;
 button.disabled=true;
 try {
  if(await setExplorerCollapsed(!explorerHidden()))document.querySelector('[data-explorer-toggle]')?.focus({preventScroll:true});
 } finally {button.disabled=false;}
});
// The floating explorer gets out of the way once it has done its job: after a
// record is opened from it, and on Escape.
document.addEventListener('click',event=>{
 if(explorerNarrow.matches&&explorerDrawer&&event.target.closest?.('.knowledge-explorer [data-network="open"]'))setTimeout(()=>setExplorerCollapsed(true),0);
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||!explorerNarrow.matches||!explorerDrawer||document.querySelector('dialog[open]'))return;
 setExplorerCollapsed(true);document.querySelector('[data-explorer-toggle]')?.focus({preventScroll:true});
});
function swapView(change){(typeof viewTransition==='function'?viewTransition:f=>f())(change)}
