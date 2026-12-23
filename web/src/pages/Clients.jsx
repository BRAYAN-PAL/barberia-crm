import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone, Plus, Search, Pencil } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';

export default function Clients() {
  const { profile } = useAuth();
  const esAdmin = profile?.rol === 'admin' && profile?.activo;
  const [clients, setClients] = useState([]);
  const [categoria, setCategoria] = useState('registrados');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const request = useRef(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editBusy, setEditBusy] = useState(false);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    let q = supabase.from('clientes').select('id, nombre_completo, telefono, correo, etiquetas, notas, creado_en, registrado', {count:'exact'})
      .eq('registrado',categoria==='registrados')
      .order('creado_en', { ascending: false }).order('id').range(page*30,page*30+29);
    const term = query.trim().replace(/[%,]/g, '');
    if (term) q = q.or(`nombre_completo.ilike.%${term}%,telefono.ilike.%${term}%`);
    const { data, error: err, count } = await q;
    if(current !== request.current)return;
    if(!err && page>0 && !(data?.length)){setPage(Math.max(0,Math.ceil((count??0)/30)-1));return;}
    if (err) setError('No se pudieron cargar los clientes.');
    else { setError(''); setClients(data ?? []); setTotal(count??0); }
    setLoading(false);
  }, [query,categoria,page]);

  useEffect(() => {
    const t = setTimeout(load, 250); // pequeña espera mientras se escribe
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-headline-lg text-headline-lg-mobile lg:text-headline-lg">Clientes</h1>
        <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} aria-hidden="true" /> Registrar cliente
        </button>
      </div>

      {showForm && <ClientForm onSaved={() => { setShowForm(false); if(categoria==='registrados'&&page===0)load();else{request.current++;setLoading(true);setCategoria('registrados');setPage(0);} }} onCancel={() => setShowForm(false)} />}
      {esAdmin && editing && <Modal title="Editar cliente" onClose={()=>{if(!editBusy)setEditing(null);}}>
        <ClientForm key={editing.id} client={editing} onBusyChange={setEditBusy} onSaved={()=>{setEditing(null);load();}} onCancel={()=>setEditing(null)}/>
      </Modal>}

      <div className="mt-space-lg flex gap-4 border-b border-outline-variant/40" role="group" aria-label="Tipo de cliente">
        {['registrados','no_registrados'].map(value=><button key={value} type="button" aria-pressed={categoria===value} className={`min-h-11 border-b-2 px-1 py-3 text-label-lg ${categoria===value?'border-primary text-on-surface':'border-transparent text-on-surface-variant'}`} onClick={()=>{if(categoria===value)return;request.current++;setCategoria(value);setPage(0);setClients([]);setLoading(true);}}>{value==='registrados'?'Registrados':'No registrados'}</button>)}
      </div>
      <p className="mt-3 text-body-sm text-on-surface-variant">{categoria==='registrados'?'Clientes con ficha registrada.':'Clientes ingresados en la agenda con solo su nombre.'}</p>

      <div className="relative mt-space-lg max-w-md">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline" aria-hidden="true" />
        <input className="input pl-9" aria-label="Buscar clientes" placeholder="Buscar por nombre o teléfono" value={query} onChange={(e) => {request.current++;setQuery(e.target.value);setPage(0);setLoading(true);}} />
      </div>

      {error && <p role="alert" className="card mt-space-md text-on-error-container">{error}</p>}

      {loading && <p role="status" className="mt-4 text-on-surface-variant">Cargando clientes…</p>}
      {!loading && !error && total>0 && <p className="mt-4 text-body-sm text-on-surface-variant">{page*30+1}–{Math.min((page+1)*30,total)} de {total} clientes</p>}
      <ul className="mt-space-md grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy={loading}>
        {!loading && !error && clients.map((c) => (
          <li key={c.id} className="card !p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words text-title-md">{c.nombre_completo}</p>
              {esAdmin && <button type="button" className="btn-ghost shrink-0 !px-3" aria-label={`Editar a ${c.nombre_completo}`} onClick={()=>setEditing(c)}><Pencil size={15} aria-hidden="true"/>Editar</button>}
            </div>
            {c.telefono && (
              <p className="mt-1 flex items-center gap-1.5 text-body-md text-on-surface-variant">
                <Phone size={14} aria-hidden="true" /> {c.telefono}
              </p>
            )}
            {c.correo && <p className="mt-1 break-words text-body-sm text-on-surface-variant">{c.correo}</p>}
            {c.notas && <p className="mt-2 line-clamp-2 text-body-sm text-on-surface-variant">{c.notas}</p>}
          </li>
        ))}
      </ul>

      {!loading && !error && clients.length === 0 && (
        <p className="mt-space-lg text-on-surface-variant">
          {query ? 'Ningún cliente coincide con la búsqueda en esta sección.' : categoria==='registrados'?'Aún no hay clientes registrados.':'Aún no hay clientes no registrados.'}
        </p>
      )}
      {!loading && !error && total>30 && <div className="mt-4 flex gap-3"><button className="btn-ghost" disabled={page===0} onClick={()=>{request.current++;setLoading(true);setPage(p=>p-1);}}>Anterior</button><button className="btn-ghost" disabled={(page+1)*30>=total} onClick={()=>{request.current++;setLoading(true);setPage(p=>p+1);}}>Siguiente</button></div>}
    </div>
  );
}

