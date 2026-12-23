import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, Pencil, RefreshCw, Send } from 'lucide-react';
import { supabase, businessName } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from './Modal.jsx';
import { DEFAULT_REMINDER, SENT_STATES, peruDay, reminderDate, renderReminder, whatsappPhone } from '../lib/reminders.js';
import '../reminders.css';

const STATUS = {en_cola:'En cola',enviado:'Enviado',entregado:'Entregado',leido:'Leído',fallido:'Fallido'};
async function readAll(makeQuery) {
  const rows=[];
  for(let offset=0;;offset+=500){
    const result=await makeQuery().range(offset,offset+499);
    if(result.error)throw result.error;
    rows.push(...(result.data||[]));
    if((result.data||[]).length<500)return rows;
  }
}

export default function RemindersWorkspace({onMessages}) {
  const {profile}=useAuth();
  const esAdmin=profile?.rol==='admin'&&profile?.activo;
  const [clients,setClients]=useState([]),[appointments,setAppointments]=useState([]),[templates,setTemplates]=useState([]),[logs,setLogs]=useState([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState('todos');
  const [selectedId,setSelectedId]=useState(''),[drafts,setDrafts]=useState({}),[mobileChat,setMobileChat]=useState(false);
  const [templateDraft,setTemplateDraft]=useState(null),[saving,setSaving]=useState(false),[templateError,setTemplateError]=useState('');
  const request=useRef(0),history=useRef(null),editor=useRef(null);
  const business=localStorage.getItem('barberia-business-name')||businessName;
  const load=useCallback(async()=>{
    const current=++request.current;
    setLoading(true);setError('');
    try{
      const start=peruDay()+'T00:00:00-05:00';
      const [c,t,l,a]=await Promise.all([
        readAll(()=>supabase.from('clientes').select('id,nombre_completo,telefono,correo').order('nombre_completo').order('id')),
        readAll(()=>supabase.from('plantillas_mensaje').select('*').order('creado_en',{ascending:false}).order('id')),
        readAll(()=>supabase.from('registro_mensajes').select('id,cliente_id,plantilla_id,canal,estado,error,enviado_en,creado_en,plantillas_mensaje(nombre)').order('creado_en',{ascending:false}).order('id')),
        readAll(()=>{
          let q=supabase.from('citas').select('id,cliente_id,barbero_id,inicia_en,estado,servicios(nombre)').gte('inicia_en',start).not('estado','in','(cancelada,no_asistio)').order('inicia_en').order('id');
          return profile?.rol==='barbero'?q.eq('barbero_id',profile.id):q;
        }),
      ]);
      if(current!==request.current)return;
      setClients(c);setTemplates(t);setLogs(l);setAppointments(a);
      setSelectedId(previous=>c.some(client=>client.id===previous)?previous:c[0]?.id||'');
    }catch{if(current===request.current)setError('No se pudieron cargar los recordatorios. Comprueba la conexión y vuelve a intentar.');}
    finally{if(current===request.current)setLoading(false);}
  },[profile?.id,profile?.rol]);
  useEffect(()=>{load();return()=>{request.current++;};},[load]);

  const upcoming=useMemo(()=>{
    const map=new Map();const now=Date.now();
    for(const appointment of appointments){if(appointment.estado!=='realizada'&&new Date(appointment.inicia_en).getTime()>=now&&!map.has(appointment.cliente_id))map.set(appointment.cliente_id,appointment);}
    return map;
  },[appointments]);
  const whatsappLogs=useMemo(()=>logs.filter(log=>log.canal==='whatsapp'),[logs]);
  const sentClients=useMemo(()=>new Set(whatsappLogs.filter(log=>SENT_STATES.includes(log.estado)).map(log=>log.cliente_id)),[whatsappLogs]);
  const lastLogs=useMemo(()=>{const map=new Map();for(const log of whatsappLogs){if(!map.has(log.cliente_id))map.set(log.cliente_id,log);}return map;},[whatsappLogs]);
  const visibleClients=clients.filter(client=>{
    const term=search.trim().toLocaleLowerCase('es');
    const matches=!term||client.nombre_completo.toLocaleLowerCase('es').includes(term)||(client.telefono||'').replace(/\s/g,'').includes(term.replace(/\s/g,''));
    return matches&&(filter!=='pendientes'||upcoming.get(client.id)?.estado==='pendiente')&&(filter!=='enviados'||sentClients.has(client.id));
  });
  const client=clients.find(c=>c.id===selectedId),next=upcoming.get(selectedId);
  const clientLogs=whatsappLogs.filter(log=>log.cliente_id===selectedId).slice(0,30).reverse();
  const defaultBody=next?DEFAULT_REMINDER:'Hola {{nombre}}, te escribimos de {{barberia}}. ¿Te gustaría reservar una cita?';
  const message=client?(drafts[selectedId]??renderReminder(defaultBody,client,next?.inicia_en,business)):'';
  const phone=whatsappPhone(client?.telefono);
  const href=client&&phone&&message.trim()?`https://wa.me/${phone}?text=${encodeURIComponent(message.trim())}`:null;
  const today=peruDay(),todayAppointments=appointments.filter(a=>peruDay(a.inicia_en)===today);
  const stats={sent:whatsappLogs.filter(log=>log.enviado_en&&peruDay(log.enviado_en)===today&&SENT_STATES.includes(log.estado)).length,confirmed:todayAppointments.filter(a=>a.estado==='confirmada').length,pending:todayAppointments.filter(a=>a.estado==='pendiente').length};
  const choose=client=>{setSelectedId(client.id);setMobileChat(true);};
  const apply=body=>{if(!client)return;setDrafts(current=>({...current,[selectedId]:renderReminder(body,client,next?.inicia_en,business)}));editor.current?.focus();};
  useEffect(()=>{if(history.current)history.current.scrollTop=history.current.scrollHeight;},[selectedId,logs]);

  async function saveTemplate(event){
    event.preventDefault();if(saving||!esAdmin)return;
    const payload={nombre:templateDraft.nombre.trim(),canal:templateDraft.canal,cuerpo:templateDraft.cuerpo.trim(),activa:templateDraft.activa,disparador:templateDraft.disparador||null};
    if(!payload.nombre||!payload.cuerpo){setTemplateError('Completa el nombre y el mensaje.');return;}
    setSaving(true);setTemplateError('');
    try{
      const result=templateDraft.id?await supabase.from('plantillas_mensaje').update(payload).eq('id',templateDraft.id).select('id').single():await supabase.from('plantillas_mensaje').insert(payload);
      if(result.error){setTemplateError('No se pudo guardar la plantilla. Comprueba tu acceso de administrador.');return;}
      setTemplateDraft(null);await load();
    }catch{setTemplateError('No se pudo conectar. Inténtalo nuevamente.');}
    finally{setSaving(false);}
  }
  const editTemplate=value=>{setTemplateError('');setTemplateDraft(value);};
  const context=<ReminderContext next={next} templates={templates} esAdmin={esAdmin} hasClient={Boolean(client)} stats={stats} apply={apply} editTemplate={editTemplate}/>;

  return <section className="reminders-page">
    <div className="flex items-center justify-between gap-3"><h1 className="font-headline-lg text-headline-lg-mobile lg:text-headline-lg">Recordatorios</h1><div className="flex gap-2">{onMessages&&<button type="button" className="btn-ghost" onClick={onMessages}>Chat de clientes</button>}<button type="button" className="btn-ghost !px-3" onClick={load} disabled={loading} aria-label="Actualizar recordatorios"><RefreshCw size={16}/></button>{esAdmin&&<button type="button" className="btn-primary" onClick={()=>editTemplate({nombre:'',canal:'whatsapp',cuerpo:DEFAULT_REMINDER,disparador:'recordatorio_24h',activa:true})}><Plus size={16}/>Plantilla</button>}</div></div>
    <p className="mt-1 text-body-sm text-on-surface-variant">Mensajes y próximas citas de tus clientes.</p>
    {error&&<div role="alert" className="card mt-4 text-error">{error}<button className="btn-ghost ml-3" onClick={load}>Reintentar</button></div>}
    {loading?<div role="status" className="card mt-4 text-on-surface-variant">Cargando clientes y recordatorios…</div>:!error&&<div className={`reminders-workspace mt-4 ${mobileChat?'reminders-chat-open':''}`}>
      <section className="reminders-contacts" aria-label="Clientes para recordatorios">
        <div className="reminders-column-head"><h2 className="text-title-lg">Clientes <span className="text-body-sm text-on-surface-variant">{clients.length}</span></h2><input type="search" className="input mt-3" placeholder="Buscar cliente o teléfono" aria-label="Buscar cliente para recordatorio" value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <div className="reminders-filters" role="group" aria-label="Filtrar clientes">{[['todos','Todos'],['pendientes','Por confirmar'],['enviados','Enviados']].map(([value,label])=><button type="button" key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}</button>)}</div>
        <ul className="reminders-client-list">{visibleClients.map(item=>{
          const appointment=upcoming.get(item.id),log=lastLogs.get(item.id);
          return <li key={item.id}><button type="button" className="reminders-client" aria-pressed={selectedId===item.id} onClick={()=>choose(item)}><span className="reminders-avatar" aria-hidden="true">{item.nombre_completo.slice(0,1).toUpperCase()}</span><span className="reminders-client-info"><strong>{item.nombre_completo}</strong><span>{appointment?reminderDate(appointment.inicia_en):log?STATUS[log.estado]||log.estado:'Sin cita próxima'}</span></span>{appointment?.estado==='pendiente'&&<span className="reminders-pending-dot" title="Cita por confirmar"/>}</button></li>;
        })}{!visibleClients.length&&<li className="reminders-empty">{clients.length?'No hay clientes con este filtro.':'Aún no hay clientes.'}<Link to="/clientes" className="mt-2 block underline">Abrir Clientes</Link></li>}</ul>
      </section>
      <section className="reminders-chat" aria-label="Preparar mensaje">
        {client?<><header className="reminders-chat-head"><button type="button" className="reminders-back" aria-label="Volver a la lista de clientes" onClick={()=>setMobileChat(false)}><ArrowLeft size={20}/></button><span className="reminders-avatar" aria-hidden="true">{client.nombre_completo.slice(0,1).toUpperCase()}</span><div className="min-w-0"><h2 className="break-words font-semibold">{client.nombre_completo}</h2><p className="text-body-sm text-on-surface-variant">{client.telefono||'Sin teléfono registrado'} · WhatsApp</p></div></header>
        <details className="reminders-context-mobile"><summary>Próxima cita y mensajes rápidos</summary>{context}</details>
        <div className="reminders-history" ref={history}>
          <p className="reminders-history-caption">Actividad de WhatsApp</p>
          {clientLogs.length?clientLogs.map(log=><article key={log.id} className="reminders-event"><p className="font-medium">{log.plantillas_mensaje?.nombre||'Registro de WhatsApp'}</p><p className="mt-1 text-body-sm text-on-surface-variant">{STATUS[log.estado]||log.estado} · {reminderDate(log.enviado_en||log.creado_en)}</p>{log.estado==='fallido'&&<p className="mt-1 text-body-sm text-error">No se pudo completar el envío.</p>}</article>):<p className="reminders-empty">No hay envíos registrados para este cliente. Las respuestas se consultan en WhatsApp.</p>}
          {clientLogs.length===30&&<p className="text-body-sm text-on-surface-variant">Se muestran los últimos 30 registros.</p>}
          <div className="reminders-preview"><p className="mb-2 text-body-sm text-on-surface-variant">Vista previa · Sin enviar</p><p className="whitespace-pre-wrap break-words">{message.trim()||'Escribe un mensaje o elige una plantilla.'}</p></div>
        </div>
        <div className="reminders-composer"><label className="sr-only" htmlFor="reminder-message">Mensaje para {client.nombre_completo}</label><textarea id="reminder-message" ref={editor} className="input" rows={3} maxLength={4000} placeholder="Escribe un mensaje" value={message} onChange={e=>setDrafts(current=>({...current,[selectedId]:e.target.value}))}/>{href?<a className="btn-primary" href={href} target="_blank" rel="noreferrer"><Send size={16}/>Abrir WhatsApp</a>:<button className="btn-primary" disabled><Send size={16}/>Abrir WhatsApp</button>}<p className="text-body-sm text-on-surface-variant">{!phone?'Añade un teléfono válido en Clientes para abrir WhatsApp.':'Revisa y envía el mensaje en WhatsApp. Abrirlo aquí no confirma el envío.'}</p></div>
        </>:<div className="reminders-empty">Selecciona un cliente para preparar su mensaje.</div>}
      </section>
      <aside className="reminders-context" aria-label="Cita, plantillas y actividad">{context}</aside>
    </div>}
    {esAdmin&&templateDraft&&<Modal title={templateDraft.id?'Editar plantilla':'Nueva plantilla'} onClose={()=>{if(!saving)setTemplateDraft(null);}}><form onSubmit={saveTemplate}><fieldset disabled={saving} className="grid gap-4"><label className="space-y-1"><span className="text-label-lg">Nombre</span><input className="input" required maxLength={100} value={templateDraft.nombre} onChange={e=>setTemplateDraft({...templateDraft,nombre:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Canal</span><select className="input" value={templateDraft.canal} onChange={e=>setTemplateDraft({...templateDraft,canal:e.target.value})}><option value="whatsapp">WhatsApp</option><option value="correo">Correo</option></select></label><label className="space-y-1"><span className="text-label-lg">Mensaje</span><textarea className="input min-h-32" required maxLength={4000} value={templateDraft.cuerpo} onChange={e=>setTemplateDraft({...templateDraft,cuerpo:e.target.value})} aria-describedby="reminder-variables"/></label><p id="reminder-variables" className="text-body-sm text-on-surface-variant">Variables: {'{{nombre}}'}, {'{{barberia}}'}, {'{{fecha}}'}.</p><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={templateDraft.activa} onChange={e=>setTemplateDraft({...templateDraft,activa:e.target.checked})}/>Plantilla activa</label>{templateError&&<p role="alert" className="text-error">{templateError}</p>}<div className="flex gap-3"><button className="btn-primary" disabled={saving}>{saving?'Guardando…':'Guardar plantilla'}</button><button type="button" className="btn-ghost" onClick={()=>setTemplateDraft(null)}>Cancelar</button></div></fieldset></form></Modal>}
  </section>;
}

function ReminderContext({next,templates,esAdmin,hasClient,stats,apply,editTemplate}) {
  const quick=[['Pedir confirmación',DEFAULT_REMINDER],['Recordar próxima cita','Hola {{nombre}}, te esperamos el {{fecha}} en {{barberia}}. ¡Hasta pronto!'],['Invitar a reservar','Hola {{nombre}}, hace tiempo que no te vemos en {{barberia}}. ¿Te gustaría reservar una nueva cita?']];
  return <>
    <div className="reminders-side-section"><h2>Próxima cita</h2>{next?<div className="reminders-appointment"><p className="font-semibold">{next.servicios?.nombre||'Servicio'}</p><p className="mt-1 text-body-sm">{reminderDate(next.inicia_en)}</p><p className="mt-2 text-body-sm text-on-surface-variant">{next.estado==='confirmada'?'Confirmada en la agenda':'Pendiente de confirmación'}</p></div>:<p className="text-body-sm text-on-surface-variant">Sin cita próxima.</p>}<Link className="mt-3 inline-block text-body-sm underline" to="/agenda">Abrir agenda</Link></div>
    <div className="reminders-side-section"><h2>Mensajes rápidos</h2><div className="reminders-quick">{quick.map(([label,body],index)=><button type="button" key={label} disabled={!hasClient||(index<2&&!next)} onClick={()=>apply(body)}>{label}</button>)}</div></div>
    <div className="reminders-side-section"><h2>Plantillas del negocio</h2>{templates.length?<div className="reminders-quick">{templates.map(template=><div className="reminders-template" key={template.id}><button type="button" disabled={!hasClient||!template.activa||template.canal!=='whatsapp'} onClick={()=>apply(template.cuerpo)}><span>{template.nombre}</span>{(!template.activa||template.canal!=='whatsapp')&&<small>{!template.activa?'Pausada':'Correo'}</small>}</button>{esAdmin&&<button type="button" className="reminders-template-edit" aria-label={`Editar plantilla ${template.nombre}`} onClick={()=>editTemplate({...template})}><Pencil size={14}/></button>}</div>)}</div>:<p className="text-body-sm text-on-surface-variant">Todavía no hay plantillas guardadas.</p>}</div>
    <div className="reminders-side-section"><h2>Hoy · Hora de Perú</h2><dl className="reminders-stats"><div><dt>Envíos registrados</dt><dd>{stats.sent}</dd></div><div><dt>Citas confirmadas</dt><dd>{stats.confirmed}</dd></div><div><dt>Citas por confirmar</dt><dd>{stats.pending}</dd></div></dl></div>
  </>;
}
