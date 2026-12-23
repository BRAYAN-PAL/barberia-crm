import { useEffect, useMemo, useState } from 'react';
import { supabase, businessName } from '../lib/supabase.js';
import { soles } from '../lib/format.js';
import { ReportActivity, PaymentBreakdown, AppointmentBreakdown } from '../components/SummaryPanels.jsx';

const PERIODOS = [
  { value: 1, label: 'Hoy' },
  { value: 7, label: 'Últimos 7 días' },
  { value: 30, label: 'Últimos 30 días' },
  { value: 90, label: 'Últimos 90 días' },
];

const peruDate = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

function lastDays(n) {
  const start = new Date(peruDate(new Date()) + 'T00:00:00-05:00');
  start.setUTCDate(start.getUTCDate() - n + 1);
  return start;
}

async function allRows(makeQuery) {
  const rows = []; let offset = 0;
  while (true) {
    const result = await makeQuery().range(offset, offset + 499);
    if (result.error) return result;
    rows.push(...(result.data ?? []));
    if ((result.data ?? []).length < 500) return { data: rows, error: null };
    offset += 500;
  }
}

function fechaCorta(key) {
  const [year, month, day] = key.split('-');
  return `${day}/${month}/${year}`;
}

function periodoTexto({ from, to }) {
  return from === to ? `Hoy (${fechaCorta(from)})` : `Del ${fechaCorta(from)} al ${fechaCorta(to)}`;
}

