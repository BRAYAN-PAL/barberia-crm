import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, Clock3, Send, Volume2, VolumeX, Megaphone, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { businessName, supabase } from '../lib/supabase.js';
import { DEFAULT_REMINDER, renderReminder } from '../lib/reminders.js';
import { delivery, groups, mergeMessages, readLocal, saveLocal } from '../lib/sheetsChat.js';
import { chatRequest } from '../lib/chatGateway.js';
import ChatClientLink from './ChatClientLink.jsx';
import AnnouncementComposer from './AnnouncementComposer.jsx';
import '../reminders.css';
import '../sheets-chat.css';

const clock = value => new Date(value).toLocaleTimeString('es-PE', {hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima'});
const dateLabel = value => new Date(value).toLocaleDateString('es-PE', {day: 'numeric', month: 'long', timeZone: 'America/Lima'});
const visible = () => document.visibilityState === 'visible' && document.hasFocus();

export default function SheetsReminders() {
  const {profile} = useAuth();
  const esAdmin=profile.rol==='admin' && profile.activo;
  const [contacts,setContacts]=useState([]),[clients,setClients]=useState([]),[appointments,setAppointments]=useState([]),[dataError,setDataError]=useState('');
  const [error, setError] = useState(''), [localError, setLocalError] = useState('');
  const [messages, setMessages] = useState([]), [states, setStates] = useState({});
  const [selected, setSelected] = useState(''), [search, setSearch] = useState(''), [mobileChat, setMobileChat] = useState(false);
  const [connected, setConnected] = useState(false), [syncing, setSyncing] = useState(false), [tick, setTick] = useState(Date.now());
  const [sound, setSound] = useState(false), [templates, setTemplates] = useState([]);
  const [namespace]=useState(()=>{const key=`crm.sheets.namespace:${profile.id}`;let value=readLocal(key,null);if(!value){value=readLocal(`crm.sheets.connection:${profile.id}`,null)?.url||'internal';try{saveLocal(key,value);}catch{/* El editor informará si no puede guardar. */}}return value;});
  const storage = `crm.sheets.chat:${profile.id}:${namespace}`;
  const [local, setLocal] = useState(() => readLocal(storage, {drafts: {}, outbox: [], reads: {}}));
  const localRef = useRef(local), model = useRef({messages: [], states: {}, cursor: 1, api: 0, offset: 0});
  const selection = useRef(''), typing = useRef(0), list = useRef(null), audio = useRef(null), soundRef = useRef(false);
  const soundPlayed = useRef(new Set()), presenceAt = useRef(0), renderedOwner = useRef('');
  const chatHeading = useRef(null), conversationTrigger = useRef(null), searchInput = useRef(null);
  const focusAfterViewChange = useRef(null);
  const [messageAnnouncement, setMessageAnnouncement] = useState(null);
  const [reload, setReload] = useState(0);
  const [showAnnouncement,setShowAnnouncement]=useState(false),[ready,setReady]=useState(false),[filter,setFilter]=useState('todos');
  const business = localStorage.getItem('barberia-business-name') || businessName;

  function persist(next) {
    try { saveLocal(storage, next); localRef.current = next; setLocal(next); setLocalError(''); return true; }
    catch { setLocalError('No se pudo guardar en este dispositivo. Libera espacio antes de enviar; tu texto sigue en el editor.'); return false; }
  }
  const persistRef = useRef(persist); persistRef.current = persist;
  function tone(kind) {
    if (!soundRef.current || !audio.current || audio.current.state !== 'running') return;
    const oscillator = audio.current.createOscillator(), gain = audio.current.createGain(), now = audio.current.currentTime;
    oscillator.connect(gain); gain.connect(audio.current.destination);
    oscillator.frequency.setValueAtTime(kind === 'send' ? 560 : 840, now);
    oscillator.frequency.linearRampToValueAtTime(kind === 'send' ? 740 : 620, now + .15);
    gain.gain.setValueAtTime(.045, now); gain.gain.exponentialRampToValueAtTime(.001, now + .18);
    oscillator.start(); oscillator.stop(now + .19);
  }
  async function toggleSound() {
    try {
      if (!audio.current) audio.current = new (window.AudioContext || window.webkitAudioContext)();
      await audio.current.resume(); soundRef.current = !soundRef.current; setSound(soundRef.current);
      if (soundRef.current) tone('receive');
    } catch { setLocalError('Este navegador no permitió activar el sonido.'); }
  }

  async function loadClientData() {
    try {
      async function all(makeQuery){const result=[];for(let offset=0;;offset+=500){const {data,error}=await makeQuery().range(offset,offset+499);if(error)throw error;result.push(...(data||[]));if((data||[]).length<500)return result;}}
      const [people,upcoming]=await Promise.all([
        all(()=>supabase.from('clientes').select('id,nombre_completo,telefono,registrado').order('nombre_completo').order('id')),
        all(()=>supabase.from('citas').select('id,cliente_id,inicia_en,estado,servicios(nombre)').gte('inicia_en',new Date().toISOString()).in('estado',['pendiente','confirmada']).order('inicia_en').order('id')),
      ]);
      setClients(people);setAppointments(upcoming);setDataError('');
    } catch {setDataError('No se pudieron cargar las fichas y citas. Actualiza la página para volver a intentar.');}
  }
  useEffect(()=>{loadClientData();},[]);
  useEffect(() => {
    let alive = true;
    supabase.from('mensajeria_plantillas').select('id,nombre,cuerpo').order('nombre').then(({data}) => { if (alive) setTemplates(data || []); });
    return () => { alive = false; };
  }, []);
  useEffect(() => () => { audio.current?.close(); }, []);

  useEffect(() => {
    const saved = readLocal(storage, {drafts: {}, outbox: [], reads: {}});
    localRef.current = saved; setLocal(saved); model.current = {messages: [], states: {}, cursor: 1, api: 0, offset: 0};
    setMessages([]); setStates({}); setSelected(''); selection.current = ''; typing.current = 0; setMobileChat(false);
    setMessageAnnouncement(null); setReady(false);setConnected(false); setError(''); presenceAt.current = 0; soundPlayed.current.clear();

    let stopped = false, timer, boot = true, ownersOffset = 0;
    const controller = new AbortController();
    const attempted = new Map();
    async function cycle() {
      if (stopped) return;
      // This entire cycle is serial: list -> one upload -> presence -> delay.
      // No setInterval or separate send/presence loop can overlap a slow request.
      if (document.visibilityState !== 'visible') { timer = setTimeout(cycle, 1000); return; }
      setSyncing(true);
      try {
        const data = await chatRequest({action:'list',after:model.current.cursor},controller.signal);
        if (stopped) return;
        if (data.apiVersion < 3 || !Number.isSafeInteger(data.cursor) || data.cursor < model.current.cursor || !Array.isArray(data.messages)) throw new Error('Actualiza Code.gs a la versión 3 compatible del ZIP. Si cambiaste filas de la hoja, pulsa Volver a sincronizar.');
        const oldIds = new Set(model.current.messages.map(m => m.id));
        const merged = mergeMessages(model.current.messages, data.messages);
        if (merged.some(m => m.seq > data.cursor)) throw new Error('La secuencia de Google no es válida.');
        model.current = {messages: merged, states: data.states || {}, cursor: data.cursor, api: data.apiVersion, offset: Number(data.serverTime) - Date.now() || 0};
        const ids = new Set(merged.map(m => m.id));
        const pending = localRef.current.outbox;
        if (pending.some(m => ids.has(m.id))) {
          for (const m of pending.filter(m => ids.has(m.id))) { if (!soundPlayed.current.has(m.id)) { soundPlayed.current.add(m.id); tone('send'); } }
          persistRef.current({...localRef.current, outbox: pending.filter(m => !ids.has(m.id))});
        }
        if (!boot) {
          const incoming = merged.filter(m => m.direction === 'android' && !oldIds.has(m.id));
          if (incoming.length) tone('receive');
          const currentMessages = incoming.filter(m => m.owner === selection.current);
          if (currentMessages.length) {
            const latest = currentMessages.at(-1);
            const text = currentMessages.length === 1 ? 'Nuevo mensaje' : `${currentMessages.length} mensajes nuevos`;
            setMessageAnnouncement({ id: latest.id, text: `${text} de ${latest.name || 'este cliente'}` });
          }
        }
        if (!data.hasMore) {boot = false;setReady(true);}
        setMessages(merged); setStates(data.states || {}); setContacts(data.contacts || []); setTick(Date.now()); setConnected(true); setError('');
        if (!data.hasMore) {
          const next = localRef.current.outbox.find(m => Date.now() - (attempted.get(m.id) || 0) > 8000);
          if (next) {
            attempted.set(next.id, Date.now());
            await chatRequest({action:'send',id:next.id,owner:next.owner,name:next.name,text:next.text},controller.signal);
          }
          if (stopped) return;
          if (Date.now() - presenceAt.current >= 3000) {
            const owners = [...new Set(merged.map(m => m.owner))];
            const batch = owners.slice(ownersOffset, ownersOffset + 100);
            // Keep the selected chat in each batch, even with more than 100 owners.
            if (selection.current && !batch.includes(selection.current)) batch.splice(0, 1, selection.current);
            ownersOffset = ownersOffset + 100 >= owners.length ? 0 : ownersOffset + 100;
            if (batch.length) {
              await chatRequest({action: 'presence', states: batch.map(owner => ({owner, received: data.cursor, read: Math.min(data.cursor, Math.max(localRef.current.reads[owner] || 1, data.states?.[owner]?.pc?.read || 1)), typing: owner === selection.current && visible() && Date.now() - typing.current < 3000}))}, controller.signal);
              presenceAt.current = Date.now();
            }
          }
        }
      } catch (failure) { if (!stopped) { setConnected(false); setError(failure.message); } }
      finally { if (!stopped) { setSyncing(false); timer = setTimeout(cycle, 1000); } }
    }
    cycle();
    return () => { stopped = true; clearTimeout(timer); controller.abort(); };
  }, [storage, reload]);

  const conversations = useMemo(() => groups(messages, states, local.reads).map(group=>{const contact=contacts.find(item=>item.owner===group.owner),client=clients.find(item=>item.id===contact?.cliente_id);return {...group,registeredName:client?.nombre_completo,linked:Boolean(contact?.cliente_id)};}), [messages, states, local.reads, contacts, clients]);
  const chat = conversations.find(group => group.owner === selected);
  const contact=contacts.find(item=>item.owner===selected),linkedClient=clients.find(item=>item.id===contact?.cliente_id);
  const next=appointments.find(item=>item.cliente_id===contact?.cliente_id && new Date(item.inicia_en).getTime()>=Date.now());
  const peer = states[selected]?.android || {};
  const now = tick + model.current.offset;
  const presence = error ? 'Esperando conexión…' : peer.typingUntil > now ? 'Escribiendo…' : peer.lastSeen && now - peer.lastSeen < 20000 ? 'En línea' : peer.lastSeen ? `Última conexión: ${dateLabel(peer.lastSeen)}, ${clock(peer.lastSeen)}` : 'Sin conexión reciente';
  const rows = [...(chat?.messages || []), ...local.outbox.filter(m => m.owner === selected && !messages.some(row => row.id === m.id))];
  const draft = local.drafts[selected] || '';
  const visibleConversations=conversations.filter(group=>`${group.name} ${group.registeredName||''} ${group.owner}`.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')) && (filter!=='sin_leer'||group.unread>0) && (filter!=='vinculados'||group.linked));
  const campaign=local.campaign,pendingCampaign=campaign?local.outbox.filter(message=>message.batch===campaign.id).length:0;
  function queueAnnouncement(entries){
    return persist({...localRef.current,outbox:[...localRef.current.outbox,...entries],campaign:{id:entries[0].batch,total:entries.length}});
  }

  function markVisible() {
    if (!selection.current || !visible() || !list.current || list.current.getBoundingClientRect().width === 0) return;
    const viewport = list.current.getBoundingClientRect();
    let read = localRef.current.reads[selection.current] || 1;
    for (const el of list.current.querySelectorAll('[data-incoming]')) {
      const bounds = el.getBoundingClientRect();
      if (bounds.bottom > viewport.top && bounds.top < viewport.bottom) read = Math.max(read, Number(el.dataset.seq) || 1);
    }
    if (read > (localRef.current.reads[selection.current] || 1)) persistRef.current({...localRef.current, reads: {...localRef.current.reads, [selection.current]: Math.min(model.current.cursor, read)}});
  }
  useEffect(() => {
    const changed = renderedOwner.current !== selected;
    renderedOwner.current = selected;
    if (list.current && (changed || list.current.scrollHeight - list.current.scrollTop - list.current.clientHeight < 180)) list.current.scrollTop = list.current.scrollHeight;
    const frame = requestAnimationFrame(markVisible);
    return () => cancelAnimationFrame(frame);
  }, [messages, selected, mobileChat]);
  useEffect(() => {
    const active = () => { setTick(Date.now()); markVisible(); };
    window.addEventListener('focus', active); document.addEventListener('visibilitychange', active);
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => { clearInterval(timer); window.removeEventListener('focus', active); document.removeEventListener('visibilitychange', active); };
  }, []);
  useLayoutEffect(() => {
    if (focusAfterViewChange.current === 'chat') chatHeading.current?.focus();
    if (focusAfterViewChange.current === 'list') {
      const trigger = conversationTrigger.current;
      (trigger?.isConnected ? trigger : searchInput.current)?.focus();
    }
    focusAfterViewChange.current = null;
  }, [mobileChat, selected]);

  function choose(owner, trigger) {
    conversationTrigger.current = trigger;
    focusAfterViewChange.current = 'chat';
    setMessageAnnouncement(null);
    setSelected(owner);
    selection.current = owner;
    typing.current = 0;
    setMobileChat(true);
    if (mobileChat && selected === owner) {
      chatHeading.current?.focus();
      focusAfterViewChange.current = null;
    }
  }
  function returnToConversations() {
    focusAfterViewChange.current = 'list';
    setMobileChat(false);
    selection.current = '';
    typing.current = 0;
    setMessageAnnouncement(null);
  }
  function setDraft(text) {
    typing.current = Date.now();
    const next = {...localRef.current, drafts: {...localRef.current.drafts, [selected]: text}};
    if (!persist(next)) { localRef.current = next; setLocal(next); }
  }
  function send(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!chat || !text || text.length > 2000 || model.current.api < 3) return;
    const entry = {id: crypto.randomUUID(), owner: selected, name: chat.name.slice(0, 60), text, direction: 'pc', date: new Date().toISOString()};
    const next = {...localRef.current, drafts: {...localRef.current.drafts, [selected]: ''}, outbox: [...localRef.current.outbox, entry]};
    if (persist(next)) { typing.current = 0; requestAnimationFrame(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }); }
  }
  return <section className="reminders-page sheets-page">
    <div className="sheets-title"><div><h1 className="text-headline-lg-mobile lg:text-headline-lg">Recordatorios</h1><p className="text-body-sm text-on-surface-variant">Conversaciones, citas y anuncios</p></div><div className="flex gap-2"><button className="btn-ghost sheets-icon" aria-label="Actualizar mensajes y citas" onClick={()=>{loadClientData();setReload(value=>value+1);}} disabled={syncing}><RefreshCw size={18}/></button>{esAdmin&&<button className="btn-primary sheets-announcement-button" disabled={!ready} onClick={()=>setShowAnnouncement(true)}><Megaphone size={17}/>Nuevo anuncio</button>}<button className="btn-ghost sheets-icon" aria-label="Sonidos de mensajes" aria-pressed={sound} onClick={toggleSound}>{sound ? <Volume2 size={19}/> : <VolumeX size={19}/>}</button></div></div>
    <p className={`sheets-sync ${connected?'sheets-is-connected':''}`} role="status"><span className="sheets-sync-dot"/>{error || (connected ? `${conversations.length} conversaciones · ${conversations.filter(group=>group.unread>0).length} sin leer` : 'Conectando con tus clientes…')}</p>
    {campaign&&<div className="sheets-campaign-status" role="status"><Megaphone size={16}/><span>Anuncio: <strong>{campaign.total-pendingCampaign}/{campaign.total}</strong> guardados{pendingCampaign?` · ${pendingCampaign} pendientes. Mantén esta pantalla abierta.`:' · Se confirmará recibido y leído en cada chat.'}</span></div>}
    {dataError && <p className="sheets-error" role="alert">{dataError}</p>}
    {localError && <p role="alert" className="sheets-error">{localError}</p>}
    <p className="sr-only" role="status">{messageAnnouncement && <span key={messageAnnouncement.id}>{messageAnnouncement.text}</span>}</p>
    <div className={`reminders-workspace sheets-workspace ${mobileChat ? 'reminders-chat-open' : ''}`}>
      <section className="reminders-contacts" aria-label="Conversaciones de clientes"><div className="reminders-column-head"><h2>Conversaciones <span className="text-body-sm text-on-surface-variant">{conversations.length}</span></h2><input ref={searchInput} className="input mt-3" type="search" placeholder="Buscar nombre o identificador" aria-label="Buscar conversación" value={search} onChange={event => setSearch(event.target.value)}/></div><div className="sheets-filters" role="group" aria-label="Filtrar conversaciones">{[['todos','Todas'],['sin_leer','Sin leer'],['vinculados','Vinculadas']].map(([value,label])=><button type="button" key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}</button>)}</div><ul className="reminders-client-list">{visibleConversations.map(group => <li key={group.owner}><button className="reminders-client" aria-pressed={group.owner === selected} onClick={(event) => choose(group.owner, event.currentTarget)}><span className="reminders-avatar" aria-hidden="true">{group.name?.slice(0,1).toUpperCase()}</span><span className="reminders-client-info"><strong>{group.registeredName||group.name}</strong><span>{states[group.owner]?.android?.typingUntil > now ? 'Escribiendo…' : `${group.last.direction === 'pc' ? 'Tú: ' : ''}${group.last.text}`}</span><small className="sheets-owner">{group.linked?'Cliente vinculado':'Sin vincular'} · {group.owner.slice(0,8)}</small></span><span className="sheets-list-meta"><time>{clock(group.last.date)}</time>{group.unread > 0 && <span className="sheets-unread"><span aria-hidden="true">{group.unread}</span><span className="sr-only">{group.unread} {group.unread === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}</span></span>}</span></button></li>)}</ul>{!visibleConversations.length && <p className="reminders-empty">{error ? 'Revisa la conexión para cargar los mensajes.' : conversations.length?'Ninguna conversación coincide con esta búsqueda o filtro.':'Los chats aparecerán cuando tus clientes entren en la app de mensajes.'}</p>}</section>
      <section className="reminders-chat" aria-label="Chat con el cliente">{chat ? <><header className="reminders-chat-head"><button className="reminders-back" aria-label="Volver a conversaciones" onClick={returnToConversations}><ArrowLeft size={20} aria-hidden="true"/></button><span className="reminders-avatar" aria-hidden="true">{chat.name?.slice(0,1).toUpperCase()}</span><div className="min-w-0"><h2 ref={chatHeading} tabIndex={-1}>{linkedClient?.nombre_completo||chat.name}</h2><p className="text-body-sm text-on-surface-variant" aria-live="polite">{presence}</p><p className="sheets-owner" title={selected}>Instalación: {selected.slice(0,8)}</p></div></header>
      <ChatClientLink owner={selected} name={chat.name} contact={contact} clients={clients} next={next} esAdmin={esAdmin} onSaved={id=>{setContacts(current=>[...current.filter(item=>item.owner!==selected),{owner:selected,nombre_app:chat.name,cliente_id:id}]);loadClientData();}}/>
      <div className="sheets-template-bar"><label htmlFor="sheets-template" className="sr-only">Preparar mensaje con plantilla</label><select id="sheets-template" className="input" value="" onChange={event=>{if(event.target.value)setDraft(renderReminder(event.target.value,linkedClient||{nombre_completo:chat.name},next?.inicia_en,business));}}><option value="">Preparar un recordatorio…</option><option value="Hola {{nombre}}, te escribimos de {{barberia}}. ¿Te gustaría reservar una cita?">Invitar a reservar cita</option>{next&&<option value={DEFAULT_REMINDER}>Recordar próxima cita</option>}{templates.filter(template=>next||!template.cuerpo.includes('{{fecha}}')).map(template=><option value={template.cuerpo} key={template.id}>{template.nombre}</option>)}</select><small>Revisa el texto antes de enviar.</small></div>
      <div className="reminders-history sheets-history" role="region" aria-label="Historial de mensajes" tabIndex={0} ref={list} onScroll={markVisible}><p className="reminders-history-caption">Chat de la app · Hora de Perú · Sin cifrado de extremo a extremo</p>{rows.map((message,index) => <div className="sheets-message-group" key={message.id}>{(index === 0 || dateLabel(rows[index-1].date) !== dateLabel(message.date)) && <p className="sheets-day">{dateLabel(message.date)}</p>}<article className={`sheets-bubble ${message.direction === 'pc' ? 'sheets-outgoing' : 'sheets-incoming'}`} data-incoming={message.direction === 'android' ? '' : undefined} data-seq={message.seq || 0}><p>{message.text}</p><div className="sheets-message-meta"><span>{message.direction === 'pc' ? 'Tú' : linkedClient?.nombre_completo || chat.name}</span><time>{clock(message.date)}</time>{message.direction === 'pc' && <MessageStatus message={message} peer={peer}/>}</div>{!message.seq && Date.now() - new Date(message.date).getTime() > 30000 && <small>Sin confirmar · Se reintenta con el mismo ID</small>}</article></div>)}</div>
      <form className="reminders-composer sheets-composer" onSubmit={send}><label className="sr-only" htmlFor="sheets-message">Mensaje para {chat.name}</label><textarea id="sheets-message" className="input" placeholder="Escribe un mensaje" rows={2} maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => {if (event.key === 'Enter' && !event.shiftKey && window.matchMedia('(min-width: 768px)').matches && !event.nativeEvent.isComposing) {event.preventDefault(); send(event);}}}/><button className="btn-primary" disabled={!draft.trim() || model.current.api < 3}><Send size={17}/>Enviar</button><p>Pendiente hasta guardarse · Checks: guardado, recibido y <span className="sheets-read">leído</span></p></form>
      </> : <div className="sheets-blank"><h2>Tus clientes, en conversación</h2><p>Elige un chat para leer, responder o preparar un recordatorio.</p><p className="text-body-sm">Vincula las conversaciones con tus clientes registrados para preparar recordatorios de sus próximas citas. Puedes enviar ofertas desde Nuevo anuncio.</p></div>}</section>
    </div>
    {esAdmin&&showAnnouncement&&<AnnouncementComposer conversations={conversations} contacts={contacts} clients={clients} business={business} templates={templates} profileId={profile.id} onTemplates={template=>setTemplates(current=>[...current,template])} onClose={()=>setShowAnnouncement(false)} onQueue={queueAnnouncement}/>}
  </section>;
}

function MessageStatus({message, peer}) {
  const state = delivery(message, peer);
  const Icon = state === 'pending' ? Clock3 : state === 'sent' ? Check : CheckCheck;
  const label = {pending:'Pendiente de confirmar en Google Sheets',sent:'Guardado en Google Sheets',received:'Recibido en Android',read:'Leído en Android'}[state];
  return <span className={state === 'read' ? 'sheets-read' : ''} title={label}><Icon size={16} aria-hidden="true"/><span className="sr-only">{label}</span></span>;
}
