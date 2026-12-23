import { useId } from 'react';
import { Link } from 'react-router-dom';
import { soles, formatHora } from '../lib/format.js';

export function ReportActivity({ range, paid, days, tips, loading }) {
  const titleId = useId();
  const max=Math.max(1,...days.map(day=>day.sum));
  return <section className="card summary-panel" aria-busy={loading}>
    <div className="summary-panel-heading"><h2 id={titleId} className="text-title-lg">{range===1?'Cobros de hoy':'Ingresos diarios'}</h2><Link to="/ventas" className="summary-inline-link">Ver caja <span aria-hidden="true">→</span></Link></div>
    <p className="mt-1 text-body-sm text-on-surface-variant">{loading?'Cargando importes…':`${paid.length} ${paid.length===1?'venta pagada':'ventas pagadas'} · Propinas: ${soles(tips)}`}</p>
    {range===1 ? <div className="mt-4">
      {loading?<p className="summary-empty">Cargando cobros…</p>:paid.length?[...paid].sort((a,b)=>b.creado_en.localeCompare(a.creado_en)).slice(0,4).map(sale=><div className="summary-data-row" key={sale.id}><div><p className="capitalize">{sale.metodo_pago}</p><p className="text-body-sm text-on-surface-variant">{formatHora(sale.creado_en)}</p></div><p className="summary-amount">{soles(sale.total)}</p></div>):<p className="summary-empty">Todavía no hay cobros hoy. Los próximos aparecerán aquí.</p>}
      {!loading&&paid.length>4&&<Link to="/ventas" className="summary-inline-link mt-3 inline-block">Ver los {paid.length} cobros</Link>}
    </div> : loading ? <p className="summary-empty">Cargando ingresos…</p> : <figure aria-labelledby={titleId}>
      <div className="summary-chart mt-4" aria-hidden="true">
        {days.map(day=><div key={day.key} className="summary-chart-column"><span>{soles(day.sum)}</span><div className="summary-chart-track"><div style={{height:`${day.sum/max*100}%`}}/></div><span>{day.label}</span></div>)}
      </div>
      <details className="mt-3">
        <summary className="btn-ghost cursor-pointer">Ver ingresos por fecha <span aria-hidden="true">▾</span></summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">Ingresos diarios en soles</caption>
          <thead><tr><th scope="col" className="text-left">Fecha</th><th scope="col" className="text-right">Importe</th></tr></thead>
          <tbody>{days.map(day => <tr key={day.key}><th scope="row" className="text-left"><time dateTime={day.key}>{day.label}</time></th><td className="text-right">{soles(day.sum)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>}
  </section>;
}

export function PaymentBreakdown({ paid, loading }) {
  return <section className="card summary-panel">
    <div className="summary-panel-heading"><h2 className="text-title-lg">Métodos de pago</h2><span className="text-body-sm text-on-surface-variant">Importe cobrado</span></div>
    <div className="mt-3">{['efectivo','yape','plin','tarjeta'].map(method=>{
      const sales=paid.filter(sale=>sale.metodo_pago===method);
      return <div className="summary-data-row summary-data-row-compact" key={method}><p className="capitalize">{method} <span className="text-body-sm text-on-surface-variant">· {loading?'…':sales.length}</span></p><p className="summary-amount">{loading?'…':soles(sales.reduce((n,sale)=>n+Number(sale.total),0))}</p></div>;
    })}</div>
  </section>;
}

export function AppointmentBreakdown({ statuses, barbers, loading, total }) {
  return <section className="card summary-panel">
    <div className="summary-panel-heading"><h2 className="text-title-lg">Citas del periodo</h2><Link className="summary-inline-link" to="/agenda">Ver agenda <span aria-hidden="true">→</span></Link></div>
    <p className="mt-1 text-body-sm text-on-surface-variant">{loading?'Cargando citas…':`${total} ${total===1?'cita en total':'citas en total'}`}</p>
    <div className="mt-3">{statuses.map(({s,n})=><div className="summary-data-row summary-data-row-compact" key={s}><p>{{pendiente:'Pendientes',confirmada:'Confirmadas',realizada:'Realizadas',cancelada:'Canceladas',no_asistio:'No asistieron'}[s]}</p><p className="summary-amount">{loading?'…':n}</p></div>)}</div>
    <div className="summary-team-section"><div className="summary-panel-heading"><h3 className="text-title-md">Citas por barbero</h3><span className="text-body-sm text-on-surface-variant">{barbers.length===5?'Primeros 5':'Equipo'}</span></div>
      {loading?<p className="summary-empty">Cargando equipo…</p>:barbers.length?<div className="mt-2">{barbers.map(barber=><div className="summary-data-row summary-data-row-compact" key={barber.name}><p className="min-w-0 break-words">{barber.name}</p><p className="summary-amount">{barber.count}</p></div>)}</div>:<p className="summary-empty">Sin citas para el equipo en este periodo.</p>}
    </div>
  </section>;
}
