import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, ReceiptText, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { formatHora, soles, toInputDate } from '../lib/format.js';
import {
  LIMITES_COBRO,
  METODOS_PAGO,
  calcularTotales,
  construirSolicitudCobro,
  nuevaLinea,
  precioParaEditar,
  validarLineas,
  validarPropina,
} from '../lib/cobro.js';
import Modal from '../components/Modal.jsx';
import { FormError, useFormError } from '../components/FormError.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ESTADOS_CITA } from '../components/AgendaViews.jsx';
import './Sales.css';

const PAYMENTS = [['efectivo', 'Efectivo'], ['yape', 'Yape'], ['plin', 'Plin'], ['tarjeta', 'Tarjeta']];
const todayRange = () => { const start = new Date(); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1); return { start: start.toISOString(), end: end.toISOString() }; };
const formularioManualInicial = () => ({ lineas: [nuevaLinea()], propina: '0', metodo_pago: 'efectivo' });

export default function Sales() {
  const { profile } = useAuth();
  const [sales, setSales] = useState([]); const [services, setServices] = useState([]); const [todayAppointments, setTodayAppointments] = useState([]); const [expenses, setExpenses] = useState([]);
  const [tab, setTab] = useState('hoy'); const [manualOpen, setManualOpen] = useState(false); const [checkout, setCheckout] = useState(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const manualFeedback = useFormError();
  const checkoutFeedback = useFormError();
  const setManualError = manualFeedback.show;
  const [manualAmbiguous, setManualAmbiguous] = useState(false);
  const [manualRequestId, setManualRequestId] = useState(''); const [checkoutRequestId, setCheckoutRequestId] = useState('');
  const [form, setForm] = useState(formularioManualInicial); const [checkoutForm, setCheckoutForm] = useState({ propina: '0', metodo_pago: 'efectivo', extra_descripcion: '', extra_monto: '0' });
  const manualSendingRef = useRef(false); const manualPendingRef = useRef(null);

  const load = useCallback(async () => {
    const { start, end } = todayRange();
    const citasDelRol = query => profile?.rol === 'barbero' ? query.eq('barbero_id',profile.id) : query;
    const [v, s, todayCitas, g] = await Promise.all([
      supabase.from('ventas').select('id,total,propina,metodo_pago,estado,creado_en,clientes(nombre_completo),detalle_venta(descripcion,cantidad,precio_unitario)').order('creado_en', { ascending: false }).limit(100),
      supabase.from('servicios').select('id,nombre,precio').eq('activo', true).order('nombre'),
      citasDelRol(supabase.from('citas').select('id,inicia_en,estado,precio,clientes(nombre_completo,telefono),servicios(nombre,precio),perfiles:perfiles!citas_barbero_id_fkey(nombre_completo)').gte('inicia_en', start).lt('inicia_en', end).order('inicia_en')),
      supabase.from('gastos').select('id,descripcion,monto,fecha,creado_en').gte('fecha', toInputDate(new Date())).order('creado_en', { ascending: false }).limit(50),
    ]);
    const labels = ['ventas', 'servicios', 'citas de hoy', 'gastos'];
    const failures = [v, s, todayCitas, g].flatMap((result, index) => result.error ? [`${labels[index]}: ${result.error.message}`] : []);
    if (failures.length) { setError(`No se pudieron cargar los datos de caja. ${failures.join(' · ')}`); return; }
    setError(''); setSales(v.data ?? []); setServices(s.data ?? []); setTodayAppointments(todayCitas.data ?? []); setExpenses(g.data ?? []);
  }, [profile?.id, profile?.rol]);
  useEffect(() => { load(); }, [load]);
  const todaySales = useMemo(() => sales.filter((sale) => sale.creado_en >= todayRange().start && sale.estado === 'pagada'), [sales]); const totalToday = todaySales.reduce((sum, sale) => sum + Number(sale.total), 0); const totalExpenses = expenses.reduce((sum, expense) => sum + Number(expense.monto), 0);
  const totalesManuales = useMemo(() => calcularTotales(form.lineas, form.propina), [form.lineas, form.propina]);
  const manualBloqueado = busy || manualAmbiguous;

  function openManual() { if (manualSendingRef.current || busy || manualOpen) return; setManualRequestId(crypto.randomUUID()); manualPendingRef.current = null; setManualAmbiguous(false); setManualError(''); setForm(formularioManualInicial()); setManualOpen(true); setError(''); }
  function resetManual() { manualPendingRef.current = null; setManualRequestId(''); setManualAmbiguous(false); setManualError(''); setForm(formularioManualInicial()); }
  function closeManual() { resetManual(); setManualOpen(false); }
  function requestCloseManual() {
    if (manualSendingRef.current || busy) return;
    if (manualAmbiguous) {
      setManualError('El cobro quedó en estado ambiguo. Reintenta con los mismos datos o usa «Descartar y cerrar» para abandonarlo de forma explícita.');
      return;
    }
    closeManual();
  }
  function discardManual() {
    if (manualSendingRef.current || busy) return;
    if (!window.confirm('¿Descartar este cobro? Si alcanzó a guardarse, seguirá apareciendo en Movimientos.')) return;
    closeManual();
    load();
  }
  function updateLinea(id, cambios) {
    if (manualBloqueado) return;
    setManualError('');
    setForm((actual) => ({ ...actual, lineas: actual.lineas.map((linea) => linea.id === id ? { ...linea, ...cambios } : linea) }));
  }
  function cambiarServicio(id, servicioId) {
    const servicio = services.find((item) => item.id === servicioId);
    updateLinea(id, { servicio_id: servicioId, precio_unitario: servicio ? precioParaEditar(servicio.precio) : '' });
  }
  function addLinea() {
    if (manualBloqueado) return;
    setManualError('');
    setForm((actual) => actual.lineas.length >= LIMITES_COBRO.maxLineas ? actual : ({ ...actual, lineas: [...actual.lineas, nuevaLinea()] }));
  }
  function removeLinea(id) {
    if (manualBloqueado) return;
    setManualError('');
    setForm((actual) => actual.lineas.length <= 1 ? actual : ({ ...actual, lineas: actual.lineas.filter((linea) => linea.id !== id) }));
  }
  function closeCheckout() { setCheckout(null); checkoutFeedback.show(''); setCheckoutRequestId(''); setCheckoutForm({ propina: '0', metodo_pago: 'efectivo', extra_descripcion: '', extra_monto: '0' }); }
  function openCheckout(appointment) { setCheckout(appointment); setCheckoutRequestId(crypto.randomUUID()); setCheckoutForm({ propina: '0', metodo_pago: 'efectivo', extra_descripcion: '', extra_monto: '0' }); setError(''); }

  async function registerManual(e) {
    e.preventDefault();
    if (manualSendingRef.current) return;

    let payload = manualPendingRef.current;
    if (!payload) {
      const lineasValidas = validarLineas(form.lineas);
      if (!lineasValidas.ok) {
        const linea = form.lineas[lineasValidas.indice];
        setManualError(lineasValidas.error, linea && `${linea.id}-${lineasValidas.campo}`);
        return;
      }
      const propinaValida = validarPropina(form.propina);
      if (!propinaValida.ok) { setManualError(propinaValida.error, 'propina'); return; }
      if (!METODOS_PAGO.includes(form.metodo_pago)) { setManualError('Selecciona un método de pago válido.', 'metodo_pago'); return; }

      const solicitudId = manualRequestId || crypto.randomUUID();
      setManualRequestId(solicitudId);
      payload = construirSolicitudCobro({ solicitudId, lineas: lineasValidas.lineas, propina: propinaValida.valor, metodoPago: form.metodo_pago });
      manualPendingRef.current = payload;
    }

    manualSendingRef.current = true;
    setBusy(true);
    setManualError('');
    try {
      const { error: rpcError } = await supabase.rpc('registrar_cobro_lineas', payload);
      if (rpcError) {
        setManualAmbiguous(true);
        setManualError('No se pudo confirmar el cobro. La solicitud queda bloqueada para reintentar con los mismos datos.');
        return;
      }
      setManualOpen(false);
      resetManual();
      load();
    } catch {
      setManualAmbiguous(true);
      setManualError('No se pudo confirmar el cobro por un problema de conexión. La solicitud queda bloqueada para reintentar con los mismos datos.');
    } finally {
      manualSendingRef.current = false;
      setBusy(false);
    }
  }

  async function chargeAppointment(e) {
    e.preventDefault();
    if (!checkout || busy) return;
    setBusy(true);
    checkoutFeedback.show('');
    try {
      const { error: rpcError } = await supabase.rpc('cobrar_cita_con_extra', {
        p_solicitud_id: checkoutRequestId,
        p_cita_id: checkout.id,
        p_propina: Number(checkoutForm.propina || 0),
        p_metodo_pago: checkoutForm.metodo_pago,
        p_extra_descripcion: checkoutForm.extra_descripcion.trim(),
        p_extra_monto: Number(checkoutForm.extra_monto || 0),
      });
      if (rpcError) throw rpcError;
      closeCheckout();
      load();
    } catch {
      checkoutFeedback.show('No se pudo confirmar el cobro. Puedes reintentar sin duplicarlo.');
    } finally {
      setBusy(false);
    }
  }
  async function markNoShow(appointment) { setBusy(true); setError(''); const { error: updateError } = await supabase.from('citas').update({ estado: 'no_asistio' }).eq('id', appointment.id); setBusy(false); if (updateError) { setError('No se pudo registrar la inasistencia.'); return; } load(); }
  const readyCount = todayAppointments.filter(({ estado }) => ['pendiente', 'confirmada'].includes(estado)).length;
  const dayLabel = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' }).format(new Date());

  return <section className="cash-page">
    <header className="cash-header">
      <div>
        <h1 className="font-headline-lg text-headline-lg-mobile lg:text-headline-lg">Ventas y caja</h1>
        <p>{dayLabel}</p>
      </div>
      <button type="button" className="btn-primary cash-primary" onClick={openManual}>
        <Plus size={18} aria-hidden="true" /> Nuevo cobro
      </button>
    </header>

    {error && <p role="alert" className="cash-error">{error}</p>}

    <dl className="cash-metrics" aria-label="Balance del día">
      <Metric title="Ventas de hoy" amount={totalToday} />
      <Metric title="Gastos de hoy" amount={totalExpenses} />
      <Metric title="Caja neta" amount={totalToday - totalExpenses} net />
    </dl>

    <section className="cash-payments" aria-labelledby="cash-payment-heading">
      <h2 id="cash-payment-heading">Medios de pago de hoy</h2>
      <dl>
        {PAYMENTS.map(([id, label]) => (
          <div key={id}>
            <dt><PaymentLabel method={id}>{label}</PaymentLabel></dt>
            <dd>{error ? '—' : soles(todaySales.reduce((sum, sale) => (
              sale.metodo_pago === id ? sum + Number(sale.total) : sum
            ), 0))}</dd>
          </div>
        ))}
      </dl>
    </section>

    <div className="cash-tabs" role="group" aria-label="Vista de caja">
      <Tab active={tab === 'hoy'} onClick={() => setTab('hoy')}>Citas listas hoy</Tab>
      <Tab active={tab === 'historial'} onClick={() => setTab('historial')}>Movimientos</Tab>
    </div>
    {tab === 'hoy'
      ? <section className="cash-queue" aria-labelledby="cash-queue-heading">
          <div className="cash-queue-heading">
            <h2 id="cash-queue-heading">Citas de hoy</h2>
            <p className="cash-due">{readyCount} {readyCount === 1 ? 'cita por atender' : 'citas por atender'}</p>
          </div>
          <AppointmentList appointments={todayAppointments} onArrived={openCheckout} onNoShow={markNoShow} busy={busy} />
        </section>
      : <MovementList sales={sales} expenses={expenses} />}
    {manualOpen && <Modal title="Nuevo cobro" onClose={requestCloseManual}><form ref={manualFeedback.formRef} onSubmit={registerManual} className="cash-form grid gap-4">
      {manualAmbiguous && <div role="alert" className="cash-warning rounded-lg border border-error/50 bg-error-container/20 p-4 text-body-sm"><p className="font-semibold text-error">Cobro en estado ambiguo</p><p className="mt-1">No sabemos si el cobro se guardó porque falló la conexión. Los renglones quedaron bloqueados: reintenta con los mismos datos y la misma solicitud, o revisa Movimientos antes de descartar.</p><button type="button" className="btn-ghost mt-3" onClick={discardManual} disabled={busy}>Descartar y cerrar</button></div>}
      <FormError feedback={manualFeedback} />
      <fieldset disabled={manualBloqueado} className="grid gap-4">
        <div className="grid gap-3">
          {form.lineas.map((linea, index) => <div key={linea.id} className="rounded-lg border border-outline-variant/40 p-3">
            <div className="mb-2 flex items-center justify-between gap-3"><p className="text-title-sm">Renglón {index + 1}</p><button type="button" className="btn-ghost px-2 py-1 text-body-sm" onClick={() => removeLinea(linea.id)} disabled={manualBloqueado || form.lineas.length <= 1} aria-label={`Quitar renglón ${index + 1}`}><Trash2 size={15} /> Quitar</button></div>
            <label className="block space-y-1"><span className="text-label-lg">Servicio</span><select className="input" {...manualFeedback.field(`${linea.id}-servicio_id`)} required value={linea.servicio_id} onChange={(e) => cambiarServicio(linea.id, e.target.value)}><option value="">Selecciona un servicio</option>{services.map((item) => <option key={item.id} value={item.id}>{item.nombre} · {soles(item.precio)}</option>)}</select></label>
            <FormError feedback={manualFeedback} field={`${linea.id}-servicio_id`} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2"><Input label="Cantidad" feedback={manualFeedback} field={`${linea.id}-cantidad`} value={linea.cantidad} onChange={(value) => updateLinea(linea.id, { cantidad: value })} type="number" min="1" step="1" disabled={manualBloqueado} /><Input label="Precio unitario (S/)" feedback={manualFeedback} field={`${linea.id}-precio_unitario`} value={linea.precio_unitario} onChange={(value) => updateLinea(linea.id, { precio_unitario: value })} type="number" min="0" step="0.01" disabled={manualBloqueado} /></div>
          </div>)}
          <button type="button" className="btn-ghost justify-center" onClick={addLinea} disabled={manualBloqueado || form.lineas.length >= LIMITES_COBRO.maxLineas}><Plus size={16} /> Agregar servicio</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Propina (S/)" feedback={manualFeedback} field="propina" value={form.propina} onChange={(value) => { if (!manualBloqueado) { setManualError(''); setForm({ ...form, propina: value }); } }} type="number" min="0" step="0.01" disabled={manualBloqueado} /><PaymentSelect feedback={manualFeedback} value={form.metodo_pago} onChange={(value) => { if (!manualBloqueado) { setManualError(''); setForm({ ...form, metodo_pago: value }); } }} disabled={manualBloqueado} /></div>
        <div className="rounded-lg bg-surface-container-high p-4 text-body-sm"><div className="flex justify-between gap-3"><span>Total servicios</span><span>{soles(totalesManuales.subtotal)}</span></div><div className="mt-1 flex justify-between gap-3"><span>Propina</span><span>{soles(totalesManuales.propina)}</span></div><p className="mt-3 text-title-lg">Total a cobrar: <span className="text-primary">{soles(totalesManuales.total)}</span></p></div>
      </fieldset>
      <button className="btn-primary cash-primary" disabled={busy}>{busy ? 'Guardando…' : manualAmbiguous ? 'Reintentar cobro con los mismos datos' : 'Cobrar'}</button>
    </form></Modal>}
    {checkout && <Modal title="Cobrar cita" onClose={() => { if (!busy) closeCheckout(); }}><form ref={checkoutFeedback.formRef} onSubmit={chargeAppointment} className="cash-form grid gap-4"><FormError feedback={checkoutFeedback} /><div className="cash-checkout-summary"><p className="text-title-lg">{checkout.clientes?.nombre_completo ?? 'Cliente'}</p><p className="mt-1 text-on-surface-variant">{checkout.servicios?.nombre ?? 'Servicio'} · {formatHora(checkout.inicia_en)}</p><p className="mt-3 text-headline-sm text-primary">{soles(checkout.precio ?? checkout.servicios?.precio)}</p></div><PaymentSelect value={checkoutForm.metodo_pago} onChange={(value) => setCheckoutForm({ ...checkoutForm, metodo_pago: value })} /><Input label="Propina (S/)" value={checkoutForm.propina} onChange={(value) => setCheckoutForm({ ...checkoutForm, propina: value })} type="number" min="0" step="0.01" /><fieldset className="grid gap-3 rounded-lg border border-outline-variant/40 p-4"><legend className="px-1 text-title-md">Gasto extra del cliente</legend><Input label="Concepto del cargo adicional" value={checkoutForm.extra_descripcion} onChange={(value) => setCheckoutForm({ ...checkoutForm, extra_descripcion: value })} required={Number(checkoutForm.extra_monto) > 0} /><Input label="Importe adicional (S/)" value={checkoutForm.extra_monto} onChange={(value) => setCheckoutForm({ ...checkoutForm, extra_monto: value })} type="number" min="0" step="0.01" /><p className="cash-total">Total a pagar <span>{soles(Number(checkout.precio ?? checkout.servicios?.precio ?? 0) + Number(checkoutForm.extra_monto || 0) + Number(checkoutForm.propina || 0))}</span></p></fieldset><button className="btn-primary cash-primary" disabled={busy}>{busy ? 'Confirmando…' : 'Cobrar y marcar realizada'}</button></form></Modal>}
  </section>;
}
function AppointmentList({ appointments, onArrived, onNoShow, busy }) {
  if (!appointments.length) return <p className="cash-empty">No hay citas programadas para hoy.</p>;

  return <ul className="cash-appointments">
    {appointments.map((appointment) => {
      const name = appointment.clientes?.nombre_completo ?? 'Cliente';
      const price = appointment.precio ?? appointment.servicios?.precio;
      const canCharge = ['pendiente', 'confirmada'].includes(appointment.estado);
      return <li key={appointment.id} className="cash-appointment">
        <time dateTime={appointment.inicia_en}>{formatHora(appointment.inicia_en)}</time>
        <div className="cash-appointment-info">
          <h3>{name}</h3>
          <p>{appointment.servicios?.nombre ?? 'Servicio'} · {appointment.perfiles?.nombre_completo ?? 'Sin barbero'}</p>
        </div>
        <div className="cash-appointment-amount">
          <span className="cash-state" data-state={appointment.estado}>
            {ESTADOS_CITA[appointment.estado]?.label ?? appointment.estado}
          </span>
          <strong>{price == null ? '—' : soles(price)}</strong>
        </div>
        {canCharge && <div className="cash-row-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => onArrived(appointment)} aria-label={`Llegó: ${name}`}>
            <ReceiptText size={16} aria-hidden="true" /> Llegó
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => onNoShow(appointment)} aria-label={`No llegó: ${name}`}>
            No llegó
          </button>
        </div>}
      </li>;
    })}
  </ul>;
}

