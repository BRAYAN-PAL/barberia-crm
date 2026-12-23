import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Phone, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { soles } from '../lib/format.js';

const STAGES = [
  ['nuevo', 'Nuevo'], ['contactado', 'Contactado'], ['cita_agendada', 'Cita agendada'], ['ganado', 'Ganado'], ['perdido', 'Perdido'],
];

export default function Opportunities() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ nombre: '', telefono: '', servicio_interes: '', monto_estimado: '', origen: '', notas: '' });
  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('oportunidades').select('*').order('creado_en', { ascending: false });
    if (err) setError('No se pudieron cargar las oportunidades.'); else { setError(''); setItems(data ?? []); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const visible = items.filter((x) => `${x.nombre} ${x.telefono ?? ''} ${x.servicio_interes ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('');
    const { error: err } = await supabase.from('oportunidades').insert({ ...form, nombre: form.nombre.trim(), monto_estimado: form.monto_estimado || null, telefono: form.telefono || null, servicio_interes: form.servicio_interes || null, origen: form.origen || null, notas: form.notas || null });
    setBusy(false);
    if (err) setError('No se pudo guardar el prospecto.'); else { setForm({ nombre: '', telefono: '', servicio_interes: '', monto_estimado: '', origen: '', notas: '' }); setOpen(false); load(); }
  }
  async function move(id, etapa) {
    const { error: err } = await supabase.from('oportunidades').update({ etapa, ultimo_contacto: new Date().toISOString() }).eq('id', id);
    if (err) setError('No se pudo actualizar la etapa.'); else load();
  }
  async function remove(id) {
    if (!window.confirm('¿Eliminar este prospecto?')) return;
    const { error: err } = await supabase.from('oportunidades').delete().eq('id', id);
    if (err) setError('No se pudo eliminar.'); else load();
  }
  return <section>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-headline-lg text-headline-lg-mobile">Oportunidades</h1><p className="mt-1 text-on-surface-variant">Da seguimiento a nuevos clientes y reservas potenciales.</p></div><button className="btn-primary" onClick={() => setOpen(!open)}><Plus size={17}/> Nuevo prospecto</button></div>
    {open && <form onSubmit={save} className="card mt-space-lg grid gap-3 md:grid-cols-2"><label className="space-y-1"><span className="text-label-lg">Nombre</span><input className="input" required value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Teléfono</span><input className="input" value={form.telefono} onChange={e=>setForm({...form,telefono:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Servicio de interés</span><input className="input" value={form.servicio_interes} onChange={e=>setForm({...form,servicio_interes:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Monto estimado (S/)</span><input className="input" type="number" min="0" step="0.01" value={form.monto_estimado} onChange={e=>setForm({...form,monto_estimado:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Origen</span><input className="input" placeholder="Instagram, recomendación…" value={form.origen} onChange={e=>setForm({...form,origen:e.target.value})}/></label><label className="space-y-1"><span className="text-label-lg">Notas</span><input className="input" value={form.notas} onChange={e=>setForm({...form,notas:e.target.value})}/></label><div className="flex gap-2 md:col-span-2"><button className="btn-primary" disabled={busy}>{busy?'Guardando…':'Guardar prospecto'}</button><button type="button" className="btn-ghost" onClick={()=>setOpen(false)}>Cancelar</button></div></form>}
    <div className="relative mt-space-lg max-w-md"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" size={16}/><input className="input pl-9" placeholder="Buscar prospecto…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {error && <p role="alert" className="mt-3 text-error">{error}</p>}
    <div className="mt-space-lg flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3 touch-pan-x xl:grid xl:grid-cols-5 xl:overflow-visible">{STAGES.map(([stage,label])=>{const group=visible.filter(x=>x.etapa===stage); return <section key={stage} className="w-[84vw] max-w-[22rem] shrink-0 snap-start rounded-xl border border-outline-variant/40 bg-surface-container-low p-3 xl:w-auto xl:max-w-none xl:shrink"><div className="mb-3 flex items-center justify-between"><h2 className="text-label-lg">{label}</h2><span className="rounded-full bg-surface-container-high px-2 py-0.5 text-body-sm">{group.length}</span></div><div className="space-y-2">{group.map(x=><article className="rounded-lg border border-outline-variant/40 bg-surface-container p-3" key={x.id}><div className="flex justify-between gap-2"><p className="font-semibold">{x.nombre}</p><button className="text-outline hover:text-error" aria-label="Eliminar prospecto" onClick={()=>remove(x.id)}><Trash2 size={15}/></button></div>{x.telefono&&<a className="mt-1 flex items-center gap-1 text-body-sm text-on-surface-variant" href={`tel:${x.telefono}`}><Phone size={13}/>{x.telefono}</a>}{x.servicio_interes&&<p className="mt-2 text-body-sm">{x.servicio_interes}</p>}{x.monto_estimado&&<p className="mt-1 text-body-sm text-primary">{soles(x.monto_estimado)}</p>}<select aria-label={`Etapa de ${x.nombre}`} className="input mt-3 !py-2" value={x.etapa} onChange={e=>move(x.id,e.target.value)}>{STAGES.map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></article>)}{!group.length&&<p className="py-4 text-center text-body-sm text-outline">Sin prospectos</p>}</div></section>})}</div>
  </section>;
}
