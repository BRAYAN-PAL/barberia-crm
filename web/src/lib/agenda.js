import { toInputDate, toInputTime } from './format.js';

export const PASO_MINUTOS = 1;

function inicioDesdeCampos(fecha, hora) {
  return new Date(`${fecha}T${hora}:00`);
}

// Próximo minuto disponible, incluida la hora actual si cae exacta.
export function siguienteFranja(ahora = new Date(), paso = PASO_MINUTOS) {
  const pasoMs = paso * 60 * 1000;
  return new Date(Math.ceil(ahora.getTime() / pasoMs) * pasoMs);
}

// La hora mínima solo aplica cuando la fecha elegida es hoy.
export function horaMinimaParaFecha(fecha, ahora = new Date(), paso = PASO_MINUTOS) {
  if (fecha !== toInputDate(ahora)) return null;
  return toInputTime(siguienteFranja(ahora, paso));
}

// Valores por defecto para una cita nueva o para el formulario de edición.
export function valoresInicialesCita({ cita, inicial = {}, ahora = new Date() } = {}) {
  if (cita) {
    const ini = new Date(cita.inicia_en);
    return { fecha: toInputDate(ini), hora: toInputTime(ini) };
  }
  if (inicial.hora) return { fecha: inicial.fecha, hora: inicial.hora };
  if (inicial.fecha === toInputDate(ahora)) {
    const siguiente = siguienteFranja(ahora);
    return { fecha: toInputDate(siguiente), hora: toInputTime(siguiente) };
  }
  return { fecha: inicial.fecha, hora: '10:00' };
}

// Valida con el reloj recibido. En edición, reenviar el mismo inicio histórico
// está permitido aunque ya haya pasado; cualquier cambio real sí se valida.
export function validarInicioCita({ fecha, hora, ahora = new Date(), inicioOriginal = null }) {
  const inicio = inicioDesdeCampos(fecha, hora);
  if (!fecha || !hora || Number.isNaN(inicio.getTime())) {
    return { valido: false, campo: fecha ? 'hora' : 'fecha', error: 'Revisa la fecha y la hora.' };
  }

  if (inicioOriginal) {
    const original = new Date(inicioOriginal);
    if (toInputDate(original) === fecha && toInputTime(original) === hora) {
      return {
        valido: true,
        inicio: original,
        sinCambios: true,
        iniciaEn: typeof inicioOriginal === 'string' ? inicioOriginal : original.toISOString(),
      };
    }
  }

  if (fecha < toInputDate(ahora)) {
    return { valido: false, campo: 'fecha', error: 'No se puede agendar una cita en una fecha anterior a hoy.' };
  }
  if (inicio.getTime() < ahora.getTime()) {
    return { valido: false, campo: 'hora', error: 'La hora ya pasó. Elige una hora posterior a la actual.' };
  }

  return { valido: true, inicio, sinCambios: false, iniciaEn: inicio.toISOString() };
}
