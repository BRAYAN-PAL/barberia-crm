import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Pencil, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { soles } from '../lib/format.js';
import Modal from '../components/Modal.jsx';

const CATEGORIAS_SUGERIDAS = ['Cortes', 'Barba', 'Combos', 'Color', 'Tratamientos'];

export default function Servicios() {
  const { profile } = useAuth();
  const esAdmin = profile?.rol === 'admin';
  const [servicios, setServicios] = useState([]);
  const [filtro, setFiltro] = useState('Todos');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState(null); // null | 'nuevo' | servicio

  const cargar = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('servicios')
      .select('*')
      .order('categoria', { ascending: true, nullsFirst: false })
      .order('nombre', { ascending: true });
    if (err) setError('No se pudieron cargar los servicios.');
    else { setError(''); setServicios(data ?? []); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const categorias = useMemo(
    () => ['Todos', ...new Set(servicios.map((s) => s.categoria).filter(Boolean))],
    [servicios],
  );
  const visibles = servicios.filter((s) => filtro === 'Todos' || s.categoria === filtro);

  async function cambiarActivo(s) {
    const { error: err } = await supabase.from('servicios').update({ activo: !s.activo }).eq('id', s.id);
    if (err) setError('No se pudo cambiar el estado del servicio.');
    else cargar();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-headline-lg-mobile lg:text-headline-lg">Servicios</h1>
          <p className="text-body-md text-on-surface-variant">
            Catálogo de servicios con precio y duración. La duración define cuánto bloquea cada cita en la agenda.
          </p>
        </div>
        {esAdmin && (
          <button className="btn-primary" onClick={() => setEditando('nuevo')}>
            <Plus size={16} aria-hidden="true" /> Nuevo servicio
          </button>
        )}
      </div>

      <div className="mt-space-lg flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoría">
        {categorias.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={filtro === c}
            onClick={() => setFiltro(c)}
            className={`min-h-11 rounded-full px-4 py-1.5 text-label-lg transition ${
              filtro === c ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="card mt-space-md text-on-error-container">{error}</p>}

      <ul className="mt-space-lg grid gap-gutter sm:grid-cols-2 xl:grid-cols-3">
        {visibles.map((s) => (
          <li key={s.id} className="card flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                {s.categoria && <p className="text-label-md text-on-surface-variant">{s.categoria}</p>}
                <h2 className="font-headline-sm text-headline-sm">{s.nombre}</h2>
              </div>
              {esAdmin && (
                <button onClick={() => setEditando(s)} className="icon-target rounded-lg text-on-surface-variant hover:bg-surface-container-high" aria-label={`Editar ${s.nombre}`}>
                  <Pencil size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="font-headline-md text-headline-md text-primary">{soles(s.precio)}</p>
            {s.descripcion && <p className="line-clamp-3 text-body-md text-on-surface-variant">{s.descripcion}</p>}
            <div className="mt-auto flex items-center justify-between pt-2">
              <span className="flex items-center gap-1.5 text-body-md text-on-surface-variant">
                <Clock size={14} aria-hidden="true" /> {s.duracion_min} min
              </span>
              <div className="flex items-center gap-2">
                <span className="text-label-md text-on-surface-variant" aria-hidden={esAdmin}>
                  {s.activo ? 'Activo' : 'Inactivo'}
                </span>
                {esAdmin && <button
                  type="button"
                  role="switch"
                  aria-checked={s.activo}
                  onClick={() => cambiarActivo(s)}
                  className="icon-target rounded-lg"
                  aria-label={`Servicio activo: ${s.nombre}`}
                >
                  <span aria-hidden="true" className={`flex h-6 w-11 items-center rounded-full border border-[#777] px-px ${s.activo ? 'bg-primary-container' : 'bg-surface-container-highest'}`}>
                    <span className={`h-5 w-5 rounded-full bg-on-surface transition ${s.activo ? 'translate-x-5' : ''}`} />
                  </span>
                </button>}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {!loading && !error && visibles.length === 0 && (
        <p className="mt-space-lg text-on-surface-variant">
          {esAdmin ? 'Aún no hay servicios en esta categoría. Crea uno con el botón «Nuevo servicio».' : 'Aún no hay servicios en esta categoría.'}
        </p>
      )}

      {editando && (
        <ServicioForm
          servicio={editando === 'nuevo' ? null : editando}
          onClose={() => setEditando(null)}
          onSaved={() => { setEditando(null); cargar(); }}
        />
      )}
    </div>
  );
}

function ServicioForm({ servicio, onClose, onSaved }) {
  const [form, setForm] = useState({
    nombre: servicio?.nombre ?? '',
    categoria: servicio?.categoria ?? '',
    descripcion: servicio?.descripcion ?? '',
    precio: servicio?.precio ?? '',
    duracion_min: servicio?.duracion_min ?? 30,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function guardar(e) {
    e.preventDefault();
    const precio = Number(form.precio);
    const duracion = Number.parseInt(form.duracion_min, 10);
    if (!(precio >= 0) || !(duracion > 0)) {
      setError('Revisa el precio (0 o más) y la duración (mayor a 0 minutos).');
      return;
    }
    setBusy(true);
    setError('');
    const payload = {
      nombre: form.nombre.trim(),
      categoria: form.categoria.trim() || null,
      descripcion: form.descripcion.trim() || null,
      precio,
      duracion_min: duracion,
    };
    const { error: err } = servicio
      ? await supabase.from('servicios').update(payload).eq('id', servicio.id)
      : await supabase.from('servicios').insert(payload);
    setBusy(false);
    if (err) setError('No se pudo guardar el servicio. Solo el administrador puede modificarlos.');
    else onSaved();
  }

  return (
    <Modal title={servicio ? 'Editar servicio' : 'Nuevo servicio'} onClose={onClose}>
      <form onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-label-lg">Nombre</span>
          <input className="input" required value={form.nombre} onChange={set('nombre')} />
        </label>
        <label className="space-y-1.5">
          <span className="text-label-lg">Categoría</span>
          <input className="input" list="categorias" value={form.categoria} onChange={set('categoria')} />
          <datalist id="categorias">
            {CATEGORIAS_SUGERIDAS.map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        <label className="space-y-1.5">
          <span className="text-label-lg">Duración (minutos)</span>
          <input className="input" type="number" min="5" step="5" required value={form.duracion_min} onChange={set('duracion_min')} />
        </label>
        <label className="space-y-1.5">
          <span className="text-label-lg">Precio (S/)</span>
          <input className="input" type="number" min="0" step="0.5" required value={form.precio} onChange={set('precio')} />
        </label>
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-label-lg">Descripción</span>
          <textarea className="input min-h-20" value={form.descripcion} onChange={set('descripcion')} />
        </label>
        {error && <p role="alert" className="text-body-md text-error sm:col-span-2">{error}</p>}
        <div className="flex gap-3 sm:col-span-2">
          <button className="btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar servicio'}</button>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  );
}
