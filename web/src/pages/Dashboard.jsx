import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock3, ReceiptText } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatHora } from '../lib/format.js';
import {
  ESTADOS_CON_COBRO_PENDIENTE,
  resumenOperativoHoy,
} from '../lib/summary.js';
import { AdminReports } from './Reports.jsx';

const ESTADOS = {
  pendiente: { label: 'Pendiente', badge: 'bg-yellow-400/15 text-yellow-300' },
  confirmada: { label: 'Confirmada', badge: 'bg-emerald-400/15 text-emerald-300' },
  realizada: { label: 'Realizada', badge: 'bg-sky-400/15 text-sky-300' },
  cancelada: { label: 'Cancelada', badge: 'bg-red-400/15 text-red-300' },
  no_asistio: { label: 'No asistió', badge: 'bg-zinc-400/15 text-zinc-300' },
};

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function etiquetaHoy() {
  const texto = new Date().toLocaleDateString('es-PE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export default function Summary() {
  const { profile } = useAuth();
  return profile?.rol === 'admin' ? <AdminReports /> : <TodayOperations />;
}

function TodayOperations() {
  const { profile } = useAuth();
  const [citas, setCitas] = useState([]);
  const [ventasPagadas, setVentasPagadas] = useState([]);
  const [pagosConsultados, setPagosConsultados] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function load() {
      const from = startOfToday();
      const to = new Date(from.getTime() + 24 * 60 * 60 * 1000);
      let query = supabase
        .from('citas')
        .select('id,inicia_en,estado,clientes(nombre_completo),servicios(nombre),perfiles:perfiles!citas_barbero_id_fkey(nombre_completo)')
        .gte('inicia_en', from.toISOString())
        .lt('inicia_en', to.toISOString())
        .order('inicia_en');
      if (profile?.rol === 'barbero') query = query.eq('barbero_id',profile.id);
      const { data, error: citasError } = await query;
      if (!alive) return;
      if (citasError) {
        setError('No se pudieron cargar las citas de hoy.');
        setLoading(false);
        return;
      }

      const citasHoy = data ?? [];
      setCitas(citasHoy);
      if (!citasHoy.length) {
        setPagosConsultados(true);
        setLoading(false);
        return;
      }

      // Solo se consultan los identificadores de citas ya cobradas para
      // calcular "por cobrar"; no se cargan importes ni reportes.
      const { data: pagos, error: pagosError } = await supabase
        .from('ventas')
        .select('cita_id,estado')
        .eq('estado', 'pagada')
        .in('cita_id', citasHoy.map((cita) => cita.id));
      if (!alive) return;

      if (pagosError) setError('No se pudo comprobar qué citas de hoy ya tienen un cobro registrado.');
      else {
        setVentasPagadas(pagos ?? []);
        setPagosConsultados(true);
      }
      setLoading(false);
    }
    load();
    return () => { alive = false; };
  }, [profile?.id, profile?.rol]);

  const resumen = resumenOperativoHoy(citas, pagosConsultados ? ventasPagadas : []);
  const porCobrar = pagosConsultados ? resumen.porCobrar : '—';

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-headline-lg-mobile lg:text-display-lg">Resumen</h1>
          <p className="mt-1 text-on-surface-variant">
            Hoy, {etiquetaHoy()} · Vista operativa del equipo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/agenda" className="btn-ghost">Abrir agenda</Link>
          <Link to="/ventas" className="btn-primary">Ir a caja</Link>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 text-error">{error}</p>}

      <div className="metric-strip metric-strip-three mt-space-lg">
        <Metric icon={CalendarDays} label="Citas de hoy" value={loading ? '…' : resumen.citasHoy} />
        <Metric icon={Clock3} label="Pendientes por atender" value={loading ? '…' : resumen.porAtender} />
        <Metric icon={ReceiptText} label="Pendientes por cobrar" value={loading ? '…' : porCobrar} />
      </div>
      <p className="mt-2 text-body-sm text-on-surface-variant">
        «Por cobrar» cuenta las citas de hoy activas o realizadas que no tienen una venta pagada vinculada.
      </p>

      <div className="card mt-space-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title-lg">Agenda de hoy</h2>
          <Link to="/agenda" className="text-label-lg text-primary hover:underline">Ver agenda completa</Link>
        </div>

        {loading ? (
          <div className="mt-4 space-y-3" aria-label="Cargando citas de hoy">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-lg bg-surface-container-high" />
            ))}
          </div>
        ) : citas.length ? (
          <div className="mt-4 space-y-3">
            {citas.map((cita) => {
              const estado = ESTADOS[cita.estado] ?? {
                label: cita.estado,
                badge: 'bg-surface-container-high text-on-surface-variant',
              };
              const aplicaCobro = ESTADOS_CON_COBRO_PENDIENTE.includes(cita.estado);
              const cobrada = pagosConsultados && aplicaCobro && resumen.citasPagadas.has(cita.id);
              const pendienteCobro = pagosConsultados && aplicaCobro && !resumen.citasPagadas.has(cita.id);
              return (
                <article key={cita.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/30 pb-3 last:border-0 last:pb-0">
                  <div>
                    <p className="font-semibold">{cita.clientes?.nombre_completo ?? 'Cliente'}</p>
                    <p className="mt-1 text-body-sm text-on-surface-variant">
                      {formatHora(cita.inicia_en)} · {cita.servicios?.nombre ?? 'Sin servicio'} · {cita.perfiles?.nombre_completo ?? 'Sin barbero'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-label-sm ${estado.badge}`}>{estado.label}</span>
                    {pendienteCobro && <span className="rounded-full bg-primary-container/20 px-2.5 py-1 text-label-sm text-primary">Por cobrar</span>}
                    {cobrada && <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-label-sm text-emerald-300">Cobrada</span>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 text-on-surface-variant">No hay citas programadas para hoy.</p>
        )}
      </div>
    </section>
  );
}

function Metric({ label, value }) {
  return (
    <div className="metric-cell">
      <p className="text-body-sm text-on-surface-variant">{label}</p>
      <p className="metric-value">{value}</p>
    </div>
  );
}
