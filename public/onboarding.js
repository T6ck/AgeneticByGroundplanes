'use strict';
const setupPages=['Welcome','How you use it','Your identity','Appearance','Local storage','Models & tools','Ready to begin'];
/* Version 2 added "How you use it". A setup finished on version 1 is asked that one question on the next launch, and
   nothing else; a setup in progress on version 1 keeps its place (its saved steps after Welcome move down by one). */
const SETUP_VERSION=2,SETUP_LAST=6,SETUP_USE=1;
const SETUP_USES=[['personal','Personal','Free for personal projects, research and learning.'],['educational','Education','Free for unpaid study and teaching.'],['commercial','Commercial','Paid licence for business or client work.']];
let setupUse=null,setupOnlyUse=false,setupHw=null,setupVault=null;
/* What this computer reports, read here and never sent. The browser engine gives a GPU name; it does not give
   graphics memory, so none is shown, and device memory is a rounded lower bound. */
async function readSetupHardware(){try{setupHw=window.ageneticDesktop?.getHardware?await window.ageneticDesktop.getHardware():null}catch{setupHw=null}try{setupVault=window.ageneticDesktop?.vault?await window.ageneticDesktop.vault.current():null}catch{setupVault=null}}
function setupHardware(){
 let gpu='';try{const gl=document.createElement('canvas').getContext('webgl');const ext=gl&&gl.getExtension('WEBGL_debug_renderer_info');gpu=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||''):''}catch{}
 const mem=typeof navigator!=='undefined'&&navigator.deviceMemory?navigator.deviceMemory:null;
 const exact=!!(setupHw&&setupHw.memGb>0);
 return {gpu:gpu.replace(/^ANGLE \((.*)\)$/,'$1').slice(0,120),mem:exact?setupHw.memGb:mem,exact,threads:setupHw?.threads||null};
}
let setupDialog=null,setupStep=0,setupBusy=false,setupCanClose=false,setupAvatar=null,setupAvatarRequest=0,setupAvatarPending=false;
async function bootOnboarding(force=false){
 if(setupDialog?.open||(!force&&!window.ageneticDesktop))return;
 const state=appearance().onboarding;
 if(!force&&state?.completed&&((state?.version||1)>=SETUP_VERSION||state?.use))return;
 setupCanClose=force&&(!!state?.completed||!window.ageneticDesktop);
 setupAvatar=null;setupAvatarPending=false;
 const old=(state?.version||1)<SETUP_VERSION;
 setupUse=state?.use||null;
 setupOnlyUse=!force&&!!state?.completed&&old&&!state?.use;
 setupStep=force?0:setupOnlyUse?SETUP_USE:Math.max(0,Math.min(SETUP_LAST,(state?.step||0)+(old&&(state?.step||0)>=1?1:0)));
 await readSetupHardware();
 setupDialog=document.createElement('dialog');setupDialog.className='setup-wizard';setupDialog.setAttribute('aria-label','Set up Agenetic');
 setupDialog.addEventListener('cancel',e=>{e.preventDefault();if(setupCanClose&&!setupBusy)closeSetup()});document.body.append(setupDialog);setupDialog.showModal();drawSetup();
}
function closeSetup(){
 setupAvatarRequest++;setupAvatar=null;setupAvatarPending=false;
 setupDialog.close();setupDialog.remove();setupDialog=null;
 document.querySelector('[data-navigate]')?.focus();
}
function setupCopy(){switch(setupStep){
 case 0:return '<span class="section-kicker">AGENETIC BY GROUNDPLANES</span><h1>Set up your research workspace</h1><p>Choose your name and theme, then see where your files live. You can add a model later.</p><dl><dt>Explore the example project</dt><dd>The example links source notes to an agent and its tasks. Open a note to see the connections. You choose when to run the agent.</dd><dt>No account required</dt><dd>Work locally without an email or community sign-in. Personal use is free.</dd><dt>Take this at your pace</dt><dd>Your progress is saved on this device. Models and tools can be connected later.</dd></dl>';
 case 2:return '<h1>Choose your name and photo</h1><p>This identity belongs to you on this device and stays the same when you switch workspaces.</p><label class="field">Display name<input id="setup-name" maxlength="60" autocomplete="nickname" value="'+esc(localIdentity.name)+'" required></label><div class="identity-photo-row"><span class="identity-avatar identity-large">'+identityAvatar({...localIdentity,avatar:setupAvatar??localIdentity.avatar})+'</span><label class="field">Optional avatar<input id="setup-avatar" type="file" accept="image/png,image/jpeg,image/webp"></label></div><p class="identity-help">PNG, JPEG or WebP, up to 2 MB. Your avatar is not attached to community posts. No new password is required for this local profile; it is not an encrypted vault lock.</p>';
 case 3:return '<h1>Choose an appearance</h1><p>Appearance is saved for this device, across all workspaces. You can customize and export it later.</p><div class="setup-themes">'+Object.entries(themePresets).map(([id,t])=>'<button type="button" data-setup-theme="'+id+'" aria-pressed="'+(appearance().theme===id)+'"><span style="background:'+t.bg+';color:'+t.ink+';border:1px solid '+t.line+'">Aa</span><strong>'+esc(t.name)+'</strong><small>'+esc(t.note)+'</small></button>').join('')+'</div>';
 case 4:return '<h1>Keep a backup of your work</h1><p>Notes, original imports, layouts and run history are stored in this app’s local vault. Model weights are separate files on disk.</p><dl><dt>Protect the device</dt><dd>The live vault is not application-encrypted. Use your Windows account and disk encryption to protect the device.</dd><dt>Back up before you need it</dt><dd>Navigate → Backup & restore creates a password-encrypted vault archive. Keep it on another drive. Model weights and operating-system credentials are not included.</dd><dt>Moving from the browser?</dt><dd>Export an encrypted vault backup in the web app, then restore it here after setup. Restoration replaces the destination vault after confirmation.</dd><dt>Working on a second device</dt><dd>Move your research between devices with an encrypted backup. Community sign-in leaves each device’s private vault separate.</dd>'+(window.ageneticDesktop?.vault?'<dt>Optional: keep notes as Markdown in a folder</dt><dd>Pick one folder; the app reads and writes Markdown only inside it, and you can change it later in Notes. '+(setupVault?'Current folder: <strong>'+esc(setupVault.name)+'</strong>.':'No folder chosen; notes stay in the app vault.')+'</dd><dd><button type="button" data-setup-vault>'+(setupVault?'Choose another folder':'Choose a folder')+'</button></dd>':'')+'</dl><label class="setup-check"><input id="setup-storage" type="checkbox" '+(appearance().onboarding?.storageAcknowledged?'checked':'')+'> I understand that I need a backup to recover local work.</label>';
 case 1:return setupUseCopy();
 case 5:return '<h1>Connect a local model</h1><p>Read, write and organize sources without a model. Inference requires a supported GGUF and a working llama.cpp runtime. Setup does not train or fine-tune model weights.</p><dl><dt>Choose an existing GGUF</dt><dd>Register a file on your disk. Large models can require tens of gigabytes of storage and substantial RAM or VRAM; registration alone does not verify inference.</dd><dt>Browse Hugging Face later</dt><dd>Models → Search shows compatible files and their sizes. Downloads require network access, disk space and the model’s license/access permissions.</dd><dt>Tools are explicit</dt><dd>MCP connections are configured separately. Inspect and allow tools before using them. Arbitrary autonomous tool loops and OAuth MCP are not included.</dd></dl><button type="button" data-setup-model '+(!window.ageneticDesktop?'disabled':'')+'>Choose an existing GGUF</button><p class="setup-hw">'+setupHardwareLine()+'</p><p id="setup-model-result" role="status">'+esc(appearance().onboarding?.modelMessage||'Optional. You can continue without a model.')+'</p>';
 default:return '<h1>Open your first source</h1><p>Your workspace is ready to explore. No research files have been published.</p><ol class="setup-tour"><li><strong>Open “Start here” or a document in the explorer.</strong> Read its content and inspect its actual connections.</li><li><strong>Add your own material.</strong> Import files or create a note; switch between Graph and Canvas to organize the same workspace.</li><li><strong>Connect a model and verify a small run.</strong> Check the output and run trace before assigning larger tasks.</li><li><strong>Share deliberately.</strong> Community opens separately with its own sign-in. Review an export before publishing it.</li></ol><p>Installed updates are checked automatically only in configured signed builds. They install when you close the app, not in the middle of research. Self-signed test builds need explicit Windows certificate trust.</p><label class="setup-check"><input id="setup-privacy" type="checkbox"> I understand that model downloads, configured external tools, and community actions can use the network.</label>';
}}
function setupUseCopy(){
 return '<h1>How will you use Agenetic?</h1><p>Choose the licence that fits your work. You can change this in About. Agenetic never scans your files to decide.</p><div class="setup-uses" role="radiogroup" aria-label="Use">'+SETUP_USES.map(([k,t,d])=>'<button type="button" role="radio" tabindex="'+((setupUse||SETUP_USES[0][0])===k?0:-1)+'" data-setup-use="'+k+'" aria-checked="'+(setupUse===k)+'"><strong>'+t+'</strong><small>'+d+'</small></button>').join('')+'</div>'+(setupUse==='commercial'?'<p class="policy-detail">One licence per commercial user: $24.99 USD a month for the first user, then $11 a month for each user after that, or yearly at $249.90 and $110. Plus applicable tax. Buy seats in Navigate › Team &amp; billing; you can finish setup first.</p><label class="setup-check"><input id="setup-licence" type="checkbox"> I understand commercial use needs a paid licence for each commercial user.</label>':'');
}
function setupHardwareLine(){
 const h=setupHardware();
 const mem=!h.mem?'memory not reported':h.exact?h.mem+' GB of memory'+(h.threads?', '+h.threads+' processor threads':''):'at least '+h.mem+' GB of memory reported (a browser reports 8 GB at most)';
 const fit=!h.mem||(!h.exact&&h.mem>=8)?' The desktop app shows the exact figure.':h.mem>=16?' Small and medium local models (up to about 8B parameters, quantized) are a reasonable start.':h.mem>=8?' Small local models (up to about 4B parameters, quantized) are a reasonable start.':' A local model may be slow here; a provider key or no model at all both work.';
 return 'This computer: '+mem+(h.gpu?'; graphics: '+esc(h.gpu):'')+'. Read on this device and not sent anywhere. Graphics memory cannot be read here.'+fit;
}
function drawSetup(focusSelector) {
 const steps = setupPages.map((title, index) =>
  '<li ' + (index === setupStep ? 'aria-current="step"' : '') + '><span>' +
  String(index + 1).padStart(2, '0') + '</span>' + title + '</li>'
 ).join('');
 const brand = window.ageneticDesktop
  ? '<img class="setup-brand-art" src="agenetic-brand.webp" width="384" height="384" alt="">' : '';
 const side = setupOnlyUse ? '' : '<div class="setup-side">' + brand +
  '<strong>Agenetic</strong><small>by Groundplanes</small><ol>' + steps + '</ol></div>';
 const kicker = setupOnlyUse ? 'Agenetic' : 'Step ' + (setupStep + 1) + ' of ' + setupPages.length;
 const back = setupStep && !setupOnlyUse ? '<button type="button" data-setup-back>Back</button>' : '';
 const close = setupCanClose ? '<button type="button" data-setup-close>Close guide</button>' : '';
 const action = setupOnlyUse ? 'Save' : setupStep === SETUP_LAST ? 'Open my workspace' : 'Continue';
 setupDialog.className = setupOnlyUse ? 'setup-wizard setup-single' : 'setup-wizard';
 setupDialog.innerHTML = side + '<div class="setup-main"><p class="section-kicker">' + kicker +
  '</p><section>' + setupCopy().replace('<h1>', '<h1 tabindex="-1">') +
  '</section><p id="setup-error" role="alert"></p><footer>' + back + close +
  '<button type="button" class="primary" data-setup-next>' + action + '</button></footer></div>';
 setupDialog.querySelector(focusSelector || 'h1').focus();
}

