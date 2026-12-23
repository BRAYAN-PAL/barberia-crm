import test from 'node:test';
import assert from 'node:assert/strict';
import {announcementRecipients,prepareAnnouncement} from './announcements.js';
const chats=[{owner:'phone-a',name:'Carlos'},{owner:'phone-b',name:'Carlos'},{owner:'phone-a',name:'Carlos'}];
const clients=[{id:'client-a',nombre_completo:'Carlos Ramírez',registrado:true},{id:'client-b',nombre_completo:'Carlos Pérez',registrado:false}];
const contacts=[{owner:'phone-a',cliente_id:'client-a'},{owner:'phone-b',cliente_id:'client-b'}];
test('el anuncio llega una vez por instalación sin unir nombres iguales',()=>{
 const recipients=announcementRecipients(chats,contacts,clients,'todos');
 assert.equal(recipients.length,2);assert.equal(recipients[0].displayName,'Carlos Ramírez');
});
test('el grupo de registrados excluye fichas no registradas y contactos sin vínculo',()=>{
 const recipients=announcementRecipients([...chats,{owner:'phone-c',name:'Otro'}],contacts,clients,'registrados');
 assert.deepEqual(recipients.map(item=>item.owner),['phone-a']);
});
test('genera IDs distintos por destinatario, conserva el lote y personaliza sin enviar',()=>{
 let counter=0;
 const rows=prepareAnnouncement('Hola {{nombre}}, hoy hay oferta en {{barberia}}.',announcementRecipients(chats,contacts,clients,'todos'),'Mi Barbería',()=>`id-${++counter}`);
 assert.equal(rows.length,2);assert.notEqual(rows[0].id,rows[1].id);assert.equal(rows[0].batch,rows[1].batch);
 assert.equal(rows[0].text,'Hola Carlos Ramírez, hoy hay oferta en Mi Barbería.');
 assert.equal(rows[1].text,'Hola Carlos Pérez, hoy hay oferta en Mi Barbería.');
 assert.ok(!rows[0].seq); // no se simula una confirmación de entrega
});
test('valida todo el lote antes de encolarlo y rechaza fechas individuales',()=>{
 for(const [body,recipients] of [['',chats],['Oferta',[]],['Cita {{fecha}}',chats],['x'.repeat(2001),chats]])assert.throws(()=>prepareAnnouncement(body,recipients,'Barbería'));
 assert.throws(()=>prepareAnnouncement('x'.repeat(1990)+'{{nombre}}',[{owner:'a',name:'Carlos',displayName:'Nombre de más de diez caracteres'}],'Barbería'));
});
