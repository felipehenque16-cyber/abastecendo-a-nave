import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import { collection, doc, getDocFromServer, getDocsFromServer, limit, onSnapshot, query,
  serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

const rules="rules_version = '2'; service cloud.firestore { match /databases/{database}/documents {" +
  readFileSync(new URL('../firebase/couple.rules',import.meta.url),'utf8') + "\n}}";
const id='fa130c2a5a374241923c0356be95defc';
const room=db=>doc(db,'feireCoupleRooms',id);
const items=db=>collection(room(db),'items');
const item=(db,key)=>doc(items(db),key);
const personal=db=>doc(db,'artifacts','test','users','owner','feira_sync','state');
const product=(name,aisle)=>({name,qty:'1',aisle,checked:false,createdAt:serverTimestamp()});
function waitFor(db,predicate) {
  return new Promise((resolve,reject)=>{
    const stop=onSnapshot(query(items(db),limit(200)),snapshot=>{
      if(!snapshot.metadata.fromCache && predicate(snapshot.docs.map(x=>x.data()))){finish();resolve();}
    },err=>{finish();reject(err);});
    const timeout=setTimeout(()=>{finish();reject(new Error('Atualização não recebida no outro cliente.'));},7000);
    function finish(){clearTimeout(timeout);stop();}
  });
}

test('duas contas editam e recebem mudanças sem abrir outra conta ou sobrescrever itens', {timeout:30000}, async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-feire',firestore:{rules}});
  const as=(uid,provider='google')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider}}).firestore();
  const one=as('owner'),two=as('guest'),third=as('outsider'),anon=as('anon','anonymous');
  try{
    await env.clearFirestore();
    const batch=writeBatch(one);
    batch.set(room(one),{owner:'owner',guest:'',open:true,createdAt:serverTimestamp()});
    for(let i=0;i<12;i++)batch.set(item(one,'i'+i),product('Arroz '+i,'mercearia'));
    await assertSucceeds(batch.commit());
    await assertFails(getDocFromServer(room(two)));
    await assertFails(getDocsFromServer(query(items(two),limit(200))));
    await assertFails(updateDoc(room(anon),{guest:'anon'}));
    await assertSucceeds(updateDoc(room(two),{guest:'guest'}));
    await assertFails(updateDoc(room(third),{guest:'outsider'}));
    await assertFails(getDocsFromServer(query(items(third),limit(200))));
    await assertFails(getDocsFromServer(collection(one,'feireCoupleRooms')));
    await assertFails(getDocsFromServer(items(one)));
    const sync=waitFor(two, list=>list.some(x=>x.name==='Leite'&&x.checked===true));
    await Promise.all([
      assertSucceeds(setDoc(item(one,'leite'),product('Leite','laticinios'))),
      assertSucceeds(setDoc(item(two,'cafe'),product('Café','bebidas'))),
    ]);
    await Promise.all([
      assertSucceeds(updateDoc(item(one,'leite'),{qty:'2 L'})),
      assertSucceeds(updateDoc(item(two,'leite'),{checked:true})),
    ]);
    await sync;
    const observed=await getDocFromServer(item(two,'leite'));
    assert.equal(observed.data().qty,'2 L');
    assert.equal(observed.data().checked,true);
    assert.equal((await getDocFromServer(item(one,'cafe'))).data().name,'Café');
    await assertFails(updateDoc(item(two,'leite'),{price:'9'}));
    await assertFails(setDoc(personal(two),{months:{}}));
    await assertSucceeds(updateDoc(room(two),{open:false}));
    await assertFails(getDocFromServer(item(one,'leite')));
    await assertFails(getDocFromServer(item(two,'cafe')));
    await assertFails(updateDoc(room(one),{open:true}));
  }finally{await env.cleanup();}
});
