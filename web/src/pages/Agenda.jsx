import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { formatHora, soles, toInputDate, toInputTime } from '../lib/format.js';
import { horaMinimaParaFecha, validarInicioCita, valoresInicialesCita } from '../lib/agenda.js';
import Modal from '../components/Modal.jsx';
import { FormError, useFormError } from '../components/FormError.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { AgendaLista, AgendaHorario, AgendaSlotPicker, ESTADOS_CITA } from '../components/AgendaViews.jsx';

const ESTADOS = ESTADOS_CITA;
const INACTIVOS = ['cancelada', 'no_asistio'];

function etiquetaDia(fecha) {
  const d = new Date(`${fecha}T00:00:00`);
  const txt = d.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

export default function Agenda() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const [fecha, setFecha] = useState(toInputDate(new Date()));
  const [citas, setCitas] = useState([]);
  const [barberos, setBarberos] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [verCanceladas, setVerCanceladas] = useState(false);
  const [vista, setVista] = useState('lista');
  const [filtroBarbero, setFiltroBarbero] = useState('todos');
  const [loading,setLoading] = useState(true);
  const requestCitas = useRef(0);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // null | { cita?, barberoId?, hora? }
  const [ahora, setAhora] = useState(new Date());

  // Datos que cambian poco: equipo, servicios y clientes
  useEffect(() => {
    async function cargarBase() {
      const [b, s, c] = await Promise.all([
        supabase.from('perfiles').select('id, nombre_completo, rol, sillon').eq('activo', true).in('rol', ['barbero', 'admin']).order('nombre_completo'),
        supabase.from('servicios').select('id, nombre, precio, duracion_min').eq('activo', true).order('nombre'),
        supabase.from('clientes').select('id, nombre_completo, telefono, registrado').order('nombre_completo').limit(1000),
      ]);
      if (b.error || s.error || c.error) setError('No se pudieron cargar los datos base de la agenda.');
      setBarberos(b.data ?? []);
      setServicios(s.data ?? []);
      setClientes(c.data ?? []);
    }
    cargarBase();
  }, []);

  const cargarCitas = useCallback(async () => {
    const request = ++requestCitas.current;
    setLoading(true);
    const desde = new Date(`${fecha}T00:00:00`);
    const hasta = new Date(desde);
    hasta.setDate(hasta.getDate() + 1);
    let query = supabase
      .from('citas')
      .select('id, inicia_en, termina_en, estado, precio, notas, barbero_id, cliente_id, servicio_id, clientes(nombre_completo, telefono), servicios(nombre), perfiles:perfiles!citas_barbero_id_fkey(nombre_completo)')
      .gte('inicia_en', desde.toISOString())
      .lt('inicia_en', hasta.toISOString())
      .order('inicia_en');
    if (profile?.rol === 'barbero') query = query.eq('barbero_id', profile.id);
    const { data, error: err } = await query;
    if(request!==requestCitas.current)return;
    setLoading(false);
    if (err) {setCitas([]);setError('No se pudieron cargar las citas. Comprueba tu conexión e inténtalo de nuevo.');}
    else { setError(''); setCitas(data ?? []); }
  }, [fecha, profile?.id, profile?.rol]);

  useEffect(() => { cargarCitas(); }, [cargarCitas]);

  // Reloj para la línea de la hora actual
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  // El botón «Nueva cita» del encabezado abre el formulario
  useEffect(() => {
    if (params.get('nueva')) {
      setModal({});
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const mover = (dias) => {
    const d = new Date(`${fecha}T00:00:00`);
    d.setDate(d.getDate() + dias);
    setFecha(toInputDate(d));
  };

  const visibles = useMemo(
    () => citas.filter((c) => verCanceladas || c.estado !== 'cancelada'),
    [citas, verCanceladas],
  );

  const columnas = useMemo(() => {
    const equipoVisible = profile?.rol === 'barbero' ? barberos.filter(b=>b.id===profile.id) : barberos;
    const cols = equipoVisible.map((b) => ({ id: b.id, nombre: b.nombre_completo || 'Sin nombre', sillon: b.sillon }));
    for(const cita of visibles){if(cita.barbero_id&&!cols.some(col=>col.id===cita.barbero_id))cols.push({id:cita.barbero_id,nombre:cita.perfiles?.nombre_completo||'Barbero no activo',sillon:null});}
    if (visibles.some((c) => !c.barbero_id)) cols.push({ id: null, nombre: 'Sin asignar', sillon: null });
    return cols;
  }, [barberos, visibles, profile?.id, profile?.rol]);
  const columnasVisibles = columnas.filter(col=>filtroBarbero==='todos'||(col.id??'sin')===filtroBarbero);
  const citasMostrar = visibles.filter(c=>filtroBarbero==='todos'||(c.barbero_id??'sin')===filtroBarbero);

  const resumen = useMemo(() => {
    const activas = citas.filter((c) => !INACTIVOS.includes(c.estado));
    return {
      total: activas.length,
      confirmadas: citas.filter((c) => c.estado === 'confirmada').length,
      canceladas: citas.filter((c) => INACTIVOS.includes(c.estado)).length,
      estimado: activas.reduce((s, c) => s + Number(c.precio ?? 0), 0),
    };
  }, [citas]);

  function clicEnColumna(barberoId, hora) {
    const inicio = new Date(`${fecha}T${hora}:00`);
    if (inicio.getTime() < new Date().getTime()) {
      setError('Ese horario ya pasó. Elige una fecha y hora futuras.');
      return;
    }
    setError('');
    setModal({ barberoId, hora });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-headline-lg-mobile lg:text-headline-lg">Agenda</h1>
          <p className="text-body-md text-on-surface-variant">{etiquetaDia(fecha)}</p>
        </div>
        <button className="btn-primary" onClick={() => setModal({})}>
          <Plus size={16} aria-hidden="true" /> Nueva cita
        </button>
      </div>

      <div className="agenda-toolbar mt-5">
        <div className="flex items-center gap-1">
          <button className="btn-ghost icon-target !px-3" onClick={() => mover(-1)} aria-label="Día anterior"><ChevronLeft size={16} aria-hidden="true" /></button>
          <button className="btn-ghost" onClick={() => setFecha(toInputDate(new Date()))}>Hoy</button>
          <button className="btn-ghost icon-target !px-3" onClick={() => mover(1)} aria-label="Día siguiente"><ChevronRight size={16} aria-hidden="true" /></button>
        </div>
        <input className="input !w-auto" type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} aria-label="Elegir fecha" />
        {profile?.rol!=='barbero'&&<select className="input !w-auto" aria-label="Filtrar por barbero" value={filtroBarbero} onChange={e=>setFiltroBarbero(e.target.value)}><option value="todos">Todos los barberos</option>{columnas.map(col=><option key={col.id??'sin'} value={col.id??'sin'}>{col.nombre}</option>)}</select>}
        <div className="agenda-view-switch" role="group" aria-label="Vista de agenda">{['lista','horario'].map(value=><button type="button" key={value} aria-pressed={vista===value} onClick={()=>setVista(value)}>{value==='lista'?'Lista':'Horario'}</button>)}</div>
        <label className="flex min-h-11 items-center gap-2 text-body-md text-on-surface-variant">
          <input type="checkbox" checked={verCanceladas} onChange={(e) => setVerCanceladas(e.target.checked)} />
          Mostrar canceladas
        </label>
        </div>
        {vista==='horario'&&<ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-body-sm text-on-surface-variant">
          {Object.entries(ESTADOS).map(([k, v]) => (
            <li key={k} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${v.punto}`} />{v.label}</li>
          ))}
        </ul>}

      {error && <p role="alert" className="card mt-space-md text-on-error-container">{error}</p>}

      <div className="agenda-day-summary mt-4" aria-label="Resumen del día">
        <span><strong>{loading?'…':resumen.total}</strong> citas activas</span>
        <span><strong>{loading?'…':resumen.confirmadas}</strong> confirmadas</span>
        <span><strong>{loading?'…':resumen.canceladas}</strong> canceladas / no asistió</span>
        <span>Estimado <strong>{loading?'…':soles(resumen.estimado)}</strong></span>
      </div>
      {vista === 'horario' && columnasVisibles.length > 0 && (
        <AgendaSlotPicker columnas={columnasVisibles} onSlot={clicEnColumna} />
      )}
      {loading ? <p role="status" className="card mt-5 text-on-surface-variant">Cargando agenda…</p> :
        vista === 'lista' ? <AgendaLista citas={citasMostrar} columnas={columnas} onSelect={cita=>setModal({cita})}/> :
        columnasVisibles.length ? <AgendaHorario citas={citasMostrar} columnas={columnasVisibles} fecha={fecha} ahora={ahora} onSelect={cita=>setModal({cita})} onSlot={clicEnColumna}/> :
        <p className="card mt-5 text-on-surface-variant">No hay barberos disponibles con este filtro.</p>}

      {modal && (
        <CitaForm
          cita={modal.cita}
          inicial={{ barberoId: modal.barberoId, fecha, hora: modal.hora }}
          barberos={barberos}
          servicios={servicios}
          clientes={clientes}
          onClose={() => setModal(null)}
          onSaved={(cliente) => { if(cliente)setClientes(actual=>[...actual.filter(c=>c.id!==cliente.id),cliente]); setModal(null); cargarCitas(); }}
        />
      )}
    </div>
  );
}

function CitaForm({ cita, inicial, barberos, servicios, clientes, onClose, onSaved }) {
  const { profile } = useAuth();
  const puedeAsignar = ['admin', 'recepcion'].includes(profile?.rol);
  const esBarbero = profile?.rol === 'barbero';
  const editando = Boolean(cita);
  const puedeEditar = Boolean(profile?.activo && (!esBarbero || !cita || cita.barbero_id === profile.id));
  const [tipoCliente, setTipoCliente] = useState(cita ? 'registrado' : 'nombre');
  const [nombreCliente, setNombreCliente] = useState('');
  const [solicitudId] = useState(()=>crypto.randomUUID());
  const enviando = useRef(false);
  const ini = cita ? new Date(cita.inicia_en) : null;
  const [ahora, setAhora] = useState(() => new Date());
  const [form, setForm] = useState(() => {
    const valores = valoresInicialesCita({ cita, inicial, ahora: new Date() });
    return {
      clienteId: cita?.cliente_id ?? '',
      servicioId: cita?.servicio_id ?? '',
      barberoId: cita?.barbero_id ?? (esBarbero ? profile.id : puedeAsignar ? inicial.barberoId ?? '' : ''),
      fecha: valores.fecha,
      hora: valores.hora,
      precio: cita?.precio ?? '',
      estado: cita?.estado ?? 'pendiente',
      notas: cita?.notas ?? '',
    };
  });
  const [busqueda, setBusqueda] = useState('');
  const [busy, setBusy] = useState(false);
  const feedback = useFormError();
  const setError = feedback.show;
  const set = (k) => (e) => {
    feedback.clearField(k);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const hoy = toInputDate(ahora);
  const inicioOriginal = ini ? { fecha: toInputDate(ini), hora: toInputTime(ini) } : null;
  const sinCambioDeInicio = Boolean(
    inicioOriginal && form.fecha === inicioOriginal.fecha && form.hora === inicioOriginal.hora,
  );
  const minFecha = editando && ini ? (toInputDate(ini) < hoy ? toInputDate(ini) : hoy) : hoy;
  const minHora = sinCambioDeInicio ? null : horaMinimaParaFecha(form.fecha, ahora);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const registrados = clientes.filter(c=>c.registrado!==false || c.id===form.clienteId);
    const lista = q
      ? registrados.filter((c) => c.nombre_completo.toLowerCase().includes(q) || (c.telefono ?? '').includes(q))
      : registrados;
    const elegido = clientes.find((c) => c.id === form.clienteId);
    const base = lista.slice(0, 50);
    return elegido && !base.some((c) => c.id === elegido.id) ? [elegido, ...base] : base;
  }, [clientes, busqueda, form.clienteId]);

  function elegirServicio(e) {
    const id = e.target.value;
    const s = servicios.find((x) => x.id === id);
    setForm((f) => ({ ...f, servicioId: id, precio: s ? s.precio : f.precio }));
  }

  async function guardar(e) {
    e.preventDefault();
    if (enviando.current) return;
    if (!puedeEditar) { setError('No tienes permiso para editar esta cita.'); return; }
    if (tipoCliente === 'nombre' && !nombreCliente.trim()) { setError('Escribe el nombre del cliente.', 'nombreCliente'); return; }
    if (tipoCliente === 'registrado' && !form.clienteId) { setError('Elige un cliente registrado.', 'clienteId'); return; }
    const servicio = servicios.find((s) => s.id === form.servicioId);
    const resultado = validarInicioCita({
      fecha: form.fecha,
      hora: form.hora,
      ahora: new Date(),
      inicioOriginal: cita?.inicia_en ?? null,
    });
    if (!resultado.valido) { setError(resultado.error, resultado.campo); return; }
    const inicio = resultado.inicio;
    const duracion = servicio?.duracion_min ?? (cita ? (new Date(cita.termina_en) - new Date(cita.inicia_en)) / 60000 : 30);
    const terminaEn = resultado.sinCambios && cita && form.servicioId === cita.servicio_id
      ? cita.termina_en
      : new Date(inicio.getTime() + duracion * 60000).toISOString();

    setBusy(true);
    enviando.current = true;
    setError('');
    const payload = {
      cliente_id: form.clienteId,
      servicio_id: form.servicioId || null,
      barbero_id: puedeAsignar ? form.barberoId || null : cita?.barbero_id ?? (esBarbero ? profile.id : null),
      inicia_en: resultado.iniciaEn,
      termina_en: terminaEn,
      estado: form.estado,
      precio: form.precio === '' ? null : Number(form.precio),
      notas: form.notas.trim() || null,
    };
    let err;
    let clienteCreado;
    try {
      const result = editando
        ? await supabase.from('citas').update(payload).eq('id', cita.id).select('id').single()
        : await supabase.rpc('crear_cita_agenda', {
          p_solicitud_id: solicitudId,
          p_cliente_id: tipoCliente === 'registrado' ? form.clienteId : null,
          p_nombre_cliente: tipoCliente === 'nombre' ? nombreCliente.trim() : null,
          p_servicio_id: payload.servicio_id, p_barbero_id: payload.barbero_id,
          p_inicia_en: payload.inicia_en, p_termina_en: payload.termina_en,
          p_precio: payload.precio, p_notas: payload.notas,
        });
      err = result.error;
      if (!err && !editando && tipoCliente === 'nombre') {
        const {data} = await supabase.from('citas').select('clientes(id,nombre_completo,telefono,registrado)').eq('id',result.data).maybeSingle();
        clienteCreado = data?.clientes;
      }
    } catch { err = { message: 'No se pudo conectar. Reintenta sin cerrar el formulario para evitar duplicados.' }; }
    finally {setBusy(false); enviando.current = false;}
    if (err) {
      const horarioPasado = /anterior al momento actual|fecha anterior a hoy/i.test(err.message ?? '');
      setError(
        err.code === '23P01'
          ? 'Ese barbero ya tiene una cita en ese horario. Elige otra hora u otro barbero.'
          : horarioPasado
            ? 'La fecha u hora ya pasó. Elige un horario futuro.'
            : err.code === '42501' ? 'No tienes permiso para realizar este cambio.'
            : err.code === 'PGRST202' ? 'Falta habilitar la creación de citas en Supabase (migración 0010).'
            : 'No se pudo guardar la cita. Reintenta sin cerrar este formulario; si perdiste conexión, revisa también la agenda.',
        err.code === '23P01' || horarioPasado ? 'hora' : undefined,
      );
      return;
    }
    onSaved(clienteCreado);
  }

  async function cambiarEstado(estado) {
    if (!puedeEditar || enviando.current) return;
    setBusy(true);
    const { error: err } = await supabase.from('citas').update({ estado }).eq('id', cita.id).select('id').single();
    setBusy(false);
    if (err) setError('No se pudo cambiar el estado de la cita.');
    else onSaved();
  }

  return (
    <Modal title={editando ? 'Editar cita' : 'Nueva cita'} onClose={()=>{if(!busy)onClose();}}>
      <form ref={feedback.formRef} onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 empty:hidden"><FormError feedback={feedback} /></div>
        <div className="space-y-1.5 sm:col-span-2">
          {!editando && <fieldset className="mb-3 flex flex-wrap gap-4" disabled={busy}><legend className="mb-2 text-label-lg">Cliente</legend>
            <label className="flex items-center gap-2"><input type="radio" name="tipo-cliente" value="nombre" checked={tipoCliente==='nombre'} onChange={()=>{setError('');setTipoCliente('nombre');}}/> Solo nombre</label>
            <label className="flex items-center gap-2"><input type="radio" name="tipo-cliente" value="registrado" checked={tipoCliente==='registrado'} onChange={()=>{setError('');setTipoCliente('registrado');}}/> Cliente registrado</label>
          </fieldset>}
          {tipoCliente === 'nombre' ? <label className="block space-y-1.5"><span className="text-label-lg">Nombre del cliente</span><input className="input" {...feedback.field('nombreCliente')} required maxLength={150} autoComplete="off" placeholder="¿Cómo se llama el cliente?" value={nombreCliente} onChange={e=>{feedback.clearField('nombreCliente');setNombreCliente(e.target.value);}}/></label> : <>
          <label className="text-label-lg" htmlFor="buscar-cliente">Buscar cliente</label>
          <input id="buscar-cliente" className="input" placeholder="Buscar por nombre o teléfono" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          <label className="block text-label-lg" htmlFor="elegir-cliente">Seleccionar cliente registrado</label>
          <select id="elegir-cliente" className="input" {...feedback.field('clienteId')} required value={form.clienteId} onChange={set('clienteId')}>
            <option value="" disabled>Elige un cliente</option>
            {clientesFiltrados.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre_completo}{c.telefono ? ` · ${c.telefono}` : ''}</option>
            ))}
          </select>
          {clientes.length === 0 && <p className="text-body-sm text-on-surface-variant">Aún no hay clientes registrados. Para una cita nueva puedes usar «Solo nombre».</p>}
          </>}
          <FormError feedback={feedback} field={tipoCliente === 'nombre' ? 'nombreCliente' : 'clienteId'} />
        </div>

        <label className="space-y-1.5">
          <span className="text-label-lg">Servicio</span>
          <select className="input" required value={form.servicioId} onChange={elegirServicio}>
            <option value="" disabled>Elige un servicio</option>
            {servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {s.duracion_min} min</option>)}
          </select>
        </label>

        {puedeAsignar ? <label className="space-y-1.5">
          <span className="text-label-lg">Barbero</span>
          <select className="input" value={form.barberoId} onChange={set('barberoId')}>
            <option value="">Sin asignar</option>
            {barberos.map((b) => <option key={b.id} value={b.id}>{b.nombre_completo || 'Sin nombre'}</option>)}
          </select>
        </label> : <div className="space-y-1.5"><p className="text-label-lg">Barbero</p><p className="input">{esBarbero ? profile.nombre_completo : barberos.find(b=>b.id===cita?.barbero_id)?.nombre_completo || 'Pendiente de asignación por el administrador'}</p></div>}

        <div className="space-y-1.5">
          <label className="space-y-1.5">
            <span className="text-label-lg">Fecha</span>
            <input className="input" {...feedback.field('fecha')} type="date" min={minFecha} required value={form.fecha} onChange={set('fecha')} onInvalid={(event) => setError(event.currentTarget.validationMessage, 'fecha')} />
          </label>
          <FormError feedback={feedback} field="fecha" />
        </div>
        <div className="space-y-1.5">
          <label className="space-y-1.5">
            <span className="text-label-lg">Hora</span>
            <input className="input" {...feedback.field('hora')} type="time" step="60" min={minHora ?? undefined} required value={form.hora} onChange={set('hora')} onInvalid={(event) => {
              if (event.currentTarget.form.elements.fecha.validity.valid) setError(event.currentTarget.validationMessage, 'hora');
            }} />
          </label>
          <FormError feedback={feedback} field="hora" />
        </div>

        <label className="space-y-1.5">
          <span className="text-label-lg">Precio (S/)</span>
          <input className="input" type="number" min="0" step="0.5" value={form.precio} onChange={set('precio')} />
        </label>
        {editando && (
          <label className="space-y-1.5">
            <span className="text-label-lg">Estado</span>
            <select className="input" value={form.estado} onChange={set('estado')}>
              {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
        )}
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-label-lg">Notas</span>
          <input className="input" placeholder="Ej.: fade bajo, sin máquina en las patillas" value={form.notas} onChange={set('notas')} />
        </label>


        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button className="btn-primary" disabled={busy || !puedeEditar}>{busy ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear cita'}</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>Cerrar</button>
        </div>

        {editando && puedeEditar && (
          <div className="flex flex-wrap gap-2 border-t border-outline-variant/40 pt-4 sm:col-span-2">
            <span className="w-full text-label-md text-on-surface-variant">Cambio rápido de estado</span>
            {cita.estado !== 'confirmada' && <button type="button" className="btn-ghost" disabled={busy} onClick={() => cambiarEstado('confirmada')}>Confirmar</button>}
            {cita.estado !== 'realizada' && <button type="button" className="btn-ghost" disabled={busy} onClick={() => cambiarEstado('realizada')}>Marcar realizada</button>}
            {cita.estado !== 'no_asistio' && <button type="button" className="btn-ghost" disabled={busy} onClick={() => cambiarEstado('no_asistio')}>No asistió</button>}
            {cita.estado !== 'cancelada' && <button type="button" className="btn-ghost" disabled={busy} onClick={() => cambiarEstado('cancelada')}>Cancelar cita</button>}
          </div>
        )}
      </form>
    </Modal>
  );
}
