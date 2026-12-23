import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { reminderDate } from '../lib/reminders.js';
import Modal from './Modal.jsx';

export default function ChatClientLink({owner,name,contact,clients,next,esAdmin,onSaved}) {
  const client=clients.find(item=>item.id===contact?.cliente_id);
  const [open,setOpen]=useState(false),[mode,setMode]=useState('existente'),[query,setQuery]=useState('');
  const [selected,setSelected]=useState(''),[newName,setNewName]=useState(name),[phone,setPhone]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{setOpen(false);setError('');setSelected('');setQuery('');setNewName(name);setPhone('');},[owner]);
  const available=clients.filter(item=>item.registrado && `${item.nombre_completo} ${item.telefono||''}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
  async function save(event,unlink=false) {
    event?.preventDefault();if(busy||!esAdmin)return;
    if(!unlink && mode==='existente' && !selected){setError('Selecciona un cliente registrado.');return;}
    if(!unlink && mode==='nuevo' && !newName.trim()){setError('Escribe el nombre de la ficha.');return;}
    setBusy(true);setError('');
    try {
      const {data,error:failure}=await supabase.rpc('vincular_cliente_mensajeria',{
        p_owner:owner,p_nombre_app:name,p_cliente_id:!unlink&&mode==='existente'?selected:null,
        p_nuevo_nombre:!unlink&&mode==='nuevo'?newName.trim():null,p_telefono:phone.trim()||null,p_desvincular:unlink,
      });
      if(failure)throw failure;
      onSaved(data);setOpen(false);
    }catch{setError('No se pudo guardar. Comprueba tu acceso de administrador y vuelve a intentar.');}
    finally{setBusy(false);}
  }
  return <>
    <div className="sheets-client-link"><div><p>{client?<><strong>{client.nombre_completo}</strong> · {client.registrado?'Cliente registrado':'Ficha no registrada'}</>:contact?.cliente_id?'Cargando ficha vinculada…':'Sin vincular a una ficha del CRM'}</p><small>{client?`Nombre en la app: ${name}${client.telefono?' · '+client.telefono:''}`:'El nombre de la app aún no confirma a qué cliente corresponde.'}</small>{client && <p className="sheets-next">{next?`Próxima cita: ${reminderDate(next.inicia_en)} · ${next.servicios?.nombre||'Servicio'}`:'Sin cita próxima en la agenda.'} <Link to="/agenda" className="underline">Abrir agenda</Link></p>}</div>{esAdmin&&<button className="btn-ghost" onClick={()=>{setSelected(contact?.cliente_id||'');setMode('existente');setError('');setOpen(true);}}>{client?'Cambiar vínculo':'Vincular cliente'}</button>}</div>
    {open&&<Modal title="Vincular conversación con un cliente" onClose={()=>{if(!busy)setOpen(false);}}><form className="grid gap-4" onSubmit={save}><p className="text-body-sm text-on-surface-variant">Nombre de la app: <strong>{name}</strong>. Confirma con el cliente cuál es su ficha antes de vincularlo.</p><fieldset disabled={busy} className="grid gap-4"><div className="flex gap-3" role="group" aria-label="Tipo de vinculación"><button type="button" className={mode==='existente'?'btn-primary':'btn-ghost'} onClick={()=>setMode('existente')}>Cliente registrado</button><button type="button" className={mode==='nuevo'?'btn-primary':'btn-ghost'} disabled={Boolean(contact?.cliente_id)} onClick={()=>setMode('nuevo')}>Registrar nuevo</button></div>{mode==='existente'?<><input className="input" aria-label="Buscar cliente registrado" placeholder="Buscar nombre o teléfono" value={query} onChange={event=>setQuery(event.target.value)}/><label className="grid gap-2">Ficha del cliente<select className="input" required value={selected} onChange={event=>setSelected(event.target.value)}><option value="">Selecciona un cliente</option>{available.map(item=><option value={item.id} key={item.id}>{item.nombre_completo}{item.telefono?' · '+item.telefono:''}</option>)}</select></label><p className="text-body-sm text-on-surface-variant">Se conservarán sus citas y sus datos actuales.</p></>:<><label className="grid gap-2">Nombre completo<input className="input" required maxLength={150} value={newName} onChange={event=>setNewName(event.target.value)}/></label><label className="grid gap-2">Teléfono (opcional)<input className="input" type="tel" maxLength={40} value={phone} onChange={event=>setPhone(event.target.value)}/></label><p className="text-body-sm text-on-surface-variant">La ficha aparecerá en Clientes → Registrados y quedará vinculada a esta conversación.</p></>}{error&&<p role="alert" className="text-error">{error}</p>}<div className="flex flex-wrap gap-3"><button className="btn-primary">{busy?'Guardando…':'Guardar vinculación'}</button>{contact?.cliente_id&&<button type="button" className="btn-ghost" onClick={()=>save(null,true)}>Desvincular conversación</button>}</div></fieldset></form></Modal>}
  </>;
}