document.addEventListener('keydown', event => {
 const choice = event.target.closest?.('[data-setup-use]');
 if (!choice || !setupDialog?.contains(choice) || setupBusy) return;
 const keys = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Home', 'End'];
 if (!keys.includes(event.key)) return;
 event.preventDefault();
 const options = Array.from(setupDialog.querySelectorAll('[data-setup-use]'));
 const offset = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
 let index = (options.indexOf(choice) + offset + options.length) % options.length;
 if (event.key === 'Home') index = 0;
 if (event.key === 'End') index = options.length - 1;
 if (options[index] !== choice) options[index].click();
});
async function storeSetupStep(step,changes={}){
 const prefs=appearance(),previous=prefs.onboarding;
 prefs.onboarding={...previous,...changes,step};
 try{await save()}catch(error){prefs.onboarding=previous;throw error}
 setupStep=step;
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-setup-vault],[data-setup-use],[data-setup-next],[data-setup-back],[data-setup-theme],[data-setup-model],[data-setup-reopen],[data-setup-close]');
 if(!b||setupBusy)return;
 if(b.hasAttribute('data-setup-reopen')){
  document.querySelector('#dialog')?.close();await bootOnboarding(true);return;
 }
 if(!setupDialog?.open)return;
 if(b.hasAttribute('data-setup-close')){if(setupCanClose)closeSetup();return}
 setupBusy=true;b.disabled=true;
 try{
  if(b.hasAttribute('data-setup-vault')){const v=await window.ageneticDesktop.vault.choose();if(v)setupVault=v;drawSetup('[data-setup-vault]');return}
  if(b.dataset.setupUse){setupUse=b.dataset.setupUse;drawSetup('[data-setup-use="'+setupUse+'"]');return}
  if(b.dataset.setupTheme){
   const prefs=appearance(),previous={theme:prefs.theme,customTheme:prefs.customTheme};
   prefs.theme=b.dataset.setupTheme;prefs.customTheme=null;
   try{await save()}catch(error){Object.assign(prefs,previous);throw error}
   render();drawSetup('[data-setup-theme="'+b.dataset.setupTheme+'"]');return;
  }
  if(b.hasAttribute('data-setup-model')){
   const model=await pickCompanionModel();
   if(model){await storeSetupStep(setupStep,{modelMessage:model.name+' added to this workspace. Run a short task after setup to verify inference.'});drawSetup('[data-setup-model]')}
   return;
  }
  if(b.hasAttribute('data-setup-back')){
   await storeSetupStep(Math.max(0,setupStep-1));setupAvatarRequest++;setupAvatarPending=false;drawSetup();return;
  }
  const changes={};
  if(setupStep===SETUP_USE){
   if(!setupUse)throw Error('Choose how you will use Agenetic to continue.');
   if(setupUse==='commercial'&&!setupDialog.querySelector('#setup-licence')?.checked){setupDialog.querySelector('#setup-licence')?.focus();throw Error('Confirm the commercial licence to continue, or choose another use.')}
   changes.use=setupUse;changes.useDeclaredAt=Date.now();changes.version=SETUP_VERSION;
   if(setupUse==='commercial')changes.licenceAcknowledgedAt=Date.now();
   if(setupOnlyUse){await storeSetupStep(SETUP_LAST,changes);setupOnlyUse=false;render();closeSetup();return}
  }
  if(setupStep===2){
   if(setupAvatarPending)throw Error('Your photo is still loading. Try Continue in a moment.');
   const input=setupDialog.querySelector('#setup-name'),name=input.value.trim();
   if(!name){input.focus();throw Error('Enter a display name to continue.')}
   const next={...localIdentity,name,avatar:setupAvatar??localIdentity.avatar};
   await persistIdentity(next);localIdentity=next;setupAvatar=null;
  }
  if(setupStep===4){
   const check=setupDialog.querySelector('#setup-storage');
   if(!check.checked){check.focus();throw Error('Confirm that you understand how backups work.')}
   changes.storageAcknowledged=true;
  }
  if(setupStep===SETUP_LAST){
   const check=setupDialog.querySelector('#setup-privacy');
   if(!check.checked){check.focus();throw Error('Confirm that you understand when the app uses the network.')}
   await storeSetupStep(SETUP_LAST,{completed:true,completedAt:Date.now(),version:SETUP_VERSION});
   render();closeSetup();return;
  }
  await storeSetupStep(setupStep+1,changes);drawSetup();
 }catch(error){if(setupDialog)setupDialog.querySelector('#setup-error').textContent=error.message||'Setup could not be saved. Try again.'}
 finally{setupBusy=false;b.disabled=false}
});
document.addEventListener('change',async e=>{
 const input=e.target;if(input.id!=='setup-avatar'||!input.files?.[0]||setupBusy)return;
 const request=++setupAvatarRequest,dialog=setupDialog;
 setupAvatarPending=true;
 try{
  const avatar=await readProfileAvatar(input.files[0]);
  if(request!==setupAvatarRequest||!input.isConnected)return;
  setupAvatar=avatar;
  dialog.querySelector('.identity-avatar').innerHTML=identityAvatar({...localIdentity,avatar});
  dialog.querySelector('#setup-error').textContent='';
 }catch(error){if(request===setupAvatarRequest&&input.isConnected)dialog.querySelector('#setup-error').textContent=error.message}
 finally{if(request===setupAvatarRequest)setupAvatarPending=false;input.value=''}
});
