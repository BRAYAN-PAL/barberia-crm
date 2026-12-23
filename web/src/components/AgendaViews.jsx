import { useEffect, useMemo, useRef } from 'react';
import { formatHora, soles, toInputDate } from '../lib/format.js';

export const ESTADOS_CITA = {
  pendiente: { label: 'Pendiente', borde: 'border-l-yellow-400', punto: 'bg-yellow-400' },
  confirmada: { label: 'Confirmada', borde: 'border-l-emerald-400', punto: 'bg-emerald-400' },
  realizada: { label: 'Realizada', borde: 'border-l-sky-400', punto: 'bg-sky-400' },
  cancelada: { label: 'Cancelada', borde: 'border-l-red-400', punto: 'bg-red-400' },
  no_asistio: { label: 'No asistió', borde: 'border-l-zinc-400', punto: 'bg-zinc-400' },
};
const estadoDe = cita => ESTADOS_CITA[cita.estado] || { label: cita.estado, borde: 'border-l-zinc-400', punto: 'bg-zinc-400' };
const nombreDe = cita => cita.clientes?.nombre_completo || 'Cliente';
const barberoDe = (cita, columnas) => columnas.find(c=>c.id===cita.barbero_id)?.nombre || 'Sin asignar';
const minutos = fecha => fecha.getHours()*60+fecha.getMinutes();
const ESCALA = 1.1;
const ALTURA_CITA = 44;

