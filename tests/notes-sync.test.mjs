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
