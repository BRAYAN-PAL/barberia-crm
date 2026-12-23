import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { supabase } from '../lib/supabase.js';

const LABELS = { perfiles: 'Perfiles', clientes: 'Clientes', servicios: 'Servicios', citas: 'Agenda', ventas: 'Ventas', oportunidades: 'Oportunidades', gastos: 'Gastos', configuracion_negocio: 'Configuración' };
const ACTIONS = { creado: 'Creó', actualizado: 'Actualizó', eliminado: 'Eliminó' };

function changes(entry) {
  if (entry.accion === 'creado') return 'Registro creado';
  if (entry.accion === 'eliminado') return 'Registro eliminado';
  const before = entry.antes ?? {}; const after = entry.despues ?? {};
  const fields = Object.keys(after).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]) && !['actualizado_en', 'creado_en'].includes(key));
  return fields.length ? `Campos: ${fields.join(', ')}` : 'Sin cambios visibles';
}

export default function Audit() {
  const [entries, setEntries] = useState([]); const [table, setTable] = useState(''); const [error, setError] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    if (fromDate && toDate && fromDate > toDate) { setError('La fecha Desde debe ser anterior o igual a Hasta.'); setEntries([]); return; }
    let query = supabase.from('auditoria').select('id,tabla,registro_id,accion,antes,despues,creado_en,perfiles(nombre_completo)').order('creado_en', { ascending: false }).limit(200);
    if (table) query = query.eq('tabla', table);
    if (fromDate) query = query.gte('creado_en', new Date(`${fromDate}T00:00:00-05:00`).toISOString());
    if (toDate) {
      const until = new Date(`${toDate}T00:00:00-05:00`);
      until.setUTCDate(until.getUTCDate() + 1);
      query = query.lt('creado_en', until.toISOString());
    }
    const { data, error: requestError } = await query;
    if (request !== latestRequest.current) return;
    if (requestError) { setError('No se pudo cargar la auditoría. Comprueba que aplicaste la migración 0005_operacion_y_auditoria.sql.'); return; }
    setError(''); setEntries(data ?? []);
  }, [table, fromDate, toDate]);
  useEffect(() => { load(); }, [load]);
  return <section><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-headline-lg text-headline-lg-mobile">Auditoría</h1><p className="mt-1 text-on-surface-variant">Historial de cambios realizados por el equipo.</p></div><label className="grid gap-1"><span className="text-label-md">Tipo de cambio</span><select className="input" value={table} onChange={(e) => setTable(e.target.value)}><option value="">Todos los cambios</option>{Object.entries(LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div><div className="card mt-4 flex flex-wrap items-end gap-3"><label className="space-y-1"><span className="text-label-md">Desde</span><input className="input" type="date" value={fromDate} max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} /></label><label className="space-y-1"><span className="text-label-md">Hasta</span><input className="input" type="date" value={toDate} min={fromDate || undefined} onChange={(e) => setToDate(e.target.value)} /></label><button className="btn-ghost" onClick={() => { setFromDate(''); setToDate(''); }}>Limpiar fechas</button><p className="text-body-sm text-on-surface-variant">Hasta 200 cambios recientes. Fechas de Perú.</p></div>{error && <p role="alert" className="card mt-4 text-error">{error}</p>}<div className="card mt-space-lg !p-0"><div className="divide-y divide-outline-variant/30">{entries.map((entry) => <article key={entry.id} className="flex gap-3 p-4"><ClipboardList size={18} className="mt-0.5 shrink-0 text-primary" /><div className="min-w-0"><p><span className="font-semibold">{ACTIONS[entry.accion]}</span> {LABELS[entry.tabla] ?? entry.tabla}</p><p className="mt-1 text-body-sm text-on-surface-variant">{changes(entry)}</p><p className="mt-1 text-body-sm text-on-surface-variant">{entry.perfiles?.nombre_completo ?? 'Sistema'} · {new Date(entry.creado_en).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</p></div></article>)}{!entries.length && !error && <p className="p-6 text-center text-on-surface-variant">Aún no hay cambios registrados.</p>}</div></div></section>;
}