function ClientForm({ client, onSaved, onCancel, onBusyChange }) {
  const { profile } = useAuth();
  const [form, setForm] = useState({ nombre_completo: client?.nombre_completo ?? '', telefono: client?.telefono ?? '', correo: client?.correo ?? '', notas: client?.notas ?? '' });
  const [busy, setBusy] = useState(false);
  const [registrado, setRegistrado] = useState(client?.registrado ?? true);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (client && (profile?.rol !== 'admin' || !profile?.activo)) {setError('Solo el administrador puede editar clientes.');return;}
    if (!form.nombre_completo.trim()) {setError('Escribe el nombre del cliente.');return;}
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    const payload = {
      nombre_completo: form.nombre_completo.trim(),
      telefono: form.telefono.trim() || null,
      correo: form.correo.trim() || null,
      notas: form.notas.trim() || null,
      registrado,
    };
    try {
      const { error: err } = client
        ? await supabase.from('clientes').update(payload).eq('id',client.id).select('id').single()
        : await supabase.from('clientes').insert(payload);
      if (err) setError('No se pudo guardar el cliente. Revisa tus permisos y vuelve a intentarlo.');
      else onSaved();
    } catch {setError('No se pudo conectar. Inténtalo nuevamente.');}
    finally {setBusy(false);onBusyChange?.(false);}
  }

  return (
    <form onSubmit={submit}>
    <fieldset disabled={busy} className={client ? 'grid gap-4 sm:grid-cols-2' : 'card mt-space-lg grid gap-4 sm:grid-cols-2'}>
      <label className="space-y-1.5">
        <span className="text-label-lg">Nombre completo</span>
        <input className="input" required maxLength={150} value={form.nombre_completo} onChange={set('nombre_completo')} />
      </label>
      <label className="space-y-1.5">
        <span className="text-label-lg">Teléfono (WhatsApp)</span>
        <input className="input" type="tel" placeholder="+51 987 654 321" value={form.telefono} onChange={set('telefono')} />
      </label>
      <label className="space-y-1.5">
        <span className="text-label-lg">Correo</span>
        <input className="input" type="email" value={form.correo} onChange={set('correo')} />
      </label>
      <label className="space-y-1.5">
        <span className="text-label-lg">Notas (corte preferido, productos)</span>
        <input className="input" value={form.notas} onChange={set('notas')} />
      </label>
      {client && <label className="flex min-h-11 items-center gap-3 sm:col-span-2"><input type="checkbox" checked={registrado} onChange={e=>setRegistrado(e.target.checked)}/><span>Cliente registrado</span></label>}
      {error && <p role="alert" className="text-body-md text-error sm:col-span-2">{error}</p>}
      <div className="flex gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={busy}>{busy ? 'Guardando…' : client ? 'Guardar cambios' : 'Guardar cliente'}</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </fieldset>
    </form>
  );
}
