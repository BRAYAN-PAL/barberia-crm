import { useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { announcementRecipients, prepareAnnouncement } from '../lib/announcements.js';
import { readLocal,saveLocal } from '../lib/sheetsChat.js';
import Modal from './Modal.jsx';

export default function AnnouncementComposer({conversations,contacts,clients,business,templates,onTemplates,onClose,onQueue,profileId}) {
  const draftKey=`crm.announcement.draft:${profileId}`;
  const [audience,setAudience]=useState('todos'),[body,setBody]=useState(()=>readLocal(draftKey,''));
  const [title,setTitle]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const submitted=useRef(false);
  const recipients=useMemo(()=>announcementRecipients(conversations,contacts,clients,audience),[conversations,contacts,clients,audience]);
  function edit(text){setBody(text);try{saveLocal(draftKey,text);}catch{setError('No se pudo conservar el borrador en este dispositivo.');}}
  async function saveTemplate(){
    if(saving)return;
    if(!title.trim()||!body.trim()){setError('Pon un título y escribe el mensaje para guardarlo.');return;}
    setSaving(true);setError('');
    try{
      const {data,error:failure}=await supabase.from('mensajeria_plantillas').insert({nombre:title.trim(),cuerpo:body.trim()}).select('id,nombre,cuerpo').single();
      if(failure)throw failure;
      onTemplates(data);setTitle('');
    }catch{setError('No se pudo guardar el mensaje. Revisa tu conexión y vuelve a intentar.');}
    finally{setSaving(false);}
  }
  function queue(event){
    event.preventDefault();if(submitted.current)return;setError('');
    try{
      const entries=prepareAnnouncement(body,recipients,business);
      if(onQueue(entries)) {submitted.current=true;try{saveLocal(draftKey,'');}catch{/* El envío ya está guardado. */}onClose();}
      else setError('No se pudo conservar el envío en este dispositivo. Libera espacio e intenta otra vez.');
    }catch(failure){setError(failure.message);}
  }
  const preview=body.replaceAll('{{nombre}}',recipients[0]?.displayName||'Nombre del cliente').replaceAll('{{barberia}}',business);
  return <Modal title="Anuncio para tus clientes" onClose={()=>{if(!saving)onClose();}}><form onSubmit={queue} className="grid gap-4"><label className="grid gap-2">Enviar a<select className="input" value={audience} onChange={event=>setAudience(event.target.value)}><option value="todos">Todos los contactos con la app</option><option value="registrados">Solo clientes registrados y vinculados</option></select></label><p className="text-body-sm text-on-surface-variant">{recipients.length} {recipients.length===1?'teléfono recibirá':'teléfonos recibirán'} el anuncio. Se enviará una copia por teléfono con app; las fichas sin app no pueden recibirlo.</p><label className="grid gap-2">Mensaje guardado<select className="input" value="" onChange={event=>{if(event.target.value)edit(event.target.value);}}><option value="">Escribir uno nuevo o elegir…</option><option value="Hola {{nombre}}, hoy tenemos una oferta especial en {{barberia}}. Escríbenos para conocerla y reservar tu cita.">Ejemplo: oferta de hoy</option>{templates.map(template=><option key={template.id} value={template.cuerpo}>{template.nombre}</option>)}</select></label><label className="grid gap-2">Mensaje<textarea className="input min-h-32" maxLength={2000} required value={body} onChange={event=>edit(event.target.value)} placeholder="Hoy tenemos una oferta…"/></label><p className="text-body-sm text-on-surface-variant">Puedes usar {'{{nombre}}'} y {'{{barberia}}'}. {body.length}/2000</p><div className="announcement-preview"><p className="text-body-sm">Vista previa · {recipients[0]?.displayName||'Cliente'}</p><p>{preview.trim()||'Tu mensaje aparecerá aquí.'}</p></div><details className="announcement-save"><summary>Guardar para reutilizar</summary><div className="flex gap-2 mt-3"><input className="input" aria-label="Título del mensaje guardado" maxLength={100} placeholder="Por ejemplo: Oferta de viernes" value={title} onChange={event=>setTitle(event.target.value)}/><button type="button" className="btn-ghost" disabled={saving} onClick={saveTemplate}>{saving?'Guardando…':'Guardar'}</button></div></details>{error&&<p role="alert" className="text-error">{error}</p>}<p className="text-body-sm text-on-surface-variant">Mantén Recordatorios abierto hasta completar el envío. Los pendientes continuarán al reabrir aquí. Con la app del cliente cerrada, los avisos llegan en las revisiones periódicas de Android.</p><button className="btn-primary announcement-submit" disabled={!body.trim()||!recipients.length||saving}>Enviar anuncio a {recipients.length}</button></form></Modal>;
}
