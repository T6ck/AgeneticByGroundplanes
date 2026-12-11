'use strict';
let vaultLockHeld=false;
function acquireVaultLock(){return new Promise((resolve,reject)=>{if(!navigator.locks)return reject(Error('This browser cannot safely coordinate vault writes. Use a current desktop browser.'));navigator.locks.request('agenetic-vault-writer',{ifAvailable:true},async lock=>{if(!lock){reject(Error('Agenetic is already open in another tab. Close that tab, then reload here to protect your work.'));return}vaultLockHeld=true;resolve();await new Promise(()=>{})}).catch(reject)})}
function recoveryDialog(){modal('Your work, recoverable.','<span class="section-kicker">DEVICE VAULT / ENCRYPTED BACKUP</span><p>Back up all local profiles, workspaces, original files, configuration, identity and appearance in one encrypted file. Model weights and OS credentials stay separate. This is also how you move your browser vault into the desktop app.</p><form id="vault-backup"><label class="field">Backup passphrase<input type="password" name="passphrase" minlength="12" required autocomplete="new-password"></label><p>At least 12 characters. Keep this passphrase somewhere safe. We cannot recover it. This encrypts the exported backup, not the active browser database. Archives support up to 256 MiB.</p><button>Create encrypted backup</button></form><hr><form id="vault-restore"><label class="field">Encrypted Agenetic backup<input type="file" name="backup" accept=".agenetic,application/json" required></label><label class="field">Backup passphrase<input type="password" name="passphrase" minlength="12" required autocomplete="off"></label><p>Restore replaces this device’s vault. Export your current vault first. No content is uploaded or published.</p><button>Inspect backup before restoring</button></form><p id="vault-feedback" role="status"></p>'+(window.ageneticDesktop?.snapshots?'<hr><div id="vault-snapshots"></div>':''));snapshotList()}
async function snapshotVault(){await save();const t=db.transaction(['state','blobs'],'readonly');const stateStore=t.objectStore('state'),blobStore=t.objectStore('blobs');const [keys,values,ids,originals]=await Promise.all([req(stateStore.getAllKeys()),req(stateStore.getAll()),req(blobStore.getAllKeys()),req(blobStore.getAll())]);const {base64}=await import('./vault-backup.mjs');let bytes=0;const blobs=[];for(let i=0;i<ids.length;i++){const original=originals[i];bytes+=original.size||0;if(bytes>180*1024*1024)throw Error('Original files exceed this archive limit. Back up those files separately before proceeding.');blobs.push({id:ids[i],type:original.type||'application/octet-stream',name:original.name||String(ids[i]),data:base64(new Uint8Array(await original.arrayBuffer()))})}return {format:'agenetic-vault/1',createdAt:new Date().toISOString(),state:keys.map((k,i)=>[k,values[i]]),blobs}}
async function restoreVault(v){if(!vaultLockHeld)throw Error('Another tab owns this vault.');const {unbase64}=await import('./vault-backup.mjs');const originals=v.blobs.map(b=>[b.id,new File([unbase64(b.data)],b.name||b.id,{type:b.type})]);await new Promise((resolve,reject)=>{
 const t=db.transaction(['state','blobs'],'readwrite');
 let failure;
 t.oncomplete=resolve;
 t.onabort=()=>reject(failure||t.error||Error('Restore could not be saved. The previous vault was preserved.'));
 try{
  const state=t.objectStore('state'),blobs=t.objectStore('blobs');
  state.clear();blobs.clear();
  for(const [key,value] of v.state)state.put(value,key);
  for(const [id,file] of originals)blobs.put(file,id);
 }catch(error){failure=error;t.abort()}
});location.reload()}
document.addEventListener('submit',e=>{if(!['vault-backup','vault-restore'].includes(e.target.id))return;e.preventDefault();const form=e.target,v=new FormData(form),button=form.querySelector('button'),out=$('#vault-feedback');(async()=>{if(running)throw Error('Wait for the active model run before backing up or restoring.');if(!await saveEditor())return;button.disabled=true;out.textContent='Preparing encrypted archive…';const module=await import('./vault-backup.mjs');if(form.id==='vault-backup'){const text=await module.encryptVault(await snapshotVault(),String(v.get('passphrase')));if(!await confirmRemoval('Export your complete vault?','The encrypted download contains all local profiles and original files. Keep its passphrase separately.','Download encrypted backup'))return;download(text,'agenetic-vault-'+new Date().toISOString().slice(0,10)+'.agenetic','application/json');out.textContent='Encrypted backup downloaded. Verify that you saved the file and its passphrase.'}else{const f=v.get('backup');if(f.size>360*1024*1024)throw Error('Backup exceeds the supported size.');const archive=await module.decryptVault(await f.text(),String(v.get('passphrase')));const a=archive.state.find(([k])=>k==='device-appearance')?.[1];if(a?.customTheme){const {validatePackage}=await import('./exchange-schema.mjs');validatePackage({format:'agenetic/1',kind:'theme',name:'Restored theme',version:'1.0.0',description:'Backup theme',payload:Object.fromEntries(Object.entries(a.customTheme).filter(([key])=>!['name','note'].includes(key)))})}const count=archive.state.filter(([k])=>k.startsWith('profile:')).length;if(!await confirmRemoval('Replace this device’s vault?',count+' profiles and '+archive.blobs.length+' original files are ready to restore. Existing local work will be replaced. Export a backup first if you need to keep it.','Replace vault and reload'))return;await restoreVault(archive)}})().catch(err=>out.textContent=err.message).finally(()=>{button.disabled=false;form.querySelector('[name=passphrase]').value=''})});