export function AgendaLista({ citas, columnas, onSelect }) {
  if (!citas.length) return <div className="card mt-5"><h2 className="text-title-lg">Sin citas para mostrar</h2><p className="mt-2 text-on-surface-variant">No hay citas con estos filtros. Puedes elegir otra fecha o crear una nueva cita.</p></div>;
  return <div className="agenda-list mt-5" aria-label="Citas ordenadas por hora">
    {citas.map(cita=>{
      const estado=estadoDe(cita);
      return <button key={cita.id} type="button" onClick={()=>onSelect(cita)} className={`agenda-list-row ${cita.estado==='no_asistio'?'text-zinc-400':''}`}>
        <div className="agenda-list-time"><time dateTime={cita.inicia_en}>{formatHora(cita.inicia_en)}</time><span className="text-body-sm text-on-surface-variant">hasta {formatHora(cita.termina_en)}{toInputDate(new Date(cita.termina_en))!==toInputDate(new Date(cita.inicia_en))?' (+1 día)':''}</span></div>
        <div className="min-w-0"><p className={`break-words font-semibold ${cita.estado==='no_asistio'?'line-through':''}`}>{nombreDe(cita)}</p><p className="mt-1 text-body-sm text-on-surface-variant">{cita.servicios?.nombre || 'Sin servicio'} · {barberoDe(cita,columnas)}</p></div>
        <span className="agenda-list-state"><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${estado.punto}`} aria-hidden="true"/>{estado.label}</span>
        <span className="agenda-list-price">{cita.precio==null?'—':soles(cita.precio)}<span className="ml-3 text-outline" aria-hidden="true">›</span></span>
      </button>;
    })}
  </div>;
}

// Lanes use the rendered height as well as duration, so adjacent short bookings
// and cancelled appointments never paint over one another.
function ubicarCitas(citas, inicio, fin) {
  const ordenadas=[...citas].sort((a,b)=>a.inicia_en.localeCompare(b.inicia_en));
  const grupos=[];let grupo=[];let hasta=-1;
  for(const cita of ordenadas){
    const start=minutos(new Date(cita.inicia_en));
    const duration=(new Date(cita.termina_en)-new Date(cita.inicia_en))/60000;
    const end=Math.min(fin,Math.max(start+(ALTURA_CITA+3)/ESCALA,start+duration));
    if(start>=hasta && grupo.length){grupos.push(grupo);grupo=[];hasta=-1;}
    grupo.push({cita,start,end});hasta=Math.max(hasta,end);
  }
  if(grupo.length)grupos.push(grupo);
  return grupos.flatMap(items=>{
    const ends=[];
    for(const item of items){let lane=ends.findIndex(end=>end<=item.start);if(lane<0)lane=ends.length;item.lane=lane;ends[lane]=item.end;}
    return items.map(item=>({...item,lanes:ends.length,top:(item.start-inicio)*ESCALA,height:Math.max(ALTURA_CITA,(item.end-item.start)*ESCALA-3)}));
  });
}

export function AgendaSlotPicker({ columnas, onSlot }) {
  return <details className="mt-5">
    <summary className="btn-ghost cursor-pointer">Elegir barbero y hora <span aria-hidden="true">▾</span></summary>
    <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const column = columnas.find((col) => String(col.id ?? '') === values.get('barbero'));
      if (column) onSlot(column.id, values.get('hora'));
    }}>
      <label className="grid min-w-0 gap-1"><span className="text-label-lg">Barbero</span>
        <select className="input" name="barbero">
          {columnas.map((col) => <option key={col.id ?? 'sin'} value={col.id ?? ''}>{col.nombre}</option>)}
        </select>
      </label>
      <label className="grid gap-1"><span className="text-label-lg">Hora</span>
        <input className="input" name="hora" type="time" required />
      </label>
      <button className="btn-primary" type="submit">Continuar con la cita</button>
    </form>
  </details>;
}

export function AgendaHorario({ citas, columnas, fecha, ahora, onSelect, onSlot }) {
  const scroll=useRef(null);
  const {inicio,fin}=useMemo(()=>{
    let inicio=8*60,fin=21*60;
    for(const cita of citas){
      const start=minutos(new Date(cita.inicia_en));
      const duration=(new Date(cita.termina_en)-new Date(cita.inicia_en))/60000;
      inicio=Math.min(inicio,Math.floor(start/60)*60);
      fin=Math.max(fin,Math.min(1440,Math.ceil((start+duration)/60)*60));
    }
    return {inicio,fin};
  },[citas]);
  const alto=(fin-inicio)*ESCALA;
  const horas=Array.from({length:(fin-inicio)/60+1},(_,i)=>inicio+i*60);
  const esHoy=fecha===toInputDate(ahora);
  const linea=(minutos(ahora)-inicio)*ESCALA;
  useEffect(()=>{
    if(!scroll.current)return;
    const primerMin=citas.length?minutos(new Date(citas[0].inicia_en)):inicio;
    const objetivo=esHoy?Math.min(Math.max(minutos(ahora),inicio),fin):primerMin;
    scroll.current.scrollTop=Math.max(0,(objetivo-inicio)*ESCALA-80);
  },[fecha,inicio,fin,esHoy]);
  return <div className="agenda-schedule mt-5" ref={scroll} tabIndex={0} role="region" aria-label="Horario por barbero; desplázate para ver otras horas">
    <div className="agenda-schedule-grid" style={{gridTemplateColumns:`56px repeat(${columnas.length}, minmax(224px, 1fr))`}}>
      <div className="agenda-corner">Hora</div>
      {columnas.map(col=><div className="agenda-column-heading" key={col.id??'sin'}><p className="truncate font-semibold">{col.nombre}</p>{col.sillon&&<p className="text-body-sm text-on-surface-variant">Sillón {col.sillon}</p>}</div>)}
      <div className="agenda-hours" style={{height:alto+32}}>
        {horas.map(hora=><span key={hora} style={{top:(hora-inicio)*ESCALA}}>{String(Math.floor(hora/60)).padStart(2,'0')}:00</span>)}
      </div>
      {columnas.map(col=><div className="agenda-day-column" key={col.id??'sin'} style={{height:alto+32}} onClick={e=>{
        const min=Math.min(1439,Math.max(inicio,Math.round((e.clientY-e.currentTarget.getBoundingClientRect().top)/ESCALA)+inicio));
        if(min>=fin)return;
        onSlot(col.id,`${String(Math.floor(min/60)).padStart(2,'0')}:${String(min%60).padStart(2,'0')}`);
      }}>
        {horas.map(hora=><div key={hora} className="agenda-hour-line" style={{top:(hora-inicio)*ESCALA}}/>)}
        {esHoy&&linea>=0&&linea<=alto&&<div className="agenda-now" style={{top:linea}}><span>Ahora</span></div>}
        {ubicarCitas(citas.filter(c=>c.barbero_id===col.id),inicio,fin).map(({cita,lane,lanes,top,height})=>{
          const estado=estadoDe(cita);
          const inicioCita = formatHora(cita.inicia_en);
          const finCita = formatHora(cita.termina_en);
          const servicio = cita.servicios?.nombre || 'Sin servicio';
          const resumen = height >= 48 ? `${estado.label} · ${inicioCita} · ${servicio}` : estado.label;
          const horario = height >= 48 ? `hasta ${finCita}` : `${inicioCita} a ${finCita}, ${servicio}`;
          const label = `${nombreDe(cita)} ${resumen}, ${horario}, ${barberoDe(cita, columnas)}`;
          return <button key={cita.id} type="button" className={`agenda-booking border-l-4 ${estado.borde} ${cita.estado==='no_asistio'?'text-zinc-300':''}`} style={{top,height,left:`calc(${lane/lanes*100}% + 4px)`,width:`calc(${100/lanes}% - 8px)`}} onClick={e=>{e.stopPropagation();onSelect(cita);}} title={label}>
            <span className="block truncate text-label-lg">{nombreDe(cita)}</span>{' '}
            <span className="agenda-booking-state block truncate text-on-surface-variant">{resumen}</span>{' '}
            <span className="sr-only">, {horario}, {barberoDe(cita, columnas)}</span>
          </button>;
        })}
      </div>)}
    </div>
  </div>;
}
