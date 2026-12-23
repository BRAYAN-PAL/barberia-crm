export function announcementRecipients(conversations, contacts, clients, audience) {
  const registered=new Set(clients.filter(client=>client.registrado).map(client=>client.id));
  const links=new Map(contacts.map(contact=>[contact.owner,contact.cliente_id]));
  const names=new Map(clients.map(client=>[client.id,client.nombre_completo]));
  return [...new Map(conversations.filter(chat=>audience==='todos'||registered.has(links.get(chat.owner)))
    .map(chat=>[chat.owner,{owner:chat.owner,name:chat.name,displayName:names.get(links.get(chat.owner))||chat.name}])).values()];
}

export function prepareAnnouncement(body, recipients, business, uuid=()=>crypto.randomUUID()) {
  if(!body.trim()||body.length>2000)throw new Error('Escribe un mensaje de hasta 2000 caracteres.');
  if(!recipients.length)throw new Error('No hay clientes con app en este grupo.');
  if(body.includes('{{fecha}}'))throw new Error('Para anuncios generales usa nombre y barbería. Las fechas de citas se envían desde cada chat.');
  const batch=uuid(),date=new Date().toISOString();
  return recipients.map(recipient=>{
    const text=body.trim().replaceAll('{{nombre}}',recipient.displayName).replaceAll('{{barberia}}',business);
    if(text.length>2000)throw new Error('El mensaje supera 2000 caracteres al agregar los nombres. Acórtalo antes de enviar.');
    return {id:uuid(),owner:recipient.owner,name:recipient.name.slice(0,60),text,direction:'pc',date,batch};
  });
}
