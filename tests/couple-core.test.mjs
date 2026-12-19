import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoomCode, inviteURL, copyPersonalList, listItem, groupRoomItems, MAX_ROOM_ITEMS } from '../couple-core.mjs';

const code='fa130c2a5a374241923c0356be95defc';

test('convite aceita link ou código e não expõe o código na URL enviada ao servidor',()=>{
  const url=inviteURL('https://example.test/feire/?demo#old',code);
  assert.equal(url,'https://example.test/feire/#casal='+code);
  assert.equal(parseRoomCode(url),code);
  assert.equal(parseRoomCode(code.toUpperCase()),code);
  assert.equal(parseRoomCode('FEIRA-1234'),null);
  assert.equal(parseRoomCode('https://example.test/?casal='+code),null);
});

test('copia só produtos pendentes e nunca inclui dados pessoais ou preços',()=>{
  const source=[
    {name:' Banana ',qty:' 2 kg ',category:'frutas',price:'9.10',pickedQty:'1 kg',checkedBy:'A',id:'personal'},
    {name:'Maçã',category:'frutas',checked:true,budget:100},
    {name:'Café',category:'custom-1',months:[{}]},
  ];
  assert.deepEqual(copyPersonalList(source,()=> 'bebidas'),[
    {name:'Banana',qty:'2 kg',aisle:'frutas',checked:false},
    {name:'Café',qty:'',aisle:'bebidas',checked:false},
  ]);
  assert.equal(copyPersonalList(Array(MAX_ROOM_ITEMS+1).fill(source[0]),()=> 'bebidas').length,MAX_ROOM_ITEMS);
});

test('normaliza os campos da lista e mostra pendentes antes dos marcados',()=>{
  assert.equal(listItem({name:'   '}),null);
  assert.equal(listItem({name:' a'.repeat(100),qty:'b'.repeat(45),aisle:'outro'}).qty.length,40);
  const groups=groupRoomItems([{name:'Maçã',checked:true,aisle:'frutas'},{name:'Banana',checked:false,aisle:'frutas'}],new Map([['frutas','Frutas']]));
  assert.deepEqual(groups[0].items.map(x=>x.name),['Banana','Maçã']);
});
