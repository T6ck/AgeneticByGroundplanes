import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/notes.js',import.meta.url),'utf8');
const sync = source.slice(source.indexOf('let notesSyncing'),source.indexOf('async function notesVaultOpen'));

test('folder refresh shares reads and discards results after a concurrent edit', async () => {
  const note = {vaultRoot:'Test',vaultPath:'A.md',vaultMtime:1,text:'local'};
  let reads = 0;
  const api = {
    list:async()=>({root:'Test',files:[{path:'A.md',mtime:2}],skipped:{}}),
    read:async()=>{
      if (++reads === 1) context.notesRevision++;
      return [{path:'A.md',mtime:2,text:'disk'}];
    }
  };
  const context = vm.createContext({
    notesVaultApi:()=>api,notesState:{vault:{root:'Test'}},notesRevision:0,notesSaving:null,
    notesSave:async()=>true,activeSpace:()=>({id:'home'}),data:{files:[note]},
    Blob,save:async()=>{},page:'Notes',render(){},toast(){}
  });
  vm.runInContext(sync,context);
  await Promise.all([context.notesVaultSync(),context.notesVaultSync()]);
  assert.equal(reads,1);
  assert.equal(note.text,'local');
  await context.notesVaultSync();
  assert.equal(note.text,'disk');
  assert.equal(note.vaultMtime,2);
});

test('a note moved in another editor keeps its identity, history and space', async () => {
  const note = {id:'n1',vaultRoot:'Test',vaultPath:'Inbox/Plan.md',vaultMtime:1,text:'same words',name:'Plan.md'};
  const other = {id:'n2',vaultRoot:'Test',vaultPath:'Gone.md',vaultMtime:1,text:'something else',name:'Gone.md'};
  const api = {
    list:async()=>({root:'Test',files:[{path:'Projects/Plan.md',mtime:5}],others:['Sources/Paper.pdf'],skipped:{}}),
    read:async()=>[{path:'Projects/Plan.md',mtime:5,text:'same words',hash:'h'}],
    settings:async()=>({newNotes:'09 Journal',templates:'08 Templates',daily:{folder:'',template:'',format:''}})
  };
  const context = vm.createContext({
    notesVaultApi:()=>api,notesState:{vault:{root:'Test'}},notesRevision:0,notesSaving:null,
    notesSave:async()=>true,activeSpace:()=>({id:'home'}),data:{files:[note,other]},
    Blob,save:async()=>{},page:'Notes',render(){},toast(){}
  });
  vm.runInContext(sync,context);
  await context.notesVaultSync();
  assert.equal(context.data.files.length,2,'no duplicate note is created for the moved file');
  assert.equal(note.vaultPath,'Projects/Plan.md');
  assert.equal(note.vaultMissing,false);
  assert.equal(note.vaultMoved,undefined,'the move marker does not outlive the refresh');
  assert.equal(other.vaultMissing,true,'a file that really disappeared is still reported missing');
  assert.deepEqual([...context.notesState.vault.others],['Sources/Paper.pdf']);
  assert.equal(context.notesState.vault.obsidian.newNotes,'09 Journal');
});