// Vista completa para administradores: consulta y exporta la analítica.
export function AdminReports() {
  const [sales, setSales] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [barberNames, setBarberNames] = useState({});
  const [clients, setClients] = useState(0);
  const [range, setRange] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');
  const [loadedPeriod, setLoadedPeriod] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      const from = lastDays(range);
      const until = lastDays(1);
      until.setUTCDate(until.getUTCDate() + 1);
      const [v, a, c, b] = await Promise.all([
        allRows(() => supabase.from('ventas').select('id,total,propina,creado_en,estado,metodo_pago').gte('creado_en', from.toISOString()).lt('creado_en', until.toISOString()).order('creado_en').order('id')),
        allRows(() => supabase.from('citas').select('id,estado,inicia_en,barbero_id,servicios(nombre)').gte('inicia_en', from.toISOString()).lt('inicia_en', until.toISOString()).order('inicia_en').order('id')),
        supabase.from('clientes').select('id', { count: 'exact', head: true }).eq('registrado',true),
        allRows(() => supabase.from('perfiles').select('id,nombre_completo').order('id')),
      ]);
      if (!alive) return;
      setLoading(false);
      if (v.error || a.error || c.error || b.error) {
        setError('No se pudieron cargar los reportes.');
        return;
      }
      setLoadedPeriod({ range, from: peruDate(from), to: peruDate(new Date(until.getTime() - 1)) });
      setError('');
      setSales(v.data ?? []);
      setAppointments(a.data ?? []);
      setClients(c.count ?? 0);
      setBarberNames(Object.fromEntries((b.data ?? []).map((p) => [p.id, p.nombre_completo])));
    })();
    return () => { alive = false; };
  }, [range]);

  const paid = sales.filter((x) => x.estado === 'pagada');
  const gross = paid.reduce((n, x) => n + Number(x.total), 0);
  const tips = paid.reduce((n, x) => n + Number(x.propina), 0);
  const avg = paid.length ? gross / paid.length : 0;
  const days = useMemo(() => Array.from({ length: range }, (_, i) => {
    const d = lastDays(range);
    d.setUTCDate(d.getUTCDate() + i);
    const key = peruDate(d);
    const sum = paid.filter((x) => peruDate(new Date(x.creado_en)) === key).reduce((n, x) => n + Number(x.total), 0);
    return { key, label: d.toLocaleDateString('es-PE', { timeZone: 'America/Lima', weekday: 'short', day: 'numeric' }), sum };
  }), [range, sales]);
  const statuses = ['pendiente', 'confirmada', 'realizada', 'cancelada', 'no_asistio'].map((s) => ({ s, n: appointments.filter((a) => a.estado === s).length }));
  const barbers = Object.values(appointments.reduce((acc, a) => {
    const k = a.barbero_id ? (barberNames[a.barbero_id] || 'Barbero') : 'Sin asignar';
    acc[k] ??= { name: k, count: 0 };
    acc[k].count++;
    return acc;
  }, {})).sort((a, b) => b.count - a.count).slice(0, 5);

  async function downloadReport(format) {
    if (loading || error || !loadedPeriod || loadedPeriod.range !== range || exporting) return;
    setExporting(format); setExportError('');
    try {
      const { exportReport } = await import('../lib/reportExport.js');
      await exportReport(format, {
        sales,
        appointments,
        clients,
        barberNames,
        days,
        business: localStorage.getItem('barberia-business-name') || businessName,
        period: loadedPeriod.from + ' al ' + loadedPeriod.to,
        filePeriod: loadedPeriod.from + '_' + loadedPeriod.to,
      });
    } catch (exportFailure) {
      console.error('Error al exportar reporte:', exportFailure);
      setExportError('No se pudo generar el archivo. Inténtalo de nuevo.');
    } finally { setExporting(''); }
  }

  const periodoSeleccionado = PERIODOS.find((p) => p.value === range)?.label ?? `Últimos ${range} días`;
  const periodoMostrado = loadedPeriod && loadedPeriod.range === range ? periodoTexto(loadedPeriod) : periodoSeleccionado;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-headline-lg-mobile lg:text-display-lg">Resumen</h1>
          <p className="mt-1 text-on-surface-variant">Los números de tu barbería, al día.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="text-label-md">Periodo</span>
            <select className="input" value={range} onChange={(e) => setRange(Number(e.target.value))}>
              {PERIODOS.map((periodo) => <option key={periodo.value} value={periodo.value}>{periodo.label}</option>)}
            </select>
          </label>
          <details className="report-export">
          <summary className="btn-ghost cursor-pointer list-none">Exportar <span aria-hidden="true">↓</span></summary>
          <div className="report-export-menu">
          <button className="btn-ghost" disabled={loading || Boolean(error) || Boolean(exporting) || loadedPeriod?.range !== range} onClick={() => downloadReport('xlsx')}>
            {exporting === 'xlsx' ? 'Generando…' : 'Exportar Excel'}
          </button>
          <button className="btn-ghost" disabled={loading || Boolean(error) || Boolean(exporting) || loadedPeriod?.range !== range} onClick={() => downloadReport('pdf')}>
            {exporting === 'pdf' ? 'Generando…' : 'Exportar PDF'}
          </button>
          </div>
          </details>
        </div>
      </div>
      <p className="report-period">
        {periodoMostrado} · Soles (S/) · Hora de Perú
      </p>
      {exportError && <p role="alert" className="mt-3 text-error">{exportError}</p>}
      {error && <p role="alert" className="mt-4 text-error">{error}</p>}

      <div className="metric-strip mt-space-lg" aria-label="Cifras del negocio">
        {[['Ingresos cobrados', soles(gross)], ['Citas del periodo', appointments.length], ['Clientes registrados', clients], ['Promedio por venta', soles(avg)]].map(([label, value]) => (
          <div className="metric-cell" key={label}>
            <p className="text-body-sm text-on-surface-variant">{label}</p>
            <p className="metric-value">{loading ? '…' : error ? '—' : value}</p>
          </div>
        ))}
      </div>

      {!error && <div className="summary-columns mt-5">
        <div className="summary-stack">
          <ReportActivity range={range} paid={paid} days={days} tips={tips} loading={loading}/>
          <PaymentBreakdown paid={paid} loading={loading}/>
        </div>
        <AppointmentBreakdown statuses={statuses} barbers={barbers} loading={loading} total={appointments.length}/>
      </div>}
    </section>
  );
}

export default AdminReports;
