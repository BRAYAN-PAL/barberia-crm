import test from 'node:test';
import assert from 'node:assert/strict';
import {delivery, groups, mergeMessages, validEndpoint} from './sheetsChat.js';

const incoming = {id:'message-a',owner:'installation-a',name:'Carlos',text:'Hola',seq:2,direction:'android'};
test('solo permite implementaciones HTTPS de Google, sin credenciales ni query', () => {
  assert.equal(validEndpoint('https://script.google.com/macros/s/example_123/exec'), 'https://script.google.com/macros/s/example_123/exec');
  for (const url of ['http://script.google.com/macros/s/a/exec','https://script.google.com.evil.test/macros/s/a/exec','https://user:secret@script.google.com/macros/s/a/exec','https://script.google.com/macros/s/a/exec?key=x']) assert.throws(() => validEndpoint(url));
});
test('un reintento del mismo UUID no duplica el historial', () => {
  assert.deepEqual(mergeMessages([incoming], [incoming]), [incoming]);
  assert.throws(() => mergeMessages([], [{...incoming,seq:'2'}]));
});
test('agrupa instalaciones diferentes aunque tengan el mismo nombre', () => {
  const other = {...incoming,id:'message-b',owner:'installation-b',seq:3};
  const list = groups([incoming,other], {}, {'installation-a':2});
  assert.equal(list.length,2);
  assert.equal(list.find(group => group.owner === 'installation-a').unread,0);
  assert.equal(list.find(group => group.owner === 'installation-b').unread,1);
});
test('un POST opaco no permite mostrar check; recibido y leído requieren secuencia', () => {
  assert.equal(delivery({id:'pending'}), 'pending');
  assert.equal(delivery(incoming, {received:1,read:1}), 'sent');
  assert.equal(delivery(incoming, {received:2,read:1}), 'received');
  assert.equal(delivery(incoming, {received:2,read:2}), 'read');
});
