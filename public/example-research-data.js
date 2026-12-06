/* Representative fixtures for the design prototype. Nothing here is read
   from a live account. Shapes follow the real records: Agenetic records
   (file, agent, task, model) and link kinds; Collector assets, interfaces,
   links, findings and reports; runner workflows, steps, reviews and tools. */
(function(){
let s=20261205;const R=()=>(s=(s*16807)%2147483647)/2147483647;
const pick=a=>a[Math.floor(R()*a.length)];

/* ── Agenetic: one vault, "Fieldwork / Research" ── */
const AREAS=[
 {id:'interviews',name:'Interviews',hue:'#5b9cff',hueL:'#1f5fc4'},
 {id:'literature',name:'Literature',hue:'#3fc6a0',hueL:'#0f7f62'},
 {id:'offline',name:'Offline and local storage',hue:'#e6a93c',hueL:'#9a6510'},
 {id:'trace',name:'Source traceability',hue:'#5fd0e0',hueL:'#137f8e'},
 {id:'decisions',name:'Decision records',hue:'#e07a8f',hueL:'#a83a52'},
 {id:'agents',name:'Agents and runs',hue:'#b4cf5a',hueL:'#5e7a12'},
 {id:'release',name:'Release',hue:'#d1a878',hueL:'#87602e'},
 {id:'field',name:'Field visits',hue:'#8ea4bf',hueL:'#44597a'},
 {id:'journal',name:'Daily notes',hue:'#a99be0',hueL:'#5a46a8'},
];
const people=['Mira','Leon','Sol','Ana','Tomas','Priya','Jonah','Elif','Kofi','Marta','Ravi','Ines','Hugo','Yara','Owen','Lena','Dario','Noor','Felix','Hana','Iker','Zoe','Bram','Lia','Omar','Vera','Ezra','Nia','Aiko','Basil','Cora','Dev','Emil','Fenna','Gus','Hiro','Isla','Jude','Kai','Luz','Milo','Nell','Oli','Pia','Quinn','Rhea','Sami','Tove','Uma','Vik','Wren','Xavi','Yusuf','Zara','Abel','Bea','Cyrus','Dina'];
const litA=['Offline-first','Local-first','Peer-to-peer','Conflict-free','Provenance-aware','Citation-checked','Human-reviewed','Quantized','Retrieval-grounded','Auditable'];const litB=['sync for field teams','note-taking at scale','research workflows','summaries in practice','inference on laptops','knowledge graphs','evidence review','version history','annotation tools','team vaults'];
const lit0=['Offline-first sync patterns','Local-first software','Conflict-free replicated data','Provenance in research notes','Citation integrity in LLM output','Retrieval with explicit context','Trust in automated summaries','Field notes as evidence','Small models on laptops','Quantized inference on CPU','Evaluating claim support','Hallucination audit methods','Note-taking and recall','Knowledge graphs for teams','Version history and trust','Human review in AI pipelines','Long-context failure modes','Source pinning for answers','Auditable research workflows','Annotation and highlighting'];
const topics={offline:['Local-first storage','Backup schedule','Sync without a server','Export formats','Vault folders','Conflict handling','Encryption at rest','Restore drill','Portable vault','File watcher'],
 trace:['Source traceability','Quote checks','Passage anchors','Evidence review','Unsupported claims','Citation format','Re-checking after edits','Source drift'],
 decisions:['DR-001 Local models only','DR-002 Markdown as the file format','DR-003 No telemetry','DR-004 Claims need a quote','DR-005 Runner pairing','DR-006 Review before publish','DR-007 Windows first','DR-008 Three-pass research'],
 release:['Release checklist','Release draft','Community guide','Patch notes 0.2.17','Installer signing','Update channel','Known issues','Support replies'],
 agents:['Agent operating rules','Context selection','Model setup','Runner verification','Research cycle','Prompt library','Run history','Review queue']};
const N=[],L=[];const id=()=>'n'+N.length;
const add=(name,kind,area,extra={})=>{const n={id:id(),name,kind,area,...extra};N.push(n);return n};
const link=(a,b,kind)=>{if(a&&b&&a!==b)L.push({a:a.id,b:b.id,kind})};
// hubs
const hub={};AREAS.forEach(A=>hub[A.id]=add(A.name,'file',A.id,{hub:true}));
// interviews
const iv=people.map((p,i)=>add('Interview · '+p,'file','interviews',{date:`2026-${String(7+Math.floor(i/12)).padStart(2,'0')}-${String(1+i%27).padStart(2,'0')}`}));
iv.forEach(n=>{link(n,hub.interviews,'wikilink');for(let k=0;k<2;k++)link(n,pick(iv),'wikilink')});
// literature: sources (PDFs) with passages
const lit=[...lit0];while(lit.length<80){const t=pick(litA)+' '+pick(litB)+(R()<.4?' ('+(2019+Math.floor(R()*7))+')':'');if(!lit.includes(t))lit.push(t)}
const src=lit.map(t=>add(t,'source','literature',{pages:8+Math.floor(R()*40)}));
src.forEach(n=>{link(n,hub.literature,'wikilink');link(n,pick(src),'wikilink')});
const passages=[];src.forEach(S=>{const k=3+Math.floor(R()*5);for(let j=0;j<k;j++){const p=add(`${S.name} · p.${1+Math.floor(R()*S.pages)}`,'passage','literature',{of:S.id});link(p,S,'wikilink');passages.push(p)}});
// topic notes
Object.entries(topics).forEach(([a,list])=>list.forEach(t=>{const n=add(t,'file',a);link(n,hub[a],'wikilink');link(n,pick(N.filter(x=>x.area===a&&x.kind==='file')),'wikilink');if(R()<.5)link(n,pick(iv),'wikilink')}));
// field visits
const fv=Array.from({length:160},(_,i)=>add(`Field visit ${String(i+1).padStart(2,'0')} · ${pick(['Mill Street','Harbour clinic','Northside depot','Ridgeway school','Canal works'])}`,'file','field'));
fv.forEach(n=>{link(n,hub.field,'wikilink');if(R()<.6)link(n,pick(iv),'wikilink');if(R()<.4)link(n,pick(N.filter(x=>x.area==='offline')),'wikilink')});
const dn=Array.from({length:90},(_,i)=>{const d=new Date(2026,8,6+i);return add('Daily · '+d.toISOString().slice(0,10),'file','journal')});
/* notes that quote a passage link to it */
const citing=()=>pick(R()<.5?fv:R()<.6?iv:N.filter(x=>x.kind==='file'&&!x.hub));
passages.forEach(p=>{if(R()<.75)link(citing(),p,'wikilink');if(R()<.4)link(citing(),p,'wikilink')});
dn.forEach((n,i)=>{link(n,hub.journal,'wikilink');if(i)link(n,dn[i-1],'wikilink');if(R()<.5)link(n,pick(fv),'wikilink');if(R()<.35)link(n,pick(iv),'wikilink');if(R()<.25)link(n,pick(src),'wikilink')});
// agents, models, tasks
const MODELS=['Qwen2.5 7B Instruct','Llama 3.2 3B Instruct','Mistral 7B Instruct','Phi-3.5 mini instruct'].map(m=>add(m,'model','agents',{gguf:true}));
const AG=['Researcher','Scout','Analyst','Writer','Editor'].map((a,i)=>add(a,'agent','agents',{model:MODELS[i%2].id}));
AG.forEach((a,i)=>{link(a,MODELS[i%2],'model');link(a,hub.agents,'context');for(let k=0;k<5;k++)link(a,pick(N.filter(x=>x.kind==='file')),'context')});
const TASKS=['Synthesis: what interviewees need before they trust a summary','Compare offline sync options','Check the evidence in the release draft','Weekly literature watch','Summarise field visits for November','Draft DR-009','Find unsupported claims','Outline the methods note'].map(t=>add(t,'task','agents'));
TASKS.forEach(t=>{link(t,pick(AG),'assignment');for(let k=0;k<3;k++)link(t,pick(N.filter(x=>x.kind==='file'||x.kind==='source')),'context')});
// claims: each quotes passages (evidence), some provisional
const CLAIMS=[
 ['Mira needs to see which document supports a decision.',['Interview · Mira','DR-004 Claims need a quote']],
 ['Leon needs editable notes that work offline.',['Interview · Leon','Local-first storage']],
 ['Sol wants summaries only from notes she picks.',['Interview · Sol','Context selection']],
 ['Most participants re-check a summary against the source before acting on it.',[]],
 ['Offline edits are the main reason teams reject cloud-only tools.',[]],
 ['Quote checks catch drift after a source is edited.',['Re-checking after edits']],
 ['Small local models are fast enough for the first research pass.',['Model setup']],
 ['Reviewers trust a claim more when the passage is one click away.',[]],
 ['Teams want approvals before an agent writes into shared notes.',['DR-006 Review before publish']],
 ['Field visits produce the most unsupported claims.',[]],
 ['Unsupported claims cluster in the last third of long drafts.',[]],
 ['Participants with legal duties ask for an export of every source.',['Export formats']],
];
const cl=CLAIMS.map(([t,refs],i)=>{const c=add(t,'claim','trace',{n:i+1,status:i===9?'provisional':i===10?'unsupported':'supported'});
  refs.forEach(r=>{const x=N.find(n=>n.name===r);if(x)link(c,x,'evidence')});
  if(c.status==='supported'){for(let k=0;k<2;k++)link(c,pick(passages),'evidence');link(c,pick(iv),'evidence')}
  if(c.status==='provisional')link(c,pick(fv),'provisional');
  link(c,hub.trace,'wikilink');return c});
// degree: how many saved links each record has
/* site notes: each field visit links to the note for its site, as a real vault would */
const sites={};fv.forEach(n=>{const k=n.name.split(' · ')[1];if(!sites[k]){sites[k]=add('Site · '+k,'file','field');link(sites[k],hub.field,'wikilink')}link(n,sites[k],'wikilink')});
/* when each record and link was written. Representative: derived from the dates the
   fixtures already carry (interviews, daily notes) and a stated order for the rest.
   Days are counted from 1 March 2026; today (5 December) is day 279. */
let s2=777;const R2=()=>(s2=(s2*16807)%2147483647)/2147483647;
const day=d=>Math.round((new Date(d+'T12:00:00')-new Date('2026-03-01T12:00:00'))/864e5);
N.forEach(n=>{let t;
 if(n.hub)t=2+Math.floor(R2()*6);
 else if(n.area==='interviews'&&n.date)t=day(n.date);
 else if(n.area==='journal')t=day(n.name.slice(8));
 else if(n.kind==='source')t=8+Math.floor(Math.pow(R2(),1.4)*250);
 else if(n.kind==='passage')t=null;
 else if(n.area==='field'&&n.name.startsWith('Field visit'))t=30+Math.floor((+n.name.slice(12,15)-1)/160*240);
 else if(n.area==='field')t=24+Math.floor(R2()*10);
 else if(n.kind==='model')t=150+Math.floor(R2()*20);
 else if(n.kind==='agent')t=168+Math.floor(R2()*25);
 else if(n.kind==='task')t=225+Math.floor(R2()*50);
 else if(n.kind==='claim')t=232+Math.floor(R2()*45);
 else t=10+Math.floor(R2()*250);
 n.t=t});
const byId=new Map(N.map(n=>[n.id,n]));
N.forEach(n=>{if(n.kind==='passage')n.t=Math.min(279,byId.get(n.of).t+Math.floor(R2()*25))});
L.forEach(l=>{l.t=Math.min(279,Math.max(byId.get(l.a).t,byId.get(l.b).t)+(R2()<.7?0:Math.floor(R2()*12)))});
const T0='2026-03-01',TNOW=279;
N.forEach(n=>n.deg=0);const idx=new Map(N.map(n=>[n.id,n]));L.forEach(l=>{idx.get(l.a).deg++;idx.get(l.b).deg++});

/* ── Collector: Mill Street · Main office ── */
const DEVICES=[
 {id:'isp',name:'ISP handoff',type:'wan',role:'WAN',state:'unknown',ip:'—',note:'Beyond the firewall. Not measured.'},
 {id:'fw-01',name:'fw-01',type:'firewall',role:'Edge',model:'FortiGate 60F',fw:'7.2.8',ip:'10.20.10.1',state:'observed',sev:'Medium',uptime:'61 d'},
 {id:'core-sw1',name:'core-sw1',type:'switch',role:'Core',model:'C9300-48P · stack of 2',fw:'17.9.4',ip:'10.20.10.2',state:'observed',ports:96,up:58,uptime:'143 d'},
 {id:'idf1-sw1',name:'idf1-sw1',type:'switch',role:'Access · IDF1',model:'C9200L-48P-4G',fw:'17.9.4',ip:'10.20.10.11',state:'observed',ports:52,up:39,sev:'Critical',uptime:'143 d'},
 {id:'idf2-sw1',name:'idf2-sw1',type:'switch',role:'Access · IDF2',model:'C9200L-48P-4G',fw:'17.6.1',ip:'10.20.10.12',state:'observed',ports:52,up:41,sev:'High',uptime:'12 d'},
 {id:'idf2-sw2',name:'idf2-sw2',type:'switch',role:'Access · IDF2',model:'C9200L-24P-4G',fw:'—',ip:'10.20.10.13',state:'stale',ports:28,up:null,uptime:'—',note:'Last read 3 h ago. SNMP timeout since 09:40.'},
 {id:'srv-hv01',name:'srv-hv01',type:'server',role:'Hypervisor',model:'PowerEdge R650',ip:'10.20.10.20',state:'observed'},
 {id:'nas-01',name:'nas-01',type:'server',role:'File storage',model:'DS1821+',ip:'10.20.10.21',state:'observed'},
 {id:'nvr-01',name:'nvr-01',type:'server',role:'Cameras',ip:'10.20.50.5',state:'inferred',note:'Seen by MAC address on core-sw1 Gi1/0/31. Not polled.'},
 {id:'aps1',name:'APs · IDF1',type:'ap',count:4,role:'Wi-Fi',model:'AP-515',state:'observed'},
 {id:'aps2',name:'APs · IDF2',type:'ap',count:4,role:'Wi-Fi',model:'AP-515',state:'observed'},
 {id:'phones',name:'Desk phones',type:'endpoint',count:23,role:'Voice · VLAN 30',state:'observed'},
 {id:'pcs',name:'Workstations',type:'endpoint',count:41,role:'Staff · VLAN 20',state:'observed'},
 {id:'prn',name:'prn-backoffice',type:'printer',role:'Printer',ip:'10.20.20.40',state:'inferred',note:'Seen by MAC on idf2-sw1 Gi1/0/5.'},
 {id:'unk1',name:'Unknown device',type:'unknown',role:'00:1b:… on Gi1/0/44',state:'unknown',note:'One MAC address, no neighbour data, no hostname.'},
];
const LINKS=[
 ['isp','fw-01','unknown','wan1',''],['fw-01','core-sw1','observed','port1','Gi1/0/1'],
 ['core-sw1','idf1-sw1','observed','Te1/1/1','Te1/1/1'],['core-sw1','idf2-sw1','observed','Te2/1/1','Te1/1/1'],['idf2-sw1','idf2-sw2','stale','Gi1/0/48','Gi1/0/24'],
 ['core-sw1','srv-hv01','observed','Te1/1/3','vmnic0'],['core-sw1','nas-01','observed','Te2/1/3','eth0'],['core-sw1','nvr-01','inferred','Gi1/0/31',''],
 ['idf1-sw1','aps1','observed','Gi1/0/1-4','LLDP'],['idf2-sw1','aps2','observed','Gi1/0/1-4','LLDP'],['idf1-sw1','phones','observed','Gi1/0/9-30','LLDP-MED'],['idf2-sw1','pcs','observed','Gi1/0/9-46','MAC'],
 ['idf2-sw1','prn','inferred','Gi1/0/5',''],['idf1-sw1','unk1','unknown','Gi1/0/44',''],
];
const VLANS=[{id:10,name:'Management',net:'10.20.10.0/24'},{id:20,name:'Staff',net:'10.20.20.0/23'},{id:30,name:'Voice',net:'10.20.30.0/24'},{id:40,name:'Guest',net:'10.20.40.0/24'},{id:50,name:'Cameras',net:'10.20.50.0/24'}];
const FINDINGS=[
 {sev:'Critical',dev:'idf1-sw1',title:'Telnet accepted on the management lines',ev:'line vty 0 4\n transport input telnet ssh',src:'show running-config',at:'11:55'},
 {sev:'High',dev:'idf2-sw1',title:'DHCP snooping on with no trusted port',ev:'ip dhcp snooping vlan 20,30\n! no "ip dhcp snooping trust" on Te1/1/1',src:'show running-config',at:'11:55'},
 {sev:'Medium',dev:'idf2-sw1',title:'Firmware differs from the rest of the site',ev:'Cisco IOS XE Software, Version 17.06.01',src:'show version',at:'11:55'},
 {sev:'Medium',dev:'fw-01',title:'Admin interface reachable from the staff VLAN',ev:'set allowaccess ping https ssh\n(interface: internal2, VLAN 20)',src:'config backup',at:'11:40'},
 {sev:'Low',dev:'idf2-sw1',title:'12 unused ports left enabled',ev:'Gi1/0/3 notconnect 20 auto auto\nGi1/0/7 notconnect 20 auto auto\n… 10 more',src:'show interfaces status',at:'11:55'},
 {sev:'Info',dev:'idf2-sw2',title:'Not read for 3 hours',ev:'SNMP timeout · last good poll 09:40',src:'collector log',at:'12:41'},
];
const PORTS=Array.from({length:52},(_,i)=>{const n=i+1;const up=n<=4?'connected':[3,7,8,21,30,31,44,45,47].includes(n)?'notconnect':n===50?'err-disabled':n>48?(n===49?'connected':'notconnect'):'connected';
 const vlan=n<=4?'trunk':n===5?20:n>=9&&n<=46?(n%3===0?30:20):n>48?'trunk':20;
 const desc=n<=4?`AP-2${n}0`:n===5?'printer back office':n===48?'to idf2-sw2':n===49?'uplink core-sw1':n>=9&&n<=46?(n%3===0?'phone':'desk '+(100+n)):'';
 return {n,name:n<=48?`Gi1/0/${n}`:`Te1/1/${n-48}`,status:up,vlan,desc,speed:n>48?'10G':up==='connected'?'1000':'auto',poe:n<=46&&up==='connected'?(n<=4?'23.1 W':n%3===0?'5.4 W':''):''}});
const REPORTS=Array.from({length:96},(_,i)=>({i,ok:!(i>=56&&i<60)}));

/* ── Agents: a run on the Studio PC ── */
const RUNNERS=[{id:'studio',name:'Studio PC',kind:'vault',state:'running',gpu:'RTX 4070 · 12 GB',model:'Qwen2.5 7B Instruct',last:'now'},{id:'lab',name:'Lab runner',kind:'runner',state:'idle',gpu:'CPU only',model:'Phi-3.5 mini instruct',last:'4 min ago'}];
const WORKFLOWS=[{name:'Offline sync brief',from:'Research brief',trigger:'manual',runs:7,state:'waiting'},{name:'Weekly literature watch',from:'Watch these pages',trigger:'every week',runs:12,state:'done'},{name:'Release notes',from:'Article, start to finish',trigger:'manual',runs:3,state:'done'},{name:'Config review · Mill Street',from:'Log or config review',trigger:'every month',runs:2,state:'blocked'}];
const RUN={id:'run-0412',workflow:'Offline sync brief',trigger:'manual · David',started:'11:42',runner:'Studio PC',ask:'Which offline sync approach fits a team that edits notes in the field?',
 steps:[
  {id:'trigger',kind:'trigger',title:'Run started',state:'done',dur:'',detail:'Manual start from the dashboard. The question went to step 1.'},
  {id:'s1',kind:'step',title:'Find and read sources',agent:'Scout',model:'Qwen2.5 7B Instruct',state:'done',dur:'4 m 12 s',perm:['web','tool:deepwiki (read)'],out:'14 findings from 6 pages, each with its page as [n]',tokens:'18.4k in · 2.1k out',
   tools:[{t:'web.fetch',a:'automerge.org/docs',d:'1.2 s',ok:true},{t:'web.fetch',a:'electric-sql.com/docs/sync',d:'0.9 s',ok:true},{t:'web.fetch',a:'inkandswitch.com/local-first',d:'1.4 s',ok:true},{t:'web.fetch',a:'docs.yjs.dev',d:'0.8 s',ok:true},{t:'deepwiki.ask_question',a:'yjs/yjs · offline persistence',d:'3.1 s',ok:true},{t:'web.fetch',a:'vlcn.io/docs',d:'—',ok:false,err:'403 from the site · skipped'}]},
  {id:'s2',kind:'step',title:'Compare what they say',agent:'Analyst',model:'Qwen2.5 7B Instruct',state:'done',dur:'2 m 03 s',perm:['notes:read'],out:'Agreements, disagreements, single-source claims; citations kept',tokens:'6.8k in · 1.4k out'},
  {id:'s3',kind:'review',title:'Outline',agent:'Writer',model:'Qwen2.5 7B Instruct',state:'waiting',dur:'waiting 6 m',perm:['notes:read'],out:'Outline with 5 sections, ready for your review',tokens:'3.1k in · 0.6k out',review:true},
  {id:'s4',kind:'step',title:'Write the brief',agent:'Writer',model:'Qwen2.5 7B Instruct',state:'pending',dur:'',perm:['vault:write · Briefs/'],out:'Guide, written to Briefs/Offline sync brief.md'},
  {id:'out',kind:'output',title:'Guide in the vault',state:'pending',dur:'',detail:'Briefs/Offline sync brief.md'}],
 log:[['11:42:03','run','Started by David from the dashboard'],['11:42:05','s1','Scout picked up step 1 on Studio PC'],['11:42:31','tool','web.fetch automerge.org/docs · 200 · 1.2 s'],['11:42:48','tool','web.fetch electric-sql.com/docs/sync · 200 · 0.9 s'],['11:43:30','tool','web.fetch inkandswitch.com/local-first · 200 · 1.4 s'],['11:43:52','tool','web.fetch docs.yjs.dev · 200 · 0.8 s'],['11:43:10','tool','web.fetch vlcn.io/docs · 403 · skipped'],['11:44:02','tool','deepwiki.ask_question yjs/yjs · 3.1 s'],['11:46:17','s1','Step 1 done · 14 findings'],['11:46:18','s2','Analyst picked up step 2'],['11:48:21','s2','Step 2 done'],['11:48:22','s3','Writer picked up step 3'],['11:49:40','review','Outline waiting for review. Nothing after this step runs until it is approved.']]};
const HISTORY=Array.from({length:7},(_,i)=>({id:'run-'+String(412-i).padStart(4,'0'),when:['today 11:42','yesterday 16:05','Wed 09:12','Tue 14:40','Mon 10:02','Fri 15:30','Thu 11:11'][i],state:i===0?'waiting':i===3?'blocked':'done',dur:i===0?'—':`${7+i} m`}));

window.AGENETIC_EXAMPLE_VAULT={T0,TNOW,AREAS,N,L,CLAIMS:cl,DEVICES,LINKS,VLANS,FINDINGS,PORTS,REPORTS,RUNNERS,WORKFLOWS,RUN,HISTORY};
})();