/* Automatic local snapshots (desktop only): once a day and before an update is
   installed, a copy of the whole workspace is kept on this computer, the newest
   three. They are as private as the live workspace, and are listed in Backup &
   restore so a bad day can be undone without a backup file. */
let snapshotFailure='',snapshotTask=null;
async function autoSnapshot(reason='daily'){const s=window.ageneticDesktop?.snapshots;if(!s||running)return null;if(reason==='daily'&&!await s.due())return null;const v=await snapshotVault();return s.write(JSON.stringify(v),reason)}
async function runDailySnapshot(manual=false){
 if(snapshotTask)return snapshotTask;
 snapshotTask=(async()=>{try{
   if(running){if(manual)throw Error('Wait for the active model run before backing up.');return null}
   if(!await saveEditor())throw Error('The current editor could not be saved.');
   const result=await autoSnapshot(manual?'manual':'daily');snapshotFailure='';return result;
 }catch(e){snapshotFailure=e.message||'Automatic snapshot failed.';toast('Backup not completed: '+snapshotFailure);return null}
 finally{snapshotTask=null;await snapshotList()}})();return snapshotTask;
}
async function snapshotList(){const s=window.ageneticDesktop?.snapshots;if(!s)return;const host=document.querySelector('#vault-snapshots');if(!host)return;let list;try{list=await s.list()}catch{host.innerHTML='<p role="alert">Local snapshots could not be read.</p><button type="button" data-snapshot-now>Retry backup</button>';return}
 const when=a=>{const m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/.exec(a);return m?new Date(Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5])).toLocaleString():a};
 const newest=list[0],stamp=newest?Date.parse(newest.at.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z')):NaN;
 const overdue=!Number.isFinite(stamp)||Date.now()-stamp>24*3600000;
 host.innerHTML='<span class="section-kicker">ON THIS COMPUTER / AUTOMATIC</span><p role="status">'+(newest?'Last snapshot: '+esc(when(newest.at)):'No successful snapshot recorded.')+(overdue?' · Backup due':'')+'</p>'+(snapshotFailure?'<p role="alert">Backup failed: '+esc(snapshotFailure)+'</p>':'')+'<button type="button" data-snapshot-now>Create snapshot now</button>'+(list.length?'<ul class="snapshot-list">'+list.map(x=>'<li><span><strong>'+esc(when(x.at))+'</strong><small>'+(x.reason==='update'?'before an update':x.reason==='manual'?'manual':x.reason==='restore'?'before restoring':'daily')+' · '+(x.bytes/1048576).toFixed(1)+' MB</small></span><button type="button" data-snapshot-restore="'+esc(x.name)+'">Restore</button></li>').join('')+'</ul>':'<p>No automatic snapshot yet. One is kept each day you open Agenetic.</p>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-snapshot-restore]');if(!b)return;(async()=>{if(running)throw Error('Wait for the active model run before restoring.');if(!confirm('Replace this workspace with the snapshot from '+b.closest('li').querySelector('strong').textContent+'? Anything since then is replaced. A snapshot of the current workspace is kept first.'))return;if(!await saveEditor())return;const v=await window.ageneticDesktop.snapshots.read(b.dataset.snapshotRestore);await autoSnapshot('restore');await restoreVault(v)})().catch(report)});
