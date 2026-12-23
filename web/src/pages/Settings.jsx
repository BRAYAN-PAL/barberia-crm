import { useCallback, useEffect, useState } from 'react';
import { Save, Users, Store } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { businessName } from '../lib/supabase.js';

const EMPTY={nombre:'',telefono:'',correo:'',direccion:'',hora_apertura:'09:00',hora_cierre:'20:00'};
const ROLES=[['admin','Administrador'],['barbero','Barbero'],['recepcion','Recepción']];
export default function Settings(){
 const {profile}=useAuth();const [form,setForm]=useState(EMPTY);const [team,setTeam]=useState([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const load=useCallback(async()=>{const [cfg,staff]=await Promise.all([supabase.from('configuracion_negocio').select('*').eq('id',1).maybeSingle(),supabase.from('perfiles').select('id,nombre_completo,rol,sillon,activo,creado_en').order('nombre_completo')]);if(cfg.error||staff.error){setError('No se pudo cargar la configuración. Confirma que aplicaste la migración 0003_configuracion_negocio.sql.');return;}setError('');setForm({...EMPTY,...cfg.data,nombre:cfg.data?.nombre||businessName});setTeam(staff.data??[])},[]);useEffect(()=>{load()},[load]);
 async function save(e){e.preventDefault();setBusy(true);setError('');setNotice('');const {error:err}=await supabase.from('configuracion_negocio').upsert({...form,id:1,actualizado_en:new Date().toISOString()},{onConflict:'id'});setBusy(false);if(err){setError('No se pudo guardar. Verifica que tu usuario tenga rol de administrador.');return;}localStorage.setItem('barberia-business-name',form.nombre);window.dispatchEvent(new CustomEvent('business-settings-updated',{detail:{nombre:form.nombre}}));setNotice('Configuración guardada.');}
 async function updateMember(id,changes){setError('');const {error:err}=await supabase.from('perfiles').update(changes).eq('id',id);if(err)setError('No se pudo actualizar el perfil del equipo.');else load();}
 return <section><div><h1 className="font-headline-lg text-headline-lg-mobile">Configuración del negocio</h1><p className="mt-1 text-on-surface-variant">Datos de contacto, horario y acceso del equipo.</p></div>
 {error&&<p role="alert" className="card mt-4 text-error">{error}</p>}{notice&&<p role="status" className="mt-4 text-emerald-400">{notice}</p>}
 <form onSubmit={save} className="card mt-space-lg"><div className="flex items-center gap-2"><Store size={18} className="text-primary"/><h2 className="text-title-lg">Datos del negocio</h2></div><div className="mt-4 grid gap-4 md:grid-cols-2"><label className="space-y-1"><span className="text-label-lg">Nombre comercial</span><input className="input" required value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Teléfono</span><input className="input" type="tel" value={form.telefono??''} onChange={e=>setForm({...form,telefono:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Correo</span><input className="input" type="email" value={form.correo??''} onChange={e=>setForm({...form,correo:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Dirección</span><input className="input" value={form.direccion??''} onChange={e=>setForm({...form,direccion:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Hora de apertura</span><input className="input" type="time" required value={String(form.hora_apertura??'09:00').slice(0,5)} onChange={e=>setForm({...form,hora_apertura:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Hora de cierre</span><input className="input" type="time" required value={String(form.hora_cierre??'20:00').slice(0,5)} onChange={e=>setForm({...form,hora_cierre:e.target.value})}/></label></div><button className="btn-primary mt-4" disabled={busy}><Save size={16}/>{busy?'Guardando…':'Guardar datos'}</button></form>
 <div className="card mt-4"><div className="flex items-center gap-2"><Users size={18} className="text-primary"/><h2 className="text-title-lg">Equipo y permisos</h2></div><p className="mt-1 text-body-sm text-on-surface-variant">Para invitar a alguien nuevo, crea su usuario en Supabase → Authentication → Users. Luego asígnale aquí su rol.</p><div className="mt-4 divide-y divide-outline-variant/30">{team.map(member=><div key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-[180px]"><p className="font-semibold">{member.nombre_completo||'Sin nombre'}{member.id===profile?.id?' (tú)':''}</p>{member.sillon&&<p className="text-body-sm text-on-surface-variant">Sillón {member.sillon}</p>}</div><div className="flex items-center gap-2"><select disabled={member.id===profile?.id} className="input !w-auto !py-2" aria-label={`Rol de ${member.nombre_completo}`} value={member.rol} onChange={e=>updateMember(member.id,{rol:e.target.value})}>{ROLES.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select><button type="button" disabled={member.id===profile?.id} className="btn-ghost !px-3 !py-2" onClick={()=>updateMember(member.id,{activo:!member.activo})}>{member.activo?'Desactivar':'Activar'}</button></div></div>)}{!team.length&&<p className="py-4 text-body-sm text-on-surface-variant">No se encontró ningún perfil de equipo.</p>}</div></div>
 <TeamUsernames team={team}/>
 </section>;
}

function TeamUsernames({ team }) {
 const [usernames,setUsernames]=useState({});
 const [message,setMessage]=useState('');
 const [saving,setSaving]=useState(null);
 useEffect(()=>{
  let alive=true;
  supabase.from('perfiles').select('id,usuario').then(({data,error})=>{
   if(!alive)return;
   if(error){setMessage('Para configurar usuarios, aplica la migración 0009_usuario_equipo.sql.');return;}
   setUsernames(Object.fromEntries((data??[]).map(p=>[p.id,p.usuario])));
  });
  return()=>{alive=false;};
 },[]);
 async function saveUsername(e,id){
  e.preventDefault();
  const usuario=(usernames[id]??'').trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9._-]{2,47}$/.test(usuario)){
   setMessage('Usa entre 3 y 48 caracteres: letras sin tildes, números, punto, guion o guion bajo.');return;
  }
  setSaving(id);setMessage('');
  try{
   const {data,error}=await supabase.from('perfiles').update({usuario}).eq('id',id).select('id').single();
   if(error||!data){setMessage(error?.code==='23505'?'Ese usuario ya está en uso.':'No se pudo guardar el usuario.');return;}
   setUsernames(v=>({...v,[id]:usuario}));setMessage('Usuario guardado.');
  }catch{setMessage('No se pudo conectar. Inténtalo nuevamente.');}
  finally{setSaving(null);}
 }
 return <div className="card mt-4">
  <h2 className="text-title-lg">Usuarios de acceso del equipo</h2>
  <p className="mt-1 text-body-sm text-on-surface-variant">Cada cuenta conserva su correo y contraseña. Asigna un usuario único para que también pueda entrar con él.</p>
  {message&&<p role="status" className="mt-3 text-body-sm">{message}</p>}
  <div className="mt-3 space-y-3">{team.map(member=><form key={member.id} onSubmit={e=>saveUsername(e,member.id)} className="flex flex-wrap items-end gap-3">
   <label className="min-w-0 flex-1 space-y-1"><span className="text-label-lg">{member.nombre_completo||'Sin nombre'}</span>
    <input className="input" required minLength={3} maxLength={48} pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,47}" autoCapitalize="none" spellCheck={false} autoComplete="off" value={usernames[member.id]??''} onChange={e=>setUsernames(v=>({...v,[member.id]:e.target.value}))}/>
   </label><button className="btn-primary" disabled={saving!==null||usernames[member.id]===undefined}>{saving===member.id?'Guardando…':'Guardar usuario'}</button>
  </form>)}</div>
 </div>;
}