function MovementList({ sales, expenses }) {
  const payments = Object.fromEntries(PAYMENTS);
  const movements = [
    ...sales.slice(0, 10).map((sale) => ({
      id: `venta-${sale.id}`,
      date: sale.creado_en,
      title: sale.clientes?.nombre_completo ?? 'Cliente ocasional',
      detail: sale.detalle_venta?.map(({ descripcion }) => descripcion).join(', ') || 'Venta',
      method: sale.metodo_pago,
      payment: payments[sale.metodo_pago] ?? sale.metodo_pago,
      tip: soles(sale.propina ?? 0),
      total: soles(sale.total),
    })),
    ...expenses.map((expense) => ({
      id: `gasto-${expense.id}`,
      date: expense.creado_en,
      title: 'Gasto de caja',
      detail: expense.descripcion,
      payment: '—',
      tip: '—',
      total: `− ${soles(expense.monto)}`,
      expense: true,
    })),
  ].sort((first, second) => (second.date ?? '').localeCompare(first.date ?? ''));

  return <section className="cash-movement-panel" aria-labelledby="cash-recent-heading">
    <h2 id="cash-recent-heading">Movimientos recientes</h2>
    {movements.length ? (
      <div className="cash-movement-scroll" tabIndex={0} role="region" aria-labelledby="cash-recent-heading">
        <table className="cash-movement-table">
          <thead><tr>
            <th scope="col">Hora</th><th scope="col">Cliente o gasto</th><th scope="col">Detalle</th>
            <th scope="col">Medio de pago</th><th scope="col" className="cash-number">Propina</th>
            <th scope="col" className="cash-number">Importe</th>
          </tr></thead>
          <tbody>{movements.map((movement) => (
            <tr key={movement.id}>
              <td>{movement.date ? <time dateTime={movement.date}>{formatHora(movement.date)}</time> : '—'}</td>
              <td>{movement.title}</td>
              <td>{movement.detail}</td>
              <td><PaymentLabel method={movement.method}>{movement.payment}</PaymentLabel></td>
              <td className="cash-number">{movement.tip}</td>
              <td className={`cash-number font-semibold${movement.expense ? ' cash-outflow' : ''}`}>{movement.total}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    ) : <p className="cash-muted">Aún no hay cobros ni gastos registrados.</p>}
  </section>;
}

function Metric({ title, amount, net }) {
  return <div className={net ? 'cash-metric cash-metric-net' : 'cash-metric'}>
    <dt>{title}</dt>
    <dd>{soles(amount)}</dd>
  </div>;
}

function Tab({ active, onClick, children }) {
  return <button type="button" aria-pressed={active} onClick={onClick}>{children}</button>;
}

function Input({ label, value, onChange, feedback, field, ...props }) {
  return <div className="space-y-1">
    <label className="block space-y-1">
      <span className="text-label-lg">{label}</span>
      <input className="input" {...feedback?.field(field)} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </label>
    {feedback && <FormError feedback={feedback} field={field} />}
  </div>;
}
function PaymentSelect({ value, onChange, disabled, feedback }) {
  const { name = 'metodo_pago', ...validation } = feedback?.field('metodo_pago') ?? {};
  return <fieldset className="cash-payment-options" disabled={disabled} {...validation}>
    <legend>Método de pago</legend>
    <div>
      {PAYMENTS.map(([id, label]) => (
        <label key={id} data-payment={id}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} />
          <PaymentLabel method={id}>{label}</PaymentLabel>
        </label>
      ))}
    </div>
    {feedback && <FormError feedback={feedback} field="metodo_pago" />}
  </fieldset>;
}

function PaymentLabel({ method, children }) {
  return <span className="cash-payment-label" data-payment={method}>{children}</span>;
}