document.addEventListener('click',e=>{const b=e.target.closest('[data-snapshot-now]');if(!b)return;b.disabled=true;runDailySnapshot(true).finally(()=>{if(b.isConnected)b.disabled=false})});
if(window.ageneticDesktop?.snapshots){setTimeout(()=>runDailySnapshot(),20000);}

/* When the workspace cannot be opened at all (a damaged or missing record), the app around the
   usual Backup & restore dialog never starts. This screen stands in for it: restore an automatic
   snapshot (desktop), restore an encrypted backup, or start fresh with the damaged records kept
   aside under damaged/<time>/ so nothing is lost. Nothing here deletes the damaged data. */
async function bootRecovery(error){
 const host=document.querySelector('#content')||document.body;
 document.body.classList.add('boot-recovery-mode');
 const snaps=window.ageneticDesktop?.snapshots?await window.ageneticDesktop.snapshots.list().catch(()=>[]):[];
 host.innerHTML='<section class="boot-recovery" role="alert" aria-labelledby="boot-recovery-title"><span class="section-kicker">WORKSPACE / RECOVERY</span><h1 id="boot-recovery-title">This workspace could not be opened</h1><p>'+esc(error?.message||'The saved workspace could not be read.')+' Nothing has been deleted.</p>'
  +(snaps.length?'<h2>Automatic snapshots on this computer</h2><ul class="snapshot-list">'+snaps.map(x=>'<li><span><strong>'+esc(x.at)+'</strong><small>'+(x.reason==='update'?'before an update':x.reason)+' · '+(x.bytes/1048576).toFixed(1)+' MB</small></span><button type="button" data-boot-snapshot="'+esc(x.name)+'">Restore</button></li>').join('')+'</ul>':'')
  +'<h2>Encrypted backup</h2><form id="boot-backup"><label class="field">Backup file<input type="file" name="backup" accept=".agenetic,application/json" required></label><label class="field">Passphrase<input type="password" name="passphrase" minlength="12" required autocomplete="off"></label><button>Restore this backup</button></form>'
  +'<h2>Start again</h2><p>Opens a fresh workspace. The damaged records are kept aside on this device, so a backup made later still holds them.</p><button type="button" data-boot-fresh>Start a fresh workspace</button><p id="boot-feedback" role="status"></p></section>';
 const say=t=>{const o=document.querySelector('#boot-feedback');if(o)o.textContent=t};
 if(!vaultLockHeld)await acquireVaultLock().catch(()=>{});
 host.addEventListener('click',e=>{const b=e.target.closest('[data-boot-snapshot],[data-boot-fresh]');if(!b)return;(async()=>{
  if(b.dataset.bootSnapshot){say('Restoring…');await restoreVault(await window.ageneticDesktop.snapshots.read(b.dataset.bootSnapshot));return}
  say('Keeping the damaged records aside…');await setAsideWorkspace();location.reload();
 })().catch(err=>say(err.message))});
 host.querySelector('#boot-backup')?.addEventListener('submit',e=>{e.preventDefault();const v=new FormData(e.target);(async()=>{say('Opening the backup…');const m=await import('./vault-backup.mjs');const f=v.get('backup');if(f.size>360*1024*1024)throw Error('Backup exceeds the supported size.');await restoreVault(await m.decryptVault(await f.text(),String(v.get('passphrase'))))})().catch(err=>say(err.message)).finally(()=>{e.target.querySelector('[name=passphrase]').value=''})});
}
/* Moves every record that is not already set aside to damaged/<time>/<key>, in one transaction. */
async function setAsideWorkspace(){
 const stamp=new Date().toISOString().replace(/[:.]/g,'-');
 await new Promise((resolve,reject)=>{const t=db.transaction('state','readwrite'),s=t.objectStore('state');t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('The damaged records could not be set aside. Nothing was changed.'));
  const keys=s.getAllKeys();keys.onsuccess=()=>{for(const k of keys.result){if(String(k).startsWith('damaged/')||String(k).startsWith('identity:')||k==='device-appearance')continue;const g=s.get(k);g.onsuccess=()=>{s.put(g.result,'damaged/'+stamp+'/'+k);s.delete(k)}}}});
}
