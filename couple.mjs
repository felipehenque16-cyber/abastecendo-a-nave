import { MAX_ROOM_ITEMS, parseRoomCode, inviteURL, listItem, copyPersonalList, groupRoomItems } from './couple-core.mjs';

export function installCouple({ db, sdk, classify, suggest=classify, categories, personalItems, toast, openModal }) {
  const $ = id => document.getElementById(id);
  const names = new Map(categories.map(c => [c.id,c.name]));
  const make = (tag,text,cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const action = (text,cls,callback) => {
    const b=make('button',text,cls);
    b.type='button';b.onclick=callback;
    return b;
  };
  const root = 'feireCoupleRooms';
  const inviteInput = $('join-room-input');
  const pendingLink = parseRoomCode(new URLSearchParams(location.hash.slice(1)).get('casal'));
  const inviteStorage = 'feire.couple.pending.v1';
  let invited = pendingLink;
  try {
    if (invited) sessionStorage.setItem(inviteStorage,invited);
    else invited=parseRoomCode(sessionStorage.getItem(inviteStorage));
  } catch {}
  let user=null, code=null, room=null, items=[], pending=false, listReady=false, cache=true;
  let roomOff, listOff, job=false, gen=0, editing=null, hello='', lockClose=false;
  let itemPending=new Set();
  const ref = (key=code) => sdk.doc(db,root,key);
  const rows = (key=code) => sdk.collection(db,root,key,'items');
  const who = () => user?.uid;
  const lookup = id => items.find(x => x.id===id);
  const online = () => navigator.onLine !== false;
  const able = () => room?.open===true && listReady && !cache && online();
  const current = (epoch,uid) => epoch===gen&&uid===who();
  const callError = (err,joining=false) => {
    if (err?.code==='permission-denied'&&joining) return 'Convite indisponível. Confira o link ou peça um novo.';
    if (err?.code==='permission-denied') return 'O Modo Casal não tem acesso a esta sala.';
    if (err?.code==='unavailable'||!online()) return 'Sem conexão. Tente novamente quando voltar à internet.';
    return 'Não foi possível concluir. Tente novamente.';
  };

  function remember(key) {
    if(!who())return;
    try {
      const id='feire.couple.v1.'+who();
      if(key)localStorage.setItem(id,key);else localStorage.removeItem(id);
    }catch{}
  }
  function remembered() {
    try{return parseRoomCode(localStorage.getItem('feire.couple.v1.'+who()));}catch{return null;}
  }
  function say(text='') {
    hello=text;
    $('couple-notice').textContent=text;
  }
  function clearEdit() {
    editing=null;
    $('couple-item-form').reset();
    $('couple-item-submit').textContent='Adicionar';
    $('couple-cancel-edit').hidden=true;
  }
  function disconnect() {
    gen++;
    roomOff?.();listOff?.();roomOff=listOff=null;
    code=null;room=null;items=[];pending=false;listReady=false;cache=true;
    itemPending=new Set();job=false;lockClose=false;
    clearEdit();
    $('couple-copy-current').checked=false;
    $('couple-close-confirm').hidden=true;
  }
  function render() {
    const connected=Boolean(room?.open);
    const loading=Boolean(code&&!room);
    const label=$('couple-btn-label');
    $('couple-mode-btn')?.classList.toggle('connected',connected);
    $('couple-live-dot')?.classList.toggle('hidden',!connected||!able());
    if(label)label.textContent='Casal';
    $('settings-couple-desc').textContent=connected?'Uma lista separada das suas compras pessoais.':'Façam a mesma feira em dois celulares.';
    $('settings-couple-status').textContent=connected?'Abrir lista':'Configurar';
    $('couple-connected-view').classList.toggle('hidden',!connected);
    $('couple-disconnected-view').classList.toggle('hidden',connected||!user);
    $('couple-unavailable').hidden=Boolean(user);
    $('create-room-btn').disabled=job||loading||!online()||!user;
    $('join-room-btn').disabled=job||loading||!online()||!user;
    const copyCount=personalItems().filter(row=>row&&!row.checked).length;
    $('couple-copy-label').textContent='Copiar até '+MAX_ROOM_ITEMS+' produtos pendentes da lista atual, sem preços ('+copyCount+' disponíveis)';
    $('couple-copy-current').disabled=copyCount===0;
    if(!connected){
      $('couple-count').textContent='';
      $('couple-list').replaceChildren();
    } else {
      const owner=room.owner===who();
      const n=items.filter(row=>row.checked).length;
      $('couple-count').textContent=n+' de '+items.length+' no carrinho';
      $('couple-sync-status').textContent=!online()||cache?'Sem conexão com a lista.':!listReady?'Carregando os produtos…':pending||itemPending.size?'Salvando mudanças…':room.guest?'Vocês estão na mesma lista.':'Aguardando a outra pessoa entrar.';
      // Only the owner sees the invitation controls and only until it is used.
      $('couple-copy').hidden=!owner||Boolean(room.guest);
      const shareField=$('couple-share-link');
      shareField.hidden=!owner||Boolean(room.guest);
      if (!shareField.hidden) shareField.value=inviteURL(location.href,code);
      else shareField.value='';
      $('couple-room-action').textContent=owner?'Encerrar lista compartilhada':'Sair da lista compartilhada';
      $('couple-room-action').disabled=lockClose||!able()||pending||itemPending.size>0;
      $('couple-confirm-close').disabled=$('couple-room-action').disabled;
      $('couple-item-submit').disabled=!able()||itemPending.has(editing||'new')||(!editing&&items.length>=MAX_ROOM_ITEMS);
      const waitingPending=itemPending;
      const list=groupRoomItems(items,names).map(group => {
        const note=make('h3',group.name);
        const ul=make('ul',undefined,'couple-items');
        for(const item of group.items){
          const li=make('li');
          const mark=action('', 'btn-secondary couple-toggle',()=>mutate(item.id,()=>sdk.updateDoc(sdk.doc(rows(),item.id),{checked:!item.checked})));
          mark.append(make('span',item.checked?'✓':'○','couple-check'),make('span',item.name+(item.qty?' · '+item.qty:'')));
          mark.setAttribute('aria-label',(item.checked?'Voltar para pendentes: ':'Marcar no carrinho: ')+item.name);
          mark.setAttribute('aria-pressed',String(item.checked));
          mark.disabled=!able()||waitingPending.has(item.id);
          const edit=action('Editar','btn-secondary',()=>beginEdit(item.id));
          edit.disabled=!able()||waitingPending.has(item.id);
          li.append(mark,edit);ul.append(li);
        }
        const block=make('section',undefined,'couple-aisle');
        block.append(note,ul);return block;
      });
      const listView=$('couple-list');
      const focused=document.activeElement;
      const focusKey=focused&&listView.contains(focused)?focused.getAttribute('aria-label'):null;
      listView.replaceChildren(...(list.length?list:[make('p',listReady?'Lista vazia. Adicione o primeiro produto.':'Buscando os produtos…')]));
      if(focusKey)Array.from(listView.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===focusKey)?.focus({preventScroll:true});
      if(editing&&!lookup(editing)){clearEdit();say('O produto não está mais na lista.');}
    }
    if(loading && !hello) $('couple-notice').textContent='Abrindo sua lista compartilhada…';
  }
  function watch(key) {
    const oldNotice=hello;
    disconnect();say(oldNotice);code=key;remember(key);
    const epoch=gen,uid=who();
    roomOff=sdk.onSnapshot(ref(),{includeMetadataChanges:true},snap=>{
      if(!current(epoch,uid))return;
      const data=snap.data();
      if((!data && snap.metadata.fromCache) || (!data?.open && snap.metadata.hasPendingWrites))return;
      if(!data?.open || (data.owner!==uid&&data.guest!==uid)){
        remember(null);disconnect();say('Esta lista foi encerrada ou você perdeu o acesso.');render();return;
      }
      const joined=room&&!room.guest&&data.guest;
      room=data;
      if(joined&&room.owner===uid)say('A outra pessoa entrou. O convite já foi usado.');
      else if(hello==='')say();
      if(!listOff){
        const query=sdk.query(rows(),sdk.orderBy('createdAt','asc'),sdk.limit(200));
        listOff=sdk.onSnapshot(query,{includeMetadataChanges:true},snap=>{
          if(!current(epoch,uid))return;
          items=snap.docs.map(doc=>({id:doc.id,...doc.data()}));
          pending=snap.metadata.hasPendingWrites;cache=snap.metadata.fromCache;listReady=true;render();
        },err=>{
          if(!current(epoch,uid)||lockClose)return;
          if(err?.code==='permission-denied')remember(null);
          disconnect();say(callError(err));render();
        });
      }
      render();
    },err=>{
      if(!current(epoch,uid))return;
      if(err?.code==='permission-denied')remember(null);
      disconnect();say(callError(err));render();
    });
    render();
  }

  async function connect(mode) {
    if(job||code||!who()||!online())return;
    const uid=who(), epoch=gen;
    const key=mode==='create'?crypto.randomUUID().replaceAll('-',''):parseRoomCode(inviteInput.value);
    if(!key){say('Cole o convite ou o código completo de 32 caracteres.');inviteInput.focus();return;}
    job=true;say(mode==='create'?'Criando lista…':'Entrando na lista…');render();
    try{
      if(mode==='create'){
        const copy=$('couple-copy-current').checked?copyPersonalList(personalItems().slice(),classify):[];
        const batch=sdk.writeBatch(db);
        batch.set(ref(key),{owner:uid,guest:'',open:true,createdAt:sdk.serverTimestamp()});
        for(const item of copy){
          batch.set(sdk.doc(rows(key)),{...item,createdAt:sdk.serverTimestamp()});
        }
        await batch.commit();
      }else{
        try { await sdk.updateDoc(ref(key),{guest:uid}); }
        catch(err){
          if(err?.code!=='permission-denied')throw err;
          const existing=await sdk.getDocFromServer(ref(key));
          const data=existing.data();
          if(!data?.open||(data.owner!==uid&&data.guest!==uid))throw err;
        }
      }
      if(!current(epoch,uid))return;
      invited=null;inviteInput.value='';
      try{sessionStorage.removeItem(inviteStorage);}catch{}
      say(mode==='create'?'':'Você entrou na lista compartilhada.');watch(key);
    }catch(err){if(current(epoch,uid))say(callError(err, mode==='join'));}
    finally{if(current(epoch,uid)){job=false;render();}}
  }
  async function mutate(key, write, success) {
    if(!able()||itemPending.has(key))return;
    const uid=who(),epoch=gen;
    itemPending.add(key);render();
    try{ await write(); if(current(epoch,uid))success?.(); }
    catch(err){if(current(epoch,uid))say(callError(err));}
    finally{if(current(epoch,uid)){itemPending.delete(key);render();}}
  }
  function beginEdit(id) {
    const item=lookup(id);
    if(!item)return;
    editing=id;
    $('couple-item-name').value=item.name;
    $('couple-item-qty').value=item.qty;
    $('couple-item-aisle').value=item.aisle;
    $('couple-item-submit').textContent='Salvar edição';
    $('couple-cancel-edit').hidden=false;
    $('couple-remove-item').hidden=false;
    $('couple-item-name').focus();
    render();
  }
  async function closeList() {
    if(!able()||lockClose||pending||itemPending.size)return;
    const epoch=gen,uid=who();
    lockClose=true;render();
    try{
      await sdk.updateDoc(ref(),{open:false});
      if(!current(epoch,uid))return;
      remember(null);disconnect();say('Lista encerrada. Suas compras pessoais continuam iguais.');render();
    }catch(err){if(current(epoch,uid)){lockClose=false;say(callError(err));render();}}
  }
  function share() {
    if(!code||room?.owner!==who()||room.guest)return;
    const url=inviteURL(location.href,code);
    navigator.clipboard?.writeText(url).then(()=>toast('Link copiado. Envie só para quem vai compartilhar a lista.'),()=>{});
    const field=$('couple-share-link');
    field.value=url;
    field.focus();field.select();
  }

  for(const [id,name] of names) $('couple-item-aisle').add(new Option(name,id));
  $('couple-item-aisle').value='mercearia';
  $('couple-item-name').addEventListener('input',()=>{
    const sel=$('couple-item-aisle');
    if(!editing&&!sel.dataset.manual)sel.value=suggest($('couple-item-name').value)||'mercearia';
  });
  $('couple-item-aisle').addEventListener('change',e=>{e.target.dataset.manual='1';});
  $('couple-item-form').addEventListener('reset',()=>{
    delete $('couple-item-aisle').dataset.manual;
    $('couple-remove-item').hidden=true;
    queueMicrotask(()=>{$('couple-item-aisle').value='mercearia';});
  });
  $('couple-item-form').onsubmit=e=>{
    e.preventDefault();
    const id=editing,existing=lookup(id);
    if(id&&!existing)return;
    if(!id&&items.length>=MAX_ROOM_ITEMS){say('Limite de '+MAX_ROOM_ITEMS+' produtos nesta lista.');return;}
    const item=listItem({name:$('couple-item-name').value,qty:$('couple-item-qty').value,aisle:$('couple-item-aisle').value,checked:existing?.checked});
    if(!item)return;
    const {checked,...fields}=item;
    say();
    if(id) mutate(id,()=>sdk.updateDoc(sdk.doc(rows(),id),fields),()=>{clearEdit();$('couple-item-name').focus();});
    else mutate('new',()=>sdk.setDoc(sdk.doc(rows()),{...item,createdAt:sdk.serverTimestamp()}),()=>{clearEdit();$('couple-item-name').focus();});
  };
  $('couple-cancel-edit').onclick=()=>{clearEdit();render();$('couple-item-name').focus();};
  $('couple-remove-item').onclick=()=>{const id=editing;if(id)mutate(id,()=>sdk.deleteDoc(sdk.doc(rows(),id)),clearEdit);};
  $('create-room-btn').onclick=()=>connect('create');
  $('join-room-btn').onclick=()=>connect('join');
  inviteInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();connect('join');}});
  $('couple-copy').onclick=share;
  $('couple-room-action').onclick=()=>{$('couple-close-confirm').hidden=false;$('couple-cancel-close').focus();};
  $('couple-cancel-close').onclick=()=>{$('couple-close-confirm').hidden=true;$('couple-room-action').focus();};
  $('couple-confirm-close').onclick=closeList;
  addEventListener('online',render);addEventListener('offline',render);
  function showInvite() {
    if(!invited)return;
    if(code!==invited)inviteInput.value=invited;
    if(code && code!==invited)say('Encerre a lista atual antes de entrar em outra.');
    try{sessionStorage.removeItem(inviteStorage);}catch{}
    if(pendingLink)history.replaceState(history.state,'',location.pathname+location.search);
    openModal('couple-modal');
    render();
  }
  render();
  return {
    refresh:render,
    authenticate(next){
      if(next?.uid===user?.uid)return;
      disconnect();
      user=next&&!next.isAnonymous?next:null;
      say();
      const key=remembered();
      if(user&&key)watch(key);
      if(user&&invited)showInvite();
      render();
    }
  };
}
